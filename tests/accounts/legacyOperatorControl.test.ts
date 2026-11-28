import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import {createLegacyOperatorController, decodeLegacyOperatorFrame, openLegacyOperatorControl, sendLegacyOperatorCommand, type LegacyOperatorIdentity, type LegacyOperatorRequest} from '../../scripts/recovery/legacyOperatorControl';
import {adaptUnlistenedLegacyServer, createLegacyMaintenanceBootstrap} from '../../scripts/recovery/legacyMaintenanceBootstrap';
import type {LegacyMaintenanceGate} from '../../scripts/recovery/legacyMaintenanceGate';

const identity: LegacyOperatorIdentity = {serviceId: 'synthetic-account', instanceId: 'synthetic-instance', sourceSha: 'a'.repeat(40), artifactSha256: 'b'.repeat(64), bootId: 'synthetic-boot'};
const binding = {serviceId: identity.serviceId, instanceId: identity.instanceId, sourceSha: identity.sourceSha};
const request = (command: LegacyOperatorRequest['command'], sequence?: number, extra: object = {}): LegacyOperatorRequest => ({version: 1, command, identity, ...(sequence === undefined ? {} : {sequence}), ...extra});
function deferred() {let resolve!: () => void; const promise = new Promise<void>(yes => {resolve = yes;}); return {promise, resolve};}
const flush = async () => {for (let i = 0; i < 16; i++) await Promise.resolve();};
function synthetic(options: {wait?: Promise<void>; failActivation?: boolean; actual?: () => Promise<LegacyOperatorIdentity>; timeout?: number; boundary?: () => void} = {}) {
  let state = 'HOLD', inFlight = 0, receipt: any, activateCalls = 0, closeCalls = 0, drainCalls = 0;
  const owner = {}, passed: any[] = [];
  const target: any = {
    snapshot: () => ({...binding, bootId: identity.bootId, state, inFlight}),
    async activate(approval: unknown, resume?: unknown) {passed.push(approval); activateCalls++;
      if (state === 'DRAINED' && resume !== receipt) throw Error('SYNTHETIC_BAD_RECEIPT');
      inFlight++; try {await options.wait; if (options.failActivation) throw Error('PRIVATE_SYNTHETIC_SECRET_MUST_NOT_APPEAR'); if (state !== 'CLOSED') state = 'ACTIVE';} finally {inFlight--;}
    },
    async drain() {drainCalls++; state = 'DRAINED'; receipt = {...binding, generation: drainCalls, scope: 'LOCAL_PROCESS_ONLY', productionApproval: false}; return receipt;},
    isReceiptCurrent: (value: unknown) => state === 'DRAINED' && value === receipt,
    async close() {closeCalls++; state = 'CLOSED'; if (inFlight) throw Error('LEGACY_BOOTSTRAP_RUNTIME_WORK_PENDING');},
  };
  const controller = createLegacyOperatorController({identity, owner, target, readActualIdentity: options.actual ?? (async () => identity), assertBoundary: options.boundary ?? (() => {}), commandTimeoutMs: options.timeout ?? 1000});
  return {controller, target, owner, passed, counts: () => ({activateCalls, closeCalls, drainCalls})};
}

test('cold status is read-only and explicit activate/drain/resume retains the private owner and real receipt', async () => {
  const s = synthetic(); expect(await s.controller.dispatch(request('status'))).toMatchObject({ok: true, state: 'HOLD', nextSequence: 1});
  expect(s.counts().activateCalls).toBe(0);
  expect(await s.controller.dispatch(request('activate', 1))).toMatchObject({ok: true, state: 'ACTIVE', nextSequence: 2, busy: false});
  const drained = await s.controller.dispatch(request('drain', 2, {timeoutMs: 500}));
  expect(drained).toMatchObject({ok: true, state: 'DRAINED', inFlight: 0});
  expect(drained).not.toHaveProperty('generation'); expect(JSON.stringify(drained)).not.toContain('owner');
  const receiptId = (drained as any).receiptId; expect(receiptId).toMatch(/^[a-f0-9-]{36}$/);
  expect(await s.controller.dispatch(request('resume', 3, {receiptId}))).toMatchObject({ok: true, state: 'ACTIVE', nextSequence: 4});
  expect(s.passed.every(p => p.owner === s.owner)).toBe(true); expect(s.counts()).toEqual({activateCalls: 2, closeCalls: 0, drainCalls: 1});
  await s.controller.close();
});

