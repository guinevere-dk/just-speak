import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {constants, promises as fs, Stats} from 'fs';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'path';

const TARGETS = Object.freeze({
  account: {root: '/var/data/verory-account-verification', serviceId: 'srv-db9j7ndg1s2s738ts8mg',
    deploymentSha: '4e1b54c6ebf53bd7ef6f347be3e65441c829563e',
    databases: ['gateway', 'accounts', 'account-deletions', 'account-service', 'allowances', 'subscriptions',
      'credit-packs', 'subscription-sales', 'ai-reports', 'account-ai', 'operations']},
  gateway: {root: '/var/data/just-speak', serviceId: 'srv-dapr62s9v7es739l8ejg',
    deploymentSha: '2c7e5c970cdf95a587178ed988dee1d6b2ada609', databases: ['gateway']},
});
// Individually reviewed historical artifacts. These are NOT part of a current
// SQLite recovery set, and their exclusion is opt-in and visible in the receipt.
// Never accept an arbitrary caller ignore rule, directory prefix, or wildcard.
const REVIEWED_PRESERVED: Readonly<Record<keyof typeof TARGETS, Readonly<Record<string, 'file' | 'directory'>>>> = Object.freeze({
  account: Object.freeze({
    'closed-beta-rollback-20261019.json': 'file',
    'closed-beta-verification-20261019.json': 'file',
    'credit-pack-backup-20261025-1792914986633': 'directory',
  }),
  // The outer Gateway package separately encrypts these exact ancillary bytes.
  // This SQLite-only capture still reports them as NOT backed up by this layer.
  gateway: Object.freeze({'owner09a.enc': 'file', 'backups': 'directory'}),
});
type Mode = 'linux-private' | 'synthetic-only';
/** Public binding check only, never activation or access authorization. */
export function quietWindowPublicBindingMatches(role: keyof typeof TARGETS, env: Record<string, string | undefined>): boolean {
  const target = TARGETS[role];
  return !!target && env.RENDER === 'true' && env.RENDER_SERVICE_ID === target.serviceId
    && env.RENDER_GIT_COMMIT === target.deploymentSha
    && /^[A-Za-z0-9_-]{1,128}$/.test(env.RENDER_INSTANCE_ID ?? '')
    && env.BETA_STORE_PATH === target.root + '/gateway.sqlite' && env.BETA_PERSISTENT_ROOT === '/var/data';
}
export type QuietWindowCaptureInput = {
  role: keyof typeof TARGETS; mode: Mode; sourceDirectory: string; outputDirectory: string;
  /** Exact reviewed present set, not a request to discover or omit databases. */
  databaseFiles: readonly string[]; generation: string;
  /** Exact fixed historical names to preserve in place, NOT back up or restore. */
  reviewedPreservedEntries?: readonly string[];
  limits: {maxFileBytes: number; maxTotalBytes: number; timeoutMs: number};
  signal?: AbortSignal;
};
const fail = (code: string): never => {throw Error('QUIET_CAPTURE_' + code);};
const sha = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const identity = (a: Stats, b: Stats) => a.dev === b.dev && a.ino === b.ino
  && a.mode === b.mode && a.uid === b.uid && a.gid === b.gid && a.nlink === b.nlink;
