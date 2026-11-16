import {createHash} from 'crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'fs';
import {join, resolve} from 'path';
import {spawnSync} from 'child_process';
import Database from 'better-sqlite3';
import {encryptSnapshot, restoreEncryptedSnapshot, snapshotRestoreBaselineSha256, SnapshotRestoreBaseline} from '../../scripts/recovery/encryptedSnapshot';
import {createWindowsPrivateRestoreBoundary} from '../../scripts/recovery/windowsPrivateRestore';

const windows = process.platform === 'win32' ? test : test.skip;
const sha = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
const script = resolve('scripts/recovery/invokeWindowsPrivateRestore.ps1'), helper = resolve('scripts/recovery/windowsRestoreBoundary.ps1');
function pwsh(code: string) {
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', code], {encoding: 'utf8', timeout: 150000, maxBuffer: 8192, windowsHide: true});
  if (result.error || result.status !== 0) throw Error('SYNTHETIC_SETUP_FAILED');
  return result.stdout.trim();
}
const quote = (text: string) => "'" + text.replace(/'/g, "''") + "'";
function run(request: string) {
  return spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', script, '-RequestFile', request,
    '-TrustedRequestSha256', sha(readFileSync(request)), '-ExecutionMode', 'synthetic-only'], {encoding: 'utf8', timeout: 150000, maxBuffer: 8192, windowsHide: true});
}
windows('real Windows private ACL wrapper restores synthetic SQLite only and retains exclusive receipt boundary', async () => {
  const area = mkdtempSync(resolve('artifacts/windows-restore-')), source = join(area, 'source'), cipher = join(area, 'cipher'); mkdirSync(source);
  const generation = 'pc-windows-test', key = Buffer.alloc(32, 17), keyParent = join(area, 'keys'), keyFile = join(keyParent, 'recovery-keys.json');
  const rawPath = join(source, 'account.sqlite'), db = new Database(rawPath);
  db.exec('CREATE TABLE sample(id INTEGER PRIMARY KEY); INSERT INTO sample VALUES(1);');
  const rows = db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name LIMIT 4097').all();
  const schema = sha(JSON.stringify({applicationId: db.pragma('application_id', {simple: true}), userVersion: db.pragma('user_version', {simple: true}), rows})); db.close();
  const raw = readFileSync(rawPath), file = {file: 'account.sqlite', bytes: raw.length, sha256: sha(raw)};
  const encrypted = await encryptSnapshot({sourceDirectory: source, outputDirectory: cipher, key, generation, sourceSha: 'a'.repeat(40), files: [file]});
  const baseline: SnapshotRestoreBaseline = {version: 1, generation, sourceSha: 'a'.repeat(40), snapshotReceiptSha256: encrypted.receiptSha256,
    files: [{...file, schemaSha256: schema, tables: [{table: 'sample', rows: 1}]}]};
  const fakeKeys = JSON.stringify({version: 1, kind: 'myopic-recovery-keys-v1', purpose: 'OFFLINE_RECOVERY_PHONE_COPY', generation, mode: 'synthetic-only',
    snapshotKeyBase64: key.toString('base64'), wrappingKeyBase64: Buffer.alloc(32, 23).toString('base64')});
  pwsh(`. ${quote(resolve('scripts/recovery/preparePcRecoveryKeys.ps1'))}; New-RecoveryPrivateDirectory ${quote(keyParent)}; [IO.File]::WriteAllText(${quote(keyFile)},${quote(fakeKeys)})`);
  const root = join(area, 'private-restore'), output = join(root, generation), request = join(area, 'public-request.json');
  writeFileSync(request, JSON.stringify({generation, directory: cipher, outputDirectory: output, root, keyFile, baseline,
    trustedBaselineSha256: snapshotRestoreBaselineSha256(baseline), trustedReceiptSha256: encrypted.receiptSha256,
    limits: {maxFileBytes: 1024 ** 2, maxTotalBytes: 1024 ** 2, timeoutMs: 90000}}), {flag: 'wx'});
  const result = run(request);
  if (result.status !== 0) throw Error('SYNTHETIC_WRAPPER_PHASE_' + JSON.parse(result.stdout).phase);
  expect(JSON.parse(result.stdout)).toMatchObject({status: 'OFFLINE_SQLITE_RESTORE_VERIFIED'});
  expect({status: result.status, stderr: result.stderr, stdout: result.stdout}).toEqual({status: 0, stderr: '', stdout: expect.any(String)});
  const receipt = JSON.parse(result.stdout);
  expect(receipt).toMatchObject({status: 'OFFLINE_SQLITE_RESTORE_VERIFIED', privacy: 'WINDOWS_ACL_VERIFIED_NOT_OS_ISOLATION',
    executionMode: 'synthetic-only', osIsolation: false, networkOsEnforced: false, applicationStarted: false});
  expect(readFileSync(join(output, 'data', 'account.sqlite'))).toEqual(raw);
  expect(sha(readFileSync(join(output, 'restore-complete.json')))).toBe(receipt.receiptSha256);
  expect(result.stdout + result.stderr).not.toContain(key.toString('base64'));
  expect(result.stdout + result.stderr).not.toMatch(/sample|account\.sqlite|[A-Z]:\\/);
  const repeat = run(request); expect(repeat.status).toBe(1); expect(JSON.parse(repeat.stdout)).toMatchObject({status: 'STOP', partialPreserved: true});
  expect(readFileSync(join(output, 'data', 'account.sqlite'))).toEqual(raw);
}, 160000);
windows('bare windows mode cannot bypass the native ACL port', async () => {
  await expect(restoreEncryptedSnapshot({mode: 'windows-private'} as any)).rejects.toThrow('SNAPSHOT_RESTORE_WINDOWS_ACL_ADAPTER_REQUIRED');
});
windows('changed helper pin and broad inherited directory fail before plaintext output', async () => {
  const root = mkdtempSync(resolve('artifacts/windows-restore-boundary-')), powershell = pwsh('(Get-Process -Id $PID).Path');
  expect(() => createWindowsPrivateRestoreBoundary({powershell, root, helper, trustedHelperSha256: '0'.repeat(64), executionMode: 'synthetic-only'}))
    .toThrow('SNAPSHOT_RESTORE_WINDOWS_BOUNDARY_FAILED');
  const boundary = createWindowsPrivateRestoreBoundary({powershell, root, helper, trustedHelperSha256: sha(readFileSync(helper)), executionMode: 'synthetic-only'});
  await expect(boundary.assertPath(root, true)).rejects.toThrow('SNAPSHOT_RESTORE_WINDOWS_BOUNDARY_FAILED');
  expect(existsSync(join(root, 'data'))).toBe(false);
});
