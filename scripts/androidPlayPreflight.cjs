'use strict';

// TASK-012: a read-only observer, never a builder, signer, or reservation API.
// Only fixed tracked source files and the proposed in-repository output ancestry
// are inspected. No external client configuration or signing material is accepted.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const APPROVED_BRANCH = 'codex/isolated-learning-transfer';
const REQUIRED_FLAGS = Object.freeze([
  'internalPlayCanary', 'transferWorkspace', 'accountVerificationClient',
  'accountAiVerification', 'accountBilling',
]);
const SOURCE_FILES = Object.freeze([
  'app.json', 'package.json', 'index.ts', 'src/config/appVersion.ts', 'android/app/build.gradle',
  'android/app/internal-play-canary.gradle', 'android/app/transfer-workspace.gradle',
  'android/app/firebase-client-config.gradle', 'android/app/local-fast-development.gradle',
  'android/app/play-upload-signing.gradle', 'android/settings.gradle',
  'android/gradle.properties', 'android/play-upload-signing-policy.json',
  'scripts/firebaseAndroidClientConfig.cjs', 'scripts/androidIsolatedQa.cjs',
  'scripts/androidIsolatedQa.init.gradle', '.gitignore',
]);
const OPTION_KEYS = Object.freeze([
  'sourceSha', 'outputRoot', 'variant', 'abi', 'versionName', 'versionCode', 'packageName', 'flags',
]);
const CODES = new Set([
  'ARGUMENT_REJECTED', 'SELECTORS_REQUIRED', 'SOURCE_SHA_REJECTED', 'SOURCE_BRANCH_REJECTED',
  'SOURCE_DIRTY', 'SOURCE_UNTRACKED', 'SOURCE_UNSAFE', 'SOURCE_CONTRACT_REJECTED',
  'SOURCE_INDEX_FLAGS_REJECTED',
  'VERSION_REJECTED', 'PACKAGE_REJECTED', 'ABI_REJECTED', 'OUTPUT_PATH_REJECTED',
  'OUTPUT_EXISTS', 'OUTPUT_ANCESTRY_UNSAFE', 'OUTPUT_NOT_IGNORED',
  'ENVIRONMENT_REJECTED', 'GIT_REJECTED', 'FAILED',
]);
function fail(code) { throw new Error('PLAY_PREFLIGHT_' + code); }
function safeError(error) {
  const code = typeof error?.message === 'string' && error.message.replace(/^PLAY_PREFLIGHT_/, '');
  return CODES.has(code) ? 'PLAY_PREFLIGHT_' + code : 'PLAY_PREFLIGHT_FAILED';
}
function exactKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function parseArgs(args) {
  if (!Array.isArray(args) || args.some(arg => typeof arg !== 'string')) fail('ARGUMENT_REJECTED');
  const values = {
    '--source-sha': 'sourceSha', '--output-root': 'outputRoot', '--variant': 'variant',
    '--abi': 'abi', '--version-name': 'versionName', '--version-code': 'versionCode',
    '--package': 'packageName',
  };
  const switches = {
    '--internal-play-canary': 'internalPlayCanary', '--transfer-workspace': 'transferWorkspace',
    '--account-verification-client': 'accountVerificationClient',
    '--account-ai-verification': 'accountAiVerification', '--account-billing': 'accountBilling',
  };
  const result = {flags: {}};
  const seen = new Set();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (seen.has(arg)) fail('ARGUMENT_REJECTED');
    seen.add(arg);
    if (Object.hasOwn(switches, arg)) result.flags[switches[arg]] = true;
    else if (Object.hasOwn(values, arg)) {
      const value = args[++index];
      if (!value || value.trim() !== value || value.startsWith('--')) fail('ARGUMENT_REJECTED');
      if (arg === '--version-code' && !/^[1-9][0-9]*$/.test(value)) fail('VERSION_REJECTED');
      result[values[arg]] = arg === '--version-code' ? Number(value) : value;
    } else fail('ARGUMENT_REJECTED');
  }
  validateOptions(result);
  return result;
}

