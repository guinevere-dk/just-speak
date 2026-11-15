import {createServer, Server, type IncomingMessage, type ServerResponse} from 'http';
import type {AddressInfo} from 'net';
import {LegacyMaintenanceGate, type LegacyGateBinding, type LegacyDrainReceipt} from './legacyMaintenanceGate';

/** Candidate wiring only: no production paths, environment reads, legacy imports,
 * keys or DBs. A reviewed launcher must bind the exact patched runtime helper to
 * the passed gate. There is deliberately no HTTP activation/drain endpoint. */
export type LegacyHoldPort = {
  readonly bootId: string;
  snapshot(): {state: 'HOLD'; bootId: string; binding: LegacyGateBinding; productionApproval: false};
  assertCurrent(): void;
  persistHold(record: Readonly<LegacyGateBinding & {generation: number; state: 'HOLD'}>): Promise<void>;
};
export type LegacyBootstrapApproval = LegacyGateBinding & {owner: object; bootId: string};
const fault = (code: string) => new Error('LEGACY_BOOTSTRAP_' + code);
const adapterBrand = Symbol('unlistened-legacy-server');
export type LegacyServerAdapter = Readonly<{
  [adapterBrand]: true;
  dispatch(req: IncomingMessage, res: ServerResponse, event?: 'request' | 'checkContinue'): void;
  transport: Readonly<{headersTimeout: number; requestTimeout: number; keepAliveTimeout: number; maxConnections: number}>;
  assertUnchanged(): void;
  close(): Promise<void>;
  activate(): Promise<void>;
  watch(onInvalid: () => void): void;
}>;

/** In-process request-event handoff, not a network proxy. The original server
 * never listens; original request listeners and patched async gate hooks remain
 * intact. closeRuntime must stop the original timers/stores, without deleting
 * anything. This adapter alone cannot attest that those hooks were packaged. */
export function adaptUnlistenedLegacyServer(server: Server, closeRuntime: () => void | Promise<void>, startRuntime: () => void | Promise<void> = () => {}): LegacyServerAdapter {
  if (!(server instanceof Server) || typeof closeRuntime !== 'function') throw fault('ADAPTER_INVALID');
  const listeners = server.listeners('request');
  const continueListeners = server.listeners('checkContinue');
  if (!listeners.length) throw fault('REQUEST_LISTENER_MISSING');
  let closePromise: Promise<void> | undefined;
  let activated = false;
  const assertUnchanged = () => {
    if (closePromise || server.listening || server.address() !== null
      || listeners.length !== server.listenerCount('request')
      || listeners.some((value, index) => server.listeners('request')[index] !== value)
      || continueListeners.length !== server.listenerCount('checkContinue')
      || continueListeners.some((value, index) => server.listeners('checkContinue')[index] !== value)) throw fault('ADAPTER_CHANGED');
  };
  assertUnchanged();
  return Object.freeze({[adapterBrand]: true as const, assertUnchanged,
    transport: Object.freeze({headersTimeout: server.headersTimeout, requestTimeout: server.requestTimeout,
      keepAliveTimeout: server.keepAliveTimeout, maxConnections: server.maxConnections || 20}),
    async activate() {if (activated) return; assertUnchanged(); activated = true; await startRuntime();},
    dispatch(req: IncomingMessage, res: ServerResponse, event: 'request' | 'checkContinue' = 'request') {
      assertUnchanged(); if (event === 'checkContinue' && !continueListeners.length) throw fault('CHECK_CONTINUE_UNAVAILABLE');
      server.emit(event, req, res);
    },
    close() {
      if (!closePromise) closePromise = Promise.resolve().then(closeRuntime).then(() => undefined, () => {throw fault('RUNTIME_CLOSE_FAILED');});
      return closePromise;
    },
    watch(onInvalid: () => void) {
      server.prependListener('close', onInvalid); server.prependListener('error', onInvalid);
      server.prependListener('listening', onInvalid);
    },
  });
}

function sameBinding(value: unknown, expected: Readonly<LegacyGateBinding>): boolean {
  if (!value || typeof value !== 'object' || Object.keys(value).sort().join(',') !== 'instanceId,serviceId,sourceSha') return false;
  const fields = Object.getOwnPropertyDescriptors(value);
  return Object.values(fields).every(f => 'value' in f)
    && fields.serviceId.value === expected.serviceId && fields.instanceId.value === expected.instanceId && fields.sourceSha.value === expected.sourceSha;
}

