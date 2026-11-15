import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {constants, createReadStream, promises as fs, Stats} from 'fs';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'path';
import {endianness} from 'os';
import {AccountRecoveryInventoryEntry, assertAccountRecoveryInventory} from '../../src/server/accounts/accountRecoveryInventory';
import type {ApprovedSnapshotFile} from './encryptedSnapshot';

export type RecoveryCaptureMode = 'linux-private' | 'synthetic-only';
export type AllWriterHoldReceipt = Readonly<{
  scope: 'ALL_WRITERS'; receiptSha256: string; sourceSha: string; generation: string;
  inventorySha256: string; pendingWriters: 0;
}>;
/** A trusted operator adapter must independently prove every process/provider
 * writer is fenced. A local drain receipt or caller boolean is not that proof.
 * It must reject stale receipt/source/generation, pending work or lost HOLD. */
export type SqliteCapturePorts = {
  hold: AllWriterHoldReceipt;
  assertHeld(receipt: AllWriterHoldReceipt): Promise<void>;
};
export type SqliteSnapshotCaptureInput = {
  sourceDirectory: string; outputDirectory: string; generation: string; sourceSha: string;
  inventory: readonly AccountRecoveryInventoryEntry[];
  /** Exact separately approved main DB + existing sidecar set, not a glob. */
  approvedFiles: readonly ApprovedSnapshotFile[];
  mode: RecoveryCaptureMode;
  /** Explicitly distinguish persistent DB/WAL data from SQLite reader marks.
   * The latter policy needs its own reviewed production execution statement. */
  shmPolicy: 'strict-byte-identical' | 'sqlite-reader-mark-only';
  /** Explicit execution bounds supplied by the operator; none imply approval. */
  limits: {maxFileBytes: number; maxTotalBytes: number; timeoutMs: number};
  signal?: AbortSignal;
};
const sha = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const digestPattern = /^[a-f0-9]{64}$/;
const fail = (code: string): never => {throw Error('SQLITE_CAPTURE_' + code);};
const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object'
  && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
  && Object.values(Object.getOwnPropertyDescriptors(value)).every(d => 'value' in d);
function exact(value: unknown, names: string[]) {
  if (!plain(value) || Object.keys(value).sort().join('|') !== [...names].sort().join('|')) fail('METADATA_INVALID');
}
function inventoryCopy(inventory: readonly AccountRecoveryInventoryEntry[]) {
  if (!Array.isArray(inventory)) fail('INVENTORY_INVALID');
  for (const entry of inventory) exact(entry, ['scope', 'file', 'role', 'keyFamily']);
  try {assertAccountRecoveryInventory(inventory, inventory.map(e => e.file));} catch {fail('INVENTORY_INVALID');}
  return inventory.map(e => Object.freeze({...e})).sort((a, b) => a.scope.localeCompare(b.scope));
}
export function sqliteCaptureInventorySha256(inventory: readonly AccountRecoveryInventoryEntry[]) {
  return sha(JSON.stringify(inventoryCopy(inventory)));
}
function privateMode(stat: Stats, mode: RecoveryCaptureMode, directory: boolean) {
  if (mode === 'linux-private' && (stat.uid !== process.getuid!() || (stat.mode & 0o777) !== (directory ? 0o700 : 0o600))) fail('PRIVATE_BOUNDARY');
}
async function checkedPath(file: string, directory: boolean, mode: RecoveryCaptureMode, privateLeaf = true) {
  if (!isAbsolute(file) || resolve(file) !== file) fail('PATH_INVALID');
  let leaf!: Stats;
  for (let at = file; ; at = dirname(at)) {
    const st = await fs.lstat(at);
    if (st.isSymbolicLink() || (at === file ? (directory ? !st.isDirectory() : !st.isFile() || st.nlink !== 1) : !st.isDirectory())) fail('PATH_BOUNDARY');
    if (at === file) {leaf = st; if (privateLeaf) privateMode(st, mode, directory);}
    if (dirname(at) === at) break;
  }
  if (await fs.realpath(file) !== file) fail('PATH_BOUNDARY');
  return leaf;
}
const identity = (a: Stats, b: Stats) => a.dev === b.dev && a.ino === b.ino;
const unchanged = (a: Stats, b: Stats) => identity(a, b) && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs && b.nlink === 1;
const within = (child: string, parent: string) => {const rel = relative(parent, child); return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep));};
async function names(directory: string, maximum: number) {
  const opened = await fs.opendir(directory), result: string[] = [];
  try {for (let entry; (entry = await opened.read()); ) {if (result.length >= maximum) fail('FILE_SET_MISMATCH'); result.push(entry.name);}}
  finally {await opened.close();}
  return result.sort();
}
async function fileDigest(file: string, mode: RecoveryCaptureMode, maximum: number, checkTime: () => void) {
  const before = await checkedPath(file, false, mode);
  if (before.size > maximum) fail('SIZE_LIMIT');
  const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (!unchanged(before, await handle.stat())) fail('INPUT_CHANGED');
    const digest = createHash('sha256'), stable = createHash('sha256'), header = Buffer.alloc(136); let bytes = 0;
    for await (const chunk of createReadStream(file, {fd: handle.fd, autoClose: false})) {
      checkTime(); const offset = bytes; bytes += chunk.length; if (bytes > maximum || bytes > before.size) fail('INPUT_CHANGED'); digest.update(chunk);
      if (offset < header.length) chunk.copy(header, offset, 0, Math.min(chunk.length, header.length - offset));
      // WAL-index reader slots 1..4 only. The unused slot 0, checkpoint state,
      // duplicated headers, lock bytes and every other byte remain protected.
      if (offset < 120 && bytes > 104) {
        const masked = Buffer.from(chunk); masked.fill(0, Math.max(0, 104 - offset), Math.min(masked.length, 120 - offset)); stable.update(masked); masked.fill(0);
      } else stable.update(chunk);
    }
    if (bytes !== before.size || !unchanged(before, await handle.stat()) || !unchanged(before, await checkedPath(file, false, mode))) fail('INPUT_CHANGED');
    return {bytes, sha256: digest.digest('hex'), stableSha256: stable.digest('hex'), header, stat: before};
  } finally {await handle.close();}
}
function schemaDigest(database: Database.Database) {
  const rows = database.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name LIMIT 4097').all();
  const schema = JSON.stringify({applicationId: database.pragma('application_id', {simple: true}),
    userVersion: database.pragma('user_version', {simple: true}), rows});
  if (rows.length > 4096 || Buffer.byteLength(schema) > 1024 * 1024) fail('SCHEMA_LIMIT');
  return sha(schema);
}

