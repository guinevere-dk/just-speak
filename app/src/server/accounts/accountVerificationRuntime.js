"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openAccountVerificationRuntime = openAccountVerificationRuntime;
const subscriptionSales_1 = require("../billing/subscriptionSales");
const adminMonitor_1 = require("../admin/adminMonitor");
const operationsStore_1 = require("../admin/operationsStore");
const openAiCosts_1 = require("../admin/openAiCosts");
const managedBudgetRuntime_1 = require("./managedBudgetRuntime");
const infrastructureMonitor_1 = require("../admin/infrastructureMonitor");
const accountVerificationSecrets_1 = require("./accountVerificationSecrets");
const accountRecoveryInventory_1 = require("./accountRecoveryInventory");
const fs_1 = require("fs");
const path_1 = require("path");
const crypto_1 = require("crypto");
const google_auth_library_1 = require("google-auth-library");
const betaStore_1 = require("../betaStore");
const adaptiveAiLimits_1 = require("../adaptiveAiLimits");
const playIntegrity_1 = require("../playIntegrity");
const appleAppAttest_1 = require("../appleAppAttest");
const appleTokenRevoker_1 = require("./appleTokenRevoker");
const appleAppStore_1 = require("../billing/appleAppStore");
const firebaseTokenVerifier_1 = require("./firebaseTokenVerifier");
const sqliteAccountStore_1 = require("./sqliteAccountStore");
const accountServiceParticipation_1 = require("./accountServiceParticipation");
const allowanceLedger_1 = require("../billing/allowanceLedger");
const creditPackLedger_1 = require("../billing/creditPackLedger");
const storeEntitlementsLedger_1 = require("../billing/storeEntitlementsLedger");
const subscriptionStore_1 = require("../billing/subscriptionStore");
const accountDeletionRequests_1 = require("./accountDeletionRequests");
const accountAiResults_1 = require("./accountAiResults");
const playPublisher_1 = require("../billing/playPublisher");
const billingLifecycle_1 = require("../billing/billingLifecycle");
const aiReports_1 = require("./aiReports");
const accountVerificationPreparation_1 = require("./accountVerificationPreparation");
const managedBudgetLocalOperator_1 = require("./managedBudgetLocalOperator");
const managedBudgetDeploymentControl_1 = require("./managedBudgetDeploymentControl");
const maintenanceQuiescence_1 = require("./maintenanceQuiescence");
const accountVerificationServer_1 = require("./accountVerificationServer");
const freeOnlyStagingRuntime_1 = require("./freeOnlyStagingRuntime");
const privateBytes = (path, max) => {
    const stat = (0, fs_1.lstatSync)(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > max || (typeof process.getuid === 'function' && stat.uid !== process.getuid()) || (stat.mode & 0o077) !== 0)
        throw Error('VERIFICATION_SECRET_FILE_INVALID');
    return (0, fs_1.readFileSync)(path);
};
const credentialMetadata = (path) => {
    let value;
    const bytes = privateBytes(path, 32768);
    try {
        value = JSON.parse(bytes.toString('utf8'));
    }
    catch {
        throw Error('VERIFICATION_CREDENTIAL_INVALID');
    }
    finally {
        bytes.fill(0);
    }
    if (value?.type !== 'service_account' || value.project_id !== 'verory' || typeof value.client_email !== 'string' || !value.private_key?.includes('BEGIN PRIVATE KEY'))
        throw Error('VERIFICATION_CREDENTIAL_INVALID');
    return { email: String(value.client_email) };
};
const key = (path) => { const raw = privateBytes(path, 128); try {
    const hex = raw.toString('utf8').trim();
    if (!/^[a-f0-9]{64}$/.test(hex))
        throw Error('VERIFICATION_KEY_INVALID');
    const bytes = Buffer.from(hex, 'hex');
    if (bytes.every(v => v === bytes[0])) {
        bytes.fill(0);
        throw Error('VERIFICATION_KEY_INVALID');
    }
    return bytes;
}
finally {
    raw.fill(0);
} };
/** The ONLY executable adapter. POSIX storage/privacy checks precede stores.
 * Uses explicitly supplied existing credentials; never creates credentials or
 * auto-enables any API/IAM/resource. runGateway and LIVE config are unchanged. */
