import {execFileSync} from 'child_process';
import {createHash} from 'crypto';
import vm from 'vm';
import ts from 'typescript';
import {EventEmitter} from 'events';
import {LegacyMaintenanceGate} from '../../scripts/recovery/legacyMaintenanceGate';
const {patchLegacyMaintenance, PINS, ACCOUNT_SHA, GATEWAY_SHA} = require('../../scripts/recovery/legacyMaintenancePatch.cjs');
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
function baseline(role: 'account' | 'gateway') {
  const sourceSha = role === 'account' ? ACCOUNT_SHA : GATEWAY_SHA;
  return {role, sourceSha, files: Object.fromEntries(Object.keys(PINS[role]).map(file => [file,
    execFileSync('git', ['show', sourceSha + ':' + file], {encoding: 'utf8', maxBuffer: 1024 * 1024})]))};
}
const originals = {account: baseline('account'), gateway: baseline('gateway')};
function compile(file: string, text: string) {
  const result = ts.transpileModule(text, {fileName: file, reportDiagnostics: true,
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, strict: true}});
  expect(result.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error)).toEqual([]);
  expect(() => new vm.Script(result.outputText)).not.toThrow();
  return result.outputText;
}
function visit(source: ts.Node, fn: (node: ts.Node) => void) {fn(source); ts.forEachChild(source, n => visit(n, fn));}

test.each(['account', 'gateway'] as const)('%s patches exact legacy public blobs in memory without changing originals', role => {
  const input = originals[role], before = JSON.stringify(input), result = patchLegacyMaintenance(input);
  expect(JSON.stringify(input)).toBe(before);
  expect(result.manifest).toMatchObject({sourceSha: input.sourceSha, productionApproval: false,
    runtimeCoverageVerified: false, deploymentExecuted: false, backupExecuted: false, helperIncluded: false});
  expect(result.manifest.hookCounts).toEqual(role === 'account'
    ? {trackAwait: 25, dispatch: 2, background: 4, boot: 1, close: 5, listen: 1}
    : {trackAwait: 1, dispatch: 2, background: 2, boot: 1, close: 9, listen: 1});
  for (const receipt of result.manifest.files) {
    expect(receipt.originalSha256).toBe(hash(input.files[receipt.file]));
    expect(receipt.patchedSha256).toBe(hash(result.files[receipt.file]));
    expect(receipt.patchedSha256).not.toBe(receipt.originalSha256);
    compile(receipt.file, result.files[receipt.file]);
  }
  expect(patchLegacyMaintenance(input)).toEqual(result);
});

test.each(['account', 'gateway'] as const)('%s every raced work expression is a deferred tracked thunk', role => {
  const result = patchLegacyMaintenance(originals[role]); let races = 0;
  for (const [file, text] of Object.entries(result.files)) {
    const source = ts.createSourceFile(file, text as string, ts.ScriptTarget.Latest, true);
    visit(source, node => {
      if (ts.isCallExpression(node) && node.expression.getText(source) === 'Promise.race') {
        races++; const array = node.arguments[0] as ts.ArrayLiteralExpression;
        const wrapped = array.elements[0] as ts.CallExpression;
        expect(wrapped.expression.getText(source)).toBe('legacyTrackAwait');
        expect(ts.isArrowFunction(wrapped.arguments[0])).toBe(true);
        expect(wrapped.arguments).toHaveLength(1); expect(array.elements).toHaveLength(2);
      }
    });
  }
  expect(races).toBe(role === 'account' ? 25 : 1);
});

test.each(['account', 'gateway'] as const)('%s request and checkContinue both use the actual handler Promise', role => {
  const result = patchLegacyMaintenance(originals[role]);
  const text = result.files['src/server/gatewayServer.ts'];
  expect(text.match(/legacyDispatch\(req,res,\(\)=>handle\(req,res\)\)/g)).toHaveLength(2);
  expect(text).not.toContain('void handle(req,res)');
});

test.each(['account', 'gateway'] as const)('%s boot captures startup before environment/store/key work', role => {
  const input = originals[role], result = patchLegacyMaintenance(input);
  const file = role === 'account' ? 'src/server/runAccountVerification.ts' : 'src/server/runGateway.ts';
  const bootCalls: Array<() => unknown> = [], imports: string[] = [];
  let environmentReads = 0, runtimeCalls = 0;
  const module = {exports: {} as Record<string, unknown>};
  const fakeRequire = Object.assign((id: string) => {
    imports.push(id);
    if (id.endsWith('legacyMaintenanceGate')) return {boot: (thunk: () => unknown) => {bootCalls.push(thunk);}};
    return new Proxy({}, {get: () => () => {runtimeCalls++; throw Error('SYNTHETIC_RUNTIME_MUST_NOT_START');}});
  }, {main: module});
  vm.runInNewContext(compile(file, result.files[file]), {module, exports: module.exports, require: fakeRequire,
    process: {get env() {environmentReads++; throw Error('SYNTHETIC_ENV_MUST_NOT_READ');}}, console: {log() {}, error() {}}});
  expect(bootCalls).toHaveLength(1); expect(environmentReads).toBe(0); expect(runtimeCalls).toBe(0);
  expect(imports.some(id => id.endsWith('legacyMaintenanceGate'))).toBe(true);
  if (role === 'account') {
    (module.exports.runAccountVerification as () => unknown)();
    expect(bootCalls).toHaveLength(2); expect(runtimeCalls).toBe(0);
  }
});

