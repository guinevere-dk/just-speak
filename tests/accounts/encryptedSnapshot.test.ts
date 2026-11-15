import {createHash, randomBytes} from 'crypto';
import {appendFileSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, truncateSync, unlinkSync, writeFileSync, promises as fsp} from 'fs';
import {join, resolve} from 'path';
import {tmpdir} from 'os';
import Database from 'better-sqlite3';
import {ApprovedSnapshotFile, EncryptSnapshotInput, encryptSnapshot, verifyEncryptedSnapshot} from '../../scripts/recovery/encryptedSnapshot';

const digest = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
let root: string, source: string, output: string, key: Buffer, files: ApprovedSnapshotFile[];
const roots: string[] = [];
function addFile(name: string, bytes: Buffer | string) {writeFileSync(join(source, name), bytes); files.push({file: name, bytes: Buffer.byteLength(bytes), sha256: digest(bytes)});}
const input = (): EncryptSnapshotInput => ({sourceDirectory: source, outputDirectory: output, generation: 'fixture-generation-1', sourceSha: 'a'.repeat(40), key, files});
async function prepare() {return encryptSnapshot(input());}
async function verify(receipt: {receiptSha256: string}, directory = output, verifyKey = key) {return verifyEncryptedSnapshot({directory, key: verifyKey, trustedReceiptSha256: receipt.receiptSha256});}
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'just-speak-envelope-test-'))); roots.push(root);
  source = join(root, 'source'); output = join(root, 'ciphertext'); mkdirSync(source); key = randomBytes(32); files = [];
  addFile('accounts.sqlite', 'SYNTHETIC_PRIVATE_RECORD_7d187a32');
});
afterAll(() => {
  // Only roots created by these synthetic tests; no user data or arbitrary path.
  for (const path of roots) {
    if (resolve(path) !== path || !path.startsWith(realpathSync(tmpdir()) + (process.platform === 'win32' ? '\\' : '/') + 'just-speak-envelope-test-')
      || lstatSync(path).isSymbolicLink() || realpathSync(path) !== path) throw Error('TEST_CLEANUP_BOUNDARY');
    rmSync(path, {recursive: true, force: false});
  }
});

test('ciphertext and encrypted manifest preserve exact approved bytes without plaintext files or key mutation', async () => {
  addFile('empty.json', Buffer.alloc(0)); addFile('large.sqlite', Buffer.alloc(2 * 1024 * 1024 + 17, 97));
  const originalKey = Buffer.from(key), sourceBefore = files.map(f => digest(readFileSync(join(source, f.file))));
  const receipt = await prepare();
  expect(receipt).toMatchObject({fileCount: 3, productionApproval: false, restoreExecuted: false});
  expect(await verify(receipt)).toMatchObject({status: 'ENCRYPTED_BYTES_VERIFIED', fileCount: 3, sourceSha: 'a'.repeat(40), productionApproval: false, restoreExecuted: false});
  expect(key.equals(originalKey)).toBe(true);
  expect(files.map(f => digest(readFileSync(join(source, f.file))))).toEqual(sourceBefore);
  expect(readdirSync(output).sort()).toEqual(['0000.enc', '0001.enc', '0002.enc', 'complete.json', 'manifest.enc']);
  const combined = Buffer.concat(readdirSync(output).map(f => readFileSync(join(output, f))));
  for (const secret of ['SYNTHETIC_PRIVATE_RECORD_7d187a32', 'accounts.sqlite', 'fixture-generation-1', key.toString('hex')]) expect(combined.includes(Buffer.from(secret))).toBe(false);
});

test('a real synthetic SQLite snapshot retains every table, evaluation and quality record without sanitization', async () => {
  unlinkSync(join(source, 'accounts.sqlite')); files = [];
  const db = new Database(join(source, 'gateway.sqlite'));
  db.exec("CREATE TABLE beta_evaluation_items(id TEXT); CREATE TABLE quality_cases(id TEXT); CREATE TABLE beta_prepared_feedback(payload TEXT);");
  db.prepare('INSERT INTO beta_evaluation_items VALUES(?)').run('synthetic-evaluation');
  db.prepare('INSERT INTO quality_cases VALUES(?)').run('synthetic-quality');
  db.prepare('INSERT INTO beta_prepared_feedback VALUES(?)').run('synthetic-feedback'); db.close();
  const content = readFileSync(join(source, 'gateway.sqlite')); files.push({file: 'gateway.sqlite', bytes: content.length, sha256: digest(content)});
  const receipt = await prepare(); expect((await verify(receipt)).plaintextBytes).toBe(content.length);
  expect(readFileSync(join(source, 'gateway.sqlite'))).toEqual(content);
  const check = new Database(join(source, 'gateway.sqlite'), {readonly: true});
  try {for (const table of ['beta_evaluation_items', 'quality_cases', 'beta_prepared_feedback']) expect(check.prepare(`SELECT count(*) AS n FROM ${table}`).get()).toEqual({n: 1});}
  finally {check.close();}
});

