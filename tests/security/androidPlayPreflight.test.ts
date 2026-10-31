import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';

const preflight = require('../../scripts/androidPlayPreflight.cjs');
const requiredFlags: string[] = preflight.REQUIRED_FLAGS;
const actualRepository = path.resolve(__dirname, '../..');
const sourceSha = '0123456789abcdef0123456789abcdef01234567';
const branch = 'codex/isolated-learning-transfer';
let evidenceRoot: string;
let serial = 0;
const evidence: any[] = [];
const hash = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');

beforeAll(() => {
  evidenceRoot = fs.mkdtempSync(path.join(actualRepository, 'artifacts/task-012-preflight-tests-'));
});
afterAll(() => {
  fs.writeFileSync(path.join(evidenceRoot, 'sentinel-evidence.json'), JSON.stringify({
    schema: 1, scope: 'synthetic-only', actualSigning: false, actualGradle: false,
    cases: evidence,
  }, null, 2) + '\n', {flag: 'wx'});
});

function fixture() {
  const repository = path.join(evidenceRoot, 'repository-' + (++serial));
  fs.mkdirSync(repository);
  for (const name of preflight.SOURCE_FILES) {
    const destination = path.join(repository, name);
    fs.mkdirSync(path.dirname(destination), {recursive: true});
    fs.writeFileSync(destination, fs.readFileSync(path.join(actualRepository, name)), {flag: 'wx'});
  }
  const outputRoot = path.join(repository, '.local-beta/play-candidates', randomBytes(16).toString('hex'));
  const options: any = {
    sourceSha, outputRoot, variant: 'internalPlayRelease', abi: 'arm64-v8a',
    versionName: '1.1.9', versionCode: 88, packageName: 'com.justspeak.app',
    flags: Object.fromEntries(preflight.REQUIRED_FLAGS.map((name: string) => [name, true])),
  };
  const git = jest.fn((action: string): string | boolean => {
    if (action === 'branch') return branch;
    if (action === 'head') return sourceSha;
    if (action === 'tracked' || action === 'ignored') return true;
    if (action === 'dirty') return false;
    throw new Error('UNEXPECTED_SYNTHETIC_GIT_OPERATION');
  });
  return {repository, options, git, run: () => preflight.runPreflight(options, {repository, git, environment: {}})};
}

function snapshot(root: string): any {
  const result: any = {};
  function walk(folder: string) {
    for (const name of fs.readdirSync(folder).sort()) {
      const file = path.join(folder, name);
      const stat = fs.lstatSync(file);
      const relative = path.relative(root, file).replaceAll('\\', '/');
      if (stat.isSymbolicLink()) result[relative] = {link: true, mtimeMs: stat.mtimeMs};
      else if (stat.isDirectory()) walk(file);
      else result[relative] = {sha256: hash(fs.readFileSync(file)), bytes: stat.size, mtimeMs: stat.mtimeMs};
    }
  }
  walk(root);
  return result;
}

function rejectedUnchanged(label: string, item: ReturnType<typeof fixture>, expected?: string) {
  const before = snapshot(item.repository);
  let message = '';
  try { item.run(); } catch (error) { message = (error as Error).message; }
  expect(message).toMatch(/^PLAY_PREFLIGHT_[A-Z_]+$/);
  if (expected) expect(message).toBe(expected);
  const after = snapshot(item.repository);
  expect(after).toEqual(before);
  evidence.push({label, rejection: message, unchanged: true, before, after});
}

test('static preparation is nonmutating and never authorizes, reserves, builds, signs or verifies external inputs', () => {
  const item = fixture();
  const before = snapshot(item.repository);
  const result = item.run();
  expect(result).toMatchObject({buildAllowed: false, nativeIsolation: 'BLOCKED_NATIVE_ISOLATION',
    signingWrapper: 'NO_GO_SIGNING_WRAPPER'});
  expect(fs.existsSync(item.options.outputRoot)).toBe(false);
  expect(snapshot(item.repository)).toEqual(before);
  const encoded = JSON.stringify(result);
  expect(encoded).toContain('NOT_VERIFIED');
  expect(encoded).not.toContain(item.repository);
  evidence.push({label: 'valid-static-preparation', unchanged: true, before, after: snapshot(item.repository), result});
});

