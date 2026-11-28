import type {IncomingMessage, ServerResponse} from 'http';
import {LegacyMaintenanceGate, LegacyGateApproval} from '../../scripts/recovery/legacyMaintenanceGate';

const binding = {serviceId: 'srv-fixture-account', instanceId: 'fixture-1', sourceSha: 'a'.repeat(40)};
const gates: LegacyMaintenanceGate[] = [];
function deferred<T = void>() {let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {resolve = yes; reject = no;}); return {promise, resolve, reject};}
function setup(overrides: Partial<{assertMayActivate: () => Promise<boolean>; persistHold: () => Promise<void>}> = {}) {
  const owner = {}, persistHold = jest.fn(async () => {}), assertMayActivate = jest.fn(async () => true);
  const gate = new LegacyMaintenanceGate({binding, owner, persistHold, assertMayActivate, ...overrides}); gates.push(gate);
  const approval: LegacyGateApproval = {...binding, owner};
  return {gate, approval, persistHold, assertMayActivate};
}
async function active(overrides: Parameters<typeof setup>[0] = {}) {
  const env = setup(overrides); env.gate.boot(() => {}); await env.gate.activate(env.approval); return env;
}
const tick = async () => {await Promise.resolve(); await Promise.resolve(); await Promise.resolve();};
function http(method = 'GET', url = '/api/account') {
  const req = {method, url} as IncomingMessage;
  const res = {headersSent: false, writableEnded: false, writeHead: jest.fn(), end: jest.fn()} as unknown as ServerResponse;
  return {req, res};
}
afterEach(() => {for (const gate of gates.splice(0)) gate.close(); jest.useRealTimers();});

test('every controller boots HOLD and registration cannot open DB or keys', async () => {
  const {gate} = setup(), openRuntime = jest.fn(); gate.boot(openRuntime);
  expect(gate.snapshot()).toMatchObject({state: 'HOLD', started: false, inFlight: 0, externalWriters: 'UNVERIFIED', productionApproval: false});
  expect(openRuntime).not.toHaveBeenCalled();
  await expect(gate.run(openRuntime)).rejects.toThrow('ADMISSION_CLOSED');
  expect(await gate.background(openRuntime)).toBeUndefined(); expect(openRuntime).not.toHaveBeenCalled();
});

test('unexpected binding fields and getters cannot enter receipts or diagnostics', () => {
  const options = {owner: {}, persistHold: async () => {}, assertMayActivate: async () => true};
  expect(() => new LegacyMaintenanceGate({...options, binding: {...binding, privateValue: 'SYNTHETIC_SECRET'} as typeof binding}))
    .toThrow(/^LEGACY_MAINTENANCE_BINDING_INVALID$/);
  const get = jest.fn(() => {throw Error('SYNTHETIC_SECRET');});
  const guarded = {...binding}; Object.defineProperty(guarded, 'sourceSha', {get, enumerable: true});
  expect(() => new LegacyMaintenanceGate({...options, binding: guarded})).toThrow(/^LEGACY_MAINTENANCE_BINDING_INVALID$/);
  expect(get).not.toHaveBeenCalled();
});

test.each(['owner', 'serviceId', 'instanceId', 'sourceSha'])('activation requires exact %s capability binding', async field => {
  const {gate, approval, assertMayActivate} = setup(), startup = jest.fn(); gate.boot(startup);
  const wrong = {...approval, [field]: field === 'owner' ? {} : 'wrong'};
  await expect(gate.activate(wrong)).rejects.toThrow('APPROVAL_INVALID');
  expect(startup).not.toHaveBeenCalled(); expect(assertMayActivate).not.toHaveBeenCalled(); expect(gate.snapshot().state).toBe('HOLD');
});

test('failed activation precondition never invokes runtime and stays closed', async () => {
  const {gate, approval} = setup({assertMayActivate: async () => false}), startup = jest.fn(); gate.boot(startup);
  await expect(gate.activate(approval)).rejects.toThrow('ACTIVATION_FAILED');
  expect(startup).not.toHaveBeenCalled(); expect(gate.snapshot().state).toBe('FAILED');
});

test('close while activation check is pending never opens the runtime', async () => {
  const check = deferred<boolean>(), {gate, approval} = setup({assertMayActivate: () => check.promise}), startup = jest.fn(); gate.boot(startup);
  const activation = gate.activate(approval); gate.close(); check.resolve(true);
  await expect(activation).rejects.toThrow('ACTIVATION_FAILED'); expect(startup).not.toHaveBeenCalled(); expect(gate.snapshot().state).toBe('CLOSED');
});

