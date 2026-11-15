'use strict';

// Public-only standalone probe. prepare uses the existing local compiler; run
// uses Node builtins only and never installs packages or opens runtime DB/keys.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const SOURCE_SHA = 'c63bee9c939fc23dddfec6bc6c09def443073023';
const SOURCE_PINS = Object.freeze({
  'legacyHoldStore.ts': 'c8721d0a6fb74efc7433fec1394a7a05eb1b0f87199851319912c0d0dae3a29f',
  'legacyMaintenanceGate.ts': 'c9e25a943a89a845e935b40c0f5ce9002c88259c53e71f9d0b017e2c3ea305ca',
});
const RUNNER = 'runLinuxHoldProbe.cjs', MANIFEST = 'public-probe-manifest.json';
const MODULES = ['legacyHoldStore.cjs', 'legacyMaintenanceGate.cjs'];
const MAX_INPUT = 256 * 1024;
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const fail = code => {throw Error('LINUX_HOLD_PROBE_' + code);};
function directoryChain(directory) {
  if (!path.isAbsolute(directory) || path.resolve(directory) !== directory) fail('PATH_INVALID');
  const ids = [];
  for (let at = directory; ; at = path.dirname(at)) {
    const stat = fs.lstatSync(at);
    if (!stat.isDirectory() || stat.isSymbolicLink()) fail('PATH_BOUNDARY');
    ids.push([stat.dev, stat.ino]); if (path.dirname(at) === at) break;
  }
  return JSON.stringify(ids);
}
function readFile(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > MAX_INPUT) fail('INPUT_BOUNDARY');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(fd);
    if (stat.dev !== opened.dev || stat.ino !== opened.ino || stat.size !== opened.size) fail('INPUT_CHANGED');
    const bytes = Buffer.alloc(stat.size);
    if (fs.readSync(fd, bytes, 0, bytes.length, 0) !== bytes.length) fail('INPUT_CHANGED');
    return bytes;
  } finally {fs.closeSync(fd);}
}
function listNames(directory) {
  const result = [], stream = fs.opendirSync(directory);
  try {for (let entry; (entry = stream.readSync()); ) {if (result.length >= 4) fail('PACKAGE_FILE_SET'); result.push(entry.name);}}
  finally {stream.closeSync();}
  return result.sort();
}
function prepareProbe({sourceDirectory, outputDirectory}) {
  const source = path.resolve(sourceDirectory), output = path.resolve(outputDirectory);
  const before = directoryChain(source), artifactRoot = path.join(source, 'artifacts');
  if (!output.startsWith(artifactRoot + path.sep) || output === artifactRoot) fail('OUTPUT_SCOPE');
  directoryChain(path.dirname(output));
  if (fs.existsSync(output)) fail('OUTPUT_EXISTS');
  const sourceFiles = Object.entries(SOURCE_PINS).map(([name, expected]) => {
    const text = readFile(path.join(source, 'scripts', 'recovery', name)).toString('utf8').replace(/\r\n/g, '\n');
    if (hash(text) !== expected) fail('SOURCE_PIN'); return {name, text, sha256: expected};
  });
  const ts = require('typescript'); // Existing local dependency, prepare only.
  const compilerOptions = {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true};
  const compiled = sourceFiles.map(file => {
    const result = ts.transpileModule(file.text, {compilerOptions, fileName: file.name, reportDiagnostics: true});
    if ((result.diagnostics || []).some(d => d.category === ts.DiagnosticCategory.Error)) fail('COMPILE_FAILED');
    return {name: file.name.replace(/\.ts$/, '.cjs'), bytes: Buffer.from(result.outputText)};
  });
  // Reviewable builtin-only import allowlist; this is not an OS isolation claim.
  for (const file of compiled) {
    const imports = [...file.bytes.toString('utf8').matchAll(/require\("([^"]+)"\)/g)].map(m => m[1]);
    if (imports.some(name => !['fs', 'crypto', 'path', 'async_hooks'].includes(name))) fail('NON_BUILTIN_IMPORT');
  }
  const runner = readFile(__filename);
  if (before !== directoryChain(source)) fail('SOURCE_CHANGED');
  fs.mkdirSync(output, {mode: 0o700});
  const outputs = [...compiled, {name: RUNNER, bytes: runner}];
  for (const file of outputs) fs.writeFileSync(path.join(output, file.name), file.bytes, {flag: 'wx', mode: 0o600});
  const manifest = {kind: 'linux-hold-public-probe-v1', sourceSha: SOURCE_SHA,
    sources: sourceFiles.map(({name, sha256}) => ({name, sha256, byteBasis: 'Git source normalized LF'})),
    compiler: {name: 'typescript', version: ts.version, target: 'ES2022', module: 'CommonJS'},
    files: outputs.map(({name, bytes}) => ({name, bytes: bytes.length, sha256: hash(bytes)})),
    externalRuntimeDependencies: [], productionApproval: false};
  const bytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(path.join(output, MANIFEST), bytes, {flag: 'wx', mode: 0o600});
  return {kind: manifest.kind, status: 'PREPARED_NOT_EXECUTED', sourceSha: SOURCE_SHA,
    expectedManifestSha256: hash(bytes), files: 4, bytes: outputs.reduce((n, f) => n + f.bytes.length, bytes.length),
    productionApproval: false, linuxExecuted: false};
}
function verifyPreparedPackage(directory, expectedManifestSha256) {
  const before = directoryChain(directory);
  if (!/^[a-f0-9]{64}$/.test(expectedManifestSha256)) fail('MANIFEST_TRUST_REQUIRED');
  if (listNames(directory).join('|') !== [...MODULES, RUNNER, MANIFEST].sort().join('|')) fail('PACKAGE_FILE_SET');
  const bytes = readFile(path.join(directory, MANIFEST));
  if (hash(bytes) !== expectedManifestSha256) fail('MANIFEST_HASH');
  const manifest = JSON.parse(bytes.toString('utf8'));
  if (manifest.kind !== 'linux-hold-public-probe-v1' || manifest.sourceSha !== SOURCE_SHA || manifest.productionApproval !== false
    || !Array.isArray(manifest.files) || manifest.files.length !== 3 || !Array.isArray(manifest.sources)
    || manifest.sources.length !== 2 || !Array.isArray(manifest.externalRuntimeDependencies) || manifest.externalRuntimeDependencies.length) fail('MANIFEST_CONTRACT');
  if (manifest.files.map(f => f.name).sort().join('|') !== [...MODULES, RUNNER].sort().join('|')) fail('MANIFEST_CONTRACT');
  for (const [name, pin] of Object.entries(SOURCE_PINS)) if (!manifest.sources.some(f => f.name === name && f.sha256 === pin)) fail('SOURCE_PIN');
  for (const file of manifest.files) {
    const actual = readFile(path.join(directory, file.name));
    if (actual.length !== file.bytes || hash(actual) !== file.sha256) fail('MODULE_HASH');
  }
  if (before !== directoryChain(directory)) fail('PACKAGE_CHANGED');
  return manifest;
}

async function runProbe({artifactDirectory, expectedManifestSha256, packageDirectory = __dirname}) {
  // No platform injection: Windows cannot pretend that native Linux passed.
  if (process.platform !== 'linux' || process.arch !== 'x64' || !process.getuid || Number(process.versions.node.split('.')[0]) < 22) fail('LINUX_X64_REQUIRED');
  if (path.dirname(artifactDirectory) !== '/tmp' || !/^just-speak-hold-probe-[a-z0-9-]{1,60}$/.test(path.basename(artifactDirectory))) fail('ARTIFACT_SCOPE');
  const manifest = verifyPreparedPackage(packageDirectory, expectedManifestSha256);
  directoryChain('/tmp'); if (fs.existsSync(artifactDirectory)) fail('OUTPUT_EXISTS');
  fs.mkdirSync(artifactDirectory, {mode: 0o700});
  const {openLegacyHoldStore} = require(path.join(packageDirectory, 'legacyHoldStore.cjs'));
  const {LegacyMaintenanceGate} = require(path.join(packageDirectory, 'legacyMaintenanceGate.cjs'));
  const binding = {serviceId: 'srv-public-probe', instanceId: 'synthetic-linux', sourceSha: SOURCE_SHA};
  const checks = [], stores = [], gates = [];
  const began = Date.now(), nativeFsync = fs.fsyncSync, syncCalls = {regularFile: 0, directory: 0};
  fs.fsyncSync = fd => {const stat = fs.fstatSync(fd); nativeFsync(fd); syncCalls[stat.isDirectory() ? 'directory' : 'regularFile']++;};
  const dir = name => {const value = path.join(artifactDirectory, name); fs.mkdirSync(value, {mode: 0o700}); return value;};
  const open = async directory => {const store = await openLegacyHoldStore({directory, binding, mode: 'linux-private'}); stores.push(store); return store;};
  const check = async (name, fn) => {try {await fn(); checks.push({name, status: 'PASS'});} catch {checks.push({name, status: 'FAIL'}); fail('CHECK_FAILED');}};
  const receipt = {kind: 'linux-hold-public-probe-result-v1', sourceSha: SOURCE_SHA, manifestSha256: expectedManifestSha256,
    status: 'RUNNING', actualPlatform: process.platform, actualArch: process.arch, nodeVersion: process.versions.node,
    actualUid: process.getuid(), checks, syncCalls, productionApproval: false, backupExecuted: false,
    realDbOrKeysAccessed: false, networkCallsByHarness: 0, fixtureDeletion: false, durationMs: 0};
  try {
    await check('private_modes_fsync_restart_hold', async () => {
      const directory = dir('normal'), store = await open(directory), original = store.bootId;
      assert.equal(fs.lstatSync(directory).mode & 0o777, 0o700);
      for (const name of ['hold-journal.jsonl', 'writer.lock']) {const stat = fs.lstatSync(path.join(directory, name)); assert.equal(stat.uid, process.getuid()); assert.equal(stat.mode & 0o777, 0o600);}
      assert.equal(store.snapshot().state, 'HOLD'); await store.persistHold({...binding, state: 'HOLD', generation: 2});
      store.assertCurrent(); store.close(); const next = await open(directory);
      assert.notEqual(next.bootId, original); assert.equal(next.snapshot().state, 'HOLD'); assert.equal(next.snapshot().generation, 0);
      assert.ok(syncCalls.regularFile >= 4 && syncCalls.directory >= 4); next.close();
    });
    await check('weak_directory_and_file_modes_rejected', async () => {
      const weak = dir('weak-dir'); fs.chmodSync(weak, 0o755); await assert.rejects(open(weak), /OPEN_FAILED/);
      const directory = dir('weak-file'), store = await open(directory); store.close();
      fs.chmodSync(path.join(directory, 'hold-journal.jsonl'), 0o640); await assert.rejects(open(directory), /OPEN_FAILED/);
    });
    await check('kernel_nofollow_and_symlink_boundary', async () => {
      assert.ok(fs.constants.O_NOFOLLOW > 0);
      const target = dir('link-target'), link = path.join(artifactDirectory, 'directory-link'); fs.symlinkSync(target, link);
      await assert.rejects(open(link), /OPEN_FAILED/); assert.deepEqual(fs.readdirSync(target), []);
      const file = path.join(target, 'public-fixture'), alias = path.join(artifactDirectory, 'file-link'); fs.writeFileSync(file, 'PUBLIC_SYNTHETIC', {flag: 'wx', mode: 0o600}); fs.symlinkSync(file, alias);
      assert.throws(() => {const fd = fs.openSync(alias, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW); fs.closeSync(fd);}, error => error.code === 'ELOOP');
    });
    await check('hardlink_boundary_rejected', async () => {
      const directory = dir('hardlink'), store = await open(directory);
      fs.linkSync(path.join(directory, 'hold-journal.jsonl'), path.join(artifactDirectory, 'journal-hardlink'));
      assert.throws(() => store.assertCurrent(), /NOT_CURRENT/); store.close(); assert.ok(fs.existsSync(path.join(directory, 'writer.lock')));
    });
    await check('partial_and_corrupt_files_preserved', async () => {
      for (const [name, text] of [['partial', '{"version":'], ['corrupt', '{"state":"ACTIVE"}\n']]) {
        const directory = dir(name), file = path.join(directory, 'hold-journal.jsonl'); fs.writeFileSync(file, text, {flag: 'wx', mode: 0o600});
        await assert.rejects(open(directory), /OPEN_FAILED/); assert.equal(fs.readFileSync(file, 'utf8'), text); assert.ok(fs.existsSync(path.join(directory, 'writer.lock')));
      }
    });
    await check('exclusive_owner_and_no_automatic_resume', async () => {
      const directory = dir('exclusive'), store = await open(directory), before = fs.readFileSync(path.join(directory, 'hold-journal.jsonl'));
      await assert.rejects(open(directory), /OPEN_FAILED/); assert.deepEqual(fs.readFileSync(path.join(directory, 'hold-journal.jsonl')), before);
      store.assertCurrent(); assert.equal(store.snapshot().state, 'HOLD'); store.close();
    });
    await check('gate_timeout_cannot_issue_receipt_or_clear_actual_work', async () => {
      const directory = dir('timeout'), store = await open(directory), owner = {};
      const gate = new LegacyMaintenanceGate({binding, owner, assertMayActivate: async () => {store.assertCurrent(); return true;}, persistHold: store.persistHold}); gates.push(gate);
      gate.boot(() => {}); await gate.activate({...binding, owner});
      let settle; const work = gate.run(() => new Promise(resolve => {settle = resolve;}));
      await assert.rejects(gate.beginDrain({...binding, owner}, {timeoutMs: 20}), /DRAIN_TIMEOUT/);
      assert.equal(gate.snapshot().state, 'FAILED'); assert.equal(gate.snapshot().inFlight, 1);
      settle(); await work; assert.equal(gate.snapshot().state, 'FAILED'); assert.equal(store.snapshot().state, 'HOLD');
      gate.close(); store.close(); assert.ok(fs.existsSync(path.join(directory, 'hold-journal.jsonl')));
    });
    receipt.status = 'NATIVE_SYNTHETIC_PASS';
  } catch {receipt.status = 'FAILED';}
  finally {
    for (const gate of gates) gate.close();
    for (const store of stores) {try {store.close();} catch {receipt.status = 'FAILED';}}
    fs.fsyncSync = nativeFsync; receipt.durationMs = Date.now() - began;
    fs.writeFileSync(path.join(artifactDirectory, 'result.json'), JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx', mode: 0o600});
  }
  return receipt;
}
module.exports = {prepareProbe, verifyPreparedPackage, runProbe, SOURCE_SHA, SOURCE_PINS};
if (require.main === module) {
  const args = process.argv.slice(2);
  const task = args[0] === 'prepare' && args.length === 3 ? Promise.resolve().then(() => prepareProbe({sourceDirectory: args[1], outputDirectory: args[2]}))
    : args[0] === 'run' && args.length === 3 ? runProbe({artifactDirectory: args[1], expectedManifestSha256: args[2]})
      : Promise.reject(Error('LINUX_HOLD_PROBE_ARGUMENTS'));
  task.then(result => {process.stdout.write(JSON.stringify(result) + '\n'); if (result.status === 'FAILED') process.exitCode = 1;}, error => {
    const code = /^LINUX_HOLD_PROBE_[A-Z_]+$/.test(error.message) ? error.message : 'LINUX_HOLD_PROBE_FAILED';
    process.stdout.write(JSON.stringify({status: 'BLOCKED', code, productionApproval: false}) + '\n'); process.exitCode = 1;
  });
}
