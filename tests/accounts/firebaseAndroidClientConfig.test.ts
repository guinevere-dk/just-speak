import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, symlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { spawnSync } from 'child_process';
const { EXPECTED, validateClientConfig, writeClientResources } = require('../../scripts/firebaseAndroidClientConfig.cjs');

// Synthetic public client keys only. No provider, user or actual external config is read by tests.
const syntheticKey = 'AIza' + 'x'.repeat(35);
const config = () => ({ configuration_version: '1',
  project_info: { project_id: EXPECTED.projectId, project_number: EXPECTED.projectNumber },
  client: [{ client_info: { mobilesdk_app_id: EXPECTED.appId,
    android_client_info: { package_name: EXPECTED.packageName } }, api_key: [{ current_key: syntheticKey }], oauth_client: [] as object[] }] });
let root: string, repositoryRoot: string, input: string, output: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'verory-client-config-'));
  repositoryRoot = join(root, 'repo'); mkdirSync(repositoryRoot);
  input = join(root, 'external-config.json'); writeFileSync(input, JSON.stringify(config()));
  output = join(repositoryRoot, 'android/app/build/generated/res/veroryFirebaseClient/values/values.xml');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('validated external config produces Firebase resources but neither activation gate', () => {
  expect(writeClientResources({ repositoryRoot, configFile: input })).toEqual({ configured: true, activationEnabled: false });
  const xml = readFileSync(output, 'utf8');
  expect(xml).toContain(`<string name="project_id" translatable="false">${EXPECTED.projectId}</string>`);
  expect(xml).toContain(EXPECTED.appId); expect(xml).toContain(syntheticKey);
  expect(xml).toContain('<bool name="verory_auth_enabled">false</bool>');
  expect(xml).toContain('<bool name="verory_google_auth_enabled">false</bool>');
  expect(xml).not.toContain('default_web_client_id');
});
test('omitting config clears a previous build injection without leaving stale key/identifiers', () => {
  writeClientResources({ repositoryRoot, configFile: input });
  expect(writeClientResources({ repositoryRoot })).toEqual({ configured: false, activationEnabled: false });
  const xml = readFileSync(output, 'utf8');
  expect(xml).not.toContain(syntheticKey); expect(xml).not.toContain('google_app_id');
  expect(xml).not.toContain('project_id'); expect(xml).toContain('>false</bool>');
});
test.each(['project', 'number', 'app', 'package', 'duplicate', 'missing-key', 'bad-key', 'version', 'server-secret', 'web-client'])
  ('rejects %s mismatch before producing a resource file', (kind) => {
    const value = config();
    if (kind === 'project') value.project_info.project_id = 'other-project';
    if (kind === 'number') value.project_info.project_number = '1';
    if (kind === 'app') value.client[0].client_info.mobilesdk_app_id = '1:1:android:other';
    if (kind === 'package') value.client[0].client_info.android_client_info.package_name = 'other.app';
    if (kind === 'duplicate') value.client.push(value.client[0]);
    if (kind === 'missing-key') value.client[0].api_key = [];
    if (kind === 'bad-key') value.client[0].api_key[0].current_key = '<unsafe>';
    if (kind === 'version') value.configuration_version = 'other';
    if (kind === 'server-secret') Object.assign(value, { private_key: 'synthetic-never-copy' });
    if (kind === 'web-client') value.client[0].oauth_client = [{ client_type: 3, client_id: '<invalid>' }];
    writeFileSync(input, JSON.stringify(value));
    expect(() => writeClientResources({ repositoryRoot, configFile: input })).toThrow('FIREBASE_CLIENT_CONFIG_INVALID');
    expect(existsSync(output)).toBe(false);
  });
test('a Web client does not enable Google auth', () => {
  const value = config(); value.client[0].oauth_client = [{ client_type: 3, client_id: '123-synthetic.apps.googleusercontent.com' }];
  const strings = validateClientConfig(value, EXPECTED.packageName);
  expect(strings.default_web_client_id).toBe('123-synthetic.apps.googleusercontent.com');
  writeFileSync(input, JSON.stringify(value)); writeClientResources({ repositoryRoot, configFile: input });
  expect(readFileSync(output, 'utf8')).toContain('<bool name="verory_google_auth_enabled">false</bool>');
});
test('relative, missing, in-repository and symbolic config paths fail closed', () => {
  expect(() => writeClientResources({ repositoryRoot, configFile: 'relative.json' })).toThrow();
  expect(() => writeClientResources({ repositoryRoot, configFile: join(root, 'missing.json') })).toThrow();
  const inside = join(repositoryRoot, 'google-services.json'); writeFileSync(inside, JSON.stringify(config()));
  expect(() => writeClientResources({ repositoryRoot, configFile: inside })).toThrow('FIREBASE_CLIENT_CONFIG_INVALID');
  const alias = join(root, 'alias.json'); symlinkSync(input, alias);
  expect(() => writeClientResources({ repositoryRoot, configFile: alias })).toThrow('FIREBASE_CLIENT_CONFIG_INVALID');
  expect(existsSync(output)).toBe(false);
});
test('unsafe generated directory link is rejected without writing config outside the build', () => {
  mkdirSync(join(repositoryRoot, 'android/app'), { recursive: true });
  const external = join(root, 'external-output'); mkdirSync(external);
  symlinkSync(external, join(repositoryRoot, 'android/app/build'), 'junction');
  expect(() => writeClientResources({ repositoryRoot, configFile: input })).toThrow('FIREBASE_CLIENT_CONFIG_INVALID');
  expect(existsSync(join(external, 'generated'))).toBe(false);
});
test('CLI reports a fixed redacted error and never prints config values', () => {
  const value = config(); value.project_info.project_id = syntheticKey;
  writeFileSync(input, JSON.stringify(value));
  const result = spawnSync(process.execPath, [resolve('scripts/firebaseAndroidClientConfig.cjs'), '--input', input, '--package', EXPECTED.packageName], { encoding: 'utf8' });
  expect(result.status).toBe(1); expect(result.stdout).toBe('');
  expect(result.stderr.trim()).toBe('FIREBASE_CLIENT_CONFIG_INVALID');
  expect(result.stderr).not.toContain(syntheticKey);
});
test('declared generated directory supports an alternate ignored Android build layout', () => {
  const directory = join(repositoryRoot, 'android/alternate/build/generated/res/veroryFirebaseClient');
  writeClientResources({ repositoryRoot, configFile: input, outputDirectory: directory });
  expect(readFileSync(join(directory, 'values/values.xml'), 'utf8')).toContain(EXPECTED.appId);
  expect(existsSync(output)).toBe(false);
});
test('output outside ignored Android build directories is rejected without publishing config', () => {
  for (const directory of [join(root, 'outside/generated/res/veroryFirebaseClient'),
    join(repositoryRoot, 'android/app/src/main/res'), 'relative/build/generated/res/veroryFirebaseClient']) {
    expect(() => writeClientResources({ repositoryRoot, configFile: input, outputDirectory: directory })).toThrow('FIREBASE_CLIENT_CONFIG_INVALID');
    expect(existsSync(join(directory, 'values/values.xml'))).toBe(false);
  }
});
test('unchanged validation preserves output timestamps for downstream incremental resource tasks', () => {
  writeClientResources({ repositoryRoot, configFile: input });
  const first = require('fs').statSync(output).mtimeMs;
  writeClientResources({ repositoryRoot, configFile: input });
  expect(require('fs').statSync(output).mtimeMs).toBe(first);
});

