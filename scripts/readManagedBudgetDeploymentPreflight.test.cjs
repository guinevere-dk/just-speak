'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {inspect, KEYS} = require('./readManagedBudgetDeploymentPreflight.cjs');
const expected = {service: 'srv-db9j7ndg1s2s738ts8mg', source: '4e1b54c6ebf53bd7ef6f347be3e65441c829563e'};
const base = {RENDER_SERVICE_ID: expected.service, RENDER_GIT_COMMIT: expected.source};
const windows = {platform: 'win32', version: 'v24.15.0', arch: 'x64'};
test('wrong service/source never inspects configuration or files', () => {
  const env = new Proxy({}, {get: (_, key) => { if (key !== 'RENDER_SERVICE_ID') throw Error('must not read'); }});
  assert.equal(inspect(env, expected, {}).code, 'SERVICE_SOURCE_BINDING_MISMATCH');
  assert.equal(inspect(base, {...expected, source: 'bad'}, {}).status, 'STOP');
});
test('missing configuration is reported without treating inventory as runtime verification', () => {
  const result = inspect(base, expected, {}, windows);
  assert.equal(result.status, 'READ_ONLY_INVENTORY');
  assert.deepEqual(Object.keys(result.present), KEYS);
  assert(Object.values(result.present).every(value => value === false));
  assert(Object.values(result.verified).every(value => value === false));
  assert(Object.values(result.effects).every(value => value === 0));
});
test('secrets and identity hashes are never returned even on malformed input', () => {
  const secret = 'SYNTHETIC-SECRET-NEVER-OUTPUT-812345';
  const owner = 'e'.repeat(64);
  const env = {...base, ...Object.fromEntries(KEYS.map(key => [key, secret])),
    VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON: JSON.stringify([owner]),
    VERORY_OPERATIONS_OWNER_IDENTITY_SHA256: owner,
    VERORY_BUDGET_GMAIL_OAUTH_JSON: JSON.stringify({clientId: secret, clientSecret: secret, refreshToken: secret, scope: 'https://www.googleapis.com/auth/gmail.send'}),
    VERORY_MANAGED_AI_BUDGET_ENABLED: secret,
  };
  const result = inspect(env, expected, {}, windows);
  assert.equal(result.configuration.ownerBinding, true);
  assert.equal(result.configuration.gmailShape, true);
  assert.equal(result.configuration.managedEnabled, 'OTHER');
  assert(!JSON.stringify(result).includes(secret));
  assert(!JSON.stringify(result).includes(owner));
  env.VERORY_BUDGET_GMAIL_OAUTH_JSON = '{' + secret;
  assert.equal(inspect(env, expected, {}, windows).configuration.gmailShape, false);
});
test('Linux public path ancestor links are not followed and raw errors are suppressed', () => {
  let calls = 0;
  const io = {lstatSync() { if (++calls === 1) return {isFile: () => false, isSymbolicLink: () => true}; throw Error('PRIVATE-PATH-AND-CONTENT'); }};
  const result = inspect(base, expected, io, {...windows, platform: 'linux'});
  assert.equal(result.publicTools[0].state, 'UNVERIFIED_ANCESTOR');
  assert.equal(result.publicTools[1].state, 'INSPECTION_FAILED');
  assert(!JSON.stringify(result).includes('PRIVATE-PATH'));
});

