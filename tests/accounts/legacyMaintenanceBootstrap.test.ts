import {createServer, request, type Server} from 'http';
import http from 'http';
import {mkdtempSync} from 'fs';
import {join} from 'path';
import {adaptUnlistenedLegacyServer, createLegacyMaintenanceBootstrap, type LegacyHoldPort} from '../../scripts/recovery/legacyMaintenanceBootstrap';
import type {LegacyMaintenanceGate} from '../../scripts/recovery/legacyMaintenanceGate';
import {openLegacyHoldStore} from '../../scripts/recovery/legacyHoldStore';

const binding = {serviceId: 'synthetic-account', instanceId: 'synthetic-instance', sourceSha: 'a'.repeat(40)};
function deferred<T = void>() {let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {resolve = yes; reject = no;}); return {promise, resolve, reject};}
const flush = async () => {for (let i = 0; i < 8; i++) await Promise.resolve();};
const active: Array<ReturnType<typeof createLegacyMaintenanceBootstrap>> = [];
afterEach(async () => {for (const item of active.splice(0)) await item.close().catch(() => {});});

function fixture(input: {work?: () => Promise<void>; loadWait?: Promise<void>; loadFailure?: boolean; persist?: () => Promise<void>; bootId?: string; secondIdentityWait?: Promise<void>;
  startupWork?: Promise<void>; thirdIdentityMismatch?: boolean} = {}) {
  const owner = {}, bootId = input.bootId || 'synthetic-boot';
  let actual = {...binding}, invalidHold = false, snapshotBoot = bootId, runtimeGate: LegacyMaintenanceGate | undefined;
  let backend: Server | undefined, loads = 0, requests = 0, identities = 0;
  const cleanupStates: string[] = [], persistence: unknown[] = [];
  const hold: LegacyHoldPort = {bootId,
    snapshot: () => ({state: 'HOLD', bootId: snapshotBoot, binding: {...binding}, productionApproval: false}),
    assertCurrent() {if (invalidHold) throw Error('SYNTHETIC_HOLD_INVALID');},
    async persistHold(record) {persistence.push(record); await input.persist?.();},
  };
  const app = createLegacyMaintenanceBootstrap({binding, owner, hold,
    readIdentity: async () => {
      if (++identities === 2) await input.secondIdentityWait;
      return identities === 3 && input.thirdIdentityMismatch ? {...actual, instanceId: 'replaced'} : actual;
    },
    loadRuntime: async ({gate}) => {
      loads++; runtimeGate = gate;
      if (input.loadFailure) throw Error('SYNTHETIC_PRIVATE_STARTUP_DETAIL');
      await input.loadWait;
      if (input.startupWork) void gate.trackAwait(() => input.startupWork!).catch(() => {});
      backend = createServer((req, res) => gate.dispatch(req, res, async () => {
        requests++; await input.work?.(); res.writeHead(200, {'Content-Type': 'application/json'}); res.end('{"synthetic":true}');
      }));
      return adaptUnlistenedLegacyServer(backend, () => {cleanupStates.push(gate.snapshot().state);});
    },
  });
  active.push(app);
  return {app, approval: {...binding, owner, bootId}, hold, persistence, cleanupStates,
    changeIdentity: () => {actual = {...actual, instanceId: 'replaced-instance'};}, invalidateHold: () => {invalidHold = true;},
    changeSnapshotBoot: () => {snapshotBoot = 'other-boot';}, loads: () => loads, requests: () => requests,
    backend: () => backend!, gate: () => runtimeGate!};
}
function get(port: number, path = '/health', method = 'GET') {
  return new Promise<{status: number; body: string}>((resolve, reject) => {
    const req = request({hostname: '127.0.0.1', port, path, method}, res => {
      let body = ''; res.setEncoding('utf8'); res.on('data', chunk => {body += chunk;});
      res.on('end', () => resolve({status: res.statusCode!, body}));
    });
    req.on('error', reject); req.end();
  });
}
async function listen(s: ReturnType<typeof fixture>) {return (await s.app.listen({host: '127.0.0.1', port: 0})).port;}

test('real cold front serves HOLD health and refuses control/business without importing runtime', async () => {
  const s = fixture(), port = await listen(s);
  const health = await get(port); expect(health.status).toBe(200);
  expect(JSON.parse(health.body)).toEqual({status: 'HOLD', applicationReady: false, databaseReadiness: 'NOT_ASSESSED', productionApproval: false});
  expect((await get(port, '/maintenance/activate', 'POST')).status).toBe(503);
  expect((await get(port, '/work', 'POST')).status).toBe(503);
  expect(s.loads()).toBe(0); expect(s.requests()).toBe(0);
});

