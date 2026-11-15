import * as fs from 'fs';
import {join, resolve} from 'path';
import {createHash} from 'crypto';
import {LegacyHoldStore, openLegacyHoldStore} from '../../scripts/recovery/legacyHoldStore';
import {LegacyMaintenanceGate} from '../../scripts/recovery/legacyMaintenanceGate';

const binding = {serviceId: 'srv-fixture', instanceId: 'instance-1', sourceSha: 'a'.repeat(40)};
const fixtures = fs.mkdtempSync(join(resolve('artifacts'), 'hold-store-fixtures-'));
const stores: LegacyHoldStore[] = [];
function directory() {return fs.mkdtempSync(join(fixtures, 'case-'));}
const journal = (dir: string) => join(dir, 'hold-journal.jsonl');
async function open(dir = directory(), options: Partial<Parameters<typeof openLegacyHoldStore>[0]> = {}) {
  const store = await openLegacyHoldStore({directory: dir, binding, mode: 'synthetic', ...options}); stores.push(store); return store;
}
const request = (generation: number) => ({...binding, generation, state: 'HOLD' as const});
function records(dir: string) {return fs.readFileSync(journal(dir), 'utf8').trimEnd().split('\n').map(line => JSON.parse(line));}
afterAll(() => {for (const store of stores) {try {store.close();} catch { /* preserve failed fixture/lock evidence */ }}});

test('fresh boot writes only HOLD and drain append is fsynced before return', async () => {
  const dir = directory(), sync = jest.fn(fs.fsyncSync), store = await open(dir, {testIo: {fsync: sync}});
  expect(store.snapshot()).toMatchObject({state: 'HOLD', generation: 0, sequence: 1, productionApproval: false, mode: 'synthetic'});
  expect(sync).toHaveBeenCalledTimes(1);
  const before = fs.readFileSync(journal(dir));
  await store.persistHold(request(2));
  expect(sync).toHaveBeenCalledTimes(2);
  expect(fs.readFileSync(journal(dir)).subarray(0, before.length)).toEqual(before);
  expect(records(dir).map(r => [r.kind, r.state, r.generation])).toEqual([['BOOT', 'HOLD', 0], ['DRAIN', 'HOLD', 2]]);
  store.assertCurrent();
});

test('clean restart preserves prior journal and records a different boot HOLD, never ACTIVE', async () => {
  const dir = directory(), first = await open(dir); await first.persistHold(request(4));
  const before = fs.readFileSync(journal(dir)), firstBoot = first.bootId; first.close();
  const next = await open(dir);
  expect(next.bootId).not.toBe(firstBoot); expect(next.snapshot()).toMatchObject({state: 'HOLD', sequence: 3, generation: 0});
  expect(fs.readFileSync(journal(dir)).subarray(0, before.length)).toEqual(before);
  expect(() => first.assertCurrent()).toThrow('NOT_CURRENT');
});

test('a different current instance starts HOLD and cannot persist a previous-instance request', async () => {
  const dir = directory(), first = await open(dir); first.close();
  const next = await open(dir, {binding: {...binding, instanceId: 'instance-2'}});
  expect(next.snapshot()).toMatchObject({state: 'HOLD', binding: {instanceId: 'instance-2'}});
  await expect(next.persistHold(request(2))).rejects.toThrow('PERSIST_FAILED');
  expect(records(dir)).toHaveLength(2);
});

test('another owner cannot open the same directory or overwrite its lock/journal', async () => {
  const dir = directory(), first = await open(dir), before = fs.readFileSync(journal(dir)), lock = fs.readFileSync(join(dir, 'writer.lock'));
  await expect(open(dir)).rejects.toThrow('OPEN_FAILED');
  expect(fs.readFileSync(journal(dir))).toEqual(before); expect(fs.readFileSync(join(dir, 'writer.lock'))).toEqual(lock); first.assertCurrent();
});

