import {createHash, randomBytes} from 'crypto';
import {chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, symlinkSync, writeFileSync, promises as fs} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import Database from 'better-sqlite3';
import {ApprovedSnapshotFile, encryptSnapshot, restoreEncryptedSnapshot, snapshotRestoreBaselineSha256,
  SnapshotRestoreBaseline, RestoreEncryptedSnapshotInput} from '../../scripts/recovery/encryptedSnapshot';

const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
let root: string, source: string, cipher: string, output: string, key: Buffer, baseline: SnapshotRestoreBaseline;
// New owned fixtures, including failures, are deliberately retained. No real
// DB/key, production path, external service, cleanup or runtime startup exists.
function inspect(file: string): SnapshotRestoreBaseline['files'][number] {
  const path = join(source, file), db = new Database(path, {readonly: true});
  try {
    const rows = db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name LIMIT 4097').all() as Array<{type: string; name: string}>;
    const schema = JSON.stringify({applicationId: db.pragma('application_id', {simple: true}), userVersion: db.pragma('user_version', {simple: true}), rows});
    const tables = rows.filter(r => r.type === 'table').map(r => ({table: r.name, rows: (db.prepare('SELECT count(*) AS n FROM "' + r.name + '"').get() as {n: number}).n}));
    const raw = readFileSync(path); return {file, bytes: raw.length, sha256: sha(raw), schemaSha256: sha(schema), tables};
  } finally {db.close();}
}
const input = (): RestoreEncryptedSnapshotInput => ({directory: cipher, outputDirectory: output, key, trustedReceiptSha256: baseline.snapshotReceiptSha256,
  baseline, trustedBaselineSha256: snapshotRestoreBaselineSha256(baseline), mode: 'synthetic-only', limits: {maxFileBytes: 1024 ** 2, maxTotalBytes: 2 * 1024 ** 2, timeoutMs: 30000}});
async function seal() {
  const files: ApprovedSnapshotFile[] = baseline.files.map(({file, bytes, sha256}) => ({file, bytes, sha256}));
  const receipt = await encryptSnapshot({sourceDirectory: source, outputDirectory: cipher, key, files, generation: baseline.generation, sourceSha: baseline.sourceSha});
  baseline.snapshotReceiptSha256 = receipt.receiptSha256;
}
beforeEach(async () => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'just-speak-restore-test-'))); chmodSync(root, 0o700);
  source = join(root, 'source'); cipher = join(root, 'cipher'); output = join(root, 'restored'); mkdirSync(source, {mode: 0o700}); key = randomBytes(32);
  for (const file of ['accounts.sqlite', 'gateway.sqlite']) {
    const db = new Database(join(source, file));
    db.exec('CREATE TABLE parent(id INTEGER PRIMARY KEY, value TEXT); CREATE TABLE child(id INTEGER REFERENCES parent(id)); CREATE INDEX child_index ON child(id); PRAGMA user_version=3;');
    db.prepare('INSERT INTO parent VALUES(?,?)').run(1, 'SYNTHETIC_PRIVATE_ROW'); db.exec('INSERT INTO child VALUES(1)'); db.close(); chmodSync(join(source, file), 0o600);
  }
  baseline = {version: 1, generation: 'synthetic-restore-1', sourceSha: 'a'.repeat(40), snapshotReceiptSha256: '0'.repeat(64), files: ['accounts.sqlite', 'gateway.sqlite'].map(inspect)};
  await seal();
});

