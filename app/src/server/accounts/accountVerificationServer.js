"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAccountVerificationServer = createAccountVerificationServer;
const adaptiveAiLimits_1 = require("../adaptiveAiLimits");
const appUpdate_1 = require("../../config/appUpdate");
const adminMonitor_1 = require("../../config/adminMonitor");
const crypto_1 = require("crypto");
const gatewayServer_1 = require("../gatewayServer");
const accountSessionService_1 = require("./accountSessionService");
const creditPackService_1 = require("../billing/creditPackService");
const billingLifecycle_1 = require("../billing/billingLifecycle");
const accountGatewayComposition_1 = require("./accountGatewayComposition");
const approvedProduct_1 = require("../../commerce/billing/approvedProduct");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const hash = (value) => (0, crypto_1.createHash)('sha256').update(value).digest('hex');
const publicRoutes = { [appUpdate_1.APP_UPDATE_POLICY_PATH]: 'GET', '/privacy-policy': 'GET', '/account-deletion': 'GET', '/health': 'GET', '/readiness': 'GET', '/api/v1/play-bootstrap/challenge': 'POST', '/api/v1/play-bootstrap/verify': 'POST' };
const accountRoutes = { '/api/v1/account/ai-report': 'POST', '/api/v1/account/challenge': 'POST', '/api/v1/account/session': 'POST', '/api/v1/account/status': 'POST', '/api/v1/account/logout': 'POST',
    '/api/v1/account/deletion/request': 'POST', '/api/v1/account/deletion/status': 'GET', '/api/v1/account/service/status': 'GET', '/api/v1/account/service/consent': 'POST', '/api/v1/account/service/age': 'POST', '/api/v1/billing/receipts': 'GET', '/api/v1/billing/status': 'GET', '/api/v1/billing/allowance': 'GET', '/api/v1/billing/verify': 'POST', '/api/v1/billing/rtdn': 'POST' };
/** Explicit synthetic dependencies are supported by offline tests. The real
 * entrypoint never serves mocked AI for a user's arbitrary recording. */
