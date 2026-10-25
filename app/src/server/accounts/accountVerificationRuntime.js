"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openAccountVerificationRuntime = openAccountVerificationRuntime;
const subscriptionSales_1 = require("../billing/subscriptionSales");
const appUpdatePolicy_1 = require("../appUpdatePolicy");
const adminMonitor_1 = require("../admin/adminMonitor");
const operationsStore_1 = require("../admin/operationsStore");
const openAiCosts_1 = require("../admin/openAiCosts");
const accountVerificationSecrets_1 = require("./accountVerificationSecrets");
const fs_1 = require("fs");
const path_1 = require("path");
const crypto_1 = require("crypto");
const google_auth_library_1 = require("google-auth-library");
const betaStore_1 = require("../betaStore");
const playIntegrity_1 = require("../playIntegrity");
const firebaseTokenVerifier_1 = require("./firebaseTokenVerifier");
const sqliteAccountStore_1 = require("./sqliteAccountStore");
const accountServiceParticipation_1 = require("./accountServiceParticipation");
const allowanceLedger_1 = require("../billing/allowanceLedger");
const creditPackLedger_1 = require("../billing/creditPackLedger");
const subscriptionStore_1 = require("../billing/subscriptionStore");
const accountDeletionRequests_1 = require("./accountDeletionRequests");
const accountAiResults_1 = require("./accountAiResults");
const playPublisher_1 = require("../billing/playPublisher");
const billingLifecycle_1 = require("../billing/billingLifecycle");
const aiReports_1 = require("./aiReports");
const accountVerificationConfig_1 = require("./accountVerificationConfig");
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
    const config = (0, accountVerificationConfig_1.readAccountVerificationConfig)(env), operationsConfig = (0, adminMonitor_1.operationsConfiguration)(env), updatePolicy = (0, appUpdatePolicy_1.appUpdatePolicy)(env);
    if (env.VERORY_BILLING_MODEL !== undefined && !['subscription', 'credit-packs'].includes(env.VERORY_BILLING_MODEL))
        throw Error('BILLING_CONFIGURATION_INVALID');
    if (env.VERORY_CREDIT_PACK_SALES_ENABLED !== undefined && !['0', '1'].includes(env.VERORY_CREDIT_PACK_SALES_ENABLED))
        throw Error('BILLING_CONFIGURATION_INVALID');
    if (operationsConfig && config.phase === 'bootstrap')
        throw Error('OPERATIONS_CONFIG_INVALID');
    if (process.platform === 'win32')
        throw Error('VERIFICATION_PLATFORM_UNSUPPORTED');
    if (env.VERORY_BILLING_MODEL !== 'credit-packs' && (0, fs_1.existsSync)((0, path_1.join)(config.root, 'credit-packs.sqlite')))
        throw Error('BILLING_MODEL_ROLLBACK_REVIEW_REQUIRED');
    const opened = [], keys = [];
    let closed = false;
    const close = () => { if (closed)
        return; closed = true; for (const store of opened.reverse())
        store.close(); for (const bytes of keys)
        bytes.fill(0); };
    try {
        const integrity = (0, playIntegrity_1.playIntegrityVerifierFromEnv)({ ...env });
        if (!integrity)
            throw Error('VERIFICATION_INTEGRITY_REQUIRED');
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
                const ledger = new creditPackLedger_1.SqliteCreditPackLedger((0, path_1.join)(config.root, 'credit-packs.sqlite'), config.root, subscriptionKey, Date.now, allowances, env.VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION === '1');
                opened.push(ledger);
                creditPacks = { ledger, publisher, salesEnabled: env.VERORY_CREDIT_PACK_SALES_ENABLED === '1', allowTestPurchases: true };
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
                ai = { results, upstream: { upstreamMode: 'live', openAiKey: env.OPENAI_API_KEY, isLiveCallAuthorized: true } };
            }
        }
        let operations;
        if (operationsConfig && authority) {
            operations = new operationsStore_1.OperationsStore((0, path_1.join)(config.root, 'operations.sqlite'), config.root);
            opened.push(operations);
            const ledger = operations;
            const costs = new openAiCosts_1.OpenAiCosts(operationsConfig.costs ? { ...operationsConfig.costs, load: () => ledger.loadCosts(), save: v => ledger.saveCosts(v) } : null);
            authority.operations = new adminMonitor_1.AdminMonitor(operationsConfig.identities, ledger, costs);
        }
        const onLog = operations ? (line) => { operations.observe(line); console.log(line); } : undefined;
        const server = (0, accountVerificationServer_1.createAccountVerificationServer)({ appUpdatePolicy: updatePolicy, onLog, phase: config.phase, admissionPolicy: config.admissionPolicy, adaptiveAiLimits: config.adaptiveAiLimits, aiExecutionUntilMs: config.aiExecutionUntilMs, store, safety: config.safety, playIntegrityVerifier: integrity, isReady: () => !closed && store.ready(), authority, ai, acknowledgementRetries: true });
        for (const bytes of keys)
            bytes.fill(0);
        return { server, close, host: config.host, port: config.port, phase: config.phase };
    }
    catch (error) {
        close();
        throw error;
    }
}
