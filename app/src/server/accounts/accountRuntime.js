"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.accountRuntimeFromEnv = accountRuntimeFromEnv;
const accountSessionService_1 = require("./accountSessionService");
const firebaseTokenVerifier_1 = require("./firebaseTokenVerifier");
const sqliteAccountStore_1 = require("./sqliteAccountStore");
/** Explicit, optional deployment configuration only. No default project,
 * credential loader, directory creation or storage fallback. ADC is owned by
 * approved runtime provisioning, never copied from Play/provider credentials. */
function accountRuntimeFromEnv(env, installStore) {
    const verifier = (0, firebaseTokenVerifier_1.firebaseTokenVerifierFromEnv)(env);
    if (!verifier)
        return undefined;
    if (!installStore || !env.VERORY_ACCOUNT_STORE_PATH || !env.VERORY_ACCOUNT_PERSISTENT_ROOT)
        throw Error('ACCOUNT_CONFIGURATION_INCOMPLETE');
    // Node's Windows file modes do not prove NTFS ACL privacy. Direct store use
    // supports synthetic cross-platform tests; account deployment is POSIX-only.
    if (process.platform === 'win32')
        throw Error('ACCOUNT_PLATFORM_UNSUPPORTED');
    const store = new sqliteAccountStore_1.SqliteAccountStore(env.VERORY_ACCOUNT_STORE_PATH, env.VERORY_ACCOUNT_PERSISTENT_ROOT);
    store.purge();
    return { service: new accountSessionService_1.AccountSessionService(store, verifier, header => installStore.accountInstallProof(header)),
        purge: () => store.purge(),
        close: () => store.close() };
}
