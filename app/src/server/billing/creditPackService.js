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
    return { purchaseRef: (0, playPublisher_1.purchaseReference)(token), productId: pack.productId, state: state === 'PURCHASED' ? 'purchased' : state === 'PENDING' ? 'pending' : 'canceled', consumptionPending: details.consumptionState !== 'CONSUMPTION_STATE_CONSUMED', orderId: raw.orderId, purchaseCompletionTime: raw.purchaseCompletionTime, purchaseOrigin: raw.testPurchaseContext == null ? 'real' : 'test' };
}
function purchaseContract(s, now) {
    const pack = (0, creditPacks_1.creditPack)(s.productId);
    return JSON.stringify({ version: creditPacks_1.CREDIT_PACK_TERMS_VERSION, terms: creditPacks_1.CREDIT_PACK_TERMS, productId: pack.productId, credits: pack.credits, catalogPriceKrw: pack.priceKrw, orderId: s.orderId, purchaseCompletionTime: s.purchaseCompletionTime, recordedAtMs: now, purchaseOrigin: s.purchaseOrigin });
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
        if (!this.deps.deferEnrollmentUntilVerified)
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
        }
        // Re-check owner/product atomically even when RTDN committed during Publisher I/O.
        this.deps.ledger.enroll(p);
        this.deps.ledger.grant(p, token, s.productId, purchaseContract(s, (this.deps.now ?? Date.now)()));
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
/** Only authenticated RTDN enters here. Publisher data is revalidated and the
 * binding is resolved against server-owned identities; an app session is never fabricated. */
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
        await this.recover(n.token, signal);
    }
    async recover(token, signal) {
        this.active(signal);
        const ledger = this.deps.ledger, ref = (0, playPublisher_1.purchaseReference)(token);
        // Deleted/revoked purchases retain only a one-way replay tombstone. Late
        // notifications must not recreate the encrypted token inbox or call Play.
        if (ledger.purchaseBlocked(ref))
            return;
        // Commit discovery before any external I/O; restart can resume without the app or redelivery.
        ledger.discoverPurchase(token);
        try {
            const raw = await this.deps.publisher.getProductPurchase(token);
            this.active(signal);
            const s = verifyCreditPackResponse(raw, token, raw?.obfuscatedExternalAccountId, this.deps.allowTestPurchases);
            if (s.state === 'canceled') {
                ledger.revokePurchase(ref);
                ledger.recordRecovery(ref, 'canceled', 'PURCHASE_REVOKED');
                return;
            }
            if (ledger.purchaseBlocked(ref)) {
                ledger.recordRecovery(ref, 'canceled', 'PURCHASE_REVOKED');
                return;
            }
            if (s.state === 'pending') {
                ledger.recordRecovery(ref, 'pending', 'PAYMENT_PENDING');
                return;
            }
            const binding = raw.obfuscatedExternalAccountId, account = this.deps.accountForBillingBinding?.(binding);
            if (!account || this.deps.bindingForAccount?.(account) !== binding)
                throw Error('PURCHASE_OWNER_UNRESOLVED');
            if (!ledger.isEnrolled(account))
                throw Error('PURCHASE_ACCOUNT_NOT_ENROLLED');
            const owner = ledger.boundOwner(token);
            if (owner && owner !== account)
                throw Error('PURCHASE_ACCOUNT_MISMATCH');
            if (!ledger.hasPurchase(ref) && (!this.deps.salesEnabled || !s.consumptionPending))
                throw Error('PURCHASE_RESTORE_REVIEW_REQUIRED');
            ledger.grantForAccount(account, token, s.productId, purchaseContract(s, (this.deps.now ?? Date.now)()));
            // Durable receipt, grant, and encrypted consume retry exist before consumption.
            if (!ledger.isConsumed(ref) && s.consumptionPending) {
                await this.deps.publisher.consumeProduct(s.productId, token);
                this.active(signal);
            }
            ledger.consumed(ref);
            ledger.recordRecovery(ref, ledger.purchaseBlocked(ref) ? 'canceled' : 'purchased', ledger.purchaseBlocked(ref) ? 'PURCHASE_REVOKED' : 'PURCHASE_DELIVERED');
        }
        catch (error) {
            const reason = error instanceof Error ? error.message : '';
            const blocked = ['PURCHASE_OWNER_UNRESOLVED', 'PURCHASE_ACCOUNT_NOT_ENROLLED', 'PURCHASE_ACCOUNT_MISMATCH', 'PURCHASE_PRODUCT_MISMATCH', 'PURCHASE_RESTORE_REVIEW_REQUIRED', 'PLAY_RESPONSE_INVALID', 'TEST_PURCHASE_NOT_ALLOWED'];
            // Store only allowlisted reason codes, never external error bodies or tokens.
            ledger.recordRecovery(ref, blocked.includes(reason) ? 'blocked' : 'retry', blocked.includes(reason) ? reason : 'RECOVERY_RETRY');
            throw Error('RTDN_RETRY');
        }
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
        // Seed pre-v2 client grants into the same fully validated, rotating recovery queue.
        for (const row of this.deps.ledger.pendingConsumptions(true))
            this.deps.ledger.discoverPurchase(row.token);
        for (const row of this.deps.ledger.pendingRecoveries()) {
            this.active(signal);
            try {
                await this.recover(row.token, signal);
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