test('startup is counted and new HTTP remains rejected until initialization ends', async () => {
  const start = deferred(), {gate, approval} = setup(); gate.boot(() => start.promise);
  const activation = gate.activate(approval); await tick();
  expect(gate.snapshot()).toMatchObject({state: 'STARTING', inFlight: 1});
  const work = jest.fn(), {req, res} = http(); gate.dispatch(req, res, work);
  expect(work).not.toHaveBeenCalled(); expect(res.writeHead).toHaveBeenCalledWith(503, expect.any(Object));
  start.resolve(); await activation; expect(gate.snapshot()).toMatchObject({state: 'ACTIVE', inFlight: 0});
});

test('startup failure is closed and emits only a fixed activation error', async () => {
  const {gate, approval} = setup(); gate.boot(() => {throw Error('SYNTHETIC_PRIVATE_VALUE');});
  await expect(gate.activate(approval)).rejects.toThrow(/^LEGACY_MAINTENANCE_ACTIVATION_FAILED$/);
  expect(gate.snapshot()).toMatchObject({state: 'FAILED', inFlight: 0});
});

test.each(['/health', '/readiness'])('HOLD %s is metadata-only while other methods and routes remain denied', route => {
  const {gate} = setup(), work = jest.fn(), {req, res} = http('GET', route); gate.dispatch(req, res, work);
  expect(work).not.toHaveBeenCalled(); expect(res.writeHead).toHaveBeenCalledWith(200, expect.any(Object));
  expect(JSON.parse((res.end as jest.Mock).mock.calls[0][0])).toEqual({status: 'HOLD', databaseReadiness: 'NOT_ASSESSED', productionApproval: false});
  for (const [method, url] of [['POST', route], ['GET', route + '?unsafe=1'], ['GET', '/api/ai']]) {
    const denied = http(method, url); gate.dispatch(denied.req, denied.res, work);
    expect(denied.res.writeHead).toHaveBeenCalledWith(503, expect.any(Object));
  }
});

test('drain closes root admission synchronously before HOLD persistence and waits for acknowledgement', async () => {
  const saved = deferred(), {gate, approval} = await active({persistHold: () => saved.promise}), work = jest.fn();
  const drain = gate.beginDrain(approval, {timeoutMs: 1000});
  expect(gate.snapshot().state).toBe('DRAINING');
  await expect(gate.run(work)).rejects.toThrow('ADMISSION_CLOSED'); await gate.background(work); expect(work).not.toHaveBeenCalled();
  await tick(); expect(gate.snapshot().state).toBe('DRAINING'); saved.resolve();
  const receipt = await drain; expect(gate.isReceiptCurrent(receipt)).toBe(true);
  expect(receipt).toMatchObject({...binding, scope: 'LOCAL_PROCESS_ONLY', productionApproval: false});
});

test('persisted HOLD failure cannot issue a receipt even with zero work', async () => {
  const {gate, approval} = await active({persistHold: async () => {throw Error('private path');}});
  await expect(gate.beginDrain(approval, {timeoutMs: 1000})).rejects.toThrow(/^LEGACY_MAINTENANCE_HOLD_PERSISTENCE_FAILED$/);
  expect(gate.snapshot().state).toBe('FAILED');
});

test('HTTP timeout does not release the underlying provider/body/final commit operation', async () => {
  const {gate, approval} = await active(), provider = deferred(), body = deferred(), timeout = deferred<string>(); let committed = false;
  const request = gate.run(async () => Promise.race([
    gate.trackAwait(async () => {await provider.promise; await gate.trackAwait(() => body.promise); committed = true; return 'success';}), timeout.promise,
  ]));
  timeout.resolve('timeout'); expect(await request).toBe('timeout');
  const drain = gate.beginDrain(approval, {timeoutMs: 1000}); await tick();
  expect(gate.snapshot()).toMatchObject({state: 'DRAINING', inFlight: 1});
  provider.resolve(); await tick(); expect(committed).toBe(false); expect(gate.snapshot().inFlight).toBeGreaterThan(0);
  body.resolve(); const receipt = await drain; expect(committed).toBe(true); expect(gate.isReceiptCurrent(receipt)).toBe(true);
});

