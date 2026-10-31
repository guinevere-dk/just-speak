'use strict';

// TASK-014: read-only dependency admission. This is deliberately NOT a copy,
// candidate-resume, build, signing, or operating-system sandbox API. A reviewed
// file manifest admits exact bytes; npm tarball integrity does not attest an
// unpacked installation. No installed package code is evaluated by the audit.
// The resolver implements a conservative subset of Node semantics and refuses
// unsupported maps instead of falling back to Node's ancestor/global search.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const moduleApi = require('node:module');
const {fileURLToPath, pathToFileURL} = require('node:url');

const LIMITS = Object.freeze({files: 50000, entries: 100000, bytes: 1024 ** 3,
  fileBytes: 32 * 1024 ** 2, metadataBytes: 4 * 1024 ** 2, pathLength: 240, depth: 48});
const PREFIX = 'PLAY_DEPENDENCY_';
const CODES = new Set(['ARGUMENT_REJECTED', 'DEPENDENCY_INPUT_UNTRUSTED', 'LOCK_MISMATCH',
  'LOCK_UNSUPPORTED', 'MODULE_NOT_ADMITTED', 'MODULE_ESCAPE', 'NATIVE_MODULE_REJECTED',
  'MANIFEST_MISMATCH', 'DEPENDENCY_DRIFT', 'HOOK_UNAVAILABLE', 'LIMIT_EXCEEDED', 'FAILED']);
