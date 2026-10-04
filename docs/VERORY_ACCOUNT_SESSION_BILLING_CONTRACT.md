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

PR3's `AccountIdentity.provider` currently accepts only `'google'`. Firebase email/password identities require a coordinated server identity contract that represents the authenticated Firebase project/UID regardless of upstream email/Google provider. This account integration does not edit the billing-specific contract or pretend an email sign-in is Google OAuth. The billing integration owner must resolve that typed contract before activation.

`GatewayTransport` captures a session and lifecycle epoch per instance. Account learning requests remain fail-closed with `SERVICE_NOT_READY` because the existing gateway authenticates installation `jmb_` credentials and has no verified Firebase account-to-grant exchange. No permissive override is supplied. That server integration must retain attestation, quota, expiry, revocation, existing result receipt ordering and frozen model/prompt behavior. Guest local practice remains available. Candidate source supports real SDK sign-in and device-local viewing but is **not releasable as complete login/subscription behavior** until the server exchange, real provider/product configuration and platform verification pass.

No VERORY Firebase project or Google client configuration exists in this checkout. Requirements and owner action gates are listed in [auth configuration gates](VERORY_AUTH_CONFIGURATION_GATES.md). Intended reviewer email is `test.dksoft@gmail.com`; support contact is `support.dksoft@gmail.com`. Actual account/grant and secure password entry remain uncreated/unverified. No credential, token or password value belongs in this handoff.
