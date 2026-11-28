import {mkdtempSync, mkdirSync, writeFileSync, lstatSync, renameSync, readFileSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
const {inspectDirectoryMetadata, inspectDetailedServiceMetadata} = require('../../scripts/recovery/inspectBackupMetadata.cjs');
const fixtureRoot = mkdtempSync(join(tmpdir(), 'just-speak-metadata-details-'));
let sequence = 0;
function fixture() {
  const root = join(fixtureRoot, String(sequence++)); mkdirSync(root);
  writeFileSync(join(root, 'gateway.sqlite'), 'SYNTHETIC_DATABASE'); return root;
}
const bound = {RENDER: 'true', RENDER_SERVICE_ID: 'srv-db9j7ndg1s2s738ts8mg',
  RENDER_GIT_COMMIT: '4e1b54c6ebf53bd7ef6f347be3e65441c829563e',
  BETA_PERSISTENT_ROOT: '/var/data', BETA_STORE_PATH: '/var/data/verory-account-verification/gateway.sqlite'};

test('unknown entry details are bounded anonymous metadata, never content, names or owner identifiers', () => {
  const root = fixture(); writeFileSync(join(root, 'sensitive-person-name.txt'), 'HIDDEN_SECRET');
  mkdirSync(join(root, 'unreviewed-person-folder'));
  const result = inspectDirectoryMetadata(root, 'account', true);
  expect(result).toMatchObject({status: 'BLOCKED', contentsRead: false, writerState: 'UNKNOWN',
    fileSetCompleteness: 'UNKNOWN', classification: {unknownNamesExposed: false, metadataRechecked: true,
      roleIdScope: 'THIS_SCAN_ONLY_NOT_DURABLE_IDENTITY', writerQuiescenceProven: false,
      publicSource: {sourceSha: '6065f6f70f7ed2fc2fa522e65d90dfdcb5315044'},
      unknownMetadata: [
        {roleId: 'Account-UF1', kind: 'regular-file', bytes: 13, nlink: 1,
          ownerMatchesRoot: true, publicNameClassification: 'UNKNOWN', preserve: true},
        {roleId: 'Account-UD1', kind: 'directory', bytes: 'UNKNOWN', childrenInspected: false},
      ]}});
  expect(result.classification.unknownMetadata[0].mode).toMatch(/^[0-7]{4}$/);
  expect(JSON.stringify(result)).not.toMatch(/sensitive-person|unreviewed-person|HIDDEN_SECRET|just-speak-metadata-details|"uid"|"gid"/);
});

test('inspection does not open files, hash contents, descend into unknown folders or inspect secrets', () => {
  const root = fixture(); mkdirSync(join(root, 'secrets')); mkdirSync(join(root, 'unknown'));
  writeFileSync(join(root, 'secrets', 'private-key.hex'), 'SYNTHETIC_SECRET');
  writeFileSync(join(root, 'unknown', 'user-data'), 'SYNTHETIC_PERSONAL');
  const fs = require('node:fs'), realOpen = fs.opendirSync;
  const open = jest.spyOn(fs, 'openSync').mockImplementation(() => {throw Error('FILE_OPEN_FORBIDDEN');});
  const read = jest.spyOn(fs, 'readFileSync').mockImplementation(() => {throw Error('FILE_READ_FORBIDDEN');});
  const listing = jest.spyOn(fs, 'opendirSync').mockImplementation((p: unknown) => {
    if (p !== root) throw Error('DESCENT_FORBIDDEN'); return realOpen(p);
  });
  try {
    const result = inspectDirectoryMetadata(root, 'account', true);
    expect(result.classification.metadataRechecked).toBe(true);
    expect(result.classification.protectedDirectories).toHaveLength(1);
    expect(open).not.toHaveBeenCalled(); expect(read).not.toHaveBeenCalled(); expect(listing).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(result)).not.toMatch(/private-key|user-data|SYNTHETIC_SECRET/);
  } finally {open.mockRestore(); read.mockRestore(); listing.mockRestore();}
});