// All Linux file operations below are in-memory fixtures, including flags.
// No native files, public binaries, credentials, or protected inputs are read.
const binary = '/usr/bin/ffmpeg';
const linux = {...windows, platform: 'linux'};
function stat(kind = 'file', overrides = {}) {
  return {dev: 1, ino: 2, mode: kind === 'directory' ? 0o40755 : 0o100755, uid: 0, gid: 0,
    nlink: 1, size: 140000, mtimeMs: 10, ctimeMs: 10,
    isFile: () => kind === 'file', isDirectory: () => kind === 'directory', isSymbolicLink: () => kind === 'link', ...overrides};
}
function fixture(hooks = {}) {
  const data = Buffer.alloc(140000, 83), calls = {opens: [], reads: [], closes: 0}, counts = new Map();
  const next = key => { const value = (counts.get(key) || 0) + 1; counts.set(key, value); return value; };
  const io = {
    constants: {O_RDONLY: 0, O_NOFOLLOW: 0x20000, O_NONBLOCK: 0x800},
    lstatSync(path) {
      const count = next(path);
      if (path === '/usr/local/bin/ffmpeg') throw Object.assign(Error('SYNTHETIC_ABSENT'), {code: 'ENOENT'});
      const value = path === binary ? stat() : stat('directory');
      return hooks.lstat ? hooks.lstat(path, count, value) : value;
    },
    openSync(path, flags) { calls.opens.push({path, flags}); return 7; },
    fstatSync() { const count = next('fd'); return hooks.fstat ? hooks.fstat(count, stat()) : stat(); },
    readSync(fd, buffer, offset, length, position) {
      calls.reads.push({length, position});
      if (hooks.read) return hooks.read(buffer, offset, length, position, data);
      const count = Math.min(length, Math.max(0, data.length - position));
      data.copy(buffer, offset, position, position + count); return count;
    },
    closeSync() { calls.closes++; if (hooks.close) hooks.close(); },
  };
  return {data, calls, io, run: () => inspect(base, expected, io, linux)};
}
function rejected(result) {
  assert.equal(result.publicTools[0].state, 'INSPECTION_FAILED');
  assert.equal(result.publicTools[0].sha256, undefined);
  assert.equal(result.publicTools[0].bytes, undefined);
}
test('fixed regular single-link binary is hashed with bounded reads and nonblocking nofollow flags', () => {
  const f = fixture(), result = f.run();
  assert.deepEqual(result.publicTools[0], {path: binary, state: 'OBSERVED_NOT_INDEPENDENTLY_VERIFIED', bytes: f.data.length,
    sha256: createHash('sha256').update(f.data).digest('hex')});
  assert.equal(result.publicTools[1].state, 'ABSENT');
  assert.deepEqual(f.calls.opens, [{path: binary, flags: 0x20800}]);
  assert(f.calls.reads.every(read => read.length <= 65536));
  assert.equal(f.calls.reads.reduce((sum, read) => sum + read.length, 0), f.data.length + 1);
  assert.equal(f.calls.closes, 1);
});
for (const parent of ['/', '/usr', '/usr/bin', '/usr/local', '/usr/local/bin']) {
  test(`fixed ancestor ${parent} symlink is unverified without opening beneath it`, () => {
    const f = fixture({lstat: (path, count, value) => path === parent ? stat('link') : value});
    const result = f.run(), index = parent.startsWith('/usr/local') ? 1 : 0;
    assert.equal(result.publicTools[index].state, 'UNVERIFIED_ANCESTOR');
    assert(!f.calls.opens.some(open => open.path === result.publicTools[index].path));
  });
}
for (const [name, value] of [['leaf symlink', stat('link')], ['hard link', stat('file', {nlink: 2})],
  ['empty file', stat('file', {size: 0})], ['oversized file', stat('file', {size: 128 * 1024 * 1024 + 1})]]) {
  test(`${name} is rejected before open`, () => {
    const f = fixture({lstat: (path, count, original) => path === binary ? value : original});
    assert.equal(f.run().publicTools[0].state, 'UNVERIFIED_TYPE_OR_SIZE');
    assert.equal(f.calls.opens.length, 0); assert.equal(f.calls.reads.length, 0);
  });
}
for (const [name, opened] of [['FIFO replacement', stat('fifo')], ['inode replacement', stat('file', {ino: 3})], ['new hard link', stat('file', {nlink: 2})]]) {
  test(`${name} after nonblocking open is rejected before reading`, () => {
    const f = fixture({fstat: () => opened}); rejected(f.run());
    assert.equal(f.calls.opens[0].flags & f.io.constants.O_NONBLOCK, f.io.constants.O_NONBLOCK);
    assert.equal(f.calls.reads.length, 0); assert.equal(f.calls.closes, 1);
  });
}
test('growth during reading is rejected after one bounded chunk without a hash', () => {
  const f = fixture({fstat: (count, value) => count > 1 ? {...value, size: value.size + 1024 * 1024} : value});
  rejected(f.run()); assert.equal(f.calls.reads.length, 1); assert.equal(f.calls.reads[0].length, 65536); assert.equal(f.calls.closes, 1);
});
test('extra byte is rejected even when metadata claims the old size', () => {
  const f = fixture({read: (buffer, offset, length) => {buffer.fill(83, offset, offset + length); return length;}});
  rejected(f.run());
  assert.equal(f.calls.reads.reduce((sum, read) => sum + read.length, 0), f.data.length + 1);
});
test('early EOF cannot be accepted as a complete observed binary', () => {
  const f = fixture({read: () => 0}); rejected(f.run()); assert.equal(f.calls.reads.length, 1);
});
for (const [name, hooks] of [
  ['leaf changed after reading', {lstat: (path, count, value) => path === binary && count > 2 ? {...value, ino: 3} : value}],
  ['ancestor changed before reading', {lstat: (path, count, value) => path === '/usr' && count > 1 ? stat('link') : value}],
  ['ancestor changed after reading', {lstat: (path, count, value) => path === '/usr' && count > 2 ? {...value, ino: 3} : value}],
  ['same-size write detected', {fstat: (count, value) => count > 1 ? {...value, mtimeMs: 11} : value}],
]) {
  test(`${name} suppresses hash and size`, () => {
    const f = fixture(hooks); rejected(f.run()); assert.equal(f.calls.closes, 1);
    if (name === 'ancestor changed before reading') assert.equal(f.calls.reads.length, 0);
  });
}
for (const action of ['read', 'close']) {
  test(`${action} error is sanitized and produces no successful hash`, () => {
    const f = fixture({[action]: () => {throw Error('SYNTHETIC-PRIVATE-ERROR');}}), result = f.run(); rejected(result);
    assert.equal(f.calls.closes, 1); assert(!JSON.stringify(result).includes('SYNTHETIC-PRIVATE-ERROR'));
  });
}
