import {createCipheriv, createDecipheriv, createHash, randomBytes} from 'crypto';
import {constants, createReadStream, createWriteStream, promises as fs, Stats} from 'fs';
import {basename, dirname, isAbsolute, join, parse, relative, resolve} from 'path';
import {Readable, Transform, Writable} from 'stream';
import {pipeline} from 'stream/promises';
import Database from 'better-sqlite3';

/** Offline preservation of already quiesced, standalone snapshots only.
 * No live SQLite capture, key storage, ACL or writer-fence adapter. The explicit
 * offline restore below writes only a new private directory and starts no app.
 * The caller must privately stage files, prevent concurrent directory changes,
 * and retain the returned receipt digest independently. Windows mode bits alone
 * do not prove a private ACL. Failed/partial output is deliberately preserved. */
export type ApprovedSnapshotFile = {file: string; bytes: number; sha256: string};
export type EncryptSnapshotInput = {
  sourceDirectory: string; outputDirectory: string; key: Buffer;
  generation: string; sourceSha: string; files: readonly ApprovedSnapshotFile[];
};
type Entry = ApprovedSnapshotFile & {blob: string; encryptedBytes: number; encryptedSha256: string};
type Manifest = {version: 1; generation: string; sourceSha: string; files: Entry[]};
const MAX_FILE = 1024 ** 3, MAX_TOTAL = 4 * 1024 ** 3, MAX_FILES = 64, MAX_MANIFEST = 64 * 1024;
const DIGEST = /^[a-f0-9]{64}$/;
const MANIFEST_AAD = Buffer.from('just-speak-snapshot-manifest-v1');
const hash = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const fail = (code: string): never => {throw new Error('SNAPSHOT_' + code);};
const safeFailure = (error: unknown): never => {
  if (error instanceof Error && /^SNAPSHOT_[A-Z_]+$/.test(error.message)) throw error;
  return fail('IO_OR_AUTHENTICATION_FAILED');
};
function fields(value: object, expected: string[]) {
  if (!value || typeof value !== 'object' || Object.keys(value).sort().join('|') !== expected.sort().join('|')) fail('METADATA_INVALID');
}
function metadata(input: Pick<EncryptSnapshotInput, 'generation' | 'sourceSha' | 'files'>): ApprovedSnapshotFile[] {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(input.generation) || !/^[a-f0-9]{40}$/.test(input.sourceSha)
    || !Array.isArray(input.files) || !input.files.length || input.files.length > MAX_FILES) fail('METADATA_INVALID');
  const files = input.files.map(entry => {
    fields(entry, ['file', 'bytes', 'sha256']);
    if (typeof entry.file !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(entry.file)
      || /[. ]$/.test(entry.file) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(entry.file)
      || !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || entry.bytes > MAX_FILE || !DIGEST.test(entry.sha256)) fail('METADATA_INVALID');
    return {...entry};
  });
  if (new Set(files.map(f => f.file.toLowerCase())).size !== files.length || files.reduce((n, f) => n + f.bytes, 0) > MAX_TOTAL) fail('METADATA_INVALID');
  return files;
}
function keyCopy(key: Buffer) {if (!Buffer.isBuffer(key) || key.length !== 32) fail('KEY_INVALID'); return Buffer.from(key);}
function beneath(child: string, parent: string) {const r = relative(parent, child); return r === '' || (!isAbsolute(r) && r !== '..' && !r.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')));}
async function safePath(path: string, directory: boolean): Promise<Stats> {
  const target = resolve(path); let current = target; let leaf: Stats | undefined;
  for (;;) {
    const stat = await fs.lstat(current);
    if (stat.isSymbolicLink() || (current === target ? (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) : !stat.isDirectory())) fail('UNSAFE_PATH');
    if (current === target) leaf = stat;
    if (current === parse(current).root) break;
    current = dirname(current);
  }
  return leaf!;
}
function same(a: Stats, b: Stats) {return a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs && b.nlink === 1;}
async function exactSet(directory: string, names: string[]) {
  await safePath(directory, true);
  const handle = await fs.opendir(directory), observed: string[] = [];
  try {
    for (let entry; (entry = await handle.read()); ) {
      if (observed.length >= names.length) fail('FILE_SET_MISMATCH');
      observed.push(entry.name);
    }
  } finally {await handle.close();}
  if (observed.sort().join('|') !== [...names].sort().join('|')) fail('FILE_SET_MISMATCH');
  for (const name of names) await safePath(join(directory, name), false);
}
function fileAad(manifest: Pick<Manifest, 'generation' | 'sourceSha'>, file: ApprovedSnapshotFile, blob: string) {
  return Buffer.from(JSON.stringify({version: 1, generation: manifest.generation, sourceSha: manifest.sourceSha, file: file.file, bytes: file.bytes, sha256: file.sha256, blob}));
}
async function digestFile(path: string, expectedBytes: number) {
  const before = await safePath(path, false), handle = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (!same(before, await handle.stat()) || before.size !== expectedBytes) fail('FILE_CHANGED');
    const digest = createHash('sha256'); let bytes = 0;
    for await (const part of createReadStream(path, {fd: handle.fd, autoClose: false})) {
      bytes += part.length; if (bytes > expectedBytes) fail('FILE_CHANGED'); digest.update(part);
    }
    if (bytes !== expectedBytes || !same(before, await handle.stat()) || !same(before, await safePath(path, false))) fail('FILE_CHANGED');
    return digest.digest('hex');
  } finally {await handle.close();}
}
function sealSmall(plaintext: Buffer, key: Buffer) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv); cipher.setAAD(MANIFEST_AAD);
  return Buffer.concat([iv, cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
}
function openSmall(ciphertext: Buffer, key: Buffer) {
  if (ciphertext.length < 28 || ciphertext.length > MAX_MANIFEST) fail('MANIFEST_INVALID');
  const decipher = createDecipheriv('aes-256-gcm', key, ciphertext.subarray(0, 12));
  decipher.setAAD(MANIFEST_AAD); decipher.setAuthTag(ciphertext.subarray(-16));
  return Buffer.concat([decipher.update(ciphertext.subarray(12, -16)), decipher.final()]);
}
async function encryptFile(source: string, target: string, file: ApprovedSnapshotFile, key: Buffer, aad: Buffer): Promise<Entry> {
  const before = await safePath(source, false);
  if (before.size !== file.bytes) fail('FILE_CHANGED');
  const input = await fs.open(source, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (!same(before, await input.stat())) fail('FILE_CHANGED');
    const output = await fs.open(target, 'wx', 0o600);
    try {
      const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv), digest = createHash('sha256');
      cipher.setAAD(aad); let bytes = 0;
      const observe = new Transform({transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > file.bytes) {callback(new Error('SNAPSHOT_FILE_CHANGED')); return;}
        digest.update(chunk); callback(null, chunk);
      }});
      await output.write(iv);
      await pipeline(createReadStream(source, {fd: input.fd, autoClose: false}), observe, cipher,
        createWriteStream(target, {fd: output.fd, start: 12, autoClose: false}));
      if (bytes !== file.bytes || digest.digest('hex') !== file.sha256 || !same(before, await input.stat()) || !same(before, await safePath(source, false))) fail('FILE_CHANGED');
      await output.write(cipher.getAuthTag(), 0, 16, 12 + bytes); await output.sync();
    } finally {await output.close();}
  } finally {await input.close();}
  const encryptedBytes = file.bytes + 28;
  return {...file, blob: basename(target), encryptedBytes, encryptedSha256: await digestFile(target, encryptedBytes)};
}
async function verifyEntry(directory: string, manifest: Manifest, entry: Entry, key: Buffer) {
  const path = join(directory, entry.blob);
  if (await digestFile(path, entry.encryptedBytes) !== entry.encryptedSha256) fail('CIPHERTEXT_MISMATCH');
  const before = await safePath(path, false), input = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (!same(before, await input.stat())) fail('FILE_CHANGED');
    const iv = Buffer.alloc(12), tag = Buffer.alloc(16);
    if ((await input.read(iv, 0, 12, 0)).bytesRead !== 12 || (await input.read(tag, 0, 16, entry.encryptedBytes - 16)).bytesRead !== 16) fail('CIPHERTEXT_MISMATCH');
    const decipher = createDecipheriv('aes-256-gcm', key, iv), digest = createHash('sha256'); let bytes = 0;
    decipher.setAAD(fileAad(manifest, entry, entry.blob)); decipher.setAuthTag(tag);
    const discard = new Writable({write(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length;
      if (bytes > entry.bytes) {callback(new Error('SNAPSHOT_PLAINTEXT_MISMATCH')); return;}
      digest.update(chunk); callback();
    }});
    if (entry.bytes === 0) await pipeline(Readable.from([]), decipher, discard);
    else await pipeline(createReadStream(path, {fd: input.fd, start: 12, end: entry.encryptedBytes - 17, autoClose: false}), decipher, discard);
    if (bytes !== entry.bytes || digest.digest('hex') !== entry.sha256 || !same(before, await input.stat()) || !same(before, await safePath(path, false))) fail('PLAINTEXT_MISMATCH');
  } finally {await input.close();}
}
async function writePrivate(path: string, data: Buffer | string) {
  const handle = await fs.open(path, 'wx', 0o600);
  try {await handle.writeFile(data); await handle.sync();} finally {await handle.close();}
}
async function readSmall(path: string, max: number) {
  const before = await safePath(path, false), handle = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (before.size > max || !same(before, await handle.stat())) fail('FILE_CHANGED');
    const bytes = Buffer.alloc(before.size + 1), result = await handle.read(bytes, 0, bytes.length, 0);
    if (result.bytesRead !== before.size || !same(before, await handle.stat()) || !same(before, await safePath(path, false))) fail('FILE_CHANGED');
    return bytes.subarray(0, before.size);
  } finally {await handle.close();}
}
/** Returns a receipt only after all ciphertext can be authenticated and hashed.
 * This says nothing about SQLite consistency, scope completeness or freshness. */
