import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {createHash} from 'crypto';
import {spawnSync} from 'child_process';
const {safeEnvironment, checkAutolinkingCache, closedFlags} = require('../../scripts/androidIsolatedQa.cjs');
const {writeClientResources} = require('../../scripts/firebaseAndroidClientConfig.cjs');
let repositoryRoot: string;
beforeEach(() => { repositoryRoot = mkdtempSync(join(tmpdir(), 'isolated-qa-test-')); });
afterEach(() => rmSync(repositoryRoot, {recursive: true, force: true}));

test('native child receives toolchain only, excluding implicit credentials, dotenv and Gradle/Node injection', () => {
  const env = safeEnvironment({Path: 'toolchain', JAVA_HOME: 'jdk', TEMP: 'temp',
    PLAY_UPLOAD_SIGNING_STORE_FILE: 'never-read', DKSOFT_SIGNING_STORE_PASSWORD: 'never-read',
    ORG_GRADLE_PROJECT_veroryFirebaseConfigFile: 'never-read', GRADLE_OPTS: '-Dinject',
    NODE_OPTIONS: '--require=inject', EXPO_PUBLIC_ENDPOINT: 'remote', EXPO_NO_DOTENV: '0'});
  expect(env).toEqual({Path: 'toolchain', JAVA_HOME: 'jdk', TEMP: 'temp',
    EXPO_NO_DOTENV: '1', EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1'});
  expect(closedFlags).toEqual(expect.arrayContaining(['veroryInternalPlayAccountBilling',
    'veroryInternalPlayAccountVerificationClient','veroryDevelopmentAccountAuth']));
});

test.each(['--release', '--firebase-config', '--install'])('entry point rejects %s before any build or device action', arg => {
  const result = spawnSync(process.execPath, ['scripts/androidIsolatedQa.cjs', arg], {encoding:'utf8'});
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr.trim()).toBe('QA_ARGUMENT_REJECTED');
});

test('settings cache must already match source; missing, stale and invalid metadata never get rewritten', () => {
  const folder = join(repositoryRoot, 'android/build/generated/autolinking');
  mkdirSync(folder, {recursive: true});
  writeFileSync(join(repositoryRoot, 'package.json'), '{}');
  expect(() => checkAutolinkingCache(repositoryRoot)).toThrow('QA_AUTOLINKING_CACHE_NOT_CURRENT');
  const digest = createHash('sha256').update('{}').digest('hex');
  writeFileSync(join(folder, 'package.json.sha'), digest);
  writeFileSync(join(folder, 'autolinking.json'), '{}');
  expect(() => checkAutolinkingCache(repositoryRoot)).toThrow('QA_AUTOLINKING_CACHE_NOT_CURRENT');
  writeFileSync(join(folder, 'autolinking.json'), JSON.stringify({project: {android: {packageName: 'com.justspeak.app'}}}));
  expect(checkAutolinkingCache(repositoryRoot)).toMatch(/^[a-f0-9]{64}$/);
  writeFileSync(join(repositoryRoot, 'package.json'), '{"changed":true}');
  expect(() => checkAutolinkingCache(repositoryRoot)).toThrow('QA_AUTOLINKING_CACHE_NOT_CURRENT');
  expect(readFileSync(join(folder, 'package.json.sha'), 'utf8')).toBe(digest);
});

test('no-input debug succeeds in isolated Android build and writes only three disabled booleans', () => {
  const outputDirectory = join(repositoryRoot, 'android/build/task-007-test/app/generated/res/veroryFirebaseClient');
  expect(writeClientResources({repositoryRoot, outputDirectory, buildType: 'debug', developmentAuth: false,
    internalPlayCanary: false})).toEqual({configured: false, activationEnabled: false});
  const xml = readFileSync(join(outputDirectory, 'values/values.xml'), 'utf8');
  expect(xml.match(/<bool /g)).toHaveLength(3);
  expect(xml.match(/>false<\/bool>/g)).toHaveLength(3);
  expect(xml).not.toMatch(/<string|google_app_id|google_api_key|default_web_client_id|>true</);
  expect(existsSync(join(repositoryRoot, 'android/app/build'))).toBe(false);
});

test('TASK-006 artifacts output fails even without Firebase input; no policy relaxation is needed', () => {
  const outputDirectory = join(repositoryRoot, 'artifacts/task-006/app/generated/res/veroryFirebaseClient');
  expect(() => writeClientResources({repositoryRoot, outputDirectory, buildType:'debug'})).toThrow('FIREBASE_CLIENT_CONFIG_INVALID');
  expect(existsSync(outputDirectory)).toBe(false);
});

test.each([
  {developmentAuth: true, buildType:'debug'},
  {developmentAuth: true, buildType:'release'},
  {internalPlayCanary: true, buildType:'internalPlayRelease'},
])('isolated directory cannot bypass auth/release requirements: %j', options => {
  const outputDirectory = join(repositoryRoot, 'android/build/task-007-test/app/generated/res/veroryFirebaseClient');
  expect(() => writeClientResources({repositoryRoot, outputDirectory, ...options})).toThrow('FIREBASE_CLIENT_CONFIG_INVALID');
  expect(existsSync(outputDirectory)).toBe(false);
});
