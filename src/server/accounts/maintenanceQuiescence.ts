/** Offline, single-process instrumentation only. This is not an exclusive writer
 * lease for SQLite, another process, startup migration, or external providers. */
export const MAINTENANCE_WRITER_SURFACES = [
  'http-request', 'billing-retry', 'ai-settlement', 'ai-results-purge',
  'ai-reports-purge', 'accounts-purge', 'deletions-purge', 'sales-purge',
  'managed-budget-startup', 'managed-budget-sync',
] as const;
export type MaintenanceWriterSurface = typeof MAINTENANCE_WRITER_SURFACES[number];
export type MaintenanceState = 'ACTIVE' | 'DRAINING' | 'QUIESCED' | 'RESUMING' | 'FAILED' | 'CLOSED';
export type MaintenanceErrorCode =
  | 'UNKNOWN_WRITER_NO_GO' | 'WRITE_ADMISSION_CLOSED' | 'WRITER_LEASE_FINISHED'
  | 'TRACKER_CLOSED' | 'BINDING_INVALID' | 'SYNTHETIC_COVERAGE_INVALID'
  | 'DRAIN_OWNER_INVALID' | 'DRAIN_TIMEOUT_INVALID' | 'DRAIN_ALREADY_STARTED'
  | 'DRAIN_TIMEOUT' | 'DRAIN_ABORTED' | 'RESUME_LEASE_INVALID' | 'ASYNC_WRITER_IN_SYNC_SCOPE';

export class MaintenanceQuiescenceError extends Error {
  constructor(readonly code: MaintenanceErrorCode) {
    super(code);
    this.name = 'MaintenanceQuiescenceError';
  }
}

/** A child context cannot finish its own reference early. The tracker owns it
 * until the returned promise settles, including rejection and synchronous throw. */
export interface MaintenanceWriterContext {
  track<T>(work: (child: MaintenanceWriterContext) => Promise<T>): Promise<T>;
}
export interface MaintenanceWriterLease extends MaintenanceWriterContext {
  finish(): void;
}
export interface MaintenanceDrainLease {
  readonly scope: 'LOCAL_PROCESS_ONLY';
  readonly owner: object;
  readonly generation: number;
}
export interface MaintenanceEvent {
  readonly event: 'maintenance_state' | 'maintenance_writer_enter' | 'maintenance_writer_finish' | 'maintenance_coverage';
  readonly state: MaintenanceState;
  readonly generation: number;
  readonly inFlight: number;
  readonly code?: MaintenanceErrorCode;
  readonly surface?: MaintenanceWriterSurface;
}

const syntheticCapabilityBrand: unique symbol = Symbol('synthetic-local-coverage');
export interface SyntheticLocalCoverageForTests {
  readonly [syntheticCapabilityBrand]: true;
}
const syntheticCapabilities = new WeakSet<object>();
/** Deliberate test-only assertion, not evidence of a real exclusive writer lease.
 * No runtime entrypoint, environment variable, or public HTTP route uses this. */
export function createSyntheticLocalCoverageForTests(): SyntheticLocalCoverageForTests {
  const capability = Object.freeze({[syntheticCapabilityBrand]: true as const});
  syntheticCapabilities.add(capability);
  return capability;
}

type PendingDrain = {
  readonly lease: MaintenanceDrainLease;
  readonly deadline: number;
  readonly resolve: (lease: MaintenanceDrainLease) => void;
  readonly reject: (reason: MaintenanceQuiescenceError) => void;
  timer?: ReturnType<typeof setTimeout>;
  signal?: AbortSignal;
  abort?: () => void;
};
const isOwner = (value: unknown): value is object => value !== null && (typeof value === 'object' || typeof value === 'function');
const isSurface = (value: unknown): value is MaintenanceWriterSurface =>
  typeof value === 'string' && (MAINTENANCE_WRITER_SURFACES as readonly string[]).includes(value);
const validSurfaces = (surfaces: readonly MaintenanceWriterSurface[]): boolean =>
  Array.isArray(surfaces) && surfaces.length > 0 && surfaces.every(isSurface) && new Set(surfaces).size === surfaces.length;