test.each(['variant', ...preflight.REQUIRED_FLAGS])('each of the six selectors is mandatory: %s', (selector: string) => {
  const item = fixture();
  if (selector === 'variant') delete item.options.variant;
  else delete item.options.flags[selector];
  rejectedUnchanged('selector-missing-' + selector, item);
});

test.each(requiredFlags)('enabled %s cannot be false or truthy text', (flag: string) => {
  const item = fixture();
  for (const value of [false, 'true', 1, null]) {
    item.options.flags[flag] = value;
    rejectedUnchanged('selector-malformed-' + flag + '-' + String(value), item);
  }
});

test.each([
  ['variant', 'devLocal'], ['variant', 'playRelease'], ['variant', 'debug'],
  ['variant', ':app:bundleInternalPlayRelease'], ['packageName', 'com.justspeak.app.dev'],
  ['packageName', 'org.unapproved.app'], ['versionName', '1.1.8'], ['versionName', '1.1.9.internal-play.canary'],
  ['versionCode', 87], ['versionCode', 89], ['versionCode', '88'],
  ['abi', 'arm64-v8a,x86_64'], ['abi', 'x86_64'], ['abi', ''],
  ['sourceSha', '0123456'], ['sourceSha', ''], ['sourceSha', ' '],
  ['sourceSha', 'A'.repeat(40)], ['sourceSha', 'f'.repeat(40)],
])('rejects incompatible %s %s without mutation', (name, value) => {
  const item = fixture();
  item.options[name] = value;
  rejectedUnchanged('contract-' + name + '-' + String(value), item);
});

test.each(['unsignedPreview', 'debug', 'localFastDevelopment', 'skipSigning', 'sign', 'reserve',
  'firebaseConfigFile', 'keystorePath', 'credentialPath', 'nativeBuildStagingDirectory', 'gradleArguments',
  'playVersionConflict', 'playHighestVersionCode', 'playVersionAvailable', 'releaseApproved'])
('unknown input %s cannot widen the static contract', (name: string) => {
  const item = fixture();
  item.options[name] = 'SYNTHETIC_MUST_NOT_BE_READ';
  rejectedUnchanged('unknown-option-' + name, item);
});

test.each(['unsignedPreview', 'debug', 'localFastDevelopment', 'production', 'release'])
('extra flag %s cannot mix a different build contract', (name: string) => {
  const item = fixture();
  item.options.flags[name] = true;
  rejectedUnchanged('unknown-flag-' + name, item);
});

test.each([
  ['branch', 'main'], ['branch', ''], ['head', 'f'.repeat(40)], ['tracked', false],
  ['dirty', true], ['ignored', false],
])('rejects source provenance when %s is %s', (action, value) => {
  const item = fixture();
  const original = item.git.getMockImplementation()!;
  item.git.mockImplementation((name: string) => name === action ? value : original(name));
  rejectedUnchanged('provenance-' + action, item);
});

test('unexpected provenance errors cannot disclose repository paths or arbitrary diagnostics', () => {
  const item = fixture();
  item.git.mockImplementation(() => { throw new Error('SYNTHETIC_PRIVATE_DIAGNOSTIC_MUST_NOT_ESCAPE'); });
  rejectedUnchanged('sanitized-git-failure', item);
});

test.each([
  ['app.json', '"version": "1.1.9"', '"version": "1.1.8"'],
  ['app.json', '"versionCode": 88', '"versionCode": 87'],
  ['app.json', '"package": "com.justspeak.app"', '"package": "com.justspeak.app.dev"'],
  ['src/config/appVersion.ts', "APP_VERSION = '1.1.9'", "APP_VERSION = '1.1.8'"],
  ['src/config/appVersion.ts', 'ANDROID_VERSION_CODE = 88', 'ANDROID_VERSION_CODE = 87'],
  ['android/app/build.gradle', 'versionCode 88', 'versionCode 87'],
  ['android/app/build.gradle', 'versionName "1.1.9"', 'versionName "1.1.8"'],
  ['android/app/build.gradle', "applicationId 'com.justspeak.app'", "applicationId 'com.justspeak.app.dev'"],
])('repository metadata drift rejects %s %s', (file, beforeText, afterText) => {
  const item = fixture();
  const target = path.join(item.repository, file);
  const source = fs.readFileSync(target, 'utf8');
  expect(source).toContain(beforeText);
  fs.writeFileSync(target, source.replace(beforeText, afterText));
  rejectedUnchanged('metadata-' + file + '-' + beforeText, item);
});