test('randomized encryption gives different output and receipts for identical inputs', async () => {
  const first = await prepare(), other = join(root, 'second');
  const second = await encryptSnapshot({...input(), outputDirectory: other});
  expect(first.receiptSha256).not.toBe(second.receiptSha256);
  expect(readFileSync(join(output, '0000.enc'))).not.toEqual(readFileSync(join(other, '0000.enc')));
  await expect(verify(second, other)).resolves.toHaveProperty('status', 'ENCRYPTED_BYTES_VERIFIED');
});

test('wrong key is rejected without writing plaintext or exposing the key or paths', async () => {
  const receipt = await prepare(), before = readdirSync(output);
  await expect(verify(receipt, output, randomBytes(32))).rejects.toThrow(/^SNAPSHOT_IO_OR_AUTHENTICATION_FAILED$/);
  expect(readdirSync(output)).toEqual(before);
});

test.each(['', 'b'.repeat(64)])('trusted receipt mismatch or absence is rejected (%s)', async trustedReceiptSha256 => {
  await prepare();
  await expect(verifyEncryptedSnapshot({directory: output, key, trustedReceiptSha256})).rejects.toThrow(/^SNAPSHOT_/);
});

test.each(['0000.enc', 'manifest.enc', 'complete.json'])('tampering %s is rejected', async file => {
  const receipt = await prepare(), path = join(output, file), bytes = readFileSync(path); bytes[Math.floor(bytes.length / 2)] ^= 1; writeFileSync(path, bytes);
  await expect(verify(receipt)).rejects.toThrow(/^SNAPSHOT_/);
});

test.each(['0000.enc', 'manifest.enc', 'complete.json'])('missing %s is rejected', async file => {
  const receipt = await prepare(); renameSync(join(output, file), join(root, 'retained-missing'));
  await expect(verify(receipt)).rejects.toThrow(/^SNAPSHOT_/);
});

test.each(['0000.enc', 'manifest.enc', 'complete.json'])('truncated %s is rejected', async file => {
  const receipt = await prepare(); truncateSync(join(output, file), 5);
  await expect(verify(receipt)).rejects.toThrow(/^SNAPSHOT_/);
});

test.each(['0000.enc', 'manifest.enc', 'complete.json'])('trailing bytes in %s are rejected', async file => {
  const receipt = await prepare(); appendFileSync(join(output, file), 'extra');
  await expect(verify(receipt)).rejects.toThrow(/^SNAPSHOT_/);
});

test('an unexpected ciphertext file or directory invalidates the set', async () => {
  const receipt = await prepare(); writeFileSync(join(output, 'extra.enc'), 'synthetic');
  await expect(verify(receipt)).rejects.toThrow('SNAPSHOT_FILE_SET_MISMATCH');
});

test('approved inventory is exact, including unexpected or missing source files', async () => {
  writeFileSync(join(source, 'unapproved.sqlite'), 'synthetic');
  await expect(prepare()).rejects.toThrow('SNAPSHOT_FILE_SET_MISMATCH'); expect(existsSync(output)).toBe(false);
  renameSync(join(source, 'unapproved.sqlite'), join(root, 'retained-extra'));
  renameSync(join(source, 'accounts.sqlite'), join(root, 'retained-account'));
  await expect(prepare()).rejects.toThrow('SNAPSHOT_FILE_SET_MISMATCH');
});

test('unexpected directory entries are bounded before reading the whole directory', async () => {
  for (let i = 0; i < 100; i++) writeFileSync(join(source, 'unexpected-' + i), 'synthetic');
  const original = fsp.opendir.bind(fsp); let reads = 0, closed = false;
  const spy = jest.spyOn(fsp, 'opendir').mockImplementation(async (path, options) => {
    const handle = await original(path, options);
    return {read: async () => {reads++; return handle.read();},
      close: async () => {closed = true; await handle.close();}} as typeof handle;
  });
  try {
    await expect(prepare()).rejects.toThrow('SNAPSHOT_FILE_SET_MISMATCH');
    expect(reads).toBe(files.length + 1); expect(closed).toBe(true); expect(existsSync(output)).toBe(false);
  } finally {spy.mockRestore();}
});

test('content with approved size but wrong hash leaves incomplete output without a completion receipt', async () => {
  files[0].sha256 = '0'.repeat(64);
  await expect(prepare()).rejects.toThrow('SNAPSHOT_FILE_CHANGED');
  expect(existsSync(output)).toBe(true); expect(existsSync(join(output, 'complete.json'))).toBe(false);
  await expect(verifyEncryptedSnapshot({directory: output, key, trustedReceiptSha256: 'a'.repeat(64)})).rejects.toThrow(/^SNAPSHOT_/);
});