test.each(['serviceId', 'instanceId', 'sourceSha', 'artifactSha256', 'bootId'] as const)('wrong %s request binding cannot mutate or close the runtime', async key => {
  const s = synthetic(), changed = {...identity, [key]: key.endsWith('Sha') ? 'c'.repeat(40) : key === 'artifactSha256' ? 'c'.repeat(64) : 'wrong'};
  expect(await s.controller.dispatch({...request('activate', 1), identity: changed})).toMatchObject({ok: false, code: 'BINDING_OR_FIELDS_INVALID', state: 'HOLD'});
  expect(s.counts()).toEqual({activateCalls: 0, closeCalls: 0, drainCalls: 0}); await s.controller.close();
});

test('replay, skipped sequence and stale drain handle are refused without consuming the next operation', async () => {
  const s = synthetic(); await s.controller.dispatch(request('activate', 1));
  expect(await s.controller.dispatch(request('activate', 1))).toMatchObject({code: 'REPLAY_OR_SEQUENCE', nextSequence: 2});
  expect(await s.controller.dispatch(request('drain', 3, {timeoutMs: 100}))).toMatchObject({code: 'REPLAY_OR_SEQUENCE'});
  const drained: any = await s.controller.dispatch(request('drain', 2, {timeoutMs: 100}));
  expect(await s.controller.dispatch(request('resume', 3, {receiptId: 'copied-or-stale'}))).toMatchObject({code: 'RECEIPT_INVALID', state: 'DRAINED', nextSequence: 3});
  expect(await s.controller.dispatch(request('resume', 3, {receiptId: drained.receiptId}))).toMatchObject({ok: true});
  expect(await s.controller.dispatch(request('resume', 3, {receiptId: drained.receiptId}))).toMatchObject({code: 'REPLAY_OR_SEQUENCE'}); await s.controller.close();
});

test('unexpected fields, accessors and prototype input never execute', async () => {
  const s = synthetic(); let read = false;
  const accessor = {version: 1, get command() {read = true; return 'activate';}, identity, sequence: 1};
  const inherited = Object.create({get command() {read = true; return 'activate';}});
  expect(await s.controller.dispatch(accessor)).toMatchObject({code: 'INVALID_REQUEST'});
  expect(await s.controller.dispatch(inherited)).toMatchObject({code: 'INVALID_REQUEST'});
  expect(await s.controller.dispatch({...request('activate', 1), arbitrary: 'secret'})).toMatchObject({code: 'BINDING_OR_FIELDS_INVALID'});
  expect(read).toBe(false); expect(s.counts().activateCalls).toBe(0); await s.controller.close();
});

test('wire framing rejects duplicate keys, appended commands, oversized and invalid UTF8 input', () => {
  const valid = JSON.stringify(request('status')) + '\n'; expect(decodeLegacyOperatorFrame(Buffer.from(valid))).toEqual(request('status'));
  for (const text of ['{"command":"status","command":"activate"}\n', valid + valid, valid.trim(), ' '.repeat(2049), 'null\n\n']) {
    expect(() => decodeLegacyOperatorFrame(Buffer.from(text))).toThrow('FRAME_INVALID');
  }
  expect(() => decodeLegacyOperatorFrame(Buffer.from([0x22, 0xff, 0x22, 0x0a]))).toThrow('FRAME_INVALID');
});

test('actual identity is checked again after activation and a changed artifact closes admission', async () => {
  let reads = 0; const s = synthetic({actual: async () => ++reads === 1 ? identity : {...identity, artifactSha256: 'c'.repeat(64)}});
  const result = await s.controller.dispatch(request('activate', 1));
  expect(result).toMatchObject({ok: false, code: 'CONTROL_FAILED_HELD', state: 'CLOSED'}); expect(s.counts().activateCalls).toBe(1);
  await s.controller.close();
});

