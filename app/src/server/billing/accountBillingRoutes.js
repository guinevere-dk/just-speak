"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAccountCommerceRoute = exports.ACCOUNT_COMMERCE_PATHS = void 0;
exports.refreshAccountAllowance = refreshAccountAllowance;
exports.createAccountBillingRoutes = createAccountBillingRoutes;
const accountAdmissionRoutes_1 = require("../accounts/accountAdmissionRoutes");
const maintenanceWork_1 = require("../accounts/maintenanceWork");
const creditPackService_1 = require("./creditPackService");
const betaRequest_1 = require("../betaRequest");
const subscriptionService_1 = require("./subscriptionService");
const billingRoutes_1 = require("./billingRoutes");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
exports.ACCOUNT_COMMERCE_PATHS = ['/api/v1/billing/status', '/api/v1/billing/verify', '/api/v1/billing/allowance', '/api/v1/billing/receipts', '/api/v1/mock-exam/ticket/start', '/api/v1/mock-exam/ticket/cancel'];
const isAccountCommerceRoute = (path) => exports.ACCOUNT_COMMERCE_PATHS.includes(path);
exports.isAccountCommerceRoute = isAccountCommerceRoute;
function billing(deps) {
    const supplied = [deps.policy, deps.publisher, deps.subscriptions].filter(Boolean).length;
    if (supplied !== 0 && supplied !== 3)
        throw Error('BILLING_CONFIGURATION_INVALID');
    return supplied === 3 ? { policy: deps.policy, publisher: deps.publisher, subscriptions: deps.subscriptions } : null;
}
async function refreshAccountAllowance(deps, authority, existingJob) {
    const account = authority.principal.account.identity.accountId;
    // Completing an already durable reservation must not mint a new enrollment or seat.
    // Only server ledger evidence qualifies; a client job ID alone grants nothing.
    if (deps.admission && deps.creditPacks && existingJob) {
        authority.assertCurrent();
        deps.participation.assertActive(authority.principal);
        if (deps.creditPacks.ledger.jobInfo(authority.principal, existingJob)?.state === 'reserved') {
            deps.creditPacks.ledger.assertReserved(authority.principal, existingJob);
            return;
        }
    }
    deps.admission?.store.assertAllowed(account, deps.admission.right(account));
    if (deps.creditPacks) {
        authority.assertCurrent();
        deps.participation.assertActive(authority.principal);
        deps.creditPacks.ledger.enroll(authority.principal);
        return;
    }
    const configured = billing(deps);
    authority.assertCurrent();
    deps.participation.assertActive(authority.principal);
    deps.allowances.enroll(authority.principal);
    deps.allowances.withholdPaid(authority.principal);
    if (!configured)
        return; // Any previously paid period remains withheld, never becomes extra free credits.
    const subscriptions = new subscriptionService_1.SubscriptionService(configured.policy, configured.publisher, configured.subscriptions, p => authority.revalidate(p), (p, s) => {
        authority.assertCurrent(p);
        if (!s.allowancePeriodKey) {
            if (s.eligible)
                throw Error('ALLOWANCE_RENEWAL_EVIDENCE_REQUIRED');
            return undefined;
        }
        deps.sales?.record(p.account.kind === 'signed_in' ? p.account.identity.accountId : '', s);
        deps.allowances.reconcilePaid(p, s, s.allowancePeriodKey);
        return undefined;
    }, deps.now);
    await subscriptions.status(authority.principal);
    authority.assertCurrent();
}
/** Optional local integration mount. Gateway MUST hold the existing valid Play
 * install/rate/concurrency admission for the whole handler. No runtime/env activation. */
