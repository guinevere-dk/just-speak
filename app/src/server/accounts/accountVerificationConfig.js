"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VERIFICATION_ROOT = void 0;
exports.readAccountVerificationConfig = readAccountVerificationConfig;
const accountVerificationSecrets_1 = require("./accountVerificationSecrets");
const path_1 = require("path");
const betaConfig_1 = require("../betaConfig");
exports.VERIFICATION_ROOT = '/var/data/verory-account-verification';
const secret = (value) => !!value && /^\/etc\/secrets\/[A-Za-z0-9._-]+$/.test(value) && !value.includes('..');
const hashList = (raw, min, max) => {
    let value;
    try {
        value = JSON.parse(raw ?? '[]');
    }
    catch {
        throw Error('VERIFICATION_CONFIGURATION_INVALID');
    }
    if (!Array.isArray(value) || value.length < min || value.length > max || new Set(value).size !== value.length || value.some(v => typeof v !== 'string' || !(/^[a-f0-9]{64}$/).test(v)))
        throw Error('VERIFICATION_CONFIGURATION_INVALID');
    return Object.freeze([...value]);
};
/** Metadata validation only. No key reads, SDK initialization, stores or network.
 * A distinct Render service and private root are mandatory; LIVE is excluded. */
function readAccountVerificationConfig(env) {
    const fail = () => { throw Error('VERIFICATION_CONFIGURATION_INVALID'); };
    const phase = env.VERORY_VERIFICATION_PHASE, origin = env.VERORY_VERIFICATION_ORIGIN;
    const packs = env.VERORY_BILLING_MODEL === 'credit-packs';
    if (env.VERORY_BILLING_MODEL !== undefined && !['subscription', 'credit-packs'].includes(env.VERORY_BILLING_MODEL))
        fail();
    if (env.VERORY_CREDIT_PACK_SALES_ENABLED !== undefined && !['0', '1'].includes(env.VERORY_CREDIT_PACK_SALES_ENABLED))
        fail();
    if (env.VERORY_CREDIT_PACK_SALES_ENABLED === '1' && (!packs || phase === 'bootstrap'))
        fail();
    if (packs && env.VERORY_SUBSCRIPTION_SALES_ENABLED === '1')
        fail();
    if (env.VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION !== undefined && !['0', '1'].includes(env.VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION))
        fail();
    if (env.VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION === '1' && (!packs || phase === 'bootstrap'))
        fail();
    const stagedSecrets = env.VERORY_RENDER_SECRET_STAGING_AUTHORIZED === '1';
    if (env.VERORY_RENDER_SECRET_STAGING_AUTHORIZED !== undefined && !['0', '1'].includes(env.VERORY_RENDER_SECRET_STAGING_AUTHORIZED))
        fail();
    if (stagedSecrets && (!['billing-only', 'ai-approved'].includes(phase) || env.RENDER !== 'true' || env.GOOGLE_APPLICATION_CREDENTIALS !== accountVerificationSecrets_1.VERIFICATION_SECRET_PATHS.auth || env.VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE !== accountVerificationSecrets_1.VERIFICATION_SECRET_PATHS.publisher || env.VERORY_SUBSCRIPTION_KEY_FILE !== accountVerificationSecrets_1.VERIFICATION_SECRET_PATHS.subscription))
        fail();
    const credentialFile = (value) => secret(value) || (stagedSecrets && Object.values(accountVerificationSecrets_1.VERIFICATION_SECRET_PATHS).includes(value));
    if (env.VERORY_ACCOUNT_VERIFICATION_AUTHORIZED !== '1' || !['bootstrap', 'billing-only', 'ai-approved'].includes(phase) || env.BETA_ENV !== 'test'
        || !/^srv-[a-z0-9]{10,40}$/.test(env.RENDER_SERVICE_ID ?? '') || env.RENDER_SERVICE_ID === 'srv-dapr62s9v7es739l8ejg' || env.RENDER_SERVICE_ID !== env.VERORY_VERIFICATION_TARGET_SERVICE_ID
        || env.BETA_BIND_HOST !== '0.0.0.0' || env.BETA_PERSISTENT_ROOT !== '/var/data' || env.BETA_STORE_PATH !== path_1.posix.join(exports.VERIFICATION_ROOT, 'gateway.sqlite')
        || env.FIREBASE_AUTH_EMULATOR_HOST !== undefined || env.VERORY_ACCOUNT_CANARY_ENABLED === '1' || !env.GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON)
        fail();
    let url;
    try {
        url = new URL(origin);
    }
    catch {
        return fail();
    }
    if (url.protocol !== 'https:' || url.origin !== origin || url.username || url.password || url.search || url.hash || ['just-speak-beta-gateway.onrender.com', 'localhost', '127.0.0.1'].includes(url.hostname))
        fail();
    const ai = phase === 'ai-approved';
    if (ai ? (env.VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED !== '1' || env.OPENAI_UPSTREAM_MODE !== 'live' || env.OPENAI_LIVE_AUTHORIZED !== '1' || !env.OPENAI_API_KEY?.trim())
        : (env.OPENAI_UPSTREAM_MODE !== 'mock' || env.OPENAI_LIVE_AUTHORIZED !== '0' || env.OPENAI_API_KEY !== undefined || env.VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED === '1'))
        fail();
    // One-workflow is the original default. The separately selected internal-free
    // profile only extends the test window/call ceilings; identity, install, account
    // monthly allowance, credentials and encrypted retention stay unchanged.
    const testProfile = env.VERORY_ACCOUNT_AI_TEST_PROFILE ?? 'one-workflow';
    if (!['one-workflow', 'internal-free', 'closed-beta'].includes(testProfile))
        fail();
    const closedBeta = testProfile === 'closed-beta';
    if (closedBeta && (!ai || env.VERORY_CLOSED_BETA_AUTHORIZED !== '1' || env.VERORY_CLOSED_BETA_ADMISSION !== 'play-licensed' || env.VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS !== '0'))
        fail();
    if (!closedBeta && (env.VERORY_CLOSED_BETA_AUTHORIZED === '1' || env.VERORY_CLOSED_BETA_ADMISSION !== undefined))
        fail();
    const internalFree = ai && testProfile === 'internal-free';
    if (!ai && testProfile !== 'one-workflow')
        fail();
    const aiExecutionUntilMs = ai && !closedBeta ? Number(env.VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS) : undefined;
    if (ai && !closedBeta && (!/^\d+$/.test(env.VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS ?? '') || !Number.isSafeInteger(aiExecutionUntilMs) || aiExecutionUntilMs < 1 || aiExecutionUntilMs > Date.now() + (internalFree ? 7 * 86400000 : 3600000)))
        fail();
    const identities = hashList(env.VERORY_VERIFICATION_IDENTITIES_SHA256_JSON, closedBeta || phase === 'bootstrap' ? 0 : 1, closedBeta ? 0 : 2), installs = hashList(env.VERORY_VERIFICATION_INSTALLS_SHA256_JSON, closedBeta || phase === 'bootstrap' ? 0 : 1, closedBeta ? 0 : 1);
    if (phase !== 'bootstrap') {
        if (env.FIREBASE_PROJECT_ID !== 'verory' || env.VERORY_ACCOUNT_AUTH_ENABLED !== '1' || env.VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED !== '1' || !credentialFile(env.GOOGLE_APPLICATION_CREDENTIALS)
            || !credentialFile(env.VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE) || !credentialFile(env.VERORY_SUBSCRIPTION_KEY_FILE) || env.VERORY_PLAY_ALLOW_TEST_PURCHASES !== '1'
            || !/^[-a-z0-9]+@verory\.iam\.gserviceaccount\.com$/.test(env.VERORY_PLAY_PUBLISHER_EMAIL ?? '')
            || env.VERORY_RTDN_AUDIENCE !== origin + '/api/v1/billing/rtdn' || !/^[-a-z0-9]+@verory\.iam\.gserviceaccount\.com$/.test(env.VERORY_RTDN_PUSH_EMAIL ?? '')
            || env.VERORY_RTDN_SUBSCRIPTION !== 'projects/verory/subscriptions/verory-play-rtdn-push')
            fail();
        const files = [env.GOOGLE_APPLICATION_CREDENTIALS, env.VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE, env.VERORY_SUBSCRIPTION_KEY_FILE];
        if (ai) {
            if (!(stagedSecrets ? env.VERORY_AI_RESULT_KEY_FILE === accountVerificationSecrets_1.VERIFICATION_SECRET_PATHS.results : secret(env.VERORY_AI_RESULT_KEY_FILE)) || !/^\d+$/.test(env.VERORY_AI_RESULT_TTL_MS ?? '') || Number(env.VERORY_AI_RESULT_TTL_MS) < 1 || Number(env.VERORY_AI_RESULT_TTL_MS) > 86400000)
                fail();
            files.push(env.VERORY_AI_RESULT_KEY_FILE);
        }
        if (new Set(files).size !== files.length || env.VERORY_PLAY_PUBLISHER_EMAIL === env.VERORY_RTDN_PUSH_EMAIL)
            fail();
    }
    if (env.VERORY_SUBSCRIPTION_SALES_ENABLED !== undefined && !['0', '1'].includes(env.VERORY_SUBSCRIPTION_SALES_ENABLED))
        fail();
    if (env.VERORY_SUBSCRIPTION_SALES_ENABLED === '1' && (!closedBeta || !ai))
        fail();
    const adaptiveAiLimits = env.VERORY_ADAPTIVE_AI_LIMITS_ENABLED === '1';
    if (env.VERORY_ADAPTIVE_AI_LIMITS_ENABLED !== undefined && !['0', '1'].includes(env.VERORY_ADAPTIVE_AI_LIMITS_ENABLED))
        fail();
    if (adaptiveAiLimits && (!closedBeta || !ai || env.VERORY_SUBSCRIPTION_SALES_ENABLED !== '1' && env.VERORY_CREDIT_PACK_SALES_ENABLED !== '1'))
        fail();
    const reports = env.VERORY_AI_REPORTS_ENABLED === '1';
    if (env.VERORY_AI_REPORTS_ENABLED !== undefined && !['0', '1'].includes(env.VERORY_AI_REPORTS_ENABLED))
        fail();
    if (reports && (phase === 'bootstrap' || !(stagedSecrets ? env.VERORY_AI_REPORT_KEY_FILE === accountVerificationSecrets_1.VERIFICATION_SECRET_PATHS.reports : secret(env.VERORY_AI_REPORT_KEY_FILE)) || !/^\d+$/.test(env.VERORY_AI_REPORT_TTL_MS ?? '') || Number(env.VERORY_AI_REPORT_TTL_MS) < 1 || Number(env.VERORY_AI_REPORT_TTL_MS) > 90 * 86400000
        || [env.GOOGLE_APPLICATION_CREDENTIALS, env.VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE, env.VERORY_SUBSCRIPTION_KEY_FILE, env.VERORY_AI_RESULT_KEY_FILE].includes(env.VERORY_AI_REPORT_KEY_FILE)))
        fail();
    // Read all limits in strict/live mode even while AI is absent; no mock defaults.
    const safety = (0, betaConfig_1.safetyConfigFromEnv)({ ...env }, 'live'), port = Number(env.PORT ?? 10000);
    if (ai && safety && (safety.perTokenDailyAsr > (adaptiveAiLimits ? 66 : closedBeta && (env.VERORY_SUBSCRIPTION_SALES_ENABLED === '1' || env.VERORY_CREDIT_PACK_SALES_ENABLED === '1') ? 33 : closedBeta || internalFree ? 3 : 1) || safety.perTokenDailyLlm > (adaptiveAiLimits ? 66 : closedBeta && (env.VERORY_SUBSCRIPTION_SALES_ENABLED === '1' || env.VERORY_CREDIT_PACK_SALES_ENABLED === '1') ? 33 : closedBeta || internalFree ? 3 : 1) || safety.globalDailyAttempts > (closedBeta ? 200 : internalFree ? 6 : 2)))
        fail();
    if (closedBeta && safety && (safety.requestsPerMinute > 12 || safety.perTokenConcurrency !== 1 || safety.globalConcurrency > 10))
        fail();
    if (!safety || safety.globalConcurrency < 2 || !Number.isSafeInteger(port) || port < 1 || port > 65535)
        fail();
    return { phase, reports, adaptiveAiLimits, stagedSecrets, testProfile, admissionPolicy: (closedBeta ? 'play-licensed' : 'allowlist'), aiExecutionUntilMs, root: exports.VERIFICATION_ROOT, origin: origin, identities, installs, safety: safety, port, host: '0.0.0.0' };
}
