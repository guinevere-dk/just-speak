import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import http from 'http';
import {execFileSync} from 'child_process';
import ts from 'typescript';
import {verifyLegacyPackageDirectory, launchLegacyMaintenance} from '../../scripts/recovery/legacyMaintenanceLauncher';
import type {LegacyActivationApproval} from '../../scripts/recovery/legacyMaintenanceLauncher';
const {buildLegacyMaintenancePackage, verifyLegacyMaintenancePackage} = require('../../scripts/recovery/legacyMaintenancePackage.cjs');
const revision = '88c61eef0d943239e56425fd484430baf0145bdd';
const sha = (text: string) => crypto.createHash('sha256').update(text).digest('hex');
const helpers = Object.fromEntries(['legacyOperatorControl', 'legacyMaintenanceLauncher'].map(name => {const source = fs.readFileSync('scripts/recovery/' + name + '.ts', 'utf8'); return [name, {source, sha256: sha(source)}];}));
const root = path.resolve('artifacts', 'legacy-launcher-' + Date.now() + '-' + process.pid); fs.mkdirSync(root);
const pkg = buildLegacyMaintenancePackage({repoRoot: process.cwd(), role: 'gateway', recoveryRevision: revision, includeOperatorControl: true, helperOverrides: helpers});
let index = 0;
function emit(modify?: (payload: Record<string, string>) => void, sourcePackage = pkg) {
  const area = path.join(root, 'case-' + (++index)), directory = path.join(area, 'package'); fs.mkdirSync(directory, {recursive: true});
  const payload = {...sourcePackage.payload}; modify?.(payload);
  for (const [name, text] of Object.entries(payload)) {const file = path.join(directory, ...name.split('/')); fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, text as string, {flag: 'wx'});}
  const holdDirectory = path.join(area, 'hold'), operatorDirectory = path.join(area, 'operator'); fs.mkdirSync(holdDirectory); fs.mkdirSync(operatorDirectory);
  return {area, directory, holdDirectory, operatorDirectory};
}
function options(fixture: ReturnType<typeof emit>, input: {deny?: boolean; wait?: Promise<void>} = {}) {
  const verifiedPackage = verifyLegacyPackageDirectory({directory: fixture.directory, expectedArtifactId: pkg.artifactId});
  const instance = {serviceId: verifiedPackage.serviceId, instanceId: 'synthetic-instance', deploymentSha: 'd'.repeat(40)};
  let environment = {SYNTHETIC_SERVICE: instance.serviceId, SYNTHETIC_INSTANCE: instance.instanceId, SYNTHETIC_DEPLOY: instance.deploymentSha};
  let gate: any; const counts = {runtime: 0, environment: 0, dependencies: 0, approvals: 0, cleanup: 0};
  const value: Parameters<typeof launchLegacyMaintenance>[0] = {
    mode: 'synthetic', verifiedPackage, approvedInstance: instance,
    environmentContract: {serviceIdKey: 'SYNTHETIC_SERVICE', instanceIdKey: 'SYNTHETIC_INSTANCE', deploymentShaKey: 'SYNTHETIC_DEPLOY'},
    holdDirectory: fixture.holdDirectory, operatorDirectory: fixture.operatorDirectory, front: {host: '127.0.0.1', port: 0},
    authorizeActivation: async context => {counts.approvals++; if (input.deny) throw Error('PRIVATE_APPROVAL_DETAIL');
      return {approved: true, purpose: 'synthetic-only', identity: context.identity, deploymentSha: context.approvedDeploymentSha, processId: context.processId,
        dependencyEvidenceSha256: 'e'.repeat(64), expiresAtMs: Date.now() + 5000} satisfies LegacyActivationApproval;},
    loadPublicDependency: () => {counts.dependencies++; throw Error('NO_NATIVE_DEPENDENCIES_IN_SYNTHETIC_TEST');},
    readRuntimeEnvironment: () => {counts.environment++; throw Error('NO_SECRET_ENVIRONMENT_IN_SYNTHETIC_TEST');},
    synthetic: {readIdentityEnvironment: () => environment, loadRuntime: async inputRuntime => {counts.runtime++; gate = inputRuntime.gate; await input.wait;
      return inputRuntime.adaptServer(http.createServer((_req, res) => res.end('synthetic-runtime')), () => {counts.cleanup++;});}},
  };
  return {value, counts, gate: () => gate, replaceInstance: () => {environment = {...environment, SYNTHETIC_INSTANCE: 'other-instance'};}};
}
const command = (launch: Awaited<ReturnType<typeof launchLegacyMaintenance>>, name: string, sequence?: number, extra: object = {}) => ({version: 1, command: name, identity: launch.identity, ...(sequence ? {sequence} : {}), ...extra});
function deferred() {let resolve!: () => void; const promise = new Promise<void>(yes => {resolve = yes;}); return {promise, resolve};}
const flush = async () => {for (let i = 0; i < 16; i++) await Promise.resolve();};

