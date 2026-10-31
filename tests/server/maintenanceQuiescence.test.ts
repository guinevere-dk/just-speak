import {
  createSyntheticLocalCoverageForTests, LocalMaintenanceQuiescence,
  MAINTENANCE_WRITER_SURFACES, MaintenanceDrainLease, MaintenanceEvent,
  MaintenanceWriterSurface, SyntheticLocalCoverageForTests,
} from '../../src/server/accounts/maintenanceQuiescence';

const deferred = <T = void>() => {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
};
const synthetic = (surfaces: readonly MaintenanceWriterSurface[] = ['http-request'], onEvent?: (event: MaintenanceEvent) => void) => {
  const tracker = new LocalMaintenanceQuiescence({onEvent}), bindingOwner = {};
  tracker.bindWriterSurfaces(bindingOwner, surfaces);
  tracker.attestSyntheticCoverage({bindingOwner, surfaces, capability: createSyntheticLocalCoverageForTests(), unknownWriters: []});
  return tracker;
};
const drain = (tracker: LocalMaintenanceQuiescence, owner = {}) => tracker.drain({owner, timeoutMs: 1_000});

afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

describe('local maintenance state and lease ownership', () => {
  test('idle explicitly synthetic world drains, resumes, and never grants production permission', async () => {
    const events: MaintenanceEvent[] = [], tracker = synthetic(['http-request'], event => events.push(event));
    const owner = {}, lease = await drain(tracker, owner);
    expect(lease).toEqual({scope: 'LOCAL_PROCESS_ONLY', owner, generation: 1});
    expect(tracker.snapshot()).toMatchObject({state: 'QUIESCED', inFlight: 0, coverage: 'SYNTHETIC_VERIFIED', productionGate: 'NO_GO_EXTERNAL_WRITERS'});
    expect(() => tracker.enter('http-request')).toThrow('WRITE_ADMISSION_CLOSED');
    tracker.resume(lease);
    expect(tracker.isAdmitting()).toBe(true);
    expect(events.filter(event => event.event === 'maintenance_state').map(event => event.state)).toEqual(['DRAINING', 'QUIESCED', 'RESUMING', 'ACTIVE']);
    expect(tracker.snapshot().productionGate).toBe('NO_GO_EXTERNAL_WRITERS');
  });

  test('drain closes admission immediately and waits for the last idempotent finish', async () => {
    const tracker = synthetic(), first = tracker.enter('http-request'), second = tracker.enter('http-request');
    const waiting = drain(tracker);
    expect(tracker.snapshot()).toMatchObject({state: 'DRAINING', inFlight: 2});
    expect(() => tracker.enter('http-request')).toThrow('WRITE_ADMISSION_CLOSED');
    first.finish(); first.finish();
    expect(tracker.snapshot()).toMatchObject({state: 'DRAINING', inFlight: 1});
    second.finish(); second.finish();
    await waiting;
    expect(tracker.snapshot()).toMatchObject({state: 'QUIESCED', inFlight: 0});
  });

  test('duplicate pending and completed drain requests reject without stealing the owner', async () => {
    const tracker = synthetic(), writer = tracker.enter('http-request'), owner = {};
    const waiting = drain(tracker, owner);
    await expect(drain(tracker)).rejects.toMatchObject({code: 'DRAIN_ALREADY_STARTED'});
    expect(tracker.snapshot().state).toBe('DRAINING');
    writer.finish();
    const lease = await waiting;
    expect(lease.owner).toBe(owner);
    await expect(drain(tracker)).rejects.toMatchObject({code: 'DRAIN_ALREADY_STARTED'});
    tracker.resume(lease);
  });

  test('duplicate resume, forged owner, cloned lease, and stale generation cannot reopen admission', async () => {
    const tracker = synthetic(), lease = await drain(tracker);
    expect(() => tracker.resume({...lease, owner: {}})).toThrow('RESUME_LEASE_INVALID');
    expect(() => tracker.resume({...lease})).toThrow('RESUME_LEASE_INVALID');
    tracker.resume(lease);
    expect(() => tracker.resume(lease)).toThrow('RESUME_LEASE_INVALID');
    const next = await drain(tracker);
    expect(next.generation).toBe(2);
    expect(() => tracker.resume(lease)).toThrow('RESUME_LEASE_INVALID');
    expect(tracker.snapshot().state).toBe('QUIESCED');
    tracker.resume(next);
  });

  test('a lease from a different process-instance tracker is rejected even at the same generation', async () => {
    const old = synthetic(), replacement = synthetic();
    const oldLease = await drain(old), replacementLease = await drain(replacement);
    old.close();
    expect(oldLease.generation).toBe(replacementLease.generation);
    expect(() => replacement.resume(oldLease)).toThrow('RESUME_LEASE_INVALID');
    replacement.resume(replacementLease);
  });

  test.each([undefined, null, '', 42])('unknown drain owner %p fails closed', async owner => {
    const tracker = synthetic();
    await expect(tracker.drain({owner: owner as unknown as object, timeoutMs: 100})).rejects.toMatchObject({code: 'DRAIN_OWNER_INVALID'});
    expect(tracker.snapshot().state).toBe('FAILED');
    expect(() => tracker.enter('http-request')).toThrow('WRITE_ADMISSION_CLOSED');
  });

  test.each([0, -1, NaN, Infinity, 0.5, 2_147_483_648])('invalid timeout %p fails closed', async timeoutMs => {
    const tracker = synthetic();
    await expect(tracker.drain({owner: {}, timeoutMs})).rejects.toMatchObject({code: 'DRAIN_TIMEOUT_INVALID'});
    expect(tracker.snapshot().state).toBe('FAILED');
  });
});

