import * as fs from 'fs';
import {createHash, randomUUID} from 'crypto';
import {dirname, isAbsolute, join, resolve} from 'path';
import type {LegacyGateBinding} from './legacyMaintenanceGate';

const JOURNAL = 'hold-journal.jsonl', LOCK = 'writer.lock';
const MAX_BYTES = 256 * 1024, MAX_RECORDS = 256, MAX_LINE = 1024;
const fail = (code: string): never => {throw Error('LEGACY_HOLD_' + code);};
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
const label = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(value);
const uuid = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
type HoldRequest = LegacyGateBinding & {generation: number; state: 'HOLD'};
type RecordBody = LegacyGateBinding & {version: 1; kind: 'BOOT' | 'DRAIN'; state: 'HOLD'; bootId: string;
  sequence: number; generation: number; previousSha256: string};
type HoldRecord = RecordBody & {recordSha256: string};
type Identity = {dev: number; ino: number};
const identity = (stat: Identity) => `${stat.dev}:${stat.ino}`;
const keys = (value: object) => Object.keys(value).sort().join(',');
const bindingKeys = 'instanceId,serviceId,sourceSha';
function validateBinding(binding: LegacyGateBinding): void {
  if (!binding || keys(binding) !== bindingKeys || Object.values(Object.getOwnPropertyDescriptors(binding)).some(d => !('value' in d))
    || !label(binding.serviceId) || !label(binding.instanceId) || !/^[a-f0-9]{40}$/.test(binding.sourceSha)) fail('BINDING_INVALID');
}

export type LegacyHoldStoreOptions = {
  /** Must already exist and be dedicated to this journal; no production default. */
  directory: string;
  binding: LegacyGateBinding;
  mode: 'linux-private' | 'synthetic';
  /** Fault injection is forbidden in linux-private mode. */
  testIo?: {write?: typeof fs.writeSync; fsync?: typeof fs.fsyncSync};
};
export type LegacyHoldStore = {
  readonly bootId: string;
  snapshot(): Readonly<{binding: Readonly<LegacyGateBinding>; state: 'HOLD'; bootId: string;
    sequence: number; generation: number; mode: LegacyHoldStoreOptions['mode']; productionApproval: false; closed: boolean; failed: boolean}>;
  assertCurrent(): void;
  persistHold(record: HoldRequest): Promise<void>;
  close(): void;
};

/** An append-only, fsynced HOLD journal, not an approval ledger. New boots never
 * restore ACTIVE. A crashed/failed owner's lock is preserved for explicit review;
 * no PID-based stale-lock removal, rotation, deletion or production DB access.
 * Path identity rechecks detect replacement; they are not an OS-wide writer lease. */