test('control-plane packaging is explicit and preserves the legacy default artifact', () => {
  expect(verifyLegacyMaintenancePackage(pkg, pkg.artifactId).productionApproval).toBe(false);
  expect(pkg.manifest.operatorControl).toEqual({protocol: 1, transport: 'linux-private-unix', externalTrustedLauncherRequired: true});
  expect(pkg.payload['app/src/server/legacyOperatorControl.js']).toBeDefined(); expect(pkg.payload['app/src/server/legacyMaintenanceLauncher.js']).toBeDefined();
  const old = buildLegacyMaintenancePackage({repoRoot: process.cwd(), role: 'gateway', recoveryRevision: revision});
  expect(old.manifest.operatorControl).toBeUndefined(); expect(old.payload['app/src/server/legacyMaintenanceLauncher.js']).toBeUndefined();
  expect(() => buildLegacyMaintenancePackage({repoRoot: process.cwd(), role: 'gateway', recoveryRevision: revision, includeOperatorControl: 'yes'})).toThrow('BUILD_INPUT');
});

test('independent artifact ID verifies every file and keeps baseline/source/recovery identities distinct', () => {
  const f = emit(), verified = verifyLegacyPackageDirectory({directory: f.directory, expectedArtifactId: pkg.artifactId});
  expect(verified).toMatchObject({artifactId: pkg.artifactId, productSourceSha: pkg.manifest.productSourceSha, deployedBaselineSha: pkg.manifest.deployedBaselineSha, recoveryRevision: revision, gitBound: false});
  expect(verified.artifactId).not.toBe(verified.productSourceSha);
  expect(() => verifyLegacyPackageDirectory({directory: f.directory, expectedArtifactId: 'f'.repeat(64)})).toThrow('ARTIFACT_HASH');
});

test('Account product source differs from deployed baseline and preserves its exact 30-day refund fix', () => {
  const account = buildLegacyMaintenancePackage({repoRoot: process.cwd(), role: 'account', recoveryRevision: revision, includeOperatorControl: true, helperOverrides: helpers});
  const f = emit(undefined, account), verified = verifyLegacyPackageDirectory({directory: f.directory, expectedArtifactId: account.artifactId});
  expect(verified.productSourceSha).toBe('6065f6f70f7ed2fc2fa522e65d90dfdcb5315044');
  expect(verified.deployedBaselineSha).toBe('4e1b54c6ebf53bd7ef6f347be3e65441c829563e');
  const file = 'app/src/server/billing/playPublisher.js';
  const baseline = execFileSync('git', ['cat-file', 'blob', verified.deployedBaselineSha + ':' + file], {encoding: 'utf8'});
  const printer = ts.createPrinter({removeComments: true, newLine: ts.NewLineKind.LineFeed});
  const method = (text: string) => {
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS); let found: string | undefined;
    const visit = (node: ts.Node) => {
      if (ts.isMethodDeclaration(node) && node.name.getText(tree) === 'listVoidedPurchases') found = printer.printNode(ts.EmitHint.Unspecified, node, tree);
      ts.forEachChild(node, visit);
    };
    visit(tree); return found;
  };
  const actual = method(account.payload[file]); expect(actual).toBeDefined(); expect(actual).toBe(method(baseline));
  expect(actual).toContain('endMs - startMs < 30 * 86400000');
  // This is exact public-source/compiled behavior comparison, not a provider call.
  expect(sha(actual!)).toBe('74a2069ca1195d6a053a89ce397a076687d8442fbde3203f42b3650fc9fd839b');
});

