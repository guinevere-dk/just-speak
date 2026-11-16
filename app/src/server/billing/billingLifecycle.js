"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BillingLifecycleProcessor = exports.GooglePubSubPushAuthenticator = void 0;
exports.parsePlayNotification = parsePlayNotification;
exports.createBillingNotificationHandler = createBillingNotificationHandler;
const maintenanceWork_1 = require("../accounts/maintenanceWork");
const crypto_1 = require("crypto");
const google_auth_library_1 = require("google-auth-library");
const betaRequest_1 = require("../betaRequest");
const contracts_1 = require("../../commerce/billing/contracts");
const playPublisher_1 = require("./playPublisher");
const order = (s) => typeof s === 'string' && s.length > 0 && s.length <= 256 && !/[\x00-\x20\x7f]/.test(s);
function parsePlayNotification(body, subscription, now) {
    if (body?.subscription !== subscription || !body.message || typeof body.message.messageId !== 'string' || !/^[A-Za-z0-9_-]{1,160}$/.test(body.message.messageId)
        || typeof body.message.data !== 'string' || body.message.data.length > 24000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.message.data))
        throw Error('RTDN_INVALID');
    const bytes = Buffer.from(body.message.data, 'base64');
    if (bytes.toString('base64').replace(/=+$/, '') !== body.message.data.replace(/=+$/, ''))
        throw Error('RTDN_INVALID');
    let n;
    try {
        n = JSON.parse(bytes.toString('utf8'));
    }
    catch {
        throw Error('RTDN_INVALID');
    }
    if (n?.packageName !== 'com.justspeak.app' || n.version !== '1.0' || !/^\d{1,16}$/.test(n.eventTimeMillis) || !Number.isSafeInteger(Number(n.eventTimeMillis)) || Number(n.eventTimeMillis) > now + 300000)
        throw Error('RTDN_INVALID');
    const kinds = ['testNotification', 'subscriptionNotification', 'voidedPurchaseNotification', 'oneTimeProductNotification', 'pendingRefundReviewNotification'].filter(k => n[k] !== undefined);
    if (kinds.length !== 1)
        throw Error('RTDN_INVALID');
    if (kinds[0] === 'testNotification') {
        if (n.testNotification.version !== '1.0')
            throw Error('RTDN_INVALID');
        return { kind: 'test' };
    }
    if (kinds[0] === 'subscriptionNotification') {
        const s = n.subscriptionNotification;
        if (s.version !== '1.0' || !Number.isInteger(s.notificationType) || s.notificationType < 1 || s.notificationType > 1000 || !(0, contracts_1.isPurchaseToken)(s.purchaseToken))
            throw Error('RTDN_INVALID');
        // Type/time/messageId never grant or revoke; always read the current publisher state.
        return { kind: 'subscription', token: s.purchaseToken };
    }
    if (kinds[0] === 'voidedPurchaseNotification') {
        const s = n.voidedPurchaseNotification;
        if (![1, 2].includes(s.productType) || s.refundType !== 1 || !(0, contracts_1.isPurchaseToken)(s.purchaseToken) || !order(s.orderId))
            throw Error('RTDN_UNSUPPORTED');
        return { kind: 'voided', token: s.purchaseToken, orderId: s.orderId, ...(s.productType === 2 ? { productType: 2 } : {}) };
    }
    if (kinds[0] === 'oneTimeProductNotification') {
        const s = n.oneTimeProductNotification;
        if (s.version !== '1.0' || ![1, 2].includes(s.notificationType) || !(0, contracts_1.isPurchaseToken)(s.purchaseToken))
            throw Error('RTDN_INVALID');
        return { kind: 'product', token: s.purchaseToken };
    }
    // Pending refund review is not a refund and is never approved/declined automatically.
    throw Error('RTDN_UNSUPPORTED');
}
/** Official OIDC signature/audience validation with exact configured push service account.
 * No credentials/grants created. Public certificate fetch occurs only when an explicitly mounted route is called. */