function createAccountBillingRoutes(deps) {
    const configured = deps.creditPacks ? null : billing(deps);
    return async (req, res) => {
        let authority;
        const controller = new AbortController(), cancel = () => controller.abort();
        req.once('aborted', cancel);
        const onClose = () => { if (!res.writableEnded)
            cancel(); };
        res.once('close', onClose);
        const timeout = new Promise((_, reject) => controller.signal.addEventListener('abort', () => reject(Error('BILLING_UNAVAILABLE')), { once: true }));
        // The bounded promise is observed even on validation errors before any await.
        void timeout.catch(() => { });
        const timer = setTimeout(cancel, 30000);
        try {
            const session = req.headers['x-verory-account-session'], token = req.headers['x-verory-firebase-token'];
            if (typeof session !== 'string' || typeof token !== 'string' || token.length > 8192)
                throw new gatewayError_1.GatewayError('AUTH_REQUIRED');
            authority = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => deps.accounts.authenticate(req.headers.authorization, session, token, controller.signal)), timeout]);
            const captured = authority;
            if (deps.creditPacks) {
                captured.assertCurrent();
                deps.participation.assertActive(captured.principal);
                const account = captured.principal.account.identity.accountId;
                const restoring = req.url === '/api/v1/billing/verify';
                const existingRead = req.method === 'GET' && req.url !== '/api/v1/billing/status' && deps.creditPacks.ledger.isEnrolled(account);
                if (deps.admission && !restoring && !existingRead)
                    deps.admission.store.assertAllowed(account, deps.admission.right(account), req.url === '/api/v1/billing/status');
                if (!deps.admission || !restoring)
                    deps.creditPacks.ledger.enroll(captured.principal);
                const service = new creditPackService_1.CreditPackService({ ...deps.creditPacks, deferEnrollmentUntilVerified: !!deps.admission }), path = req.url;
                let output;
                if (path === '/api/v1/billing/verify' && req.method === 'POST') {
                    if (req.headers['content-encoding'] || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? ''))
                        throw Error('INVALID_REQUEST');
                    const body = JSON.parse((await (0, betaRequest_1.readBoundedBody)(req, 16384, 10000)).toString('utf8'));
                    const keys = body && typeof body === 'object' && !Array.isArray(body) ? Object.keys(body).sort().join(',') : '';
                    const isIos = keys === 'platform,purchaseToken' && body.platform === 'ios';
                    if (keys !== 'purchaseToken' && !isIos)
                        throw Error('INVALID_REQUEST');
                    // Existing guardian purchase protection is separate from free AI access.
                    if (deps.participation.status(captured.principal).ageDeclaration?.band !== '19_plus')
                        throw Error('GUARDIAN_PURCHASE_APPROVAL_REQUIRED');
                    output = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => isIos ? service.verifyApple(captured, body.purchaseToken) : service.verify(captured, body.purchaseToken)), timeout]);
                }
                else if (path === '/api/v1/mock-exam/ticket/start' && req.method === 'POST') {
                    if (!deps.creditPacks.entitlements)
                        throw Error('BILLING_UNAVAILABLE');
                    if (req.headers['content-encoding'] || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? ''))
                        throw Error('INVALID_REQUEST');
                    const body = JSON.parse((await (0, betaRequest_1.readBoundedBody)(req, 4096, 10000)).toString('utf8'));
                    if (!body || typeof body.sessionId !== 'string' || !['half', 'full'].includes(body.mode))
                        throw Error('INVALID_REQUEST');
                    try {
                        const started = deps.creditPacks.entitlements.startExamTicket(account, body.sessionId, body.mode);
                        output = { ok: true, ...started };
                    }
                    catch (err) {
                        const code = err instanceof Error ? err.message : '';
                        if (code === 'MOCK_EXAM_TICKET_REQUIRED' || code === 'MOCK_EXAM_TICKET_CLOSED') {
                            output = { ok: false, reason: code, entitlements: deps.creditPacks.entitlements.entitlements(account) };
                        }
                        else
                            throw err;
                    }
                }
                else if (path === '/api/v1/mock-exam/ticket/cancel' && req.method === 'POST') {
                    if (!deps.creditPacks.entitlements)
                        throw Error('BILLING_UNAVAILABLE');
                    if (req.headers['content-encoding'] || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? ''))
                        throw Error('INVALID_REQUEST');
                    const body = JSON.parse((await (0, betaRequest_1.readBoundedBody)(req, 4096, 10000)).toString('utf8'));
                    if (!body || typeof body.sessionId !== 'string')
                        throw Error('INVALID_REQUEST');
                    output = { ok: true, ...deps.creditPacks.entitlements.cancelExamTicket(account, body.sessionId) };
                }
                else if (req.method === 'GET' && path === '/api/v1/billing/status')
                    output = service.status(captured, { ios: String(req.headers['x-verory-platform'] ?? '').toLowerCase() === 'ios' });
                else if (req.method === 'GET' && path === '/api/v1/billing/allowance')
                    output = deps.creditPacks.ledger.status(captured.principal);
                else if (req.method === 'GET' && path === '/api/v1/billing/receipts')
                    output = { model: 'credit-packs', receipts: deps.creditPacks.ledger.receipts(captured.principal) };
                else {
                    res.writeHead(405, { 'Cache-Control': 'no-store' });
                    res.end();
                    return;
                }
                captured.assertCurrent();
                res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
                res.end(JSON.stringify(output));
                return;
            }
            if (!configured && req.url === '/api/v1/billing/verify')
                throw Error('BILLING_UNAVAILABLE');
            if (req.url === '/api/v1/billing/receipts') {
                if (req.method !== 'GET' || !deps.sales)
                    throw Error('BILLING_UNAVAILABLE');
                captured.assertCurrent();
                deps.participation.assertActive(captured.principal);
                if (captured.principal.account.kind !== 'signed_in')
                    throw Error('ACCOUNT_REQUIRED');
                const receipts = deps.sales.list(captured.principal.account.identity.accountId);
                captured.assertCurrent();
                res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
                res.end(JSON.stringify({ receipts }));
                return;
            }
            captured.assertCurrent();
            deps.participation.assertActive(captured.principal);
            deps.allowances.enroll(captured.principal);
            deps.allowances.withholdPaid(captured.principal);
            const subscriptions = configured && new subscriptionService_1.SubscriptionService(configured.policy, configured.publisher, configured.subscriptions, p => captured.revalidate(p), (p, s) => {
                captured.assertCurrent(p);
                // Missing renewal evidence cannot be substituted with expiry, an RTDN ID or client purchase state.
                if (!s.allowancePeriodKey) {
                    if (s.eligible)
                        throw Error('ALLOWANCE_RENEWAL_EVIDENCE_REQUIRED');
                    return undefined;
                }
                deps.sales?.record(p.account.kind === 'signed_in' ? p.account.identity.accountId : '', s);
                deps.allowances.reconcilePaid(p, s, s.allowancePeriodKey);
                return undefined;
            }, deps.now);
            if (req.url === '/api/v1/billing/allowance') {
                if (req.method !== 'GET') {
                    res.writeHead(405, { 'Cache-Control': 'no-store' });
                    res.end();
                    return;
                }
                if (subscriptions)
                    await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => subscriptions.status(captured.principal)), timeout]);
                captured.assertCurrent();
                const view = deps.allowances.status(captured.principal);
                res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
                res.end(JSON.stringify(view));
                return;
            }
            if (!subscriptions) {
                if (req.url !== '/api/v1/billing/status' || req.method !== 'GET') {
                    res.writeHead(405, { 'Cache-Control': 'no-store' });
                    res.end();
                    return;
                }
                res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
                res.end(JSON.stringify({ available: false, obfuscatedAccountId: null, products: [], subscriptions: [] }));
                return;
            }
            await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => (0, billingRoutes_1.createBillingRouteHandler)({ authorizeInstallAndQuota: async () => ({ release: () => { } }), authenticateAccount: async () => captured.principal, subscriptions })(req, res)), timeout]);
        }
        catch (error) {
            if (!res.destroyed && !res.writableEnded && (0, accountAdmissionRoutes_1.sendAdmissionError)(error, res))
                return;
            if (error instanceof gatewayError_1.GatewayError) {
                if (!res.destroyed && !res.writableEnded) {
                    res.writeHead(error.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
                    res.end(JSON.stringify(error.toJSON()));
                }
                return;
            }
            if (!res.destroyed && !res.writableEnded) {
                res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
                res.end(JSON.stringify({ error_code: 'BILLING_UNAVAILABLE' }));
            }
        }
        finally {
            clearTimeout(timer);
            cancel();
            authority?.dispose();
            req.off('aborted', cancel);
            res.off('close', onClose);
        }
    };
}
