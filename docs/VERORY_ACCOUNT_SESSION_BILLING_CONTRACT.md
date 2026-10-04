# VERORY account session and billing handoff

Prepared 2026-10-04. Client integration source, not a verified subscription or authenticated server grant. The currently live Internal Testing v23 remains separate.

`src/accounts/authProvider.ts` defines the real SDK provider contract:

```ts
interface AuthenticatedAccount {
  issuer: string;   // https://securetoken.google.com/<owner-selected project>
  subject: string;  // Firebase UID
  email: string | null; // display only
}
interface AuthProvider {
  configured(): Promise<boolean>;
  current(): Promise<AuthenticatedAccount | null>;
  signInEmail(email: string, password: string): Promise<AuthenticatedAccount>;
  signInGoogle(): Promise<AuthenticatedAccount>;
  signOut(): Promise<void>;
  getIdToken(forceRefresh?: boolean): Promise<string>;
  onAuthChanged(listener: (account: AuthenticatedAccount | null) => void): () => void;
}
```

The owner of the UI/session is `VaultAccountController`. Its ready state contains an immutable SDK account identity and a minted `VaultSession`; `controller.getIdToken(forceRefresh)` checks current issuer/UID before and after token refresh, suppresses stale results, and is unavailable in guest/loading/claim states. `VaultSession.assertActive`, `onInvalidate`, `request`, and `publish` support captured billing operations and cache invalidation. The client does not manufacture a server account ID, session ID, expiry, entitlement, grant or obfuscated account identifier from its local vault key.

The billing worker's accepted `{account: AccountState, obfuscatedAccountId: string}` must come from a trusted HTTPS server after verification of the SDK token and existing installation/Integrity controls. The server must derive the account/Play linkage, return a bounded revocable server session and an opaque obfuscated account ID, and verify them again on purchase/restore/status. Capture that server state plus the original local session at operation start; after every awaited purchase, verification, restore or status call, revalidate the same issuer/UID/session before applying results. Logout/switch clears in-memory account billing caches and aborts relevant requests; it does not cancel a Play subscription, delete a Firebase account or delete learning data.

The new `ServerAccountPrincipal` represents verified Firebase project issuer + UID with provider `'firebase'`, a random server account ID, bounded server session and server-created obfuscated binding. PR5's reviewed provider-neutral `BillingAccountState` accepts it structurally; its captured clone omits issuer, which revalidation accepts only while retaining the original verified issuer internally. A supplied wrong issuer rejects. PR3's older credit-foundation `AccountIdentity` remains Google-only and unwired; do not route email identity through it or infer complete billing activation. PR5 is a separate draft, not merged into this branch.

`ServerAccountClient` is an optional captured-session adapter. It requests a read-only installation revision challenge, exchanges a fresh SDK ID token using an exact nonce and expected revision, holds the opaque account bearer only in memory, and obtains fresh SDK tokens for status/revalidation. All account POSTs reject redirects; invalidation cancels pending work and sends bounded best-effort exact-nonce logout. The server combines current verified Play installation proof with Firebase verification, and rechecks both after every SDK wait. Durable cancellation tombstones and compare-and-swap admission prevent a late A request from replacing B. Protected billing handlers must capture the returned request authority, call `revalidate` after each await, and `dispose` in `finally`; it owns only request-local credentials, never a global result cache.

`GatewayTransport` still captures a session and lifecycle epoch per instance. Account learning requests remain fail-closed with `SERVICE_NOT_READY`: the new account exchange is not yet wired to AI grants, paid entitlement or the main app. No permissive override is supplied. Existing attestation, quota, expiry, revocation, result receipt ordering and frozen model/prompt behavior remain intact. Guest local practice remains available. The disabled candidate is **not releasable as complete login/subscription behavior** until configuration, combined billing and platform verification pass.

The parent reports dedicated Firebase project `verory` with Email/Password enabled. Android and server ADC configuration and Google remain gated, as recorded in [auth configuration gates](VERORY_AUTH_CONFIGURATION_GATES.md). Intended reviewer email is `test.dksoft@gmail.com`; support contact is `support.dksoft@gmail.com`. Actual account/grant and secure password entry remain uncreated/unverified. No credential, token or password value belongs in this handoff.

Provider deletion/disable/revocation denies subsequent server verification, including revalidation of an existing account session. Local claimed notes remain hidden and retained under the original issuer/UID; deleting an account does not erase them or synchronize them. A new account with the same email and a new UID cannot recover or merge that old vault. An explicit deletion flow must coordinate provider identity, server grant/session revocation, the separately consented local-data choice and Play subscription lifecycle. Login/logout alone performs none of those deletion/cancellation actions, and purchases must never rebind by matching email.