test.each(['owner', 'bootId', 'instanceId'] as const)('wrong %s approval cannot load legacy code', async field => {
  const s = fixture(); await listen(s);
  const approval = {...s.approval, [field]: field === 'owner' ? {} : 'wrong'};
  await expect(s.app.activate(approval)).rejects.toThrow('APPROVAL_INVALID');
  expect(s.loads()).toBe(0); expect(s.app.snapshot().state).toBe('HOLD');
});

test('actual instance mismatch rejects activation before any legacy imports', async () => {
  const s = fixture(); await listen(s); s.changeIdentity();
  await expect(s.app.activate(s.approval)).rejects.toThrow('ACTIVATION_FAILED');
  expect(s.loads()).toBe(0); expect(s.app.snapshot().state).toBe('CLOSED');
});

test('hold identity mutation rejects activation before loading', async () => {
  const s = fixture(); await listen(s); s.changeSnapshotBoot();
  await expect(s.app.activate(s.approval)).rejects.toThrow('ACTIVATION_FAILED'); expect(s.loads()).toBe(0);
});

test('delayed lazy load leaves the cold health listener available until activation finishes', async () => {
  const loading = deferred(), s = fixture({loadWait: loading.promise}), port = await listen(s);
  const activation = s.app.activate(s.approval); await flush();
  expect(s.app.snapshot().state).toBe('STARTING'); expect(JSON.parse((await get(port)).body).applicationReady).toBe(false);
  expect((await get(port, '/work')).status).toBe(503);
  loading.resolve(); await activation;
  expect((await get(port, '/work')).status).toBe(200); expect(s.requests()).toBe(1);
  expect(s.backend().listening).toBe(false); expect(s.backend().address()).toBeNull();
});

test('startup exception stays fail closed and does not reveal the exception body', async () => {
  const s = fixture({loadFailure: true}), port = await listen(s);
  await expect(s.app.activate(s.approval)).rejects.toThrow('LEGACY_BOOTSTRAP_ACTIVATION_FAILED');
  expect((await get(port, '/work')).body).not.toContain('SYNTHETIC_PRIVATE');
  expect(s.app.snapshot().state).toBe('CLOSED');
});

test('close during the final identity check cannot start a later legacy import', async () => {
  const validation = deferred(), s = fixture({secondIdentityWait: validation.promise}); await listen(s);
  const activation = s.app.activate(s.approval), rejected = expect(activation).rejects.toThrow('ACTIVATION_FAILED');
  await flush(); expect(s.app.snapshot().state).toBe('STARTING'); expect(s.loads()).toBe(0);
  await expect(s.app.close()).rejects.toThrow('RUNTIME_WORK_PENDING');
  validation.resolve(); await rejected; expect(s.loads()).toBe(0); await s.app.close();
});

test('original async writer hooks retain work while the front is draining and deny later requests', async () => {
  const body = deferred(), entered = deferred();
  const s = fixture({work: async () => {entered.resolve(); await body.promise;}}), port = await listen(s);
  await s.app.activate(s.approval);
  const response = get(port, '/work'); await entered.promise;
  const drain = s.app.drain(s.approval, {timeoutMs: 1000}); await flush();
  expect(s.persistence).toHaveLength(1); expect(s.app.snapshot()).toMatchObject({state: 'DRAINING', inFlight: 1});
  expect((await get(port, '/other')).status).toBe(503);
  body.resolve(); expect((await response).status).toBe(200);
  const receipt = await drain; expect(s.app.isReceiptCurrent(receipt)).toBe(true); expect(receipt.productionApproval).toBe(false);
});

test('failed persistent HOLD cannot issue a receipt and still denies requests', async () => {
  const s = fixture({persist: async () => {throw Error('SYNTHETIC_FSYNC_FAILURE');}}), port = await listen(s);
  await s.app.activate(s.approval);
  await expect(s.app.drain(s.approval, {timeoutMs: 1000})).rejects.toThrow('HOLD_PERSISTENCE_FAILED');
  expect((await get(port, '/work')).status).toBe(503); expect(s.app.snapshot().state).toBe('FAILED');
});