export async function encryptSnapshot(input: EncryptSnapshotInput) {
  let key: Buffer | undefined;
  try {
    key = keyCopy(input.key); const files = metadata(input), source = resolve(input.sourceDirectory), output = resolve(input.outputDirectory);
    const manifest: Manifest = {version: 1, generation: input.generation, sourceSha: input.sourceSha, files: []};
    if (beneath(source, output) || beneath(output, source)) fail('OVERLAPPING_PATHS');
    await exactSet(source, files.map(f => f.file)); await safePath(dirname(output), true);
    // mkdir without recursive creation fails if the target already exists.
    await fs.mkdir(output, {mode: 0o700}); await safePath(output, true);
    for (const [index, file] of files.entries()) {
      const blob = String(index).padStart(4, '0') + '.enc';
      manifest.files.push(await encryptFile(join(source, file.file), join(output, blob), file, key, fileAad(manifest, file, blob)));
    }
    await exactSet(source, files.map(f => f.file));
    // Recheck the entire input set after capture, not merely each file in isolation.
    for (const file of files) if (await digestFile(join(source, file.file), file.bytes) !== file.sha256) fail('FILE_CHANGED');
    for (const entry of manifest.files) await verifyEntry(output, manifest, entry, key);
    const encryptedManifest = sealSmall(Buffer.from(JSON.stringify(manifest)), key);
    if (encryptedManifest.length > MAX_MANIFEST) fail('MANIFEST_INVALID');
    await writePrivate(join(output, 'manifest.enc'), encryptedManifest);
    await exactSet(output, [...manifest.files.map(f => f.blob), 'manifest.enc']);
    const receipt = JSON.stringify({version: 1, manifestSha256: hash(encryptedManifest)});
    await writePrivate(join(output, 'complete.json'), receipt);
    return Object.freeze({receiptSha256: hash(receipt), fileCount: files.length,
      plaintextBytes: files.reduce((n, f) => n + f.bytes, 0), productionApproval: false as const, restoreExecuted: false as const});
  } catch (error) {return safeFailure(error);} finally {key?.fill(0);}
}
/** Authenticates/decrypts to hash/discard only. Never writes decrypted files. */
export async function verifyEncryptedSnapshot(input: {directory: string; key: Buffer; trustedReceiptSha256: string}) {
  let key: Buffer | undefined;
  try {
    key = keyCopy(input.key); const directory = resolve(input.directory);
    if (!DIGEST.test(input.trustedReceiptSha256)) fail('TRUSTED_RECEIPT_REQUIRED');
    await safePath(directory, true);
    const receiptPath = join(directory, 'complete.json'), receiptStat = await safePath(receiptPath, false);
    if (receiptStat.size > 256) fail('RECEIPT_INVALID');
    const receiptBytes = await readSmall(receiptPath, 256);
    if (hash(receiptBytes) !== input.trustedReceiptSha256) fail('RECEIPT_MISMATCH');
    const receipt = JSON.parse(receiptBytes.toString('utf8')); fields(receipt, ['version', 'manifestSha256']);
    if (receipt.version !== 1 || !DIGEST.test(receipt.manifestSha256)) fail('RECEIPT_INVALID');
    const manifestPath = join(directory, 'manifest.enc'), manifestStat = await safePath(manifestPath, false);
    if (manifestStat.size > MAX_MANIFEST) fail('MANIFEST_INVALID');
    const ciphertext = await readSmall(manifestPath, MAX_MANIFEST);
    if (hash(ciphertext) !== receipt.manifestSha256) fail('MANIFEST_MISMATCH');
    const plaintext = openSmall(ciphertext, key); let manifest: Manifest;
    try {manifest = JSON.parse(plaintext.toString('utf8'));} finally {plaintext.fill(0);}
    fields(manifest, ['version', 'generation', 'sourceSha', 'files']);
    if (manifest.version !== 1 || !Array.isArray(manifest.files)) fail('MANIFEST_INVALID');
    const files = metadata({...manifest, files: manifest.files.map(e => ({file: e.file, bytes: e.bytes, sha256: e.sha256}))});
    manifest.files.forEach((entry, index) => {
      fields(entry, ['file', 'bytes', 'sha256', 'blob', 'encryptedBytes', 'encryptedSha256']);
      if (entry.blob !== String(index).padStart(4, '0') + '.enc' || entry.encryptedBytes !== entry.bytes + 28 || !DIGEST.test(entry.encryptedSha256)) fail('MANIFEST_INVALID');
    });
    await exactSet(directory, ['complete.json', 'manifest.enc', ...manifest.files.map(f => f.blob)]);
    for (const entry of manifest.files) await verifyEntry(directory, manifest, entry, key);
    await exactSet(directory, ['complete.json', 'manifest.enc', ...manifest.files.map(f => f.blob)]);
    if (hash(await readSmall(receiptPath, 256)) !== input.trustedReceiptSha256 || hash(await readSmall(manifestPath, MAX_MANIFEST)) !== receipt.manifestSha256) fail('FILE_CHANGED');
    return Object.freeze({status: 'ENCRYPTED_BYTES_VERIFIED' as const, generation: manifest.generation, sourceSha: manifest.sourceSha,
      fileCount: files.length, plaintextBytes: files.reduce((n, f) => n + f.bytes, 0), productionApproval: false as const, restoreExecuted: false as const});
  } catch (error) {return safeFailure(error);} finally {key?.fill(0);}
}

