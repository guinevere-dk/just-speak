'use strict';

// TASK-013 source preparation ONLY. No build, dependency installation, signing,
// process resume, root deletion, or serialized-handle import exists here.
// Atomic mkdir arbitrates cooperating processes. Identity checks detect observed
// path swaps; Node pathname APIs are NOT an OS sandbox against hostile writers.
// The installed Git/runtime and reviewed local Git metadata are trusted inputs.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const preflight = require('./androidPlayPreflight.cjs');

const LIMITS = Object.freeze({files: 4096, fileBytes: 8 * 1024 * 1024,
  sourceBytes: 64 * 1024 * 1024, metadataBytes: 4 * 1024 * 1024,
  freeHeadroomBytes: 512 * 1024 * 1024});
const ROOT_FILES = new Set(['App.tsx', 'AppMain.tsx', 'app.json', 'index.ts', 'index.local.ts', 'package.json', 'package-lock.json',
  'tsconfig.json', 'babel.config.js', 'metro.config.js', '.gitignore']);
const SCRIPT_FILES = new Set(['scripts/firebaseAndroidClientConfig.cjs', 'scripts/androidIsolatedQa.cjs',
  'scripts/androidIsolatedQa.init.gradle']);
const ANDROID_FILES = new Set(['android/.gitignore', 'android/build.gradle', 'android/settings.gradle',
  'android/gradle.properties', 'android/gradlew', 'android/gradlew.bat',
  'android/gradle/wrapper/gradle-wrapper.jar', 'android/gradle/wrapper/gradle-wrapper.properties',
  'android/play-upload-signing-policy.json', 'android/signing-policy.json']);
const ERRORS = new Set(['ARGUMENT_REJECTED', 'PREFLIGHT_REJECTED', 'ENVIRONMENT_REJECTED',
  'SOURCE_UNSAFE', 'SOURCE_DRIFT', 'SOURCE_TREE_REJECTED', 'SOURCE_HASH_MISMATCH',
  'SOURCE_MODE_MISMATCH', 'SOURCE_LIMIT', 'GIT_REJECTED', 'OUTPUT_EXISTS', 'OUTPUT_UNSAFE',
  'GIT_CONFIG_REJECTED', 'GIT_CONFIG_DRIFT', 'GIT_PROVENANCE_REJECTED',
  'LEASE_REJECTED', 'HANDLE_REJECTED', 'INCOMPLETE', 'CAPACITY_BLOCKED', 'IO_BLOCKED', 'FAILED']);