const stable = (a: Stats, b: Stats) => identity(a, b) && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
const within = (child: string, parent: string) => {const r = relative(parent, child); return r === '' || (!isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep));};
function plain(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
    && Object.values(Object.getOwnPropertyDescriptors(value)).every(d => 'value' in d);
}
async function checked(file: string, directory: boolean, mode: Mode) {
  if (!isAbsolute(file) || resolve(file) !== file) fail('PATH_INVALID');
  let leaf!: Stats;
  for (let at = file; ; at = dirname(at)) {
    const s = await fs.lstat(at);
    if (s.isSymbolicLink() || (at === file ? (directory ? !s.isDirectory() : !s.isFile() || s.nlink !== 1) : !s.isDirectory())) fail('PATH_BOUNDARY');
    if (at === file) leaf = s;
    if (dirname(at) === at) break;
  }
  if (await fs.realpath(file) !== file) fail('PATH_BOUNDARY');
  if (mode === 'linux-private' && (leaf.uid !== process.getuid!() || (leaf.mode & 0o777) !== (directory ? 0o700 : 0o600))) fail('PRIVATE_BOUNDARY');
  return leaf;
}
async function names(directory: string) {
  const handle = await fs.opendir(directory), found: string[] = [];
  try {for (let entry; (entry = await handle.read()); ) {if (found.length >= 64) fail('FILE_LIMIT'); found.push(entry.name);}}
  finally {await handle.close();}
  return found.sort();
}
async function digest(file: string, mode: Mode, maximum: number, check: () => void) {
  const before = await checked(file, false, mode);
  if (before.size > maximum) fail('SIZE_LIMIT');
  const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  const hash = createHash('sha256'), block = Buffer.alloc(65536), header = Buffer.alloc(100);
  let bytes = 0;
  try {
    if (!stable(before, await handle.stat())) fail('INPUT_CHANGED');
    while (true) {
      check(); const read = await handle.read(block, 0, block.length, null); if (!read.bytesRead) break;
      if (bytes < 100) block.copy(header, bytes, 0, Math.min(read.bytesRead, 100 - bytes));
      bytes += read.bytesRead; if (bytes > maximum || bytes > before.size) fail('INPUT_CHANGED');
      hash.update(block.subarray(0, read.bytesRead));
    }
    if (bytes !== before.size || !stable(before, await handle.stat()) || !stable(before, await checked(file, false, mode))) fail('INPUT_CHANGED');
    return {bytes, sha256: hash.digest('hex'), stat: before, header};
  } finally {block.fill(0); await handle.close();}
}
async function copyClosedWalInput(source: string, destination: string, original: Awaited<ReturnType<typeof digest>>,
  mode: Mode, maximum: number, check: () => void) {
  // Never let SQLite open a sidecar-free WAL source: even a readonly SQLite
  // connection may create its WAL/SHM. Only this no-follow byte reader touches it.
  if (!stable(original.stat, await checked(source, false, mode))) fail('INPUT_CHANGED');
  const input = await fs.open(source, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  const block = Buffer.alloc(65536), hash = createHash('sha256'); let bytes = 0;
  try {
    if (!stable(original.stat, await input.stat())) fail('INPUT_CHANGED');
    const output = await fs.open(destination, constants.O_CREAT | constants.O_EXCL | constants.O_RDWR | (constants.O_NOFOLLOW ?? 0), 0o600);
    try {
      const created = await output.stat();
      while (true) {
        check(); const read = await input.read(block, 0, block.length, null); if (!read.bytesRead) break;
        bytes += read.bytesRead;
        if (bytes > original.bytes || bytes > maximum) fail('INPUT_CHANGED');
        hash.update(block.subarray(0, read.bytesRead));
        let offset = 0;
        while (offset < read.bytesRead) {
          check(); const written = await output.write(block, offset, read.bytesRead - offset, null);
          if (!written.bytesWritten) fail('OUTPUT_CHANGED'); offset += written.bytesWritten;
        }
      }
      if (bytes !== original.bytes || hash.digest('hex') !== original.sha256
        || !stable(original.stat, await input.stat()) || !stable(original.stat, await checked(source, false, mode))) fail('INPUT_CHANGED');
      await output.sync();
      if (!identity(created, await output.stat()) || !identity(created, await checked(destination, false, mode))) fail('OUTPUT_CHANGED');
    } finally {await output.close();}
  } finally {block.fill(0); await input.close();}
  const copied = await digest(destination, mode, maximum, check);
  if (copied.bytes !== original.bytes || copied.sha256 !== original.sha256) fail('OUTPUT_CHANGED');
  return copied;
}
function schema(db: Database.Database) {
  const rows = db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name LIMIT 1025').all();
  const value = JSON.stringify({applicationId: db.pragma('application_id', {simple: true}), userVersion: db.pragma('user_version', {simple: true}), rows});
  if (rows.length > 1024 || Buffer.byteLength(value) > 1024 * 1024) fail('SCHEMA_LIMIT');
  return sha(value);
}
async function preservedDirectoryMetadata(directory: string, mode: Mode, check: () => void) {
  check(); const stat = await checked(directory, true, mode), listing = await names(directory);
  const entries: Array<{name: string; kind: string; stat: Stats}> = [];
  for (const name of listing) {
    check(); const at = join(directory, name), observed = await fs.lstat(at);
    const current = await checked(at, observed.isDirectory(), mode);
    if (!stable(observed, current)) fail('PRESERVED_ENTRY_CHANGED');
    entries.push({name, kind: current.isDirectory() ? 'directory' : 'file', stat: current});
  }
  if (!stable(stat, await checked(directory, true, mode)) || !same(listing, await names(directory))) fail('PRESERVED_ENTRY_CHANGED');
  const fingerprint = sha(JSON.stringify(entries.map(entry => ({name: entry.name, kind: entry.kind,
    dev: entry.stat.dev, ino: entry.stat.ino, mode: entry.stat.mode, uid: entry.stat.uid, gid: entry.stat.gid,
    nlink: entry.stat.nlink, size: entry.stat.size, mtimeMs: entry.stat.mtimeMs, ctimeMs: entry.stat.ctimeMs}))));
  return {stat, fingerprint, immediateChildren: entries.length};
}

/** Single-service observational snapshot only. Does not stop writers, prove
 * remote settlement, or replace the ALL_WRITERS capture API. Source SQLite
 * path opening has pre/post identity checks, not an atomic OS sandbox against
 * a malicious same-uid process. No CLI, runtime import, provider or key reads.
 * Closed WAL-mode files without either sidecar are read only as bytes into a
 * new private sibling directory. SQLite opens that verified copy, never those
 * sources. Retained plaintext staging is not a backup completion receipt.
 * Success requires this function to return AND independent receipt retention;
 * the presence of files alone is never completion. Failures keep partial files. */
export async function captureQuietWindowSqlite(input: QuietWindowCaptureInput) {
  const readers: Database.Database[] = [];
  try {
    if (!plain(input) || !Object.hasOwn(TARGETS, input.role) || !['linux-private', 'synthetic-only'].includes(input.mode)
      || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(input.generation) || !plain(input.limits)
      || !Array.isArray(input.databaseFiles) || !input.databaseFiles.every(v => typeof v === 'string')) fail('INPUT_INVALID');
    // Freeze primitive input values before the first await; later caller edits do not grant scope.
    const {role, mode, sourceDirectory: source, outputDirectory: output, generation, signal} = input;
    const target = TARGETS[role], dbFiles = [...input.databaseFiles].sort(), limits = {...input.limits};
    const preservedInput = input.reviewedPreservedEntries ?? [];
    if (!Array.isArray(preservedInput) || preservedInput.some(name => typeof name !== 'string'
      || !Object.hasOwn(REVIEWED_PRESERVED[role], name)) || new Set(preservedInput).size !== preservedInput.length) fail('PRESERVED_SET_INVALID');
    const preservedNames = [...preservedInput].sort();
    if (!dbFiles.includes('gateway.sqlite') || new Set(dbFiles).size !== dbFiles.length
      || dbFiles.some(file => !target.databases.some(name => file === name + '.sqlite'))) fail('DATABASE_SET_INVALID');
    if (!Number.isSafeInteger(limits.maxFileBytes) || limits.maxFileBytes < 512 || limits.maxFileBytes > 64 * 1024 ** 2
      || !Number.isSafeInteger(limits.maxTotalBytes) || limits.maxTotalBytes < limits.maxFileBytes || limits.maxTotalBytes > 512 * 1024 ** 2
      || !Number.isSafeInteger(limits.timeoutMs) || limits.timeoutMs < 1 || limits.timeoutMs > 60000) fail('LIMITS_INVALID');
    if (typeof source !== 'string' || typeof output !== 'string' || !isAbsolute(source) || resolve(source) !== source
      || !isAbsolute(output) || resolve(output) !== output || within(source, output) || within(output, source)) fail('PATH_OVERLAP_OR_INVALID');
    let instanceId: string | null = null;
    if (mode === 'linux-private') {
      if (process.platform !== 'linux' || !process.getuid || source !== target.root
        || !quietWindowPublicBindingMatches(role, process.env)) fail('PLATFORM_BINDING');
      instanceId = process.env.RENDER_INSTANCE_ID!;
    } else if (Object.values(TARGETS).some(t => source === t.root)) fail('SYNTHETIC_PRODUCTION_PATH');
    const started = performance.now();
    const check = () => {
      if (signal?.aborted) fail('ABORTED');
      if (performance.now() - started > limits.timeoutMs) fail('TIME_LIMIT');
      if (mode === 'linux-private' && (!quietWindowPublicBindingMatches(role, process.env)
        || process.env.RENDER_INSTANCE_ID !== instanceId)) fail('PLATFORM_BINDING_CHANGED');
    };
    check(); const rootIdentity = await checked(source, true, mode);
    await checked(dirname(output), true, mode);
    try {await fs.lstat(output); fail('OUTPUT_EXISTS');} catch (error) {if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;}
    const listing = await names(source), container = listing.includes('secrets') && role === 'account' ? 'secrets' : null;
    const permitted = new Set(dbFiles.flatMap(file => [file, file + '-wal', file + '-shm']));
    if (!same(listing.filter(file => file.endsWith('.sqlite')).sort(), dbFiles)
      || preservedNames.some(name => !listing.includes(name))
      || listing.some(file => file !== container && !permitted.has(file) && !preservedNames.includes(file))) fail('FILE_SET_MISMATCH');
    const containerIdentity = container ? await checked(join(source, container), true, mode) : null;
    const preservedFiles = new Map<string, Awaited<ReturnType<typeof digest>>>();
    const preservedDirectories = new Map<string, Awaited<ReturnType<typeof preservedDirectoryMetadata>>>();
    let preservedBytesRead = 0;
    for (const name of preservedNames) {
      check();
      if (REVIEWED_PRESERVED[role][name] === 'directory') {
        preservedDirectories.set(name, await preservedDirectoryMetadata(join(source, name), mode, check));
      } else {
        const item = await digest(join(source, name), mode, limits.maxFileBytes, check);
        preservedBytesRead += item.bytes;
        if (preservedBytesRead > limits.maxTotalBytes) fail('SIZE_LIMIT');
        preservedFiles.set(name, item);
      }
    }
    const sourceFiles = listing.filter(file => file !== container && !preservedNames.includes(file));
    const initial = new Map<string, Awaited<ReturnType<typeof digest>>>(), shmIdentity = new Map<string, Stats>();
    let sourceBytes = preservedBytesRead;
    for (const file of sourceFiles) {
      check();
      if (file.endsWith('-shm')) {shmIdentity.set(file, await checked(join(source, file), false, mode)); continue;}
      const item = await digest(join(source, file), mode, limits.maxFileBytes, check);
      sourceBytes += item.bytes; if (sourceBytes > limits.maxTotalBytes) fail('SIZE_LIMIT'); initial.set(file, item);
    }
    const closedWalFiles = new Set<string>();
    for (const file of dbFiles) {
      const h = initial.get(file)!.header;
      if (h.subarray(0, 16).toString('binary') !== 'SQLite format 3\0') fail('SQLITE_HEADER_INVALID');
      const wal = initial.has(file + '-wal'), shm = shmIdentity.has(file + '-shm');
      if (wal !== shm) fail('WAL_SIDECARS_REQUIRED');
      if (!wal && (h[18] === 2 || h[19] === 2)) {
        if (h[18] !== 2 || h[19] !== 2) fail('SQLITE_HEADER_INVALID');
        closedWalFiles.add(file);
      }
    }
    const assertSourceSet = async () => {
      check(); const current = await checked(source, true, mode);
      // With no source connection for a closed WAL DB, directory times also
      // detect ordinary sidecar create/delete churn whose final names match.
      if (!same(listing, await names(source)) || !(closedWalFiles.size ? stable(rootIdentity, current) : identity(rootIdentity, current))) fail('SOURCE_SET_CHANGED');
    };
    const privateInputs = output + '-closed-wal-inputs'; let privateInputsIdentity: Stats | undefined;
    const privateCopies = new Map<string, Awaited<ReturnType<typeof digest>>>();
    const assertPrivateInputs = async () => {
      if (privateInputsIdentity && (!identity(privateInputsIdentity, await checked(privateInputs, true, mode))
        || !same([...closedWalFiles].sort(), await names(privateInputs)))) fail('OUTPUT_CHANGED');
    };
    if (closedWalFiles.size) {
      try {await fs.lstat(privateInputs); fail('OUTPUT_EXISTS');} catch (error) {if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;}
      await fs.mkdir(privateInputs, {mode: 0o700}); privateInputsIdentity = await checked(privateInputs, true, mode);
      for (const file of closedWalFiles) {
        privateCopies.set(file, await copyClosedWalInput(join(source, file), join(privateInputs, file), initial.get(file)!, mode, limits.maxFileBytes, check));
      }
      await assertSourceSet(); await assertPrivateInputs();
    }
    for (const file of dbFiles) {
      if (closedWalFiles.has(file)) {
        const path = join(privateInputs, file), copied = privateCopies.get(file)!;
        const current = await digest(path, mode, limits.maxFileBytes, check);
        if (!stable(copied.stat, current.stat) || copied.sha256 !== current.sha256) fail('OUTPUT_CHANGED');
        await assertSourceSet(); await assertPrivateInputs();
        // Normalize only the fresh verified private copy, so its subsequent
        // readonly connection cannot create sidecars in the source directory.
        const normalization = new Database(path, {fileMustExist: true, timeout: 0});
        try {
          normalization.pragma('trusted_schema=OFF');
          if (normalization.pragma('journal_mode=DELETE', {simple: true}) !== 'delete') fail('COPY_INTEGRITY');
        } finally {normalization.close();}
        const normalized = await digest(path, mode, limits.maxFileBytes, check);
        if (!identity(copied.stat, normalized.stat)) fail('OUTPUT_CHANGED');
        privateCopies.set(file, normalized);
        await assertSourceSet(); await assertPrivateInputs();
        readers.push(new Database(path, {readonly: true, fileMustExist: true, timeout: 0}));
      } else {
        readers.push(new Database(join(source, file), {readonly: true, fileMustExist: true, timeout: 0}));
      }
      if (!stable(initial.get(file)!.stat, await checked(join(source, file), false, mode))) fail('INPUT_CHANGED');
    }
    const versions = () => readers.map(db => {
      if (db.inTransaction) fail('READ_TRANSACTION_OPEN');
      const value = db.pragma('data_version', {simple: true});
      if (!Number.isSafeInteger(value) || Number(value) < 0) fail('DATA_VERSION_INVALID');
      return Number(value);
    });
    const beforeVersions = versions(), beforeSchemas = readers.map(schema);
    await fs.mkdir(output, {mode: 0o700}); const outputIdentity = await checked(output, true, mode);
    const files: {file: string; bytes: number; sha256: string; schemaSha256: string}[] = [];
    for (let i = 0; i < dbFiles.length; i++) {
      check(); const file = dbFiles[i], destination = join(output, file);
      const reserved = await fs.open(destination, constants.O_CREAT | constants.O_EXCL | constants.O_RDWR, 0o600);
      const destinationIdentity = await reserved.stat(); await reserved.close();
      const pageSize = Number(readers[i].pragma('page_size', {simple: true}));
      await readers[i].backup(destination, {progress: progress => {
        check(); if (!Number.isSafeInteger(pageSize) || pageSize < 1 || progress.totalPages * pageSize > limits.maxFileBytes) fail('SIZE_LIMIT'); return 64;
      }});
      if (!identity(destinationIdentity, await checked(destination, false, mode))) fail('OUTPUT_CHANGED');
      const copy = new Database(destination, {fileMustExist: true, timeout: 0});
      try {
        if (copy.pragma('journal_mode = DELETE', {simple: true}) !== 'delete'
          || copy.pragma('integrity_check', {simple: true}) !== 'ok' || (copy.pragma('foreign_key_check') as unknown[]).length) fail('COPY_INTEGRITY');
        if (schema(copy) !== beforeSchemas[i]) fail('SCHEMA_CHANGED');
      } finally {copy.close();}
      const synced = await fs.open(destination, constants.O_RDWR | (constants.O_NOFOLLOW ?? 0));
      try {if (!identity(destinationIdentity, await synced.stat())) fail('OUTPUT_CHANGED'); await synced.sync();} finally {await synced.close();}
      const copied = await digest(destination, mode, limits.maxFileBytes, check);
      files.push({file, bytes: copied.bytes, sha256: copied.sha256, schemaSha256: beforeSchemas[i]});
      if (files.reduce((sum, f) => sum + f.bytes, 0) > limits.maxTotalBytes) fail('SIZE_LIMIT');
    }
    // Every final observation follows every backup. Keep the same readers;
    // private-copy data_version is explicitly not a source commit observation.
    if (!same(beforeVersions, versions())) fail('SOURCE_COMMIT_OBSERVED');
    await assertSourceSet();
    if (container && !identity(containerIdentity!, await checked(join(source, container), true, mode))) fail('PROTECTED_CONTAINER_CHANGED');
    for (const [file, original] of initial) {
      const current = await digest(join(source, file), mode, limits.maxFileBytes, check);
      if (!stable(original.stat, current.stat) || original.sha256 !== current.sha256) fail('INPUT_CHANGED');
    }
    for (const [file, original] of shmIdentity) {
      const current = await checked(join(source, file), false, mode);
      if (!identity(original, current) || original.size !== current.size) fail('SHM_IDENTITY_CHANGED');
    }
    for (const [name, original] of preservedFiles) {
      const current = await digest(join(source, name), mode, limits.maxFileBytes, check);
      if (!stable(original.stat, current.stat) || original.sha256 !== current.sha256) fail('PRESERVED_ENTRY_CHANGED');
    }
    for (const [name, original] of preservedDirectories) {
      const current = await preservedDirectoryMetadata(join(source, name), mode, check);
      if (!stable(original.stat, current.stat) || original.fingerprint !== current.fingerprint) fail('PRESERVED_ENTRY_CHANGED');
    }
    if (!same(beforeVersions, versions())) fail('SOURCE_COMMIT_OBSERVED');
    await assertSourceSet(); await assertPrivateInputs();
    for (const [file, original] of privateCopies) {
      const current = await digest(join(privateInputs, file), mode, limits.maxFileBytes, check);
      if (!stable(original.stat, current.stat) || original.sha256 !== current.sha256) fail('OUTPUT_CHANGED');
    }
    if (!identity(outputIdentity, await checked(output, true, mode)) || !same(dbFiles, await names(output))) fail('OUTPUT_CHANGED');
    for (const f of files) {const current = await digest(join(output, f.file), mode, limits.maxFileBytes, check); if (current.sha256 !== f.sha256 || current.bytes !== f.bytes) fail('OUTPUT_CHANGED');}
    if (process.platform !== 'win32') {const fd = await fs.open(output, constants.O_RDONLY | (constants.O_DIRECTORY ?? 0)); try {await fd.sync();} finally {await fd.close();}}
    check();
    const receipt = Object.freeze({version: 1, provenance: 'OBSERVED_SINGLE_SERVICE_QUIET_WINDOW' as const,
      mode, role, generation, serviceId: target.serviceId, deploymentSha: target.deploymentSha,
      instanceId, files: Object.freeze(files.map(f => Object.freeze(f))),
      observedVersions: Object.freeze(dbFiles.map((file, i) => Object.freeze({file, before: beforeVersions[i], after: beforeVersions[i],
        readerProvenance: closedWalFiles.has(file) ? 'VERIFIED_PRIVATE_COPY' as const : 'SOURCE_CONNECTION' as const}))),
      sourceDbWalBytesUnchanged: true, shmBytesUnchanged: 'NOT_ASSERTED_READER_MARKS_MAY_CHANGE',
      protectedContainersExcluded: Object.freeze(container ? [container] : []),
      auxiliaryNotBackedUp: Object.freeze(preservedNames.map(name => Object.freeze(preservedFiles.has(name)
        ? {name, kind: 'file', bytes: preservedFiles.get(name)!.bytes, sha256: preservedFiles.get(name)!.sha256,
          inPlacePreserved: true, observation: 'BYTES_AND_METADATA_UNCHANGED', backedUp: false}
        : {name, kind: 'directory', immediateChildren: preservedDirectories.get(name)!.immediateChildren,
          metadataSha256: preservedDirectories.get(name)!.fingerprint, inPlacePreserved: true,
          observation: 'IMMEDIATE_METADATA_UNCHANGED_ONLY', contentsRead: false, recursiveScan: false,
          recursiveContentsUnchanged: 'NOT_ASSERTED', backedUp: false}))),
      allWriterFenceProven: false, externalSettlementProven: false, twoServiceBarrierProven: false,
      fullDataAndKeyBackupComplete: false, restoreActivationAuthorized: false, productionApproval: false});
    return Object.freeze({receipt, receiptSha256: sha(JSON.stringify(receipt))});
  } catch (error) {
    if (error instanceof Error && /^QUIET_CAPTURE_[A-Z_]+$/.test(error.message)) throw error;
    throw Error('QUIET_CAPTURE_IO_OR_DATABASE_FAILED');
  } finally {for (const reader of readers.reverse()) {try {reader.close();} catch { /* Preserve original failure. */ }}}
}