test('restores exact SQLite bytes and rows to new files after independent baseline and complete authentication', async () => {
  const before = Buffer.from(key), encrypted = readdirSync(cipher).map(f => [f, sha(readFileSync(join(cipher, f)))]);
  const result = await restoreEncryptedSnapshot(input());
  expect(result).toMatchObject({status: 'OFFLINE_SQLITE_RESTORE_VERIFIED', fileCount: 2, restoreExecuted: true,
    privacy: 'NONPRODUCTION_FILESYSTEM_ONLY', productionApproval: false, applicationStarted: false, independentFreshnessVerified: false});
  expect(Object.isFrozen(result)).toBe(true); expect(key).toEqual(before);
  expect(sha(readFileSync(join(output, 'restore-complete.json')))).toBe(result.receiptSha256);
  expect(readdirSync(join(output, 'data')).sort()).toEqual(['accounts.sqlite', 'gateway.sqlite']);
  for (const file of baseline.files) {
    expect(readFileSync(join(output, 'data', file.file))).toEqual(readFileSync(join(source, file.file)));
    const db = new Database(join(output, 'data', file.file), {readonly: true});
    try {expect(db.pragma('integrity_check', {simple: true})).toBe('ok'); expect(db.prepare('SELECT value FROM parent').get()).toEqual({value: 'SYNTHETIC_PRIVATE_ROW'});} finally {db.close();}
  }
  expect(encrypted).toEqual(readdirSync(cipher).map(f => [f, sha(readFileSync(join(cipher, f)))]));
  expect(JSON.stringify(result)).not.toMatch(/SYNTHETIC_PRIVATE_ROW|parent|accounts\.sqlite|[A-Z]:\\|sourceDirectory/);
});

test.each(['key', 'receipt', 'baseline-hash', 'generation', 'source', 'baseline-receipt', 'approved-file-hash', 'approved-set'] as const)('%s cannot authorize a restore', async mode => {
  const request = input();
  if (mode === 'key') request.key = randomBytes(32);
  if (mode === 'receipt') request.trustedReceiptSha256 = '0'.repeat(64);
  if (mode === 'baseline-hash') request.trustedBaselineSha256 = '0'.repeat(64);
  if (mode === 'generation') request.baseline.generation = 'another-generation';
  if (mode === 'source') request.baseline.sourceSha = 'b'.repeat(40);
  if (mode === 'baseline-receipt') request.baseline.snapshotReceiptSha256 = 'b'.repeat(64);
  if (mode === 'approved-file-hash') request.baseline.files[0].sha256 = '0'.repeat(64);
  if (mode === 'approved-set') request.baseline.files.pop();
  if (!['key', 'receipt', 'baseline-hash'].includes(mode)) request.trustedBaselineSha256 = snapshotRestoreBaselineSha256(request.baseline);
  await expect(restoreEncryptedSnapshot(request)).rejects.toThrow(/^SNAPSHOT_/); expect(existsSync(output)).toBe(false);
});

test.each(['0000.enc', '0001.enc', 'manifest.enc', 'complete.json'])('tampered %s is rejected before plaintext directory creation', async file => {
  const path = join(cipher, file), bytes = readFileSync(path); bytes[Math.floor(bytes.length / 2)] ^= 1; writeFileSync(path, bytes);
  await expect(restoreEncryptedSnapshot(input())).rejects.toThrow(/^SNAPSHOT_/); expect(existsSync(output)).toBe(false);
});

test.each(['schema', 'rows', 'table-set'] as const)('authenticated files still require independent %s evidence and never publish a failed receipt', async mode => {
  const request = input();
  if (mode === 'schema') request.baseline.files[0].schemaSha256 = '0'.repeat(64);
  if (mode === 'rows') request.baseline.files[0].tables[0].rows++;
  if (mode === 'table-set') request.baseline.files[0].tables.pop();
  request.trustedBaselineSha256 = snapshotRestoreBaselineSha256(request.baseline);
  await expect(restoreEncryptedSnapshot(request)).rejects.toThrow(/^SNAPSHOT_RESTORE_(SCHEMA|ROW_COUNT|TABLE_SET)_MISMATCH$/);
  expect(existsSync(join(output, 'data', 'accounts.sqlite'))).toBe(true); expect(existsSync(join(output, 'restore-complete.json'))).toBe(false);
});

test('correctly authenticated but corrupt SQLite fails before any consumer receives completion', async () => {
  renameSync(cipher, join(root, 'original-cipher-preserved'));
  const path = join(source, 'accounts.sqlite'), bytes = readFileSync(path); bytes.fill(0xff, 100, 120); writeFileSync(path, bytes);
  baseline.files[0] = {...baseline.files[0], sha256: sha(bytes)}; await seal();
  await expect(restoreEncryptedSnapshot(input())).rejects.toThrow(/^SNAPSHOT_/);
  expect(existsSync(join(output, 'data', 'accounts.sqlite'))).toBe(true); expect(existsSync(join(output, 'restore-complete.json'))).toBe(false);
});

