import {execFileSync} from 'child_process';
import vm from 'vm';
import ts from 'typescript';
import {LegacyMaintenanceGate} from '../../scripts/recovery/legacyMaintenanceGate';
const {patchLegacyMaintenance, PINS, ACCOUNT_SHA} = require('../../scripts/recovery/legacyMaintenancePatch.cjs');

const accountFiles = Object.fromEntries(Object.keys(PINS.account).map(file => [file,
  execFileSync('git', ['show', ACCOUNT_SHA + ':' + file], {encoding: 'utf8', maxBuffer: 1024 * 1024})]));
const patched = patchLegacyMaintenance({role: 'account', sourceSha: ACCOUNT_SHA, files: accountFiles});
function providerRace(source: string): string {
  const parsed = ts.createSourceFile('accountAiRoutes.ts', source, ts.ScriptTarget.Latest, true);
  const matches: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.expression.getText(parsed) === 'Promise.race'
      && node.arguments[0]?.getText(parsed).includes('ctx.execute(input,')) matches.push(node.getText(parsed));
    ts.forEachChild(node, visit);
  };
  visit(parsed); if (matches.length !== 1) throw Error('SYNTHETIC_EXACT_PROVIDER_RACE_REQUIRED'); return matches[0];
}
const expression = providerRace(patched.files['src/server/accounts/accountAiRoutes.ts']);
const baselineExpression = providerRace(accountFiles['src/server/accounts/accountAiRoutes.ts']);
function deferred<T = void>() {let resolve!: (value: T) => void, reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {resolve = yes; reject = no;}); return {promise, resolve, reject};}
const tick = async () => {await Promise.resolve(); await Promise.resolve(); await Promise.resolve();};
function scenario(usePatched = true) {
  const provider = deferred(), body = deferred(), timeout = deferred(), owner = {};
  const binding = {serviceId: 'srv-fixture', instanceId: 'fixture-instance', sourceSha: ACCOUNT_SHA};
  const gate = new LegacyMaintenanceGate({binding, owner, assertMayActivate: async () => true, persistHold: async () => {}});
  let finished = false;
  const execute = jest.fn(async (_input: unknown, _signal: unknown, beforeDispatch: (admit: () => void) => void) => {
    beforeDispatch(() => {}); await provider.promise; await body.promise; finished = true; return {status: 'ready'};
  });
  const compiled = ts.transpileModule('function probe(){return ' + (usePatched ? expression : baselineExpression) + ';} probe;', {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS},
  }).outputText;
  const probe = vm.runInNewContext(compiled, {
    legacyTrackAwait: <T>(work: () => Promise<T>) => gate.trackAwait(work),
    ctx: {operation: 'transcription', execute}, input: {}, controller: {signal: {}},
    authority: {assertCurrent() {}}, deps: {allowances: {assertReserved() {}, status: () => ({plan: 'free'})}, results: {claim: () => true}},
    p: {account: {session: {sessionId: 'synthetic'}}}, job: 'synthetic-job', account: 'synthetic-account',
    final: 'answer_generation', fingerprint: 'synthetic', assertParticipation() {}, claimed: false, dispatch: false, timeout: timeout.promise,
  }) as () => Promise<unknown>;
  gate.boot(() => {});
  return {gate, approval: {...binding, owner}, provider, body, timeout, probe, execute, finished: () => finished};
}

test('the actual patched legacy ctx.execute race counts provider/body settlement after HTTP timeout', async () => {
  const s = scenario(); await s.gate.activate(s.approval);
  try {
    const request = s.gate.run(() => s.probe().catch(() => 'legacy-timeout-handled'));
    expect(s.execute).toHaveBeenCalledTimes(1); s.timeout.reject(Error('UPSTREAM_TIMEOUT')); expect(await request).toBe('legacy-timeout-handled');
    const drain = s.gate.beginDrain(s.approval, {timeoutMs: 1000}); await tick();
    expect(s.gate.snapshot()).toMatchObject({state: 'DRAINING', inFlight: 1});
    s.provider.resolve(); await tick(); expect(s.finished()).toBe(false); expect(s.gate.snapshot().state).toBe('DRAINING');
    s.body.resolve(); const receipt = await drain; expect(s.finished()).toBe(true); expect(s.gate.isReceiptCurrent(receipt)).toBe(true);
    expect(receipt.productionApproval).toBe(false);
  } finally {s.provider.resolve(); s.body.resolve(); s.gate.close();}
});

test('the same exact unpatched legacy race reproduces premature local HTTP-only quiescence', async () => {
  const s = scenario(false); await s.gate.activate(s.approval);
  try {
    const request = s.gate.run(() => s.probe().catch(() => 'legacy-timeout-handled'));
    s.timeout.reject(Error('UPSTREAM_TIMEOUT')); await request;
    const receipt = await s.gate.beginDrain(s.approval, {timeoutMs: 1000});
    expect(s.gate.isReceiptCurrent(receipt)).toBe(true); expect(s.finished()).toBe(false);
    // This intentionally reproduces missing legacy instrumentation; never a production proof.
    s.provider.resolve(); s.body.resolve(); await tick(); expect(s.finished()).toBe(true);
  } finally {s.provider.resolve(); s.body.resolve(); s.gate.close();}
});

test('patched provider work cannot start from an absent or closed root context', async () => {
  const s = scenario();
  try {
    await expect(s.probe()).rejects.toThrow('CONTEXT_CLOSED'); expect(s.execute).not.toHaveBeenCalled();
    await expect(s.gate.run(() => s.probe())).rejects.toThrow('ADMISSION_CLOSED'); expect(s.execute).not.toHaveBeenCalled();
  } finally {s.gate.close();}
});