test('an existing unknown directory entry is rejected without reading, overwriting or listing its name in errors', async () => {
  const dir = directory(), file = join(dir, 'synthetic-private-name'); fs.writeFileSync(file, 'SYNTHETIC_PRIVATE_BODY');
  await expect(open(dir)).rejects.toThrow(/^LEGACY_HOLD_OPEN_FAILED$/);
  expect(fs.readFileSync(file, 'utf8')).toBe('SYNTHETIC_PRIVATE_BODY'); expect(fs.readdirSync(dir)).toEqual(['synthetic-private-name']);
});

test.each(['', '{"partial":', '{"state":"ACTIVE"}\n', 'null\n'])('existing invalid/partial/ACTIVE journal fails closed and is preserved (%#)', async text => {
  const dir = directory(); fs.writeFileSync(journal(dir), text);
  await expect(open(dir)).rejects.toThrow('OPEN_FAILED'); expect(fs.readFileSync(journal(dir), 'utf8')).toBe(text);
  expect(fs.existsSync(join(dir, 'writer.lock'))).toBe(true);
});

test('corrupted persisted hash is rejected on next boot without repair', async () => {
  const dir = directory(), store = await open(dir); store.close();
  const corrupt = fs.readFileSync(journal(dir), 'utf8').replace('"state":"HOLD"', '"state":"NOPE"');
  fs.writeFileSync(journal(dir), corrupt);
  await expect(open(dir)).rejects.toThrow('OPEN_FAILED'); expect(fs.readFileSync(journal(dir), 'utf8')).toBe(corrupt);
});

test('a previous source or service journal cannot become authorization for new source', async () => {
  const dir = directory(), store = await open(dir); store.close(); const before = fs.readFileSync(journal(dir));
  await expect(open(dir, {binding: {...binding, sourceSha: 'b'.repeat(40)}})).rejects.toThrow('OPEN_FAILED');
  expect(fs.readFileSync(journal(dir))).toEqual(before);
});

test('an fsync failure cannot return a successful gate drain receipt and preserves failed lock', async () => {
  const dir = directory(); let count = 0;
  const store = await open(dir, {testIo: {fsync: fd => {if (++count === 2) throw Error('SYNTHETIC_PRIVATE_PATH'); fs.fsyncSync(fd);}}});
  const owner = {}, gate = new LegacyMaintenanceGate({binding, owner, assertMayActivate: async () => {store.assertCurrent(); return true;}, persistHold: store.persistHold});
  gate.boot(() => {}); await gate.activate({...binding, owner});
  await expect(gate.beginDrain({...binding, owner}, {timeoutMs: 1000})).rejects.toThrow('HOLD_PERSISTENCE_FAILED');
  expect(gate.snapshot().state).toBe('FAILED'); expect(store.snapshot().failed).toBe(true);
  store.close(); expect(fs.existsSync(join(dir, 'writer.lock'))).toBe(true);
  await expect(open(dir)).rejects.toThrow('OPEN_FAILED'); gate.close();
});

test('a partial append is not retried or repaired and never issues a success', async () => {
  const dir = directory(); let writes = 0;
  const write = ((fd: number, bytes: Buffer, offset: number, length: number) => fs.writeSync(fd, bytes, offset, ++writes === 2 ? 7 : length)) as typeof fs.writeSync;
  const store = await open(dir, {testIo: {write}}), before = fs.statSync(journal(dir)).size;
  await expect(store.persistHold(request(2))).rejects.toThrow('PERSIST_FAILED');
  expect(writes).toBe(2); expect(fs.statSync(journal(dir)).size).toBe(before + 7);
  await expect(store.persistHold(request(3))).rejects.toThrow('PERSIST_FAILED'); expect(writes).toBe(2);
  store.close(); expect(fs.existsSync(join(dir, 'writer.lock'))).toBe(true);
});

test.each([0, -1, 1.2, NaN, Number.MAX_SAFE_INTEGER + 1])('invalid generation cannot append (%s)', async generation => {
  const dir = directory(), store = await open(dir), before = fs.readFileSync(journal(dir));
  await expect(store.persistHold(request(generation))).rejects.toThrow('PERSIST_FAILED'); expect(fs.readFileSync(journal(dir))).toEqual(before);
});