const HANDLES = new WeakMap();
let activeGuard = null;
const BUILTINS = new Set(moduleApi.builtinModules.map(name => name.replace(/^node:/, '')));
const SOURCE_EXTENSIONS = new Set(['.js', '.cjs', '.mjs', '.json']);
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
function fail(code) { throw new Error(PREFIX + code); }
function safeError(error) {
  const code = typeof error?.message === 'string' ? error.message.replace(/^PLAY_DEPENDENCY_/, '') : '';
  return PREFIX + (CODES.has(code) ? code : 'FAILED');
}
function sha256(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }
function plain(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).every(key => typeof key === 'string' &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'));
}
function keys(value, allowed, required = allowed) {
  return plain(value) && Object.keys(value).every(key => allowed.includes(key)) &&
    required.every(key => Object.hasOwn(value, key));
}
function relativeName(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= LIMITS.pathLength &&
    !/[\\:\x00-\x1f\x7f%?#]/.test(value) && !value.startsWith('/') &&
    value.split('/').every(part => part !== '' && part !== '.' && part !== '..' &&
      !/[. ]$/.test(part) && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part));
}
function suspect(relative, directory) {
  const parts = relative.split('/');
  if (parts.some(part => /^(?:\.git|\.svn|\.hg|\.cache|\.gradle|\.kotlin|\.cxx|\.expo|\.idea|\.npm|\.yarn|\.pnpm-store|\.turbo|\.parcel-cache|cmake-build-(?:debug|release)|\.env(?:\..*)?|\.npmrc|\.netrc|\.pypirc|credentials?|secrets?|passwords?|recordings?|backups?|logs?)$/i.test(part))) return true;
  if (parts.some(part => /^(?:google-services\.json|GoogleService-Info\.plist|local\.properties|gradle\.properties)$/i.test(part))) return true;
  if (parts.some(part => /(?:credential|password|passphrase|dpapi|private[-_]?key|service[-_]?account|upload[-_]?key)/i.test(part))) return true;
  if (!directory && /\.(?:pem|key|p12|pfx|jks|keystore|token|dpapi|(?:sqlite\d*|db)(?:-(?:wal|shm|journal))?|wav|mp3|m4a|aac|ogg|flac|webm|log)$/i.test(relative)) return true;
  // These are known mutable native/Gradle outputs. A shipped build/index.js
  // remains eligible for explicit file review; no directory is ever deleted.
  return /(?:^|\/)android\/build(?:\/|$)/i.test(relative) ||
    /(?:^|\/)build\/(?:generated|intermediates|tmp|outputs|classes|kotlin|reports|libs|Release|Debug)(?:\/|$)/i.test(relative);
}
function snapshot(stat) {
  return ['dev', 'ino', 'mode', 'size', 'nlink', 'mtimeNs', 'ctimeNs', 'birthtimeNs']
    .map(key => String(stat[key])).join(':');
}
function exists(file) {
  try { return fs.lstatSync(file, {bigint: true}); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function canonicalRoot(root) {
  if (typeof root !== 'string' || !path.isAbsolute(root) || path.resolve(root) !== root ||
      root.length > LIMITS.pathLength || path.parse(root).root === root) fail('ARGUMENT_REJECTED');
  const stat = exists(root);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync.native(root) !== root) {
    fail('DEPENDENCY_INPUT_UNTRUSTED');
  }
  return stat;
}
function under(root, target) {
  const relative = path.relative(root, target);
  return relative !== '' && !relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative);
}
function absolute(root, relative) {
  if (!relativeName(relative)) fail('ARGUMENT_REJECTED');
  const result = path.join(root, ...relative.split('/'));
  if (!under(root, result) || result.length > LIMITS.pathLength) fail('LIMIT_EXCEEDED');
  return result;
}
function inspect(root, relative, expectedDirectory) {
  const file = absolute(root, relative);
  const stat = exists(file);
  if (!stat) fail('DEPENDENCY_DRIFT');
  if (stat.isSymbolicLink() || fs.realpathSync.native(file) !== file ||
      (!stat.isDirectory() && !stat.isFile()) || (stat.isFile() && stat.nlink !== 1n) ||
      (expectedDirectory !== undefined && stat.isDirectory() !== expectedDirectory)) fail('DEPENDENCY_INPUT_UNTRUSTED');
  return {relative, file, stat, stamp: snapshot(stat), directory: stat.isDirectory()};
}
function sameEntry(entry) {
  const now = exists(entry.file);
  if (!now || snapshot(now) !== entry.stamp || now.isSymbolicLink() ||
      fs.realpathSync.native(entry.file) !== entry.file) fail('DEPENDENCY_DRIFT');
}
function readEntry(entry, maximum = LIMITS.fileBytes) {
  sameEntry(entry);
  if (entry.directory || entry.stat.size > BigInt(maximum)) fail('LIMIT_EXCEEDED');
  const fd = fs.openSync(entry.file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    if (snapshot(fs.fstatSync(fd, {bigint: true})) !== entry.stamp) fail('DEPENDENCY_DRIFT');
    const bytes = fs.readFileSync(fd);
    if (bytes.length !== Number(entry.stat.size) || snapshot(fs.fstatSync(fd, {bigint: true})) !== entry.stamp) fail('DEPENDENCY_DRIFT');
    sameEntry(entry);
    return bytes;
  } finally { fs.closeSync(fd); }
}
function readJson(entry) {
  let parsed;
  try { parsed = JSON.parse(readEntry(entry, LIMITS.metadataBytes).toString('utf8')); }
  catch (error) { if (error instanceof SyntaxError) fail('DEPENDENCY_INPUT_UNTRUSTED'); throw error; }
  if (!plain(parsed)) fail('DEPENDENCY_INPUT_UNTRUSTED');
  return parsed;
}
function parseManifest(value) {
  if (!keys(value, ['schemaVersion', 'files']) || value.schemaVersion !== 1 ||
      !Array.isArray(value.files) || value.files.length > LIMITS.files) fail('MANIFEST_MISMATCH');
  const files = new Map();
  const folded = new Set();
  let bytes = 0;
  for (const row of value.files) {
    if (!keys(row, ['path', 'size', 'sha256']) || !relativeName(row.path) ||
        !Number.isSafeInteger(row.size) || row.size < 0 || row.size > LIMITS.fileBytes ||
        typeof row.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(row.sha256) ||
        folded.has(row.path.toLowerCase()) || suspect(row.path, false) ||
        (!row.path.startsWith('node_modules/') && (row.path.includes('/') ||
          !SOURCE_EXTENSIONS.has(path.posix.extname(row.path))))) fail('MANIFEST_MISMATCH');
    folded.add(row.path.toLowerCase());
    files.set(row.path, Object.freeze({...row}));
    bytes += row.size;
  }
  if (!files.has('package.json') || !files.has('package-lock.json') || bytes > LIMITS.bytes) fail('MANIFEST_MISMATCH');
  return files;
}
function metadataTree(root, manifest) {
  const rootStat = canonicalRoot(root);
  const entries = new Map();
  const reasons = new Set();
  let files = 0, bytes = 0, directories = 0, emptyFiles = 0, buildDirectories = 0, nativeFiles = 0, observedEntries = 0;
  function visit(relative, depth) {
    // Denied names count too: a directory filled with suspicious entries must
    // not evade the traversal bound simply because none are admitted.
    if (depth > LIMITS.depth || ++observedEntries > LIMITS.entries) fail('LIMIT_EXCEEDED');
    if (!relativeName(relative)) { reasons.add('UNSAFE_NAME'); return; }
    const target = absolute(root, relative);
    const stat = exists(target);
    if (!stat) fail('DEPENDENCY_DRIFT');
    // Suspicious entries are classified using metadata only; no child traversal,
    // open, hash, realpath or value/path reporting follows this branch.
    if (suspect(relative, stat.isDirectory())) { reasons.add('SENSITIVE_OR_MUTABLE_INPUT'); return; }
    if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory()) ||
        (stat.isFile() && stat.nlink !== 1n)) { reasons.add('LINK_OR_SPECIAL_FILE'); return; }
    if (fs.realpathSync.native(target) !== target) { reasons.add('PATH_ALIAS'); return; }
    const entry = {relative, file: target, stat, stamp: snapshot(stat), directory: stat.isDirectory()};
    entries.set(relative, entry);
    if (entry.directory) {
      directories++;
      if (path.basename(target) === 'build') buildDirectories++;
      const folded = new Set();
      const directory = fs.opendirSync(target, {bufferSize: 32});
      try {
        let child;
        while ((child = directory.readSync()) !== null) {
          const name = child.name;
          if (folded.has(name.toLowerCase())) {
            if (++observedEntries > LIMITS.entries) fail('LIMIT_EXCEEDED');
            reasons.add('PATH_ALIAS'); continue;
          }
          folded.add(name.toLowerCase());
          visit(relative + '/' + name, depth + 1);
        }
      } finally { directory.closeSync(); }
    } else {
      files++; bytes += Number(stat.size);
      if (stat.size === 0n) emptyFiles++;
      if (/\.node$/i.test(relative)) { nativeFiles++; reasons.add('NATIVE_ABI_UNVERIFIED'); }
      if (files > LIMITS.files || bytes > LIMITS.bytes || stat.size > BigInt(LIMITS.fileBytes)) fail('LIMIT_EXCEEDED');
    }
  }
  for (const relative of ['package.json', 'package-lock.json']) {
    const entry = inspect(root, relative, false);
    entries.set(relative, entry);
  }
  const modules = exists(absolute(root, 'node_modules'));
  if (modules) visit('node_modules', 0);
  if (manifest) {
    for (const relative of manifest.keys()) {
      if (relative.startsWith('node_modules/') || entries.has(relative)) continue;
      entries.set(relative, inspect(root, relative, false));
    }
  }
  if (snapshot(exists(root)) !== snapshot(rootStat)) fail('DEPENDENCY_DRIFT');
  for (const entry of entries.values()) sameEntry(entry);
  return {root, rootStamp: snapshot(rootStat), entries, reasons,
    counts: {files, bytes, directories, emptyFiles, buildDirectories, nativeFiles, observedEntries}};
}
function dependencyMap(value) {
  if (value === undefined) return {};
  if (!plain(value) || Object.entries(value).some(([name, range]) =>
    !PACKAGE_NAME.test(name) || typeof range !== 'string' || range.length > 256 ||
    /^(?:npm:|file:|link:|workspace:|git(?:\+|:)|https?:|\.\.?[\\/]|[A-Za-z]:)/i.test(range))) fail('LOCK_UNSUPPORTED');
  return value;
}
function sameMap(left, right) {
  left = dependencyMap(left); right = dependencyMap(right);
  return Object.keys(left).length === Object.keys(right).length &&
    Object.entries(left).every(([name, range]) => right[name] === range);
}
function exactVersion(range, installed) {
  // A dependency edge must constrain the installed version, not just repeat
  // the same unchecked range in two JSON files. This admission subset accepts
  // exact versions only; full npm semver/alias/platform solving is NOT claimed.
  if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(range)) fail('LOCK_UNSUPPORTED');
  if (range !== installed) fail('LOCK_MISMATCH');
}
function packageNameAt(relative) {
  if (!relativeName(relative)) fail('LOCK_UNSUPPORTED');
  const parts = relative.split('/');
  let index = 0, last = '';
  while (index < parts.length) {
    if (parts[index++] !== 'node_modules') fail('LOCK_UNSUPPORTED');
    last = parts[index++] || '';
    if (last.startsWith('@')) last += '/' + (parts[index++] || '');
    if (!PACKAGE_NAME.test(last)) fail('LOCK_UNSUPPORTED');
  }
  return last;
}
function packageSearch(packageRelative, name) {
  const result = [];
  let parent = packageRelative;
  while (true) {
    if (path.posix.basename(parent) !== 'node_modules') result.push((parent ? parent + '/' : '') + 'node_modules/' + name);
    if (!parent) break;
    const next = path.posix.dirname(parent);
    parent = next === '.' ? '' : next;
  }
  return result;
}
function validateMapTargets(value, key = '', depth = 0) {
  if (depth > 12) fail('LOCK_UNSUPPORTED');
  if (value === null) return;
  if (typeof value === 'string') {
    if (!value.startsWith('./') || !relativeName(value.slice(2)) || value.split('/').includes('node_modules')) fail('MODULE_ESCAPE');
    return;
  }
  if (!plain(value) || Object.keys(value).length > 256) fail('LOCK_UNSUPPORTED');
  for (const [name, target] of Object.entries(value)) {
    if (/[\\%\x00-\x1f]/.test(name) || name.includes('*') || name.includes('..')) fail('LOCK_UNSUPPORTED');
    if (key === 'imports' && !name.startsWith('#')) fail('LOCK_UNSUPPORTED');
    validateMapTargets(target, '', depth + 1);
  }
}
function lockClosure(tree) {
  const rootPackage = readJson(tree.entries.get('package.json'));
  const lock = readJson(tree.entries.get('package-lock.json'));
  if (![2, 3].includes(lock.lockfileVersion) || !plain(lock.packages) ||
      !plain(lock.packages['']) || Object.keys(lock.packages).length > LIMITS.files) fail('LOCK_UNSUPPORTED');
  if (rootPackage.name !== lock.packages[''].name || rootPackage.version !== lock.packages[''].version) fail('LOCK_MISMATCH');
  for (const field of DEPENDENCY_FIELDS) if (!sameMap(rootPackage[field], lock.packages[''][field])) fail('LOCK_MISMATCH');
  const packages = new Map();
  let missingOptional = 0, installScripts = 0;
  for (const [relative, record] of Object.entries(lock.packages)) {
    if (relative === '') continue;
    const expectedName = packageNameAt(relative);
    if (!plain(record) || record.link || typeof record.version !== 'string' ||
        !/^[0-9A-Za-z.+_-]{1,128}$/.test(record.version)) fail('LOCK_UNSUPPORTED');
    if (record.resolved !== undefined) {
      if (typeof record.resolved !== 'string' || record.resolved.length > 2048) fail('LOCK_UNSUPPORTED');
      let origin;
      try { origin = new URL(record.resolved); } catch { fail('LOCK_UNSUPPORTED'); }
      if (origin.protocol !== 'https:' || origin.username || origin.password || origin.hash) fail('LOCK_UNSUPPORTED');
    }
    for (const field of DEPENDENCY_FIELDS) dependencyMap(record[field]);
    const entry = tree.entries.get(relative + '/package.json');
    if (!entry) {
      if (record.optional === true) { missingOptional++; continue; }
      fail('LOCK_MISMATCH');
    }
    const metadata = readJson(entry);
    if (metadata.name !== expectedName || metadata.version !== record.version) fail('LOCK_MISMATCH');
    for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
      if (!sameMap(metadata[field], record[field])) fail('LOCK_MISMATCH');
    }
    if (metadata.type !== undefined && !['module', 'commonjs'].includes(metadata.type)) fail('LOCK_UNSUPPORTED');
    if (metadata.main !== undefined && (typeof metadata.main !== 'string' ||
        !relativeName(metadata.main.replace(/^\.\//, '')))) fail('MODULE_ESCAPE');
    // Map syntax is admitted per request by the conservative resolver. Keep
    // unsupported patterns/arrays as an explicit block on full admission.
    for (const field of ['exports', 'imports']) if (metadata[field] !== undefined) validateMapTargets(metadata[field], field);
    if (record.hasInstallScript === true || plain(metadata.scripts) &&
        ['preinstall', 'install', 'postinstall'].some(name => Object.hasOwn(metadata.scripts, name))) installScripts++;
    packages.set(relative, {relative, name: expectedName, version: record.version, record, metadata});
  }
  // Every physical package root, including nested/scoped installations, must be
  // in the lock. package.json used as package data below lib/ is not a root.
  for (const [relative, entry] of tree.entries) {
    if (entry.directory || !relative.endsWith('/package.json')) continue;
    const parent = relative.slice(0, -'/package.json'.length);
    try { packageNameAt(parent); } catch { continue; }
    if (!packages.has(parent)) fail('LOCK_MISMATCH');
  }
  // Non-package files at the node_modules top level are accepted only as .bin
  // shims or npm's hidden lock; a reviewed manifest must still match all bytes.
  for (const [relative, entry] of tree.entries) {
    if (!relative.startsWith('node_modules/') || relative === 'node_modules/.package-lock.json' ||
        relative === 'node_modules/.bin' || relative.startsWith('node_modules/.bin/')) continue;
    const components = relative.split('/');
    let owned = false;
    for (let index = 1; index <= components.length; index++) {
      if (packages.has(components.slice(0, index).join('/'))) { owned = true; break; }
    }
    const scopeDirectory = /^node_modules\/@[a-z0-9][a-z0-9._-]*$/.test(relative) && entry.directory;
    if (!owned && !scopeDirectory) fail('LOCK_MISMATCH');
    if (entry.directory) {
      const parent = path.posix.dirname(relative), basename = path.posix.basename(relative);
      const directPackage = path.posix.basename(parent) === 'node_modules' && !basename.startsWith('@');
      const scopedPackage = path.posix.basename(parent).startsWith('@') &&
        path.posix.basename(path.posix.dirname(parent)) === 'node_modules';
      if ((directPackage || scopedPackage) && !packages.has(relative)) fail('LOCK_MISMATCH');
    }
  }
  const owners = [{relative: '', metadata: rootPackage}, ...packages.values()];
  for (const owner of owners) {
    const data = owner.metadata;
    const fields = owner.relative ? ['dependencies', 'optionalDependencies', 'peerDependencies'] : DEPENDENCY_FIELDS;
    for (const field of fields) for (const name of Object.keys(dependencyMap(data[field]))) {
      const optional = Object.hasOwn(dependencyMap(data.optionalDependencies), name) ||
        field === 'peerDependencies' && data.peerDependenciesMeta?.[name]?.optional === true;
      const resolved = packageSearch(owner.relative, name).find(candidate => packages.has(candidate));
      if (!resolved && !optional) fail('LOCK_MISMATCH');
      if (resolved) exactVersion(data[field][name], packages.get(resolved).version);
    }
  }
  // Lock entries disconnected from every root dependency are not a closure.
  // Do not bless an installed-but-orphaned package merely because somebody
  // inserted a matching record in the lock's packages object.
  const reached = new Set();
  const pending = [owners[0]];
  for (let index = 0; index < pending.length; index++) {
    const owner = pending[index];
    const fields = owner.relative ? ['dependencies', 'optionalDependencies', 'peerDependencies'] : DEPENDENCY_FIELDS;
    for (const field of fields) for (const name of Object.keys(dependencyMap(owner.metadata[field]))) {
      const resolved = packageSearch(owner.relative, name).find(candidate => packages.has(candidate));
      if (resolved && !reached.has(resolved)) { reached.add(resolved); pending.push(packages.get(resolved)); }
    }
  }
  if (reached.size !== packages.size) fail('LOCK_MISMATCH');
  return {rootPackage, packages, lockVersion: lock.lockfileVersion, missingOptional, installScripts};
}
function checkManifest(tree, manifest) {
  const actualFiles = [...tree.entries.values()].filter(entry => !entry.directory);
  if (actualFiles.length !== manifest.size) fail('MANIFEST_MISMATCH');
  for (const entry of actualFiles) {
    const expected = manifest.get(entry.relative);
    if (!expected || expected.size !== Number(entry.stat.size) || sha256(readEntry(entry)) !== expected.sha256) fail('MANIFEST_MISMATCH');
  }
}
function assertTree(state) {
  if (snapshot(canonicalRoot(state.root)) !== state.tree.rootStamp) fail('DEPENDENCY_DRIFT');
  for (const entry of state.tree.entries.values()) sameEntry(entry);
}
function audit(options) {
  if (!keys(options, ['workspaceRoot', 'manifest'], ['workspaceRoot'])) fail('ARGUMENT_REJECTED');
  const manifest = options.manifest === undefined ? null : parseManifest(options.manifest);
  const tree = metadataTree(options.workspaceRoot, manifest);
  if (tree.reasons.size) return {tree, report: report(tree, null, [...tree.reasons], false)};
  let closure;
  try { closure = lockClosure(tree); }
  catch (error) { return {tree, report: report(tree, null, [safeError(error).slice(PREFIX.length)], false)}; }
  if (manifest) checkManifest(tree, manifest);
  const state = {root: options.workspaceRoot, tree, manifest, ...closure};
  assertTree(state);
  return {state, tree, report: report(tree, closure, manifest ? [] : ['REVIEWED_FILE_MANIFEST_REQUIRED'], !!manifest)};
}
function report(tree, closure, reasons, admitted) {
  return Object.freeze({schemaVersion: 1, status: admitted ? 'NODE_DEPENDENCY_INPUTS_PASS' : 'BLOCKED_DEPENDENCY_ISOLATION',
    lockClosure: closure ? 'LOCK_CLOSURE_AUDITED' : 'NOT_VERIFIED',
    reasons: Object.freeze(reasons.sort()), counts: Object.freeze({...tree.counts}),
    packageCount: closure?.packages.size ?? null, lockfileVersion: closure?.lockVersion ?? null,
    missingOptionalPackages: closure?.missingOptional ?? null, packagesWithInstallScripts: closure?.installScripts ?? null,
    tarballIntegrityAttestsInstalledFiles: false, aclIsolation: 'NOT_VERIFIED',
    dependencyStage: 'NOT_EXECUTED', nativeIsolation: 'BLOCKED_NATIVE_ISOLATION',
    workspacePrepared: false, buildAllowed: false, signedAab: false, playUpload: false, productionGo: false});
}
function auditDependencyInputs(options) {
  try { return audit(options).report; } catch (error) { throw new Error(safeError(error)); }
}
function createAdmission(options) {
  try {
    const result = audit(options);
    if (!result.state?.manifest || result.report.status !== 'NODE_DEPENDENCY_INPUTS_PASS') {
      if (result.report.reasons.includes('NATIVE_ABI_UNVERIFIED')) fail('NATIVE_MODULE_REJECTED');
      const specific = result.report.reasons.find(code => CODES.has(code));
      fail(specific || 'DEPENDENCY_INPUT_UNTRUSTED');
    }
    const handle = Object.freeze({status: 'MODULE_ADMISSION_READY_LOCAL', buildAllowed: false});
    HANDLES.set(handle, result.state);
    return handle;
  } catch (error) { throw new Error(safeError(error)); }
}
function stateOf(handle) { const state = HANDLES.get(handle); if (!state) fail('ARGUMENT_REJECTED'); return state; }
function relativeOf(state, file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.resolve(file) !== file || !under(state.root, file)) fail('MODULE_ESCAPE');
  const relative = path.relative(state.root, file).split(path.sep).join('/');
  if (!relativeName(relative)) fail('MODULE_ESCAPE');
  return relative;
}
function admittedFile(state, relative) {
  if (/\.node$/i.test(relative)) fail('NATIVE_MODULE_REJECTED');
  const entry = state.tree.entries.get(relative);
  const expected = state.manifest.get(relative);
  if (!entry || entry.directory || !expected || !SOURCE_EXTENSIONS.has(path.posix.extname(relative))) fail('MODULE_NOT_ADMITTED');
  if (sha256(readEntry(entry)) !== expected.sha256) fail('DEPENDENCY_DRIFT');
  return entry.file;
}
function ownerFor(state, relative) {
  const matches = [...state.packages.keys()].filter(candidate => relative.startsWith(candidate + '/'));
  const owner = matches.sort((a, b) => b.length - a.length)[0];
  return owner ? state.packages.get(owner) : {relative: '', metadata: state.rootPackage};
}
function selectTarget(value, kind, depth = 0) {
  if (depth > 12 || value === null) fail('MODULE_NOT_ADMITTED');
  if (typeof value === 'string') return value;
  if (!plain(value)) fail('MODULE_NOT_ADMITTED');
  for (const [condition, target] of Object.entries(value)) {
    if (['node', 'default', kind].includes(condition)) return selectTarget(target, kind, depth + 1);
  }
  fail('MODULE_NOT_ADMITTED');
}
function mapTarget(map, key, kind, imports) {
  validateMapTargets(map, imports ? 'imports' : '');
  if (typeof map === 'string' || map === null) {
    if (key !== '.') fail('MODULE_NOT_ADMITTED');
    return selectTarget(map, kind);
  }
  const names = Object.keys(map);
  const subpath = names.some(name => name.startsWith(imports ? '#' : '.'));
  if (subpath) {
    if (names.some(name => !name.startsWith(imports ? '#' : '.')) || !Object.hasOwn(map, key)) fail('MODULE_NOT_ADMITTED');
    return selectTarget(map[key], kind);
  }
  if (imports || key !== '.') fail('MODULE_NOT_ADMITTED');
  return selectTarget(map, kind);
}
function exactTarget(state, base, target) {
  if (typeof target !== 'string' || !target.startsWith('./') || !relativeName(target.slice(2)) ||
      target.split('/').includes('node_modules')) fail('MODULE_ESCAPE');
  return admittedFile(state, (base ? base + '/' : '') + target.slice(2));
}
function legacyFile(state, relative, kind, directories = true) {
  const exact = state.tree.entries.get(relative);
  if (exact && !exact.directory) return admittedFile(state, relative);
  if (kind === 'import') fail('MODULE_NOT_ADMITTED');
  for (const suffix of ['.js', '.json']) {
    if (state.tree.entries.has(relative + suffix)) return admittedFile(state, relative + suffix);
  }
  if (state.tree.entries.has(relative + '.node')) fail('NATIVE_MODULE_REJECTED');
  if (!directories || !exact?.directory) fail('MODULE_NOT_ADMITTED');
  const packageEntry = state.tree.entries.get(relative + '/package.json');
  if (packageEntry) {
    admittedFile(state, relative + '/package.json');
    const metadata = readJson(packageEntry);
    if (metadata.main !== undefined) {
      const main = metadata.main.replace(/^\.\//, '');
      if (!relativeName(main)) fail('MODULE_ESCAPE');
      try { return legacyFile(state, relative + '/' + main, kind, false); }
      catch (error) { if (safeError(error) !== PREFIX + 'MODULE_NOT_ADMITTED') throw error; }
    }
  }
  for (const suffix of ['/index.js', '/index.json']) {
    if (state.tree.entries.has(relative + suffix)) return admittedFile(state, relative + suffix);
  }
  if (state.tree.entries.has(relative + '/index.node')) fail('NATIVE_MODULE_REJECTED');
  fail('MODULE_NOT_ADMITTED');
}
function resolveInternal(state, specifier, options) {
  if (typeof specifier !== 'string' || !specifier || specifier.length > LIMITS.pathLength ||
      /[\\%\x00-\x1f\x7f?]/.test(specifier)) fail('MODULE_NOT_ADMITTED');
  if (!keys(options, ['parentPath', 'kind'], [])) fail('ARGUMENT_REJECTED');
  const kind = options.kind ?? 'require';
  if (!['require', 'import'].includes(kind)) fail('ARGUMENT_REJECTED');
  const parent = options.parentPath ?? absolute(state.root, 'package.json');
  const parentRelative = relativeOf(state, parent);
  admittedFile(state, parentRelative);
  const builtin = specifier.replace(/^node:/, '');
  if (BUILTINS.has(builtin) && (specifier === builtin || specifier === 'node:' + builtin)) return 'node:' + builtin;
  if (specifier.startsWith('file:')) {
    const url = new URL(specifier);
    if (url.search || url.hash || url.host && url.host !== 'localhost') fail('MODULE_ESCAPE');
    const target = fileURLToPath(url);
    if (pathToFileURL(target).href !== specifier) fail('MODULE_ESCAPE');
    return admittedFile(state, relativeOf(state, target));
  }
  if (specifier.startsWith('./')) {
    const part = specifier.slice(2);
    if (!relativeName(part)) fail('MODULE_ESCAPE');
    const directory = path.posix.dirname(parentRelative);
    return legacyFile(state, (directory === '.' ? '' : directory + '/') + part, kind);
  }
  if (specifier.startsWith('../') || path.isAbsolute(specifier) || specifier.includes(':')) fail('MODULE_ESCAPE');
  const owner = ownerFor(state, parentRelative);
  if (specifier.startsWith('#')) {
    if (!owner.metadata.imports) fail('MODULE_NOT_ADMITTED');
    return exactTarget(state, owner.relative, mapTarget(owner.metadata.imports, specifier, kind, true));
  }
  const parts = specifier.split('/');
  const name = parts[0].startsWith('@') ? parts.splice(0, 2).join('/') : parts.shift();
  if (!PACKAGE_NAME.test(name) || parts.some(part => !relativeName(part))) fail('MODULE_NOT_ADMITTED');
  // Only declared dependencies (or a package's own exports) may be imported.
  const self = owner.relative && owner.name === name && owner.metadata.exports !== undefined;
  const declared = DEPENDENCY_FIELDS.some(field => Object.hasOwn(dependencyMap(owner.metadata[field]), name));
  if (!self && !declared) fail('MODULE_NOT_ADMITTED');
  const candidates = self ? [owner.relative] : packageSearch(path.posix.dirname(parentRelative) === '.' ? '' : path.posix.dirname(parentRelative), name);
  const found = candidates.find(candidate => state.packages.has(candidate));
  if (!found) fail('MODULE_NOT_ADMITTED');
  const pkg = state.packages.get(found);
  admittedFile(state, found + '/package.json');
  const subpath = parts.length ? './' + parts.join('/') : '.';
  if (pkg.metadata.exports !== undefined) return exactTarget(state, found, mapTarget(pkg.metadata.exports, subpath, kind, false));
  if (parts.length) return legacyFile(state, found + '/' + parts.join('/'), kind);
  // Node ESM permits legacy package main lookup, but never relative extension
  // inference. Keep those cases distinct rather than widening import behavior.
  return legacyFile(state, found, 'require');
}
function resolveDependency(handle, specifier, options = {}) {
  try { const state = stateOf(handle); assertTree(state); return resolveInternal(state, specifier, options); }
  catch (error) { throw new Error(safeError(error)); }
}
function installModuleGuard(handle) {
  try {
    const state = stateOf(handle);
    assertTree(state);
    if (typeof moduleApi.registerHooks !== 'function') fail('HOOK_UNAVAILABLE');
    if (activeGuard || Object.keys(require.cache).some(file => under(state.root, file))) fail('DEPENDENCY_INPUT_UNTRUSTED');
    const originalResolve = moduleApi.Module._resolveFilename;
    const originalLoad = moduleApi.Module._load;
    // CJS has a fast cache path which can skip registerHooks resolution on a
    // repeated require. Check before that fast path as well. This is a trusted
    // runtime instrumentation boundary, not protection from code that tampers
    // with Node internals. ESM must likewise start in a fresh trusted process.
    // Node's require.resolve hook does NOT expose options.paths. Its original
    // Gradle-shaped transitive call is therefore unsupported/fail-closed; use
    // resolveDependency with an explicit admitted parentPath for metadata only.
    const guardedResolve = (request, parent, isMain, options) => {
      try {
        assertTree(state);
        let parentPath = parent?.filename ?? absolute(state.root, 'package.json');
        if (options !== undefined) {
          if (!keys(options, ['paths']) || !Array.isArray(options.paths) || options.paths.length !== 1) fail('ARGUMENT_REJECTED');
          const selected = options.paths[0];
          const relative = relativeOf(state, selected);
          const entry = state.tree.entries.get(relative);
          if (!entry) fail('MODULE_NOT_ADMITTED');
          parentPath = entry.directory ? absolute(state.root, relative + '/package.json') : selected;
        }
        return resolveInternal(state, request, {parentPath, kind: 'require'});
      } catch (error) { throw new Error(safeError(error)); }
    };
    const guardedLoad = function(request, parent, isMain) {
      guardedResolve(request, parent, isMain);
      return originalLoad.apply(this, arguments);
    };
    const hook = moduleApi.registerHooks({
      resolve(specifier, context) {
        try {
          assertTree(state);
          let parentPath = context.parentURL ? fileURLToPath(context.parentURL) : absolute(state.root, 'package.json');
          // A trusted harness may bootstrap an explicitly admitted file URL.
          // This exception never admits a bare/relative request from outside;
          // the target still passes the complete manifest/path/hash checks.
          if (specifier.startsWith('file:') && !under(state.root, parentPath)) {
            parentPath = absolute(state.root, 'package.json');
          }
          const kind = context.conditions?.includes('require') ? 'require' : 'import';
          const resolved = resolveInternal(state, specifier, {parentPath, kind});
          return {url: resolved.startsWith('node:') ? resolved : pathToFileURL(resolved).href, shortCircuit: true};
        } catch (error) { throw new Error(safeError(error)); }
      },
      load(url, context, nextLoad) {
        try {
          if (url.startsWith('node:') && BUILTINS.has(url.slice(5))) return nextLoad(url, context);
          assertTree(state);
          const parsed = new URL(url);
          if (parsed.protocol !== 'file:' || parsed.search || parsed.hash) fail('MODULE_ESCAPE');
          const relative = relativeOf(state, fileURLToPath(parsed));
          admittedFile(state, relative);
          const entry = state.tree.entries.get(relative);
          const bytes = readEntry(entry);
          if (sha256(bytes) !== state.manifest.get(relative).sha256) fail('DEPENDENCY_DRIFT');
          const extension = path.posix.extname(relative);
          const format = extension === '.json' ? 'json' : extension === '.mjs' ? 'module' :
            extension === '.cjs' ? 'commonjs' : ownerFor(state, relative).metadata.type === 'module' ? 'module' : 'commonjs';
          return {format, source: bytes, shortCircuit: true};
        } catch (error) { throw new Error(safeError(error)); }
      },
    });
    moduleApi.Module._resolveFilename = guardedResolve;
    moduleApi.Module._load = guardedLoad;
    activeGuard = hook;
    return Object.freeze({deregister() {
      hook.deregister();
      if (moduleApi.Module._resolveFilename === guardedResolve) moduleApi.Module._resolveFilename = originalResolve;
      if (moduleApi.Module._load === guardedLoad) moduleApi.Module._load = originalLoad;
      if (activeGuard === hook) activeGuard = null;
    }});
  } catch (error) { throw new Error(safeError(error)); }
}

module.exports = Object.freeze({LIMITS, safeError, auditDependencyInputs, createAdmission, resolveDependency, installModuleGuard});
if (require.main === module) {
  // No argv path, candidate, environment echo, or execution mode is accepted.
  process.stderr.write(PREFIX + 'ARGUMENT_REJECTED\n');
  process.exitCode = 2;
}