function validateOptions(options) {
  if (!exactKeys(options, OPTION_KEYS)) fail('ARGUMENT_REJECTED');
  if (!exactKeys(options.flags, REQUIRED_FLAGS) || REQUIRED_FLAGS.some(flag => options.flags[flag] !== true) ||
      options.variant !== 'internalPlayRelease') fail('SELECTORS_REQUIRED');
  if (typeof options.sourceSha !== 'string' || !/^[0-9a-f]{40}$/.test(options.sourceSha)) fail('SOURCE_SHA_REJECTED');
  if (options.versionName !== '1.1.9' || options.versionCode !== 88) fail('VERSION_REJECTED');
  if (options.packageName !== 'com.justspeak.app') fail('PACKAGE_REJECTED');
  if (options.abi !== 'arm64-v8a') fail('ABI_REJECTED');
  if (typeof options.outputRoot !== 'string' || !options.outputRoot || options.outputRoot.trim() !== options.outputRoot) fail('OUTPUT_PATH_REJECTED');
}

function validateEnvironmentNames(environment) {
  // Object.keys reads names only: credential/property values are never evaluated.
  const forbidden = /^(?:PLAY_UPLOAD_|DKSOFT_|ORG_GRADLE_PROJECT_|EXPO_PUBLIC_|VERORY_|FIREBASE_|GOOGLE_APPLICATION_CREDENTIALS$|NODE_OPTIONS$|NODE_PATH$|GRADLE_OPTS$|GRADLE_USER_HOME$|JAVA_TOOL_OPTIONS$|_JAVA_OPTIONS$|JDK_JAVA_OPTIONS$|EXPO_USE_COMMUNITY_AUTOLINKING$)/i;
  if (Object.keys(environment).some(name => forbidden.test(name))) fail('ENVIRONMENT_REJECTED');
}

function readOnlyGit(repository, environment) {
  // Installed Git and local repository metadata are trusted inputs. Suppress
  // global/system config, external ignore/attribute files, hooks and fsmonitor.
  // This is not protection against a hostile concurrently replaced Git runtime.
  // These three OS process-launch values are the only environment values read.
  const nullFile = process.platform === 'win32' ? 'NUL' : '/dev/null';
  const gitEnv = {
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_SYSTEM: nullFile, GIT_CONFIG_GLOBAL: nullFile,
    GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', GIT_ATTR_NOSYSTEM: '1',
  };
  for (const name of ['PATH', 'SystemRoot', 'WINDIR']) {
    if (Object.hasOwn(environment, name)) gitEnv[name] = environment[name];
  }
  const run = (args, allowedStatuses = [0]) => {
    const result = spawnSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false',
      '-c', 'core.hooksPath=', '-c', 'core.untrackedCache=false', '-c', 'core.excludesFile=' + nullFile,
      '-c', 'core.attributesFile=' + nullFile, '-c', 'status.submoduleSummary=false',
      '-C', repository, ...args],
    {cwd: repository, env: gitEnv, shell: false, windowsHide: true, encoding: 'utf8', maxBuffer: 1024 * 1024});
    if (result.error || !allowedStatuses.includes(result.status)) fail('GIT_REJECTED');
    return result;
  };
  // Status may invoke configured clean filters. Reject filter/include names
  // before status; values and external include contents are not requested.
  if (run(['config', '--local', '--no-includes', '--name-only', '--get-regexp',
    '^(filter\\.|include\\.|includeif\\.)'], [0, 1]).stdout.trim()) fail('GIT_REJECTED');
  // A clean status does not bind a worktree hidden by these index flags. Inspect
  // flags/names only across the whole index; do not read file contents or filters.
  if (run(['ls-files', '-v', '-z']).stdout.split('\0').some(record => /^[a-zS] /.test(record))) {
    fail('SOURCE_INDEX_FLAGS_REJECTED');
  }
  return (action, detail) => {
    if (action === 'branch') return run(['symbolic-ref', '--quiet', '--short', 'HEAD']).stdout.trim();
    if (action === 'head') return run(['rev-parse', '--verify', 'HEAD']).stdout.trim();
    if (action === 'tracked') {
      const result = run(['ls-files', '-z', '--', ...SOURCE_FILES]);
      const files = result.stdout.split('\0').filter(Boolean);
      return files.length === SOURCE_FILES.length && SOURCE_FILES.every(file => files.includes(file));
    }
    if (action === 'dirty') return run(['status', '--porcelain=v1', '--untracked-files=all', '--ignored=no',
      '--ignore-submodules=all']).stdout.length !== 0;
    if (action === 'ignored') {
      // detail is produced by the strict output-path validator, never raw input.
      return run(['check-ignore', '--quiet', '--no-index', '--', detail], [0, 1]).status === 0;
    }
    fail('GIT_REJECTED');
  };
}