/** This baseline must come from the trusted capture/operator record, not from
 * the encrypted package being restored. Its digest is retained independently. */
export type SnapshotRestoreBaseline = {
  version: 1; generation: string; sourceSha: string; snapshotReceiptSha256: string;
  files: Array<ApprovedSnapshotFile & {schemaSha256: string; tables: Array<{table: string; rows: number}>}>;
};
export type RestoreEncryptedSnapshotInput = {
  directory: string; outputDirectory: string; key: Buffer; trustedReceiptSha256: string;
  baseline: SnapshotRestoreBaseline; trustedBaselineSha256: string;
  mode: 'linux-private' | 'windows-private' | 'synthetic-only';
  /** Trusted native ACL boundary supplied by the reviewed Windows wrapper.
   * This is not an untrusted request field or proof of OS/network isolation. */
  windowsBoundary?: WindowsRestoreBoundary;
  limits: {maxFileBytes: number; maxTotalBytes: number; timeoutMs: number}; signal?: AbortSignal;
};
export type WindowsRestoreBoundary = {
  kind: 'windows-private-boundary-v1';
  createDirectory: (path: string) => Promise<void>;
  assertPath: (path: string, directory: boolean) => Promise<void>;
};
function restoreBaseline(value: SnapshotRestoreBaseline): SnapshotRestoreBaseline {
  const copy = structuredClone(value);
  fields(copy, ['version', 'generation', 'sourceSha', 'snapshotReceiptSha256', 'files']);
  if (copy.version !== 1 || !DIGEST.test(copy.snapshotReceiptSha256)) fail('RESTORE_BASELINE_INVALID');
  metadata({...copy, files: copy.files.map(f => ({file: f.file, bytes: f.bytes, sha256: f.sha256}))});
  for (const file of copy.files) {
    fields(file, ['file', 'bytes', 'sha256', 'schemaSha256', 'tables']);
    if (!file.file.endsWith('.sqlite') || file.bytes < 512 || !DIGEST.test(file.schemaSha256)
      || !Array.isArray(file.tables) || file.tables.length > 4096) fail('RESTORE_BASELINE_INVALID');
    for (const table of file.tables) {
      fields(table, ['table', 'rows']);
      if (!/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(table.table) || !Number.isSafeInteger(table.rows) || table.rows < 0) fail('RESTORE_BASELINE_INVALID');
    }
    if (new Set(file.tables.map(t => t.table.toLowerCase())).size !== file.tables.length) fail('RESTORE_BASELINE_INVALID');
    file.tables.sort((a, b) => a.table < b.table ? -1 : a.table > b.table ? 1 : 0);
  }
  copy.files.sort((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : 0); return copy;
}
export function snapshotRestoreBaselineSha256(value: SnapshotRestoreBaseline) {
  try {
    const b = restoreBaseline(value);
    return hash(JSON.stringify(['snapshot-restore-baseline-v1', b.generation, b.sourceSha, b.snapshotReceiptSha256,
      b.files.map(f => [f.file, f.bytes, f.sha256, f.schemaSha256, f.tables.map(t => [t.table, t.rows])])]));
  } catch (error) {return safeFailure(error);}
}
async function restorePrivatePath(path: string, directory: boolean, mode: RestoreEncryptedSnapshotInput['mode'], boundary?: WindowsRestoreBoundary) {
  const stat = await safePath(path, directory);
  if (mode === 'linux-private' && (stat.uid !== process.getuid!() || (stat.mode & 0o777) !== (directory ? 0o700 : 0o600))) fail('RESTORE_PRIVATE_BOUNDARY');
  if (mode === 'windows-private') {
    await boundary!.assertPath(path, directory);
    const after = await safePath(path, directory);
    if (stat.dev !== after.dev || stat.ino !== after.ino || (!directory && !same(stat, after))) fail('RESTORE_PRIVATE_BOUNDARY');
  }
  return stat;
}
async function decryptRestoreEntry(directory: string, target: string, manifest: Manifest, entry: Entry, key: Buffer,
  mode: RestoreEncryptedSnapshotInput['mode'], check: () => void, boundary?: WindowsRestoreBoundary) {
  const source = join(directory, entry.blob);
  if (await digestFile(source, entry.encryptedBytes) !== entry.encryptedSha256) fail('CIPHERTEXT_MISMATCH');
  const before = await safePath(source, false), input = await fs.open(source, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (!same(before, await input.stat())) fail('FILE_CHANGED');
    const iv = Buffer.alloc(12), tag = Buffer.alloc(16);
    if ((await input.read(iv, 0, 12, 0)).bytesRead !== 12 || (await input.read(tag, 0, 16, entry.encryptedBytes - 16)).bytesRead !== 16) fail('CIPHERTEXT_MISMATCH');
    const output = await fs.open(target, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), 0o600);
    try {
      await restorePrivatePath(target, false, mode, boundary);
      const decipher = createDecipheriv('aes-256-gcm', key, iv), digest = createHash('sha256'); let bytes = 0;
      decipher.setAAD(fileAad(manifest, entry, entry.blob)); decipher.setAuthTag(tag);
      const sink = new Writable({write(chunk: Buffer, _encoding, callback) {
        void (async () => {
          try {
            check(); bytes += chunk.length; if (bytes > entry.bytes) fail('PLAINTEXT_MISMATCH'); digest.update(chunk);
            let offset = 0; while (offset < chunk.length) {check(); const written = await output.write(chunk, offset, chunk.length - offset); if (!written.bytesWritten) fail('RESTORE_WRITE_FAILED'); offset += written.bytesWritten;}
          } finally {chunk.fill(0);}
        })().then(() => callback(), error => callback(error));
      }});
      await pipeline(createReadStream(source, {fd: input.fd, start: 12, end: entry.encryptedBytes - 17, autoClose: false}), decipher, sink);
      check();
      if (bytes !== entry.bytes || digest.digest('hex') !== entry.sha256 || !same(before, await input.stat()) || !same(before, await safePath(source, false))) fail('PLAINTEXT_MISMATCH');
      await output.sync();
    } finally {await output.close();}
  } finally {await input.close();}
  if (await digestFile(target, entry.bytes) !== entry.sha256) fail('PLAINTEXT_MISMATCH');
}
async function validateRestoredSqlite(path: string, expected: SnapshotRestoreBaseline['files'][number], check: () => void) {
  const handle = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const header = Buffer.alloc(100); if ((await handle.read(header, 0, 100, 0)).bytesRead !== 100
      || header.subarray(0, 16).toString('binary') !== 'SQLite format 3\0' || header[18] !== 1 || header[19] !== 1) fail('RESTORE_STANDALONE_SQLITE_REQUIRED');
  } finally {await handle.close();}
  check(); const database = new Database(path, {readonly: true, fileMustExist: true, timeout: 0});
  try {
    database.pragma('trusted_schema = OFF'); database.pragma('query_only = ON'); database.pragma('temp_store = MEMORY');
    if (database.pragma('integrity_check(1)', {simple: true}) !== 'ok' || database.prepare('PRAGMA foreign_key_check').get()) fail('RESTORE_SQLITE_INTEGRITY');
    check();
    const rows = database.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name LIMIT 4097').all() as Array<{type: string; name: string; tbl_name: string; sql: string | null}>;
    const schema = JSON.stringify({applicationId: database.pragma('application_id', {simple: true}), userVersion: database.pragma('user_version', {simple: true}), rows});
    if (rows.length > 4096 || Buffer.byteLength(schema) > 1024 * 1024 || hash(schema) !== expected.schemaSha256) fail('RESTORE_SCHEMA_MISMATCH');
    const tables = rows.filter(r => r.type === 'table').map(r => r.name).sort();
    if (JSON.stringify(tables) !== JSON.stringify(expected.tables.map(t => t.table).sort())) fail('RESTORE_TABLE_SET_MISMATCH');
    for (const table of expected.tables) {
      check(); const count = database.prepare('SELECT count(*) AS n FROM "' + table.table + '"').get() as {n: number};
      if (count.n !== table.rows) fail('RESTORE_ROW_COUNT_MISMATCH');
    }
    check();
  } finally {database.close();}
  if (await digestFile(path, expected.bytes) !== expected.sha256) fail('RESTORE_FILE_CHANGED');
}

