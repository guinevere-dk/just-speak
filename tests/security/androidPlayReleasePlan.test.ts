import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const preflight = require('../../scripts/androidPlayPreflight.cjs');
const planner = require('../../scripts/androidPlayReleasePlan.cjs');
const repositoryRoot = path.resolve(__dirname, '../..');
const sha = '0123456789abcdef0123456789abcdef01234567';

function fixture() {
  const repository = fs.mkdtempSync(path.join(repositoryRoot, 'artifacts/task-019-plan-'));
  for (const file of preflight.SOURCE_FILES) {
    const target = path.join(repository, file);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.copyFileSync(path.join(repositoryRoot, file), target, fs.constants.COPYFILE_EXCL);
  }
  const options: any = {sourceSha: sha, outputRoot: path.join(repository, '.local-beta/play-candidates', 'a'.repeat(32)),
    variant: 'internalPlayRelease', abi: 'arm64-v8a', versionName: '1.1.9', versionCode: 88,
    packageName: 'com.justspeak.app', flags: Object.fromEntries(preflight.REQUIRED_FLAGS.map((key: string) => [key, true]))};
  const dependencies = {repository, environment: {}, git: (action: string) => {
    if (action === 'head') return sha;
    if (action === 'branch') return preflight.APPROVED_BRANCH;
    if (action === 'dirty') return false;
    if (action === 'tracked' || action === 'ignored') return true;
    throw new Error('UNEXPECTED_GIT_CALL');
  }};
  return {repository, options, dependencies, run: () => planner.plan(options, dependencies)};
}

test('composes the real Preflight and only calculates release paths, without external IO or execution capabilities', () => {
  const f = fixture();
  // The composition module receives no filesystem, process, network or launcher.
  const moduleFixture = {exports: {} as any};
  const code = fs.readFileSync(path.join(repositoryRoot, 'scripts/androidPlayReleasePlan.cjs'), 'utf8');
  const requireFixture = (name: string) => {
    if (name === 'node:path') return path;
    if (name === './androidPlayPreflight.cjs') return preflight;
    throw new Error('FORBIDDEN_CAPABILITY');
  };
  vm.runInNewContext(code, {module: moduleFixture, require: requireFixture}, {timeout: 2000});
  const spies = ['lstatSync', 'readdirSync', 'openSync'].map(name => {
    const original = (fs as any)[name];
    return jest.spyOn(fs as any, name).mockImplementation((...args: any[]) => {
      expect(args[0] === f.repository || args[0].startsWith(f.repository + path.sep)).toBe(true);
      return original(...args);
    });
  });
  let result: any;
  try { result = moduleFixture.exports.plan(f.options, f.dependencies); }
  finally { spies.forEach(spy => spy.mockRestore()); }
  expect(result).toMatchObject({status: 'PLAN_READY_PENDING_OWNER_APPROVAL', sourceSha: sha,
    taskIntent: ':app:bundleInternalPlayRelease', buildAllowed: false, signedBuildReady: false,
    signingWrapper: 'NO_GO_SIGNING_WRAPPER', secretsAccessed: false, gradleInvoked: false, networkRequested: false,
    SIGNED_PLAY_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false});
  expect(result.candidate.root).toBe('C:\\b\\p' + 'a'.repeat(32));
  expect(result.candidate.existence).toBe('NOT_VERIFIED');
  expect(Object.values(result.candidate.paths).every(p => String(p).startsWith(result.candidate.root))).toBe(true);
  expect(result.candidate.paths.aab).toContain('internalPlayRelease\\app-internalPlayRelease.aab');
  expect(result.publicGradleProperties.veroryInternalPlayAccountBilling).toBe('true');
  expect(fs.existsSync(f.options.outputRoot)).toBe(false);
  expect(JSON.stringify(result)).not.toContain(f.repository);
});

test('delegates SHA, flags, package, version, ABI and mixed variant drift rejection', () => {
  const f = fixture();
  for (const change of [{sourceSha: 'b'.repeat(40)}, {packageName: 'com.justspeak.app.dev'},
    {versionCode: 89}, {versionName: '1.1.9.preview'}, {abi: 'x86_64'},
    {variant: 'debug'}, {variant: 'devLocal'}, {variant: 'internalPlayRelease debug'},
    {flags: {...f.options.flags, accountBilling: false}}, {flags: {...f.options.flags, unsignedPreview: true}}]) {
    expect(() => planner.plan({...f.options, ...change}, f.dependencies)).toThrow(/^PLAY_PREFLIGHT_/);
  }
  const app = path.join(f.repository, 'app.json');
  fs.writeFileSync(app, fs.readFileSync(app, 'utf8').replace('"versionCode": 88', '"versionCode": 89'));
  expect(f.run).toThrow('PLAY_PREFLIGHT_VERSION_REJECTED');
});

test('forbidden input names and environment names reject without evaluating secret values', () => {
  const f = fixture();
  for (const key of ['keystorePath', 'credentialPath', 'firebaseConfigFile', 'execute', 'candidateRoot', 'unsignedPreview']) {
    const options = Object.defineProperty({...f.options}, key, {enumerable: true, get() {throw new Error('SECRET_READ');}});
    expect(() => planner.plan(options, f.dependencies)).toThrow('PLAY_PREFLIGHT_ARGUMENT_REJECTED');
    expect(() => preflight.parseArgs(['--' + key, 'SYNTHETIC'])).toThrow('PLAY_PREFLIGHT_ARGUMENT_REJECTED');
  }
  const environment = Object.defineProperty({}, 'PLAY_UPLOAD_SIGNING_STORE_PASSWORD', {
    enumerable: true, get() {throw new Error('SECRET_READ');}});
  expect(() => planner.plan(f.options, {...f.dependencies, environment})).toThrow('PLAY_PREFLIGHT_ENVIRONMENT_REJECTED');
});

test('repository evidence-slot collision, relative paths and junctions reject; external root safety remains untested', () => {
  const f = fixture();
  expect(() => planner.plan({...f.options, outputRoot: '../outside'}, f.dependencies)).toThrow('PLAY_PREFLIGHT_OUTPUT_PATH_REJECTED');
  fs.mkdirSync(f.options.outputRoot, {recursive: true});
  const sentinel = path.join(f.options.outputRoot, 'sentinel.txt');
  fs.writeFileSync(sentinel, 'SYNTHETIC_EXISTING_OUTPUT');
  expect(f.run).toThrow('PLAY_PREFLIGHT_OUTPUT_EXISTS');
  expect(fs.readFileSync(sentinel, 'utf8')).toBe('SYNTHETIC_EXISTING_OUTPUT');
  const linkFixture = fixture();
  const target = path.join(linkFixture.repository, 'synthetic-target');
  fs.mkdirSync(target);
  fs.symlinkSync(target, path.join(linkFixture.repository, '.local-beta'), 'junction');
  expect(linkFixture.run).toThrow('PLAY_PREFLIGHT_OUTPUT_ANCESTRY_UNSAFE');
});

test('hardlinked public source rejects before planning and leaves both fixture names intact', () => {
  const f = fixture();
  const source = path.join(f.repository, 'app.json');
  const alias = path.join(f.repository, 'synthetic-alias.json');
  fs.linkSync(source, alias);
  expect(f.run).toThrow('PLAY_PREFLIGHT_SOURCE_UNSAFE');
  expect(fs.readFileSync(alias)).toEqual(fs.readFileSync(source));
});