test.each(['', ' ', '.', '..', '../outside', 'relative-output', 'C:relative-output',
  '\\\\outside-server\\share\\candidate', 'file:///candidate', 'https://example.invalid/candidate'])
('unsafe path syntax rejects without external probing: %s', (value: string) => {
  const item = fixture();
  item.options.outputRoot = value;
  rejectedUnchanged('path-syntax-' + value, item);
});

test.each(['traversal', 'relative', 'case', 'shared-android-build', 'shared-codegen', 'outside',
  'trailing-separator', 'short-name', 'ads', 'missing-unique-id'])
('rejects noncanonical or shared output %s', (label: string) => {
  const item = fixture();
  const id = path.basename(item.options.outputRoot);
  const values: Record<string, string> = {
    traversal: path.join(item.repository, '.local-beta') + path.sep + '..' + path.sep + '.local-beta' + path.sep + 'play-candidates' + path.sep + id,
    relative: path.relative(process.cwd(), item.options.outputRoot),
    case: item.options.outputRoot.replace('play-candidates', 'PLAY-CANDIDATES'),
    'shared-android-build': path.join(item.repository, 'android/app/build'),
    'shared-codegen': path.join(item.repository, 'node_modules/react-native-safe-area-context/android/build/generated/source/codegen'),
    outside: path.join(path.dirname(item.repository), 'third-party', id),
    'trailing-separator': item.options.outputRoot + path.sep,
    'short-name': path.join(item.repository, '.local-beta/PLAY-C~1', id),
    ads: item.options.outputRoot + ':alternate',
    'missing-unique-id': path.join(item.repository, '.local-beta/play-candidates'),
  };
  item.options.outputRoot = values[label];
  rejectedUnchanged('path-' + label, item);
});

test.each(['empty-directory', 'aab', 'identity', 'log', 'intermediate', 'snapshot', 'cache', 'codegen'])
('existing output %s is rejected before touching any sentinel', (kind: string) => {
  const item = fixture();
  const relative: Record<string, string> = {
    aab: 'app/outputs/bundle/internalPlayRelease/app-internalPlayRelease.aab',
    identity: 'identity.json', log: 'gradle-redacted.log',
    intermediate: 'app/intermediates/merged_manifests/internalPlayRelease/AndroidManifest.xml',
    snapshot: 'preserved/snapshot.marker', cache: 'gradle-user-home/caches/sentinel',
    codegen: 'libraries/safe-area/generated/source/codegen/jni/CMakeLists.txt',
  };
  fs.mkdirSync(item.options.outputRoot, {recursive: true});
  if (kind !== 'empty-directory') {
    const file = path.join(item.options.outputRoot, relative[kind]);
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, 'SYNTHETIC_PRESERVED_' + kind, {flag: 'wx'});
  }
  rejectedUnchanged('existing-' + kind, item);
});

test('existing regular-file root and hard-linked root preserve both sentinel identities', () => {
  const item = fixture();
  fs.mkdirSync(path.dirname(item.options.outputRoot), {recursive: true});
  const sentinel = path.join(item.repository, 'synthetic-sentinel.bin');
  fs.writeFileSync(sentinel, 'SYNTHETIC_HARDLINK_SENTINEL', {flag: 'wx'});
  fs.linkSync(sentinel, item.options.outputRoot);
  expect(fs.statSync(item.options.outputRoot).nlink).toBeGreaterThan(1);
  rejectedUnchanged('hardlinked-root', item);
});

test.each([false, true])('file symlink output, dangling=%s, rejects without dereferencing its target', (dangling: boolean) => {
  const item = fixture();
  fs.mkdirSync(path.dirname(item.options.outputRoot), {recursive: true});
  const target = path.join(item.repository, 'synthetic-symlink-target.txt');
  if (!dangling) fs.writeFileSync(target, 'SYNTHETIC_SYMLINK_SENTINEL', {flag: 'wx'});
  fs.symlinkSync(target, item.options.outputRoot, 'file');
  expect(fs.lstatSync(item.options.outputRoot).isSymbolicLink()).toBe(true);
  rejectedUnchanged(dangling ? 'dangling-symlink-root' : 'symlink-root', item);
});

