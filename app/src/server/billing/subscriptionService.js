"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionService = void 0;
const contracts_1 = require("../../commerce/billing/contracts");
const playPublisher_1 = require("./playPublisher");
function hasActiveAccountSession(state, nowMs) {
    return Number.isSafeInteger(nowMs) && nowMs >= 0 && state.kind === 'signed_in'
        && [state.identity.accountId, state.identity.provider, state.identity.subject, state.session.sessionId]
            .every(value => typeof value === 'string' && value.length > 0 && value.length <= 512)
        && state.session.accountId === state.identity.accountId && state.session.revoked === false
        && Number.isSafeInteger(state.session.expiresAtMs) && state.session.expiresAtMs > nowMs;
}
const capturePrincipal = (raw) => {
    const account = raw.account, obfuscatedAccountId = raw.obfuscatedAccountId;
    if (account.kind !== 'signed_in')
        throw Error('ACCOUNT_REQUIRED');
    const identity = Object.freeze({ accountId: account.identity.accountId, provider: account.identity.provider, subject: account.identity.subject });
    const session = Object.freeze({ sessionId: account.session.sessionId, accountId: account.session.accountId,
        expiresAtMs: account.session.expiresAtMs, revoked: account.session.revoked });
    return Object.freeze({ account: Object.freeze({ kind: 'signed_in', identity, session }), obfuscatedAccountId });
};
class SubscriptionService {
    publisher;
    store;
    revalidate;
    reconcileVerifiedEntitlement;
    now;
    policy;
    constructor(policy, publisher, store, revalidate, 
    /** Required trusted, idempotent reconciliation hook. Publish server entitlement or revoke/withhold it for denied states
     * under approved benefit/period policy. Never a client callback. Failure withholds acknowledgement/successful status. */
    reconcileVerifiedEntitlement, now = Date.now) {
        this.publisher = publisher;
        this.store = store;
        this.revalidate = revalidate;
        this.reconcileVerifiedEntitlement = reconcileVerifiedEntitlement;
        this.now = now;
        if (typeof revalidate !== 'function' || typeof reconcileVerifiedEntitlement !== 'function'
            || reconcileVerifiedEntitlement.constructor.name === 'AsyncFunction'
            || typeof publisher.getSubscription !== 'function' || typeof publisher.acknowledgeSubscription !== 'function')
            throw Error('BILLING_CONFIGURATION_INVALID');
        this.policy = (0, contracts_1.captureSubscriptionPolicy)(policy);
    }
    async account(principal) {
        if (!hasActiveAccountSession(principal.account, this.now()) || principal.account.kind !== 'signed_in'
            || !(0, contracts_1.isAccountBinding)(principal.obfuscatedAccountId) || !await this.revalidate(principal)
            || !hasActiveAccountSession(principal.account, this.now()))
            throw Error('ACCOUNT_REQUIRED');
        return principal.account.identity.accountId;
    }
    catalog(principal) {
        return { available: this.policy.products.length > 0, products: this.policy.products.map(p => ({ ...p })),
            obfuscatedAccountId: this.policy.products.length > 0 ? principal.obfuscatedAccountId : null };
    }
    async verify(principal, token) {
        principal = capturePrincipal(principal);
        const accountId = await this.account(principal);
        return this.verifyCurrent(principal, token, accountId);
    }
    /** The caller has just revalidated this captured principal. Revalidate again
     * after each external provider await; synchronous source-store fences do not
     * need additional Firebase round trips. There is no cross-request cache. */
    async verifyCurrent(principal, token, accountId) {
        if (!hasActiveAccountSession(principal.account, this.now()) || principal.account.kind !== 'signed_in' || principal.account.identity.accountId !== accountId)
            throw Error('ACCOUNT_REQUIRED');
        if (!this.policy.products.length)
            throw Error('BILLING_UNAVAILABLE');
        this.store.registerAccount(accountId);
        const ticket = this.store.begin(accountId, token);
        let snapshot;
        try {
            const raw = await this.publisher.getSubscription(token);
            snapshot = (0, playPublisher_1.verifySubscriptionResponse)(raw, token, principal.obfuscatedAccountId, this.policy, this.now());
        }
        catch (error) {
            this.store.discardUnbound(ticket);
            throw error;
        }
        if (await this.account(principal) !== accountId)
            throw Error('ACCOUNT_REQUIRED');
        snapshot.eligible = snapshot.eligible && snapshot.expiresAtMs > this.now() && this.now() - snapshot.verifiedAtMs <= this.policy.maxVerificationAgeMs;
        if (!this.store.publish(ticket, token, principal.obfuscatedAccountId, snapshot))
            throw Error('VERIFICATION_SUPERSEDED');
        if (!this.store.reconcile(ticket, () => {
            snapshot.eligible = snapshot.eligible && snapshot.expiresAtMs > this.now() && this.now() - snapshot.verifiedAtMs <= this.policy.maxVerificationAgeMs;
            return this.reconcileVerifiedEntitlement(principal, Object.freeze({ ...snapshot }));
        }))
            throw Error('VERIFICATION_SUPERSEDED');
        if (!this.store.verified(ticket))
            throw Error('VERIFICATION_SUPERSEDED');
        // Durably verified entitlement precedes acknowledgement. No credit grant, AI permission or payment-success side effect.
        if (snapshot.eligible && snapshot.acknowledgementPending) {
            let acknowledged = false;
            try {
                await this.publisher.acknowledgeSubscription(snapshot.productId, token);
                acknowledged = true;
            }
            catch { /* Durable pending metadata survives provider failure. */ }
            // A failed ACK was still an external await: recheck provider revocation
            // as well as the local revision before returning any eligible response.
            if (await this.account(principal) !== accountId)
                throw Error('ACCOUNT_REQUIRED');
            if (!this.store.verified(ticket))
                throw Error('VERIFICATION_SUPERSEDED');
            if (acknowledged) {
                this.store.acknowledged(ticket);
                snapshot.acknowledgementPending = false;
            }
        }
        // An account revocation while Google was awaited must not produce a usable response.
        if (!hasActiveAccountSession(principal.account, this.now()))
            throw Error('ACCOUNT_REQUIRED');
        if (!this.store.verified(ticket))
            throw Error('VERIFICATION_SUPERSEDED');
        snapshot.eligible = snapshot.eligible && snapshot.expiresAtMs > this.now()
            && this.now() - snapshot.verifiedAtMs <= this.policy.maxVerificationAgeMs;
        return snapshot;
    }
    async status(principal) {
        principal = capturePrincipal(principal);
        const accountId = await this.account(principal), catalog = this.catalog(principal);
        if (!catalog.available)
            return { ...catalog, subscriptions: [] };
        const tokens = this.store.tokensForAccount(accountId), subscriptions = [];
        // Requery all known purchases, including hold/expired subscriptions absent from the device's owned inventory.
        // On provider failure the request fails; stale eligible state is never returned.
        for (const token of tokens)
            subscriptions.push(await this.verifyCurrent(principal, token, accountId));
        if (!hasActiveAccountSession(principal.account, this.now()))
            throw Error('ACCOUNT_REQUIRED');
        if (!subscriptions.every(snapshot => this.store.matchesVerified(accountId, snapshot)))
            throw Error('VERIFICATION_SUPERSEDED');
        const time = this.now();
        subscriptions.forEach(item => { item.eligible = item.eligible && item.expiresAtMs > time && time - item.verifiedAtMs <= this.policy.maxVerificationAgeMs; });
        return { ...catalog, subscriptions };
    }
    invalidateAccount(accountId) { this.store.invalidateAccount(accountId); }
}
exports.SubscriptionService = SubscriptionService;
