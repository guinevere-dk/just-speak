"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createBillingRouteHandler = createBillingRouteHandler;
const betaRequest_1 = require("../betaRequest");
const contracts_1 = require("../../commerce/billing/contracts");
const safeCodes = {
    ACCOUNT_REQUIRED: 401, BILLING_UNAVAILABLE: 503, INVALID_PURCHASE_TOKEN: 400, PURCHASE_ACCOUNT_MISMATCH: 409,
    PURCHASE_PRODUCT_MISMATCH: 400, TEST_PURCHASE_NOT_ALLOWED: 400, UNSUPPORTED_SUBSCRIPTION_PLAN: 400,
    LINKED_PURCHASE_REQUIRES_RECONCILIATION: 409, PLAY_AUTH_UNAVAILABLE: 503, PLAY_VERIFICATION_UNAVAILABLE: 503,
    PLAY_RESPONSE_INVALID: 503, VERIFICATION_SUPERSEDED: 409, PURCHASE_LIMIT: 429, REQUEST_TOO_LARGE: 413, REQUEST_TIMEOUT: 408,
};
/** Optional mount hook. Returns false for unrelated paths. Gateway/auth wiring is owned by the parent integration.
 * Bodies, purchase tokens, provider URLs/responses and account IDs are never logged or echoed on errors. */
function createBillingRouteHandler(dependencies) {
    return async (req, res) => {
        const path = req.url;
        if (path !== '/api/v1/billing/status' && path !== '/api/v1/billing/verify')
            return false;
        const send = (status, value) => {
            if (res.destroyed || res.writableEnded)
                return;
            res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify(value));
        };
        let admission = false;
        try {
            if (req.method !== (path.endsWith('/status') ? 'GET' : 'POST')) {
                send(405, { error_code: 'METHOD_NOT_ALLOWED' });
                return true;
            }
            admission = await dependencies.authorizeInstallAndQuota(req);
            if (!admission) {
                send(403, { error_code: 'INSTALL_AUTHORIZATION_REQUIRED' });
                return true;
            }
            const principal = await dependencies.authenticateAccount(req);
            if (!principal)
                throw Error('ACCOUNT_REQUIRED');
            if (!dependencies.subscriptions) {
                if (path.endsWith('/status'))
                    send(200, { available: false, obfuscatedAccountId: null, products: [], subscriptions: [] });
                else
                    throw Error('BILLING_UNAVAILABLE');
                return true;
            }
            if (path.endsWith('/status'))
                send(200, await dependencies.subscriptions.status(principal));
            else {
                if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
                    send(400, { error_code: 'INVALID_REQUEST' });
                    return true;
                }
                const body = await (0, betaRequest_1.readBoundedBody)(req, 8192, 10_000);
                let value;
                try {
                    value = JSON.parse(body.toString('utf8'));
                }
                catch {
                    send(400, { error_code: 'INVALID_REQUEST' });
                    return true;
                }
                if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1 || !(0, contracts_1.isPurchaseToken)(value.purchaseToken)) {
                    send(400, { error_code: 'INVALID_REQUEST' });
                    return true;
                }
                send(200, await dependencies.subscriptions.verify(principal, value.purchaseToken));
            }
        }
        catch (error) {
            const code = typeof error?.code === 'string' ? error.code : error instanceof Error ? error.message : '';
            send(safeCodes[code] ?? 503, { error_code: Object.hasOwn(safeCodes, code) ? code : 'BILLING_UNAVAILABLE' });
        }
        finally {
            // Parent holds its provider-independent concurrency admission until all provider/body work has finished.
            if (admission) {
                try {
                    admission.release();
                }
                catch { /* failed release remains fail-closed in the parent's limiter */ }
            }
        }
        return true;
    };
}
