"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareStagingStoreDirectory = void 0;
exports.createStagingFreeOnlyServer = createStagingFreeOnlyServer;
exports.readStagingFreeOnlyConfig = readStagingFreeOnlyConfig;
exports.prepareAccountTestStoreDirectory = prepareAccountTestStoreDirectory;
exports.openStagingFreeOnlyRuntime = openStagingFreeOnlyRuntime;
const fs_1 = require("fs");
const path_1 = require("path");
const betaStore_1 = require("../betaStore");
const betaConfig_1 = require("../betaConfig");
const gatewayServer_1 = require("../gatewayServer");
const playIntegrity_1 = require("../playIntegrity");
const firebaseTokenVerifier_1 = require("./firebaseTokenVerifier");
const sqliteAccountStore_1 = require("./sqliteAccountStore");
const accountSessionService_1 = require("./accountSessionService");
const accountServiceParticipation_1 = require("./accountServiceParticipation");
const allowanceLedger_1 = require("../billing/allowanceLedger");
const accountGatewayComposition_1 = require("./accountGatewayComposition");
const routes = {
    '/health': ['GET'], '/readiness': ['GET'],
    '/api/v1/play-bootstrap/challenge': ['POST'], '/api/v1/play-bootstrap/verify': ['POST'],
    '/api/v1/account/challenge': ['POST'], '/api/v1/account/session': ['POST'], '/api/v1/account/status': ['POST'], '/api/v1/account/logout': ['POST'],
    '/api/v1/account/service/status': ['GET'], '/api/v1/account/service/consent': ['POST'], '/api/v1/account/service/age': ['POST'],
    '/api/v1/billing/status': ['GET'], '/api/v1/billing/allowance': ['GET'], '/api/v1/billing/verify': ['POST'],
};
/** Separate staging listener only. Keep original install/rate/concurrency
 * admission; expose no AI, learning collection, activation/admin or RTDN route.
 * No Publisher/results/key/retention lifecycle is mounted here. */
function createStagingFreeOnlyServer(deps) {
    if (!(0, betaConfig_1.validSafetyConfig)(deps.safety) || !deps.store.ready() || !deps.playIntegrityVerifier)
        throw Error('STAGING_NOT_READY');
    const server = (0, gatewayServer_1.createGatewayServer)({ upstreamMode: 'mock', store: deps.store, safety: deps.safety, playIntegrityVerifier: deps.playIntegrityVerifier, onLog: deps.onLog,
        ...(0, accountGatewayComposition_1.createAccountGatewayComposition)({ ...deps, candidatePolicyId: accountGatewayComposition_1.CANDIDATE_ACCOUNT_POLICY_ID }) });
    for (const event of ['request', 'checkContinue']) {
        const original = server.listeners(event);
        server.removeAllListeners(event);
        server.on(event, (req, res) => {
            const methods = Object.prototype.hasOwnProperty.call(routes, req.url ?? '') ? routes[req.url] : undefined;
            const ready = deps.isReady?.() ?? true;
            if (!methods || !methods.includes(req.method ?? '') || (!ready && req.url !== '/health')) {
                const status = !methods ? 404 : !methods.includes(req.method ?? '') ? 405 : 503;
                res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close', 'X-Content-Type-Options': 'nosniff' });
                res.once('finish', () => { if (!req.complete)
                    req.destroy(); });
                res.end(JSON.stringify({ error_code: status === 503 ? 'SERVICE_NOT_READY' : 'NOT_FOUND' }));
                return;
            }
            for (const listener of original)
                listener.call(server, req, res);
        });
    }
    return server;
}
/** Public config validation only; never loads credential bytes or creates files.
 * Fixed staging paths prevent accidental selection of existing LIVE databases.
 * Explicit test-policy opt-in records staging authorization, not product launch. */
function readStagingFreeOnlyConfig(env) {
    const root = '/var/data/verory-staging';
    if (env.VERORY_STAGING_FREE_ONLY_AUTHORIZED !== '1' || env.BETA_ENV !== 'test' || env.OPENAI_UPSTREAM_MODE !== 'mock' || env.OPENAI_LIVE_AUTHORIZED !== '0'
        || env.OPENAI_API_KEY !== undefined || env.FIREBASE_AUTH_EMULATOR_HOST !== undefined || env.FIREBASE_PROJECT_ID !== 'verory'
        || env.VERORY_ACCOUNT_AUTH_ENABLED !== '1' || env.VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED !== '1' || env.BETA_BIND_HOST !== '0.0.0.0'
        || env.BETA_PERSISTENT_ROOT !== '/var/data' || env.VERORY_ACCOUNT_PERSISTENT_ROOT !== root
        || env.BETA_STORE_PATH !== (0, path_1.join)(root, 'gateway.sqlite').replace(/\\/g, '/') || env.VERORY_ACCOUNT_STORE_PATH !== (0, path_1.join)(root, 'accounts.sqlite').replace(/\\/g, '/')
        || !/^\/etc\/secrets\/[A-Za-z0-9._-]+$/.test(env.GOOGLE_APPLICATION_CREDENTIALS ?? '') || env.GOOGLE_APPLICATION_CREDENTIALS.includes('..')
        || !env.GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON)
        throw Error('STAGING_CONFIGURATION_INVALID');
    const safety = (0, betaConfig_1.safetyConfigFromEnv)({ ...env }, 'mock'), port = Number(env.PORT ?? 10000);
    if (!safety || !Number.isInteger(port) || port < 1 || port > 65535)
        throw Error('STAGING_CONFIGURATION_INVALID');
    return { root, safety, port, host: '0.0.0.0' };
}
/** Creates only a dedicated staging child; never repairs/replaces an existing
 * directory, database or ACL. Direct helper is cross-platform testable; real
 * runtime below rejects Windows before directory/credential operations. */