export class LocalMaintenanceQuiescence {
  private state: MaintenanceState = 'ACTIVE';
  private generation = 0;
  private inFlight = 0;
  private bindingOwner?: object;
  private surfaces = new Set<MaintenanceWriterSurface>();
  private coverage: 'UNKNOWN' | 'SYNTHETIC_VERIFIED' = 'UNKNOWN';
  private pending?: PendingDrain;
  private currentLease?: MaintenanceDrainLease;
  private failureCode?: MaintenanceErrorCode;

  constructor(private readonly options: {onEvent?: (event: MaintenanceEvent) => void} = {}) {}

  snapshot() {
    return Object.freeze({
      scope: 'LOCAL_PROCESS_ONLY' as const,
      productionGate: 'NO_GO_EXTERNAL_WRITERS' as const,
      state: this.state, generation: this.generation, inFlight: this.inFlight,
      coverage: this.coverage, failureCode: this.failureCode,
      boundSurfaces: Object.freeze([...this.surfaces]),
    });
  }

  isAdmitting(): boolean { return this.state === 'ACTIVE'; }

  /** One server instance owns the binding. Reuse on another server/restart is
   * rejected rather than silently inheriting a previous coverage attestation. */
  bindWriterSurfaces(bindingOwner: object, surfaces: readonly MaintenanceWriterSurface[]): void {
    if (this.state !== 'ACTIVE' || this.bindingOwner || this.inFlight !== 0 || !isOwner(bindingOwner) || !validSurfaces(surfaces)) {
      throw new MaintenanceQuiescenceError('BINDING_INVALID');
    }
    this.bindingOwner = bindingOwner;
    this.surfaces = new Set(surfaces);
  }

  /** Completeness is never inferred from construction or binding. Tests must
   * assert their closed world and the EXACT surfaces bound by the server. */
  attestSyntheticCoverage(input: {
    bindingOwner: object;
    surfaces: readonly MaintenanceWriterSurface[];
    capability: SyntheticLocalCoverageForTests;
    unknownWriters: readonly [];
  }): void {
    // A later disclosure of unknown writers contradicts the accepted closed
    // world even when this attestation attempt is otherwise invalid or late.
    // Rejection alone must not leave an old lease/pending drain approved.
    const unknownWriters = input?.unknownWriters;
    if (this.coverage === 'SYNTHETIC_VERIFIED'
      && (!Array.isArray(unknownWriters) || unknownWriters.length !== 0)) {
      this.coverage = 'UNKNOWN';
      this.fail('UNKNOWN_WRITER_NO_GO');
    }
    if (this.state !== 'ACTIVE' || this.inFlight !== 0 || this.coverage !== 'UNKNOWN'
      || !this.bindingOwner || input.bindingOwner !== this.bindingOwner
      || !isOwner(input.capability) || !syntheticCapabilities.has(input.capability)
      || !validSurfaces(input.surfaces) || input.surfaces.length !== this.surfaces.size
      || input.surfaces.some(surface => !this.surfaces.has(surface))
      || !Array.isArray(unknownWriters) || unknownWriters.length !== 0) {
      throw new MaintenanceQuiescenceError('SYNTHETIC_COVERAGE_INVALID');
    }
    this.coverage = 'SYNTHETIC_VERIFIED';
    this.emit('maintenance_coverage');
  }

  enter(surface: MaintenanceWriterSurface): MaintenanceWriterLease {
    if (this.state !== 'ACTIVE') throw new MaintenanceQuiescenceError('WRITE_ADMISSION_CLOSED');
    if (!isSurface(surface) || !this.bindingOwner || !this.surfaces.has(surface)) {
      this.fail('UNKNOWN_WRITER_NO_GO');
      throw new MaintenanceQuiescenceError('UNKNOWN_WRITER_NO_GO');
    }
    const lease = this.makeWriter(surface);
    // Diagnostic callbacks may synchronously close/drain. If they do so during
    // admission, do not return a token that could start work after the close.
    if (this.state !== 'ACTIVE') {
      lease.finish();
      throw new MaintenanceQuiescenceError('WRITE_ADMISSION_CLOSED');
    }
    return lease;
  }