test('a Windows case alias of an existing parent cannot pass canonical output checks', () => {
  const item = fixture();
  fs.mkdirSync(path.join(item.repository, '.local-beta/PLAY-CANDIDATES'), {recursive: true});
  rejectedUnchanged('existing-case-alias-parent', item);
});

test('junction candidate and junction ancestor reject without following synthetic targets', () => {
  for (const ancestor of [false, true]) {
    const item = fixture();
    const destination = path.join(item.repository, 'synthetic-junction-target');
    fs.mkdirSync(destination);
    fs.writeFileSync(path.join(destination, 'preserved.txt'), 'SYNTHETIC_JUNCTION_SENTINEL', {flag: 'wx'});
    const junction = ancestor ? path.join(item.repository, '.local-beta') : item.options.outputRoot;
    fs.mkdirSync(path.dirname(junction), {recursive: true});
    fs.symlinkSync(destination, junction, 'junction');
    expect(fs.lstatSync(junction).isSymbolicLink()).toBe(true);
    rejectedUnchanged(ancestor ? 'junction-ancestor' : 'junction-root', item);
  }
});

test('source hard link is refused before reading a possibly aliased repository input', () => {
  const item = fixture();
  const original = path.join(item.repository, 'app.json');
  const duplicate = path.join(item.repository, 'synthetic-linked-app.json');
  fs.linkSync(original, duplicate);
  rejectedUnchanged('hardlinked-source', item);
});

test('source file symlink rejects before dereferencing a substituted tracked file', () => {
  const item = fixture();
  const original = path.join(item.repository, 'app.json');
  const target = path.join(item.repository, 'synthetic-preserved-app.json');
  fs.renameSync(original, target);
  fs.symlinkSync(target, original, 'file');
  rejectedUnchanged('symlink-source', item);
});

test('source junction cannot redirect tracked text input outside its approved synthetic location', () => {
  const item = fixture();
  const original = path.join(item.repository, 'src');
  const alternate = path.join(item.repository, 'synthetic-source');
  fs.renameSync(original, alternate);
  fs.symlinkSync(alternate, original, 'junction');
  rejectedUnchanged('junction-source', item);
});

test('missing repository input rejects rather than accepting defaults or probing alternate locations', () => {
  const item = fixture();
  const source = path.join(item.repository, 'app.json');
  fs.renameSync(source, path.join(item.repository, 'synthetic-preserved-app.json'));
  rejectedUnchanged('missing-required-source', item);
});

test('two simultaneous static observers never reserve the same proposed build root', async () => {
  const item = fixture();
  const before = snapshot(item.repository);
  const results = await Promise.all([Promise.resolve().then(item.run), Promise.resolve().then(item.run)]);
  for (const result of results) {
    expect(result.buildAllowed).toBe(false);
    expect(result.output.reserved).toBe(false);
    expect(result.outputReservation).toBe(false);
  }
  expect(fs.existsSync(item.options.outputRoot)).toBe(false);
  expect(snapshot(item.repository)).toEqual(before);
  item.options.reserve = true;
  rejectedUnchanged('concurrent-reservation-is-not-supported', item);
  evidence.push({label: 'same-root-static-observers', observations: 2, grantedReservations: 0, buildAllowed: false, unchanged: true});
});

test.each(['--build', '--sign', '--verify-config', '--reserve', '--unsigned-preview', '--debug',
  '--firebase-config-file', '--keystore-path', '--credential-path', '--gradle-args', '--play-version-conflict'])
('CLI rejects %s before reading sources or external inputs', (argument: string) => {
  expect(() => preflight.parseArgs([argument, 'SYNTHETIC_MUST_NOT_BE_READ'])).toThrow(/^PLAY_PREFLIGHT_[A-Z_]+$/);
});