function prepareAccountTestStoreDirectory(mountRoot, leaf) {
    if (!['verory-staging', 'verory-account-canary', 'verory-account-verification'].includes(leaf))
        throw Error('STAGING_STORAGE_INVALID');
    const mount = (0, path_1.resolve)(mountRoot), root = (0, path_1.join)(mount, leaf);
    if (mount === (0, path_1.parse)(mount).root || (0, fs_1.realpathSync)(mount) !== mount || !(0, fs_1.lstatSync)(mount).isDirectory())
        throw Error('STAGING_STORAGE_INVALID');
    try {
        (0, fs_1.mkdirSync)(root, { mode: 0o700 });
    }
    catch (error) {
        if (error.code !== 'EEXIST')
            throw error;
    }
    const privateEntry = (path, directory) => {
        const stat = (0, fs_1.lstatSync)(path);
        if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1)
            || (process.platform !== 'win32' && ((stat.mode & 0o777) !== (directory ? 0o700 : 0o600) || (typeof process.getuid === 'function' && stat.uid !== process.getuid()))))
            throw Error('STAGING_STORAGE_INVALID');
    };
    if ((0, fs_1.realpathSync)(root) !== root)
        throw Error('STAGING_STORAGE_INVALID');
    privateEntry(root, true);
    for (const name of [...(leaf !== 'verory-account-canary' ? ['gateway.sqlite'] : []), 'accounts.sqlite', 'account-service.sqlite', 'allowances.sqlite', ...(leaf === 'verory-account-verification' ? ['subscriptions.sqlite', 'account-ai.sqlite', 'account-deletions.sqlite'] : [])]) {
        const file = (0, path_1.join)(root, name);
        try {
            const fd = (0, fs_1.openSync)(file, fs_1.constants.O_CREAT | fs_1.constants.O_EXCL | fs_1.constants.O_WRONLY | fs_1.constants.O_NOFOLLOW, 0o600);
            (0, fs_1.closeSync)(fd);
        }
        catch (error) {
            if (error.code !== 'EEXIST')
                throw error;
        }
        privateEntry(file, false);
        for (const suffix of ['-wal', '-shm', '-journal']) {
            try {
                privateEntry(file + suffix, false);
            }
            catch (error) {
                if (error.code !== 'ENOENT')
                    throw error;
            }
        }
    }
    return root;
}
const prepareStagingStoreDirectory = (mountRoot) => prepareAccountTestStoreDirectory(mountRoot, 'verory-staging');
exports.prepareStagingStoreDirectory = prepareStagingStoreDirectory;
function openStagingFreeOnlyRuntime(env) {
    if (process.platform === 'win32')
        throw Error('STAGING_PLATFORM_UNSUPPORTED');
    const config = readStagingFreeOnlyConfig(env), verify = (0, firebaseTokenVerifier_1.firebaseTokenVerifierFromEnv)(env), integrity = (0, playIntegrity_1.playIntegrityVerifierFromEnv)({ ...env });
    if (!verify || !integrity)
        throw Error('STAGING_AUTH_CONFIGURATION_INVALID');
    (0, fs_1.accessSync)(env.GOOGLE_APPLICATION_CREDENTIALS, fs_1.constants.R_OK);
    process.umask(0o077);
    (0, exports.prepareStagingStoreDirectory)('/var/data');
    const opened = [];
    let closed = false;
    const close = () => { if (closed)
        return; closed = true; for (const store of opened.reverse())
        store.close(); };
    try {
        const beta = new betaStore_1.BetaStore(config.safety.storePath);
        opened.push(beta);
        const accounts = new sqliteAccountStore_1.SqliteAccountStore(env.VERORY_ACCOUNT_STORE_PATH, config.root);
        opened.push(accounts);
        const participation = new accountServiceParticipation_1.SqliteAccountServiceParticipation((0, path_1.join)(config.root, 'account-service.sqlite'), config.root);
        opened.push(participation);
        const allowances = new allowanceLedger_1.SqliteAllowanceLedger((0, path_1.join)(config.root, 'allowances.sqlite'), config.root);
        opened.push(allowances);
        const service = new accountSessionService_1.AccountSessionService(accounts, verify, header => beta.accountInstallProof(header));
        const server = createStagingFreeOnlyServer({ store: beta, safety: config.safety, accounts: service, participation, allowances, playIntegrityVerifier: integrity,
            isReady: () => !closed && beta.ready() });
        return { server, close, port: config.port, host: config.host };
    }
    catch (error) {
        close();
        throw error;
    }
}