/** SQLite's backup API produces standalone copies while the external writer
 * lease stays held. No raw active DB copy, checkpoint, VACUUM, migration or
 * automatic cleanup occurs. Partial copies remain on every failure. This is a
 * capture port, not proof that the caller implemented an all-writer fence. */
export async function captureSqliteSnapshots(input: SqliteSnapshotCaptureInput, ports: SqliteCapturePorts) {
  try {
    if (!input || !['linux-private', 'synthetic-only'].includes(input.mode) || !['strict-byte-identical', 'sqlite-reader-mark-only'].includes(input.shmPolicy)
      || input.mode === 'linux-private' && (process.platform !== 'linux' || !process.getuid)
      || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(input.generation) || !/^[a-f0-9]{40}$/.test(input.sourceSha)) fail('INPUT_INVALID');
    const {sourceDirectory: source, outputDirectory: output, mode, generation, sourceSha, signal, shmPolicy} = input;
    exact(input.limits, ['maxFileBytes', 'maxTotalBytes', 'timeoutMs']);
    const limits = {...input.limits};
    if (!Number.isSafeInteger(limits.maxFileBytes) || limits.maxFileBytes < 512 || limits.maxFileBytes > 1024 ** 3
      || !Number.isSafeInteger(limits.maxTotalBytes) || limits.maxTotalBytes < limits.maxFileBytes || limits.maxTotalBytes > 4 * 1024 ** 3
      || !Number.isSafeInteger(limits.timeoutMs) || limits.timeoutMs < 1 || limits.timeoutMs > 300000) fail('LIMITS_INVALID');
    if (!isAbsolute(source) || !isAbsolute(output) || resolve(source) !== source || resolve(output) !== output
      || within(source, output) || within(output, source)) fail('PATH_OVERLAP_OR_INVALID');
    const inventory = inventoryCopy(input.inventory), inventorySha256 = sqliteCaptureInventorySha256(inventory);
    if (!Array.isArray(input.approvedFiles) || !input.approvedFiles.length || input.approvedFiles.length > inventory.length * 4) fail('FILE_SET_MISMATCH');
    const approved = input.approvedFiles.map(entry => {
      exact(entry, ['file', 'bytes', 'sha256']);
      if (typeof entry.file !== 'string' || !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || entry.bytes > limits.maxFileBytes || !digestPattern.test(entry.sha256)) fail('METADATA_INVALID');
      return Object.freeze({...entry});
    }).sort((a, b) => a.file.localeCompare(b.file));
    try {assertAccountRecoveryInventory(inventory, approved.map(e => e.file));} catch {fail('FILE_SET_MISMATCH');}
    if (approved.reduce((total, e) => total + e.bytes, 0) > limits.maxTotalBytes) fail('SIZE_LIMIT');
    exact(ports?.hold, ['scope', 'receiptSha256', 'sourceSha', 'generation', 'inventorySha256', 'pendingWriters']);
    const hold = Object.freeze({...ports.hold});
    if (hold.scope !== 'ALL_WRITERS' || hold.pendingWriters !== 0 || !digestPattern.test(hold.receiptSha256)
      || hold.sourceSha !== sourceSha || hold.generation !== generation || hold.inventorySha256 !== inventorySha256 || typeof ports.assertHeld !== 'function') fail('HOLD_RECEIPT_INVALID');
    const started = performance.now();
    const checkTime = () => {if (signal?.aborted) fail('ABORTED'); if (performance.now() - started > limits.timeoutMs) fail('TIME_LIMIT');};
    const assertHeld = async () => {
      checkTime(); let timer: ReturnType<typeof setTimeout> | undefined, aborted: (() => void) | undefined;
      try {
        await new Promise<void>((done, reject) => {
          timer = setTimeout(() => reject(Error('SQLITE_CAPTURE_TIME_LIMIT')), Math.max(1, limits.timeoutMs - (performance.now() - started)));
          aborted = () => reject(Error('SQLITE_CAPTURE_ABORTED')); signal?.addEventListener('abort', aborted, {once: true});
          Promise.resolve().then(() => ports.assertHeld(hold)).then(done, () => reject(Error('SQLITE_CAPTURE_HOLD_NOT_VERIFIED')));
        });
      } finally {if (timer) clearTimeout(timer); if (aborted) signal?.removeEventListener('abort', aborted);}
      checkTime();
    };
    await assertHeld();
    const sourceIdentity = await checkedPath(source, true, mode);
    await checkedPath(dirname(output), true, mode);
    type DigestResult = Awaited<ReturnType<typeof fileDigest>>;
    const before = new Map<string, DigestResult>(), readerMarks = new Map<string, number[]>();
    const permittedReaderMarkChange = (file: string, original: DigestResult, current: DigestResult) => {
      if (shmPolicy !== 'sqlite-reader-mark-only' || !file.endsWith('.sqlite-shm') || endianness() !== 'LE'
        || !identity(original.stat, current.stat) || original.bytes !== current.bytes || original.bytes < 32768
        || original.bytes % 32768 !== 0 || original.stableSha256 !== current.stableSha256) return false;
      // SQLite wal-index format 3007000: two identical 48-byte WalIndexHdr
      // copies, then nBackfill and 5 u32 reader marks. Unknown formats fail.
      const header = original.header;
      if (header.readUInt32LE(0) !== 3007000 || header[12] !== 1 || !header.subarray(0, 48).equals(header.subarray(48, 96))) return false;
      const mxFrame = header.readUInt32LE(16), changed: number[] = [];
      for (let slot = 1; slot < 5; slot++) {
        const from = header.readUInt32LE(100 + slot * 4), to = current.header.readUInt32LE(100 + slot * 4);
        if (from !== to) {if (to !== mxFrame || from !== 0xffffffff && from > mxFrame) return false; changed.push(slot);}
      }
      if (!changed.length) return false;
      readerMarks.set(file, changed); return true;
    };
    const verifySource = async () => {
      await assertHeld();
      if (!identity(sourceIdentity, await checkedPath(source, true, mode))) fail('INPUT_CHANGED');
      if (JSON.stringify(await names(source, approved.length)) !== JSON.stringify(approved.map(e => e.file).sort())) fail('FILE_SET_MISMATCH');
      for (const entry of approved) {
        const current = await fileDigest(join(source, entry.file), mode, limits.maxFileBytes, checkTime);
        const original = before.get(entry.file);
        if (current.bytes !== entry.bytes || (original
          ? (current.sha256 !== entry.sha256 || !unchanged(original.stat, current.stat)) && !permittedReaderMarkChange(entry.file, original, current)
          : current.sha256 !== entry.sha256)) fail('INPUT_CHANGED');
        if (!original) before.set(entry.file, current);
      }
    };
    await verifySource();
    // Opening a WAL-mode database with absent sidecars may create files even
    // through a readonly SQLite handle. Reject that state before SQLite opens.
    for (const entry of inventory) {
      const handle = await fs.open(join(source, entry.file), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      try {
        const header = Buffer.alloc(100); const read = await handle.read(header, 0, header.length, 0);
        if (read.bytesRead !== 100 || header.subarray(0, 16).toString('binary') !== 'SQLite format 3\0') fail('SQLITE_HEADER_INVALID');
        if ((header[18] === 2 || header[19] === 2) && (!before.has(entry.file + '-wal') || !before.has(entry.file + '-shm'))) fail('WAL_SIDECARS_REQUIRED');
      } finally {await handle.close();}
    }
    await fs.mkdir(output, {mode: 0o700});
    const outputIdentity = await checkedPath(output, true, mode), files: ApprovedSnapshotFile[] = [], schemas: {file: string; sha256: string}[] = [];
    const checkOutput = async () => {if (!identity(outputIdentity, await checkedPath(output, true, mode))) fail('OUTPUT_CHANGED');};
    for (const entry of inventory) {
      await verifySource(); await checkOutput();
      const target = join(output, entry.file), reserved = await fs.open(target, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | (constants.O_NOFOLLOW ?? 0), 0o600);
      let targetIdentity: Stats;
      try {await reserved.sync(); targetIdentity = await reserved.stat();} finally {await reserved.close();}
      const original = new Database(join(source, entry.file), {readonly: true, fileMustExist: true, timeout: 0});
      let sourceSchema!: string;
      try {
        sourceSchema = schemaDigest(original);
        const pageSize = Number(original.pragma('page_size', {simple: true}));
        await original.backup(target, {progress: progress => {
          checkTime(); if (!Number.isSafeInteger(pageSize) || progress.totalPages * pageSize > limits.maxFileBytes) fail('SIZE_LIMIT');
          return 64;
        }});
      } finally {original.close();}
      await assertHeld(); await checkOutput();
      const copied = await checkedPath(target, false, mode);
      if (!identity(targetIdentity!, copied)) fail('OUTPUT_CHANGED');
      if (copied.size > limits.maxFileBytes || files.reduce((sum, f) => sum + f.bytes, 0) + copied.size > limits.maxTotalBytes) fail('SIZE_LIMIT');
      // backup() inherits a WAL-mode header. Convert only this newly reserved
      // copy to DELETE mode so encryption receives a standalone DB, not an
      // unlisted snapshot WAL/SHM pair. Never issue this pragma on the source.
      const snapshot = new Database(target, {fileMustExist: true, timeout: 0});
      try {
        if (snapshot.pragma('journal_mode = DELETE', {simple: true}) !== 'delete') fail('SNAPSHOT_NOT_STANDALONE');
        if (snapshot.pragma('integrity_check', {simple: true}) !== 'ok' || (snapshot.pragma('foreign_key_check') as unknown[]).length) fail('SQLITE_INTEGRITY');
        if (schemaDigest(snapshot) !== sourceSchema) fail('SQLITE_SCHEMA_MISMATCH');
      } finally {snapshot.close();}
      // Windows FlushFileBuffers needs a writable handle to this new copy;
      // the source connection and source file handles remain read-only.
      const synced = await fs.open(target, constants.O_RDWR | (constants.O_NOFOLLOW ?? 0));
      try {await synced.sync();} finally {await synced.close();}
      const captured = await fileDigest(target, mode, limits.maxFileBytes, checkTime);
      files.push(Object.freeze({file: entry.file, bytes: captured.bytes, sha256: captured.sha256}));
      schemas.push(Object.freeze({file: entry.file, sha256: sourceSchema}));
    }
    await verifySource(); await checkOutput();
    if (JSON.stringify(await names(output, inventory.length)) !== JSON.stringify(inventory.map(e => e.file).sort())) fail('OUTPUT_SET_MISMATCH');
    for (const file of files) {
      const current = await fileDigest(join(output, file.file), mode, limits.maxFileBytes, checkTime);
      if (current.bytes !== file.bytes || current.sha256 !== file.sha256) fail('OUTPUT_CHANGED');
    }
    if (process.platform !== 'win32') {const directory = await fs.open(output, constants.O_RDONLY | (constants.O_DIRECTORY ?? 0)); try {await directory.sync();} finally {await directory.close();}}
    await assertHeld();
    const receipt = Object.freeze({version: 1 as const, generation, sourceSha, inventorySha256, holdReceiptSha256: hold.receiptSha256,
      files: Object.freeze(files), schemas: Object.freeze(schemas), mode, shmPolicy, method: 'SQLITE_BACKUP_API' as const, snapshotJournalMode: 'delete' as const,
      persistentDbWalBytesUnchanged: true as const, sourceBytesUnchanged: readerMarks.size === 0,
      shmReaderMarksObserved: Object.freeze([...readerMarks].map(([file, slots]) => Object.freeze({file, slots: Object.freeze(slots)}))),
      externalFence: 'CALLER_VERIFIED_PORT_REQUIRED' as const, productionApproval: false as const});
    return Object.freeze({receipt, receiptSha256: sha(JSON.stringify(receipt)), files: receipt.files});
  } catch (error) {
    if (error instanceof Error && /^SQLITE_CAPTURE_[A-Z_]+$/.test(error.message)) throw error;
    throw Error('SQLITE_CAPTURE_IO_OR_DATABASE_FAILED');
  }
}