test('tracked descendants still count after parent callback has completed', async () => {
  const {gate, approval} = await active(), child = deferred(); let detached!: Promise<void>;
  await gate.run(() => {detached = gate.trackAwait(() => child.promise);});
  expect(gate.snapshot().inFlight).toBe(1); const drain = gate.beginDrain(approval, {timeoutMs: 1000});
  child.resolve(); await detached; expect(gate.isReceiptCurrent(await drain)).toBe(true);
});

test('escaped async context cannot start new work after its real parent finishes', async () => {
  const {gate} = await active(), signal = deferred(); let late!: Promise<unknown>; const work = jest.fn();
  await gate.run(() => {late = signal.promise.then(() => gate.trackAwait(work));});
  signal.resolve(); await expect(late).rejects.toThrow('CONTEXT_CLOSED'); expect(work).not.toHaveBeenCalled();
  await expect(gate.trackAwait(work)).rejects.toThrow('CONTEXT_CLOSED');
});

test('active background keeps its whole promise and failure rejects drain before a receipt', async () => {
  const {gate, approval} = await active(), deferredWork = deferred();
  const work = gate.background(() => deferredWork.promise); const observed = work.catch(e => e.message);
  const drain = gate.beginDrain(approval, {timeoutMs: 1000}); const failure = drain.catch(e => e.message); await tick();
  deferredWork.reject(Error('SYNTHETIC_SENSITIVE_DETAIL'));
  expect(await observed).toBe('LEGACY_MAINTENANCE_BACKGROUND_FAILED');
  expect(await failure).toBe('LEGACY_MAINTENANCE_BACKGROUND_FAILED'); expect(gate.snapshot().state).toBe('FAILED');
});

test('failed HTTP root cannot leave a successful drain receipt', async () => {
  const {gate, approval} = await active(), work = deferred(), request = gate.run(() => work.promise).catch(() => {});
  const drain = gate.beginDrain(approval, {timeoutMs: 1000}).catch(e => e.message); await tick(); work.reject(Error('failure'));
  await request; expect(await drain).toBe('LEGACY_MAINTENANCE_ROOT_FAILED'); expect(gate.snapshot().state).toBe('FAILED');
});

test('timeout stays failed and late settlement does not invent quiescence or resume', async () => {
  jest.useFakeTimers(); const {gate, approval} = await active(), body = deferred();
  const work = gate.run(() => body.promise); const drain = gate.beginDrain(approval, {timeoutMs: 20}).catch(e => e.message);
  await tick(); jest.advanceTimersByTime(21); expect(await drain).toBe('LEGACY_MAINTENANCE_DRAIN_TIMEOUT');
  expect(gate.snapshot()).toMatchObject({state: 'FAILED', inFlight: 1}); body.resolve(); await work;
  expect(gate.snapshot()).toMatchObject({state: 'FAILED', inFlight: 0}); await expect(gate.activate(approval)).rejects.toThrow('ACTIVATION_STATE_INVALID');
});

test('deadline is checked when synchronous work prevents timeout delivery', async () => {
  jest.useFakeTimers(); const {gate, approval} = await active(), work = deferred(); const running = gate.run(() => work.promise);
  const drain = gate.beginDrain(approval, {timeoutMs: 20}).catch(e => e.message); await tick();
  jest.setSystemTime(Date.now() + 21); work.resolve(); await running;
  expect(await drain).toBe('LEGACY_MAINTENANCE_DRAIN_TIMEOUT');
});

test('abort closes admission and never cancels evidence of an outstanding real request', async () => {
  const {gate, approval} = await active(), work = deferred(), abort = new AbortController(); const running = gate.run(() => work.promise);
  const drain = gate.beginDrain(approval, {timeoutMs: 1000, signal: abort.signal}).catch(e => e.message); abort.abort();
  expect(await drain).toBe('LEGACY_MAINTENANCE_DRAIN_ABORTED'); expect(gate.snapshot().inFlight).toBe(1); work.resolve(); await running;
});

test('close invalidates receipts and cannot clear live counters', async () => {
  const first = await active(), firstReceipt = await first.gate.beginDrain(first.approval, {timeoutMs: 1000});
  first.gate.close(); expect(first.gate.isReceiptCurrent(firstReceipt)).toBe(false);
  const {gate, approval} = await active(), work = deferred(), running = gate.run(() => work.promise);
  const drain = gate.beginDrain(approval, {timeoutMs: 1000}).catch(e => e.message); gate.close();
  expect(await drain).toBe('LEGACY_MAINTENANCE_CLOSED'); expect(gate.snapshot().inFlight).toBe(1); work.resolve(); await running;
});