test('standalone CLI sanitizes malformed arguments without exposing arbitrary paths or contents', () => {
  const marker = 'SYNTHETIC_PRIVATE_INPUT_NEVER_ECHO';
  const result = spawnSync(process.execPath, [path.join(actualRepository, 'scripts/androidPlayPreflight.cjs'), '--keystore-path', marker], {
    cwd: actualRepository, encoding: 'utf8', env: {SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, NODE_ENV: 'test'}, windowsHide: true,
  });
  expect(result.status).toBe(1);
  expect(result.stdout + result.stderr).not.toContain(marker);
  expect(result.stderr).toBe('');
  expect(JSON.parse(result.stdout)).toMatchObject({error: expect.stringMatching(/^PLAY_PREFLIGHT_[A-Z_]+$/),
    buildAllowed: false, SIGNED_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false});
});

test.each(['PLAY_UPLOAD_SIGNING_STORE_PASSWORD', 'DKSOFT_SIGNING_STORE_PASSWORD',
  'ORG_GRADLE_PROJECT_veroryFirebaseConfigFile', 'EXPO_PUBLIC_ENDPOINT', 'VERORY_PRODUCTION',
  'FIREBASE_CONFIG', 'GOOGLE_APPLICATION_CREDENTIALS', 'NODE_OPTIONS', 'NODE_PATH', 'GRADLE_OPTS',
  'GRADLE_USER_HOME', 'JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS', 'JDK_JAVA_OPTIONS',
  'EXPO_USE_COMMUNITY_AUTOLINKING', 'node_options'])
('implicit environment %s is rejected by name without accessing its value', (name: string) => {
  let reads = 0;
  const environment = Object.defineProperty({}, name, {enumerable: true, get() {
    reads += 1;
    throw new Error('SYNTHETIC_SECRET_GETTER_MUST_NEVER_EXECUTE');
  }});
  expect(() => preflight.validateEnvironmentNames(environment)).toThrow('PLAY_PREFLIGHT_ENVIRONMENT_REJECTED');
  expect(reads).toBe(0);
});

test('source-only preflight executes with filesystem read capabilities and no process, network or secret capabilities', () => {
  const item = fixture();
  const before = snapshot(item.repository);
  const calls: string[] = [];
  const readonlyMethods = new Set(['lstatSync', 'readdirSync', 'openSync', 'fstatSync', 'readFileSync', 'closeSync']);
  const approvedFiles = new Set(preflight.SOURCE_FILES.map((name: string) => path.join(item.repository, name)));
  const readonlyFs = new Proxy({}, {get(_target, key) {
    const name = String(key);
    if (name === 'constants') return fs.constants;
    if (name === 'realpathSync') return {native(file: string) {
      expect(file === item.repository || file.startsWith(item.repository + path.sep)).toBe(true);
      calls.push('realpath');
      return fs.realpathSync.native(file);
    }};
    if (!readonlyMethods.has(name)) throw new Error('UNAPPROVED_FILESYSTEM_CAPABILITY_' + name);
    return (...args: any[]) => {
      calls.push(name);
      if (name === 'openSync') {
        expect(approvedFiles.has(args[0])).toBe(true);
        expect(args[1] & (fs.constants.O_RDWR | fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC)).toBe(0);
      }
      if (name === 'readFileSync') expect(typeof args[0]).toBe('number');
      if (['lstatSync', 'readdirSync', 'openSync'].includes(name)) {
        expect(args[0] === item.repository || args[0].startsWith(item.repository + path.sep)).toBe(true);
      }
      return (fs as any)[name](...args);
    };
  }});
  const processTrap = new Proxy({}, {get() {throw new Error('PROCESS_CAPABILITY_FORBIDDEN');}});
  const childTrap = {spawnSync() {throw new Error('SUBPROCESS_CAPABILITY_FORBIDDEN');}};
  const moduleFixture = {exports: {} as any};
  const requireFixture = (name: string) => {
    if (name === 'node:fs') return readonlyFs;
    if (name === 'node:path') return path;
    if (name === 'node:child_process') return childTrap;
    throw new Error('MODULE_CAPABILITY_FORBIDDEN_' + name);
  };
  const code = fs.readFileSync(path.join(actualRepository, 'scripts/androidPlayPreflight.cjs'), 'utf8');
  vm.runInNewContext(code, {module: moduleFixture, require: requireFixture,
    __dirname: path.join(item.repository, 'scripts'), process: processTrap,
    fetch() {throw new Error('NETWORK_CAPABILITY_FORBIDDEN');}}, {timeout: 2000});
  let environmentReads = 0;
  const environment = Object.defineProperty({}, 'SYNTHETIC_UNRELATED_SECRET', {enumerable: true, get() {
    environmentReads += 1; throw new Error('SECRET_GETTER_FORBIDDEN');
  }});
  const result = moduleFixture.exports.runPreflight(item.options, {repository: item.repository, git: item.git, environment});
  expect(result).toMatchObject({secretsAccessed: false, gradleInvoked: false, networkRequested: false, buildAllowed: false});
  expect(environmentReads).toBe(0);
  expect(item.git.mock.calls.every(([action]) => ['branch', 'head', 'tracked', 'dirty', 'ignored'].includes(action))).toBe(true);
  expect(calls.filter(name => name === 'openSync')).toHaveLength(preflight.SOURCE_FILES.length);
  expect(snapshot(item.repository)).toEqual(before);
  evidence.push({label: 'capability-constrained-preflight', filesystemCalls: calls, environmentValueReads: 0,
    subprocesses: 0, networkCapabilities: 0, unchanged: true});
});

