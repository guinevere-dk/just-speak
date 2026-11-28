import {AsyncLocalStorage} from 'async_hooks';
import type {IncomingMessage, ServerResponse} from 'http';

/** Candidate hook runtime only. No filesystem, sockets, credentials, live DBs,
 * public operator endpoint or production authorization. The reviewed operator
 * adapter must install this controller before boot and supply real persistence
 * and activation checks. Every new controller starts HOLD, never stored ACTIVE. */
export type LegacyGateBinding = {serviceId: string; instanceId: string; sourceSha: string};
export type LegacyGateApproval = LegacyGateBinding & {owner: object};
export type LegacyGateState = 'HOLD' | 'STARTING' | 'ACTIVE' | 'DRAINING' | 'DRAINED' | 'FAILED' | 'CLOSED';
export type LegacyDrainReceipt = Readonly<LegacyGateBinding & {
  scope: 'LOCAL_PROCESS_ONLY'; productionApproval: false; generation: number;
}>;
type Work<T> = () => T | PromiseLike<T>;
type Context = {open: boolean};
type Pending = {generation: number; deadline: number; persisted: boolean;
  resolve: (receipt: LegacyDrainReceipt) => void; reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>; signal?: AbortSignal; abort?: () => void};
const error = (code: string) => new Error('LEGACY_MAINTENANCE_' + code);
const validLabel = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(value);

export class LegacyMaintenanceGate {
  private readonly context = new AsyncLocalStorage<Context>();
  private readonly binding: Readonly<LegacyGateBinding>;
  private state: LegacyGateState = 'HOLD';
  private generation = 0;
  private inFlight = 0;
  private startup?: Work<unknown>;
  private started = false;
  private pending?: Pending;
  private receipt?: LegacyDrainReceipt;
  private failure?: string;

  constructor(private readonly options: {
    binding: LegacyGateBinding; owner: object;
    assertMayActivate: (binding: Readonly<LegacyGateBinding>) => Promise<boolean>;
    persistHold: (record: Readonly<LegacyGateBinding & {generation: number; state: 'HOLD'}>) => Promise<void>;
  }) {
    const b = options?.binding;
    if (!b || Object.keys(b).sort().join(',') !== 'instanceId,serviceId,sourceSha'
      || Object.values(Object.getOwnPropertyDescriptors(b)).some(value => !('value' in value))
      || !validLabel(b.serviceId) || !validLabel(b.instanceId) || !/^[a-f0-9]{40}$/.test(b.sourceSha)
      || !options.owner || typeof options.owner !== 'object' || typeof options.assertMayActivate !== 'function'
      || typeof options.persistHold !== 'function') throw error('BINDING_INVALID');
    this.binding = Object.freeze({serviceId: b.serviceId, instanceId: b.instanceId, sourceSha: b.sourceSha});
  }

  snapshot() {
    return Object.freeze({...this.binding, state: this.state, generation: this.generation, inFlight: this.inFlight,
      failure: this.failure, scope: 'LOCAL_PROCESS_ONLY' as const, productionApproval: false as const,
      externalWriters: 'UNVERIFIED' as const, started: this.started});
  }

  boot(work: Work<unknown>): void {
    if (typeof work !== 'function' || this.startup || this.started || this.state !== 'HOLD') throw error('BOOT_INVALID');
    this.startup = work;
  }

  async activate(approval: LegacyGateApproval, receipt?: LegacyDrainReceipt): Promise<void> {
    this.approved(approval);
    if (this.state !== 'HOLD' && this.state !== 'DRAINED') throw error('ACTIVATION_STATE_INVALID');
    if (this.inFlight || this.pending || !this.startup || (this.state === 'DRAINED' && !this.isReceiptCurrent(receipt))) {
      throw error('ACTIVATION_STATE_INVALID');
    }
    this.receipt = undefined;
    this.state = 'STARTING';
    const generation = ++this.generation;
    try {
      if (await this.options.assertMayActivate(this.binding) !== true) throw error('ACTIVATION_NOT_APPROVED');
      if (this.state !== 'STARTING' || this.generation !== generation) throw error('ACTIVATION_INTERRUPTED');
      if (!this.started) {
        this.started = true;
        await this.tracked(this.startup);
      }
      if (this.state !== 'STARTING' || this.generation !== generation) throw error('ACTIVATION_INTERRUPTED');
      this.state = 'ACTIVE';
    } catch {
      this.fail('ACTIVATION_FAILED');
      throw error('ACTIVATION_FAILED');
    }
  }