test('all account timers and both gateway purges are guarded without changing purge bodies', () => {
  const a = patchLegacyMaintenance(originals.account).files, g = patchLegacyMaintenance(originals.gateway).files;
  expect(a['src/server/accounts/accountVerificationServer.ts']).toContain('const tick=()=>{void legacyBackground(async()=>{');
  expect(a['src/server/accounts/accountVerificationServer.ts']).toContain('const clean=()=>{void legacyBackground(()=>{');
  expect(a['src/server/accounts/accountAiResults.ts']).toContain('const run=()=>{void legacyBackground(()=>{');
  expect(a['src/server/accounts/aiReports.ts']).toContain('setInterval(()=>{void legacyBackground(()=>{');
  expect(g['src/server/runGateway.ts']).toContain('void legacyBackground(()=>{store?.participation.purge();store?.quality.purge();}).catch(()=>{});');
  expect(g['src/server/runGateway.ts']).toContain('setInterval(()=>{void legacyBackground(()=>{');
});

test.each(['account', 'gateway'] as const)('%s rejects changed, missing, extra or twice-patched input', role => {
  const input = originals[role], name = Object.keys(input.files)[0];
  expect(() => patchLegacyMaintenance({...input, sourceSha: '0'.repeat(40)})).toThrow('LEGACY_PATCH_SOURCE_SHA');
  expect(() => patchLegacyMaintenance({...input, files: {...input.files, [name]: input.files[name] + '\n'}})).toThrow('LEGACY_PATCH_SOURCE_HASH');
  const missing = {...input.files}; delete missing[name];
  expect(() => patchLegacyMaintenance({...input, files: missing})).toThrow('LEGACY_PATCH_FILE_SET');
  expect(() => patchLegacyMaintenance({...input, files: {...input.files, '.env': 'SYNTHETIC_ONLY'}})).toThrow('LEGACY_PATCH_FILE_SET');
  expect(() => patchLegacyMaintenance({...input, files: patchLegacyMaintenance(input).files})).toThrow('LEGACY_PATCH_SOURCE_HASH');
});

test('accessor inputs are rejected without evaluating their content', () => {
  const input = originals.account, files = {...input.files}, name = Object.keys(files)[0]; let read = false;
  Object.defineProperty(files, name, {get() {read = true; return 'SYNTHETIC';}, enumerable: true});
  expect(() => patchLegacyMaintenance({...input, files})).toThrow('LEGACY_PATCH_SOURCE_HASH'); expect(read).toBe(false);
});

test.each([null, {}, {role: '__proto__', files: {}}, {role: 'account', files: []}])('malformed input has a fixed safe error', input => {
  expect(() => patchLegacyMaintenance(input)).toThrow(/^LEGACY_PATCH_INPUT_INVALID$/);
});