test('changed source length is rejected without modifying the source', async () => {
  appendFileSync(join(source, files[0].file), 'changed'); const changed = readFileSync(join(source, files[0].file));
  await expect(prepare()).rejects.toThrow('SNAPSHOT_FILE_CHANGED'); expect(readFileSync(join(source, files[0].file))).toEqual(changed);
});

test('existing destination is never reused or overwritten', async () => {
  mkdirSync(output); writeFileSync(join(output, 'keep'), 'existing');
  await expect(prepare()).rejects.toThrow(/^SNAPSHOT_/); expect(readFileSync(join(output, 'keep'), 'utf8')).toBe('existing');
});

test.each(['inside', 'ancestor', 'same'])('overlapping input/output %s is rejected before writing', async relation => {
  const destination = relation === 'inside' ? join(source, 'out') : relation === 'ancestor' ? root : source;
  await expect(encryptSnapshot({...input(), outputDirectory: destination})).rejects.toThrow('SNAPSHOT_OVERLAPPING_PATHS');
});

test.each(['../file', 'C:\\private', 'dir/file', '.env', 'con.sqlite', 'file.', 'file:stream'])('unsafe approved filename %s is rejected', async file => {
  await expect(encryptSnapshot({...input(), files: [{...files[0], file}]})).rejects.toThrow('SNAPSHOT_METADATA_INVALID');
  expect(existsSync(output)).toBe(false);
});

test('case collisions, overlong lists, size bounds and invalid keys are rejected', async () => {
  await expect(encryptSnapshot({...input(), files: [files[0], {...files[0], file: 'Accounts.sqlite'}]})).rejects.toThrow('SNAPSHOT_METADATA_INVALID');
  await expect(encryptSnapshot({...input(), files: Array.from({length: 65}, (_, i) => ({...files[0], file: `store${i}.sqlite`}))})).rejects.toThrow('SNAPSHOT_METADATA_INVALID');
  for (const bytes of [-1, 0.5, 1024 ** 3 + 1]) await expect(encryptSnapshot({...input(), files: [{...files[0], bytes}]})).rejects.toThrow('SNAPSHOT_METADATA_INVALID');
  await expect(encryptSnapshot({...input(), files: Array.from({length: 5}, (_, i) => ({...files[0], file: `store${i}.sqlite`, bytes: 1024 ** 3}))})).rejects.toThrow('SNAPSHOT_METADATA_INVALID');
  await expect(encryptSnapshot({...input(), key: Buffer.alloc(31)})).rejects.toThrow('SNAPSHOT_KEY_INVALID');
});

test('hardlinked source is rejected', async () => {
  linkSync(join(source, files[0].file), join(root, 'source-hardlink'));
  await expect(prepare()).rejects.toThrow('SNAPSHOT_UNSAFE_PATH'); expect(existsSync(output)).toBe(false);
});

test('hardlinked ciphertext is rejected', async () => {
  const receipt = await prepare(); linkSync(join(output, '0000.enc'), join(root, 'output-hardlink'));
  await expect(verify(receipt)).rejects.toThrow('SNAPSHOT_UNSAFE_PATH');
});

test('source directory junction/symlink and linked output parent are rejected', async () => {
  const alias = join(root, 'linked-source'); symlinkSync(source, alias, process.platform === 'win32' ? 'junction' : 'dir');
  await expect(encryptSnapshot({...input(), sourceDirectory: alias})).rejects.toThrow('SNAPSHOT_UNSAFE_PATH');
  const targetParent = join(root, 'real-parent'), aliasParent = join(root, 'linked-parent'); mkdirSync(targetParent);
  symlinkSync(targetParent, aliasParent, process.platform === 'win32' ? 'junction' : 'dir');
  await expect(encryptSnapshot({...input(), outputDirectory: join(aliasParent, 'new')})).rejects.toThrow('SNAPSHOT_UNSAFE_PATH');
  expect(readdirSync(targetParent)).toEqual([]);
});

test('a directory in place of an approved file is rejected', async () => {
  renameSync(join(source, files[0].file), join(root, 'retained-original')); mkdirSync(join(source, files[0].file));
  await expect(prepare()).rejects.toThrow('SNAPSHOT_UNSAFE_PATH');
});

test('mixed ciphertext generations cannot be substituted under a valid receipt', async () => {
  const receipt = await prepare(), second = join(root, 'second');
  await encryptSnapshot({...input(), outputDirectory: second, generation: 'fixture-generation-2'});
  writeFileSync(join(output, '0000.enc'), readFileSync(join(second, '0000.enc')));
  await expect(verify(receipt)).rejects.toThrow('SNAPSHOT_CIPHERTEXT_MISMATCH');
});
