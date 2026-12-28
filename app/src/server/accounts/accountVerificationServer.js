"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAccountVerificationServer = createAccountVerificationServer;
const publicLiveBoundary_1 = require("../publicLiveBoundary");
const accountAdmissionRoutes_1 = require("./accountAdmissionRoutes");
const adaptiveAiLimits_1 = require("../adaptiveAiLimits");
const appUpdate_1 = require("../../config/appUpdate");
const adminMonitor_1 = require("../../config/adminMonitor");
const crypto_1 = require("crypto");
const gatewayServer_1 = require("../gatewayServer");
const accountSessionService_1 = require("./accountSessionService");
const creditPackService_1 = require("../billing/creditPackService");
const accountAiSettlement_1 = require("./accountAiSettlement");
const billingLifecycle_1 = require("../billing/billingLifecycle");
const appleAppStore_1 = require("../billing/appleAppStore");
const accountGatewayComposition_1 = require("./accountGatewayComposition");
const approvedProduct_1 = require("../../commerce/billing/approvedProduct");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const maintenanceWork_1 = require("./maintenanceWork");
const hash = (value) => (0, crypto_1.createHash)('sha256').update(value).digest('hex');
const publicRoutes = { [appUpdate_1.APP_UPDATE_POLICY_PATH]: 'GET', '/privacy-policy': 'GET', '/account-deletion': 'GET', '/support': 'GET', '/health': 'GET', '/readiness': 'GET', '/api/v1/play-bootstrap/challenge': 'POST', '/api/v1/play-bootstrap/verify': 'POST', '/api/v1/apple-bootstrap/challenge': 'POST', '/api/v1/apple-bootstrap/verify': 'POST' };
const accountRoutes = { '/api/v1/account/ai-report': 'POST', '/api/v1/account/challenge': 'POST', '/api/v1/account/session': 'POST', '/api/v1/account/status': 'POST', '/api/v1/account/logout': 'POST',
    '/api/v1/account/deletion/request': 'POST', '/api/v1/account/deletion/status': 'GET', '/api/v1/account/service/status': 'GET', '/api/v1/account/service/consent': 'POST', '/api/v1/account/service/age': 'POST', '/api/v1/billing/receipts': 'GET', '/api/v1/billing/status': 'GET', '/api/v1/billing/allowance': 'GET', '/api/v1/billing/verify': 'POST', '/api/v1/billing/rtdn': 'POST', '/api/v1/billing/apple-notifications': 'POST', '/api/v1/mock-exam/ticket/start': 'POST', '/api/v1/mock-exam/ticket/cancel': 'POST' };
/** Explicit synthetic dependencies are supported by offline tests. The real
 * entrypoint never serves mocked AI for a user's arbitrary recording. */
