'use strict';

// TASK-020: fixture-only pre-secret copier. Never a production launcher.
// A trusted caller supplies a reviewed plan/manifest, NOT execution authority.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const repository = path.resolve(__dirname, '..');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const GiB = 1024 ** 3;
const rnPublicPolicy = require('./androidRnPublicFiles.json');
// Static Android Gradle/CMake and literal JS asset references; no extension-wide grant.
const androidBuildInputs = new Set([
  'node_modules/expo-sqlite/android/CMakeLists.txt',
  'node_modules/react-native-safe-area-context/android/src/main/jni/CMakeLists.txt',
  'node_modules/expo-modules-core/android/CMakeLists.txt',
  'node_modules/expo-modules-core/android/src/main/cpp/ExpoHeader.pch',
  'node_modules/react-native/ReactAndroid/cmake-utils/default-app-setup/CMakeLists.txt',
  'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Feather.ttf',
  ...['alert-triangle.png', 'chevron-left.png', 'chevron-right.png', 'close.png', 'loader.png']
    .map(name => 'node_modules/react-native/Libraries/LogBox/UI/LogBoxImages/' + name),
]);
const hermesWindows = new Set(['hermesc.exe', 'msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll']
  .map(name => 'node_modules/hermes-compiler/hermesc/win64-bin/' + name));
const rnKotlinBuilds = new Set(['build.gradle.kts', 'settings.gradle.kts',
  'react-native-gradle-plugin/build.gradle.kts', 'settings-plugin/build.gradle.kts',
  'shared/build.gradle.kts', 'shared-testutil/build.gradle.kts']
  .map(name => 'node_modules/@react-native/gradle-plugin/' + name));
