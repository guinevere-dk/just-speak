import { AccountSessionService } from './accountSessionService';
import { firebaseTokenVerifierFromEnv } from './firebaseTokenVerifier';
import { SqliteAccountStore } from './sqliteAccountStore';
import { BetaStore } from '../betaStore';

/** Explicit, optional deployment configuration only. No default project,
 * credential loader, directory creation or storage fallback. ADC is owned by
 * approved runtime provisioning, never copied from Play/provider credentials. */
export function accountRuntimeFromEnv(env: Readonly<Record<string, string | undefined>>, installStore: BetaStore | undefined) {
  const verifier = firebaseTokenVerifierFromEnv(env);
  if (!verifier) return undefined;
  if (!installStore || !env.VERORY_ACCOUNT_STORE_PATH || !env.VERORY_ACCOUNT_PERSISTENT_ROOT)
    throw Error('ACCOUNT_CONFIGURATION_INCOMPLETE');
  // Node's Windows file modes do not prove NTFS ACL privacy. Direct store use
  // supports synthetic cross-platform tests; account deployment is POSIX-only.
  if (process.platform === 'win32') throw Error('ACCOUNT_PLATFORM_UNSUPPORTED');
  const store = new SqliteAccountStore(env.VERORY_ACCOUNT_STORE_PATH, env.VERORY_ACCOUNT_PERSISTENT_ROOT);
  store.purge();
  return { service: new AccountSessionService(store, verifier, header => installStore.accountInstallProof(header)),
    purge: () => store.purge(),
    close: () => store.close() };
}