test('a WAL-mode header is refused without creating SQLite sidecars or checkpointing', async () => {
  renameSync(cipher, join(root, 'original-cipher-preserved'));
  const path = join(source, 'accounts.sqlite'), bytes = readFileSync(path); bytes[18] = 2; bytes[19] = 2; writeFileSync(path, bytes);
  baseline.files[0] = {...baseline.files[0], sha256: sha(bytes)}; await seal();
  await expect(restoreEncryptedSnapshot(input())).rejects.toThrow('SNAPSHOT_RESTORE_STANDALONE_SQLITE_REQUIRED');
  expect(readdirSync(join(output, 'data')).some(f => /-(wal|shm)$/.test(f))).toBe(false);
  expect(existsSync(join(output, 'restore-complete.json'))).toBe(false);
});

test('existing destination is preserved byte for byte and never reused', async () => {
  mkdirSync(output); writeFileSync(join(output, 'keep'), 'PRESERVED');
  await expect(restoreEncryptedSnapshot(input())).rejects.toThrow(/^SNAPSHOT_/);
  expect(readdirSync(output)).toEqual(['keep']); expect(readFileSync(join(output, 'keep'), 'utf8')).toBe('PRESERVED');
});

test.each(['same', 'child', 'ancestor'] as const)('%s output boundary is rejected without plaintext writes', async mode => {
  const request = input(); request.outputDirectory = mode === 'same' ? cipher : mode === 'child' ? join(cipher, 'restore') : root;
  await expect(restoreEncryptedSnapshot(request)).rejects.toThrow('SNAPSHOT_OVERLAPPING_PATHS'); expect(existsSync(output)).toBe(false);
});

test('already aborted or exhausted explicit size allowance cannot create output', async () => {
  const request = input(), controller = new AbortController(); controller.abort(); request.signal = controller.signal;
  await expect(restoreEncryptedSnapshot(request)).rejects.toThrow('SNAPSHOT_RESTORE_ABORTED_OR_TIMEOUT');
  request.signal = undefined; request.limits.maxFileBytes = 512;
  await expect(restoreEncryptedSnapshot(request)).rejects.toThrow('SNAPSHOT_RESTORE_LIMITS_INVALID'); expect(existsSync(output)).toBe(false);
});

test('write failure preserves its partial new directory and never publishes completion', async () => {
  const open = fs.open.bind(fs); const spy = jest.spyOn(fs, 'open').mockImplementation(async (path, flags, mode) => {
    const handle = await open(path, flags, mode);
    if (String(path) === join(output, 'data', 'accounts.sqlite') && typeof flags === 'number' && (flags & 1)) jest.spyOn(handle, 'write').mockRejectedValueOnce(Error('PRIVATE_FAULT_DETAIL'));
    return handle;
  });
  try {await expect(restoreEncryptedSnapshot(input())).rejects.toThrow('SNAPSHOT_IO_OR_AUTHENTICATION_FAILED');}
  finally {spy.mockRestore();}
  expect(existsSync(join(output, 'data', 'accounts.sqlite'))).toBe(true); expect(existsSync(join(output, 'restore-complete.json'))).toBe(false);
  await expect(restoreEncryptedSnapshot(input())).rejects.toThrow(/^SNAPSHOT_/);
});