  runSync<T>(surface: MaintenanceWriterSurface, work: () => T): T {
    const lease = this.enter(surface);
    try {
      const result = work();
      if (result !== null && (typeof result === 'object' || typeof result === 'function')
        && typeof (result as {then?: unknown}).then === 'function') {
        // Even accidental misuse cannot report idle while its promise commits.
        // Preserve the result/cause and outstanding reference, but require the
        // caller to repair the incorrect synchronous coverage before any drain.
        const retained = lease.track(() => Promise.resolve(result));
        this.fail('ASYNC_WRITER_IN_SYNC_SCOPE');
        return retained as T;
      }
      return result;
    } finally { lease.finish(); }
  }

  runAsync<T>(surface: MaintenanceWriterSurface, work: (context: MaintenanceWriterContext) => Promise<T>): Promise<T> {
    const lease = this.enter(surface);
    try { return lease.track(work); } finally { lease.finish(); }
  }

  /** Admission closes synchronously, before returning the drain promise. A
   * failed/aborted/timed-out attempt never reopens admission or yields a lease. */
  drain(input: {owner: object; timeoutMs: number; signal?: AbortSignal}): Promise<MaintenanceDrainLease> {
    if (this.state !== 'ACTIVE') return Promise.reject(new MaintenanceQuiescenceError('DRAIN_ALREADY_STARTED'));
    if (!isOwner(input.owner)) {
      this.fail('DRAIN_OWNER_INVALID');
      return Promise.reject(new MaintenanceQuiescenceError('DRAIN_OWNER_INVALID'));
    }
    if (!Number.isSafeInteger(input.timeoutMs) || input.timeoutMs <= 0 || input.timeoutMs > 2_147_483_647) {
      this.fail('DRAIN_TIMEOUT_INVALID');
      return Promise.reject(new MaintenanceQuiescenceError('DRAIN_TIMEOUT_INVALID'));
    }
    this.state = 'DRAINING';
    this.generation += 1;
    const lease: MaintenanceDrainLease = Object.freeze({scope: 'LOCAL_PROCESS_ONLY', owner: input.owner, generation: this.generation});
    const promise = new Promise<MaintenanceDrainLease>((resolve, reject) => {
      this.pending = {lease, deadline: Date.now() + input.timeoutMs, resolve, reject, signal: input.signal};
    });
    const pending = this.pending!;
    pending.timer = setTimeout(() => this.fail('DRAIN_TIMEOUT'), input.timeoutMs);
    if (input.signal) {
      pending.abort = () => this.fail('DRAIN_ABORTED');
      input.signal.addEventListener('abort', pending.abort, {once: true});
    }
    this.emit('maintenance_state');
    if (this.state !== 'DRAINING') return promise;
    if (input.signal?.aborted) this.fail('DRAIN_ABORTED');
    else if (this.coverage !== 'SYNTHETIC_VERIFIED' || !this.bindingOwner) this.fail('UNKNOWN_WRITER_NO_GO');
    else this.tryQuiesce();
    return promise;
  }

  resume(lease: MaintenanceDrainLease): void {
    if (this.state !== 'QUIESCED' || this.pending || this.currentLease !== lease || lease.generation !== this.generation) {
      throw new MaintenanceQuiescenceError('RESUME_LEASE_INVALID');
    }
    this.currentLease = undefined;
    this.state = 'RESUMING';
    this.emit('maintenance_state');
    // A diagnostic observer may synchronously close the server. Never reopen it.
    if (this.state !== 'RESUMING') return;
    this.state = 'ACTIVE';
    this.emit('maintenance_state');
  }