// These execute the actual transformed entrypoints with the actual controller.
// Imports, listeners and stores are synthetic; no socket, DB, key or env is read.
function harness(role: 'account' | 'gateway', fault?: 'runtime' | 'store' | 'safety') {
  const owner = {}, binding = {serviceId: role, instanceId: 'synthetic', sourceSha: originals[role].sourceSha};
  const gate = new LegacyMaintenanceGate({owner, binding, assertMayActivate: async () => true, persistHold: async () => {}});
  const approval = {...binding, owner}, cleanupStates: string[] = [];
  const processStub = Object.assign(new EventEmitter(), {env: {} as Record<string, string>, exitCode: 0});
  const server = Object.assign(new EventEmitter(), {listen: jest.fn(), close: jest.fn()});
  server.close.mockImplementation(() => server.emit('close'));
  const closeStore = () => {cleanupStates.push(gate.snapshot().state);};
  const store = {close: closeStore, participation: {purge() {}}, quality: {purge() {}}};
  let runtimeCalls = 0;
  const helper = {boot: gate.boot.bind(gate), close: gate.close.bind(gate), background: gate.background.bind(gate),
    trackAwait: gate.trackAwait.bind(gate), dispatch: gate.dispatch.bind(gate)};
  const result = patchLegacyMaintenance(originals[role]);
  const evaluate = (file: string, imports: Record<string, unknown>) => {
    const module = {exports: {} as Record<string, any>};
    const req = Object.assign((id: string) => id.endsWith('legacyMaintenanceGate') ? helper : imports[id] || {}, {main: module});
    vm.runInNewContext(compile(file, result.files[file]), {module, exports: module.exports, require: req,
      process: processStub, console: {log() {}, error() {}}, setTimeout, clearTimeout,
      setInterval: () => ({unref() {}}), clearInterval() {}});
    return module.exports;
  };
  // Actual gateway factory installs the close/error invalidation hooks before
  // original runtime cleanup listeners, without opening an HTTP socket.
  const factory = evaluate('src/server/gatewayServer.ts', {http: {createServer: () => server}});
  const createServer = () => factory.createGatewayServer({upstreamMode: 'mock'});
  const imports = {
    './accounts/accountVerificationRuntime': {openAccountVerificationRuntime: () => {
      runtimeCalls++; if (fault === 'runtime') throw Error('SYNTHETIC_STARTUP_FAILURE');
      return {server: createServer(), close: closeStore, host: '127.0.0.1', port: 12345, phase: 'synthetic'};
    }},
    './gatewayServer': {createGatewayServer: createServer},
    './gracefulShutdown': {createGatewayShutdown: () => () => {closeStore(); server.close();}},
    './betaConfig': {safetyConfigFromEnv: () => fault === 'safety' ? undefined : {storePath: 'synthetic'}},
    './betaStore': {BetaStore: class {constructor() {if (fault === 'store') throw Error('SYNTHETIC_STORE_FAILURE'); return store;}}},
    './playIntegrity': {playIntegrityVerifierFromEnv: () => undefined},
    fs: {mkdirSync() {}}, path: {resolve: (v: string) => v, dirname: () => 'synthetic'},
  };
  evaluate(role === 'account' ? 'src/server/runAccountVerification.ts' : 'src/server/runGateway.ts', imports);
  return {gate, approval, server, processStub, cleanupStates, runtimeCalls: () => runtimeCalls};
}
const flushStartup = async () => {for (let i = 0; i < 6; i++) await Promise.resolve();};

test('actual Account startup exception rejects activation rather than becoming ACTIVE', async () => {
  const h = harness('account', 'runtime');
  await expect(h.gate.activate(h.approval)).rejects.toThrow('LEGACY_MAINTENANCE_ACTIVATION_FAILED');
  expect(h.runtimeCalls()).toBe(1); expect(h.processStub.exitCode).toBe(1);
  expect(h.gate.snapshot().state).not.toBe('ACTIVE'); expect(h.server.listen).not.toHaveBeenCalled();
});

test.each(['store', 'safety'] as const)('actual Gateway %s unavailable fails closed before listening', async fault => {
  const h = harness('gateway', fault);
  await expect(h.gate.activate(h.approval)).rejects.toThrow('LEGACY_MAINTENANCE_ACTIVATION_FAILED');
  expect(h.gate.snapshot().state).not.toBe('ACTIVE'); expect(h.server.listen).not.toHaveBeenCalled();
});

test.each(['account', 'gateway'] as const)('%s activation awaits actual listening and shutdown invalidates before cleanup', async role => {
  const h = harness(role), activation = h.gate.activate(h.approval);
  await flushStartup();
  expect(h.server.listen).toHaveBeenCalledTimes(1); expect(h.gate.snapshot().state).toBe('STARTING');
  h.server.emit('listening'); await activation; expect(h.gate.snapshot().state).toBe('ACTIVE');
  const receipt = await h.gate.beginDrain(h.approval, {timeoutMs: 1000});
  expect(h.gate.isReceiptCurrent(receipt)).toBe(true);
  h.processStub.emit('SIGTERM');
  expect(h.gate.isReceiptCurrent(receipt)).toBe(false); expect(h.cleanupStates.length).toBeGreaterThan(0);
  expect(h.cleanupStates.every(state => state === 'CLOSED')).toBe(true);
});

test.each(['account', 'gateway'] as const)('%s listener failure rejects pending activation', async role => {
  const h = harness(role), activation = h.gate.activate(h.approval);
  const rejection = expect(activation).rejects.toThrow('LEGACY_MAINTENANCE_ACTIVATION_FAILED');
  await flushStartup(); h.server.emit('error', Error('SYNTHETIC_LISTEN_FAILURE')); await rejection;
  expect(h.gate.snapshot().state).not.toBe('ACTIVE');
});

test.each(['close', 'error'] as const)('actual factory %s invalidates drained receipt before store cleanup listeners', async event => {
  const h = harness('account'), activation = h.gate.activate(h.approval);
  await flushStartup(); h.server.emit('listening'); await activation;
  const receipt = await h.gate.beginDrain(h.approval, {timeoutMs: 1000});
  h.server.emit(event, Error('SYNTHETIC_LIFECYCLE'));
  expect(h.gate.isReceiptCurrent(receipt)).toBe(false);
  expect(h.cleanupStates.length).toBeGreaterThan(0);
  expect(h.cleanupStates.every(state => state === 'CLOSED')).toBe(true);
});