class GooglePubSubPushAuthenticator {
    audience;
    email;
    client;
    now;
    constructor(audience, email, client = new google_auth_library_1.OAuth2Client(), now = Date.now) {
        this.audience = audience;
        this.email = email;
        this.client = client;
        this.now = now;
        const u = new URL(audience);
        if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || !/^[-a-z0-9]+@[-a-z0-9]+\.iam\.gserviceaccount\.com$/.test(email))
            throw Error('RTDN_CONFIGURATION_REQUIRED');
    }
    async verify(header) {
        const match = /^Bearer (\S{1,8192})$/.exec(header ?? '');
        if (!match)
            throw Error('RTDN_AUTH_REQUIRED');
        try {
            const ticket = await this.client.verifyIdToken({ idToken: match[1], audience: this.audience }), p = ticket.getPayload();
            if (!p || p.aud !== this.audience || p.email !== this.email || p.email_verified !== true || !['https://accounts.google.com', 'accounts.google.com'].includes(p.iss)
                || !Number.isSafeInteger(p.exp) || p.exp * 1000 <= this.now())
                throw Error();
        }
        catch {
            throw Error('RTDN_AUTH_REQUIRED');
        }
    }
}
exports.GooglePubSubPushAuthenticator = GooglePubSubPushAuthenticator;
/** Background work never fabricates a signed-in user or mints monthly credits.
 * It withholds a known purchase, publishes freshly queried source metadata and revokes confirmed orders.
 * A subsequent authenticated account request reconciles eligible benefits. */
