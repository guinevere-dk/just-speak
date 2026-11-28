import fs from 'fs';
import path from 'path';
import http from 'http';
import {spawnSync} from 'child_process';
const {startColdHold, argumentsFor} = require('../../scripts/recovery/legacyColdHold.cjs');
const {buildLegacyMaintenancePackage} = require('../../scripts/recovery/legacyMaintenancePackage.cjs');
const revision = 'c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5';
const root = path.resolve('artifacts', 'legacy-cold-hold-' + Date.now() + '-' + process.pid); fs.mkdirSync(root);
const packages = Object.fromEntries(['account', 'gateway'].map(role => [role,
  buildLegacyMaintenancePackage({repoRoot: process.cwd(), role, recoveryRevision: revision, includeOperatorControl: true})]));
let sequence = 0;
function fixture(role = 'account') {
  const pkg = packages[role], area = path.join(root, String(++sequence)); fs.mkdirSync(area);
  const directory = path.join(area, 'package'); fs.mkdirSync(directory);
  for (const [name, text] of Object.entries(pkg.payload)) {
    const file = path.join(directory, ...name.split('/')); fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, text as string, {flag: 'wx'});
  }
  const serviceId = role === 'account' ? 'srv-db9j7ndg1s2s738ts8mg' : 'srv-dapr62s9v7es739l8ejg';
  const environment = {RENDER_SERVICE_ID: serviceId, RENDER_INSTANCE_ID: 'synthetic-cold-instance', RENDER_GIT_COMMIT: 'd'.repeat(40)};
  Object.defineProperty(environment, 'OPENAI_API_KEY', {enumerable: true, get() {throw Error('SECRET_READ_FORBIDDEN');}});
  const stateDirectory = path.join(area, 'maintenance');
  return {pkg, directory, area, stateDirectory, environment,
    input: {role, packageDirectory: directory, artifactId: pkg.artifactId, serviceId, deploymentSha: 'd'.repeat(40), port: 0, mode: 'synthetic'},
    synthetic: {stateDirectory, readIdentityEnvironment: () => environment}};
}
function request(port: number, url: string, method = 'GET') {
  return new Promise<{status: number; body: any}>((resolve, reject) => {
    const req = http.request({host: '127.0.0.1', port, path: url, method, agent: false}, res => {
      let data = ''; res.on('data', c => data += c); res.on('end', () => {try {resolve({status: res.statusCode!, body: JSON.parse(data)});} catch (e) {reject(e);}});
    }); req.on('error', reject); req.end();
  });
}
test.each(['account', 'gateway'])('%s cold boot answers health but refuses every business route without loading runtime/env/dependencies', async role => {
  const f = fixture(role), app = await startColdHold(f.input, f.synthetic);
  try {
    const receipt = app.receipt();
    expect(receipt).toMatchObject({state: 'HOLD', businessActivation: 'PERMANENTLY_DISABLED', businessRuntimeLoaded: false,
      applicationReady: false, priorWriterAbsence: 'NOT_PROVEN', backupReady: false, instanceAuthority: 'OBSERVED_PLATFORM_INSTANCE_ONLY'});
    for (const route of ['/health', '/readiness']) expect(await request(receipt.port, route)).toMatchObject({status: 200, body: {applicationReady: false}});
    for (const route of ['/api/v1/account/status', '/api/v1/billing/rtdn', '/api/v1/ai/transcribe', '/health']) {
      expect((await request(receipt.port, route, 'POST')).status).toBe(503);
    }
    expect(receipt.attempts).toEqual({activationDenied: 0, dependencyLoadDenied: 0, runtimeEnvironmentDenied: 0, syntheticRuntimeDenied: 0});
    expect(app.loadedModules().some((name: string) => /accountVerificationRuntime|recoveryGatewayFactory|accountVerificationSecrets/.test(name))).toBe(false);
    expect(JSON.stringify(receipt)).not.toContain(f.area);
  } finally {await app.close();}
});
test('even correctly bound same-UID activation cannot open business runtime; persistent HOLD is retained', async () => {
  const f = fixture(), app = await startColdHold(f.input, f.synthetic);
  try {
    const result = await app.syntheticControl.dispatch({version: 1, command: 'activate', identity: app.identity, sequence: 1});
    expect(result).toMatchObject({ok: false, state: 'CLOSED'});
    expect(app.receipt().attempts).toEqual({activationDenied: 1, dependencyLoadDenied: 0, runtimeEnvironmentDenied: 0, syntheticRuntimeDenied: 0});
    const names = fs.readdirSync(path.join(f.stateDirectory, 'hold'));
    const journal = names.find(name => name.endsWith('.jsonl'))!;
    expect(journal).toBeDefined(); expect(fs.readFileSync(path.join(f.stateDirectory, 'hold', journal), 'utf8')).toContain('"state":"HOLD"');
  } finally {await app.close();}
});
test('a clean restart retains history, generates a new boot, and never resumes', async () => {
  const f = fixture(), first = await startColdHold(f.input, f.synthetic), initial = first.receipt(); await first.close();
  const second = await startColdHold(f.input, f.synthetic);
  try {expect(second.receipt()).toMatchObject({state: 'HOLD', businessRuntimeLoaded: false}); expect(second.receipt().bootId).not.toBe(initial.bootId);}
  finally {await second.close();}
});
test('caller mutation cannot replace the externally pinned identity in later receipts', async () => {
  const f = fixture(), app = await startColdHold(f.input, f.synthetic), expected = app.receipt();
  try {
    f.input.artifactId = 'e'.repeat(64); f.input.serviceId = 'forged'; f.input.deploymentSha = 'f'.repeat(40);
    expect(app.receipt()).toMatchObject({artifactId: expected.artifactId, serviceId: expected.serviceId, deploymentSha: expected.deploymentSha});
  } finally {await app.close();}
});
test.each(['source', 'service', 'instance'])('wrong actual %s stops before creating maintenance state', async field => {
  const f = fixture();
  if (field === 'source') f.environment.RENDER_GIT_COMMIT = 'e'.repeat(40);
  if (field === 'service') f.environment.RENDER_SERVICE_ID = 'other-service';
  if (field === 'instance') f.environment.RENDER_INSTANCE_ID = '';
  await expect(startColdHold(f.input, f.synthetic)).rejects.toThrow('ACTUAL_INSTANCE_MISMATCH'); expect(fs.existsSync(f.stateDirectory)).toBe(false);
});
test.each(['manifest', 'launcher', 'other-payload', 'extra-file'])('%s tampering is rejected before state creation or runtime loading', async kind => {
  const f = fixture();
  const file = kind === 'manifest' ? 'artifact.json' : kind === 'launcher' ? 'app/src/server/legacyMaintenanceLauncher.js'
    : kind === 'other-payload' ? 'app/src/server/legacyMaintenanceGate.js' : 'unapproved.txt';
  fs.appendFileSync(path.join(f.directory, file), '\n');
  await expect(startColdHold(f.input, f.synthetic)).rejects.toThrow(/^LEGACY_/); expect(fs.existsSync(f.stateDirectory)).toBe(false);
});
test('observed instance replacement after boot invalidates status without attempting activation', async () => {
  const f = fixture(), app = await startColdHold(f.input, f.synthetic); f.environment.RENDER_INSTANCE_ID = 'replacement-instance';
  try {
    expect(await app.syntheticControl.dispatch({version: 1, command: 'status', identity: app.identity})).toMatchObject({ok: false, state: 'CLOSED'});
    expect(app.receipt().attempts.activationDenied).toBe(0);
  } finally {await app.close();}
});
test('unexpected maintenance state is preserved and not silently reused', async () => {
  const f = fixture(); fs.mkdirSync(f.stateDirectory); fs.writeFileSync(path.join(f.stateDirectory, 'preserve.txt'), 'SYNTHETIC_PRESERVED');
  await expect(startColdHold(f.input, f.synthetic)).rejects.toThrow('STATE_NOT_DEDICATED');
  expect(fs.readFileSync(path.join(f.stateDirectory, 'preserve.txt'), 'utf8')).toBe('SYNTHETIC_PRESERVED');
});
test('CLI has no activation, environment, synthetic mode or arbitrary state switches', () => {
  const f = fixture();
  expect(argumentsFor(['account', f.directory, f.pkg.artifactId, f.input.serviceId, f.input.deploymentSha, '10000'])).toMatchObject({mode: 'linux-private', port: 10000});
  expect(() => argumentsFor(['--synthetic'])).toThrow('ARGUMENTS_INVALID');
  const result = spawnSync(process.execPath, ['scripts/recovery/legacyColdHold.cjs'], {encoding: 'utf8'});
  expect(result.status).toBe(1); expect(JSON.parse(result.stderr)).toMatchObject({status: 'STOP', code: 'LEGACY_COLD_HOLD_ARGUMENTS_INVALID'});
  expect(result.stdout).toBe('');
});
test('production mode rejects test ports before package or environment access', async () => {
  const f = fixture(); await expect(startColdHold({...f.input, mode: 'linux-private', port: 10000}, f.synthetic)).rejects.toThrow('PRODUCTION_BOUNDARY');
  expect(fs.existsSync(f.stateDirectory)).toBe(false);
});