describe('closed-world attestation is explicit and synthetic only', () => {
  test('the constructor alone cannot declare an empty world fully drained', async () => {
    const tracker = new LocalMaintenanceQuiescence();
    await expect(drain(tracker)).rejects.toMatchObject({code: 'UNKNOWN_WRITER_NO_GO'});
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', coverage: 'UNKNOWN', productionGate: 'NO_GO_EXTERNAL_WRITERS'});
  });

  test('binding even all known surfaces does not attest completeness', async () => {
    const tracker = new LocalMaintenanceQuiescence();
    tracker.bindWriterSurfaces({}, MAINTENANCE_WRITER_SURFACES);
    await expect(drain(tracker)).rejects.toMatchObject({code: 'UNKNOWN_WRITER_NO_GO'});
    expect(tracker.isAdmitting()).toBe(false);
  });

  test('a forged capability cannot declare coverage', async () => {
    const tracker = new LocalMaintenanceQuiescence(), bindingOwner = {};
    tracker.bindWriterSurfaces(bindingOwner, ['http-request']);
    expect(() => tracker.attestSyntheticCoverage({bindingOwner, surfaces: ['http-request'], capability: {} as SyntheticLocalCoverageForTests, unknownWriters: []})).toThrow('SYNTHETIC_COVERAGE_INVALID');
    await expect(drain(tracker)).rejects.toMatchObject({code: 'UNKNOWN_WRITER_NO_GO'});
  });

  test.each([
    {surfaces: ['http-request']},
    {surfaces: ['http-request', 'billing-retry', 'ai-settlement']},
    {surfaces: ['http-request', 'http-request']},
    {surfaces: ['http-request', 'billing-retry'], wrongOwner: true},
    {surfaces: ['http-request', 'billing-retry'], unknown: true},
  ])('incomplete, extra, duplicated, foreign, or unknown coverage rejects: %p', async input => {
    const tracker = new LocalMaintenanceQuiescence(), bindingOwner = {};
    tracker.bindWriterSurfaces(bindingOwner, ['http-request', 'billing-retry']);
    expect(() => tracker.attestSyntheticCoverage({
      bindingOwner: input.wrongOwner ? {} : bindingOwner,
      surfaces: input.surfaces as MaintenanceWriterSurface[], capability: createSyntheticLocalCoverageForTests(),
      unknownWriters: (input.unknown ? ['standalone-cli'] : []) as unknown as readonly [],
    })).toThrow('SYNTHETIC_COVERAGE_INVALID');
    await expect(drain(tracker)).rejects.toMatchObject({code: 'UNKNOWN_WRITER_NO_GO'});
  });

  test('binding is unique and snapshot arrays cannot mutate its actual scope', () => {
    const tracker = synthetic();
    expect(() => tracker.bindWriterSurfaces({}, ['http-request'])).toThrow('BINDING_INVALID');
    expect(Object.isFrozen(tracker.snapshot().boundSurfaces)).toBe(true);
    expect(() => tracker.enter('billing-retry')).toThrow('UNKNOWN_WRITER_NO_GO');
    expect(tracker.snapshot().state).toBe('FAILED');
  });

  test('unknown runtime surface text is never echoed to structured events', () => {
    const events: MaintenanceEvent[] = [], tracker = synthetic(['http-request'], event => events.push(event));
    expect(() => tracker.enter('private-token-or-note' as MaintenanceWriterSurface)).toThrow('UNKNOWN_WRITER_NO_GO');
    expect(JSON.stringify(events)).not.toContain('private-token-or-note');
  });

  test.each(['ACTIVE', 'DRAINING', 'QUIESCED'] as const)('new unknown-writer evidence invalidates an existing synthetic approval in %s', async state => {
    const tracker = new LocalMaintenanceQuiescence(), bindingOwner = {};
    const attestation = {bindingOwner, surfaces: ['http-request'] as const, capability: createSyntheticLocalCoverageForTests(), unknownWriters: [] as const};
    tracker.bindWriterSurfaces(bindingOwner, attestation.surfaces);
    tracker.attestSyntheticCoverage(attestation);
    const writer = state === 'DRAINING' ? tracker.enter('http-request') : undefined;
    const pending = state === 'DRAINING' ? drain(tracker) : undefined;
    const rejection = pending ? expect(pending).rejects.toMatchObject({code: 'UNKNOWN_WRITER_NO_GO'}) : undefined;
    const lease = state === 'QUIESCED' ? await drain(tracker) : undefined;
    expect(tracker.snapshot().state).toBe(state);
    expect(() => tracker.attestSyntheticCoverage({...attestation, unknownWriters: ['standalone-cli'] as unknown as readonly []})).toThrow('SYNTHETIC_COVERAGE_INVALID');
    await rejection;
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', coverage: 'UNKNOWN', failureCode: 'UNKNOWN_WRITER_NO_GO', inFlight: writer ? 1 : 0});
    expect(() => tracker.enter('http-request')).toThrow('WRITE_ADMISSION_CLOSED');
    if (lease) expect(() => tracker.resume(lease)).toThrow('RESUME_LEASE_INVALID');
    writer?.finish();
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', coverage: 'UNKNOWN', inFlight: 0});
  });

  test('malformed unknown-writer disclosure also revokes an existing approval', async () => {
    const tracker = new LocalMaintenanceQuiescence(), bindingOwner = {};
    const attestation = {bindingOwner, surfaces: ['http-request'] as const, capability: createSyntheticLocalCoverageForTests(), unknownWriters: [] as const};
    tracker.bindWriterSurfaces(bindingOwner, attestation.surfaces);
    tracker.attestSyntheticCoverage(attestation);
    expect(() => tracker.attestSyntheticCoverage({...attestation, unknownWriters: undefined as unknown as readonly []})).toThrow('SYNTHETIC_COVERAGE_INVALID');
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', coverage: 'UNKNOWN', failureCode: 'UNKNOWN_WRITER_NO_GO'});
    await expect(drain(tracker)).rejects.toMatchObject({code: 'DRAIN_ALREADY_STARTED'});
  });
});