function lstatIfPresent(file) {
  try { return fs.lstatSync(file); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function validateRepository(repository) {
  if (typeof repository !== 'string' || !path.isAbsolute(repository) || repository !== path.resolve(repository)) fail('SOURCE_UNSAFE');
  const stat = fs.lstatSync(repository);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync.native(repository) !== repository) fail('SOURCE_UNSAFE');
}
function assertDirectory(parent, component, code) {
  const names = fs.readdirSync(parent);
  const matches = names.filter(name => name.toLowerCase() === component.toLowerCase());
  if (matches.length > 1 || (matches.length === 1 && matches[0] !== component)) fail(code);
  const file = path.join(parent, component);
  const stat = lstatIfPresent(file);
  if (!stat) return null;
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync.native(file) !== file) fail(code);
  return file;
}

function inspectOutputPath(repository, outputRoot) {
  try {
    validateRepository(repository);
    if (typeof outputRoot !== 'string' || !path.isAbsolute(outputRoot) || outputRoot !== path.resolve(outputRoot)) fail('OUTPUT_PATH_REJECTED');
    const token = path.basename(outputRoot);
    const expected = path.join(repository, '.local-beta', 'play-candidates', token);
    if (!/^[0-9a-f]{32}$/.test(token) || outputRoot !== expected) fail('OUTPUT_PATH_REJECTED');
    let parent = repository;
    for (const component of ['.local-beta', 'play-candidates']) {
      parent = assertDirectory(parent, component, 'OUTPUT_ANCESTRY_UNSAFE');
      if (parent === null) break;
    }
    if (parent !== null) {
      // Any existing leaf (including an empty directory or dangling link) is a collision.
      if (fs.readdirSync(parent).some(name => name.toLowerCase() === token.toLowerCase()) ||
          lstatIfPresent(outputRoot)) fail('OUTPUT_EXISTS');
    }
    return path.relative(repository, outputRoot).split(path.sep).join('/');
  } catch (error) { throw new Error(safeError(error)); }
}