test('only exact Account public literals match protected misplaced inputs, without granting reads', () => {
  const root = fixture();
  for (const name of ['verory-subscription.hex', 'not-verory-subscription.hex', 'private.hex']) writeFileSync(join(root, name), 'synthetic');
  const account = inspectDirectoryMetadata(root, 'account', true);
  expect(account.classification.unknownMetadata.map((x: any) => x.publicNameClassification))
    .toEqual(['UNKNOWN', 'UNKNOWN', 'PROTECTED_NAME_OUTSIDE_EXPECTED_CONTAINER']);
  expect(account.status).toBe('BLOCKED');
  const gateway = inspectDirectoryMetadata(root, 'gateway', true);
  expect(gateway.classification.unknownMetadata.every((x: any) => x.publicNameClassification === 'UNKNOWN')).toBe(true);
  expect(JSON.stringify(account)).not.toMatch(/verory-subscription.hex|private.hex/);
});

test('details are opt-in and require a valid pinned classification role', () => {
  const root = fixture(); writeFileSync(join(root, 'unknown-name'), 'x');
  expect(inspectDirectoryMetadata(root, 'account').classification.unknownMetadata).toBeUndefined();
  expect(inspectDirectoryMetadata(root, undefined, true)).toMatchObject({code: 'CLASSIFICATION_INVALID'});
  expect(inspectDirectoryMetadata(root, 'account', 'yes')).toMatchObject({code: 'CLASSIFICATION_INVALID'});
});

test.each([
  ['source', {...bound, RENDER_GIT_COMMIT: '0'.repeat(40)}, 'linux'],
  ['service', {...bound, RENDER_SERVICE_ID: 'wrong'}, 'linux'],
  ['root', {...bound, BETA_STORE_PATH: '/etc/secrets/private'}, 'linux'],
  ['platform', bound, 'win32'],
])('detailed service binding rejects %s before filesystem reads', (_label, env, platform) => {
  const spy = jest.spyOn(require('node:fs'), 'lstatSync');
  try {
    expect(inspectDetailedServiceMetadata('account', env, platform)).toMatchObject({code: 'SERVICE_BINDING_MISMATCH'});
    expect(spy).not.toHaveBeenCalled();
  } finally {spy.mockRestore();}
});

test('unknown entry inode replacement invalidates metadata rather than silently mapping an old role ID', () => {
  const root = fixture(), file = join(root, 'private-name'); writeFileSync(file, 'same-size');
  const fs = require('node:fs'), real = fs.statfsSync;
  const spy = jest.spyOn(fs, 'statfsSync').mockImplementation((...args: unknown[]) => {
    renameSync(file, join(fixtureRoot, 'preserved-' + sequence)); writeFileSync(file, 'same-size'); return real(...args);
  });
  try {
    expect(inspectDirectoryMetadata(root, 'account', true)).toMatchObject({code: 'ENTRY_METADATA_CHANGED'});
  } finally {spy.mockRestore();}
});

test('new entry during detail collection is rejected without revealing its name', () => {
  const root = fixture(), fs = require('node:fs'), real = fs.statfsSync;
  const spy = jest.spyOn(fs, 'statfsSync').mockImplementation((...args: unknown[]) => {
    writeFileSync(join(root, 'new-private-key'), 'secret'); return real(...args);
  });
  try {
    const result = inspectDirectoryMetadata(root, 'account', true);
    expect(result).toMatchObject({code: 'ENTRY_SET_CHANGED'}); expect(JSON.stringify(result)).not.toContain('new-private-key');
  } finally {spy.mockRestore();}
});

test('unsafe entries remain blocked with anonymous type and no target resolution', () => {
  const root = fixture(), file = join(root, 'unknown-name'); writeFileSync(file, 'fixture');
  const fs = require('node:fs'), real = fs.lstatSync;
  const spy = jest.spyOn(fs, 'lstatSync').mockImplementation((p: unknown) => {
    const stat = real(p); if (p === file) Object.defineProperty(stat, 'nlink', {value: 2}); return stat;
  });
  try {
    expect(inspectDirectoryMetadata(root, 'account', true)).toMatchObject({unexpected: {unsafe: 1},
      classification: {unknownMetadata: [{roleId: 'Account-UX1', kind: 'hardlinked-file', nlink: 2}]}});
  } finally {spy.mockRestore();}
  expect(readFileSync(file, 'utf8')).toBe('fixture'); expect(lstatSync(file).nlink).toBe(1);
});
