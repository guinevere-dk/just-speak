import {createHash} from 'crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'fs';
import {join, resolve} from 'path';
import {spawnSync} from 'child_process';
import Database from 'better-sqlite3';
import {encryptSnapshot, restoreEncryptedSnapshot, snapshotRestoreBaselineSha256, SnapshotRestoreBaseline} from '../../scripts/recovery/encryptedSnapshot';
import {createWindowsPrivateRestoreBoundary} from '../../scripts/recovery/windowsPrivateRestore';
import {sealRecoveryKeyEnvelope, verifyRecoveryKeyEnvelope} from '../../scripts/recovery/recoveryKeyEnvelope';

const windows = process.platform === 'win32' ? test : test.skip;
const sha = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
const script = resolve('scripts/recovery/invokeWindowsPrivateRestore.ps1'), helper = resolve('scripts/recovery/windowsRestoreBoundary.ps1');
function pwsh(code: string) {
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', code], {encoding: 'utf8', timeout: 150000, maxBuffer: 8192, windowsHide: true});
  if (result.error || result.status !== 0) throw Error('SYNTHETIC_SETUP_FAILED');
  return result.stdout.trim();
}
const quote = (text: string) => "'" + text.replace(/'/g, "''") + "'";
function run(request: string, timeout = 150000) {
  return spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', script, '-RequestFile', request,
    '-TrustedRequestSha256', sha(readFileSync(request)), '-ExecutionMode', 'synthetic-only'], {encoding: 'utf8', timeout, maxBuffer: 8192, windowsHide: true});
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