function readTrackedSource(repository, relative) {
  let parent = repository;
  const components = relative.split('/');
  for (const component of components.slice(0, -1)) {
    parent = assertDirectory(parent, component, 'SOURCE_UNSAFE');
    if (parent === null) fail('SOURCE_UNSAFE');
  }
  const basename = components.at(-1);
  if (!fs.readdirSync(parent).includes(basename)) fail('SOURCE_UNSAFE');
  const file = path.join(parent, basename);
  const before = fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > 1024 * 1024 ||
      fs.realpathSync.native(file) !== file) fail('SOURCE_UNSAFE');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || opened.nlink !== 1 || opened.dev !== before.dev || opened.ino !== before.ino ||
        opened.size !== before.size) fail('SOURCE_UNSAFE');
    const text = fs.readFileSync(fd, 'utf8');
    const after = fs.fstatSync(fd);
    if (after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.nlink !== 1) fail('SOURCE_UNSAFE');
    return text;
  } finally { fs.closeSync(fd); }
}
function singleMatch(text, expression) {
  const matches = [...text.matchAll(expression)];
  if (matches.length !== 1) fail('SOURCE_CONTRACT_REJECTED');
  return matches[0][1];
}
function validateSources(sources) {
  const expo = JSON.parse(sources['app.json']).expo;
  const app = sources['src/config/appVersion.ts'];
  const gradle = sources['android/app/build.gradle'];
  const policy = JSON.parse(sources['android/play-upload-signing-policy.json']);
  if (!exactKeys(policy, ['applicationId', 'storeType', 'alias', 'certificateSha256']) ||
      policy.applicationId !== 'com.justspeak.app' || policy.storeType !== 'PKCS12' ||
      policy.alias !== 'just-speak-play-upload' ||
      policy.certificateSha256 !== 'E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0') fail('SOURCE_CONTRACT_REJECTED');
  if (JSON.parse(sources['package.json']).main !== 'index.ts' ||
      !sources['index.ts'].includes('registerRootComponent(App)')) fail('SOURCE_CONTRACT_REJECTED');
  if (expo?.version !== '1.1.9' || expo?.android?.versionCode !== 88 ||
      singleMatch(app, /^export const APP_VERSION = '([^']+)';$/gm) !== '1.1.9' ||
      singleMatch(app, /^export const ANDROID_VERSION_CODE = (\d+);$/gm) !== '88' ||
      singleMatch(gradle, /^\s*versionName "([^"]+)"\s*$/gm) !== '1.1.9' ||
      singleMatch(gradle, /^\s*versionCode (\d+)\s*$/gm) !== '88') fail('VERSION_REJECTED');
  if (expo.android.package !== 'com.justspeak.app' ||
      singleMatch(gradle, /^\s*applicationId '([^']+)'\s*$/gm) !== 'com.justspeak.app' ||
      singleMatch(gradle, /^\s*namespace '([^']+)'\s*$/gm) !== 'com.justspeak.app') fail('PACKAGE_REJECTED');
  const canary = sources['android/app/internal-play-canary.gradle'];
  for (const fragment of ["android.buildTypes.create('internalPlayRelease')", 'initWith android.buildTypes.playRelease',
    'signingConfig = unsignedPreview.get() ? null : android.signingConfigs.playUpload',
    'BILLING_REQUIRES_SIGNED_AI_ACCOUNT_CLIENT', 'INTERNAL_PLAY_CANARY_REQUIRES_ISOLATED_VARIANT',
    'VERIFICATION_CLIENT_REQUIRES_INTERNAL_TRANSFER_CANARY', 'INTERNAL_PLAY_CONSOLE_VERSION_CODE_REQUIRED']) {
    if (!canary.includes(fragment)) fail('SOURCE_CONTRACT_REJECTED');
  }
  if (!sources['android/settings.gradle'].includes('autolinkLibrariesFromCommand') ||
      !gradle.includes('autolinkLibrariesWithApp()') ||
      !sources['scripts/androidIsolatedQa.cjs'].includes('android/build/generated/autolinking') ||
      !sources['scripts/androidIsolatedQa.init.gradle'].includes("[':app:assembleDevLocal']") ||
      !sources['scripts/firebaseAndroidClientConfig.cjs'].includes("!within(path.join(root, 'android'), generatedRoot)") ||
      !sources['scripts/firebaseAndroidClientConfig.cjs'].includes(".split(path.sep).includes('build')") ||
      !sources['android/gradle.properties'].match(/^newArchEnabled=true\r?$/m) ||
      !sources['android/gradle.properties'].match(/^hermesEnabled=true\r?$/m)) fail('SOURCE_CONTRACT_REJECTED');
}

function candidateLayout(relativeRoot) {
  const app = relativeRoot + '/gradle-projects/app';
  return {
    root: relativeRoot,
    gradleUserHome: relativeRoot + '/gradle-user-home', projectCache: relativeRoot + '/gradle-project-cache',
    kotlin: relativeRoot + '/kotlin', rootBuild: relativeRoot + '/gradle-projects/root', appBuild: app,
    dependencyBuilds: relativeRoot + '/gradle-projects/dependencies/<unique-project-id>',
    firebaseResources: app + '/generated/res/veroryFirebaseClient',
    resources: app + '/generated/res', codegen: app + '/generated/source/codegen',
    autolinking: relativeRoot + '/gradle-projects/root/generated/autolinking',
    mergedManifest: app + '/intermediates/merged_manifests/internalPlayRelease/processInternalPlayReleaseManifest/AndroidManifest.xml',
    intermediates: app + '/intermediates', nativeApp: relativeRoot + '/native/app',
    nativeDependencies: relativeRoot + '/native/dependencies/<unique-project-id>',
    jsBundle: app + '/generated/assets/react/internalPlayRelease/index.android.bundle',
    jsResources: app + '/generated/res/react/internalPlayRelease',
    jsSourceMaps: app + '/generated/sourcemaps/react/internalPlayRelease',
    jsIntermediateSourceMaps: app + '/intermediates/sourcemaps/react/internalPlayRelease',
    metro: relativeRoot + '/metro-cache', temporaryFiles: relativeRoot + '/tmp',
    aab: app + '/outputs/bundle/internalPlayRelease/app-internalPlayRelease.aab',
    identity: relativeRoot + '/evidence/identity.json', log: relativeRoot + '/evidence/gradle-redacted.log',
  };
}