function createAccountVerificationServer(deps) {
    if (deps.aiExecutionUntilMs !== undefined && (!Number.isSafeInteger(deps.aiExecutionUntilMs) || deps.aiExecutionUntilMs < 1))
        throw Error('VERIFICATION_CONFIGURATION_INVALID');
    if (!['bootstrap', 'billing-only', 'ai-approved'].includes(deps.phase))
        throw Error('VERIFICATION_CONFIGURATION_INVALID');
    const admission = deps.admissionPolicy ?? 'allowlist';
    if (!['allowlist', 'play-licensed'].includes(admission))
        throw Error('VERIFICATION_AUTHORITY_REQUIRED');
    const closedBeta = admission === 'play-licensed', dailyLimit = deps.adaptiveAiLimits ? 66 : deps.authority?.sales || deps.authority?.creditPacks?.salesEnabled ? 33 : 3;
    if (deps.adaptiveAiLimits && (!closedBeta || deps.phase !== 'ai-approved' || !deps.authority?.sales && !deps.authority?.creditPacks?.salesEnabled))
        throw Error('CLOSED_BETA_POLICY_INVALID');
    if (closedBeta && (deps.phase !== 'ai-approved' || deps.aiExecutionUntilMs !== undefined || deps.safety.perTokenDailyAsr > dailyLimit || deps.safety.perTokenDailyLlm > dailyLimit || deps.safety.globalDailyAttempts > 48 || deps.safety.requestsPerMinute > 12 || deps.safety.perTokenConcurrency !== 1 || deps.safety.globalConcurrency > 3))
        throw Error('CLOSED_BETA_POLICY_INVALID');
    let lastPaidCount = -1;
    let composition = {}, processor;
    if (deps.phase !== 'bootstrap') {
        const a = deps.authority;
        if (!a || (closedBeta ? (a.identities.length !== 0 || a.installs.length !== 0) : (a.identities.length < 1 || a.identities.length > 2 || a.installs.length !== 1))
            || new Set(a.identities).size !== a.identities.length || [...a.identities, ...a.installs].some(v => !(/^[a-f0-9]{64}$/).test(v)))
            throw Error('VERIFICATION_AUTHORITY_REQUIRED');
        const identities = new Set(a.identities), installs = new Set(a.installs);
        const installProof = (header) => { const p = deps.store.accountInstallProof(header); if (!closedBeta && !installs.has(hash(p.sessionId)))
            throw new gatewayError_1.GatewayError('AUTH_INVALID'); return p; };
        const verifier = { verify: async (token) => { const value = await a.verifier.verify(token); if (value.issuer !== 'https://securetoken.google.com/verory' || (!closedBeta && !identities.has(hash(JSON.stringify([value.issuer, value.subject])))))
                throw new gatewayError_1.GatewayError('AUTH_INVALID'); return value; } };
        const accounts = new accountSessionService_1.AccountSessionService(a.accounts, verifier, installProof, deps.now);
        const policy = { packageName: 'com.justspeak.app', products: [{ productId: approvedProduct_1.APPROVED_MONTHLY_SUBSCRIPTION.productId, basePlanId: approvedProduct_1.APPROVED_MONTHLY_SUBSCRIPTION.basePlanId }], allowTestPurchases: true, maxVerificationAgeMs: 30000 };
        if (deps.phase === 'ai-approved' && !deps.ai)
            throw Error('VERIFICATION_AI_CONFIGURATION_REQUIRED');
        processor = a.creditPacks ? new creditPackService_1.CreditPackLifecycleProcessor(a.creditPacks) : new billingLifecycle_1.BillingLifecycleProcessor({ sales: a.sales, policy, publisher: a.publisher, voided: a.publisher, subscriptions: a.subscriptions, allowances: a.allowances, bindingForAccount: id => a.accounts.billingBinding(id), now: deps.now });
        composition = { ...(0, accountGatewayComposition_1.createAccountGatewayComposition)({ creditPacks: a.creditPacks, sales: a.sales, accounts, participation: a.participation, allowances: a.allowances, subscriptions: a.subscriptions, publisher: a.publisher, policy, candidatePolicyId: a.creditPacks ? accountGatewayComposition_1.CREDIT_PACK_ACCOUNT_POLICY_ID : accountGatewayComposition_1.CANDIDATE_ACCOUNT_POLICY_ID,
                ...(deps.phase === 'ai-approved' ? { results: deps.ai.results } : {}), ...(a.deletions ? { deletions: a.deletions } : {}), ...(a.reports ? { reports: a.reports } : {}), now: deps.now }),
            ...(a.operations ? { accountOperations: a.operations } : {}),
            billingNotifications: (0, billingLifecycle_1.createBillingNotificationHandler)({ ...a.notification, processor: processor, now: deps.now }),
            ...(deps.adaptiveAiLimits ? { accountAttemptBudget: identity => {
                    const paid = a.creditPacks ? a.creditPacks.ledger.activePaidAccountCount() : a.subscriptions.activePaidAccountCount((deps.now ?? Date.now)(), approvedProduct_1.APPROVED_MONTHLY_SUBSCRIPTION.productId, approvedProduct_1.APPROVED_MONTHLY_SUBSCRIPTION.basePlanId);
                    const value = (0, adaptiveAiLimits_1.accountAttemptBudget)(identity, paid);
                    if (paid !== lastPaidCount) {
                        lastPaidCount = paid;
                        try {
                            deps.onLog?.(JSON.stringify({ event: 'adaptive_ai_capacity', activePaidAccounts: paid, freeDailyAttempts: value.freeDailyAttempts, paidDailyAttempts: value.paidDailyAttempts, totalDailyAttempts: value.freeDailyAttempts + value.paidDailyAttempts }));
                        }
                        catch { /* Metadata logging cannot affect dispatch. */ }
                    }
                    return value;
                } } : {}),
            accountInstallAdmission: header => { installProof(header); },
            // The old canary shares one 12/min bucket. Closed beta uses the existing
            // verified-install 12/min, per-install concurrency and global concurrency
            // fences, so one tester's login cannot consume every tester's login budget.
            ...(!closedBeta ? { accountRequestBudget: { maximumActive: 1, reservedGlobalSlots: 1, maximumRequestsPerMinute: 12 } } : {}) };
    }
    let stopReports;
    const server = (0, gatewayServer_1.createGatewayServer)({ upstreamMode: 'mock', ...(deps.phase === 'ai-approved' ? deps.ai.upstream : {}), store: deps.store, safety: deps.safety,
        appUpdatePolicy: deps.appUpdatePolicy, playIntegrityVerifier: deps.playIntegrityVerifier, onLog: deps.onLog, readinessCheck: deps.isReady, ...composition });
    if (deps.authority?.reports) {
        server.once('listening', () => { stopReports = deps.authority.reports.startExpiryCleanup(); });
        server.once('close', () => stopReports?.());
        server.once('error', () => stopReports?.());
    }
    for (const event of ['request', 'checkContinue']) {
        const handlers = server.listeners(event);
        server.removeAllListeners(event);
        server.on(event, (req, res) => {
            const path = req.url ?? '', aiPath = path === '/api/v1/transcribe' || path === '/api/v1/generate-answer';
            const method = (deps.phase !== 'bootstrap' && deps.authority?.operations && (path === adminMonitor_1.ADMIN_MONITOR_ACCESS || path === adminMonitor_1.ADMIN_MONITOR_STATUS) ? 'GET' : undefined) ?? (Object.prototype.hasOwnProperty.call(publicRoutes, path) ? publicRoutes[path] : undefined) ?? (deps.phase !== 'bootstrap' && Object.prototype.hasOwnProperty.call(accountRoutes, path) ? accountRoutes[path] : undefined) ?? (deps.phase === 'ai-approved' && (aiPath || path === '/api/v1/account/ai-result') ? 'POST' : undefined);
            const deniedAi = (aiPath || path === '/api/v1/account/ai-result') && (!req.headers['x-verory-account-session'] || !req.headers['x-verory-firebase-token'] || req.headers['x-verory-ai-workflow'] !== 'answer_generation');
            // Expiry stops new provider dispatch; account/report reads and encrypted result recovery remain available.
            const aiExpired = aiPath && deps.aiExecutionUntilMs !== undefined && (deps.now ?? Date.now)() >= deps.aiExecutionUntilMs;
            const status = aiExpired ? 403 : !method ? 404 : req.method !== method ? 405 : !deps.isReady() && path !== '/health' && path !== '/account-deletion' && path !== '/privacy-policy' ? 503 : deniedAi ? 403 : 0;
            if (status) {
                res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close', 'X-Content-Type-Options': 'nosniff' });
                res.once('finish', () => { if (!req.complete)
                    req.destroy(); });
                res.end(JSON.stringify({ error_code: status === 503 ? 'SERVICE_NOT_READY' : 'NOT_FOUND' }));
                return;
            }
            for (const handler of handlers)
                handler.call(server, req, res);
        });
    }
    if (processor && deps.acknowledgementRetries) {
        const abort = new AbortController();
        let timer, running = false;
        const tick = async () => {
            if (running || abort.signal.aborted || !deps.isReady())
                return;
            running = true;
            try {
                await processor.retryAcknowledgements(abort.signal);
            }
            catch {
                if (!abort.signal.aborted)
                    try {
                        deps.onLog?.(JSON.stringify({ event: 'account_ack_retry_pending' }));
                    }
                    catch { /* Diagnostic failure cannot alter payment state. */ }
            }
            finally {
                running = false;
            }
        };
        const stop = () => { abort.abort(); if (timer)
            clearInterval(timer); };
        server.once('listening', () => { void tick(); timer = setInterval(() => void tick(), 60000); timer.unref(); });
        server.once('close', stop);
        server.once('error', stop);
    }
    if (deps.phase === 'ai-approved' && deps.ai) {
        let stop;
        server.once('listening', () => { stop = deps.ai.results.startExpiryCleanup(60000, () => { try {
            deps.onLog?.(JSON.stringify({ event: 'account_result_cleanup_pending' }));
        }
        catch { } }); });
        server.once('close', () => stop?.());
        server.once('error', () => stop?.());
    }
    if (deps.authority) {
        let timer;
        const clean = () => { try {
            deps.authority.sales?.purgeExpired();
            deps.authority.accounts.purge();
            deps.authority.deletions?.purgeCompleted();
        }
        catch {
            try {
                deps.onLog?.(JSON.stringify({ event: 'account_store_cleanup_pending' }));
            }
            catch { }
        } };
        server.once('listening', () => { clean(); timer = setInterval(clean, 60000); timer.unref(); });
        const stop = () => { if (timer)
            clearInterval(timer); };
        server.once('close', stop);
        server.once('error', stop);
    }
    return server;
}