class BillingLifecycleProcessor {
    deps;
    constructor(deps) {
        this.deps = deps;
    }
    active(signal) { if (signal?.aborted)
        throw Error('RTDN_RETRY'); }
    async process(n, signal) {
        this.active(signal);
        if (n.kind === 'test')
            return;
        if (n.kind === 'product' || n.kind === 'voided' && n.productType === 2)
            throw Error('RTDN_UNSUPPORTED');
        const owner = this.deps.subscriptions.boundOwner(n.token);
        if (!owner)
            return; // No notification-based claiming or grant.
        this.deps.allowances.withholdAccount(owner);
        const binding = this.deps.bindingForAccount(owner);
        if (!(0, contracts_1.isAccountBinding)(binding))
            throw Error('RTDN_RETRY');
        if (n.kind === 'voided') {
            const end = (this.deps.now ?? Date.now)(), start = Math.max(0, end - 30 * 86400000);
            let token;
            const seen = new Set();
            let found = false;
            for (let pages = 0; pages < 100; pages++) {
                const raw = await this.deps.voided.listVoidedPurchases(start, end, token);
                this.active(signal);
                if (!raw || !Array.isArray(raw.voidedPurchases ?? []) || (raw.voidedPurchases ?? []).length > 1000)
                    throw Error('RTDN_RETRY');
                found = found || (raw.voidedPurchases ?? []).some((v) => v.purchaseToken === n.token && v.orderId === n.orderId && /^\d{1,16}$/.test(v.voidedTimeMillis) && Number.isSafeInteger(Number(v.voidedTimeMillis)));
                token = raw.tokenPagination?.nextPageToken;
                if (!token)
                    break;
                if (typeof token !== 'string' || token.length > 4096 || seen.has(token) || pages === 99)
                    throw Error('RTDN_RETRY');
                seen.add(token);
            }
            if (!found)
                throw Error('RTDN_RETRY');
            const ref = (0, playPublisher_1.purchaseReference)(n.token), key = (0, crypto_1.createHash)('sha256').update(JSON.stringify([ref, n.orderId])).digest('hex');
            this.active(signal);
            this.deps.allowances.revokePurchase(ref, 'paid:' + key);
            return;
        }
        const ticket = this.deps.subscriptions.begin(owner, n.token);
        const raw = await this.deps.publisher.getSubscription(n.token);
        this.active(signal);
        const snapshot = (0, playPublisher_1.verifySubscriptionResponse)(raw, n.token, binding, this.deps.policy, (this.deps.now ?? Date.now)());
        if (!this.deps.subscriptions.publish(ticket, n.token, binding, snapshot))
            throw Error('RTDN_RETRY');
        if (!this.deps.subscriptions.reconcile(ticket, () => { this.active(signal); this.deps.sales?.record(owner, snapshot); if (snapshot.state === 'revoked')
            this.deps.allowances.revokePurchase(snapshot.purchaseRef); return undefined; }))
            throw Error('RTDN_RETRY');
        // Only a durably delivered SAME purchase period can be acknowledged while
        // the app is closed. Pending/new unknown purchases need authenticated delivery.
        if (snapshot.eligible && snapshot.acknowledgementPending && snapshot.allowancePeriodKey
            && this.deps.allowances.hasDeliveredPurchase(owner, snapshot.purchaseRef, snapshot.allowancePeriodKey)) {
            this.active(signal);
            if (!this.deps.subscriptions.verified(ticket) || this.deps.bindingForAccount(owner) !== binding)
                throw Error('RTDN_RETRY');
            await this.deps.publisher.acknowledgeSubscription(snapshot.productId, n.token);
            this.active(signal);
            if (this.deps.bindingForAccount(owner) !== binding || !this.deps.subscriptions.verified(ticket))
                throw Error('RTDN_RETRY');
            this.deps.subscriptions.acknowledged(ticket);
        }
    }
    async retryAcknowledgements(signal) {
        const rows = this.deps.subscriptions.pendingAcknowledgements((this.deps.now ?? Date.now)());
        let failed = false;
        for (const row of rows) {
            this.active(signal);
            if (!this.deps.allowances.hasDeliveredPurchase(row.accountId, row.purchaseRef, row.periodKey))
                continue;
            try {
                await this.process({ kind: 'subscription', token: row.token }, signal);
            }
            catch {
                failed = true;
            }
        }
        this.active(signal);
        if (failed)
            throw Error('RTDN_RETRY');
    }
}
exports.BillingLifecycleProcessor = BillingLifecycleProcessor;
function createBillingNotificationHandler(deps) {
    if (!/^projects\/[a-z0-9-]+\/subscriptions\/[A-Za-z0-9_.~-]+$/.test(deps.subscription))
        throw Error('RTDN_CONFIGURATION_REQUIRED');
    return async (req, res) => {
        const c = new AbortController(), abort = () => c.abort(), closed = () => { if (!res.writableEnded)
            abort(); };
        req.once('aborted', abort);
        res.once('close', closed);
        const timeout = new Promise((_, reject) => c.signal.addEventListener('abort', () => reject(Error('RTDN_RETRY')), { once: true }));
        void timeout.catch(() => { });
        const timer = setTimeout(abort, 30000);
        try {
            if (req.method !== 'POST' || req.headers['content-encoding'] || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? ''))
                throw Error('RTDN_INVALID');
            await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => deps.authenticate.verify(req.headers.authorization)), timeout]);
            if (c.signal.aborted)
                throw Error('RTDN_RETRY');
            if (req.headers.expect?.toLowerCase() === '100-continue')
                res.writeContinue();
            const raw = await (0, betaRequest_1.readBoundedBody)(req, 32768, 10000), n = parsePlayNotification(JSON.parse(raw.toString('utf8')), deps.subscription, (deps.now ?? Date.now)());
            await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => deps.processor.process(n, c.signal)), timeout]);
            if (c.signal.aborted)
                throw Error('RTDN_RETRY');
            if (!res.destroyed && !res.writableEnded) {
                res.writeHead(204, { 'Cache-Control': 'no-store' });
                res.end();
            }
        }
        catch (e) {
            if (!res.destroyed && !res.writableEnded) {
                const code = e instanceof Error ? e.message : '';
                res.writeHead(code === 'RTDN_AUTH_REQUIRED' ? 401 : code === 'RTDN_INVALID' ? 400 : 503, { 'Cache-Control': 'no-store' });
                res.end();
            }
        }
        finally {
            clearTimeout(timer);
            abort();
            req.off('aborted', abort);
            res.off('close', closed);
        }
    };
}
