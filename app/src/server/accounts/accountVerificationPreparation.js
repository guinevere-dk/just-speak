"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.captureManagedPolicy = captureManagedPolicy;
exports.managedBudgetConfiguration = managedBudgetConfiguration;
exports.operationsConfiguration = operationsConfiguration;
exports.readAccountVerificationPreparation = readAccountVerificationPreparation;
exports.inspectAccountVerificationPreparation = inspectAccountVerificationPreparation;
const accountVerificationConfig_1 = require("./accountVerificationConfig");
const appUpdatePolicy_1 = require("../appUpdatePolicy");
const appUpdate_1 = require("../../config/appUpdate");
const publicLiveBoundary_1 = require("../publicLiveBoundary");
const kstFreeAllowancePolicy_1 = require("../../commerce/billing/kstFreeAllowancePolicy");
// Shared parsing only: no provider SDK/native imports, DB, file reads, writes,
// sockets, process creation or credential output. Types from the writer erase.
const integer = (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
function captureManagedPolicy(p) {
    if (!p || !Object.values(p).every(integer) || Object.keys(p).sort().join(',') !== 'dailyLimitMicros,freeMonthlyBudgetKrw,maxConcurrent,safetyBufferBps,totalMonthlyBudgetKrw' || p.totalMonthlyBudgetKrw < 1 || p.totalMonthlyBudgetKrw > 1e9 || p.freeMonthlyBudgetKrw > p.totalMonthlyBudgetKrw || p.safetyBufferBps > 10000 || p.maxConcurrent < 1 || p.maxConcurrent > 16 || p.dailyLimitMicros < 1)
        throw Error('MANAGED_BUDGET_CONFIG_INVALID');
    return { ...p };
}
/** Parsing only. This function opens no file/socket and never enables a deployment. */
function managedBudgetConfiguration(env) {
    if (env.VERORY_MANAGED_AI_BUDGET_ENABLED === undefined || env.VERORY_MANAGED_AI_BUDGET_ENABLED === '0')
        return null;
    if (env.VERORY_MANAGED_AI_BUDGET_ENABLED !== '1')
        throw Error('MANAGED_BUDGET_CONFIG_INVALID');
    try {
        const raw = env.VERORY_MANAGED_AI_BUDGET_JSON;
        if (!raw || raw.length > 8192)
            throw Error();
        const v = JSON.parse(raw);
        if (Object.keys(v).filter(key => key !== 'capLinkedAlertId').sort().join(',') !== 'cutoverAtMs,ffmpeg,policy,tariff,trialMonthlyBudgetKrw' || !v.ffmpeg || Object.keys(v.ffmpeg).sort().join(',') !== 'executablePath,executableSha256' || typeof v.ffmpeg.executablePath !== 'string' || v.ffmpeg.executablePath.length > 1024 || !/^[a-f0-9]{64}$/.test(v.ffmpeg.executableSha256) || !Number.isSafeInteger(v.trialMonthlyBudgetKrw) || v.trialMonthlyBudgetKrw < 0 || v.trialMonthlyBudgetKrw > v.policy.totalMonthlyBudgetKrw)
            throw Error();
        // Optional explicit binding to one existing full-cap alert. This parser never
        // discovers alerts or enables the runtime; its default remains absent/off.
        if (v.capLinkedAlertId !== undefined && (typeof v.capLinkedAlertId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(v.capLinkedAlertId)))
            throw Error();
        captureManagedPolicy(v.policy);
        (0, kstFreeAllowancePolicy_1.captureKstFreeAllowancePolicy)({ kind: 'kst-calendar-v1', cutoverAtMs: v.cutoverAtMs });
        if (!v.tariff || Object.keys(v.tariff).sort().join(',') !== 'asrMicrosPerMinute,fxKrwPerUsdMicros,inputMicrosPerMillion,outputMicrosPerMillion,validFromMs,validUntilMs' || !Object.values(v.tariff).every(n => Number.isSafeInteger(n) && n > 0) || v.tariff.validUntilMs <= v.tariff.validFromMs)
            throw Error();
        return structuredClone(v);
    }
    catch {
        throw Error('MANAGED_BUDGET_CONFIG_INVALID');
    }
}
function operationsConfiguration(env) {
    if (env.VERORY_OPERATIONS_ENABLED === undefined || env.VERORY_OPERATIONS_ENABLED === '0')
        return null;
    if (env.VERORY_OPERATIONS_ENABLED !== '1')
        throw Error('OPERATIONS_CONFIG_INVALID');
    let identities;
    try {
        identities = JSON.parse(env.VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON ?? '[]');
    }
    catch {
        throw Error('OPERATIONS_CONFIG_INVALID');
    }
    if (!Array.isArray(identities) || identities.length < 1 || identities.length > 4 || new Set(identities).size !== identities.length || identities.some(v => typeof v !== 'string' || !/^[a-f0-9]{64}$/.test(v)))
        throw Error('OPERATIONS_CONFIG_INVALID');
    const ownerIdentitySha256 = env.VERORY_OPERATIONS_OWNER_IDENTITY_SHA256;
    if (ownerIdentitySha256 !== undefined && (!/^[a-f0-9]{64}$/.test(ownerIdentitySha256) || identities.length !== 1 || identities[0] !== ownerIdentitySha256))
        throw Error('OPERATIONS_CONFIG_INVALID');
    const key = env.OPENAI_COSTS_ADMIN_KEY, projectId = env.OPENAI_COSTS_PROJECT_ID;
    if (!!key !== !!projectId || key && (!/^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(key) || !/^proj_[A-Za-z0-9_-]{1,128}$/.test(projectId)))
        throw Error('OPERATIONS_CONFIG_INVALID');
    return { identities: identities, costs: key ? { key, projectId: projectId } : null, ...(ownerIdentitySha256 ? { ownerIdentitySha256 } : {}) };
}
/** The same initial validation used by the executable Account adapter. No
 * assumption about actual identity, key permissions, file/native availability,
 * persistent mounts, existing DB migrations or deployment approval is made. */
function readAccountVerificationPreparation(env) {
    (0, publicLiveBoundary_1.assertPublicLiveBlocked)(env);
    const config = (0, accountVerificationConfig_1.readAccountVerificationConfig)(env), operationsConfig = operationsConfiguration(env), rawUpdatePolicy = (0, appUpdatePolicy_1.appUpdatePolicy)(env), managedConfig = managedBudgetConfiguration(env);
    const updatePolicy = { ...rawUpdatePolicy, importantVersionCode: Math.max(rawUpdatePolicy.importantVersionCode, appUpdate_1.SERVER_MIN_IMPORTANT_VERSION_CODE) };
    if (managedConfig && (config.phase !== 'ai-approved' || env.VERORY_BILLING_MODEL !== 'credit-packs' || !operationsConfig?.ownerIdentitySha256 || !operationsConfig.costs || !env.OPENAI_API_KEY || !env.VERORY_BUDGET_GMAIL_OAUTH_JSON || !env.VERORY_MANAGED_INFRASTRUCTURE_JSON || !env.RENDER_READONLY_API_TOKEN))
        throw Error('MANAGED_BUDGET_BINDING_REQUIRED');
    if (env.VERORY_BILLING_MODEL !== undefined && !['subscription', 'credit-packs'].includes(env.VERORY_BILLING_MODEL))
        throw Error('BILLING_CONFIGURATION_INVALID');
    if (env.VERORY_CREDIT_PACK_SALES_ENABLED !== undefined && !['0', '1'].includes(env.VERORY_CREDIT_PACK_SALES_ENABLED))
        throw Error('BILLING_CONFIGURATION_INVALID');
    if (operationsConfig && config.phase === 'bootstrap')
        throw Error('OPERATIONS_CONFIG_INVALID');
    return { config, operationsConfig, updatePolicy, managedConfig };
}
/** Fixed, public summary only. Never return parsed values or raw error text. */
function inspectAccountVerificationPreparation(env) {
    try {
        const parsed = readAccountVerificationPreparation(env);
        if (!parsed.managedConfig)
            throw Error('MANAGED_BUDGET_BINDING_REQUIRED');
        return { status: 'VERIFIED', code: 'ACCOUNT_MANAGED_PURE_CONFIG_VALIDATED' };
    }
    catch (error) {
        const allowed = ['PUBLIC_LIVE_NOT_READY', 'VERIFICATION_CONFIGURATION_INVALID', 'OPERATIONS_CONFIG_INVALID', 'UPDATE_POLICY_CONFIGURATION_INVALID', 'MANAGED_BUDGET_CONFIG_INVALID', 'MANAGED_BUDGET_BINDING_REQUIRED', 'BILLING_CONFIGURATION_INVALID'];
        const code = error instanceof Error && allowed.includes(error.message) ? error.message : 'PURE_CONFIG_REJECTED';
        return { status: 'FAILED', code };
    }
}