  /** Server close/error invalidates the generation, but does NOT erase live
   * references: provider promises may continue after sockets have closed. */
  close(): void {
    if (this.state === 'CLOSED') return;
    this.generation += 1;
    this.state = 'CLOSED';
    this.currentLease = undefined;
    this.failureCode = 'TRACKER_CLOSED';
    const pending = this.takePending();
    pending?.reject(new MaintenanceQuiescenceError('TRACKER_CLOSED'));
    this.emit('maintenance_state', 'TRACKER_CLOSED');
  }

  private makeWriter(surface: MaintenanceWriterSurface): MaintenanceWriterLease {
    let finished = false;
    this.inFlight += 1;
    const finish = () => {
      if (finished) return;
      finished = true;
      this.inFlight -= 1;
      this.emit('maintenance_writer_finish', undefined, surface);
      this.tryQuiesce();
    };
    const track = <T>(work: (child: MaintenanceWriterContext) => Promise<T>): Promise<T> => {
      if (finished) return Promise.reject(new MaintenanceQuiescenceError('WRITER_LEASE_FINISHED'));
      if (this.state === 'CLOSED') return Promise.reject(new MaintenanceQuiescenceError('TRACKER_CLOSED'));
      // An admitted operation can start continuations while draining (or after
      // timeout). The still-open parent reference prevents premature quiescence.
      const child = this.makeWriter(surface);
      if (this.snapshot().state === 'CLOSED') {
        child.finish();
        return Promise.reject(new MaintenanceQuiescenceError('TRACKER_CLOSED'));
      }
      const context: MaintenanceWriterContext = Object.freeze({track: child.track});
      try {
        return Promise.resolve(work(context)).then(
          value => { child.finish(); return value; },
          error => { child.finish(); throw error; },
        );
      } catch (error) {
        child.finish();
        return Promise.reject(error);
      }
    };
    const lease = Object.freeze({finish, track});
    this.emit('maintenance_writer_enter', undefined, surface);
    return lease;
  }

  private tryQuiesce(): void {
    const pending = this.pending;
    if (this.state !== 'DRAINING' || !pending) return;
    if (pending.signal?.aborted) { this.fail('DRAIN_ABORTED'); return; }
    // Timer callbacks can be delayed by synchronous commits; elapsed time is
    // checked here too, so a late finish cannot outrun its timeout callback.
    if (Date.now() >= pending.deadline) { this.fail('DRAIN_TIMEOUT'); return; }
    if (this.coverage !== 'SYNTHETIC_VERIFIED' || !this.bindingOwner) { this.fail('UNKNOWN_WRITER_NO_GO'); return; }
    if (this.inFlight !== 0) return;
    this.currentLease = pending.lease;
    this.state = 'QUIESCED';
    this.emit('maintenance_state');
    // Keep completion pending during observer delivery: close/error/abort may
    // synchronously invalidate this generation, and must reject rather than
    // return an already-stale successful lease to the waiting caller.
    if (this.pending !== pending || this.snapshot().state !== 'QUIESCED' || this.currentLease !== pending.lease) return;
    this.takePending();
    pending.resolve(pending.lease);
  }

  private fail(code: MaintenanceErrorCode): void {
    if (this.state === 'CLOSED' || this.state === 'FAILED') return;
    this.state = 'FAILED';
    this.failureCode = code;
    this.currentLease = undefined;
    const pending = this.takePending();
    pending?.reject(new MaintenanceQuiescenceError(code));
    this.emit('maintenance_state', code);
  }

  private takePending(): PendingDrain | undefined {
    const pending = this.pending;
    this.pending = undefined;
    if (pending?.timer) clearTimeout(pending.timer);
    if (pending?.signal && pending.abort) pending.signal.removeEventListener('abort', pending.abort);
    return pending;
  }

  private emit(event: MaintenanceEvent['event'], code?: MaintenanceErrorCode, surface?: MaintenanceWriterSurface): void {
    try {
      this.options.onEvent?.(Object.freeze({event, state: this.state, generation: this.generation, inFlight: this.inFlight,
        ...(code ? {code} : {}), ...(surface ? {surface} : {})}));
    } catch { /* Diagnostics cannot change accounting or expose arbitrary error text. */ }
  }
}