test('drain timeout remains closed to work after the original operation eventually settles', async () => {
  const body = deferred(), entered = deferred(), s = fixture({work: async () => {entered.resolve(); await body.promise;}});
  const port = await listen(s); await s.app.activate(s.approval);
  const request = get(port, '/work'); await entered.promise;
  await expect(s.app.drain(s.approval, {timeoutMs: 20})).rejects.toThrow('DRAIN_TIMEOUT');
  body.resolve(); await request; expect((await get(port, '/other')).status).toBe(503);
  expect(s.app.snapshot().state).toBe('FAILED');
});

test('instance change during drain invalidates the completed local process receipt', async () => {
  const s = fixture(), port = await listen(s); await s.app.activate(s.approval); s.changeIdentity();
  await expect(s.app.drain(s.approval, {timeoutMs: 1000})).rejects.toThrow('DRAIN_VERIFICATION_FAILED');
  expect(s.app.snapshot().state).toBe('CLOSED'); expect((await get(port, '/work')).status).toBe(503);
});

test.each(['close', 'error'] as const)('backend %s invalidates a drain receipt without restarting', async event => {
  const s = fixture(); await listen(s); await s.app.activate(s.approval);
  const receipt = await s.app.drain(s.approval, {timeoutMs: 1000});
  s.backend().emit(event, Error('SYNTHETIC_BACKEND_EVENT'));
  expect(s.app.isReceiptCurrent(receipt)).toBe(false); expect(s.app.snapshot().state).toBe('CLOSED');
});

test('front close invalidates the gate before original runtime cleanup and is idempotent', async () => {
  const s = fixture(); await listen(s); await s.app.activate(s.approval);
  await s.app.close(); await s.app.close();
  expect(s.cleanupStates).toEqual(['CLOSED']); expect(s.app.snapshot().state).toBe('CLOSED');
});

test('new bootstrap never resumes ACTIVE or trusts an older boot approval', async () => {
  const first = fixture({bootId: 'first'}); await listen(first); await first.app.activate(first.approval); await first.app.close();
  const next = fixture({bootId: 'next'}), port = await listen(next);
  expect(JSON.parse((await get(port)).body).status).toBe('HOLD'); expect(next.loads()).toBe(0);
  await expect(next.app.activate({...next.approval, bootId: first.approval.bootId})).rejects.toThrow('APPROVAL_INVALID');
});

test('changed original request listener is rejected instead of forwarding to an unverified handler', async () => {
  const s = fixture(), port = await listen(s); await s.app.activate(s.approval);
  s.backend().removeAllListeners('request'); s.backend().on('request', (_req, res) => res.end('unverified'));
  const response = await get(port, '/work'); expect(response.status).toBe(503); expect(response.body).not.toContain('unverified');
  expect(s.app.snapshot().state).toBe('FAILED');
});

test('invalid persistent state closes admission on the next health/control boundary', async () => {
  const s = fixture(), port = await listen(s); await s.app.activate(s.approval); s.invalidateHold();
  expect((await get(port, '/work')).status).toBe(503); expect(s.app.snapshot().state).toBe('CLOSED');
  expect(s.requests()).toBe(0);
});

test('copied resume receipt closes the gate before cleanup and invalidates the original', async () => {
  const s = fixture(); await listen(s); await s.app.activate(s.approval);
  const receipt = await s.app.drain(s.approval, {timeoutMs: 1000});
  await expect(s.app.activate(s.approval, {...receipt})).rejects.toThrow('ACTIVATION_FAILED');
  expect(s.app.isReceiptCurrent(receipt)).toBe(false); expect(s.cleanupStates).toEqual(['CLOSED']);
});

test('corrupt HOLD immediately closes gate when drain is requested, before any next HTTP request', async () => {
  const s = fixture(); await listen(s); await s.app.activate(s.approval); s.invalidateHold();
  await expect(s.app.drain(s.approval, {timeoutMs: 1000})).rejects.toThrow('HOLD_INVALID');
  expect(s.app.snapshot().state).toBe('CLOSED');
  await expect(s.gate().run(async () => {})).rejects.toThrow('ADMISSION_CLOSED');
});

test('public close preserves stores for a timed-out HTTP descendant until an explicit later cleanup', async () => {
  const body = deferred();
  const s = fixture({work: async () => {
    await Promise.race([s.gate().trackAwait(() => body.promise), Promise.reject(Error('SYNTHETIC_HTTP_TIMEOUT'))]).catch(() => {});
  }});
  const port = await listen(s); await s.app.activate(s.approval);
  expect((await get(port, '/work')).status).toBe(200); expect(s.app.snapshot().inFlight).toBe(1);
  await expect(s.app.close()).rejects.toThrow('RUNTIME_WORK_PENDING');
  expect(s.cleanupStates).toEqual([]); expect(s.app.snapshot()).toMatchObject({state: 'CLOSED', inFlight: 1, runtimeCleanup: 'WAITING_FOR_WORK'});
  body.resolve(); await flush(); expect(s.app.snapshot().inFlight).toBe(0); expect(s.cleanupStates).toEqual([]);
  await s.app.close(); expect(s.cleanupStates).toEqual(['CLOSED']);
});