  /** New root admission is checked before invoking the thunk. */
  run<T>(work: Work<T>): Promise<T> {
    if (this.state !== 'ACTIVE') return Promise.reject(error('ADMISSION_CLOSED'));
    return this.tracked(work, () => this.fail('ROOT_FAILED'));
  }

  /** A timeout winner does not finish this real operation or its descendants. */
  trackAwait<T>(work: Work<T>): Promise<T> {
    const parent = this.context.getStore();
    if (!parent?.open || this.state === 'CLOSED') return Promise.reject(error('CONTEXT_CLOSED'));
    return this.tracked(work);
  }

  async background<T>(work: Work<T>): Promise<T | undefined> {
    if (this.state !== 'ACTIVE' && !(this.state === 'STARTING' && this.context.getStore()?.open)) return undefined;
    try {return await this.tracked(work, () => this.fail('BACKGROUND_FAILED'));}
    catch {this.fail('BACKGROUND_FAILED'); throw error('BACKGROUND_FAILED');}
  }

  dispatch(req: IncomingMessage, res: ServerResponse, work: Work<unknown>): void {
    if (this.state !== 'ACTIVE') {
      respondHeld(req, res);
      return;
    }
    void this.run(work).catch(() => {
      if (!res.headersSent && !res.writableEnded) {
        res.writeHead(503, {'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close'});
        res.end('{"error_code":"SERVICE_NOT_READY"}');
      }
    });
  }

  beginDrain(approval: LegacyGateApproval, input: {timeoutMs: number; signal?: AbortSignal}): Promise<LegacyDrainReceipt> {
    this.approved(approval);
    if (this.state !== 'ACTIVE' || this.pending) return Promise.reject(error('DRAIN_STATE_INVALID'));
    if (!Number.isSafeInteger(input.timeoutMs) || input.timeoutMs < 1 || input.timeoutMs > 60_000) {
      return Promise.reject(error('TIMEOUT_INVALID'));
    }
    // Close admission synchronously, before persistence or any awaited work.
    this.state = 'DRAINING';
    const generation = ++this.generation;
    let pending!: Pending;
    const promise = new Promise<LegacyDrainReceipt>((resolve, reject) => {
      pending = {generation, deadline: Date.now() + input.timeoutMs, persisted: false, resolve, reject,
        timer: setTimeout(() => this.fail('DRAIN_TIMEOUT'), input.timeoutMs), signal: input.signal};
      this.pending = pending;
    });
    if (input.signal) {
      pending.abort = () => this.fail('DRAIN_ABORTED');
      input.signal.addEventListener('abort', pending.abort, {once: true});
      if (input.signal.aborted) this.fail('DRAIN_ABORTED');
    }
    if (this.pending === pending) {
      void Promise.resolve().then(() => this.pending === pending
        ? this.options.persistHold(Object.freeze({...this.binding, generation, state: 'HOLD' as const})) : undefined)
        .then(() => {
          if (this.pending !== pending) return;
          pending.persisted = true;
          this.tryDrain();
        }, () => this.fail('HOLD_PERSISTENCE_FAILED'));
    }
    return promise;
  }

  isReceiptCurrent(receipt?: LegacyDrainReceipt): boolean {
    return !!receipt && this.receipt === receipt && this.state === 'DRAINED' && this.inFlight === 0
      && !this.pending && receipt.generation === this.generation;
  }