test('strict CLI parses one coherent request and rejects duplicates, whitespace, omitted values and mixed modes', () => {
  const item = fixture();
  const args = ['--source-sha', sourceSha, '--output-root', item.options.outputRoot,
    '--variant', 'internalPlayRelease', '--abi', 'arm64-v8a', '--version-name', '1.1.9',
    '--version-code', '88', '--package', 'com.justspeak.app', '--internal-play-canary',
    '--transfer-workspace', '--account-verification-client', '--account-ai-verification', '--account-billing'];
  expect(preflight.parseArgs(args)).toEqual(item.options);
  for (const invalid of [args.concat('--account-billing'), args.concat('--source-sha', sourceSha),
    args.concat('--sign'), ['--output-root'], args.map(value => value === '88' ? ' 88' : value),
    args.map(value => value === '88' ? '088' : value), args.map(value => value === '88' ? '88.0' : value)]) {
    expect(() => preflight.parseArgs(invalid)).toThrow(/^PLAY_PREFLIGHT_[A-Z_]+$/);
  }
});

test('Play 88 conflict notice cannot be accepted as availability approval or a signing override', () => {
  const item = fixture();
  expect(item.run().playObservation).toMatchObject({date: '2026-10-31', highestObservedVersionCode: 87,
    candidateCodeUnusedAtObservationOnly: true, queriedThisRun: false, reserved: false});
  expect(item.run().verification.playVersionAvailability).toBe('NOT_VERIFIED');
  item.options.playVersionConflict = true;
  rejectedUnchanged('explicit-play-88-conflict-notice', item);
});

test.each(['head', 'dirty'])('recheck catches a concurrent source %s change before reporting static preparation', (action: string) => {
  const item = fixture();
  const original = item.git.getMockImplementation()!;
  let calls = 0;
  item.git.mockImplementation((name: string) => {
    if (name === action && ++calls === 2) return action === 'head' ? 'f'.repeat(40) : true;
    return original(name);
  });
  rejectedUnchanged('source-recheck-' + action, item);
});

test('recheck rejects a competing synthetic output created after the absent-path observation', () => {
  const item = fixture();
  const original = item.git.getMockImplementation()!;
  let occupiedSnapshot: any;
  item.git.mockImplementation((name: string) => {
    if (name === 'ignored') {
      fs.mkdirSync(item.options.outputRoot, {recursive: true});
      fs.writeFileSync(path.join(item.options.outputRoot, 'competing-builder-sentinel'), 'SYNTHETIC_OTHER_WRITER', {flag: 'wx'});
      occupiedSnapshot = snapshot(item.repository);
    }
    return original(name);
  });
  expect(item.run).toThrow('PLAY_PREFLIGHT_OUTPUT_EXISTS');
  expect(snapshot(item.repository)).toEqual(occupiedSnapshot);
  evidence.push({label: 'competing-synthetic-output-recheck', rejection: 'PLAY_PREFLIGHT_OUTPUT_EXISTS',
    unchangedAfterCompetingWriter: true, before: occupiedSnapshot, after: snapshot(item.repository)});
});
