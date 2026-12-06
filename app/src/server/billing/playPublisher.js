"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GooglePlayPublisher = exports.purchaseReference = void 0;
exports.verifySubscriptionResponse = verifySubscriptionResponse;
const maintenanceWork_1 = require("../accounts/maintenanceWork");
const crypto_1 = require("crypto");
const contracts_1 = require("../../commerce/billing/contracts");
const purchaseReference = (token) => {
    if (!(0, contracts_1.isPurchaseToken)(token))
        throw Error('INVALID_PURCHASE_TOKEN');
    return 'play_' + (0, crypto_1.createHash)('sha256').update(token).digest('hex');
};
exports.purchaseReference = purchaseReference;
const states = {
    SUBSCRIPTION_STATE_PENDING: 'pending', SUBSCRIPTION_STATE_ACTIVE: 'active', SUBSCRIPTION_STATE_CANCELED: 'canceled',
    SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'grace', SUBSCRIPTION_STATE_ON_HOLD: 'hold', SUBSCRIPTION_STATE_PAUSED: 'paused',
    SUBSCRIPTION_STATE_EXPIRED: 'expired', SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: 'revoked',
};
const timestamp = (raw) => {
    if (typeof raw !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(raw))
        throw Error('PLAY_RESPONSE_INVALID');
    const value = Date.parse(raw);
    if (!Number.isSafeInteger(value) || value < 0)
        throw Error('PLAY_RESPONSE_INVALID');
    return value;
};
/** Accepts a Google API response ONLY, never client fields, order IDs, signatures or notification claims.
 * Deliberately supports one auto-renewing base plan without offers/replacements/prepaid/installments. */