const HANDLES = new WeakMap();
const PREFIX = 'PLAY_ISOLATION_';
function fail(code) { throw new Error(PREFIX + code); }
function safeError(error) {
  const code = typeof error?.message === 'string' ? error.message.replace(/^PLAY_ISOLATION_/, '') : '';
  if (ERRORS.has(code)) return PREFIX + code;
  if (error?.code === 'ENOSPC' || error?.code === 'EDQUOT') return PREFIX + 'CAPACITY_BLOCKED';
  if (['EACCES', 'EPERM', 'EIO', 'EMFILE', 'ENFILE'].includes(error?.code)) return PREFIX + 'IO_BLOCKED';
  return PREFIX + 'FAILED';
}
function hash(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }
function objectHash(type, bytes) {
  return crypto.createHash('sha1').update(Buffer.from(type + ' ' + bytes.length + '\0')).update(bytes).digest('hex');
}
function jsonBytes(value) { return Buffer.from(JSON.stringify(value, null, 2) + '\n'); }
function present(file) {
  try { return fs.lstatSync(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function identity(stat) { return {dev: stat.dev, ino: stat.ino, birthtimeMs: stat.birthtimeMs}; }
function sameIdentity(stat, expected) {
  return stat.dev === expected.dev && stat.ino === expected.ino && stat.birthtimeMs === expected.birthtimeMs;
}
function strictKeys(value, allowed) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).every(key => allowed.includes(key) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'));
}
function freezeOptions(options) {
  const names = ['sourceSha', 'outputRoot', 'variant', 'abi', 'versionName', 'versionCode', 'packageName', 'flags'];
  if (!strictKeys(options, names) || Reflect.ownKeys(options).length !== names.length ||
      !strictKeys(options.flags, preflight.REQUIRED_FLAGS) ||
      Reflect.ownKeys(options.flags).length !== preflight.REQUIRED_FLAGS.length) fail('ARGUMENT_REJECTED');
  return Object.freeze({...options, flags: Object.freeze({...options.flags})});
}
function exactDirectory(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync.native(file) !== file) fail('OUTPUT_UNSAFE');
  return stat;
}
function exactName(parent, name, mustExist) {
  const matches = fs.readdirSync(parent).filter(entry => entry.toLowerCase() === name.toLowerCase());
  if (matches.length > 1 || (matches.length === 1 && matches[0] !== name) ||
      (mustExist && matches.length !== 1)) fail('OUTPUT_UNSAFE');
  return matches.length === 1;
}
function noLinksToGit(repository) {
  // A worktree .git pointer or external object alternate cannot be source input.
  for (const rel of ['', '.git', '.git/objects', '.git/objects/info']) {
    const file = path.join(repository, rel);
    const stat = present(file);
    if (!stat || !stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync.native(file) !== file) fail('SOURCE_UNSAFE');
  }
  for (const rel of ['.git/objects/info/alternates', '.git/objects/info/http-alternates', '.git/info/grafts', '.git/shallow']) {
    if (present(path.join(repository, rel))) fail('SOURCE_UNSAFE');
  }
  for (const rel of ['.git/commondir', '.git/gitdir']) if (present(path.join(repository, rel))) fail('SOURCE_UNSAFE');
  // Metadata only: inspect precisely the inputs Git status/object readers use.
  // Do not enumerate hooks, logs, credentials or unrelated private directories.
  // This detects existing redirects, not a hostile concurrent metadata writer.
  let inspected = 0;
  const inspect = (file, depth = 0) => {
    if (++inspected > 65536 || depth > 12) fail('SOURCE_LIMIT');
    const stat = present(file);
    if (!stat) return;
    if (stat.isSymbolicLink() || fs.realpathSync.native(file) !== file) fail('SOURCE_UNSAFE');
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(file)) inspect(path.join(file, name), depth + 1);
    } else if (!stat.isFile() || stat.nlink !== 1) fail('SOURCE_UNSAFE');
    if (file.endsWith('.promisor')) fail('GIT_CONFIG_REJECTED');
  };
  for (const rel of ['.git/HEAD', '.git/config', '.git/index', '.git/packed-refs',
    '.git/config.worktree', '.git/info/exclude', '.git/info/attributes', '.git/refs', '.git/objects']) {
    inspect(path.join(repository, rel));
  }
}
function gitReader(repository, environment) {
  if (typeof repository !== 'string' || !path.isAbsolute(repository) || path.resolve(repository) !== repository) fail('SOURCE_UNSAFE');
  noLinksToGit(repository);
  const nullFile = process.platform === 'win32' ? 'NUL' : '/dev/null';
  const env = {GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_SYSTEM: nullFile, GIT_CONFIG_GLOBAL: nullFile,
    GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', GIT_ATTR_NOSYSTEM: '1', GIT_NO_REPLACE_OBJECTS: '1',
    GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '', GIT_PROTOCOL_FROM_USER: '0',
    GIT_LFS_SKIP_SMUDGE: '1'};
  for (const name of ['PATH', 'SystemRoot', 'WINDIR']) {
    if (!Object.hasOwn(environment, name)) continue;
    const descriptor = Object.getOwnPropertyDescriptor(environment, name);
    if (!Object.hasOwn(descriptor, 'value') || typeof descriptor.value !== 'string') fail('ENVIRONMENT_REJECTED');
    env[name] = descriptor.value;
  }
  // These are the only config values requested. Identity, remote and branch
  // metadata below are accepted by NAME only; their values are never returned.
  const safeValues = new Map([
    ['core.bare', ['false']], ['core.filemode', ['true', 'false']],
    ['core.logallrefupdates', ['true', 'false']], ['core.symlinks', ['true', 'false']],
    ['core.ignorecase', ['true', 'false']], ['core.precomposeunicode', ['true', 'false']],
    ['core.longpaths', ['true', 'false']], ['core.autocrlf', ['true', 'false', 'input']],
    ['core.eol', ['lf', 'crlf', 'native']],
    ['core.repositoryformatversion', ['0', '1']], ['extensions.worktreeconfig', ['true', 'false']],
  ]);
  const worktreeKeys = new Set([...safeValues.keys()].filter(name =>
    name !== 'core.repositoryformatversion' && name !== 'extensions.worktreeconfig'));
  const inertCommonKey = name => /^(?:user\.(?:name|email)|remote\.[^.\r\n]+\.(?:url|fetch)|branch\.[^\r\n]+\.(?:remote|merge|vscode-merge-base))$/.test(name);
  const configPaths = ['.git/config', '.git/config.worktree'].map(relative => path.join(repository, relative));
  const physicalStamp = (file, required = false) => {
    const stat = present(file);
    if (!stat) { if (required) fail('SOURCE_UNSAFE'); return null; }
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || fs.realpathSync.native(file) !== file ||
        !fs.readdirSync(path.dirname(file)).includes(path.basename(file))) fail('SOURCE_UNSAFE');
    const precise = fs.lstatSync(file, {bigint: true});
    return ['dev', 'ino', 'birthtimeNs', 'mtimeNs', 'ctimeNs', 'size', 'mode', 'nlink']
      .map(name => String(precise[name])).join(':');
  };
  const configStamps = () => configPaths.map((file, index) => physicalStamp(file, index === 0));
  const initialConfig = configStamps();
  if (configPaths.some(file => present(file)?.size > 128 * 1024)) fail('SOURCE_LIMIT');
  const assertConfig = () => {
    if (JSON.stringify(configStamps()) !== JSON.stringify(initialConfig)) fail('GIT_CONFIG_DRIFT');
  };
  const nulRecords = buffer => {
    const rows = buffer.toString('utf8').split('\0');
    if (rows.pop() !== '') fail('GIT_CONFIG_REJECTED');
    return rows;
  };
  const configProbe = (file, args) => {
    assertConfig();
    // --file alone is insufficient: Git performs gentle repository setup before
    // parsing it. The null-device GIT_DIR prevents repository discovery, even
    // from this repository's ancestry. No pager or includes can run here.
    const result = spawnSync('git', ['--no-pager', 'config', '--file', file, '--no-includes', '--null', ...args],
      {cwd: path.parse(repository).root, env: {...env, GIT_DIR: nullFile}, shell: false,
        windowsHide: true, encoding: 'buffer', timeout: 30000, maxBuffer: 128 * 1024});
    assertConfig();
    if (result.error || result.status !== 0) fail('GIT_CONFIG_REJECTED');
    return nulRecords(result.stdout);
  };
  const policies = configPaths.map((file, index) => {
    if (initialConfig[index] === null) return null;
    const names = configProbe(file, ['--name-only', '--list']).map(name => name.toLowerCase());
    const selected = [];
    for (const name of new Set(names)) {
      if (index === 1 ? !worktreeKeys.has(name) : !safeValues.has(name) && !inertCommonKey(name)) fail('GIT_CONFIG_REJECTED');
      if (!safeValues.has(name)) continue;
      if (names.filter(candidate => candidate === name).length !== 1) fail('GIT_CONFIG_REJECTED');
      const boolean = !['core.repositoryformatversion', 'core.autocrlf', 'core.eol'].includes(name);
      const values = configProbe(file, [...(boolean ? ['--type=bool'] : []), '--get-all', name]);
      if (values.length !== 1 || !safeValues.get(name).includes(values[0])) fail('GIT_CONFIG_REJECTED');
      selected.push([name, values[0]]);
    }
    return {names, selected};
  });
  const worktreeEnabled = policies[0].selected.some(([key, value]) =>
    key === 'extensions.worktreeconfig' && value === 'true');
  if (policies[1] !== null && !worktreeEnabled) fail('GIT_CONFIG_REJECTED');
  const evidence = Object.freeze({provenance: 'CANONICAL_PHYSICAL_MAIN_REPOSITORY',
    worktreeConfigFile: policies[1] === null ? 'ABSENT' : 'SAFE_REGULAR_FILE',
    configurationBranch: !worktreeEnabled ? 'STANDARD_CONFIG_ONLY' : policies[1] === null ?
      'WORKTREE_EXTENSION_ENABLED_NO_FILE' : 'WORKTREE_EXTENSION_ENABLED_SAFE_FILE',
    policySha256: hash(jsonBytes(policies))});
  const directoryPaths = ['', '.git', '.git/objects', '.git/objects/info', '.git/objects/pack',
    '.git/info', '.git/refs', '.git/refs/heads'];
  const directories = directoryPaths.map(relative => {
    const file = path.join(repository, relative);
    const stat = present(file);
    if (stat && (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync.native(file) !== file)) fail('SOURCE_UNSAFE');
    return [file, stat ? identity(stat) : null];
  });
  const sourceMetadataPaths = ['.git/HEAD', '.git/index', '.git/packed-refs',
    '.git/refs/heads/' + preflight.APPROVED_BRANCH].map(relative => path.join(repository, relative));
  const initialSourceMetadata = sourceMetadataPaths.map((file, index) => physicalStamp(file, index < 2));
  const assertBoundary = () => {
    assertConfig();
    for (const [file, expected] of directories) {
      const stat = present(file);
      if (expected === null ? stat !== null : !stat || !stat.isDirectory() || stat.isSymbolicLink() ||
          fs.realpathSync.native(file) !== file || !sameIdentity(stat, expected)) fail('GIT_PROVENANCE_REJECTED');
    }
    for (const relative of ['.git/commondir', '.git/gitdir', '.git/shallow', '.git/info/grafts',
      '.git/objects/info/alternates', '.git/objects/info/http-alternates']) {
      if (present(path.join(repository, relative))) fail('SOURCE_UNSAFE');
    }
    const pack = path.join(repository, '.git/objects/pack');
    if (present(pack) && fs.readdirSync(pack).some(name => name.endsWith('.promisor'))) fail('GIT_CONFIG_REJECTED');
    if (JSON.stringify(sourceMetadataPaths.map((file, index) => physicalStamp(file, index < 2))) !==
        JSON.stringify(initialSourceMetadata)) fail('SOURCE_DRIFT');
  };
  const command = (args, maxBuffer = LIMITS.metadataBytes, allowed = [0]) => {
    assertBoundary();
    const result = spawnSync('git', ['--no-pager', '--no-optional-locks', '--no-replace-objects', '--no-lazy-fetch',
      '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=',
      '-c', 'core.untrackedCache=false', '-c', 'core.excludesFile=' + nullFile,
      '-c', 'core.attributesFile=' + nullFile, '-c', 'status.submoduleSummary=false',
      '-c', 'submodule.recurse=false', '-c', 'core.sparseCheckout=false', '-c', 'index.sparse=false',
      '-c', 'core.splitIndex=false', '-c', 'maintenance.auto=false', '-c', 'gc.auto=0',
      '-c', 'protocol.allow=never', '-c', 'credential.helper=',
      '-C', repository, ...args], {cwd: repository, env, shell: false, windowsHide: true,
      encoding: 'buffer', timeout: 30000, maxBuffer});
    assertBoundary();
    if (result.error || !allowed.includes(result.status)) fail('GIT_REJECTED');
    return result;
  };
  const run = (args, maxBuffer, allowed) => command(args, maxBuffer, allowed).stdout;
  const assertMetadata = () => {
    assertBoundary();
    const expected = ['.git', '.git', '', '.git/objects', '.git/HEAD', '.git/index', '.git/config.worktree']
      .map(relative => path.join(repository, relative));
    const resolved = run(['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir',
      '--show-toplevel', '--git-path', 'objects', '--git-path', 'HEAD', '--git-path', 'index',
      '--git-path', 'config.worktree']).toString('utf8').trim().split(/\r?\n/);
    if (resolved.length !== expected.length || resolved.some((file, index) =>
      !path.isAbsolute(file) || path.normalize(file) !== expected[index])) fail('GIT_PROVENANCE_REJECTED');
    if (run(['rev-parse', '--is-bare-repository', '--is-inside-work-tree', '--show-object-format'])
      .toString('utf8').trim().split(/\r?\n/).join('\n') !== 'false\ntrue\nsha1') fail('GIT_PROVENANCE_REJECTED');
  };
  const assertIndex = () => {
    if (run(['ls-files', '-v', '-z']).toString('utf8').split('\0').some(row => /^[a-zS] /.test(row))) fail('SOURCE_UNSAFE');
  };
  const assertState = sourceSha => {
    noLinksToGit(repository);
    assertMetadata();
    assertIndex();
    if (run(['symbolic-ref', '--quiet', '--short', 'HEAD']).toString('utf8').trim() !== preflight.APPROVED_BRANCH ||
        run(['rev-parse', '--verify', 'HEAD']).toString('utf8').trim() !== sourceSha ||
        run(['status', '--porcelain=v1', '--untracked-files=all', '--ignored=no', '--ignore-submodules=all']).length) fail('SOURCE_DRIFT');
  };
  // TASK-012 keeps its own selectors, source checks and admission contract. Its
  // existing observer seam is backed here ONLY by the guarded real Git child.
  const observe = (action, detail) => {
    if (action === 'branch') { assertIndex(); return run(['symbolic-ref', '--quiet', '--short', 'HEAD']).toString('utf8').trim(); }
    if (action === 'head') return run(['rev-parse', '--verify', 'HEAD']).toString('utf8').trim();
    if (action === 'tracked') {
      const files = run(['ls-files', '-z', '--', ...preflight.SOURCE_FILES]).toString('utf8').split('\0').filter(Boolean);
      return files.length === preflight.SOURCE_FILES.length && preflight.SOURCE_FILES.every(file => files.includes(file));
    }
    if (action === 'dirty') return run(['status', '--porcelain=v1', '--untracked-files=all', '--ignored=no', '--ignore-submodules=all']).length !== 0;
    if (action === 'ignored') return command(['check-ignore', '--quiet', '--no-index', '--', detail], LIMITS.metadataBytes, [0, 1]).status === 0;
    fail('GIT_REJECTED');
  };
  return {run, assertState, assertMetadata, assertBoundary, observe, evidence};
}
function pathClass(relative) {
  if (typeof relative !== 'string' || !relative || relative.length > 220 ||
      !/^[A-Za-z0-9_./-]+$/.test(relative) || relative.startsWith('/') ||
      relative.split('/').some(part => !part || part === '.' || part === '..' || part.endsWith('.') ||
        /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part))) return 'UNSAFE_NAME';
  const parts = relative.toLowerCase().split('/');
  if (parts.some(part => /^(?:\.git|\.env(?:\..*)?|\.local-beta|node_modules|\.gradle|\.cxx|build|dist|generated|artifacts|recordings|backups|credentials|secrets)$/.test(part)) ||
      /(?:^|\/)(?:google-services\.json|local\.properties|service-account[^/]*|id_rsa|id_ed25519)$/.test(relative.toLowerCase()) ||
      /\.(?:aab|apk|db|sqlite[0-9]*|sqlite[0-9]*-wal|sqlite[0-9]*-shm|wav|mp3|m4a|aac|ogg|pcm|p12|pfx|jks|keystore|pem|key|zip|log)$/i.test(relative)) return 'FORBIDDEN_INPUT';
  if (ROOT_FILES.has(relative) || SCRIPT_FILES.has(relative) || ANDROID_FILES.has(relative)) return 'SOURCE';
  if (/^src\/.+\.(?:ts|tsx|js|jsx|json)$/.test(relative)) return 'SOURCE';
  if (/^assets\/.+\.(?:png|webp|jpg|jpeg|svg|ttf|otf)$/.test(relative)) return 'SOURCE';
  if (/^android\/app\/[^/]+\.(?:gradle|pro)$/.test(relative)) return 'SOURCE';
  if (/^android\/app\/src\/.+\.(?:java|kt|xml|png|webp|jpg|jpeg)$/.test(relative)) return 'SOURCE';
  return 'OUTSIDE_WHITELIST';
}
function sourceMap(git, sourceSha) {
  // Git's object filename alone is not integrity evidence: independently verify
  // the frozen commit and every selected source ancestor tree as well as blobs.
  const commit = git.run(['cat-file', 'commit', sourceSha]);
  if (objectHash('commit', commit) !== sourceSha) fail('SOURCE_HASH_MISMATCH');
  const treeHeader = /^tree ([0-9a-f]{40})\n/.exec(commit.toString('utf8'));
  if (!treeHeader) fail('SOURCE_TREE_REJECTED');
  const sourceTreeSha = treeHeader[1];
  const raw = git.run(['ls-tree', '-r', '-t', '-l', '-z', '--full-tree', sourceSha]);
  const rows = raw.toString('utf8').split('\0');
  if (rows.pop() !== '') fail('SOURCE_TREE_REJECTED');
  const files = [], excluded = {UNSAFE_NAME: 0, FORBIDDEN_INPUT: 0, OUTSIDE_WHITELIST: 0};
  const trees = new Map([['', sourceTreeSha]]);
  const names = new Set();
  let bytes = 0;
  for (const row of rows) {
    const match = /^(\d{6}) (blob|commit|tree) ([0-9a-f]{40})\s+([0-9]+|-)\t([\s\S]+)$/.exec(row);
    if (!match) fail('SOURCE_TREE_REJECTED');
    const [, mode, kind, oid, sizeText, relative] = match;
    if (kind === 'tree') {
      if (mode !== '040000' || trees.has(relative)) fail('SOURCE_TREE_REJECTED');
      trees.set(relative, oid);
      continue;
    }
    const classification = pathClass(relative);
    if (classification !== 'SOURCE') { excluded[classification] += 1; continue; }
    if (kind !== 'blob' || !['100644', '100755'].includes(mode)) fail('SOURCE_MODE_MISMATCH');
    const size = Number(sizeText);
    if (!Number.isSafeInteger(size) || size < 0 || size > LIMITS.fileBytes) fail('SOURCE_LIMIT');
    // Windows aliases and file-vs-directory prefixes must not reach filesystem writes.
    const lower = relative.toLowerCase();
    if (names.has(lower)) fail('SOURCE_TREE_REJECTED');
    names.add(lower);
    bytes += size;
    files.push({path: relative, mode, gitBlobSha1: oid, bytes: size});
    if (files.length > LIMITS.files || bytes > LIMITS.sourceBytes) fail('SOURCE_LIMIT');
  }
  for (const file of files) {
    const parts = file.path.toLowerCase().split('/');
    for (let i = 1; i < parts.length; i += 1) if (names.has(parts.slice(0, i).join('/'))) fail('SOURCE_TREE_REJECTED');
  }
  for (const required of ['App.tsx', 'AppMain.tsx', 'app.json', 'index.ts', 'package.json', 'package-lock.json',
    'android/app/build.gradle', 'android/settings.gradle']) if (!files.some(file => file.path === required)) fail('SOURCE_TREE_REJECTED');
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const selectedTrees = new Set(['']);
  for (const file of files) {
    const parts = file.path.split('/');
    for (let index = 1; index < parts.length; index += 1) selectedTrees.add(parts.slice(0, index).join('/'));
  }
  if (selectedTrees.size > LIMITS.files) fail('SOURCE_LIMIT');
  let treeBytes = 0;
  for (const relative of selectedTrees) {
    const oid = trees.get(relative);
    if (!oid) fail('SOURCE_TREE_REJECTED');
    const bytes = git.run(['cat-file', 'tree', oid]);
    treeBytes += bytes.length;
    if (treeBytes > LIMITS.sourceBytes) fail('SOURCE_LIMIT');
    if (objectHash('tree', bytes) !== oid) fail('SOURCE_HASH_MISMATCH');
  }
  return {files, bytes, excluded, sourceTreeSha};
}
function capacity(directory, bytes) {
  const stat = fs.statfsSync(directory, {bigint: true});
  if (stat.bavail * stat.bsize < BigInt(bytes + LIMITS.freeHeadroomBytes)) fail('CAPACITY_BLOCKED');
}
function checkDirectories(context) {
  for (const [file, expected] of context.directories) {
    const stat = exactDirectory(file);
    if (!sameIdentity(stat, expected)) fail('OUTPUT_UNSAFE');
    if (file !== context.repository) exactName(path.dirname(file), path.basename(file), true);
  }
}
function checkedRead(context, relative, expected) {
  checkDirectories(context);
  const file = path.join(context.root, relative);
  exactName(path.dirname(file), path.basename(file), true);
  const before = fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 ||
      before.size !== expected.bytes || !sameIdentity(before, expected.identity) ||
      fs.realpathSync.native(file) !== file) fail('OUTPUT_UNSAFE');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(fd);
    if (!sameIdentity(opened, expected.identity) || opened.nlink !== 1 || !opened.isFile() || opened.size !== expected.bytes) fail('OUTPUT_UNSAFE');
    const bytes = fs.readFileSync(fd);
    const after = fs.fstatSync(fd);
    if (bytes.length !== expected.bytes || hash(bytes) !== expected.sha256 || after.nlink !== 1 ||
        after.mtimeMs !== opened.mtimeMs || after.size !== opened.size) fail('SOURCE_HASH_MISMATCH');
    if (process.platform !== 'win32' && expected.mode && (after.mode & 0o777) !== expected.mode) fail('SOURCE_MODE_MISMATCH');
    checkDirectories(context);
    if (!sameIdentity(fs.lstatSync(file), expected.identity)) fail('OUTPUT_UNSAFE');
    return bytes;
  } finally { fs.closeSync(fd); }
}
function checkLease(context) {
  if (!context.lease) fail('LEASE_REJECTED');
  try {
    const bytes = checkedRead(context, 'lease.json', context.lease);
    if (hash(bytes) !== context.leaseSha256) fail('LEASE_REJECTED');
  } catch { fail('LEASE_REJECTED'); }
}
function createDirectory(context, relative) {
  checkLease(context);
  const components = relative.split('/');
  let parent = context.root;
  for (const name of components) {
    const file = path.join(parent, name);
    if (!context.directories.has(file)) {
      if (exactName(parent, name, false) || present(file)) fail('OUTPUT_EXISTS');
      fs.mkdirSync(file, {mode: 0o700});
      context.directories.set(file, identity(exactDirectory(file)));
    }
    parent = file;
  }
  checkLease(context);
}
function writeExclusive(context, relative, bytes, mode = 0o600, leaseWrite = false) {
  if (leaseWrite) checkDirectories(context); else checkLease(context);
  const file = path.join(context.root, relative);
  if (exactName(path.dirname(file), path.basename(file), false) || present(file)) fail('OUTPUT_EXISTS');
  // wx + fd writes are physical byte copies. No copyFile/reflink/hardlink exists.
  const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL |
    (fs.constants.O_NOFOLLOW || 0), mode);
  let output;
  try {
    const before = fs.fstatSync(fd);
    if (!before.isFile() || before.nlink !== 1 || before.size !== 0) fail('OUTPUT_UNSAFE');
    fs.writeFileSync(fd, bytes);
    fs.fchmodSync(fd, mode);
    fs.fsyncSync(fd);
    const after = fs.fstatSync(fd);
    if (!sameIdentity(after, identity(before)) || after.nlink !== 1 || after.size !== bytes.length) fail('OUTPUT_UNSAFE');
    output = {identity: identity(after), bytes: bytes.length, sha256: hash(bytes), mode};
  } finally { fs.closeSync(fd); }
  checkedRead(context, relative, output);
  context.outputs.set(relative, output);
  return output;
}
function claim(context) {
  context.directories.set(context.repository, identity(exactDirectory(context.repository)));
  let parent = context.repository;
  for (const name of ['.local-beta', 'play-candidates']) {
    checkDirectories(context);
    const file = path.join(parent, name);
    // The approved container must pre-exist. A losing contender therefore never
    // creates shared ancestors before losing its candidate mkdir arbitration.
    exactName(parent, name, true);
    context.directories.set(file, identity(exactDirectory(file)));
    parent = file;
  }
  checkDirectories(context);
  const token = path.basename(context.root);
  if (exactName(parent, token, false) || present(context.root)) fail('OUTPUT_EXISTS');
  // THE ownership decision: only the mkdir winner may write anything under root.
  try { fs.mkdirSync(context.root, {mode: 0o700}); }
  catch (error) { if (error.code === 'EEXIST') fail('OUTPUT_EXISTS'); throw error; }
  context.claimed = true;
  context.directories.set(context.root, identity(exactDirectory(context.root)));
  const lease = jsonBytes({schemaVersion: 1, kind: 'ONE_SHOT_SOURCE_PREPARATION_LEASE',
    candidateId: token, ownerNonce: crypto.randomBytes(32).toString('hex'), sourceSha: context.sourceSha,
    sourceTreeSha: context.map.sourceTreeSha, reuseAllowed: false, resumeAllowed: false, deleteAllowed: false});
  context.lease = writeExclusive(context, 'lease.json', lease, 0o400, true);
  context.leaseSha256 = hash(lease);
  checkLease(context);
}
function assertExactInventory(context) {
  checkLease(context);
  for (const directory of context.directories.keys()) {
    if (directory !== context.root && !directory.startsWith(context.root + path.sep)) continue;
    for (const name of fs.readdirSync(directory)) {
      const full = path.join(directory, name);
      const relative = path.relative(context.root, full).split(path.sep).join('/');
      if (!context.directories.has(full) && !context.outputs.has(relative)) fail('OUTPUT_UNSAFE');
    }
  }
  for (const [relative, expected] of context.outputs) checkedRead(context, relative, expected);
}
function reportFor(context, sourceCopy, error) {
  return {schemaVersion: 1, mode: 'ISOLATED_SOURCE_PREPARATION_ONLY',
    status: error ? 'BLOCKED' : 'BLOCKED_DEPENDENCY_ISOLATION',
    reservation: context.claimed ? 'CLAIMED' : 'NOT_CLAIMED', sourceCopy,
    sourceSha: context.sourceSha, sourceTreeSha: context.map?.sourceTreeSha || null,
    candidateId: path.basename(context.root), leaseSha256: context.leaseSha256 || null,
    leaseSemantics: 'DURABLE_ONE_SHOT_CLAIM_NOT_PROCESS_LIVENESS_LOCK_NO_RECLAIM',
    sourceMapSha256: context.sourceMapSha256 || null, fileCount: context.map?.files.length || 0,
    gitConfiguration: context.git?.evidence || null,
    copiedFileCount: context.copied, sourceBytes: context.map?.bytes || 0,
    excludedCounts: context.map?.excluded || null, whitelistOnly: true,
    gitModes: process.platform === 'win32' ? 'RECORDED_EXACT_WINDOWS_EXECUTABLE_BIT_NOT_REPRESENTABLE' : 'VERIFIED_POSIX',
    workspacePrepared: false, completeMarker: false, sourceCompleteMarker: Boolean(context.sourceComplete),
    sourceMarkerStatus: !context.sourceComplete ? 'NOT_CREATED' :
      sourceCopy === 'COMPLETE' ? 'CREATED_AND_REVALIDATED' : 'CREATED_REVALIDATION_FAILED',
    dependencyIsolation: 'BLOCKED_DEPENDENCY_ISOLATION', nativeIsolation: 'BLOCKED_NATIVE_ISOLATION',
    dependencyBlockers: ['OFFLINE_DEPENDENCIES_NOT_COPIED_OR_VERIFIED', 'GRADLE_CACHE_NOT_COPIED_OR_VERIFIED',
      'SDK_JDK_AND_OS_WRITERS_NOT_CONTAINED', 'ANCESTOR_MODULE_RESOLUTION_NOT_CONTAINED'],
    sourceScope: 'WHITELIST_COPY_NOT_COMPLETE_RUNNABLE_ASSET_CLOSURE_AUDIO_EXCLUDED',
    writeRoots: ['candidate/lease.json', 'candidate/workspace', 'candidate/evidence'],
    processEnvironment: 'NO_BUILD_PROCESS_CREATED', debugNative: 'NOT_EXECUTED', releaseArm64Signing: 'NOT_EXECUTED',
    evidenceScope: 'LOCAL_SOURCE_ROUTING_ONLY_NOT_OS_SANDBOX_PROOF',
    evidenceTrust: 'LOCAL_REPOSITORY_AND_VERIFIER_TRUST_NOT_EXTERNAL_SIGNATURE',
    eventLogSha256: hash(jsonBytes(context.events)), exitCode: error ? 1 : 2,
    eventLogStorage: error ? 'IN_MEMORY_FAILURE_SUMMARY_NO_FURTHER_WRITES' : 'CANDIDATE_EVIDENCE_EVENTS_JSON',
    ...(error ? {error} : {}),
    buildAllowed: false, signedBuildReady: false, secretsAccessed: false, gradleInvoked: false,
    networkRequested: false, signingWrapper: 'NO_GO_SIGNING_WRAPPER', SIGNED_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false};
}
function validateDependencies(dependencies) {
  if (!strictKeys(dependencies, ['repository', 'environment'])) fail('ARGUMENT_REJECTED');
  if (dependencies.repository !== undefined && typeof dependencies.repository !== 'string') fail('ARGUMENT_REJECTED');
  if (dependencies.environment !== undefined && (!dependencies.environment || typeof dependencies.environment !== 'object' ||
      Array.isArray(dependencies.environment))) fail('ARGUMENT_REJECTED');
}
function prepare(options, dependencies, phase) {
  let context;
  try {
    validateDependencies(dependencies);
    options = freezeOptions(options);
    const repository = dependencies.repository || path.resolve(__dirname, '..');
    const environment = dependencies.environment || process.env;
    preflight.validateEnvironmentNames(environment);
    if (Object.keys(environment).some(name => /^GIT_|^NPM_CONFIG_|^BASH_ENV$|^ENV$/i.test(name))) fail('ENVIRONMENT_REJECTED');
    // Reject worktree redirects, partial-clone lazy fetch and includes before
    // TASK-012's status observer can use local repository configuration.
    const git = gitReader(repository, environment);
    git.assertMetadata();
    // This is the sole admission gate. It cannot be replaced by a supplied report.
    let admission, observerError;
    try { admission = preflight.runPreflight(options, {repository, environment, git: (action, detail) => {
      try { return git.observe(action, detail); }
      catch (error) { observerError = error; throw error; }
    }}); }
    catch { if (observerError) throw observerError; fail('PREFLIGHT_REJECTED'); }
    git.assertMetadata();
    if (admission.mode !== 'STATIC_PREFLIGHT_ONLY' || admission.staticPreflight !== 'CHECKED' ||
        admission.output.reserved || admission.buildAllowed) fail('PREFLIGHT_REJECTED');
    context = {repository, root: options.outputRoot, sourceSha: options.sourceSha,
      directories: new Map(), outputs: new Map(), events: [], copied: 0, claimed: false};
    const notify = (name, detail = {}) => {
      context.events.push({phase: name, ...(detail.index !== undefined ? {index: detail.index} : {})});
      phase(Object.freeze({phase: name, ...detail}));
    };
    notify('PREFLIGHT_PASSED');
    context.git = git;
    context.git.assertState(context.sourceSha);
    context.map = sourceMap(context.git, context.sourceSha);
    capacity(repository, context.map.bytes);
    // Recheck path admission immediately before atomic ownership acquisition.
    preflight.inspectOutputPath(repository, context.root);
    context.git.assertBoundary();
    claim(context);
    notify('CLAIMED');
    context.git.assertBoundary();
    createDirectory(context, 'workspace');
    createDirectory(context, 'evidence');
    context.git.assertState(context.sourceSha);
    const fileMap = [];
    for (let index = 0; index < context.map.files.length; index += 1) {
      const entry = context.map.files[index];
      notify('BEFORE_COPY_FILE', {index, relative: entry.path});
      checkLease(context);
      capacity(context.root, context.map.bytes);
      const bytes = context.git.run(['cat-file', 'blob', entry.gitBlobSha1], LIMITS.fileBytes + 1);
      if (bytes.length !== entry.bytes || objectHash('blob', bytes) !== entry.gitBlobSha1) fail('SOURCE_HASH_MISMATCH');
      const parent = path.posix.dirname(entry.path);
      if (parent !== '.') createDirectory(context, 'workspace/' + parent);
      const written = writeExclusive(context, 'workspace/' + entry.path, bytes, entry.mode === '100755' ? 0o755 : 0o644);
      fileMap.push({...entry, sha256: written.sha256});
      context.copied += 1;
      notify('AFTER_COPY_FILE', {index, relative: entry.path});
    }
    notify('BEFORE_SOURCE_COMPLETE');
    context.git.assertState(context.sourceSha);
    const refreshed = sourceMap(context.git, context.sourceSha);
    if (hash(jsonBytes(refreshed)) !== hash(jsonBytes(context.map))) fail('SOURCE_DRIFT');
    assertExactInventory(context);
    const mapBytes = jsonBytes({schemaVersion: 1, sourceSha: context.sourceSha,
      sourceTreeSha: context.map.sourceTreeSha, leaseSha256: context.leaseSha256,
      whitelistOnly: true, files: fileMap});
    context.sourceMapSha256 = hash(mapBytes);
    writeExclusive(context, 'evidence/source-map.json', mapBytes, 0o400);
    // A source-only marker is written last. It does NOT admit a native build.
    const marker = jsonBytes({schemaVersion: 1, kind: 'SOURCE_COPY_COMPLETE_ONLY', sourceSha: context.sourceSha,
      sourceTreeSha: context.map.sourceTreeSha, leaseSha256: context.leaseSha256,
      sourceMapSha256: context.sourceMapSha256, fileCount: fileMap.length, sourceBytes: context.map.bytes,
      workspacePrepared: false, buildAllowed: false, dependencyIsolation: 'BLOCKED_DEPENDENCY_ISOLATION'});
    context.git.assertState(context.sourceSha);
    assertExactInventory(context);
    writeExclusive(context, 'evidence/source-complete.json', marker, 0o400);
    context.sourceComplete = true;
    notify('SOURCE_COMPLETE');
    context.git.assertState(context.sourceSha);
    assertExactInventory(context);
    writeExclusive(context, 'evidence/events.json', jsonBytes(context.events), 0o400);
    const report = reportFor(context, 'COMPLETE');
    writeExclusive(context, 'evidence/result.json', jsonBytes(report), 0o400);
    context.git.assertBoundary();
    const handle = Object.freeze({});
    HANDLES.set(handle, context);
    return {report, handle};
  } catch (error) {
    const sanitized = new Error(safeError(error));
    if (context) {
      context.events.push({phase: 'BLOCKED'});
      sanitized.report = reportFor(context, context.sourceComplete ? 'COMPLETE_AT_MARKER_ONLY' : 'INCOMPLETE', sanitized.message);
    }
    // Preserve partial files. No cleanup, overwrite, reuse or failure-file write.
    throw sanitized;
  }
}
function prepareWorkspace(options, dependencies = {}) { return prepare(options, dependencies, () => {}); }
function verifyWorkspace(handle) {
  try {
    if (!handle || typeof handle !== 'object' || !HANDLES.has(handle)) fail('HANDLE_REJECTED');
    const context = HANDLES.get(handle);
    if (!context.sourceComplete) fail('INCOMPLETE');
    context.git.assertState(context.sourceSha);
    assertExactInventory(context);
    return reportFor(context, 'COMPLETE');
  } catch (error) { throw new Error(safeError(error)); }
}
function createTestHarness(hooks) {
  if (!strictKeys(hooks, ['phase']) || typeof hooks.phase !== 'function') fail('ARGUMENT_REJECTED');
  // Trusted in-process fixture fault injection only. No command-line hook, Git
  // substitution, admission bypass, alternate capacity, or build capability.
  return Object.freeze({prepareWorkspace: (options, dependencies = {}) => prepare(options, dependencies, hooks.phase), verifyWorkspace});
}
function parseArgs(args) {
  try { return preflight.parseArgs(args); } catch { fail('ARGUMENT_REJECTED'); }
}
function main(args) {
  try {
    const {report} = prepareWorkspace(parseArgs(args));
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    return report.exitCode;
  } catch (error) {
    process.stdout.write(JSON.stringify(error.report || {mode: 'ISOLATED_SOURCE_PREPARATION_ONLY',
      status: 'BLOCKED', error: safeError(error), buildAllowed: false, signedBuildReady: false,
      SIGNED_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false}, null, 2) + '\n');
    return 1;
  }
}
if (require.main === module) process.exitCode = main(process.argv.slice(2));
// Read-only public contract: no output path, lease, handle or write operation.
function inspectPublicSource(repository, environment = process.env) {
  preflight.validateEnvironmentNames(environment);
  const git = gitReader(repository, environment);
  const sourceSha = git.observe('head');
  git.assertState(sourceSha);
  const map = sourceMap(git, sourceSha);
  const read = relative => {
    const entry = map.files.find(file => file.path === relative);
    if (!entry) fail('SOURCE_TREE_REJECTED');
    const bytes = git.run(['cat-file', 'blob', entry.gitBlobSha1]);
    if (objectHash('blob', bytes) !== entry.gitBlobSha1) fail('SOURCE_HASH_MISMATCH');
    return bytes.toString('utf8');
  };
  const app = JSON.parse(read('app.json')).expo;
  const version = read('src/config/appVersion.ts'), gradle = read('android/app/build.gradle');
  if (app.version !== '1.1.9' || app.android.versionCode !== 88 || app.android.package !== 'com.justspeak.app' ||
      !version.includes("APP_VERSION = '1.1.9'") || !/ANDROID_VERSION_CODE = 88/.test(version) ||
      !/versionName\s+"1\.1\.9"/.test(gradle) || !/versionCode\s+88\b/.test(gradle)) fail('SOURCE_DRIFT');
  git.assertState(sourceSha);
  return {sourceSha, applicationId: app.android.package, versionName: app.version, versionCode: app.android.versionCode,
    publicSourceCount: map.files.length, publicAssetCount: map.files.filter(f => f.path.startsWith('assets/')).length,
    sourceTreeSha: map.sourceTreeSha, assetClosure: 'ASSET_CLOSURE_NOT_VERIFIED',
    excludedAudio: 'ALL_AUDIO_EXCLUDED_NO_CONTENT_READ',
    developmentAudioReference: 'TASK-015 literal audit: synthetic-tone.m4a dev-only reference; Play reachability not proven by this inspector'};
}
module.exports = {parseArgs, prepareWorkspace, verifyWorkspace, createTestHarness, safeError, LIMITS, inspectPublicSource};