test.each(['write', 'sync', 'close', 'postcheck'] as const)('final receipt %s failure preserves evidence but returns no trusted completion', async stage => {
  const receiptPath = join(output, 'restore-complete.json'), open = fs.open.bind(fs), beforeKey = Buffer.from(key);
  let injected = false, postcheck: jest.SpyInstance | undefined;
  const spy = jest.spyOn(fs, 'open').mockImplementation(async (path, flags, mode) => {
    const handle = await open(path, flags, mode);
    if (String(path) !== receiptPath || flags !== 'wx') return handle;
    injected = true;
    if (stage === 'write') {
      const write = handle.writeFile.bind(handle);
      jest.spyOn(handle, 'writeFile').mockImplementationOnce(async data => {
        await write(Buffer.from(String(data)).subarray(0, 16));
        throw Error('PRIVATE_RECEIPT_WRITE_DETAIL');
      });
    } else if (stage === 'sync') {
      jest.spyOn(handle, 'sync').mockRejectedValueOnce(Error('PRIVATE_RECEIPT_SYNC_DETAIL'));
    } else {
      const close = handle.close.bind(handle);
      jest.spyOn(handle, 'close').mockImplementationOnce(async () => {
        await close();
        if (stage === 'close') throw Error('PRIVATE_RECEIPT_CLOSE_DETAIL');
        postcheck = jest.spyOn(fs, 'lstat').mockRejectedValueOnce(Error('PRIVATE_RECEIPT_POSTCHECK_DETAIL'));
      });
    }
    return handle;
  });
  let returned: Awaited<ReturnType<typeof restoreEncryptedSnapshot>> | undefined;
  try {
    await expect(restoreEncryptedSnapshot(input()).then(result => {returned = result;}))
      .rejects.toThrow('SNAPSHOT_IO_OR_AUTHENTICATION_FAILED');
  } finally {spy.mockRestore(); postcheck?.mockRestore();}
  expect(injected).toBe(true); expect(returned).toBeUndefined(); expect(key).toEqual(beforeKey);
  const preservedReceipt = readFileSync(receiptPath);
  if (stage === 'write') expect(() => JSON.parse(preservedReceipt.toString('utf8'))).toThrow();
  else expect(JSON.parse(preservedReceipt.toString('utf8')).status).toBe('OFFLINE_SQLITE_RESTORE_VERIFIED');
  // Even a complete, parseable marker is not authoritative without a successful
  // call and its independently retained digest. Failure evidence is never erased.
  for (const file of baseline.files) expect(readFileSync(join(output, 'data', file.file))).toEqual(readFileSync(join(source, file.file)));
  await expect(restoreEncryptedSnapshot(input())).rejects.toThrow(/^SNAPSHOT_/);
  expect(readFileSync(receiptPath)).toEqual(preservedReceipt);
});

test('source mutation after whole-package authentication is rejected and cannot publish a receipt', async () => {
  const mkdir = fs.mkdir.bind(fs); let mutated = false;
  const spy = jest.spyOn(fs, 'mkdir').mockImplementation(async (path, options) => {
    if (String(path) === output) {const file = join(cipher, '0000.enc'), bytes = readFileSync(file); bytes[20] ^= 1; writeFileSync(file, bytes); mutated = true;}
    return mkdir(path, options as any);
  });
  try {await expect(restoreEncryptedSnapshot(input())).rejects.toThrow('SNAPSHOT_CIPHERTEXT_MISMATCH');} finally {spy.mockRestore();}
  expect(mutated).toBe(true); expect(existsSync(join(output, 'restore-complete.json'))).toBe(false);
});

test('hardlinked ciphertext and symlinked output parents are refused', async () => {
  linkSync(join(cipher, '0000.enc'), join(root, 'cipher-alias'));
  await expect(restoreEncryptedSnapshot(input())).rejects.toThrow('SNAPSHOT_UNSAFE_PATH'); expect(existsSync(output)).toBe(false);
  const real = join(root, 'real-parent'), alias = join(root, 'parent-alias'); mkdirSync(real);
  symlinkSync(real, alias, process.platform === 'win32' ? 'junction' : 'dir');
  await expect(restoreEncryptedSnapshot({...input(), outputDirectory: join(alias, 'new')})).rejects.toThrow('SNAPSHOT_UNSAFE_PATH'); expect(readdirSync(real)).toEqual([]);
});

(process.platform === 'win32' ? test : test.skip)('Windows mode bits cannot authorize production-private restore', async () => {
  await expect(restoreEncryptedSnapshot({...input(), mode: 'linux-private'})).rejects.toThrow('SNAPSHOT_RESTORE_WINDOWS_ACL_ADAPTER_REQUIRED'); expect(existsSync(output)).toBe(false);
});
(process.platform === 'linux' ? test : test.skip)('Linux native owner and permissions are enforced; weak parent is refused', async () => {
  chmodSync(root, 0o755);
  await expect(restoreEncryptedSnapshot({...input(), mode: 'linux-private'})).rejects.toThrow('SNAPSHOT_RESTORE_PRIVATE_BOUNDARY'); expect(existsSync(output)).toBe(false);
  chmodSync(root, 0o700);
  expect(await restoreEncryptedSnapshot({...input(), mode: 'linux-private'})).toMatchObject({privacy: 'LINUX_OWNER_MODE_VERIFIED_NOT_OS_ISOLATION'});
});