function verifySubscriptionResponse(raw, token, expectedBinding, rawPolicy, nowMs) {
    const policy = (0, contracts_1.captureSubscriptionPolicy)(rawPolicy);
    if (!(0, contracts_1.isAccountBinding)(expectedBinding) || !Number.isSafeInteger(nowMs) || nowMs < 0)
        throw Error('BILLING_CONFIGURATION_INVALID');
    if (!raw || typeof raw !== 'object')
        throw Error('PLAY_RESPONSE_INVALID');
    const body = raw;
    if (body.kind !== 'androidpublisher#subscriptionPurchaseV2')
        throw Error('PLAY_RESPONSE_INVALID');
    if (body.externalAccountIdentifiers?.obfuscatedExternalAccountId !== expectedBinding)
        throw Error('PURCHASE_ACCOUNT_MISMATCH');
    if (body.testPurchase != null && !policy.allowTestPurchases)
        throw Error('TEST_PURCHASE_NOT_ALLOWED');
    // Play-center resubscribe can associate via expiredExternalAccountIdentifiers instead of the current binding.
    // This release requires direct authenticated binding and deliberately does not guess/transfer that association.
    if (body.outOfAppPurchaseContext != null)
        throw Error('UNSUPPORTED_SUBSCRIPTION_PLAN');
    // No replacement flow is offered by this release. Fail closed until atomic linked-token reconciliation exists.
    if (body.linkedPurchaseToken != null)
        throw Error('LINKED_PURCHASE_REQUIRES_RECONCILIATION');
    if (!Array.isArray(body.lineItems) || body.lineItems.length !== 1)
        throw Error('UNSUPPORTED_SUBSCRIPTION_PLAN');
    const item = body.lineItems[0], productId = item?.productId, basePlanId = item?.offerDetails?.basePlanId;
    if (!policy.products.some(p => p.productId === productId && p.basePlanId === basePlanId))
        throw Error('PURCHASE_PRODUCT_MISMATCH');
    if (item.offerDetails?.offerId != null || item.prepaidPlan != null || item.deferredItemReplacement != null
        || item.deferredItemRemoval != null || item.itemReplacement != null || item.autoRenewingPlan?.installmentDetails != null)
        throw Error('UNSUPPORTED_SUBSCRIPTION_PLAN');
    const state = states[body.subscriptionState] ?? 'unknown';
    const expiresAtMs = item.expiryTime == null && ['pending', 'revoked'].includes(state) ? 0 : timestamp(item.expiryTime);
    if (body.acknowledgementState !== 'ACKNOWLEDGEMENT_STATE_PENDING' && body.acknowledgementState !== 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED')
        throw Error('PLAY_RESPONSE_INVALID');
    if (['active', 'canceled', 'grace'].includes(state) && (!item.autoRenewingPlan || typeof item.autoRenewingPlan.autoRenewEnabled !== 'boolean'))
        throw Error('UNSUPPORTED_SUBSCRIPTION_PLAN');
    const successfulOrder = item.latestSuccessfulOrderId;
    if (successfulOrder !== undefined && (typeof successfulOrder !== 'string' || !successfulOrder.length || successfulOrder.length > 256 || /[\x00-\x20\x7f]/.test(successfulOrder)))
        throw Error('PLAY_RESPONSE_INVALID');
    return { purchaseRef: (0, exports.purchaseReference)(token), productId, basePlanId, state, expiresAtMs, verifiedAtMs: nowMs,
        ...(successfulOrder ? { allowancePeriodKey: (0, crypto_1.createHash)('sha256').update(JSON.stringify([(0, exports.purchaseReference)(token), successfulOrder])).digest('hex') } : {}),
        eligible: ['active', 'canceled', 'grace'].includes(state) && expiresAtMs > nowMs,
        acknowledgementPending: body.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING' };
}
/** Credentials are supplied by approved server infrastructure; this adapter never creates accounts, keys or grants.
 * A Play Integrity access token has a different scope and must not be reused implicitly. */
class GooglePlayPublisher {
    getAccessToken;
    packageName;
    fetcher;
    timeoutMs;
    constructor(getAccessToken, packageName = 'com.justspeak.app', fetcher = fetch, timeoutMs = 15_000) {
        this.getAccessToken = getAccessToken;
        this.packageName = packageName;
        this.fetcher = fetcher;
        this.timeoutMs = timeoutMs;
        if (packageName !== 'com.justspeak.app' || !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000)
            throw Error('BILLING_CONFIGURATION_INVALID');
    }
    async request(path, method) {
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
            const access = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => this.getAccessToken()), new Promise((_, reject) => {
                    controller.signal.addEventListener('abort', () => reject(Error('PLAY_VERIFICATION_UNAVAILABLE')), { once: true });
                })]);
            if (typeof access !== 'string' || !access || /[\s\x00-\x1f]/.test(access))
                throw Error('PLAY_AUTH_UNAVAILABLE');
            const response = await this.fetcher(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(this.packageName)}/${path}`, { method, headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
                body: method === 'POST' ? '{}' : undefined, signal: controller.signal, redirect: 'error' });
            if (!response.ok)
                throw Error(response.status === 401 || response.status === 403 ? 'PLAY_AUTH_UNAVAILABLE' : 'PLAY_VERIFICATION_UNAVAILABLE');
            if (method === 'POST')
                return undefined; // successful acknowledgement has an empty body
            if (!response.body)
                throw Error('PLAY_RESPONSE_INVALID');
            const reader = response.body.getReader(), chunks = [];
            let bytes = 0;
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done)
                        break;
                    bytes += value.length;
                    if (bytes > 128_000)
                        throw Error('PLAY_RESPONSE_INVALID');
                    chunks.push(value);
                }
            }
            finally {
                await reader.cancel().catch(() => { });
                reader.releaseLock();
            }
            return JSON.parse(Buffer.concat(chunks).toString('utf8'));
        }
        catch (error) {
            if (error instanceof Error && ['PLAY_AUTH_UNAVAILABLE', 'PLAY_RESPONSE_INVALID', 'PLAY_VERIFICATION_UNAVAILABLE'].includes(error.message))
                throw error;
            throw Error('PLAY_VERIFICATION_UNAVAILABLE'); // never propagate token-bearing URL, response or provider error
        }
        finally {
            clearTimeout(timer);
        }
    }
    getSubscription(token) {
        if (!(0, contracts_1.isPurchaseToken)(token))
            throw Error('INVALID_PURCHASE_TOKEN');
        // Package authority is the server-configured API path; subscriptionsv2 has no package field to echo-check.
        return this.request(`purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`, 'GET');
    }
    getProductPurchase(token) { if (!(0, contracts_1.isPurchaseToken)(token))
        throw Error('INVALID_PURCHASE_TOKEN'); return this.request(`purchases/productsv2/tokens/${encodeURIComponent(token)}`, 'GET'); }
    async consumeProduct(productId, token) { if (!(0, contracts_1.isPurchaseToken)(token) || !/^[a-z0-9][a-z0-9._-]{0,149}$/.test(productId))
        throw Error('INVALID_PURCHASE_TOKEN'); await this.request(`purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}:consume`, 'POST'); }
    async acknowledgeProduct(productId, token) { if (!(0, contracts_1.isPurchaseToken)(token) || !/^[a-z0-9][a-z0-9._-]{0,149}$/.test(productId))
        throw Error('INVALID_PURCHASE_TOKEN'); await this.request(`purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}:acknowledge`, 'POST'); }
    /** Read-only voided subscription orders. No refund/revoke API mutation. */
    async listVoidedPurchases(startMs, endMs, pageToken) {
        if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) || startMs < 0 || endMs <= startMs || endMs - startMs > 30 * 86400000
            || (pageToken !== undefined && (typeof pageToken !== 'string' || !pageToken.length || pageToken.length > 4096)))
            throw Error('INVALID_VOIDED_WINDOW');
        // Google's 30-day bound is evaluated after token acquisition/network transit.
        // Sending exactly (our now - 30 days) becomes too old before it arrives.
        // Its documented default start covers the complete provider-side 30 days.
        const query = new URLSearchParams({ type: '1', includeQuantityBasedPartialRefund: 'false', endTime: String(endMs), maxResults: '100' });
        if (endMs - startMs < 30 * 86400000)
            query.set('startTime', String(startMs));
        if (pageToken)
            query.set('token', pageToken);
        return this.request('purchases/voidedpurchases?' + query.toString(), 'GET');
    }
    async acknowledgeSubscription(productId, token) {
        if (!(0, contracts_1.isPurchaseToken)(token) || !/^[a-z0-9][a-z0-9._-]{0,149}$/.test(productId))
            throw Error('INVALID_PURCHASE_TOKEN');
        await this.request(`purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}:acknowledge`, 'POST');
    }
}
exports.GooglePlayPublisher = GooglePlayPublisher;
