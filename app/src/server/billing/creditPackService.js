"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreditPackLifecycleProcessor = exports.CreditPackService = void 0;
exports.verifyCreditPackResponse = verifyCreditPackResponse;
const creditPacks_1 = require("../../commerce/billing/creditPacks");
const contracts_1 = require("../../commerce/billing/contracts");
const playPublisher_1 = require("./playPublisher");
/** Only Google Publisher responses are accepted. Quantity one, ordinary buy
 * options and authenticated obfuscated binding are required. No device grants. */
function verifyCreditPackResponse(raw, token, binding, allowTest) {
    if (!(0, contracts_1.isPurchaseToken)(token) || !(0, contracts_1.isAccountBinding)(binding) || !raw || raw.kind !== 'androidpublisher#productPurchaseV2')
        throw Error('PLAY_RESPONSE_INVALID');
    if (raw.obfuscatedExternalAccountId !== binding)
        throw Error('PURCHASE_ACCOUNT_MISMATCH');
    if (raw.testPurchaseContext != null && !allowTest)
        throw Error('TEST_PURCHASE_NOT_ALLOWED');
    if (!Array.isArray(raw.productLineItem) || raw.productLineItem.length !== 1)
        throw Error('PURCHASE_PRODUCT_MISMATCH');
    const item = raw.productLineItem[0], details = item?.productOfferDetails, pack = (0, creditPacks_1.creditPack)(item?.productId);
    if (!pack || !details || details.quantity !== 1 || details.offerId != null || details.rentOfferDetails != null || details.preorderOfferDetails != null || details.purchaseOptionId !== 'buy')
        throw Error('PURCHASE_PRODUCT_MISMATCH');
    const state = raw.purchaseStateContext?.purchaseState;
    if (!['PURCHASED', 'PENDING', 'CANCELLED'].includes(state) || !['CONSUMPTION_STATE_YET_TO_BE_CONSUMED', 'CONSUMPTION_STATE_CONSUMED'].includes(details.consumptionState) || !['ACKNOWLEDGEMENT_STATE_PENDING', 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'].includes(raw.acknowledgementState))
        throw Error('PLAY_RESPONSE_INVALID');
    if (state === 'PURCHASED' && (typeof raw.orderId !== 'string' || !raw.orderId.length || raw.orderId.length > 256 || /[\x00-\x20\x7f]/.test(raw.orderId) || typeof raw.purchaseCompletionTime !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(raw.purchaseCompletionTime) || !Number.isSafeInteger(Date.parse(raw.purchaseCompletionTime))))
        throw Error('PLAY_RESPONSE_INVALID');
    return { purchaseRef: (0, playPublisher_1.purchaseReference)(token), productId: pack.productId, state: state === 'PURCHASED' ? 'purchased' : state === 'PENDING' ? 'pending' : 'canceled', consumptionPending: details.consumptionState !== 'CONSUMPTION_STATE_CONSUMED', orderId: raw.orderId, purchaseCompletionTime: raw.purchaseCompletionTime };
}
class CreditPackService {
    deps;
    constructor(deps) {
        this.deps = deps;
    }
    status(authority) { authority.assertCurrent(); this.deps.ledger.enroll(authority.principal); return { model: 'credit-packs', available: this.deps.salesEnabled, obfuscatedAccountId: this.deps.salesEnabled ? authority.principal.obfuscatedAccountId : null, products: this.deps.salesEnabled ? creditPacks_1.CREDIT_PACKS.map(p => ({ productId: p.productId })) : [], purchases: this.deps.ledger.purchases(authority.principal) }; }
    async verify(authority, token) {
        if (!(0, contracts_1.isPurchaseToken)(token))
            throw Error('INVALID_PURCHASE_TOKEN');
        authority.assertCurrent();
        const p = authority.principal;
        this.deps.ledger.enroll(p);
        const owner = this.deps.ledger.boundOwner(token);
        if (owner && p.account.kind === 'signed_in' && owner !== p.account.identity.accountId)
            throw Error('PURCHASE_ACCOUNT_MISMATCH');
        const raw = await this.deps.publisher.getProductPurchase(token);
        if (!await authority.revalidate())
            throw Error('ACCOUNT_REQUIRED');
        authority.assertCurrent();
        const s = verifyCreditPackResponse(raw, token, p.obfuscatedAccountId, this.deps.allowTestPurchases);
        if (s.state === 'canceled') {
            this.deps.ledger.revokePurchase(s.purchaseRef);
            return { ...s, consumptionPending: false };
        }
        if (s.state === 'pending')
            return { ...s, consumptionPending: false };
        if (this.deps.ledger.purchaseBlocked(s.purchaseRef))
            throw Error('PURCHASE_REVOKED');
        // Never reconstruct a consumed purchase from a client replay or empty DB.
        if (!this.deps.ledger.hasPurchase(s.purchaseRef)) {
            if (!this.deps.salesEnabled || !s.consumptionPending)
                throw Error('PURCHASE_RESTORE_REVIEW_REQUIRED');
            const pack = (0, creditPacks_1.creditPack)(s.productId);
            this.deps.ledger.grant(p, token, s.productId, JSON.stringify({ version: creditPacks_1.CREDIT_PACK_TERMS_VERSION, terms: creditPacks_1.CREDIT_PACK_TERMS, productId: pack.productId, credits: pack.credits, catalogPriceKrw: pack.priceKrw, orderId: s.orderId, purchaseCompletionTime: s.purchaseCompletionTime, recordedAtMs: (this.deps.now ?? Date.now)() }));
        }
        if (this.deps.ledger.isConsumed(s.purchaseRef))
            s.consumptionPending = false;
        if (!s.consumptionPending)
            this.deps.ledger.consumed(s.purchaseRef);
        else {
            try {
                await this.deps.publisher.consumeProduct(s.productId, token);
                this.deps.ledger.consumed(s.purchaseRef);
                s.consumptionPending = false;
            }
            catch { /* Durable retry survives restart; no second grant. */ }
            if (!await authority.revalidate())
                throw Error('ACCOUNT_REQUIRED');
            authority.assertCurrent();
        }
        if (this.deps.ledger.purchaseBlocked(s.purchaseRef))
            throw Error('PURCHASE_REVOKED');
        return { purchaseRef: s.purchaseRef, productId: s.productId, state: s.state, consumptionPending: s.consumptionPending };
    }
}
exports.CreditPackService = CreditPackService;
/** Notifications cannot claim/grant purchases. Refunds are confirmed with a
 * current Publisher response or the authenticated Voided Purchases API. */
class CreditPackLifecycleProcessor {
    deps;
    lastSweep = 0;
    constructor(deps) {
        this.deps = deps;
    }
    active(signal) { if (signal?.aborted)
        throw Error('RTDN_RETRY'); }
    async process(n, signal) {
        this.active(signal);
        if (n.kind === 'test')
            return;
        if (n.kind === 'subscription' || n.kind === 'voided' && n.productType !== 2)
            return;
        if (n.kind === 'voided') {
            await this.sweepRefunds(signal, true);
            if (!this.deps.ledger.purchaseBlocked((0, playPublisher_1.purchaseReference)(n.token)))
                throw Error('RTDN_RETRY');
            return;
        }
        const raw = await this.deps.publisher.getProductPurchase(n.token);
        this.active(signal);
        if (raw?.kind !== 'androidpublisher#productPurchaseV2')
            throw Error('RTDN_RETRY');
        if (raw.purchaseStateContext?.purchaseState === 'CANCELLED')
            this.deps.ledger.revokePurchase((0, playPublisher_1.purchaseReference)(n.token));
    }
    async sweepRefunds(signal, force = false) {
        const now = (this.deps.now ?? Date.now)();
        if (!force && this.lastSweep && now - this.lastSweep < 15 * 60000)
            return;
        let page;
        const seen = new Set();
        for (let i = 0; i < 100; i++) {
            const raw = await this.deps.publisher.listVoidedPurchases(Math.max(0, now - 30 * 86400000), now, page);
            this.active(signal);
            if (!raw || !Array.isArray(raw.voidedPurchases ?? []) || (raw.voidedPurchases ?? []).length > 1000)
                throw Error('RTDN_RETRY');
            for (const p of raw.voidedPurchases ?? []) {
                if (!(0, contracts_1.isPurchaseToken)(p.purchaseToken) || !/^\d{1,16}$/.test(p.voidedTimeMillis) || !Number.isSafeInteger(Number(p.voidedTimeMillis)))
                    throw Error('RTDN_RETRY');
                this.deps.ledger.revokePurchase((0, playPublisher_1.purchaseReference)(p.purchaseToken));
            }
            page = raw.tokenPagination?.nextPageToken;
            if (!page) {
                this.lastSweep = now;
                return;
            }
            if (typeof page !== 'string' || page.length > 4096 || seen.has(page))
                throw Error('RTDN_RETRY');
            seen.add(page);
        }
        throw Error('RTDN_RETRY');
    }
    async retryAcknowledgements(signal) {
        let failed = false;
        try {
            await this.sweepRefunds(signal);
        }
        catch {
            failed = true;
        }
        this.active(signal);
        for (const row of this.deps.ledger.pendingConsumptions()) {
            this.active(signal);
            try {
                const raw = await this.deps.publisher.getProductPurchase(row.token);
                this.active(signal);
                if (raw?.kind !== 'androidpublisher#productPurchaseV2')
                    throw Error('RTDN_RETRY');
                if (raw.purchaseStateContext?.purchaseState === 'CANCELLED') {
                    this.deps.ledger.revokePurchase(row.purchaseRef);
                    continue;
                }
                const item = raw.productLineItem?.[0];
                if (raw.purchaseStateContext?.purchaseState !== 'PURCHASED' || raw.productLineItem?.length !== 1 || item.productId !== row.productId)
                    throw Error('RTDN_RETRY');
                if (item.productOfferDetails?.consumptionState !== 'CONSUMPTION_STATE_CONSUMED')
                    await this.deps.publisher.consumeProduct(row.productId, row.token);
                this.active(signal);
                this.deps.ledger.consumed(row.purchaseRef);
            }
            catch {
                failed = true;
            }
        }
        if (failed)
            throw Error('RTDN_RETRY');
    }
}
exports.CreditPackLifecycleProcessor = CreditPackLifecycleProcessor;
