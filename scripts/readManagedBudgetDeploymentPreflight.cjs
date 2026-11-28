'use strict';
// Read-only deployment inventory. Never print environment values, identity
// hashes, raw errors, credentials, database names/content, or credential hashes.
const fs = require('node:fs');
const crypto = require('node:crypto');
const ACCOUNT = 'srv-db9j7ndg1s2s738ts8mg';
const KEYS = Object.freeze([
  'OPENAI_API_KEY', 'OPENAI_COSTS_ADMIN_KEY', 'OPENAI_COSTS_PROJECT_ID',
  'VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON', 'VERORY_OPERATIONS_OWNER_IDENTITY_SHA256',
  'VERORY_MANAGED_AI_BUDGET_JSON', 'VERORY_MANAGED_INFRASTRUCTURE_JSON',
  'RENDER_READONLY_API_TOKEN', 'VERORY_BUDGET_GMAIL_OAUTH_JSON',
]);
const MAX_TOOL_BYTES = 128 * 1024 * 1024;
const sameMetadata = (a, b) => ['dev', 'ino', 'mode', 'uid', 'gid', 'nlink', 'size', 'mtimeMs', 'ctimeMs']
  .every(key => a[key] === b[key]);
function inspectPublicTool(path, io) {
  const item = {path, state: 'ABSENT'};
  const parents = path === '/usr/bin/ffmpeg' ? ['/', '/usr', '/usr/bin'] : ['/', '/usr', '/usr/local', '/usr/local/bin'];
  let fd;
  try {
    const ancestors = [];
    for (const parent of parents) {
      const stat = io.lstatSync(parent);
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        item.state = 'UNVERIFIED_ANCESTOR';
        return item;
      }
      ancestors.push(stat);
    }
    const checkAncestors = () => parents.forEach((parent, index) => {
      const stat = io.lstatSync(parent);
      if (stat.isSymbolicLink() || !stat.isDirectory() || !sameMetadata(stat, ancestors[index])) throw Error();
    });
    const before = io.lstatSync(path);
    const regular = stat => stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1;
    if (!regular(before) || !Number.isSafeInteger(before.size) || before.size < 1 || before.size > MAX_TOOL_BYTES) {
      item.state = 'UNVERIFIED_TYPE_OR_SIZE';
      return item;
    }
    const constants = io.constants || fs.constants;
    if (![constants.O_RDONLY, constants.O_NOFOLLOW, constants.O_NONBLOCK].every(Number.isInteger)) throw Error();
    fd = io.openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const checkFile = stat => { if (!regular(stat) || !sameMetadata(stat, before)) throw Error(); };
    checkFile(io.fstatSync(fd));
    checkAncestors();
    checkFile(io.lstatSync(path));
    // Read at most the observed size plus one EOF probe; never read to EOF
    // without a bound. Metadata rechecks observe races, not a writer lock.
    const buffer = Buffer.alloc(Math.min(64 * 1024, before.size));
    const hash = crypto.createHash('sha256');
    let offset = 0;
    while (offset < before.size) {
      const length = Math.min(buffer.length, before.size - offset);
      const count = io.readSync(fd, buffer, 0, length, offset);
      if (!Number.isInteger(count) || count < 1 || count > length) throw Error();
      hash.update(buffer.subarray(0, count));
      offset += count;
      checkFile(io.fstatSync(fd));
    }
    if (io.readSync(fd, buffer, 0, 1, offset) !== 0) throw Error();
    checkFile(io.fstatSync(fd));
    checkFile(io.lstatSync(path));
    checkAncestors();
    item.state = 'OBSERVED_NOT_INDEPENDENTLY_VERIFIED';
    item.bytes = offset;
    item.sha256 = hash.digest('hex');
  } catch (error) {
    item.state = fd === undefined && error && error.code === 'ENOENT' ? 'ABSENT' : 'INSPECTION_FAILED';
  } finally {
    if (fd !== undefined) {
      try { io.closeSync(fd); } catch {
        item.state = 'INSPECTION_FAILED';
        delete item.bytes;
        delete item.sha256;
      }
    }
  }
  return item;
}
function inspect(env, expected, io = fs, runtime = process) {
  if (!expected || expected.service !== ACCOUNT || !/^[a-f0-9]{40}$/.test(expected.source || '')
      || env.RENDER_SERVICE_ID !== expected.service || env.RENDER_GIT_COMMIT !== expected.source) {
    return {version: 1, status: 'STOP', code: 'SERVICE_SOURCE_BINDING_MISMATCH'};
  }
  const present = {};
  for (const key of KEYS) present[key] = typeof env[key] === 'string' && env[key].length > 0;
  let ownerBinding = false, gmailShape = false;
  try {
    const owners = JSON.parse(env.VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON || 'null');
    ownerBinding = Array.isArray(owners) && owners.length === 1
      && /^[a-f0-9]{64}$/.test(owners[0]) && owners[0] === env.VERORY_OPERATIONS_OWNER_IDENTITY_SHA256;
  } catch { /* Fixed boolean only. */ }
  try {
    const mail = JSON.parse(env.VERORY_BUDGET_GMAIL_OAUTH_JSON || 'null');
    gmailShape = !!mail && Object.keys(mail).sort().join(',') === 'clientId,clientSecret,refreshToken,scope'
      && mail.scope === 'https://www.googleapis.com/auth/gmail.send'
      && ['clientId', 'clientSecret', 'refreshToken'].every(key => typeof mail[key] === 'string' && mail[key].length >= 8);
  } catch { /* Fixed boolean only. */ }
  const enumeration = (value, values) => values.includes(value) ? value : value === undefined ? 'ABSENT' : 'OTHER';
  const tools = [];
  if (runtime.platform === 'linux') {
    // Fixed public paths only; reject observed leaf or ancestor links, even on
    // systems that intentionally use those links. No execution or fallback.
    for (const path of ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg']) {
      tools.push(inspectPublicTool(path, io));
    }
  }
  return {
    version: 1, status: 'READ_ONLY_INVENTORY', service: expected.service, source: expected.source,
    runtime: {node: runtime.version, platform: runtime.platform, arch: runtime.arch}, present,
    configuration: {
      managedEnabled: enumeration(env.VERORY_MANAGED_AI_BUDGET_ENABLED, ['0', '1']),
      operationsEnabled: enumeration(env.VERORY_OPERATIONS_ENABLED, ['0', '1']),
      billingModel: enumeration(env.VERORY_BILLING_MODEL, ['credit-packs', 'subscription']),
      ownerBinding, gmailShape,
    },
    publicTools: tools,
    verified: {credentialPermissions: false, ownerIdentity: false, fullRuntime: false, databaseMigration: false},
    effects: {writes: 0, networkRequests: 0, childProcesses: 0, databaseReads: 0},
  };
}
module.exports = {inspect, KEYS};
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 2 || !args[0].startsWith('--service=') || !args[1].startsWith('--source=')) throw Error();
    const result = inspect(process.env, {service: args[0].slice(10), source: args[1].slice(9)});
    console.log(JSON.stringify(result));
    if (result.status === 'STOP') process.exitCode = 1;
  } catch {
    console.log(JSON.stringify({version: 1, status: 'STOP', code: 'READ_ONLY_PREFLIGHT_FAILED'}));
    process.exitCode = 1;
  }
}
