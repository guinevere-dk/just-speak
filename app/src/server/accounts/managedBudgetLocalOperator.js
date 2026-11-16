"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createManagedBudgetLocalOperator = createManagedBudgetLocalOperator;
const adminMonitor_1 = require("../admin/adminMonitor");
const managedBudgetRuntime_1 = require("./managedBudgetRuntime");
const managedAiBudget_1 = require("./managedAiBudget");
const failure = (code = 'UNAVAILABLE') => Error('MANAGED_LOCAL_OPERATOR_' + code);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
    && [Object.prototype, null].includes(Object.getPrototypeOf(v)) && Object.values(Object.getOwnPropertyDescriptors(v)).every(d => 'value' in d);
const hex = (v) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
/** Local capability, not a listener or public route. The runtime supplies its
 * SAME session service and budget writer. Every command authenticates the real
 * owner again; a caller-provided UID, actor callback or JSON approval cannot
 * substitute for that authentication. Digest confirmation expresses consent to
 * the exact already-reviewed command, not a signature or new identity system. */
function createManagedBudgetLocalOperator(options) {
    const now = options.now ?? Date.now, timeoutMs = options.timeoutMs ?? 10000;
    if (!options.maintenance || typeof options.authenticate !== 'function' || typeof options.monitor?.isOwner !== 'function'
        || typeof options.isOpen !== 'function' || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000)
        throw failure();
    let closed = false, busy = false, current;
    const active = () => { if (closed || !options.isOpen())
        throw failure(); };
    const close = () => { closed = true; current?.abort(); };
    const getBinding = () => { try {
        active();
        return options.maintenance.getBinding();
    }
    catch {
        throw failure();
    } };
    const execute = async (credentials, confirmedSha256, digest, binding, work, signal) => {
        active();
        if (busy)
            throw failure('BUSY');
        if (!plain(credentials) || Object.keys(credentials).sort().join(',') !== 'authorization,firebaseToken,sessionToken'
            || ![credentials.authorization, credentials.sessionToken, credentials.firebaseToken].every(v => typeof v === 'string' && v.length > 0 && v.length <= 8192 && !/[\r\n\x00]/.test(v))
            || !/^Bearer [^\s]+$/.test(credentials.authorization) || !hex(confirmedSha256) || confirmedSha256 !== digest)
            throw failure('INVALID_REQUEST');
        if (signal?.aborted)
            throw failure('CANCELLED');
        const controller = new AbortController();
        current = controller;
        busy = true;
        let authority, timedOut = false, timer;
        const cancel = () => controller.abort();
        signal?.addEventListener('abort', cancel, { once: true });
        const check = () => {
            active();
            const at = now(), authAt = authority?.authenticatedAtMs, live = options.maintenance.getBinding();
            if (controller.signal.aborted || !Number.isSafeInteger(at) || typeof authAt !== 'number' || !Number.isSafeInteger(authAt)
                || authAt > at || at - authAt > 300000 || live.generation !== binding.generation || live.projectId !== binding.projectId
                || live.ownerIdentitySha256 !== binding.ownerIdentitySha256 || !authority || !options.monitor.isOwner(authority.principal)
                || (0, adminMonitor_1.adminIdentityHash)(authority.principal) !== binding.ownerIdentitySha256)
                throw failure('AUTH_REQUIRED');
            authority.assertCurrent();
        };
        let rejectCancel;
        const aborted = () => rejectCancel(failure(timedOut ? 'TIMEOUT' : 'CANCELLED'));
        const cancelled = new Promise((_, reject) => { rejectCancel = reject; });
        controller.signal.addEventListener('abort', aborted, { once: true });
        timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
        const operation = (async () => {
            try {
                // Only this already-bound service may mint authority. Never accept one in
                // the command body, and clear credentials via dispose even after timeout.
                authority = await options.authenticate(credentials.authorization, credentials.sessionToken, credentials.firebaseToken, controller.signal);
                check();
                if (!await authority.revalidate())
                    throw failure('AUTH_REQUIRED');
                check();
                const actor = { identitySha256: binding.ownerIdentitySha256, assertCurrent: approved => {
                        if (approved !== digest)
                            throw failure('INVALID_REQUEST');
                        check();
                    } };
                return await work(actor);
            }
            finally {
                try {
                    authority?.dispose();
                }
                finally {
                    if (timer)
                        clearTimeout(timer);
                    signal?.removeEventListener('abort', cancel);
                    controller.signal.removeEventListener('abort', aborted);
                    if (current === controller)
                        current = undefined;
                    busy = false;
                }
            }
        })();
        // A timed-out provider/auth await may still be settling. Keep busy until its
        // actual finally, and reject its actor checks before any delayed commit.
        if (controller.signal.aborted)
            aborted();
        try {
            return await Promise.race([operation, cancelled]);
        }
        catch (error) {
            const code = error instanceof Error && /^MANAGED_LOCAL_OPERATOR_(UNAVAILABLE|BUSY|INVALID_REQUEST|AUTH_REQUIRED|CANCELLED|TIMEOUT)$/.test(error.message) ? error.message : 'MANAGED_LOCAL_OPERATOR_REJECTED';
            throw Error(code);
        }
    };
    return Object.freeze({ getBinding, close,
        async prepare(request, credentials, confirmedSha256, signal) {
            let captured, digest;
            try {
                if (!plain(request))
                    throw Error();
                captured = structuredClone(request);
                digest = (0, managedBudgetRuntime_1.managedBaselinePrepareDigest)(captured);
            }
            catch {
                throw failure('INVALID_REQUEST');
            }
            return execute(credentials, confirmedSha256, digest, captured, actor => options.maintenance.prepareProviderBaseline(captured, actor), signal);
        },
        async reconcile(approval, preparation, credentials, confirmedSha256, signal) {
            let captured, receipt, digest;
            try {
                if (!plain(approval) || !plain(preparation))
                    throw Error();
                captured = structuredClone(approval);
                receipt = structuredClone(preparation);
                digest = (0, managedAiBudget_1.managedBaselineApprovalDigest)(captured);
            }
            catch {
                throw failure('INVALID_REQUEST');
            }
            return execute(credentials, confirmedSha256, digest, captured, actor => options.maintenance.reconcileProviderBaseline(captured, actor, receipt), signal);
        },
    });
}