describe('asynchronous descendants survive response completion and Promise.race', () => {
  test('a losing provider promise remains counted until its final continuation commits', async () => {
    const tracker = synthetic(), request = tracker.enter('http-request'), provider = deferred();
    const commits: string[] = [];
    const upstream = request.track(async () => { await provider.promise; commits.push('final'); });
    await Promise.race([upstream, Promise.resolve('response-timeout')]);
    request.finish();
    const waiting = drain(tracker);
    expect(tracker.snapshot()).toMatchObject({state: 'DRAINING', inFlight: 1});
    expect(commits).toEqual([]);
    provider.resolve();
    await upstream; await waiting;
    expect(commits).toEqual(['final']);
    expect(tracker.snapshot()).toMatchObject({state: 'QUIESCED', inFlight: 0});
  });

  test('a still-live child can start a nested continuation after its HTTP parent finishes', async () => {
    const tracker = synthetic(), request = tracker.enter('http-request'), provider = deferred(), finalCommit = deferred();
    const child = request.track(async context => {
      await provider.promise;
      const nested = context.track(async () => { await finalCommit.promise; });
      await Promise.race([nested, Promise.resolve()]);
    });
    request.finish();
    const waiting = drain(tracker);
    provider.resolve(); await child;
    expect(tracker.snapshot()).toMatchObject({state: 'DRAINING', inFlight: 1});
    finalCommit.resolve(); await waiting;
    expect(tracker.snapshot()).toMatchObject({state: 'QUIESCED', inFlight: 0});
  });

  test('children increment before work starts and do not expose premature finish', async () => {
    const tracker = synthetic(), request = tracker.enter('http-request');
    await request.track(async child => {
      expect(tracker.snapshot().inFlight).toBe(2);
      expect('finish' in child).toBe(false);
    });
    request.finish();
    await drain(tracker);
  });

  test('finished parent refuses new work before the thunk can run', async () => {
    const tracker = synthetic(), request = tracker.enter('http-request'), work = jest.fn(async () => undefined);
    request.finish();
    await expect(request.track(work)).rejects.toMatchObject({code: 'WRITER_LEASE_FINISHED'});
    expect(work).not.toHaveBeenCalled();
    expect(tracker.snapshot().inFlight).toBe(0);
  });

  test('sync throw and promise rejection close only the child reference and retain original causes', async () => {
    const tracker = synthetic(), request = tracker.enter('http-request'), cause = new Error('synthetic cause');
    await expect(request.track(() => { throw cause; })).rejects.toBe(cause);
    await expect(request.track(async () => { throw cause; })).rejects.toBe(cause);
    expect(tracker.snapshot().inFlight).toBe(1);
    request.finish();
    await drain(tracker);
  });

  test('synchronous and async wrappers retain reference accounting through exceptions', async () => {
    const tracker = synthetic(), cause = new Error('synthetic failure');
    expect(() => tracker.runSync('http-request', () => { throw cause; })).toThrow(cause);
    expect(tracker.runSync('http-request', () => 123)).toBe(123);
    await expect(tracker.runAsync('http-request', () => { throw cause; })).rejects.toBe(cause);
    await expect(tracker.runAsync('http-request', async () => { throw cause; })).rejects.toBe(cause);
    await expect(tracker.runAsync('http-request', async () => 456)).resolves.toBe(456);
    expect(tracker.snapshot().inFlight).toBe(0);
  });

  test('accidental promise from a synchronous scope fails closed and retains its reference', async () => {
    const tracker = synthetic(), provider = deferred();
    const pending = tracker.runSync('http-request', () => provider.promise);
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', inFlight: 1, failureCode: 'ASYNC_WRITER_IN_SYNC_SCOPE'});
    await expect(drain(tracker)).rejects.toMatchObject({code: 'DRAIN_ALREADY_STARTED'});
    provider.resolve(); await pending;
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', inFlight: 0});
  });
});