const androidLongHeader = 'node_modules/react-native/ReactCommon/react/renderer/components/scrollview/platform/android/react/renderer/components/scrollview/AndroidHorizontalScrollContentViewComponentDescriptor.h';
const sqlitePublication = /^node_modules\/expo-sqlite\/local-maven-repo\/host\/exp\/exponent\/expo\.modules\.sqlite\/(?:57\.0\.3\/expo\.modules\.sqlite-57\.0\.3(?:-sources\.jar|\.aar|\.pom|\.module)|maven-metadata\.xml)(?:\.(?:md5|sha1|sha256|sha512))?$/;
class StageError extends Error { constructor(code) { super(code); this.code = code; } }
function reject(code) { throw new StageError(code); }
function record(value, keys) {
  if (!value || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
      Reflect.ownKeys(value).length !== keys.length ||
      keys.some(key => !Object.hasOwn(value, key) || !Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'))) {
    reject('ARGUMENT_REJECTED');
  }
}
// Inspect descriptors before evaluating any value, including allowed fields.
function plainData(value, seen = new Set(), depth = 0) {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) return;
  if (typeof value !== 'object' || seen.has(value) || depth > 12 ||
      (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value)))) reject('ARGUMENT_REJECTED');
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (typeof key !== 'string' || !Object.hasOwn(descriptor, 'value')) reject('ARGUMENT_REJECTED');
    plainData(descriptor.value, seen, depth + 1);
  }
  seen.delete(value);
}
function publicPath(entry) {
  const name = entry.path;
  if (typeof name !== 'string' || (name.length > 180 && name !== androidLongHeader) || !/^[A-Za-z0-9_@.-]+(?:\/[A-Za-z0-9_@.-]+)*$/.test(name) ||
      name.split('/').some(part => part.startsWith('.') || part.endsWith('.') ||
        /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part))) reject('PATH_REJECTED');
  // A reviewed manifest is an allowlist, not an excuse to copy private/generated inputs.
  const rnInternal = entry.kind === 'dependency' && Object.hasOwn(rnPublicPolicy.files, name);
  // Only this exact public RN namespace segment is exempt; other secret-like
  // segments and the original lexical/kind checks still apply.
  const privateCheckedName = rnInternal ? name.replace('node_modules/react-native/src/private/', 'node_modules/react-native/src/public-internal/') : name;
  if (/(?:^|\/)(?:artifacts|candidate|outputs?|intermediates|cache|caches|credentials?|secrets?|private|logs?)(?:[./]|$)/i.test(privateCheckedName) ||
      /(?:^|\/)(?:google-services|firebase[^/]*|service-account[^/]*|oauth[^/]*|tokens?)(?:\.json)$|(?:^|\/)local\.properties$/i.test(name) ||
      /\.(?:db|sqlite[0-9]*|m4a|mp3|wav|jks|keystore|p12|pfx|pem|key|dpapi|apk|aab|log)$/i.test(name)) reject('INPUT_REJECTED');
  const source = /^(?:App(?:Main)?\.tsx|index(?:\.local)?\.ts|app\.json|package(?:-lock)?\.json|tsconfig\.json|babel\.config\.js|metro\.config\.js)$/.test(name) ||
    /^src\/.+\.(?:ts|tsx|js|jsx|json)$/.test(name) || /^assets\/.+\.(?:png|jpg|jpeg|webp|svg|ttf|otf)$/.test(name) ||
    /^android\/.+\.(?:gradle|properties|xml|java|kt|pro|jar|bat|png|webp|json)$/.test(name) || name === 'android/gradlew' ||
    name === 'scripts/firebaseAndroidClientConfig.cjs';
  const dependency = androidBuildInputs.has(name) || hermesWindows.has(name) || rnKotlinBuilds.has(name) || sqlitePublication.test(name) ||
    name === 'node_modules/expo-sqlite/android/shouldUsePublication.groovy' ||
    /^node_modules\/(?:@[A-Za-z0-9_-]+\/)?[A-Za-z0-9_-]+\/.+\.(?:json|js|cjs|mjs|ts|tsx|gradle|properties|xml|java|kt|cpp|c|h|hpp|cmake|jar|pom|module|sha1|sha256|sha512)$/.test(name);
  if (/(?:^|\/)build\/(?:generated|intermediates|outputs|tmp|classes|kotlin|reports|libs)(?:\/|$)/i.test(name) ||
      /^android\/.*(?:^|\/)build\//.test(name) ||
      !((entry.kind === 'source' && source && !name.startsWith('node_modules/')) || (entry.kind === 'dependency' && dependency))) reject('INPUT_REJECTED');
}
// No filesystem access. Sorting catches duplicates; ancestor-set lookups also
// catch prefixes separated in sort order by punctuation (a.ts, a.ts-x, a.ts/b).
function validatePublicPaths(entries) {
  const folded = entries.map(entry => { publicPath(entry); return entry.path.toLowerCase(); });
  let comparisons = 0, prefixChecks = 0;
  folded.sort((a, b) => { comparisons++; return a < b ? -1 : a > b ? 1 : 0; });
  const names = new Set(folded);
  for (let i = 0; i < folded.length; i++) {
    if (i && folded[i] === folded[i - 1]) reject('PATH_COLLISION');
    for (let slash = folded[i].indexOf('/'); slash !== -1; slash = folded[i].indexOf('/', slash + 1)) {
      prefixChecks++;
      if (names.has(folded[i].slice(0, slash))) reject('PATH_COLLISION');
    }
  }
  return {files: folded.length, comparisons, prefixChecks};
}
function identity(stat) { return `${stat.dev}:${stat.ino}`; }
function directory(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync.native(file) !== file || !stat.ino) reject('ANCESTRY_UNSAFE');
  return identity(stat);
}
function ancestry(file) {
  const parsed = path.parse(file);
  let cursor = parsed.root;
  directory(cursor);
  for (const component of file.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, component); directory(cursor);
  }
}
function readPublic(file, expected) {
  ancestry(path.dirname(file));
  const before = fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || !before.ino ||
      before.size !== expected.bytes || fs.realpathSync.native(file) !== file) reject('SOURCE_UNSAFE');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(fd);
    if (identity(opened) !== identity(before) || opened.nlink !== 1 || opened.size !== before.size) reject('SOURCE_CHANGED');
    const bytes = fs.readFileSync(fd);
    const after = fs.fstatSync(fd), named = fs.lstatSync(file);
    if (bytes.length !== expected.bytes || digest(bytes) !== expected.sha256) reject('SOURCE_HASH_MISMATCH');
    if (identity(named) !== identity(before) || named.isSymbolicLink() || named.nlink !== 1 ||
        after.mtimeMs !== before.mtimeMs || named.mtimeMs !== before.mtimeMs || after.size !== before.size) reject('SOURCE_CHANGED');
    return {bytes, identity: identity(before), mtimeMs: before.mtimeMs};
  } finally { fs.closeSync(fd); }
}
function writeExclusive(file, bytes) {
  const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW || 0), 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
}
function stageFixture(options, environment = process.env) {
  let phase = 'INPUT', destination, ownedIdentity, fixture, fixtureIdentity;
  const result = {status: 'BLOCKED_STAGING_ISOLATION', scope: 'SYNTHETIC_FIXTURE_ONLY',
    sourceSha: null, manifestSha256: null, claimed: false, copiedFiles: 0, copiedBytes: 0, files: [],
    evidenceWritten: false, externalStageAllowed: false, buildAllowed: false,
    aclAndHostileConcurrentReplacement: 'NOT_VERIFIED', unusualReparseTags: 'NOT_VERIFIED',
    signingWrapper: 'NO_GO_SIGNING_WRAPPER', SIGNED_PLAY_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false};
  const assertOwned = () => {
    ancestry(fixture);
    if (directory(fixture) !== fixtureIdentity || directory(destination) !== ownedIdentity) reject('CLAIM_CHANGED');
  };
  const save = () => {
    assertOwned();
    writeExclusive(path.join(destination, 'stage-result.json'), Buffer.from(JSON.stringify({...result, evidenceWritten: true}, null, 2) + '\n'));
    result.evidenceWritten = true;
  };
  try {
    record(options, ['fixtureRoot', 'plan', 'manifest', 'manifestSha256', 'limits']);
    if (Object.keys(environment).some(name => /^(?:PLAY_UPLOAD_|DKSOFT_|ORG_GRADLE_PROJECT_|EXPO_PUBLIC_|VERORY_|GOOGLE_|NODE_OPTIONS$|NODE_PATH$|GRADLE_|JAVA_TOOL_OPTIONS$|_JAVA_OPTIONS$|JDK_JAVA_OPTIONS$|.*(?:SIGNING|FIREBASE|KEYSTORE|CREDENTIAL|PASSWORD|DPAPI|PRIVATE|EXECUTE|BUNDLEINTERNALPLAYRELEASE).*)/i.test(name))) reject('ENVIRONMENT_REJECTED');
    record(options.plan, ['mode', 'status', 'sourceSha', 'applicationId', 'versionName', 'versionCode', 'variant', 'abi',
      'selectors', 'taskIntent', 'buildAllowed', 'signedBuildReady', 'signingWrapper']);
    record(options.manifest, ['sourceSha', 'files']); record(options.limits, ['maxFiles', 'maxBytes', 'minFreeBytes']);
    plainData(options);
    // Snapshot caller-owned data once. No callbacks, env values or hidden getters.
    const input = JSON.parse(JSON.stringify(options));
    const {plan, manifest, limits} = input;
    record(manifest, ['sourceSha', 'files']); record(limits, ['maxFiles', 'maxBytes', 'minFreeBytes']);
    if (plan.mode !== 'RELEASE_PLAN_ONLY' || plan.status !== 'PLAN_READY_PENDING_OWNER_APPROVAL' ||
        plan.buildAllowed !== false || plan.signedBuildReady !== false || plan.signingWrapper !== 'NO_GO_SIGNING_WRAPPER' ||
        !/^[0-9a-f]{40}$/.test(plan.sourceSha) || plan.sourceSha !== manifest.sourceSha ||
        plan.taskIntent !== ':app:bundleInternalPlayRelease' || plan.variant !== 'internalPlayRelease' ||
        plan.applicationId !== 'com.justspeak.app' || plan.versionName !== '1.1.9' || plan.versionCode !== 88 || plan.abi !== 'arm64-v8a') reject('PLAN_REJECTED');
    const selectors = ['variant', 'internalPlayCanary', 'transferWorkspace', 'accountVerificationClient', 'accountAiVerification', 'accountBilling'];
    record(plan.selectors, selectors);
    if (plan.selectors.variant !== plan.variant || selectors.slice(1).some(key => plan.selectors[key] !== true)) reject('PLAN_REJECTED');
    if (!Number.isSafeInteger(limits.maxFiles) || limits.maxFiles < 1 || limits.maxFiles > 50000 ||
        !Number.isSafeInteger(limits.maxBytes) || limits.maxBytes < 1 || limits.maxBytes > GiB ||
        !Number.isSafeInteger(limits.minFreeBytes) || limits.minFreeBytes < 8 * GiB) reject('LIMIT_REJECTED');
    if (!Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > limits.maxFiles) reject('LIMIT_REJECTED');
    let total = 0;
    for (const entry of manifest.files) {
      record(entry, ['path', 'kind', 'bytes', 'sha256']); publicPath(entry);
      if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || entry.bytes > 16 * 1024 ** 2 ||
          !/^[0-9a-f]{64}$/.test(entry.sha256)) reject('MANIFEST_REJECTED');
      total += entry.bytes;
    }
    validatePublicPaths(manifest.files);
    if (manifest.files.some(entry => Object.hasOwn(rnPublicPolicy.files, entry.path))) {
      const meta = manifest.files.find(entry => entry.path === 'node_modules/react-native/package.json');
      if (!meta || meta.kind !== 'dependency' || meta.sha256 !== rnPublicPolicy.packageJsonSha256 || meta.bytes !== rnPublicPolicy.packageJsonBytes) reject('RN_PUBLIC_PROVENANCE');
      for (const entry of manifest.files) {
        const pin = rnPublicPolicy.files[entry.path];
        if (pin && (entry.sha256 !== pin.sha256 || entry.bytes !== pin.bytes)) reject('RN_PUBLIC_BYTES_PIN');
      }
    }
    if (total > limits.maxBytes) reject('LIMIT_REJECTED');
    if (digest(JSON.stringify(manifest)) !== input.manifestSha256) reject('MANIFEST_HASH_MISMATCH');
    fixture = input.fixtureRoot;
    if (typeof fixture !== 'string' || !path.isAbsolute(fixture) || path.resolve(fixture) !== fixture ||
        path.dirname(fixture) !== path.join(repository, 'artifacts') || !/^task-020-[A-Za-z0-9-]+$/.test(path.basename(fixture))) reject('FIXTURE_SCOPE_REQUIRED');
    // No external path is probed, even when plan.candidate proposes one.
    phase = 'ANCESTRY'; ancestry(fixture); fixtureIdentity = directory(fixture);
    const source = path.join(fixture, 'input'); directory(source);
    destination = path.join(fixture, 'stage');
    if (manifest.files.some(entry => path.join(destination, entry.path).length > 240)) reject('PATH_LIMIT');
    const capacity = () => { const s = fs.statfsSync(fixture); if (s.bavail * s.bsize < limits.minFreeBytes + total) reject('DISK_LIMIT'); };
    capacity(); result.sourceSha = plan.sourceSha; result.manifestSha256 = input.manifestSha256;
    phase = 'CLAIM'; ancestry(fixture);
    if (directory(fixture) !== fixtureIdentity) reject('CLAIM_CHANGED');
    fs.mkdirSync(destination); // Exclusive atomic claim: existing empty roots also reject.
    ownedIdentity = directory(destination); result.claimed = true;
    writeExclusive(path.join(destination, 'stage-claim.json'), Buffer.from(JSON.stringify({scope: result.scope, sourceSha: result.sourceSha, manifestSha256: result.manifestSha256})));
    const observations = [];
    for (const entry of manifest.files) {
      phase = 'SOURCE'; assertOwned(); capacity();
      const src = path.join(source, entry.path), dest = path.join(destination, entry.path);
      const observed = readPublic(src, entry);
      phase = 'COPY'; let parent = destination;
      for (const component of entry.path.split('/').slice(0, -1)) {
        assertOwned(); parent = path.join(parent, component);
        try { fs.mkdirSync(parent); } catch (error) { if (error.code !== 'EEXIST') throw error; }
        ancestry(parent);
      }
      assertOwned(); ancestry(path.dirname(dest)); writeExclusive(dest, observed.bytes);
      phase = 'VERIFY'; assertOwned();
      const copied = readPublic(dest, entry), sourceAfter = readPublic(src, entry);
      if (copied.identity === observed.identity || sourceAfter.identity !== observed.identity || sourceAfter.mtimeMs !== observed.mtimeMs) reject('SOURCE_CHANGED');
      observations.push({entry, identity: observed.identity, mtimeMs: observed.mtimeMs});
      result.files.push({...entry}); result.copiedFiles++; result.copiedBytes += entry.bytes;
    }
    phase = 'FINAL_VERIFY'; assertOwned();
    for (const observation of observations) {
      const now = readPublic(path.join(source, observation.entry.path), observation.entry);
      readPublic(path.join(destination, observation.entry.path), observation.entry);
      if (now.identity !== observation.identity || now.mtimeMs !== observation.mtimeMs) reject('SOURCE_CHANGED');
    }
    capacity(); phase = 'EVIDENCE'; result.status = 'STAGE_FIXTURE_PASS'; save();
    return result;
  } catch (error) {
    result.status = 'BLOCKED_STAGING_ISOLATION'; result.failedPhase = phase;
    result.error = error instanceof StageError ? error.code : ['EEXIST', 'ENOENT', 'EACCES', 'EPERM', 'ENOSPC', 'EIO'].includes(error?.code) ? error.code : 'IO_OR_INPUT_REJECTED';
    if (result.claimed && !result.evidenceWritten) {
      try { save(); } catch { result.evidenceWriteFailure = true; }
    }
    return result; // Never clean, resume, overwrite or stringify raw exceptions.
  }
}
module.exports = {stageFixture, validatePublicPaths, publicPath};
if (require.main === module) {
  process.stdout.write(JSON.stringify({status: 'STAGING_NOT_AUTHORIZED', buildAllowed: false,
    SIGNED_PLAY_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false}) + '\n');
  process.exitCode = 1;
}