test.each(['modified', 'extra', 'missing', 'directory'])('%s package content is rejected before runtime code loading', kind => {
  const f = emit(payload => {if (kind === 'modified') payload['app/src/server/recoveryLoader.js'] += '\n'; if (kind === 'extra') payload['unapproved.txt'] = 'synthetic'; if (kind === 'missing') delete payload['app/src/server/recoveryLoader.js'];});
  if (kind === 'directory') fs.mkdirSync(path.join(f.directory, 'unexpected'));
  expect(() => verifyLegacyPackageDirectory({directory: f.directory, expectedArtifactId: pkg.artifactId})).toThrow('LEGACY_LAUNCHER_');
});

test('hardlinks and junctions are rejected while originals are preserved', () => {
  const first = emit(); fs.linkSync(path.join(first.directory, 'package.json'), path.join(first.area, 'public-hardlink.json'));
  expect(() => verifyLegacyPackageDirectory({directory: first.directory, expectedArtifactId: pkg.artifactId})).toThrow('FILE_BOUNDARY');
  const second = emit(), outside = path.join(second.area, 'outside'); fs.mkdirSync(outside); fs.symlinkSync(outside, path.join(second.directory, 'unexpected-link'), 'junction');
  expect(() => verifyLegacyPackageDirectory({directory: second.directory, expectedArtifactId: pkg.artifactId})).toThrow('ENTRY_LINK');
  expect(fs.existsSync(path.join(first.directory, 'package.json'))).toBe(true);
});

test('forged verified handles and missing approval ports cannot start anything', async () => {
  const s = options(emit());
  await expect(launchLegacyMaintenance({...s.value, verifiedPackage: {...s.value.verifiedPackage}})).rejects.toThrow('VERIFIED_HANDLE_REQUIRED');
  await expect(launchLegacyMaintenance({...s.value, authorizeActivation: undefined as any})).rejects.toThrow('APPROVAL_PORT_REQUIRED');
  expect(s.counts.runtime).toBe(0);
});

test('actual environment contract must match the approved current deployment, not its historical baseline', async () => {
  const s = options(emit()); s.replaceInstance(); await expect(launchLegacyMaintenance(s.value)).rejects.toThrow('ACTUAL_INSTANCE_CHANGED');
  expect(s.counts.runtime).toBe(0);
});

test('cold launcher is HOLD, has one verified helper graph, and imports no runtime/native/secret environment', async () => {
  const s = options(emit()), launch = await launchLegacyMaintenance(s.value);
  try {
    expect(launch.snapshot()).toMatchObject({state: 'HOLD', inFlight: 0, dependencyVerification: 'EXTERNAL_APPROVAL_PORT_ONLY'});
    expect(launch.approvedDeploymentSha).toBe('d'.repeat(40)); expect(launch.deployedBaselineSha).toBe(pkg.manifest.deployedBaselineSha);
    expect(launch.loadedModules().filter(name => name.endsWith('/legacyMaintenanceGate.js'))).toHaveLength(1);
    expect(launch.loadedModules()).not.toContain('app/src/server/recoveryGatewayFactory.js');
    expect(s.counts).toEqual({runtime: 0, environment: 0, dependencies: 0, approvals: 0, cleanup: 0});
    expect((await launch.syntheticControl.dispatch(command(launch, 'status'))).state).toBe('HOLD');
  } finally {await launch.close();}
});

test('explicit activation and resume each require exact approval, while the same runtime loads once', async () => {
  const s = options(emit()), launch = await launchLegacyMaintenance(s.value);
  try {
    expect(await launch.syntheticControl.dispatch(command(launch, 'activate', 1))).toMatchObject({ok: true, state: 'ACTIVE'});
    const drain = await launch.syntheticControl.dispatch(command(launch, 'drain', 2, {timeoutMs: 500}));
    expect(await launch.syntheticControl.dispatch(command(launch, 'resume', 3, {receiptId: drain.receiptId}))).toMatchObject({ok: true, state: 'ACTIVE'});
    expect(s.counts).toMatchObject({runtime: 1, approvals: 2, dependencies: 0, environment: 0});
  } finally {await launch.close();}
  expect(s.counts.cleanup).toBe(1);
});