test.each(['actual', 'boundary'])('%s identity failure closes admission without exposing details', async mode => {
  const s = synthetic(mode === 'actual' ? {actual: async () => ({...identity, instanceId: 'replaced'})} : {boundary: () => {throw Error('PRIVATE_PATH_OR_KEY');}});
  const result = await s.controller.dispatch(request('activate', 1));
  expect(result).toMatchObject({ok: false, code: 'CONTROL_FAILED_HELD', state: 'CLOSED'});
  expect(JSON.stringify(result)).not.toContain('PRIVATE'); expect(s.counts().activateCalls).toBe(0); await s.controller.close();
});

test('command timeout keeps the serialized mutation lane busy until actual settlement', async () => {
  const work = deferred(), s = synthetic({wait: work.promise, timeout: 20});
  const result = await s.controller.dispatch(request('activate', 1));
  expect(result).toMatchObject({code: 'TIMEOUT_HELD', state: 'CLOSED', busy: true, inFlight: 1});
  await flush(); expect(s.controller.snapshot()).toMatchObject({busy: true, cleanupDeferred: true});
  expect(await s.controller.dispatch(request('activate', 2))).toMatchObject({code: 'CLOSED'});
  work.resolve(); await flush(); expect(s.controller.snapshot()).toMatchObject({busy: false, state: 'CLOSED', inFlight: 0});
  await s.controller.close(); expect(s.controller.snapshot().cleanupDeferred).toBe(false);
});

test('concurrent mutation is rejected while readonly status can observe pending startup', async () => {
  const work = deferred(), s = synthetic({wait: work.promise}); const activating = s.controller.dispatch(request('activate', 1)); await flush();
  expect(await s.controller.dispatch(request('activate', 2))).toMatchObject({code: 'BUSY'});
  expect(await s.controller.dispatch(request('status'))).toMatchObject({ok: true, busy: true, inFlight: 1});
  work.resolve(); expect(await activating).toMatchObject({ok: true, busy: false}); await s.controller.close();
});

test('activation failure returns a fixed code and cannot be retried through a new sequence', async () => {
  const s = synthetic({failActivation: true}); const result = await s.controller.dispatch(request('activate', 1));
  expect(result).toMatchObject({code: 'CONTROL_FAILED_HELD', state: 'CLOSED'}); expect(JSON.stringify(result)).not.toContain('PRIVATE_SYNTHETIC');
  expect(await s.controller.dispatch(request('activate', 2))).toMatchObject({code: 'CLOSED'}); expect(s.counts().activateCalls).toBe(1); await s.controller.close();
});

test('new boot rejects old request and receipt bindings', async () => {
  const s = synthetic(); const newIdentity = {...identity, bootId: 'new-boot'};
  expect(await s.controller.dispatch({...request('resume', 1, {receiptId: 'old'}), identity: newIdentity})).toMatchObject({code: 'BINDING_OR_FIELDS_INVALID'});
  expect(s.counts().activateCalls).toBe(0); await s.controller.close();
});

async function concrete() {
  const owner = {}, hold = {bootId: identity.bootId, assertCurrent() {}, snapshot: () => ({state: 'HOLD' as const, bootId: identity.bootId, binding, productionApproval: false as const}), async persistHold() {}};
  let gate!: LegacyMaintenanceGate, loads = 0, cleanups = 0;
  const app = createLegacyMaintenanceBootstrap({binding, owner, hold, readIdentity: async () => binding, loadRuntime: async input => {
    gate = input.gate; loads++; return adaptUnlistenedLegacyServer(http.createServer((_req, res) => res.end('synthetic')), () => {cleanups++;});
  }});
  await app.listen({host: '127.0.0.1', port: 0});
  return {app, owner, gate: () => gate, counts: () => ({loads, cleanups})};
}