test('same generation replay is rejected instead of silently acknowledging persistence', async () => {
  const dir = directory(), store = await open(dir); await store.persistHold(request(2));
  await expect(store.persistHold(request(2))).rejects.toThrow('PERSIST_FAILED'); expect(records(dir)).toHaveLength(2);
});

test('request accessors are rejected without invoking getters', async () => {
  const store = await open(), r = request(2); let read = false;
  Object.defineProperty(r, 'instanceId', {get() {read = true; return binding.instanceId;}, enumerable: true});
  await expect(store.persistHold(r)).rejects.toThrow('PERSIST_FAILED'); expect(read).toBe(false);
});

test('external modification of a current journal invalidates the owner and does not auto-resume', async () => {
  const dir = directory(), store = await open(dir); fs.appendFileSync(journal(dir), '{}\n');
  expect(() => store.assertCurrent()).toThrow('NOT_CURRENT'); expect(store.snapshot()).toMatchObject({state: 'HOLD', failed: true});
});

test('hardlinked journal is refused, including links added after boot', async () => {
  const dir = directory(), store = await open(dir); fs.linkSync(journal(dir), join(fixtures, 'hardlink-' + store.bootId));
  expect(() => store.assertCurrent()).toThrow('NOT_CURRENT'); expect(store.snapshot().failed).toBe(true);
});

test('junction/symlink directory is rejected without touching target contents', async () => {
  const target = directory(), link = join(fixtures, 'link-' + Date.now()); fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');
  await expect(open(link)).rejects.toThrow('OPEN_FAILED'); expect(fs.readdirSync(target)).toEqual([]);
});

test('journal size bound rejects oversized input before parsing or overwriting', async () => {
  const dir = directory(), text = Buffer.alloc(256 * 1024 + 1, 65); fs.writeFileSync(journal(dir), text);
  await expect(open(dir)).rejects.toThrow('OPEN_FAILED'); expect(fs.readFileSync(journal(dir))).toEqual(text);
});

test('bounded record count fails closed without journal rotation', async () => {
  const dir = directory(), store = await open(dir); for (let i = 1; i <= 255; i++) await store.persistHold(request(i));
  const before = fs.readFileSync(journal(dir)); await expect(store.persistHold(request(256))).rejects.toThrow('PERSIST_FAILED');
  expect(fs.readFileSync(journal(dir))).toEqual(before); expect(records(dir)).toHaveLength(256);
});

test('replayed valid historical boot identifiers fail validation even with recomputed hashes', async () => {
  const dir = directory(), first = await open(dir); first.close();
  const original = records(dir)[0], body = {...original, sequence: 2, previousSha256: original.recordSha256}; delete body.recordSha256;
  const record = {...body, recordSha256: createHash('sha256').update(JSON.stringify(body)).digest('hex')};
  fs.appendFileSync(journal(dir), JSON.stringify(record) + '\n'); await expect(open(dir)).rejects.toThrow('OPEN_FAILED');
});

test('linux-private cannot be simulated with test IO or on Windows', async () => {
  await expect(open(directory(), {mode: 'linux-private', testIo: {fsync: fs.fsyncSync}})).rejects.toThrow('OPEN_FAILED');
  if (process.platform !== 'linux') await expect(open(directory(), {mode: 'linux-private'})).rejects.toThrow('OPEN_FAILED');
});

test('a normal close only releases its own lock and retains the append-only journal', async () => {
  const dir = directory(), store = await open(dir), before = fs.readFileSync(journal(dir)); store.close(); store.close();
  expect(fs.readFileSync(journal(dir))).toEqual(before); expect(fs.readdirSync(dir)).toEqual(['hold-journal.jsonl']);
  expect(store.snapshot().closed).toBe(true); expect(() => store.assertCurrent()).toThrow('NOT_CURRENT');
});