export function createLegacyMaintenanceBootstrap(options: {
  binding: LegacyGateBinding; owner: object; hold: LegacyHoldPort;
  readIdentity: () => Promise<LegacyGateBinding>;
  lifecycleTimeoutMs?: number;
  loadRuntime: (input: Readonly<{binding: Readonly<LegacyGateBinding>; bootId: string; gate: LegacyMaintenanceGate}>) => Promise<LegacyServerAdapter>;
}) {
  const binding = Object.freeze({...options.binding}), owner = options.owner, hold = options.hold;
  const bootId = hold.bootId, readIdentity = options.readIdentity, loadRuntime = options.loadRuntime;
  const lifecycleTimeoutMs = options.lifecycleTimeoutMs ?? 10_000;
  if (!/^[a-zA-Z0-9_-]{1,96}$/.test(bootId) || typeof readIdentity !== 'function' || typeof loadRuntime !== 'function') throw fault('OPTIONS_INVALID');
  if (!Number.isSafeInteger(lifecycleTimeoutMs) || lifecycleTimeoutMs < 1 || lifecycleTimeoutMs > 10_000) throw fault('OPTIONS_INVALID');
  let runtime: LegacyServerAdapter | undefined, listener: Server | undefined;
  let closePromise: Promise<void> | undefined, listenerStarted = false;
  let lifecycleReady = false;
  let runtimeCleanup: 'NOT_LOADED' | 'OPEN' | 'WAITING_FOR_WORK' | 'CLOSED' | 'FAILED' = 'NOT_LOADED';
  const assertHold = () => {
    hold.assertCurrent();
    const state = hold.snapshot();
    if (hold.bootId !== bootId || state.bootId !== bootId || state.state !== 'HOLD' || state.productionApproval !== false
      || !sameBinding(state.binding, binding)) throw fault('HOLD_BINDING_CHANGED');
  };
  assertHold();
  const assertIdentity = async () => {
    assertHold();
    if (!sameBinding(await readIdentity(), binding)) throw fault('INSTANCE_CHANGED');
    assertHold();
  };
  const gate = new LegacyMaintenanceGate({binding, owner,
    assertMayActivate: async () => {await assertIdentity(); return true;},
    persistHold: async record => {assertHold(); await hold.persistHold(record); assertHold();},
  });
  const closeRuntime = async () => {
    // Closing admission/listeners does not finish provider/body/DB callbacks.
    // Preserve stores until the real gate counter reaches zero. A rejected
    // cleanup is retried only by another explicit close(), never by a timer.
    if (gate.snapshot().inFlight !== 0) {runtimeCleanup = 'WAITING_FOR_WORK'; throw fault('RUNTIME_WORK_PENDING');}
    if (runtime) {
      try {await runtime.close(); runtimeCleanup = 'CLOSED';}
      catch {runtimeCleanup = 'FAILED'; throw fault('RUNTIME_CLOSE_FAILED');}
    }
  };
  const onListenerStopped = () => {gate.close(); void closeRuntime().catch(() => {});};
  gate.boot(async () => {
    await assertIdentity();
    if (gate.snapshot().state !== 'STARTING') throw fault('STARTUP_INTERRUPTED');
    const loaded = await loadRuntime(Object.freeze({binding, bootId, gate}));
    if (!loaded || loaded[adapterBrand] !== true) throw fault('ADAPTER_REQUIRED');
    runtime = loaded;
    runtimeCleanup = 'OPEN';
    runtime.watch(() => gate.close());
    try {
      if (gate.snapshot().state !== 'STARTING') throw fault('STARTUP_INTERRUPTED');
      runtime.assertUnchanged(); await assertIdentity();
      if (listener) {
        for (const key of ['headersTimeout', 'requestTimeout', 'keepAliveTimeout', 'maxConnections'] as const) {
          const value = runtime.transport[key];
          if (!Number.isSafeInteger(value) || value < 1) throw fault('TRANSPORT_LIMIT_INVALID');
          listener[key] = Math.min(listener[key]!, value);
        }
      }
      if (gate.snapshot().state !== 'STARTING') throw fault('STARTUP_INTERRUPTED');
    }
    // This startup thunk is itself still counted. Cleanup belongs to activate's
    // catch after its tracked promise settles; descendants can remain pending.
    catch {gate.close(); throw fault('STARTUP_INVALID');}
  });

  const authorized = (approval: LegacyBootstrapApproval) => {
    if (!approval || approval.owner !== owner || approval.bootId !== bootId
      || approval.serviceId !== binding.serviceId || approval.instanceId !== binding.instanceId || approval.sourceSha !== binding.sourceSha) throw fault('APPROVAL_INVALID');
  };
  const handle = (req: IncomingMessage, res: ServerResponse, event: 'request' | 'checkContinue' = 'request') => {
    try {assertHold();} catch {gate.close();}
    if (gate.snapshot().state !== 'ACTIVE' || !lifecycleReady) {
      // Holding liveness stays available without opening legacy DBs. It does not
      // claim that application readiness or restoration has been verified.
      const health = req.method === 'GET' && (req.url === '/health' || req.url === '/readiness');
      res.writeHead(health ? 200 : 503, {'Content-Type': 'application/json', 'Cache-Control': 'no-store', Connection: 'close'});
      res.end(health ? JSON.stringify({status: gate.snapshot().state === 'ACTIVE' ? 'STARTING' : gate.snapshot().state, applicationReady: false,
        databaseReadiness: 'NOT_ASSESSED', productionApproval: false}) : '{"error_code":"SERVICE_NOT_READY"}');
      return;
    }
    gate.dispatch(req, res, () => {
      if (!runtime) throw fault('RUNTIME_UNAVAILABLE');
      runtime.dispatch(req, res, event);
    });
  };
  return Object.freeze({
    snapshot: () => Object.freeze({...gate.snapshot(), bootId, listenerStarted, runtimeCleanup, lifecycleReady}),
    /** Concrete front listener. Production host/port are supplied by the reviewed
     * launcher; this module never chooses a live service or production port. */
    async listen(input: {host: '127.0.0.1' | '0.0.0.0'; port: number}): Promise<Readonly<{host: string; port: number}>> {
      if (listener || closePromise || gate.snapshot().state !== 'HOLD' || !['127.0.0.1', '0.0.0.0'].includes(input.host)
        || !Number.isInteger(input.port) || input.port < 0 || input.port > 65535) throw fault('LISTEN_INVALID');
      assertHold(); listener = createServer({maxHeaderSize: 8192, connectionsCheckingInterval: 1000}, handle);
      listener.on('checkContinue', (req, res) => handle(req, res, 'checkContinue'));
      listener.requestTimeout = 30_000; listener.headersTimeout = 10_000; listener.keepAliveTimeout = 1_000; listener.maxConnections = 20;
      listener.on('close', onListenerStopped); listener.on('error', onListenerStopped);
      const server = listener;
      await new Promise<void>((resolve, reject) => {
        const failed = () => {server.off('listening', ready); reject(fault('LISTEN_FAILED'));};
        const ready = () => {server.off('error', failed); listenerStarted = true; resolve();};
        server.once('error', failed); server.once('listening', ready);
        try {server.listen(input.port, input.host);} catch {gate.close(); failed();}
      });
      const address = server.address() as AddressInfo | null;
      if (!address || gate.snapshot().state !== 'HOLD') throw fault('LISTEN_FAILED');
      return Object.freeze({host: input.host, port: address.port});
    },
    async activate(approval: LegacyBootstrapApproval, receipt?: LegacyDrainReceipt) {
      authorized(approval);
      if (!listenerStarted || closePromise) throw fault('LISTENER_REQUIRED');
      try {
        await gate.activate({...binding, owner}, receipt);
        if (!lifecycleReady) {
          const work = gate.run(async () => {if (!runtime) throw fault('RUNTIME_UNAVAILABLE'); await runtime.activate();});
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {await Promise.race([work, new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(fault('LIFECYCLE_TIMEOUT')), lifecycleTimeoutMs);
          })]);} finally {if (timer) clearTimeout(timer);}
          await assertIdentity();
          if (gate.snapshot().state !== 'ACTIVE') throw fault('STARTUP_INTERRUPTED');
          lifecycleReady = true;
        }
      }
      catch {gate.close(); await closeRuntime(); throw fault('ACTIVATION_FAILED');}
    },
    async drain(approval: LegacyBootstrapApproval, input: {timeoutMs: number; signal?: AbortSignal}) {
      authorized(approval);
      if (!lifecycleReady) throw fault('LIFECYCLE_NOT_READY');
      try {assertHold();} catch {gate.close(); throw fault('HOLD_INVALID');}
      // beginDrain closes admission synchronously. No identity await may precede
      // it and leave an admission window while the caller believes it is closed.
      const receipt = await gate.beginDrain({...binding, owner}, input);
      try {await assertIdentity(); if (!gate.isReceiptCurrent(receipt)) throw fault('RECEIPT_STALE'); return receipt;}
      catch {gate.close(); throw fault('DRAIN_VERIFICATION_FAILED');}
    },
    isReceiptCurrent(receipt?: LegacyDrainReceipt) {
      try {assertHold(); return gate.isReceiptCurrent(receipt);} catch {gate.close(); return false;}
    },
    close(): Promise<void> {
      gate.close();
      if (!closePromise) {
        const attempt = (async () => {
          const server = listener;
          if (server?.listening) await new Promise<void>(resolve => {server.close(() => resolve()); server.closeAllConnections();});
          await closeRuntime();
        })();
        closePromise = attempt;
        // Do not permanently cache a busy rejection: after real settlement an
        // explicit retry may close the stores. Adapter cleanup stays idempotent.
        void attempt.then(() => {if (closePromise === attempt) closePromise = undefined;},
          () => {if (closePromise === attempt) closePromise = undefined;});
      }
      return closePromise;
    },
  });
}