test('explicit debug opt-in enables email/vault but keeps Google closed without an existing Web client', () => {
  expect(writeClientResources({ repositoryRoot, configFile: input, developmentAuth: true, buildType: 'debug' }))
    .toEqual({ configured: true, activationEnabled: true });
  const xml=readFileSync(output,'utf8');
  expect(xml).toContain('<bool name="verory_auth_enabled">true</bool>');
  expect(xml).toContain('<bool name="verory_account_vault_enabled">true</bool>');
  expect(xml).toContain('<bool name="verory_google_auth_enabled">false</bool>');
  writeClientResources({repositoryRoot});
  expect(readFileSync(output,'utf8')).toContain('<bool name="verory_account_vault_enabled">false</bool>');
});
test('Google debug opt-in uses only an already validated existing Web OAuth client', () => {
  const value=config();value.client[0].oauth_client=[{client_type:3,client_id:'123-existing.apps.googleusercontent.com'}];
  writeFileSync(input,JSON.stringify(value));
  writeClientResources({repositoryRoot,configFile:input,developmentAuth:true,buildType:'debug'});
  expect(readFileSync(output,'utf8')).toContain('<bool name="verory_google_auth_enabled">true</bool>');
});
test('only explicit internal Play variant activates Google/vault and reverting to ordinary release clears all gates',()=>{
  const value=config();value.client[0].oauth_client=[{client_type:3,client_id:'123-existing.apps.googleusercontent.com'}];
  writeFileSync(input,JSON.stringify(value));
  expect(writeClientResources({repositoryRoot,configFile:input,internalPlayCanary:true,buildType:'internalPlayRelease'}))
    .toEqual({configured:true,activationEnabled:true});
  expect(readFileSync(output,'utf8')).toContain('<bool name="verory_google_auth_enabled">true</bool>');
  writeClientResources({repositoryRoot,configFile:input,buildType:'release'});
  const xml=readFileSync(output,'utf8');for(const gate of ['auth','account_vault','google_auth'])
    expect(xml).toContain(`<bool name="verory_${gate}_enabled">false</bool>`);
});
test.each([
  {internalPlayCanary:true,buildType:'debug',hasConfig:true},
  {internalPlayCanary:true,buildType:'release',hasConfig:true},
  {internalPlayCanary:true,buildType:'internalPlayRelease'},
  {internalPlayCanary:'true',buildType:'internalPlayRelease',hasConfig:true},
  {internalPlayCanary:true,developmentAuth:true,buildType:'internalPlayRelease',hasConfig:true},
])('internal opt-in cannot mix variants, strings, missing configuration or Debug auth: %j',options=>{
  expect(()=>writeClientResources({repositoryRoot,...options,...(options.hasConfig?{configFile:input}:{})}))
    .toThrow('FIREBASE_CLIENT_CONFIG_INVALID');expect(existsSync(output)).toBe(false);
});
test('internal Play missing existing Web client fails before writing resources',()=>{
  expect(()=>writeClientResources({repositoryRoot,configFile:input,internalPlayCanary:true,buildType:'internalPlayRelease'}))
    .toThrow('FIREBASE_CLIENT_CONFIG_INVALID');expect(existsSync(output)).toBe(false);
});
test.each([
  {developmentAuth:true}, {developmentAuth:true,buildType:'debug'},
  {developmentAuth:'true',buildType:'debug',hasConfig:true},
  {developmentAuth:true,buildType:'release',hasConfig:true},
  {developmentAuth:true,buildType:'other',hasConfig:true},
])('missing config, release or nonboolean debug opt-in fails before writing resources: %j', options=>{
  expect(()=>writeClientResources({repositoryRoot,...options,...(options.hasConfig?{configFile:input}:{})}))
    .toThrow('FIREBASE_CLIENT_CONFIG_INVALID');
  expect(existsSync(output)).toBe(false);
});