windows('role restore verifies eleven Account databases and three keys within the PC deadline, preserving separate Gateway output', async () => {
  const area = mkdtempSync(resolve('artifacts/windows-role-restore-')), generation = 'pc-role-test';
  const cipherRoot = join(area, 'received'), generationRoot = join(cipherRoot, generation), keyParent = join(area, 'keys');
  const root = join(area, 'private-restore'), keyFile = join(keyParent, 'recovery-keys.json');
  const snapshotKey = Buffer.alloc(32, 41), wrappingKey = Buffer.alloc(32, 53), dataKey = Buffer.alloc(32, 61);
  for (const directory of [cipherRoot, generationRoot, keyParent]) pwsh(`. ${quote(resolve('scripts/recovery/preparePcRecoveryKeys.ps1'))}; New-RecoveryPrivateDirectory ${quote(directory)}`);
  writeFileSync(keyFile, JSON.stringify({version: 1, kind: 'myopic-recovery-keys-v1', purpose: 'OFFLINE_RECOVERY_PHONE_COPY', generation,
    mode: 'synthetic-only', snapshotKeyBase64: snapshotKey.toString('base64'), wrappingKeyBase64: wrappingKey.toString('base64')}), {flag: 'wx'});
  const outputs: string[] = [];
  for (const role of ['account', 'gateway'] as const) {
    const source = join(area, 'source-' + role), roleDirectory = join(generationRoot, role), directory = join(roleDirectory, 'snapshot'); mkdirSync(source);
    pwsh(`. ${quote(resolve('scripts/recovery/preparePcRecoveryKeys.ps1'))}; New-RecoveryPrivateDirectory ${quote(roleDirectory)}`);
    const names = role === 'account' ? ['account-ai','account-deletions','account-service','accounts','ai-reports','allowances','credit-packs','gateway','operations','subscription-sales','subscriptions'] : ['gateway'];
    const files = names.map(name => {
      const dbPath = join(source, name + '.sqlite'), db = new Database(dbPath);
      db.exec('CREATE TABLE sample(id INTEGER PRIMARY KEY); INSERT INTO sample VALUES(1);');
      const schemaSha256 = sha(JSON.stringify({applicationId: db.pragma('application_id', {simple: true}), userVersion: db.pragma('user_version', {simple: true}),
        rows: db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name LIMIT 4097').all()})); db.close();
      return {file: name + '.sqlite', bytes: readFileSync(dbPath).length, sha256: sha(readFileSync(dbPath)), schemaSha256, tables: [{table: 'sample', rows: 1}]};
    });
    const sourceSha = role === 'account' ? '4e1b54c6ebf53bd7ef6f347be3e65441c829563e' : '2c7e5c970cdf95a587178ed988dee1d6b2ada609';
    const encrypted = await encryptSnapshot({sourceDirectory: source, outputDirectory: directory, key: snapshotKey, generation, sourceSha,
      files: files.map(({file, bytes, sha256}) => ({file, bytes, sha256}))});
    const baseline: SnapshotRestoreBaseline = {version: 1, generation, sourceSha, snapshotReceiptSha256: encrypted.receiptSha256,
      files};
    const outputDirectory = join(root, generation, role), requestFile = join(area, role + '-request.json'); outputs.push(outputDirectory);
    let keyEnvelope: object | undefined;
    if (role === 'account') {
      const envelopeFile = join(roleDirectory, 'keys.enc'), binding = {generation, sourceSha, inventorySha256: 'e'.repeat(64)};
      const expectedKeys = (['billing','reports','results'] as const).map(family => ({family, generation: 'synthetic-data-k1'}));
      const sealed = await sealRecoveryKeyEnvelope({file: envelopeFile, wrappingKey, binding, mode: 'synthetic-only',
        keys: expectedKeys.map(value => ({...value, key: dataKey}))});
      keyEnvelope = {file: envelopeFile, binding, expectedKeys, trustedSha256: sealed.sha256};
    }
    const request = {generation, role, directory, outputDirectory, root, keyFile, baseline,
      trustedBaselineSha256: snapshotRestoreBaselineSha256(baseline), trustedReceiptSha256: encrypted.receiptSha256,
      limits: {maxFileBytes: 1024 ** 2, maxTotalBytes: 1024 ** 2, timeoutMs: 300000}, ...(keyEnvelope ? {keyEnvelope} : {})};
    const attempt = (suffix: string, value: object) => {const name = join(area, role + '-' + suffix + '.json'); writeFileSync(name, JSON.stringify(value), {flag: 'wx'}); return run(name);};
    const wrongSha = attempt('wrong-sha', {...request, baseline: {...baseline, sourceSha: '0'.repeat(40)}});
    expect(wrongSha.status).toBe(1); expect(existsSync(outputDirectory)).toBe(false);
    const wrongRole = attempt('wrong-role', {...request, role: 'unknown'});
    expect(wrongRole.status).toBe(1); expect(existsSync(outputDirectory)).toBe(false);
    if (role === 'account') {
      const missing = {...request}; delete (missing as any).keyEnvelope;
      expect(attempt('missing-envelope', missing).status).toBe(1);
      const bad = attempt('tampered-envelope', {...request, keyEnvelope: {...keyEnvelope, trustedSha256: '0'.repeat(64)}});
      expect(bad.status).toBe(1); expect(existsSync(join(root, generation))).toBe(false);
    } else {
      expect(attempt('unexpected-envelope', {...request, keyEnvelope: {}}).status).toBe(1);
    }
    writeFileSync(requestFile, JSON.stringify(request), {flag: 'wx'});
    const result = run(requestFile, 380000);
    expect({status: result.status, stderr: result.stderr}).toEqual({status: 0, stderr: ''});
    expect(JSON.parse(result.stdout)).toMatchObject({status: 'OFFLINE_SQLITE_RESTORE_VERIFIED', role, sourceSha,
      keyEnvelopeAuthenticated: role === 'account', keyCount: role === 'account' ? 3 : 0, fileCount: files.length,
      executionMode: 'synthetic-only', osIsolation: false});
    for (const secret of [snapshotKey, wrappingKey, dataKey]) expect(result.stdout + result.stderr).not.toContain(secret.toString('base64'));
    for (const file of files) expect(readFileSync(join(outputDirectory, 'data', file.file))).toEqual(readFileSync(join(source, file.file)));
    expect(sha(readFileSync(join(outputDirectory, 'restore-complete.json')))).toBe(JSON.parse(result.stdout).receiptSha256);
  }
  expect(outputs.every(path => existsSync(join(path, 'restore-complete.json')))).toBe(true);
}, 460000);

windows('key-envelope Windows mode requires real ACL adapter and backup root cannot create directories', async () => {
  await expect(verifyRecoveryKeyEnvelope({mode: 'windows-private', binding: {generation: 'pc-test', sourceSha: 'a'.repeat(40), inventorySha256: 'b'.repeat(64)}} as any))
    .rejects.toThrow('RECOVERY_KEYS_WINDOWS_ACL_ADAPTER_REQUIRED');
  const powershell = pwsh('(Get-Process -Id $PID).Path');
  const boundary = createWindowsPrivateRestoreBoundary({powershell, root: 'C:\\MyOPIcBackups\\server', helper,
    trustedHelperSha256: sha(readFileSync(helper)), executionMode: 'windows-private'});
  await expect(boundary.createDirectory('C:\\MyOPIcBackups\\server\\must-not-create')).rejects.toThrow('SNAPSHOT_RESTORE_WINDOWS_BOUNDARY_FAILED');
});