test('front listener error invalidates admission but cannot close stores under a pending callback', async () => {
  const original = http.createServer; let front: Server | undefined;
  const spy = jest.spyOn(http, 'createServer').mockImplementation((...args: Parameters<typeof original>) => {
    const result = original(...args); front ||= result; return result;
  });
  const body = deferred();
  const s = fixture({work: async () => {
    await Promise.race([s.gate().trackAwait(() => body.promise), Promise.resolve()]);
  }});
  try {
    const port = await listen(s); await s.app.activate(s.approval); await get(port, '/work');
    expect(s.app.snapshot().inFlight).toBe(1);
    front!.emit('error', Error('SYNTHETIC_FRONT_ERROR')); await flush();
    expect(s.app.snapshot()).toMatchObject({state: 'CLOSED', runtimeCleanup: 'WAITING_FOR_WORK'}); expect(s.cleanupStates).toEqual([]);
    body.resolve(); await flush(); expect(s.cleanupStates).toEqual([]);
    await s.app.close(); expect(s.cleanupStates).toEqual(['CLOSED']);
  } finally {spy.mockRestore(); body.resolve(); await flush(); await s.app.close();}
});

test('startup verification failure preserves stores while an actual startup descendant is pending', async () => {
  const body = deferred(), s = fixture({startupWork: body.promise, thirdIdentityMismatch: true}); await listen(s);
  await expect(s.app.activate(s.approval)).rejects.toThrow('RUNTIME_WORK_PENDING');
  expect(s.cleanupStates).toEqual([]); expect(s.app.snapshot()).toMatchObject({state: 'CLOSED', inFlight: 1});
  body.resolve(); await flush(); expect(s.cleanupStates).toEqual([]);
  await s.app.close(); expect(s.cleanupStates).toEqual(['CLOSED']);
});

test('concrete fsynced HOLD store and new bootstrap restart in HOLD with a different boot identity', async () => {
  // This dedicated synthetic journal is preserved as local evidence. No real
  // DB, key, production path or earlier fixture is accessed or deleted.
  const directory = mkdtempSync(join(process.cwd(), 'artifacts', 'legacy-bootstrap-restart-'));
  const make = (hold: LegacyHoldPort) => {
    const owner = {}; let imports = 0;
    const app = createLegacyMaintenanceBootstrap({binding, owner, hold, readIdentity: async () => ({...binding}),
      loadRuntime: async ({gate}) => {
        imports++;
        return adaptUnlistenedLegacyServer(createServer((req, res) => gate.dispatch(req, res, () => res.end('synthetic'))), () => {});
      }});
    active.push(app); return {app, imports: () => imports, approval: {...binding, owner, bootId: hold.bootId}};
  };
  const firstHold = await openLegacyHoldStore({directory, binding, mode: 'synthetic'});
  let nextHold: Awaited<ReturnType<typeof openLegacyHoldStore>> | undefined;
  try {
    const first = make(firstHold);
    await first.app.listen({host: '127.0.0.1', port: 0}); await first.app.activate(first.approval);
    const receipt = await first.app.drain(first.approval, {timeoutMs: 1000});
    expect(firstHold.snapshot()).toMatchObject({state: 'HOLD', generation: receipt.generation});
    await first.app.close(); firstHold.close();
    nextHold = await openLegacyHoldStore({directory, binding, mode: 'synthetic'});
    const next = make(nextHold), address = await next.app.listen({host: '127.0.0.1', port: 0});
    expect(nextHold.bootId).not.toBe(firstHold.bootId); expect(next.imports()).toBe(0);
    expect(JSON.parse((await get(address.port)).body)).toMatchObject({status: 'HOLD', applicationReady: false});
    await expect(next.app.activate({...next.approval, bootId: firstHold.bootId})).rejects.toThrow('APPROVAL_INVALID');
    expect(next.app.isReceiptCurrent(receipt)).toBe(false); await next.app.close();
  } finally {nextHold?.close(); firstHold.close();}
});
