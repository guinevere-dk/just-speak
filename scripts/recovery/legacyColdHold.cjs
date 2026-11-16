'use strict';
// Trusted external entrypoint. Deploy only with independently reviewed artifact,
// service and deployment pins. No business activation path exists in this tool.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const PINS = Object.freeze({
  account: {serviceId: 'srv-db9j7ndg1s2s738ts8mg', state: '/var/data/verory-account-maintenance-cold'},
  gateway: {serviceId: 'srv-dapr62s9v7es739l8ejg', state: '/var/data/just-speak-maintenance-cold'},
});
const LAUNCHER = 'app/src/server/legacyMaintenanceLauncher.js';
const fail = code => {throw Error('LEGACY_COLD_HOLD_' + code);};
const check = (ok, code) => {if (!ok) fail(code);};
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const plain = value => value && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value))
  && Object.values(Object.getOwnPropertyDescriptors(value)).every(d => 'value' in d);
function exact(value, names) {check(plain(value) && Object.keys(value).sort().join('|') === [...names].sort().join('|'), 'INPUT_INVALID');}
function checkChain(directory) {
  check(path.isAbsolute(directory) && path.resolve(directory) === directory, 'PATH_INVALID');
  for (let at = directory; ; at = path.dirname(at)) {
    const stat = fs.lstatSync(at); check(stat.isDirectory() && !stat.isSymbolicLink(), 'PATH_BOUNDARY');
    if (path.dirname(at) === at) break;
  }
  check(fs.realpathSync(directory) === directory, 'PATH_BOUNDARY');
}
function readPublic(file, maximum) {
  checkChain(path.dirname(file));
  const before = fs.lstatSync(file);
  check(before.isFile() && !before.isSymbolicLink() && before.nlink === 1 && before.size <= maximum, 'FILE_BOUNDARY');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const first = fs.fstatSync(fd); check(first.dev === before.dev && first.ino === before.ino && first.size === before.size, 'FILE_CHANGED');
    const bytes = Buffer.alloc(first.size); let at = 0;
    while (at < bytes.length) {const n = fs.readSync(fd, bytes, at, bytes.length - at, at); check(n > 0, 'FILE_CHANGED'); at += n;}
    check(fs.readSync(fd, Buffer.alloc(1), 0, 1, at) === 0, 'FILE_CHANGED');
    const after = fs.fstatSync(fd), current = fs.lstatSync(file);
    check(after.size === first.size && after.mtimeMs === first.mtimeMs && after.ctimeMs === first.ctimeMs
      && current.dev === first.dev && current.ino === first.ino && current.nlink === 1 && !current.isSymbolicLink(), 'FILE_CHANGED');
    check(Buffer.from(bytes.toString('utf8')).equals(bytes), 'FILE_ENCODING'); return bytes;
  } finally {fs.closeSync(fd);}
}
/** Verify the externally pinned manifest and launcher bytes BEFORE loading the
 * package verifier. The latter then verifies the exact complete package. */