/** Offline restore only. The whole package is authenticated before creating
 * plaintext; individual entries are authenticated again while writing the new
 * private incomplete directory. No consumer callback/runtime is invoked. The
 * `data` directory MUST NOT be consumed unless this call succeeds AND its final
 * receipt matches the returned digest retained independently by the caller.
 * Receipt existence/content alone is never success evidence: a failed write,
 * sync, close or postcheck can leave a partial or complete receipt. All output
 * remains on failure; this is not atomic publication. Same-user filesystem
 * access is not OS isolation: an external operator must exclude concurrent
 * consumers and mutations. Windows requires the separately reviewed native ACL
 * boundary; mode bits and a mode string alone never authorize restoration.
 * Timeout checks occur between authentication phases, during restore streaming
 * and between SQLite operations, not as a native SQLite
 * interrupt or OS process deadline; production requires an external supervisor.
 */
export async function restoreEncryptedSnapshot(input: RestoreEncryptedSnapshotInput) {
  let key: Buffer | undefined;
  try {
    if (!input || !['linux-private', 'windows-private', 'synthetic-only'].includes(input.mode)) fail('RESTORE_PRIVACY_MODE_REQUIRED');
    if (input.mode === 'linux-private' && (process.platform !== 'linux' || !process.getuid)) fail('RESTORE_WINDOWS_ACL_ADAPTER_REQUIRED');
    const boundary = input.windowsBoundary;
    if (input.mode === 'windows-private' && (process.platform !== 'win32' || boundary?.kind !== 'windows-private-boundary-v1'
      || typeof boundary.createDirectory !== 'function' || typeof boundary.assertPath !== 'function')) fail('RESTORE_WINDOWS_ACL_ADAPTER_REQUIRED');
    if (input.mode !== 'windows-private' && boundary !== undefined) fail('RESTORE_PRIVACY_MODE_REQUIRED');
    const baseline = restoreBaseline(input.baseline), baselineSha256 = snapshotRestoreBaselineSha256(baseline);
    if (!DIGEST.test(input.trustedBaselineSha256) || input.trustedBaselineSha256 !== baselineSha256
      || !DIGEST.test(input.trustedReceiptSha256) || baseline.snapshotReceiptSha256 !== input.trustedReceiptSha256) fail('RESTORE_TRUST_BINDING');
    fields(input.limits, ['maxFileBytes', 'maxTotalBytes', 'timeoutMs']); const limits = {...input.limits};
    if (![limits.maxFileBytes, limits.maxTotalBytes, limits.timeoutMs].every(n => Number.isSafeInteger(n) && n > 0)
      || limits.maxFileBytes > MAX_FILE || limits.maxTotalBytes > MAX_TOTAL || limits.maxTotalBytes < limits.maxFileBytes || limits.timeoutMs > 300000
      || baseline.files.some(f => f.bytes > limits.maxFileBytes) || baseline.files.reduce((n, f) => n + f.bytes, 0) > limits.maxTotalBytes) fail('RESTORE_LIMITS_INVALID');
    const start = Date.now(), check = () => {if (input.signal?.aborted || Date.now() - start >= limits.timeoutMs) fail('RESTORE_ABORTED_OR_TIMEOUT');};
    const directory = resolve(input.directory), output = resolve(input.outputDirectory), data = join(output, 'data');
    if (!isAbsolute(input.directory) || !isAbsolute(input.outputDirectory) || directory !== input.directory || output !== input.outputDirectory
      || beneath(directory, output) || beneath(output, directory)) fail('OVERLAPPING_PATHS');
    check(); key = keyCopy(input.key);
    await restorePrivatePath(dirname(output), true, input.mode, boundary);
    const verified = await verifyEncryptedSnapshot({directory, key, trustedReceiptSha256: input.trustedReceiptSha256});
    check();
    if (verified.generation !== baseline.generation || verified.sourceSha !== baseline.sourceSha) fail('RESTORE_TRUST_BINDING');
    const receiptBytes = await readSmall(join(directory, 'complete.json'), 256);
    if (hash(receiptBytes) !== input.trustedReceiptSha256) fail('RECEIPT_MISMATCH');
    const receipt = JSON.parse(receiptBytes.toString('utf8')), sealed = await readSmall(join(directory, 'manifest.enc'), MAX_MANIFEST);
    if (hash(sealed) !== receipt.manifestSha256) fail('MANIFEST_MISMATCH');
    const opened = openSmall(sealed, key); let manifest: Manifest;
    try {manifest = JSON.parse(opened.toString('utf8'));} finally {opened.fill(0);}
    const approved = new Map(baseline.files.map(f => [f.file, f]));
    if (manifest.files.length !== approved.size || manifest.files.some(f => !approved.has(f.file)
      || approved.get(f.file)!.bytes !== f.bytes || approved.get(f.file)!.sha256 !== f.sha256)) fail('RESTORE_FILE_SET_MISMATCH');
    // No recursive mkdir or reuse: any existing output is a collision.
    if (boundary) await boundary.createDirectory(output); else await fs.mkdir(output, {mode: 0o700});
    const outputStat = await restorePrivatePath(output, true, input.mode, boundary);
    if (boundary) await boundary.createDirectory(data); else await fs.mkdir(data, {mode: 0o700});
    const dataStat = await restorePrivatePath(data, true, input.mode, boundary);
    const checkDirectories = async () => {
      check(); const a = await restorePrivatePath(output, true, input.mode, boundary), b = await restorePrivatePath(data, true, input.mode, boundary);
      if (a.dev !== outputStat.dev || a.ino !== outputStat.ino || b.dev !== dataStat.dev || b.ino !== dataStat.ino) fail('RESTORE_OUTPUT_CHANGED');
    };
    for (const entry of manifest.files) {
      await checkDirectories(); await decryptRestoreEntry(directory, join(data, entry.file), manifest, entry, key, input.mode, check, boundary);
    }
    await exactSet(data, baseline.files.map(f => f.file));
    for (const file of baseline.files) {await checkDirectories(); await restorePrivatePath(join(data, file.file), false, input.mode, boundary); await validateRestoredSqlite(join(data, file.file), file, check);}
    await verifyEncryptedSnapshot({directory, key, trustedReceiptSha256: input.trustedReceiptSha256});
    await checkDirectories(); await exactSet(data, baseline.files.map(f => f.file));
    for (const file of baseline.files) if (await digestFile(join(data, file.file), file.bytes) !== file.sha256) fail('RESTORE_FILE_CHANGED');
    if ((await fs.readdir(output)).join('|') !== 'data') fail('RESTORE_OUTPUT_CHANGED');
    const completed = JSON.stringify({version: 1, status: 'OFFLINE_SQLITE_RESTORE_VERIFIED', snapshotReceiptSha256: input.trustedReceiptSha256,
      baselineSha256, fileCount: baseline.files.length, plaintextBytes: verified.plaintextBytes, privacy: input.mode,
      productionApproval: false, applicationStarted: false, independentFreshnessVerified: false});
    await checkDirectories(); await writePrivate(join(output, 'restore-complete.json'), completed);
    await restorePrivatePath(join(output, 'restore-complete.json'), false, input.mode, boundary);
    return Object.freeze({status: 'OFFLINE_SQLITE_RESTORE_VERIFIED' as const, receiptSha256: hash(completed), baselineSha256,
      fileCount: baseline.files.length, plaintextBytes: verified.plaintextBytes, restoreExecuted: true as const,
      privacy: input.mode === 'synthetic-only' ? 'NONPRODUCTION_FILESYSTEM_ONLY' as const : input.mode === 'windows-private'
        ? 'WINDOWS_ACL_VERIFIED_NOT_OS_ISOLATION' as const : 'LINUX_OWNER_MODE_VERIFIED_NOT_OS_ISOLATION' as const,
      productionApproval: false as const, applicationStarted: false as const, independentFreshnessVerified: false as const});
  } catch (error) {return safeFailure(error);} finally {key?.fill(0);}
}
