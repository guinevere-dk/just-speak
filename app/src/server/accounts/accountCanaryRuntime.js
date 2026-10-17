"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canaryInstallHash = exports.canaryIdentityHash = exports.CANARY_ROOT = exports.CANARY_SERVICE_ID = void 0;
exports.readAccountCanaryConfig = readAccountCanaryConfig;
exports.createAccountCanaryComposition = createAccountCanaryComposition;
exports.accountCanaryRuntimeFromEnv = accountCanaryRuntimeFromEnv;
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const firebaseTokenVerifier_1 = require("./firebaseTokenVerifier");
const sqliteAccountStore_1 = require("./sqliteAccountStore");
const accountSessionService_1 = require("./accountSessionService");
const accountServiceParticipation_1 = require("./accountServiceParticipation");
const allowanceLedger_1 = require("../billing/allowanceLedger");
const accountGatewayComposition_1 = require("./accountGatewayComposition");
const freeOnlyStagingRuntime_1 = require("./freeOnlyStagingRuntime");
exports.CANARY_SERVICE_ID = 'srv-dapr62s9v7es739l8ejg';
exports.CANARY_ROOT = '/var/data/verory-account-canary';
const canaryIdentityHash = (identity) => (0, crypto_1.createHash)('sha256').update(JSON.stringify([identity.issuer, identity.subject])).digest('hex');
exports.canaryIdentityHash = canaryIdentityHash;
const canaryInstallHash = (proof) => (0, crypto_1.createHash)('sha256').update(proof.sessionId).digest('hex');
exports.canaryInstallHash = canaryInstallHash;
const hashes = (raw) => {
    let list;
    try {
        list = JSON.parse(raw ?? '');
    }
    catch {
        throw Error('CANARY_CONFIGURATION_INVALID');
    }
    if (!Array.isArray(list) || list.length !== 1 || list.some(v => typeof v !== 'string' || !/^([a-f0-9]{64})$/.test(v)))
        throw Error('CANARY_CONFIGURATION_INVALID');
    return Object.freeze([...list]);
};
/** Metadata only. Disabled means no credential/store/native/network work. */
function readAccountCanaryConfig(env) {
    if (env.VERORY_ACCOUNT_CANARY_ENABLED === undefined || env.VERORY_ACCOUNT_CANARY_ENABLED === '0')
        return undefined;
    if (env.VERORY_ACCOUNT_CANARY_ENABLED !== '1' || env.VERORY_ACCOUNT_CANARY_TARGET_SERVICE_ID !== exports.CANARY_SERVICE_ID || env.RENDER_SERVICE_ID !== exports.CANARY_SERVICE_ID
        || env.VERORY_ACCOUNT_CANARY_PERSISTENT_ROOT !== exports.CANARY_ROOT || env.BETA_PERSISTENT_ROOT !== '/var/data'
        || env.OPENAI_UPSTREAM_MODE !== 'live' || env.OPENAI_LIVE_AUTHORIZED !== '1' || env.VERORY_ACCOUNT_AUTH_ENABLED === '1'
        || env.FIREBASE_AUTH_EMULATOR_HOST !== undefined || !/^\/etc\/secrets\/[A-Za-z0-9._-]+$/.test(env.GOOGLE_APPLICATION_CREDENTIALS ?? '')
        || env.GOOGLE_APPLICATION_CREDENTIALS.includes('..'))
        throw Error('CANARY_CONFIGURATION_INVALID');
    return { root: exports.CANARY_ROOT, identities: hashes(env.VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON), installs: hashes(env.VERORY_ACCOUNT_CANARY_INSTALLS_SHA256_JSON) };
}
/** Use existing verified install proof read-only; separate account state never
 * rotates/revokes the operating install token or opens its account/paid ledger.
 * Only SDK-verified issuer/UID and approved install hashes can receive rights. */
function createAccountCanaryComposition(deps) {
    const identities = new Set(deps.identities), installs = new Set(deps.installs);
    if (deps.identities.length !== 1 || deps.installs.length !== 1 || identities.size !== 1 || installs.size !== 1)
        throw Error('CANARY_CONFIGURATION_INVALID');
    const verify = { verify: async (raw) => {
            const identity = await deps.verifier.verify(raw);
            if (identity.issuer !== 'https://securetoken.google.com/verory' || !identities.has((0, exports.canaryIdentityHash)(identity)))
                throw new gatewayError_1.GatewayError('AUTH_INVALID');
            return identity;
        } };
    const installProof = (header) => {
        const proof = deps.installProof(header);
        if (!installs.has((0, exports.canaryInstallHash)(proof)))
            throw new gatewayError_1.GatewayError('AUTH_INVALID');
        return proof;
    };
    const accounts = new accountSessionService_1.AccountSessionService(deps.store, verify, installProof, deps.now);
    return { ...(0, accountGatewayComposition_1.createAccountGatewayComposition)({ accounts, participation: deps.participation, allowances: deps.allowances, candidatePolicyId: accountGatewayComposition_1.CANDIDATE_ACCOUNT_POLICY_ID, now: deps.now }),
        accountInstallAdmission: (header) => { installProof(header); }, accountRequestBudget: { maximumActive: 1, reservedGlobalSlots: 1, maximumRequestsPerMinute: 12 } };
}
function accountCanaryRuntimeFromEnv(env, beta, safety) {
    const config = readAccountCanaryConfig(env);
    if (!config)
        return undefined;
    if (process.platform === 'win32')
        throw Error('CANARY_PLATFORM_UNSUPPORTED');
    if (!beta || !safety || safety.globalConcurrency < 2 || beta.path !== (0, path_1.resolve)(safety.storePath) || !beta.ready())
        throw Error('CANARY_INSTALL_STORE_UNAVAILABLE');
    (0, fs_1.accessSync)(env.GOOGLE_APPLICATION_CREDENTIALS, fs_1.constants.R_OK);
    // Independent verifier opt-in; existing general account/runtime settings
    // and Integrity/AI authorization are not expanded or overwritten.
    const verifier = (0, firebaseTokenVerifier_1.firebaseTokenVerifierFromEnv)({ ...env, VERORY_ACCOUNT_AUTH_ENABLED: '1', VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED: '1', FIREBASE_PROJECT_ID: 'verory' });
    if (!verifier)
        throw Error('CANARY_AUTH_CONFIGURATION_INVALID');
    process.umask(0o077);
    const root = (0, freeOnlyStagingRuntime_1.prepareAccountTestStoreDirectory)('/var/data', 'verory-account-canary');
    const opened = [];
    let closed = false;
    const close = () => { if (closed)
        return; closed = true; for (const store of opened.reverse())
        store.close(); };
    try {
        const store = new sqliteAccountStore_1.SqliteAccountStore((0, path_1.join)(root, 'accounts.sqlite'), root);
        opened.push(store);
        const participation = new accountServiceParticipation_1.SqliteAccountServiceParticipation((0, path_1.join)(root, 'account-service.sqlite'), root);
        opened.push(participation);
        const allowances = new allowanceLedger_1.SqliteAllowanceLedger((0, path_1.join)(root, 'allowances.sqlite'), root);
        opened.push(allowances);
        const composition = createAccountCanaryComposition({ store, verifier, installProof: h => beta.accountInstallProof(h), participation, allowances, identities: config.identities, installs: config.installs });
        return { ...composition, close, ready: () => !closed && beta.ready() };
    }
    catch (error) {
        close();
        throw error;
    }
}