test('real bootstrap drain waits for actual tracked work and resume keeps one lazy runtime', async () => {
  const s = await concrete(), controller = createLegacyOperatorController({identity, owner: s.owner, target: s.app, readActualIdentity: async () => identity, assertBoundary() {}});
  try {
    expect(s.counts().loads).toBe(0); await controller.dispatch(request('activate', 1));
    const work = deferred(), actual = s.gate().run(() => s.gate().trackAwait(() => work.promise));
    const drain = controller.dispatch(request('drain', 2, {timeoutMs: 1000})); await flush();
    expect(s.app.snapshot()).toMatchObject({state: 'DRAINING', inFlight: 2}); expect(s.counts().cleanups).toBe(0);
    work.resolve(); await actual; const drained: any = await drain; expect(drained).toMatchObject({ok: true, state: 'DRAINED', inFlight: 0});
    expect(await controller.dispatch(request('resume', 3, {receiptId: drained.receiptId}))).toMatchObject({ok: true, state: 'ACTIVE'}); expect(s.counts().loads).toBe(1);
  } finally {await controller.close();}
  expect(s.counts().cleanups).toBe(1);
});

test('real bootstrap timeout preserves stores under pending work until explicit later cleanup', async () => {
  const s = await concrete(), controller = createLegacyOperatorController({identity, owner: s.owner, target: s.app, readActualIdentity: async () => identity, assertBoundary() {}, commandTimeoutMs: 100});
  const work = deferred();
  try {
    await controller.dispatch(request('activate', 1)); const actual = s.gate().run(() => s.gate().trackAwait(() => work.promise));
    expect(await controller.dispatch(request('drain', 2, {timeoutMs: 20}))).toMatchObject({ok: false, state: 'CLOSED'});
    await flush(); expect(s.counts().cleanups).toBe(0); expect(controller.snapshot().cleanupDeferred).toBe(true);
    work.resolve(); await actual; await controller.close(); expect(s.counts().cleanups).toBe(1);
  } finally {work.resolve(); await controller.close();}
});

(process.platform === 'linux' ? test : test.skip)('native Linux owner-only socket, descriptor, canonical framing and stale directory are enforced', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-control-')), s = await concrete();
  const control = await openLegacyOperatorControl({directory, identity, owner: s.owner, target: s.app, readActualIdentity: async () => identity});
  try {
    expect(fs.statSync(path.join(directory, 'control.sock')).mode & 0o777).toBe(0o600);
    expect(fs.statSync(control.descriptorPath).mode & 0o777).toBe(0o600);
    expect(await sendLegacyOperatorCommand(directory, request('status'))).toMatchObject({ok: true, state: 'HOLD'});
    expect(await sendLegacyOperatorCommand(directory, request('activate', 1))).toMatchObject({ok: true, state: 'ACTIVE'});
    const drained = await sendLegacyOperatorCommand(directory, request('drain', 2, {timeoutMs: 500}));
    expect(drained).toMatchObject({ok: true, state: 'DRAINED'});
    expect(await sendLegacyOperatorCommand(directory, request('resume', 3, {receiptId: drained.receiptId}))).toMatchObject({ok: true});
    fs.writeFileSync(control.descriptorPath, '{"tampered":true}\n');
    expect(await sendLegacyOperatorCommand(directory, request('status'))).toMatchObject({ok: false, state: 'CLOSED'});
  } finally {await control.close();}
  expect(fs.existsSync(control.descriptorPath)).toBe(true);
  const again = await concrete();
  try {await expect(openLegacyOperatorControl({directory, identity, owner: again.owner, target: again.app, readActualIdentity: async () => identity})).rejects.toThrow('DIRECTORY_NOT_EMPTY');}
  finally {await again.app.close();}
});

(process.platform === 'win32' ? test : test.skip)('Windows cannot silently replace Linux owner isolation with a named pipe or TCP socket', async () => {
  const s = synthetic(); await expect(openLegacyOperatorControl({directory: process.cwd(), identity, owner: s.owner, target: s.target, readActualIdentity: async () => identity})).rejects.toThrow('LINUX_REQUIRED');
  expect(s.counts().activateCalls).toBe(0); await s.controller.close();
});