function runPreflight(options, dependencies = {}) {
  try {
    validateOptions(options);
    const environment = dependencies.environment || process.env;
    validateEnvironmentNames(environment);
    const repository = dependencies.repository || path.resolve(__dirname, '..');
    validateRepository(repository);
    const git = dependencies.git || readOnlyGit(repository, environment);
    if (git('branch') !== APPROVED_BRANCH) fail('SOURCE_BRANCH_REJECTED');
    if (git('head') !== options.sourceSha) fail('SOURCE_SHA_REJECTED');
    if (git('tracked', SOURCE_FILES) !== true) fail('SOURCE_UNTRACKED');
    if (git('dirty') !== false) fail('SOURCE_DIRTY');
    const sources = Object.fromEntries(SOURCE_FILES.map(file => [file, readTrackedSource(repository, file)]));
    validateSources(sources);
    const relativeOutput = inspectOutputPath(repository, options.outputRoot);
    if (git('ignored', relativeOutput) !== true) fail('OUTPUT_NOT_IGNORED');
    // Recheck observations. This reduces accidental races, but is not a lease.
    if (git('head') !== options.sourceSha || git('dirty') !== false) fail('SOURCE_DIRTY');
    inspectOutputPath(repository, options.outputRoot);
    return {
      schemaVersion: 1, mode: 'STATIC_PREFLIGHT_ONLY', staticPreflight: 'CHECKED',
      sourceSha: options.sourceSha, branch: APPROVED_BRANCH, versionName: '1.1.9', versionCode: 88,
      applicationId: 'com.justspeak.app', variant: 'internalPlayRelease', abi: 'arm64-v8a',
      sixSelectors: {variant: 'internalPlayRelease', ...Object.fromEntries(REQUIRED_FLAGS.map(flag => [flag, true]))},
      taskIntent: ':app:bundleInternalPlayRelease',
      sourcePolicy: 'APPROVED_PUBLIC_CONSTANTS_CHECKED',
      output: {observedAbsent: true, ignored: true, reserved: false, created: false,
        routingApplied: false, layoutStatus: 'PROPOSED_ONLY_NOT_EXECUTABLE', paths: candidateLayout(relativeOutput)},
      nativeIsolation: 'BLOCKED_NATIVE_ISOLATION', signingWrapper: 'NO_GO_SIGNING_WRAPPER',
      isolationBlockers: ['RN_SETTINGS_AUTOLINKING_FIXED_BEFORE_PROJECT_REDIRECTION',
        'NATIVE_DEPENDENCY_CODEGEN_FIXED_BUILD_PATH', 'ALL_PROJECT_NATIVE_AND_CACHE_ROUTING_UNPROVEN',
        'FIREBASE_RESOURCE_GENERATOR_REQUIRES_EXISTING_ANDROID_BUILD_PATH_CONTRACT'],
      fixedSharedPaths: ['android/build/generated/autolinking',
        'node_modules/<autolinked-module>/android/build/generated/source/codegen/jni',
        'node_modules/<autolinked-module>/android/.cxx'],
      verification: {signing: 'NOT_VERIFIED', uploadFingerprint: 'NOT_VERIFIED',
        firebase: 'NOT_VERIFIED', googleAuthentication: 'NOT_VERIFIED', nativeIsolation: 'NOT_VERIFIED',
        playVersionAvailability: 'NOT_VERIFIED', playBilling: 'NOT_VERIFIED'},
      playObservation: {date: '2026-10-31', highestObservedVersionCode: 87,
        candidateCodeUnusedAtObservationOnly: true, queriedThisRun: false, reserved: false},
      buildAllowed: false, signedBuildReady: false, outputReservation: false,
      secretsAccessed: false, gradleInvoked: false, networkRequested: false,
      SIGNED_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false,
    };
  } catch (error) { throw new Error(safeError(error)); }
}

function main(args) {
  try {
    const result = runPreflight(parseArgs(args));
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    return 0;
  } catch (error) {
    process.stdout.write(JSON.stringify({mode: 'STATIC_PREFLIGHT_ONLY', error: safeError(error),
      buildAllowed: false, outputReservation: false, signingWrapper: 'NO_GO_SIGNING_WRAPPER',
      SIGNED_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false}) + '\n');
    return 1;
  }
}
if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = {parseArgs, runPreflight, inspectOutputPath, candidateLayout, validateEnvironmentNames,
  safeError, APPROVED_BRANCH, REQUIRED_FLAGS, SOURCE_FILES};
