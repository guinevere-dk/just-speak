"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = require("fs");
const publicLiveBoundary_1 = require("./publicLiveBoundary");
const path_1 = require("path");
const gatewayServer_1 = require("./gatewayServer");
const betaConfig_1 = require("./betaConfig");
const betaStore_1 = require("./betaStore");
const gracefulShutdown_1 = require("./gracefulShutdown");
const playIntegrity_1 = require("./playIntegrity");
const accountRuntime_1 = require("./accounts/accountRuntime");
const accountCanaryRuntime_1 = require("./accounts/accountCanaryRuntime");
// Deliberately no dotenv/benchmark credential loader. Mock never reads a provider key.
const requestedMode = process.env.OPENAI_UPSTREAM_MODE || (process.env.BETA_ENV === 'production' ? '' : 'mock');
if (requestedMode === 'live')
    (0, publicLiveBoundary_1.assertPublicLiveBlocked)();
if (!['mock', 'live'].includes(requestedMode) || (process.env.BETA_ENV === 'production' && requestedMode !== 'live')) {
    console.error('Gateway configuration invalid');
    process.exitCode = 1;
}
else {
    const mode = requestedMode;
    const safety = (0, betaConfig_1.safetyConfigFromEnv)(process.env, mode);
    const port = Number(process.env.PORT || 3000);
    let store;
    try {
        if (safety) {
            const path = (0, path_1.resolve)(safety.storePath);
            (0, fs_1.mkdirSync)((0, path_1.dirname)(path), { recursive: true, mode: 0o700 });
            store = new betaStore_1.BetaStore(path, undefined, Number(process.env.BETA_EVAL_RETENTION_DAYS || 180));
        }
    }
    catch {
        console.error('Beta store unavailable; AI routes disabled');
    }
    let accounts;
    let canary, canaryFailed = false;
    try {
        canary = (0, accountCanaryRuntime_1.accountCanaryRuntimeFromEnv)(process.env, store, safety);
        if (!canary)
            accounts = (0, accountRuntime_1.accountRuntimeFromEnv)(process.env, store);
    }
    catch {
        canaryFailed = process.env.VERORY_ACCOUNT_CANARY_ENABLED !== undefined && process.env.VERORY_ACCOUNT_CANARY_ENABLED !== '0';
        console.error('Account authority unavailable; account routes disabled');
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535 || canaryFailed) {
        accounts?.close();
        canary?.close();
        store?.close();
        console.error('Gateway configuration unavailable');
        process.exitCode = 1;
    }
    else {
        const host = process.env.BETA_BIND_HOST || '127.0.0.1';
        const server = (0, gatewayServer_1.createGatewayServer)({ upstreamMode: mode, safety, store,
            appLinkFingerprints: process.env.ANDROID_APP_LINK_SHA256?.split(',').map((value) => value.trim()),
            playIntegrityVerifier: (0, playIntegrity_1.playIntegrityVerifierFromEnv)(process.env),
            ...(canary ?? { accountSessions: accounts?.service }), readinessCheck: canary?.ready,
            openAiKey: mode === 'live' ? process.env.OPENAI_API_KEY : undefined,
            isLiveCallAuthorized: mode === 'live' && process.env.OPENAI_LIVE_AUTHORIZED === '1' });
        server.listen(port, host, () => console.log(JSON.stringify({ event: 'gateway_listening', host, port, mode })));
        store?.participation.purge();
        store?.quality.purge();
        const retentionTimer = setInterval(() => { try {
            store?.participation.purge();
            store?.quality.purge();
            accounts?.purge();
        }
        catch {
            console.error('Retention cleanup failed');
        } }, 3600000);
        retentionTimer.unref();
        server.once('close', () => clearInterval(retentionTimer));
        const stores = { close: () => { accounts?.close(); canary?.close(); store?.close(); } };
        const shutdown = (0, gracefulShutdown_1.createGatewayShutdown)(server, stores);
        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
        server.on('error', () => { console.error('Gateway listener unavailable'); stores.close(); process.exitCode = 1; });
    }
}