describe('failure, abort, close, and restart never silently mean idle', () => {
  test('timeout keeps admission closed and outstanding work visible after provider settlement', async () => {
    jest.useFakeTimers();
    const tracker = synthetic(), request = tracker.enter('http-request'), provider = deferred();
    const child = request.track(async () => { await provider.promise; }); request.finish();
    const waiting = drain(tracker), failure = expect(waiting).rejects.toMatchObject({code: 'DRAIN_TIMEOUT'});
    jest.advanceTimersByTime(1_000); await failure;
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', inFlight: 1, failureCode: 'DRAIN_TIMEOUT'});
    expect(() => tracker.enter('http-request')).toThrow('WRITE_ADMISSION_CLOSED');
    provider.resolve(); await child;
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', inFlight: 0});
    expect(() => tracker.resume({owner: {}, generation: 1, scope: 'LOCAL_PROCESS_ONLY'})).toThrow('RESUME_LEASE_INVALID');
  });

  test('elapsed timeout wins over a delayed timer callback on the final synchronous commit', async () => {
    jest.useFakeTimers(); jest.setSystemTime(10_000);
    const tracker = synthetic(), writer = tracker.enter('http-request'), waiting = drain(tracker);
    const failure = expect(waiting).rejects.toMatchObject({code: 'DRAIN_TIMEOUT'});
    jest.setSystemTime(11_001); writer.finish(); await failure;
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', inFlight: 0});
  });

  test.each([true, false])('an already aborted or later aborted drain is terminal (%p)', async before => {
    const tracker = synthetic(), writer = tracker.enter('http-request'), controller = new AbortController();
    if (before) controller.abort(new Error('private abort reason'));
    const waiting = tracker.drain({owner: {}, timeoutMs: 1_000, signal: controller.signal});
    const failure = expect(waiting).rejects.toMatchObject({code: 'DRAIN_ABORTED'});
    if (!before) controller.abort(new Error('private abort reason'));
    await failure; writer.finish();
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', inFlight: 0, failureCode: 'DRAIN_ABORTED'});
  });

  test('admitted continuation after a failed drain remains tracked without reopening admission', async () => {
    const tracker = synthetic(), request = tracker.enter('http-request'), controller = new AbortController();
    const waiting = tracker.drain({owner: {}, timeoutMs: 1_000, signal: controller.signal});
    controller.abort(); await expect(waiting).rejects.toMatchObject({code: 'DRAIN_ABORTED'});
    const hold = deferred(), child = request.track(async () => hold.promise);
    request.finish();
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', inFlight: 1});
    hold.resolve(); await child;
    expect(tracker.snapshot()).toMatchObject({state: 'FAILED', inFlight: 0});
  });

  test('server close rejects drain, retains residual work, and prohibits new child dispatch', async () => {
    const tracker = synthetic(), request = tracker.enter('http-request'), provider = deferred();
    const child = request.track(async () => provider.promise), waiting = drain(tracker);
    tracker.close(); tracker.close();
    await expect(waiting).rejects.toMatchObject({code: 'TRACKER_CLOSED'});
    expect(tracker.snapshot()).toMatchObject({state: 'CLOSED', inFlight: 2, generation: 2});
    const dispatch = jest.fn(async () => undefined);
    await expect(request.track(dispatch)).rejects.toMatchObject({code: 'TRACKER_CLOSED'});
    expect(dispatch).not.toHaveBeenCalled();
    request.finish(); provider.resolve(); await child;
    expect(tracker.snapshot()).toMatchObject({state: 'CLOSED', inFlight: 0});
    expect(() => tracker.bindWriterSurfaces({}, ['http-request'])).toThrow('BINDING_INVALID');
  });

  test('close invalidates a completed lease permanently', async () => {
    const tracker = synthetic(), lease = await drain(tracker);
    tracker.close();
    expect(() => tracker.resume(lease)).toThrow('RESUME_LEASE_INVALID');
    await expect(drain(tracker)).rejects.toMatchObject({code: 'DRAIN_ALREADY_STARTED'});
    expect(tracker.snapshot().state).toBe('CLOSED');
  });

  test('diagnostic failure cannot break accounting or log arbitrary owners/errors', async () => {
    const events: MaintenanceEvent[] = [], tracker = synthetic(['http-request'], event => {
      events.push(event); throw new Error('sensitive diagnostic failure');
    });
    const writer = tracker.enter('http-request'), owner = {privateNote: 'sensitive owner'};
    const waiting = drain(tracker, owner); writer.finish();
    const lease = await waiting; tracker.resume(lease);
    expect(tracker.snapshot()).toMatchObject({state: 'ACTIVE', inFlight: 0});
    expect(JSON.stringify(events)).not.toContain('sensitive');
    for (const event of events) expect(Object.keys(event).every(key => ['event', 'state', 'generation', 'inFlight', 'code', 'surface'].includes(key))).toBe(true);
  });

  test('close during RESUMING observation never reopens a stopped server', async () => {
    let tracker!: LocalMaintenanceQuiescence;
    tracker = synthetic(['http-request'], event => { if (event.state === 'RESUMING') tracker.close(); });
    const lease: MaintenanceDrainLease = await drain(tracker);
    tracker.resume(lease);
    expect(tracker.snapshot().state).toBe('CLOSED');
  });

  test.each([false, true])('close during QUIESCED observation rejects the drain instead of returning a stale lease (inFlight: %p)', async inFlight => {
    let tracker!: LocalMaintenanceQuiescence;
    tracker = synthetic(['http-request'], event => { if (event.state === 'QUIESCED') tracker.close(); });
    const writer = inFlight ? tracker.enter('http-request') : undefined;
    const waiting = drain(tracker);
    writer?.finish();
    await expect(waiting).rejects.toMatchObject({code: 'TRACKER_CLOSED'});
    expect(tracker.snapshot()).toMatchObject({state: 'CLOSED', inFlight: 0, generation: 2});
    expect(tracker.isAdmitting()).toBe(false);
  });

  test('reentrant close from the admission observer prevents callback dispatch', () => {
    let tracker!: LocalMaintenanceQuiescence;
    tracker = synthetic(['http-request'], event => { if (event.event === 'maintenance_writer_enter') tracker.close(); });
    const work = jest.fn();
    expect(() => tracker.runSync('http-request', work)).toThrow('WRITE_ADMISSION_CLOSED');
    expect(work).not.toHaveBeenCalled();
    expect(tracker.snapshot()).toMatchObject({state: 'CLOSED', inFlight: 0});
  });

  test('reentrant close during child admission prevents the child thunk from running', async () => {
    let tracker!: LocalMaintenanceQuiescence;
    tracker = synthetic(['http-request'], event => {
      if (event.event === 'maintenance_writer_enter' && event.inFlight === 2) tracker.close();
    });
    const parent = tracker.enter('http-request'), work = jest.fn(async () => undefined);
    await expect(parent.track(work)).rejects.toMatchObject({code: 'TRACKER_CLOSED'});
    expect(work).not.toHaveBeenCalled();
    parent.finish();
    expect(tracker.snapshot()).toMatchObject({state: 'CLOSED', inFlight: 0});
  });
});