function trustedLauncher(directory, expectedArtifactId) {
  check(/^[a-f0-9]{64}$/.test(expectedArtifactId), 'TRUSTED_ARTIFACT_REQUIRED');
  const raw = readPublic(path.join(directory, 'artifact.json'), 1024 * 1024);
  check(digest(raw) === expectedArtifactId, 'ARTIFACT_HASH');
  const manifest = JSON.parse(raw.toString('utf8'));
  check(plain(manifest.files) && /^[a-f0-9]{64}$/.test(manifest.files[LAUNCHER]), 'LAUNCHER_MANIFEST');
  const filename = path.join(directory, ...LAUNCHER.split('/')), source = readPublic(filename, 1024 * 1024);
  check(digest(source) === manifest.files[LAUNCHER], 'LAUNCHER_HASH');
  const builtin = new Set(['fs', 'crypto', 'path', 'module', 'node:fs', 'node:crypto', 'node:path', 'node:module']);
  const box = {exports: {}};
  const load = name => {check(builtin.has(name), 'LAUNCHER_IMPORT'); return require(name);};
  new Function('require', 'module', 'exports', '__filename', '__dirname', source.toString('utf8'))
    (load, box, box.exports, filename, path.dirname(filename));
  check(typeof box.exports.verifyLegacyPackageDirectory === 'function' && typeof box.exports.launchLegacyMaintenance === 'function', 'LAUNCHER_EXPORTS');
  return box.exports;
}
function stateDirectories(root, mode) {
  checkChain(path.dirname(root));
  function ensure(directory) {
    try {fs.mkdirSync(directory, {mode: 0o700});}
    catch (error) {if (error.code !== 'EEXIST') throw error;}
    checkChain(directory); const stat = fs.lstatSync(directory);
    if (mode === 'linux-private') check(stat.uid === process.getuid() && (stat.mode & 0o777) === 0o700, 'STATE_PRIVATE_BOUNDARY');
  }
  ensure(root);
  // Only this dedicated maintenance directory is reused. Existing sockets,
  // crashed locks and unexpected state remain untouched and fail closed below.
  const listing = fs.opendirSync(root); let count = 0;
  try {for (let entry; (entry = listing.readSync()); ) {
    check(++count <= 2 && ['hold', 'operator'].includes(entry.name), 'STATE_NOT_DEDICATED');
  }} finally {listing.closeSync();}
  const holdDirectory = path.join(root, 'hold'), operatorDirectory = path.join(root, 'operator');
  ensure(holdDirectory); ensure(operatorDirectory); return {holdDirectory, operatorDirectory};
}
function argumentsFor(argv) {
  check(argv.length === 6, 'ARGUMENTS_INVALID');
  const [role, packageDirectory, artifactId, serviceId, deploymentSha, port] = argv;
  check(/^[0-9]{1,5}$/.test(port), 'PORT_INVALID');
  return {role, packageDirectory, artifactId, serviceId, deploymentSha, port: Number(port), mode: 'linux-private'};
}

/** Synthetic mode is an explicit test API, not a CLI switch. Production reads
 * only three public Render identity fields; it never reads runtime credentials.
 * The observed instance is bound to this boot, NOT approved for activation. */