export async function openLegacyHoldStore(options: LegacyHoldStoreOptions): Promise<LegacyHoldStore> {
  let journalFd: number | undefined, lockFd: number | undefined, directoryFd: number | undefined;
  let failed = false, closed = false, directoryIdentity = '', journalIdentity = '', lockIdentity = '';
  let current: HoldRecord | undefined;
  try {
    validateBinding(options?.binding);
    if (!isAbsolute(options.directory) || resolve(options.directory) !== options.directory || dirname(options.directory) === options.directory
      || !['linux-private', 'synthetic'].includes(options.mode)) fail('DIRECTORY_INVALID');
    if (options.mode === 'linux-private' && (process.platform !== 'linux' || !process.getuid || options.testIo)) fail('PLATFORM_OR_POLICY');
    const binding = Object.freeze({...options.binding}), directory = options.directory, mode = options.mode;
    const bootId = randomUUID(), journalPath = join(directory, JOURNAL), lockPath = join(directory, LOCK);
    const io = {write: options.testIo?.write || fs.writeSync, fsync: options.testIo?.fsync || fs.fsyncSync};
    const checkPrivate = (stat: fs.Stats, directoryEntry: boolean) => {
      if (mode === 'linux-private' && (stat.uid !== process.getuid!() || (stat.mode & 0o777) !== (directoryEntry ? 0o700 : 0o600))) fail('PRIVATE_BOUNDARY');
    };
    const checkDirectory = () => {
      const ids = [];
      for (let at = directory; ; at = dirname(at)) {
        const stat = fs.lstatSync(at);
        if (!stat.isDirectory() || stat.isSymbolicLink()) fail('DIRECTORY_BOUNDARY');
        ids.push(identity(stat)); if (at === directory) checkPrivate(stat, true);
        if (dirname(at) === at) break;
      }
      const result = ids.join('/');
      if (directoryIdentity && result !== directoryIdentity) fail('DIRECTORY_CHANGED');
      return result;
    };
    const checkFile = (file: string, fd: number, expected: string) => {
      const stat = fs.lstatSync(file), descriptor = fs.fstatSync(fd);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || !descriptor.isFile() || descriptor.nlink !== 1
        || identity(stat) !== identity(descriptor) || (expected && identity(stat) !== expected)) fail('FILE_BOUNDARY');
      checkPrivate(stat, false); return stat;
    };
    directoryIdentity = checkDirectory();
    const entries: string[] = [], listing = fs.opendirSync(directory);
    try {for (let entry; (entry = listing.readSync()); ) {if (entries.length >= 2) fail('DIRECTORY_NOT_DEDICATED'); entries.push(entry.name);}}
    finally {listing.closeSync();}
    if (entries.some(name => name !== JOURNAL && name !== LOCK)) fail('DIRECTORY_NOT_DEDICATED');
    if (entries.includes(LOCK)) fail('OWNER_LOCK_EXISTS');
    // Exclusive creation, no existing file truncation. Failed preparation leaves evidence.
    lockFd = fs.openSync(lockPath, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_RDWR | (fs.constants.O_NOFOLLOW || 0), 0o600);
    lockIdentity = identity(checkFile(lockPath, lockFd, ''));
    const lockBytes = Buffer.from(JSON.stringify({version: 1, ...binding, bootId}) + '\n');
    if (fs.writeSync(lockFd, lockBytes) !== lockBytes.length) fail('LOCK_WRITE');
    fs.fsyncSync(lockFd);
    if (mode === 'linux-private') {directoryFd = fs.openSync(directory, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW); fs.fsyncSync(directoryFd);}
    const existed = entries.includes(JOURNAL);
    journalFd = fs.openSync(journalPath, fs.constants.O_RDWR | fs.constants.O_APPEND | (fs.constants.O_NOFOLLOW || 0)
      | (existed ? 0 : fs.constants.O_CREAT | fs.constants.O_EXCL), 0o600);
    journalIdentity = identity(checkFile(journalPath, journalFd, ''));

    const readJournal = (): HoldRecord[] => {
      checkDirectory(); checkFile(lockPath, lockFd!, lockIdentity);
      const stat = checkFile(journalPath, journalFd!, journalIdentity);
      if (!Number.isSafeInteger(stat.size) || stat.size > MAX_BYTES) fail('JOURNAL_LIMIT');
      if (!stat.size) return [];
      const bytes = Buffer.alloc(stat.size);
      if (fs.readSync(journalFd!, bytes, 0, bytes.length, 0) !== bytes.length) fail('JOURNAL_CHANGED');
      const text = bytes.toString('utf8'); if (!text.endsWith('\n')) fail('JOURNAL_CORRUPT');
      const lines = text.slice(0, -1).split('\n'); if (lines.length > MAX_RECORDS) fail('JOURNAL_LIMIT');
      const records: HoldRecord[] = [], seen = new Set<string>();
      for (const line of lines) {
        if (Buffer.byteLength(line) > MAX_LINE) fail('JOURNAL_LIMIT');
        const r = JSON.parse(line) as HoldRecord;
        if (!r || keys(r) !== 'bootId,generation,instanceId,kind,previousSha256,recordSha256,sequence,serviceId,sourceSha,state,version'
          || JSON.stringify(r) !== line || r.version !== 1 || r.state !== 'HOLD' || !['BOOT', 'DRAIN'].includes(r.kind)
          || r.serviceId !== binding.serviceId || r.sourceSha !== binding.sourceSha || !label(r.instanceId) || !uuid(r.bootId)
          || !Number.isSafeInteger(r.generation) || r.generation < 0 || r.sequence !== records.length + 1) fail('JOURNAL_CORRUPT');
        const {recordSha256, ...body} = r, prior = records.at(-1);
        if (recordSha256 !== digest(JSON.stringify(body)) || r.previousSha256 !== (prior?.recordSha256 || '0'.repeat(64))) fail('JOURNAL_CORRUPT');
        if (r.kind === 'BOOT') {if (seen.has(r.bootId) || r.generation !== 0) fail('JOURNAL_CORRUPT'); seen.add(r.bootId);}
        else if (!prior || r.bootId !== prior.bootId || r.instanceId !== prior.instanceId || r.generation <= prior.generation) fail('JOURNAL_CORRUPT');
        records.push(r);
      }
      checkDirectory();
      if (checkFile(journalPath, journalFd!, journalIdentity).size !== bytes.length) fail('JOURNAL_CHANGED');
      return records;
    };
    const history = readJournal(); if (existed && !history.length) fail('JOURNAL_CORRUPT');
    let head = history.at(-1), sequence = history.length;
    const assertCurrent = () => {
      try {
        if (closed || failed || !current) fail('NOT_CURRENT');
        const latest = readJournal().at(-1);
        if (!latest || latest.recordSha256 !== current!.recordSha256 || latest.bootId !== bootId || latest.instanceId !== binding.instanceId) fail('NOT_CURRENT');
      } catch {failed = true; fail('NOT_CURRENT');}
    };
    const append = (kind: 'BOOT' | 'DRAIN', generation: number) => {
      if (sequence >= MAX_RECORDS) fail('JOURNAL_LIMIT');
      checkDirectory(); const before = checkFile(journalPath, journalFd!, journalIdentity).size;
      const body: RecordBody = {version: 1, kind, state: 'HOLD', ...binding, bootId, sequence: sequence + 1, generation, previousSha256: head?.recordSha256 || '0'.repeat(64)};
      const record: HoldRecord = {...body, recordSha256: digest(JSON.stringify(body))}, bytes = Buffer.from(JSON.stringify(record) + '\n');
      if (bytes.length > MAX_LINE || before + bytes.length > MAX_BYTES) fail('JOURNAL_LIMIT');
      if (io.write(journalFd!, bytes, 0, bytes.length) !== bytes.length) fail('PARTIAL_WRITE');
      io.fsync(journalFd!); if (directoryFd !== undefined) fs.fsyncSync(directoryFd);
      checkDirectory();
      if (checkFile(journalPath, journalFd!, journalIdentity).size !== before + bytes.length) fail('JOURNAL_CHANGED');
      current = record; head = record; sequence++; assertCurrent();
    };
    append('BOOT', 0);
    return Object.freeze({bootId,
      snapshot: () => Object.freeze({binding, state: 'HOLD' as const, bootId, sequence, generation: current!.generation, mode, productionApproval: false as const, closed, failed}),
      assertCurrent,
      persistHold: async (record: HoldRequest) => {
        try {
          assertCurrent();
          if (!record || keys(record) !== 'generation,instanceId,serviceId,sourceSha,state'
            || Object.values(Object.getOwnPropertyDescriptors(record)).some(d => !('value' in d))
            || record.state !== 'HOLD' || record.serviceId !== binding.serviceId || record.sourceSha !== binding.sourceSha || record.instanceId !== binding.instanceId
            || !Number.isSafeInteger(record.generation) || record.generation <= current!.generation) fail('REQUEST_INVALID');
          append('DRAIN', record.generation);
        } catch {failed = true; fail('PERSIST_FAILED');}
      },
      close: () => {
        if (closed) return;
        let closeFailed = false;
        try {
          if (!failed) {assertCurrent(); checkDirectory(); checkFile(lockPath, lockFd!, lockIdentity);}
        } catch {failed = true; closeFailed = true;}
        for (const fd of [journalFd, lockFd]) if (fd !== undefined) {try {fs.closeSync(fd);} catch {failed = true; closeFailed = true;}}
        journalFd = undefined; lockFd = undefined;
        try {if (!failed) {
          checkDirectory();
          const released = fs.lstatSync(lockPath);
          if (!released.isFile() || released.isSymbolicLink() || released.nlink !== 1 || identity(released) !== lockIdentity) fail('LOCK_CHANGED');
          checkPrivate(released, false);
          fs.unlinkSync(lockPath); if (directoryFd !== undefined) fs.fsyncSync(directoryFd);
        }}
        catch {failed = true; closeFailed = true;}
        finally {
          closed = true;
          if (directoryFd !== undefined) {try {fs.closeSync(directoryFd);} catch {failed = true; closeFailed = true;} directoryFd = undefined;}
        }
        if (closeFailed) fail('CLOSE_FAILED');
      },
    });
  } catch {
    failed = true;
    for (const fd of [journalFd, lockFd, directoryFd]) if (fd !== undefined) {try {fs.closeSync(fd);} catch { /* preserve failed files */ }}
    return fail('OPEN_FAILED');
  }
}