function createAccountVerificationServer(deps) {
    if (deps.ai?.upstream.upstreamMode === 'live')
        (0, publicLiveBoundary_1.assertPublicLiveBlocked)();
    if (deps.serviceAdmission && (process.env.NODE_ENV !== 'test' || deps.ai?.upstream.upstreamMode === 'live'))
        throw Error('ADMISSION_NONPRODUCTION_ONLY');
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
    if (closedBeta && (deps.phase !== 'ai-approved' || deps.aiExecutionUntilMs !== undefined || deps.safety.perTokenDailyAsr > dailyLimit || deps.safety.perTokenDailyLlm > dailyLimit || deps.safety.globalDailyAttempts > 200 || deps.safety.requestsPerMinute > 12 || deps.safety.perTokenConcurrency !== 1 || deps.safety.globalConcurrency > 10))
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
        if (deps.captureLocalBudgetAuthenticator) {
            if (deps.phase !== 'ai-approved' || !deps.serviceCost || !a.operations)
                throw Error('MANAGED_LOCAL_OPERATOR_UNAVAILABLE');
            deps.captureLocalBudgetAuthenticator(accounts.authenticate.bind(accounts));
        }
        const policy = { packageName: 'com.justspeak.app', products: [{ productId: approvedProduct_1.APPROVED_MONTHLY_SUBSCRIPTION.productId, basePlanId: approvedProduct_1.APPROVED_MONTHLY_SUBSCRIPTION.basePlanId }], allowTestPurchases: true, maxVerificationAgeMs: 30000 };
        if (deps.phase === 'ai-approved' && !deps.ai)
            throw Error('VERIFICATION_AI_CONFIGURATION_REQUIRED');
        processor = a.creditPacks ? new creditPackService_1.CreditPackLifecycleProcessor({ ...a.creditPacks, accountForBillingBinding: binding => a.accounts.accountForBillingBinding(binding), bindingForAccount: id => a.accounts.billingBinding(id), now: deps.now ?? a.creditPacks.now }) : new billingLifecycle_1.BillingLifecycleProcessor({ sales: a.sales, policy, publisher: a.publisher, voided: a.publisher, subscriptions: a.subscriptions, allowances: a.allowances, bindingForAccount: id => a.accounts.billingBinding(id), now: deps.now });
        composition = { ...(0, accountGatewayComposition_1.createAccountGatewayComposition)({ cost: deps.serviceCost, admission: deps.serviceAdmission, creditPacks: a.creditPacks, sales: a.sales, accounts, participation: a.participation, allowances: a.allowances, subscriptions: a.subscriptions, publisher: a.publisher, policy, candidatePolicyId: a.creditPacks ? accountGatewayComposition_1.CREDIT_PACK_ACCOUNT_POLICY_ID : accountGatewayComposition_1.CANDIDATE_ACCOUNT_POLICY_ID,
                ...(deps.phase === 'ai-approved' ? { results: deps.ai.results } : {}), ...(a.deletions ? { deletions: a.deletions } : {}), ...(a.reports ? { reports: a.reports } : {}), now: deps.now }),
            ...(a.operations ? { accountOperations: a.operations } : {}),
            billingNotifications: (0, billingLifecycle_1.createBillingNotificationHandler)({ ...a.notification, processor: processor, now: deps.now }),
            ...(a.creditPacks ? { appleBillingNotifications: (0, appleAppStore_1.createAppleNotificationHandler)({ ledger: a.creditPacks.ledger, entitlements: a.creditPacks.entitlements, allowTestPurchases: a.creditPacks.allowTestPurchases, rootCaPem: a.creditPacks.appleAppStore?.rootCaPem, now: deps.now }) } : {}),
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
    const timerAdmission = (surface) => {
        if (!deps.quiescence)
            return;
        try {
            return deps.quiescence.enter(surface);
        }
        catch {
            return;
        }
    };
    const runTimer = (surface, work) => {
        if (!deps.quiescence) {
            work();
            return;
        }
        const writer = timerAdmission(surface);
        if (!writer)
            return;
        try {
            (0, maintenanceWork_1.withMaintenanceWriter)(writer, work);
        }
        finally {
            writer.finish();
        }
    };
    const server = (0, gatewayServer_1.createGatewayServer)({ upstreamMode: 'mock', ...(deps.phase === 'ai-approved' ? deps.ai.upstream : {}), store: deps.store, safety: deps.safety,
        ...(closedBeta ? { accountReadRequestsPerMinute: 60 } : {}),
        appUpdatePolicy: deps.appUpdatePolicy, playIntegrityVerifier: deps.playIntegrityVerifier, appleAppAttestVerifier: deps.appleAppAttestVerifier, appleTokenRevoker: deps.appleTokenRevoker, onLog: deps.onLog, readinessCheck: deps.isReady, ...composition, quiescence: deps.quiescence });
    // Coverage is a local inventory, never an assertion about the supplied stores,
    // their constructors, pre-existing timers, other processes or provider SDKs.
    // A separate, explicit synthetic closed-world attestation is required to drain.
    if (deps.quiescence) {
        const surfaces = ['http-request'];
        if (processor && deps.acknowledgementRetries)
            surfaces.push('billing-retry');
        if (deps.phase === 'ai-approved' && deps.ai)
            surfaces.push('ai-settlement', 'ai-results-purge');
        if (deps.authority) {
            surfaces.push('accounts-purge');
            if (deps.authority.reports)
                surfaces.push('ai-reports-purge');
            if (deps.authority.deletions)
                surfaces.push('deletions-purge');
            if (deps.authority.sales)
                surfaces.push('sales-purge');
        }
        deps.quiescence.bindWriterSurfaces(server, surfaces);
        server.once('close', () => deps.quiescence.close());
        server.once('error', () => deps.quiescence.close());
    }
    if (deps.authority?.reports) {
        server.once('listening', () => { stopReports = deps.authority.reports.startExpiryCleanup(undefined, deps.quiescence ? work => runTimer('ai-reports-purge', work) : undefined); });
        server.once('close', () => stopReports?.());
        server.once('error', () => stopReports?.());
    }
    for (const event of ['request', 'checkContinue']) {
        const handlers = server.listeners(event);
        server.removeAllListeners(event);
        server.on(event, (req, res) => {
            const path = req.url ?? '', aiPath = path === '/api/v1/transcribe' || path === '/api/v1/generate-answer';
            const operationsMethod = deps.phase !== 'bootstrap' && deps.authority?.operations
                ? [adminMonitor_1.ADMIN_MONITOR_ACCESS, adminMonitor_1.ADMIN_MONITOR_STATUS, adminMonitor_1.ADMIN_MONITOR_STATUS_V2].includes(path) ? 'GET' : path === adminMonitor_1.ADMIN_BUDGET_POLICY ? 'PATCH' : [adminMonitor_1.ADMIN_AI_CONTROL, adminMonitor_1.ADMIN_BUDGET_TRIAL].includes(path) ? 'POST' : undefined : undefined;
            const method = (deps.serviceAdmission && (0, accountAdmissionRoutes_1.isAdmissionRoute)(path) ? (path === '/internal/operations/admission-policy' && req.method === 'PATCH' ? 'PATCH' : path === '/api/v1/billing/checkout-intent' ? 'POST' : 'GET') : undefined) ?? operationsMethod ?? (Object.prototype.hasOwnProperty.call(publicRoutes, path) ? publicRoutes[path] : undefined) ?? (deps.phase !== 'bootstrap' && Object.prototype.hasOwnProperty.call(accountRoutes, path) ? accountRoutes[path] : undefined) ?? (deps.phase === 'ai-approved' && (aiPath || path === '/api/v1/account/ai-result') ? 'POST' : undefined);
            const deniedAi = (aiPath || path === '/api/v1/account/ai-result') && (!req.headers['x-verory-account-session'] || !req.headers['x-verory-firebase-token'] || req.headers['x-verory-ai-workflow'] !== 'answer_generation');
            // Expiry stops new provider dispatch; account/report reads and encrypted result recovery remain available.
            const aiExpired = aiPath && deps.aiExecutionUntilMs !== undefined && (deps.now ?? Date.now)() >= deps.aiExecutionUntilMs;
            const status = aiExpired ? 403 : !method ? 404 : req.method !== method ? 405 : !deps.isReady() && path !== '/health' && path !== '/account-deletion' && path !== '/privacy-policy' && path !== '/support' ? 503 : deniedAi ? 403 : 0;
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
            const writer = timerAdmission('billing-retry');
            if (deps.quiescence && !writer)
                return;
            running = true;
            const work = async () => { try {
                await processor.retryAcknowledgements(abort.signal);
            }
            catch {
                if (!abort.signal.aborted)
                    try {
                        deps.onLog?.(JSON.stringify({ event: 'account_ack_retry_pending' }));
                    }
                    catch { /* Diagnostic failure cannot alter payment state. */ }
            } };
            try {
                await (writer ? (0, maintenanceWork_1.withMaintenanceWriter)(writer, work) : work());
            }
            finally {
                running = false;
                writer?.finish();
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
        const a = deps.authority, settlements = new accountAiSettlement_1.AccountAiSettlement({ results: deps.ai.results, allowances: a.creditPacks?.ledger ?? a.allowances, entitlements: a.creditPacks?.entitlements,
            isAccountActive: accountId => a.accounts.isAccountActive(accountId) });
        server.once('listening', () => {
            const tick = () => runTimer('ai-settlement', () => { try {
                settlements.run();
            }
            catch {
                try {
                    deps.onLog?.(JSON.stringify({ event: 'account_settlement_pending' }));
                }
                catch { }
            } });
            tick();
            const timer = setInterval(tick, 60000);
            timer.unref();
            const stopExpiry = deps.ai.results.startExpiryCleanup(60000, () => { try {
                deps.onLog?.(JSON.stringify({ event: 'account_result_cleanup_pending' }));
            }
            catch { } }, deps.quiescence ? work => runTimer('ai-results-purge', work) : undefined);
            stop = () => { clearInterval(timer); stopExpiry(); };
        });
        server.once('close', () => stop?.());
        server.once('error', () => stop?.());
    }
    if (deps.authority) {
        let timer;
        const clean = () => {
            if (!deps.quiescence) {
                try {
                    deps.authority.sales?.purgeExpired();
                    deps.authority.accounts.purge();
                    deps.authority.deletions?.purgeCompleted();
                }
                catch {
                    try {
                        deps.onLog?.(JSON.stringify({ event: 'account_store_cleanup_pending' }));
                    }
                    catch { }
                }
                ;
                return;
            }
            const cleanup = (surface, work) => runTimer(surface, () => { try {
                work();
            }
            catch {
                try {
                    deps.onLog?.(JSON.stringify({ event: 'account_store_cleanup_pending' }));
                }
                catch { }
            } });
            if (deps.authority.sales)
                cleanup('sales-purge', () => { deps.authority.sales.purgeExpired(); });
            cleanup('accounts-purge', () => deps.authority.accounts.purge());
            if (deps.authority.deletions)
                cleanup('deletions-purge', () => { deps.authority.deletions.purgeCompleted(); });
        };
        server.once('listening', () => { clean(); timer = setInterval(clean, 60000); timer.unref(); });
        const stop = () => { if (timer)
            clearInterval(timer); };
        server.once('close', stop);
        server.once('error', stop);
    }
    return server;
}