function openAccountVerificationRuntime(env) {
    const { config, operationsConfig, updatePolicy, managedConfig } = (0, accountVerificationPreparation_1.readAccountVerificationPreparation)(env);
    if (process.platform === 'win32')
        throw Error('VERIFICATION_PLATFORM_UNSUPPORTED');
    if (env.VERORY_BILLING_MODEL !== 'credit-packs' && (0, fs_1.existsSync)((0, path_1.join)(config.root, 'credit-packs.sqlite')))
        throw Error('BILLING_MODEL_ROLLBACK_REVIEW_REQUIRED');
    const opened = [], keys = [];
    let closed = false, localBudgetOperator;
    let deploymentControl, deploymentOpening = false;
    let deploymentTracker;
    let storesClosed = false;
    const finishClose = () => {
        if (storesClosed || deploymentTracker && deploymentTracker.snapshot().inFlight > 0)
            return;
        storesClosed = true;
        for (const store of opened.reverse())
            store.close();
        for (const bytes of keys)
            bytes.fill(0);
    };
    const close = () => { if (closed)
        return; closed = true; localBudgetOperator?.close(); void deploymentControl?.close(); deploymentTracker?.close(); finishClose(); };
    try {
        const integrity = (0, playIntegrity_1.playIntegrityVerifierFromEnv)({ ...env });
        if (!integrity)
            throw Error('VERIFICATION_INTEGRITY_REQUIRED');
        const appleAppAttestVerifier = (0, appleAppAttest_1.appleAppAttestVerifierFromEnv)(env);
        const appleTokenRevoker = (0, appleTokenRevoker_1.createAppleTokenRevokerFromEnv)(env);
        // Validate credential separation and secret metadata before creating data files.
        let subscriptionKey, resultKey, reportKey;
        if (config.phase !== 'bootstrap') {
            if (env.GOOGLE_APPLICATION_CREDENTIALS !== process.env.GOOGLE_APPLICATION_CREDENTIALS)
                throw Error('VERIFICATION_ADC_MISMATCH');
            if (config.stagedSecrets)
                (0, accountVerificationSecrets_1.stageManagedVerificationSecrets)(env);
            const auth = credentialMetadata(env.GOOGLE_APPLICATION_CREDENTIALS), publisher = credentialMetadata(env.VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE);
            const integrityIdentity = JSON.parse(env.GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON).client_email;
            if (auth.email !== 'verory-auth-verifier@verory.iam.gserviceaccount.com' || publisher.email !== env.VERORY_PLAY_PUBLISHER_EMAIL
                || new Set([auth.email, publisher.email, integrityIdentity, env.VERORY_RTDN_PUSH_EMAIL]).size !== 4)
                throw Error('VERIFICATION_CREDENTIAL_SEPARATION_REQUIRED');
            subscriptionKey = key(env.VERORY_SUBSCRIPTION_KEY_FILE);
            keys.push(subscriptionKey);
            if (config.phase === 'ai-approved') {
                resultKey = key(env.VERORY_AI_RESULT_KEY_FILE);
                keys.push(resultKey);
                if ((0, crypto_1.timingSafeEqual)(subscriptionKey, resultKey))
                    throw Error('VERIFICATION_KEY_REUSE_DENIED');
            }
        }
        if (config.reports) {
            reportKey = key(env.VERORY_AI_REPORT_KEY_FILE);
            const reused = keys.some(existing => (0, crypto_1.timingSafeEqual)(existing, reportKey));
            keys.push(reportKey);
            if (reused)
                throw Error('VERIFICATION_KEY_REUSE_DENIED');
        }
        process.umask(0o077);
        (0, freeOnlyStagingRuntime_1.prepareAccountTestStoreDirectory)('/var/data', 'verory-account-verification');
        const store = new betaStore_1.BetaStore(config.safety.storePath);
        opened.push(store);
        let authority, ai;
        let managed;
        let providerCosts;
        if (config.phase !== 'bootstrap') {
            const verifier = (0, firebaseTokenVerifier_1.firebaseTokenVerifierFromEnv)(env);
            if (!verifier)
                throw Error('VERIFICATION_AUTH_REQUIRED');
            const accounts = new sqliteAccountStore_1.SqliteAccountStore((0, path_1.join)(config.root, 'accounts.sqlite'), config.root);
            opened.push(accounts);
            const deletions = new accountDeletionRequests_1.SqliteAccountDeletionRequests((0, path_1.join)(config.root, 'account-deletions.sqlite'), config.root);
            opened.push(deletions);
            const participation = new accountServiceParticipation_1.SqliteAccountServiceParticipation((0, path_1.join)(config.root, 'account-service.sqlite'), config.root);
            opened.push(participation);
            const allowances = new allowanceLedger_1.SqliteAllowanceLedger((0, path_1.join)(config.root, 'allowances.sqlite'), config.root);
            opened.push(allowances);
            const subscriptions = new subscriptionStore_1.SqliteSubscriptionStore((0, path_1.join)(config.root, 'subscriptions.sqlite'), config.root, subscriptionKey);
            opened.push(subscriptions);
            const access = new google_auth_library_1.GoogleAuth({ keyFile: env.VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE, scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
            const publisher = new playPublisher_1.GooglePlayPublisher(async () => { const token = await access.getAccessToken(); if (!token)
                throw Error('PLAY_AUTH_UNAVAILABLE'); return token; });
            let creditPacks;
            if (env.VERORY_BILLING_MODEL === 'credit-packs') {
                const ledger = new creditPackLedger_1.SqliteCreditPackLedger((0, path_1.join)(config.root, 'credit-packs.sqlite'), config.root, subscriptionKey, Date.now, allowances, env.VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION === '1', managedConfig ? { kind: 'kst-calendar-v1', cutoverAtMs: managedConfig.cutoverAtMs } : undefined);
                opened.push(ledger);
                const entitlements = new storeEntitlementsLedger_1.SqliteStoreEntitlements((0, path_1.join)(config.root, 'store-entitlements.sqlite'), config.root, subscriptionKey, Date.now);
                opened.push(entitlements);
                const appleApiClient = (0, appleAppStore_1.createAppleAppStoreApiClientFromEnv)(env);
                creditPacks = { ledger, entitlements, publisher, salesEnabled: env.VERORY_CREDIT_PACK_SALES_ENABLED === '1', allowTestPurchases: true,
                    accountForBillingBinding: binding => accounts.accountForBillingBinding(binding), bindingForAccount: id => accounts.billingBinding(id),
                    ...(appleApiClient ? { appleAppStore: { apiClient: appleApiClient } } : {}) };
            }
            const sales = env.VERORY_SUBSCRIPTION_SALES_ENABLED === '1' ? new subscriptionSales_1.SubscriptionSales((0, path_1.join)(config.root, 'subscription-sales.sqlite'), config.root, subscriptionKey) : undefined;
            if (sales)
                opened.push(sales);
            authority = { creditPacks, sales, deletions, accounts, verifier, participation, allowances, subscriptions, publisher, identities: config.identities, installs: config.installs,
                notification: { subscription: env.VERORY_RTDN_SUBSCRIPTION, authenticate: new billingLifecycle_1.GooglePubSubPushAuthenticator(env.VERORY_RTDN_AUDIENCE, env.VERORY_RTDN_PUSH_EMAIL) } };
            if (config.reports) {
                const reports = new aiReports_1.SqliteAiReports((0, path_1.join)(config.root, 'ai-reports.sqlite'), config.root, reportKey, Number(env.VERORY_AI_REPORT_TTL_MS));
                opened.push(reports);
                authority.reports = reports;
            }
            if (config.phase === 'ai-approved') {
                const results = new accountAiResults_1.SqliteAccountAiResults((0, path_1.join)(config.root, 'account-ai.sqlite'), config.root, resultKey, Number(env.VERORY_AI_RESULT_TTL_MS));
                opened.push(results);
                ai = { results, upstream: { upstreamMode: 'live', openAiKey: env.OPENAI_API_KEY, ...(managedConfig ? { openAiProjectId: operationsConfig.costs.projectId } : {}), isLiveCallAuthorized: true } };
                if (managedConfig) {
                    let infrastructureConfig;
                    try {
                        const raw = env.VERORY_MANAGED_INFRASTRUCTURE_JSON;
                        if (raw.length > 16384)
                            throw Error();
                        infrastructureConfig = JSON.parse(raw);
                        if (!infrastructureConfig || Object.keys(infrastructureConfig).sort().join(',') !== 'disks,postgresIds,serviceIds,tariff')
                            throw Error();
                    }
                    catch {
                        throw Error('MANAGED_INFRASTRUCTURE_CONFIG_INVALID');
                    }
                    const infrastructure = (0, infrastructureMonitor_1.createRenderInfrastructureMonitor)({ ...infrastructureConfig, token: env.RENDER_READONLY_API_TOKEN, fetch: fetch, ignoreTariffExpiry: true });
                    managed = (0, managedBudgetRuntime_1.openManagedBudgetRuntime)({ root: config.root, config: managedConfig, ledger: creditPacks.ledger, entitlements: creditPacks?.entitlements,
                        projectId: operationsConfig.costs.projectId, adminKey: operationsConfig.costs.key, inferenceKey: env.OPENAI_API_KEY, ownerIdentitySha256: operationsConfig.ownerIdentitySha256,
                        fetchImpl: fetch, infrastructure, gmailToken: (0, managedBudgetRuntime_1.gmailSendToken)(env.VERORY_BUDGET_GMAIL_OAUTH_JSON),
                        autoPilot: true,
                        dailyDigestHourKst: 6,
                        capacity: () => ({
                            freeDailyUsed: store.freeDailyUsage(),
                            freeDailyLimit: adaptiveAiLimits_1.ADAPTIVE_AI_LIMITS.freeDailyAttempts,
                            globalDailyUsed: store.globalUsage(),
                            globalDailyLimit: config.safety.globalDailyAttempts,
                            globalConcurrencyLimit: config.safety.globalConcurrency,
                            accountRequestsPerMinute: adaptiveAiLimits_1.ADAPTIVE_AI_LIMITS.accountRequestsPerMinute,
                        }),
                        onDiagnostic: entry => console.log(JSON.stringify(entry)),
                        providerCosts: async () => {
                            if (!providerCosts)
                                throw Error('MANAGED_COSTS_READER_UNAVAILABLE');
                            return providerCosts.read();
                        } });
                    opened.push(managed);
                }
            }
        }
        let operations;
        if (operationsConfig && authority) {
            operations = new operationsStore_1.OperationsStore((0, path_1.join)(config.root, 'operations.sqlite'), config.root);
            opened.push(operations);
            const ledger = operations;
            const costs = new openAiCosts_1.OpenAiCosts(operationsConfig.costs ? { ...operationsConfig.costs, load: () => ledger.loadCosts(), save: v => ledger.saveCosts(v) } : null);
            providerCosts = costs;
            authority.operations = new adminMonitor_1.AdminMonitor(operationsConfig.identities, ledger, costs, Date.now, managed?.controller, operationsConfig.ownerIdentitySha256);
        }
        const onLog = operations ? (line) => { operations.observe(line); console.log(line); } : undefined;
        let localAuthenticate;
        const server = (0, accountVerificationServer_1.createAccountVerificationServer)({ serviceCost: managed?.gate, appUpdatePolicy: updatePolicy, onLog, phase: config.phase, admissionPolicy: config.admissionPolicy, adaptiveAiLimits: config.adaptiveAiLimits, aiExecutionUntilMs: config.aiExecutionUntilMs, store, safety: config.safety, playIntegrityVerifier: integrity, appleAppAttestVerifier, appleTokenRevoker, isReady: () => !closed && store.ready(), authority, ai, acknowledgementRetries: true,
            ...(managed ? { captureLocalBudgetAuthenticator: (authenticate) => { if (localAuthenticate)
                    throw Error('MANAGED_LOCAL_OPERATOR_UNAVAILABLE'); localAuthenticate = authenticate; } } : {}) });
        if (managed) {
            server.once('listening', () => managed.start());
            server.once('close', () => managed.close());
            server.once('error', () => managed.close());
        }
        for (const bytes of keys)
            bytes.fill(0);
        // Declaration of stores actually opened by this adapter, not proof that old
        // disabled-feature stores are absent. An operator must reconcile all observed
        // files (including retained stores) before any whole-server backup can pass.
        const recoveryInventory = (0, accountRecoveryInventory_1.accountRecoveryInventory)({ phase: config.phase, creditPacks: !!authority?.creditPacks, subscriptionSales: !!authority?.sales,
            reports: !!authority?.reports, operations: !!operations, managedBudget: !!managed });
        // In-process capability for an external trusted operator only. No HTTP route,
        // admin DTO, runtime identity assertion or owner authentication is created here.
        // The caller must supply a current, exact-digest-authorized actor; the SAME
        // managed runtime retains and validates its observation/generation/receipt.
        const budgetRuntime = managed;
        const projectId = operationsConfig?.costs?.projectId, ownerIdentitySha256 = operationsConfig?.ownerIdentitySha256;
        const budgetMaintenance = budgetRuntime ? Object.freeze({
            getBinding: () => {
                if (closed)
                    throw Error('MANAGED_BASELINE_OPERATOR_REQUIRED');
                const snapshot = budgetRuntime.budget.snapshot();
                // Existing writer/clock only: no second database, provider request or new
                // authority. This immutable local binding is not an approval receipt.
                return Object.freeze({ generation: budgetRuntime.budget.generation, revision: snapshot.policy.revision,
                    projectId: projectId, ownerIdentitySha256: ownerIdentitySha256, utcMonth: new Date(snapshot.observedAtMs).toISOString().slice(0, 7) });
            },
            prepareProviderBaseline: async (...args) => {
                if (closed)
                    throw Error('MANAGED_BASELINE_OPERATOR_REQUIRED');
                return budgetRuntime.prepareProviderBaseline(...args);
            },
            reconcileProviderBaseline: async (...args) => {
                if (closed)
                    throw Error('MANAGED_BASELINE_OPERATOR_REQUIRED');
                return budgetRuntime.reconcileProviderBaseline(...args);
            },
        }) : undefined;
        if (budgetMaintenance) {
            if (!localAuthenticate || !authority?.operations)
                throw Error('MANAGED_LOCAL_OPERATOR_UNAVAILABLE');
            localBudgetOperator = (0, managedBudgetLocalOperator_1.createManagedBudgetLocalOperator)({ maintenance: budgetMaintenance, authenticate: localAuthenticate, monitor: authority.operations, isOpen: () => !closed });
            server.once('close', () => localBudgetOperator.close());
            server.once('error', () => localBudgetOperator.close());
        }
        const runtime = { server, close, host: config.host, port: config.port, phase: config.phase, recoveryInventory };
        const openDeploymentControl = async (options) => {
            if (closed || deploymentOpening || deploymentControl || !budgetMaintenance)
                throw Error('BUDGET_DEPLOYMENT_UNAVAILABLE');
            deploymentOpening = true;
            // Tracks this local baseline lane through its REAL completion, including a
            // late Costs await. It does not attest HTTP/other-process writer coverage.
            deploymentTracker = new maintenanceQuiescence_1.LocalMaintenanceQuiescence({ onEvent: () => { if (closed)
                    finishClose(); } });
            deploymentTracker.bindWriterSurfaces(budgetMaintenance, ['managed-budget-sync']);
            try {
                deploymentControl = await (0, managedBudgetDeploymentControl_1.openManagedBudgetDeploymentControl)({ ...options, maintenance: budgetMaintenance, isOpen: () => !closed, quiescence: deploymentTracker });
                if (closed) {
                    await deploymentControl.close();
                    throw Error('BUDGET_DEPLOYMENT_UNAVAILABLE');
                }
                server.once('close', () => { void deploymentControl.close(); deploymentTracker.close(); });
                server.once('error', () => { void deploymentControl.close(); deploymentTracker.close(); });
                return deploymentControl;
            }
            finally {
                deploymentOpening = false;
            }
        };
        // Non-enumerable: accidental runtime serialization/spread never publishes this
        // local capability. Disabled/old configurations keep the same public shape.
        Object.defineProperty(runtime, 'budgetMaintenance', { value: budgetMaintenance, enumerable: false, writable: false, configurable: false });
        Object.defineProperty(runtime, 'budgetOperator', { value: localBudgetOperator, enumerable: false, writable: false, configurable: false });
        Object.defineProperty(runtime, 'openBudgetDeploymentControl', { value: openDeploymentControl, enumerable: false, writable: false, configurable: false });
        return runtime;
    }
    catch (error) {
        close();
        throw error;
    }
}