test('denied or expired activation never invokes runtime/environment/dependency loading', async () => {
  for (const deny of [true, false]) {
    const s = options(emit(), {deny}); if (!deny) {const prior = s.value.authorizeActivation; s.value.authorizeActivation = async context => ({...await prior(context), expiresAtMs: Date.now() - 1});}
    const launch = await launchLegacyMaintenance(s.value);
    try {expect(await launch.syntheticControl.dispatch(command(launch, 'activate', 1))).toMatchObject({ok: false, state: 'CLOSED'}); expect(s.counts.runtime).toBe(0);}
    finally {await launch.close();}
  }
});

test('approval expiring across the final identity await cannot load the runtime or secret environment', async () => {
  const s = options(emit()), prior = s.value.authorizeActivation;
  s.value.authorizeActivation = async context => ({...await prior(context), expiresAtMs: 1001});
  const launch = await launchLegacyMaintenance(s.value);
  let reads = 0;
  // The approval port first reads the clock; two validation reads still see a
  // live approval. Its final identity recheck completes after that deadline.
  const clock = jest.spyOn(Date, 'now').mockImplementation(() => ++reads <= 3 ? 1000 : 1002);
  try {
    expect(await launch.syntheticControl.dispatch(command(launch, 'activate', 1))).toMatchObject({ok: false, state: 'CLOSED'});
    expect(reads).toBeGreaterThanOrEqual(4);
    expect(s.counts).toMatchObject({runtime: 0, environment: 0, dependencies: 0});
  } finally {clock.mockRestore(); await launch.close();}
});

test('package mutation and instance replacement after HOLD both close admission before runtime loading', async () => {
  for (const kind of ['source', 'instance']) {
    const f = emit(), s = options(f), launch = await launchLegacyMaintenance(s.value);
    if (kind === 'source') fs.appendFileSync(path.join(f.directory, 'app/src/server/recoveryLoader.js'), '\n'); else s.replaceInstance();
    try {expect(await launch.syntheticControl.dispatch(command(launch, 'activate', 1))).toMatchObject({ok: false, state: 'CLOSED'}); expect(s.counts.runtime).toBe(0);}
    finally {await launch.close();}
  }
});

test('launcher preserves the HOLD writer lock while real runtime work remains pending', async () => {
  const f = emit(), s = options(f), launch = await launchLegacyMaintenance(s.value), pending = deferred();
  try {
    await launch.syntheticControl.dispatch(command(launch, 'activate', 1)); const actual = s.gate().run(() => s.gate().trackAwait(() => pending.promise));
    await expect(launch.close()).rejects.toThrow('RUNTIME_WORK_PENDING'); expect(fs.existsSync(path.join(f.holdDirectory, 'writer.lock'))).toBe(true); expect(s.counts.cleanup).toBe(0);
    pending.resolve(); await actual; await flush(); await launch.close(); expect(fs.existsSync(path.join(f.holdDirectory, 'writer.lock'))).toBe(false); expect(s.counts.cleanup).toBe(1);
  } finally {pending.resolve(); await launch.close();}
});

test('runtime state directories cannot be placed in or around the verified package', async () => {
  const s = options(emit()); await expect(launchLegacyMaintenance({...s.value, holdDirectory: path.dirname(s.value.holdDirectory)})).rejects.toThrow('STATE_DIRECTORY_OVERLAP');
});

test('real mode never accepts synthetic ports or working-source overrides', async () => {
  const s = options(emit()); await expect(launchLegacyMaintenance({...s.value, mode: 'linux-private'})).rejects.toThrow('PRODUCTION_BOUNDARY');
  expect(s.counts.runtime).toBe(0); expect(s.counts.environment).toBe(0);
});