  close(): void {
    if (this.state === 'CLOSED') return;
    this.state = 'CLOSED'; ++this.generation; this.receipt = undefined;
    const pending = this.takePending(); pending?.reject(error('CLOSED'));
    // Outstanding real operations remain counted even after a listener closes.
  }

  private approved(approval: LegacyGateApproval) {
    if (!approval || approval.owner !== this.options.owner || approval.serviceId !== this.binding.serviceId
      || approval.instanceId !== this.binding.instanceId || approval.sourceSha !== this.binding.sourceSha) throw error('APPROVAL_INVALID');
  }

  private tracked<T>(work: Work<T>, onFailure?: () => void): Promise<T> {
    if (typeof work !== 'function') return Promise.reject(error('WORK_INVALID'));
    const context: Context = {open: true}; ++this.inFlight;
    const finish = () => {context.open = false; --this.inFlight; this.tryDrain();};
    try {
      return Promise.resolve(this.context.run(context, work)).then(value => {finish(); return value;}, cause => {onFailure?.(); finish(); throw cause;});
    } catch (cause) {onFailure?.(); finish(); return Promise.reject(cause);}
  }

  private tryDrain(): void {
    const pending = this.pending;
    if (this.state !== 'DRAINING' || !pending) return;
    if (Date.now() >= pending.deadline) {this.fail('DRAIN_TIMEOUT'); return;}
    if (!pending.persisted || this.inFlight !== 0) return;
    this.receipt = Object.freeze({...this.binding, scope: 'LOCAL_PROCESS_ONLY', productionApproval: false, generation: this.generation});
    this.state = 'DRAINED'; this.takePending(); pending.resolve(this.receipt);
  }

  private fail(code: string): void {
    if (this.state === 'CLOSED' || this.state === 'FAILED') return;
    this.state = 'FAILED'; this.failure = code; ++this.generation; this.receipt = undefined;
    this.takePending()?.reject(error(code));
  }

  private takePending(): Pending | undefined {
    const pending = this.pending; this.pending = undefined;
    if (pending) {
      clearTimeout(pending.timer);
      if (pending.signal && pending.abort) pending.signal.removeEventListener('abort', pending.abort);
    }
    return pending;
  }
}

function respondHeld(req: IncomingMessage, res: ServerResponse): void {
  if (res.headersSent || res.writableEnded) return;
  const health = req.method === 'GET' && (req.url === '/health' || req.url === '/readiness');
  res.writeHead(health ? 200 : 503, {'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close'});
  res.end(health ? '{"status":"HOLD","databaseReadiness":"NOT_ASSESSED","productionApproval":false}' : '{"error_code":"SERVICE_NOT_READY"}');
}

let installed: LegacyMaintenanceGate | undefined;
let deferredBoot: Work<unknown> | undefined;
/** In-process capability only; this function is not an operator authentication
 * endpoint. The future reviewed bootstrap must bind source and actual instance. */
export function installLegacyMaintenanceGate(gate: LegacyMaintenanceGate): void {
  if (installed || !(gate instanceof LegacyMaintenanceGate)) throw error('INSTALL_INVALID');
  installed = gate;
  if (deferredBoot) {gate.boot(deferredBoot); deferredBoot = undefined;}
}
export function boot(work: Work<unknown>): void {
  if (installed) {installed.boot(work); return;}
  if (deferredBoot || typeof work !== 'function') throw error('BOOT_INVALID');
  deferredBoot = work;
}
export function dispatch(req: IncomingMessage, res: ServerResponse, work: Work<unknown>): void {
  if (installed) installed.dispatch(req, res, work); else respondHeld(req, res);
}
export function trackAwait<T>(work: Work<T>): Promise<T> {
  return installed ? installed.trackAwait(work) : Promise.reject(error('NOT_INSTALLED'));
}
export function background<T>(work: Work<T>): Promise<T | undefined> {
  return installed ? installed.background(work) : Promise.resolve(undefined);
}
/** Listener close/error or a legacy swallowed startup failure must invalidate
 * the local generation. This never closes sockets or exits the process. */
export function close(): void {installed?.close();}
