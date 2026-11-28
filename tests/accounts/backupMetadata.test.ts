import {mkdtempSync, mkdirSync, writeFileSync, linkSync, symlinkSync, lstatSync, readdirSync, readFileSync, renameSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {ACCOUNT_RECOVERY_STORES} from '../../src/server/accounts/accountRecoveryInventory';
const {inspectDirectoryMetadata, inspectServiceMetadata, STORES} = require('../../scripts/recovery/inspectBackupMetadata.cjs');

// Tiny synthetic fixtures are preserved: never apply a deletion helper to live input.
const root = mkdtempSync(join(tmpdir(), 'just-speak-backup-metadata-test-'));
let sequence = 0;
function fixture() { const dir = join(root, String(sequence++)); mkdirSync(dir); return dir; }
function put(dir: string, name = 'gateway.sqlite') { writeFileSync(join(dir, name), 'SYNTHETIC_NOT_A_DATABASE'); }

test('metadata lists exact approved names without reading contents, approval or absolute paths', () => {
  const dir = fixture(); put(dir); put(dir, 'accounts.sqlite'); put(dir, 'gateway.sqlite-wal');
  const before = readdirSync(dir).map(n => ({n, bytes: lstatSync(join(dir, n)).size, text: readFileSync(join(dir, n), 'utf8')}));
  const result = inspectDirectoryMetadata(dir);
  expect(result).toMatchObject({status: 'OBSERVED_NOT_APPROVED', fileCount: 3, logicalBytes: '72',
    contentsRead: false, productionApproval: false, writerState: 'UNKNOWN', fileSetCompleteness: 'UNKNOWN'});
  expect(JSON.stringify(result)).not.toContain(dir);
  expect(JSON.stringify(result)).not.toContain('SYNTHETIC_NOT_A_DATABASE');
  expect(readdirSync(dir).map(n => ({n, bytes: lstatSync(join(dir, n)).size, text: readFileSync(join(dir, n), 'utf8')}))).toEqual(before);
});
test('allowlist follows current supported inventory including retained stores', () => {
  expect([...STORES].sort()).toEqual([...ACCOUNT_RECOVERY_STORES].sort());
});
test('unknown sensitive filename is counted but never revealed', () => {
  const dir = fixture(); put(dir); put(dir, 'personal-name-private-key.p12');
  const result = inspectDirectoryMetadata(dir);
  expect(result).toMatchObject({status: 'BLOCKED', unexpected: {files: 1}});
  expect(JSON.stringify(result)).not.toContain('personal-name');
});
test('nested folders are not traversed or silently excluded', () => {
  const dir = fixture(); put(dir); mkdirSync(join(dir, 'private')); put(join(dir, 'private'), 'secrets');
  expect(inspectDirectoryMetadata(dir)).toMatchObject({status: 'BLOCKED', fileCount: 1, unexpected: {directories: 1}});
});
test('hardlinks are rejected without opening their targets', () => {
  const dir = fixture(); put(dir); linkSync(join(dir, 'gateway.sqlite'), join(dir, 'accounts.sqlite'));
  expect(inspectDirectoryMetadata(dir)).toMatchObject({status: 'BLOCKED', unexpected: {unsafe: 2}});
});
test('directory junction and ancestor junction are rejected', () => {
  const dir = fixture(), target = fixture(); put(target); mkdirSync(join(target, 'child'));
  symlinkSync(target, join(dir, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
  expect(inspectDirectoryMetadata(join(dir, 'link'))).toMatchObject({status: 'BLOCKED', code: 'UNSAFE_DIRECTORY'});
  expect(inspectDirectoryMetadata(join(dir, 'link', 'child'))).toMatchObject({status: 'BLOCKED', code: 'UNSAFE_DIRECTORY'});
});
test('orphan WAL does not become a complete database set', () => {
  const dir = fixture(); put(dir, 'accounts.sqlite-wal');
  expect(inspectDirectoryMetadata(dir)).toMatchObject({status: 'BLOCKED', orphanSidecars: 1});
});
test('empty and unavailable inventories fail closed without path leaks', () => {
  expect(inspectDirectoryMetadata(fixture()).status).toBe('BLOCKED');
  expect(inspectDirectoryMetadata(join(root, 'missing'))).toMatchObject({code: 'METADATA_UNAVAILABLE'});
  expect(inspectDirectoryMetadata('relative')).toMatchObject({code: 'ROOT_INVALID'});
});
test('listing limit prevents an unlimited scan', () => {
  const dir = fixture(); for (let i = 0; i < 129; i++) put(dir, 'unknown-' + i);
  expect(inspectDirectoryMetadata(dir)).toMatchObject({code: 'ENTRY_LIMIT'});
});
test('root replacement during enumeration discards all observed metadata', () => {
  const dir = fixture(); put(dir);
  const fs = require('node:fs'), originalStatfs = fs.statfsSync;
  const spy = jest.spyOn(fs, 'statfsSync').mockImplementation((...args: unknown[]) => {
    renameSync(dir, dir + '-preserved'); mkdirSync(dir); put(dir, 'accounts.sqlite');
    return originalStatfs(...args);
  });
  try {
    expect(inspectDirectoryMetadata(dir)).toEqual(expect.objectContaining({status: 'BLOCKED', code: 'PATH_CHANGED'}));
    expect(readFileSync(join(dir + '-preserved', 'gateway.sqlite'), 'utf8')).toBe('SYNTHETIC_NOT_A_DATABASE');
  } finally { spy.mockRestore(); }
});
test.each(['account', 'gateway', '__proto__', 'constructor', 'wrong'])('rejects unbound service %s before filesystem inspection', service => {
  expect(inspectServiceMetadata(service, {}, 'linux').status).toBe('BLOCKED');
});
test('wrong runtime or root cannot broaden service metadata access', () => {
  const env = {RENDER: 'true', RENDER_SERVICE_ID: 'srv-db9j7ndg1s2s738ts8mg',
    BETA_PERSISTENT_ROOT: '/var/data', BETA_STORE_PATH: '/var/data/verory-account-verification/gateway.sqlite'};
  expect(inspectServiceMetadata('account', env, 'win32')).toMatchObject({code: 'SERVICE_BINDING_MISMATCH'});
  expect(inspectServiceMetadata('account', {...env, BETA_STORE_PATH: '/etc/secrets/private'}, 'linux')).toMatchObject({code: 'SERVICE_BINDING_MISMATCH'});
});