test('a replaced lock is preserved when ownership changes between descriptor close and release', async () => {
  const dir = directory(), store = await open(dir), native = require('fs') as typeof fs, originalClose = native.closeSync;
  let calls = 0;
  const spy = jest.spyOn(native, 'closeSync').mockImplementation(fd => {
    originalClose(fd);
    if (++calls === 2) {fs.renameSync(join(dir, 'writer.lock'), join(dir, 'former-lock')); fs.writeFileSync(join(dir, 'writer.lock'), 'SYNTHETIC_REPLACEMENT_OWNER');}
  });
  try {
    expect(() => store.close()).toThrow('CLOSE_FAILED');
    expect(fs.readFileSync(join(dir, 'writer.lock'), 'utf8')).toBe('SYNTHETIC_REPLACEMENT_OWNER');
    expect(store.snapshot()).toMatchObject({closed: true, failed: true});
  } finally {spy.mockRestore();}
});

// These must run on a real Linux filesystem. Windows synthetic checks cannot
// establish Linux uid/mode/NOFOLLOW/directory-fsync behavior.
const linuxTest = process.platform === 'linux' ? test : test.skip;
linuxTest('native Linux private journal boot, drain and clean restart keep HOLD with private modes', async () => {
  const dir = directory(); fs.chmodSync(dir, 0o700);
  const first = await open(dir, {mode: 'linux-private'}), firstBoot = first.bootId;
  for (const name of ['hold-journal.jsonl', 'writer.lock']) {
    const stat = fs.lstatSync(join(dir, name));
    expect(stat.uid).toBe(process.getuid!()); expect(stat.mode & 0o777).toBe(0o600);
  }
  const owner = {}, gate = new LegacyMaintenanceGate({binding, owner,
    assertMayActivate: async () => {first.assertCurrent(); return true;}, persistHold: first.persistHold});
  const startup = jest.fn(); gate.boot(startup);
  expect(gate.snapshot().state).toBe('HOLD'); expect(startup).not.toHaveBeenCalled();
  await gate.activate({...binding, owner});
  const receipt = await gate.beginDrain({...binding, owner}, {timeoutMs: 1000});
  expect(gate.isReceiptCurrent(receipt)).toBe(true); expect(first.snapshot()).toMatchObject({state: 'HOLD', sequence: 2});
  gate.close(); first.close();
  const next = await open(dir, {mode: 'linux-private'});
  expect(next.bootId).not.toBe(firstBoot); expect(next.snapshot()).toMatchObject({state: 'HOLD', generation: 0, sequence: 3, mode: 'linux-private'});
  expect(records(dir).map(r => r.kind)).toEqual(['BOOT', 'DRAIN', 'BOOT']);
});

linuxTest('native Linux refuses weak directory, journal and lock permissions', async () => {
  const weakDir = directory(); fs.chmodSync(weakDir, 0o755);
  await expect(open(weakDir, {mode: 'linux-private'})).rejects.toThrow('OPEN_FAILED');
  expect(fs.readdirSync(weakDir)).toEqual([]);
  const weakFile = directory(); fs.chmodSync(weakFile, 0o700);
  const prior = await open(weakFile, {mode: 'linux-private'}); prior.close();
  const before = fs.readFileSync(journal(weakFile)); fs.chmodSync(journal(weakFile), 0o640);
  await expect(open(weakFile, {mode: 'linux-private'})).rejects.toThrow('OPEN_FAILED');
  expect(fs.readFileSync(journal(weakFile))).toEqual(before);
  const weakLock = directory(); fs.chmodSync(weakLock, 0o700);
  const owner = await open(weakLock, {mode: 'linux-private'}); fs.chmodSync(join(weakLock, 'writer.lock'), 0o640);
  expect(() => owner.assertCurrent()).toThrow('NOT_CURRENT'); owner.close();
  expect(fs.existsSync(join(weakLock, 'writer.lock'))).toBe(true);
});
