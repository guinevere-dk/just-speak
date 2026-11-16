"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LocalMaintenanceQuiescence = exports.MaintenanceQuiescenceError = exports.MAINTENANCE_WRITER_SURFACES = void 0;
exports.createSyntheticLocalCoverageForTests = createSyntheticLocalCoverageForTests;
/** Offline, single-process instrumentation only. This is not an exclusive writer
 * lease for SQLite, another process, startup migration, or external providers. */
exports.MAINTENANCE_WRITER_SURFACES = [
    'http-request', 'billing-retry', 'ai-settlement', 'ai-results-purge',
    'ai-reports-purge', 'accounts-purge', 'deletions-purge', 'sales-purge',
    'managed-budget-startup', 'managed-budget-sync',
];
class MaintenanceQuiescenceError extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
        this.name = 'MaintenanceQuiescenceError';
    }
}
exports.MaintenanceQuiescenceError = MaintenanceQuiescenceError;
const syntheticCapabilityBrand = Symbol('synthetic-local-coverage');
const syntheticCapabilities = new WeakSet();
/** Deliberate test-only assertion, not evidence of a real exclusive writer lease.
 * No runtime entrypoint, environment variable, or public HTTP route uses this. */
function createSyntheticLocalCoverageForTests() {
    const capability = Object.freeze({ [syntheticCapabilityBrand]: true });
    syntheticCapabilities.add(capability);
    return capability;
}
const isOwner = (value) => value !== null && (typeof value === 'object' || typeof value === 'function');
const isSurface = (value) => typeof value === 'string' && exports.MAINTENANCE_WRITER_SURFACES.includes(value);
const validSurfaces = (surfaces) => Array.isArray(surfaces) && surfaces.length > 0 && surfaces.every(isSurface) && new Set(surfaces).size === surfaces.length;
class LocalMaintenanceQuiescence {
    options;
    state = 'ACTIVE';
    generation = 0;
    inFlight = 0;
    bindingOwner;
    surfaces = new Set();
    coverage = 'UNKNOWN';
    pending;
    currentLease;
    failureCode;
    constructor(options = {}) {
        this.options = options;
    }
    snapshot() {
        return Object.freeze({
            scope: 'LOCAL_PROCESS_ONLY',
            productionGate: 'NO_GO_EXTERNAL_WRITERS',
            state: this.state, generation: this.generation, inFlight: this.inFlight,
            coverage: this.coverage, failureCode: this.failureCode,
            boundSurfaces: Object.freeze([...this.surfaces]),
        });
    }
    isAdmitting() { return this.state === 'ACTIVE'; }
    /** One server instance owns the binding. Reuse on another server/restart is
     * rejected rather than silently inheriting a previous coverage attestation. */
    bindWriterSurfaces(bindingOwner, surfaces) {
        if (this.state !== 'ACTIVE' || this.bindingOwner || this.inFlight !== 0 || !isOwner(bindingOwner) || !validSurfaces(surfaces)) {
            throw new MaintenanceQuiescenceError('BINDING_INVALID');
        }
        this.bindingOwner = bindingOwner;
        this.surfaces = new Set(surfaces);
    }
    /** Completeness is never inferred from construction or binding. Tests must
     * assert their closed world and the EXACT surfaces bound by the server. */
    attestSyntheticCoverage(input) {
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
    enter(surface) {
        if (this.state !== 'ACTIVE')
            throw new MaintenanceQuiescenceError('WRITE_ADMISSION_CLOSED');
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
    runSync(surface, work) {
        const lease = this.enter(surface);
        try {
            const result = work();
            if (result !== null && (typeof result === 'object' || typeof result === 'function')
                && typeof result.then === 'function') {
                // Even accidental misuse cannot report idle while its promise commits.
                // Preserve the result/cause and outstanding reference, but require the
                // caller to repair the incorrect synchronous coverage before any drain.
                const retained = lease.track(() => Promise.resolve(result));
                this.fail('ASYNC_WRITER_IN_SYNC_SCOPE');
                return retained;
            }
            return result;
        }
        finally {
            lease.finish();
        }
    }
    runAsync(surface, work) {
        const lease = this.enter(surface);
        try {
            return lease.track(work);
        }
        finally {
            lease.finish();
        }
    }
    /** Admission closes synchronously, before returning the drain promise. A
     * failed/aborted/timed-out attempt never reopens admission or yields a lease. */
    drain(input) {
        if (this.state !== 'ACTIVE')
            return Promise.reject(new MaintenanceQuiescenceError('DRAIN_ALREADY_STARTED'));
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
        const lease = Object.freeze({ scope: 'LOCAL_PROCESS_ONLY', owner: input.owner, generation: this.generation });
        const promise = new Promise((resolve, reject) => {
            this.pending = { lease, deadline: Date.now() + input.timeoutMs, resolve, reject, signal: input.signal };
        });
        const pending = this.pending;
        pending.timer = setTimeout(() => this.fail('DRAIN_TIMEOUT'), input.timeoutMs);
        if (input.signal) {
            pending.abort = () => this.fail('DRAIN_ABORTED');
            input.signal.addEventListener('abort', pending.abort, { once: true });
        }
        this.emit('maintenance_state');
        if (this.state !== 'DRAINING')
            return promise;
        if (input.signal?.aborted)
            this.fail('DRAIN_ABORTED');
        else if (this.coverage !== 'SYNTHETIC_VERIFIED' || !this.bindingOwner)
            this.fail('UNKNOWN_WRITER_NO_GO');
        else
            this.tryQuiesce();
        return promise;
    }
    resume(lease) {
        if (this.state !== 'QUIESCED' || this.pending || this.currentLease !== lease || lease.generation !== this.generation) {
            throw new MaintenanceQuiescenceError('RESUME_LEASE_INVALID');
        }
        this.currentLease = undefined;
        this.state = 'RESUMING';
        this.emit('maintenance_state');
        // A diagnostic observer may synchronously close the server. Never reopen it.
        if (this.state !== 'RESUMING')
            return;
        this.state = 'ACTIVE';
        this.emit('maintenance_state');
    }
    /** Server close/error invalidates the generation, but does NOT erase live
     * references: provider promises may continue after sockets have closed. */
    close() {
        if (this.state === 'CLOSED')
            return;
        this.generation += 1;
        this.state = 'CLOSED';
        this.currentLease = undefined;
        this.failureCode = 'TRACKER_CLOSED';
        const pending = this.takePending();
        pending?.reject(new MaintenanceQuiescenceError('TRACKER_CLOSED'));
        this.emit('maintenance_state', 'TRACKER_CLOSED');
    }
    makeWriter(surface) {
        let finished = false;
        this.inFlight += 1;
        const finish = () => {
            if (finished)
                return;
            finished = true;
            this.inFlight -= 1;
            this.emit('maintenance_writer_finish', undefined, surface);
            this.tryQuiesce();
        };
        const track = (work) => {
            if (finished)
                return Promise.reject(new MaintenanceQuiescenceError('WRITER_LEASE_FINISHED'));
            if (this.state === 'CLOSED')
                return Promise.reject(new MaintenanceQuiescenceError('TRACKER_CLOSED'));
            // An admitted operation can start continuations while draining (or after
            // timeout). The still-open parent reference prevents premature quiescence.
            const child = this.makeWriter(surface);
            if (this.snapshot().state === 'CLOSED') {
                child.finish();
                return Promise.reject(new MaintenanceQuiescenceError('TRACKER_CLOSED'));
            }
            const context = Object.freeze({ track: child.track });
            try {
                return Promise.resolve(work(context)).then(value => { child.finish(); return value; }, error => { child.finish(); throw error; });
            }
            catch (error) {
                child.finish();
                return Promise.reject(error);
            }
        };
        const lease = Object.freeze({ finish, track });
        this.emit('maintenance_writer_enter', undefined, surface);
        return lease;
    }
    tryQuiesce() {
        const pending = this.pending;
        if (this.state !== 'DRAINING' || !pending)
            return;
        if (pending.signal?.aborted) {
            this.fail('DRAIN_ABORTED');
            return;
        }
        // Timer callbacks can be delayed by synchronous commits; elapsed time is
        // checked here too, so a late finish cannot outrun its timeout callback.
        if (Date.now() >= pending.deadline) {
            this.fail('DRAIN_TIMEOUT');
            return;
        }
        if (this.coverage !== 'SYNTHETIC_VERIFIED' || !this.bindingOwner) {
            this.fail('UNKNOWN_WRITER_NO_GO');
            return;
        }
        if (this.inFlight !== 0)
            return;
        this.currentLease = pending.lease;
        this.state = 'QUIESCED';
        this.emit('maintenance_state');
        // Keep completion pending during observer delivery: close/error/abort may
        // synchronously invalidate this generation, and must reject rather than
        // return an already-stale successful lease to the waiting caller.
        if (this.pending !== pending || this.snapshot().state !== 'QUIESCED' || this.currentLease !== pending.lease)
            return;
        this.takePending();
        pending.resolve(pending.lease);
    }
    fail(code) {
        if (this.state === 'CLOSED' || this.state === 'FAILED')
            return;
        this.state = 'FAILED';
        this.failureCode = code;
        this.currentLease = undefined;
        const pending = this.takePending();
        pending?.reject(new MaintenanceQuiescenceError(code));
        this.emit('maintenance_state', code);
    }
    takePending() {
        const pending = this.pending;
        this.pending = undefined;
        if (pending?.timer)
            clearTimeout(pending.timer);
        if (pending?.signal && pending.abort)
            pending.signal.removeEventListener('abort', pending.abort);
        return pending;
    }
    emit(event, code, surface) {
        try {
            this.options.onEvent?.(Object.freeze({ event, state: this.state, generation: this.generation, inFlight: this.inFlight,
                ...(code ? { code } : {}), ...(surface ? { surface } : {}) }));
        }
        catch { /* Diagnostics cannot change accounting or expose arbitrary error text. */ }
    }
}
exports.LocalMaintenanceQuiescence = LocalMaintenanceQuiescence;