async function startColdHold(input, synthetic) {
  exact(input, ['role', 'packageDirectory', 'artifactId', 'serviceId', 'deploymentSha', 'port', 'mode']);
  input = Object.freeze({...input});
  check(Object.hasOwn(PINS, input.role) && input.serviceId === PINS[input.role].serviceId
    && /^[a-f0-9]{40}$/.test(input.deploymentSha) && /^[a-f0-9]{64}$/.test(input.artifactId)
    && path.isAbsolute(input.packageDirectory) && path.resolve(input.packageDirectory) === input.packageDirectory, 'BINDING_INVALID');
  check(['linux-private', 'synthetic'].includes(input.mode), 'MODE_INVALID');
  if (input.mode === 'linux-private') check(process.platform === 'linux' && !!process.getuid && synthetic === undefined
    && Number.isSafeInteger(input.port) && input.port >= 1024 && input.port <= 65535, 'PRODUCTION_BOUNDARY');
  else {exact(synthetic, ['readIdentityEnvironment', 'stateDirectory']); check(typeof synthetic.readIdentityEnvironment === 'function'
    && Number.isSafeInteger(input.port) && input.port >= 0 && input.port <= 65535, 'SYNTHETIC_BOUNDARY');}
  const readIdentity = () => {
    const env = input.mode === 'linux-private' ? process.env : synthetic.readIdentityEnvironment();
    // Do not enumerate or copy unrelated environment values.
    return {RENDER_SERVICE_ID: env.RENDER_SERVICE_ID, RENDER_INSTANCE_ID: env.RENDER_INSTANCE_ID, RENDER_GIT_COMMIT: env.RENDER_GIT_COMMIT};
  };
  const environment = readIdentity();
  check(environment.RENDER_SERVICE_ID === input.serviceId && environment.RENDER_GIT_COMMIT === input.deploymentSha
    && typeof environment.RENDER_INSTANCE_ID === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(environment.RENDER_INSTANCE_ID), 'ACTUAL_INSTANCE_MISMATCH');
  const loader = trustedLauncher(input.packageDirectory, input.artifactId);
  const verifiedPackage = loader.verifyLegacyPackageDirectory({directory: input.packageDirectory, expectedArtifactId: input.artifactId});
  check(verifiedPackage.role === input.role && verifiedPackage.serviceId === input.serviceId && verifiedPackage.gitBound, 'PACKAGE_BINDING');
  const stateRoot = input.mode === 'linux-private' ? PINS[input.role].state : synthetic.stateDirectory;
  const relative = path.relative(input.packageDirectory, stateRoot), reverse = path.relative(stateRoot, input.packageDirectory);
  const outside = value => path.isAbsolute(value) || value === '..' || value.startsWith('..' + path.sep);
  check(outside(relative) && outside(reverse), 'STATE_OVERLAP');
  const directories = stateDirectories(stateRoot, input.mode);
  const attempts = {activationDenied: 0, dependencyLoadDenied: 0, runtimeEnvironmentDenied: 0, syntheticRuntimeDenied: 0};
  const deny = field => {attempts[field]++; fail('BUSINESS_ACTIVATION_DISABLED');};
  const app = await loader.launchLegacyMaintenance({mode: input.mode, verifiedPackage,
    approvedInstance: {serviceId: input.serviceId, instanceId: environment.RENDER_INSTANCE_ID, deploymentSha: input.deploymentSha},
    environmentContract: {serviceIdKey: 'RENDER_SERVICE_ID', instanceIdKey: 'RENDER_INSTANCE_ID', deploymentShaKey: 'RENDER_GIT_COMMIT'},
    ...directories, front: {host: input.mode === 'linux-private' ? '0.0.0.0' : '127.0.0.1', port: input.port},
    authorizeActivation: async () => deny('activationDenied'),
    loadPublicDependency: () => deny('dependencyLoadDenied'), readRuntimeEnvironment: () => deny('runtimeEnvironmentDenied'),
    ...(input.mode === 'synthetic' ? {synthetic: {readIdentityEnvironment: readIdentity, loadRuntime: async () => deny('syntheticRuntimeDenied')}} : {}),
  });
  const receipt = () => Object.freeze({kind: 'legacy-cold-hold-v1', state: app.snapshot().state,
    serviceId: input.serviceId, deploymentSha: input.deploymentSha, artifactId: input.artifactId,
    productSourceSha: verifiedPackage.productSourceSha, deployedBaselineSha: verifiedPackage.deployedBaselineSha,
    instanceId: environment.RENDER_INSTANCE_ID, instanceAuthority: 'OBSERVED_PLATFORM_INSTANCE_ONLY', bootId: app.identity.bootId,
    processId: app.processId, port: app.frontAddress.port,
    runtime: {nodeVersion: process.version, nodeAbi: process.versions.modules, platform: process.platform, arch: process.arch},
    businessActivation: 'PERMANENTLY_DISABLED',
    applicationReady: false, transportHealthOnly: true, businessRuntimeLoaded: false,
    priorWriterAbsence: 'NOT_PROVEN', externalPendingSettlement: 'NOT_PROVEN', fullInventory: 'NOT_PROVEN',
    backupReady: false, productionApproval: false, attempts: {...attempts}});
  return Object.freeze({receipt, close: () => app.close(),
    ...(input.mode === 'synthetic' ? {syntheticControl: app.syntheticControl, identity: app.identity,
      loadedModules: () => app.loadedModules()} : {})});
}
function safeCode(error) {return error instanceof Error && /^LEGACY_(?:COLD_HOLD|LAUNCHER|HOLD|OPERATOR)_[A-Z_]+$/.test(error.message) ? error.message : 'LEGACY_COLD_HOLD_FAILED';}
module.exports = {startColdHold, argumentsFor};
if (require.main === module) {
  let active, stopping;
  const stop = () => {if (!stopping && active) stopping = active.close().then(() => {process.exitCode = 0;}, error => {
    process.stderr.write(JSON.stringify({kind: 'legacy-cold-hold-v1', status: 'STOP', code: safeCode(error), backupReady: false}) + '\n'); process.exitCode = 1;
  });};
  Promise.resolve().then(() => startColdHold(argumentsFor(process.argv.slice(2)))).then(app => {
    active = app; process.on('SIGTERM', stop); process.on('SIGINT', stop); process.stdout.write(JSON.stringify(app.receipt()) + '\n');
  }).catch(error => {process.stderr.write(JSON.stringify({kind: 'legacy-cold-hold-v1', status: 'STOP', code: safeCode(error), backupReady: false}) + '\n'); process.exitCode = 1;});
}