test('closing before the persistence microtask prevents a new stale HOLD write', async () => {
  const {gate, approval, persistHold} = await active();
  const drain = gate.beginDrain(approval, {timeoutMs: 1000}).catch(e => e.message); gate.close();
  expect(await drain).toBe('LEGACY_MAINTENANCE_CLOSED'); await tick(); expect(persistHold).not.toHaveBeenCalled();
  const generation = gate.snapshot().generation; gate.close(); expect(gate.snapshot().generation).toBe(generation);
});

test('same-looking copied or old-instance receipt cannot resume a controller', async () => {
  const env = await active(), receipt = await env.gate.beginDrain(env.approval, {timeoutMs: 1000});
  await expect(env.gate.activate(env.approval, {...receipt})).rejects.toThrow('ACTIVATION_STATE_INVALID');
  const other = await active(); const otherReceipt = await other.gate.beginDrain(other.approval, {timeoutMs: 1000});
  expect(other.gate.isReceiptCurrent(receipt)).toBe(false); expect(env.gate.isReceiptCurrent(otherReceipt)).toBe(false);
  await env.gate.activate(env.approval, receipt); expect(env.gate.isReceiptCurrent(receipt)).toBe(false); expect(env.gate.snapshot().state).toBe('ACTIVE');
});

test('explicit resume rechecks approval without rerunning runtime initialization', async () => {
  const {gate, approval, assertMayActivate} = setup(), startup = jest.fn(); gate.boot(startup); await gate.activate(approval);
  const receipt = await gate.beginDrain(approval, {timeoutMs: 1000}); await gate.activate(approval, receipt);
  expect(startup).toHaveBeenCalledTimes(1); expect(assertMayActivate).toHaveBeenCalledTimes(2);
});

test('a newly constructed controller never restores ACTIVE from an earlier controller', async () => {
  const previous = await active(); const next = setup(); expect(previous.gate.snapshot().state).toBe('ACTIVE'); expect(next.gate.snapshot().state).toBe('HOLD');
});

test('invalid drain scope or timeout does not trigger persistence or close active traffic', async () => {
  const {gate, approval, persistHold} = await active();
  expect(() => gate.beginDrain({...approval, owner: {}}, {timeoutMs: 10})).toThrow('APPROVAL_INVALID');
  for (const timeoutMs of [0, -1, 60_001, NaN]) await expect(gate.beginDrain(approval, {timeoutMs})).rejects.toThrow('TIMEOUT_INVALID');
  expect(persistHold).not.toHaveBeenCalled(); expect(gate.snapshot().state).toBe('ACTIVE');
});

test('singleton wrappers remain HOLD before installation then transfer deferred boot once', async () => {
  let module!: typeof import('../../scripts/recovery/legacyMaintenanceGate');
  jest.isolateModules(() => {module = require('../../scripts/recovery/legacyMaintenanceGate');});
  const work = jest.fn(); module.boot(work); expect(work).not.toHaveBeenCalled();
  await expect(module.trackAwait(work)).rejects.toThrow('NOT_INSTALLED'); expect(await module.background(work)).toBeUndefined();
  const held = http(); module.dispatch(held.req, held.res, work); expect(held.res.writeHead).toHaveBeenCalledWith(503, expect.any(Object));
  const owner = {}, gate = new module.LegacyMaintenanceGate({binding, owner, assertMayActivate: async () => true, persistHold: async () => {}}); gates.push(gate);
  module.installLegacyMaintenanceGate(gate); expect(work).not.toHaveBeenCalled(); await gate.activate({...binding, owner});
  expect(work).toHaveBeenCalledTimes(1); expect(() => module.installLegacyMaintenanceGate(gate)).toThrow('INSTALL_INVALID');
  await expect(module.background(() => 17)).resolves.toBe(17);
  await expect(gate.run(() => module.trackAwait(() => 19))).resolves.toBe(19);
  module.close(); expect(gate.snapshot().state).toBe('CLOSED');
  await expect(gate.run(work)).rejects.toThrow('ADMISSION_CLOSED');
});
