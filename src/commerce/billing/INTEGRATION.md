# VERORY subscription integration — local preparation

This branch is based on draft PR 3 head `12d8e6f4bfc5527702b7ef4318fe05b04142279a`. It adds real Play Billing API adapters, a separate UI/client coordinator, an encrypted server purchase-token store, and optional authenticated HTTP hooks. It does not activate billing, configure prices, grant answer credits, change account/navigation files, or deploy anything. The existing commerce foundation remains disabled. No raw audio is involved.

The parent reported a read-only Console audit on 2026-10-04: VERORY has no subscription products/base plans; RTDN is disabled with no Pub/Sub topic; existing service accounts have no VERORY app permission; there is no confirmed matching Firebase/auth app. These are reported integration facts, not new checks performed in this worker's environment. None was changed here.

## Native handoff

`android/app/build.gradle` includes `com.android.billingclient:billing:9.1.0`. Its published AAR manifest contains `com.android.vending.BILLING` and the billing-service query. Billing 9.1.0 is the version currently shown by the [official integration guide](https://developer.android.com/google/play/billing/integrate) and [release notes](https://developer.android.com/google/play/billing/release-notes).

The parent must add **one line** inside `PackageList(this).packages.apply` in `MainApplication.kt`:

```kotlin
add(PlayBillingPackage())
```

The worker intentionally did not edit this shared registration file. No namespace, signer, version code, DB version or model/prompt configuration was changed. The parent owns the final Kotlin/Gradle build and registration; downloading dependencies does not prove an installed store checkout works.

## Account/client handoff

Construct `SubscriptionClient(accountClient, androidBillingStore())` after the native module is registered. `BillingAccountClient` requires:

- `sessionKey(): string | null`: changes for login, logout, account switch and session replacement. This is only an in-memory concurrency key, not authorization evidence.
- `request<T>(path, body?)`: the real account transport must attach authenticated account credentials **and** the existing licensed-install credential, use HTTPS outside local development, bound request/response sizes and timeouts, and sanitize errors. Preserve installation/Play Integrity checks and provider-independent rate/concurrency limits. Header naming is owned by the account worker; this module does not redefine that contract.

Mount `<SubscriptionSection client={client} accountSessionKey={currentSessionKey} />` in the account worker's chosen settings/account surface. Pass `null` for the client if native billing/server configuration is unavailable; that displays an honest unavailable state. Clear/remove the client on account logout or switching. Clearing calls native cancellation immediately; its atomic generation fences checkout preparation and queued details callbacks. Once Play checkout has launched, store UI can still complete for the original binding; account UI must avoid changing identity during active checkout, fence delayed results, and offer restore after returning. It never transfers ownership to a new account. Foreground and store-purchase events requery/restore. Store callbacks cannot grant credits; token verification and a subsequent server status read determine displayed eligibility. Delayed account responses are fenced, duplicate tokens are deduplicated, and changed prices/offers require redisplay before checkout.

The card displays Play's localized price and billing period, renewal/cancellation wording, pending/grace/hold/paused/expiry state, restore/status and Google Play subscription management. It promises no unapproved answer allowance. Its style is deliberately small so the parent can place it in the existing account surface.

## Server handoff

Exported optional mounting hook: `createBillingRouteHandler({ authenticateAccount, authorizeInstallAndQuota, subscriptions? })`. It handles only:

| Route | Body | Result |
| --- | --- | --- |
| `GET /api/v1/billing/status` | none | `BillingStatus` with configuration, server-issued account binding and queried subscriptions |
| `POST /api/v1/billing/verify` | exactly `{ purchaseToken: string }` | verified `SubscriptionView`; no raw receipt/token in response |

`authorizeInstallAndQuota(req)` must validate the existing install authorization and enforce limits before provider work. It returns `false` when denied or `{ release(): void }` for an admitted request; the route releases that concurrency admission in `finally`, including provider/auth/body failures. `authenticateAccount(req)` must resolve a current verified server session, returning `{ account: BillingAccountState, obfuscatedAccountId: string }`, never trusting request-body account IDs or a local profile. `BillingAccountState` keeps the existing account/session shape with a provider-neutral identity. The real account service must verify its actual provider (including email/password); never relabel a password identity as Google. The older commerce foundation is Google-only and requires a coordinated identity/projection adapter before paid work. `obfuscatedAccountId` is a **stable server-issued opaque identifier**, 16–64 URL-safe characters, consistent across sessions/devices for that account. Do not use email or an install/local-profile identifier. Account binding creation and persisted mapping are owned by the account service; this worker creates no credential or identity project.

`SubscriptionService` additionally requires a real `revalidate(principal)` hook before/after asynchronous work and a **trusted synchronous idempotent `reconcileVerifiedEntitlement(principal, snapshot): undefined` hook**. The hook must enforce current account/session authority and publish server entitlement under the approved benefit/period policy, including revoking/withholding eligibility for pending/hold/paused/expired/unknown states. It runs for every verified state, so a later denial cannot leave an earlier paid entitlement active. It must not interpret a Play callback as a credit grant. Publication runs inside the source store’s `BEGIN IMMEDIATE` ticket guard. Every integration path must lock source store → commerce store, publish the local projection synchronously, check current session/expiry inside that publication, and return exactly `undefined`. No Promise, network request, or `await` is permitted. Async functions are rejected at construction and Promise/non-undefined returns are rejected at runtime; an ordinary function that starts async side effects would violate this trusted contract. The existing asynchronous commerce refresh cannot be passed directly: an approved synchronous verified-snapshot ingestion adapter is required. The two databases do not form a crash-atomic transaction; publication must be idempotent and recoverable. No no-op reconciliation hook may be installed in production. Wire account logout/revocation to `SubscriptionService.invalidateAccount(accountId)` synchronously to fence pending verification; revoke actual account sessions separately. If commerce entitlements/credits are later linked, invalidate those account projections too and refresh authoritative subscription state before admitting paid work.

The verification sequence is: authenticate → invalidate previous verification for this purchase → Google query → validate allowed plan/account/state/expiry → revalidate session → durably bind encrypted token/snapshot → trusted delivery → revalidate → server acknowledgement → revalidate. Delivery failure withholds acknowledgement and successful status. Ack failure retains durable pending metadata and is retried after a new Google query during status/restore. Delivery must be idempotent because restore/renewal/reconciliation may repeat it. A unique provider-period grant policy belongs in the existing durable commerce repository, not this client or purchase callback; it is intentionally not invented here.

`GooglePlayPublisher(getAccessToken, 'com.justspeak.app')` accepts a provider-issued OAuth access-token function. The required scope is [`https://www.googleapis.com/auth/androidpublisher`](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2/get); this differs from Play Integrity's scope. The package is fixed in the server API path, not asserted by a client or echoed in the subscriptionsv2 response. Product/base-plan, external account binding, state and expiry are checked from Google's response. Acknowledgement uses the [server acknowledge endpoint](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptions/acknowledge). Adapter HTTP errors are sanitized and requests have a timeout/body bound; no token-bearing URLs/provider responses are logged.

`SqliteSubscriptionStore('/approved/new/directory/subscriptions.sqlite', '/approved/new/directory', encryptionKey)` requires a stable **approved 32-byte Buffer**, supplied by server secret management. It uses AES-256-GCM with account/ref authenticated data, a SHA-256 non-secret purchase reference, SQLite FULL/WAL transactions and cross-connection revision fences. Exact separate schema validation rejects learning/beta/commerce DBs, symlinks and hardlinked files/sidecars. Keep the new directory protected and use one host/local disk; backups, key rotation, historical receipt retention/account deletion policy, and multi-server coordination require operational implementation before sale. Never generate/configure the encryption key during this task. Tests use fixed, visibly fake fixture keys only.

Non-secret policy loader: `subscriptionPolicyFromEnv(env)` reads `VERORY_PLAY_SUBSCRIPTION_PRODUCTS_JSON` as an array of `{ productId, basePlanId }`, with missing configuration producing an empty array/unavailable status. `VERORY_PLAY_ALLOW_TEST_PURCHASES` is explicitly `0`/`1` (default false). No production IDs, price or answer allowance are supplied here. Only after product/pricing approval and provider/delivery readiness should the parent instantiate/mount the enabled service. With no service, authenticated status returns `{ available:false, obfuscatedAccountId:null, products:[], subscriptions:[] }`; verify returns `BILLING_UNAVAILABLE`.

## Scope and readiness blockers

This minimal flow supports one ordinary auto-renewing base plan per configured product, without trials/discount offers, prepaid plans, installments, multi-item subscriptions or replacement tokens. Unsupported plans fail closed. Linked tokens are deliberately rejected until atomic revocation/reconciliation is added, as required by the [official security guidance](https://developer.android.com/google/play/billing/security). No upgrade/downgrade flow is offered. Play-center out-of-app resubscription uses a distinct expired-account association contract and is explicitly unsupported/fail-closed until implemented and verified; do not claim that restoration scenario works. Native launch also excludes installments and rechecks a single infinite recurring phase plus displayed amount, currency and period.

Active, canceled-but-unexpired and grace can be eligible; pending, hold, paused, expired, revoked and unknown cannot. Provider failure never falls back to cached eligibility. Status requeries server-known tokens, including subscriptions missing from the device inventory. Without RTDN, a stored snapshot alone is not sufficient permission for any future AI dispatch. Old tokens beyond Google's query lifetime currently fail closed; historical token retirement/support policy must be implemented before a long-running production service. The store currently caps bound purchases at eight per account to bound reconciliation work; old-purchase archival/retention must be resolved before sale. No RTDN endpoint is exposed without a verified notification-authentication contract.

Before a real purchase can be claimed ready, the parent must complete:

1. Register and compile the native package in the final billing-capable AAB; inspect the merged permission and install via the licensed Play test channel.
2. Confirm/create the matching account provider/app and stable binding mapping under explicit authorization; verify real account sessions and revocation independently.
3. Obtain action-time approval for Android Publisher API/service access, VERORY app permission and persistent encryption-key configuration. No other app's service account may be silently reused or re-scoped.
4. Approve/configure actual Play subscription/base-plan/region pricing, the benefit/period policy and verified total-cost gates. The historical KRW 12,900 / 60-answer idea remains provisional, not configured or promised.
5. Wire real server auth/install/quota hooks and approved idempotent delivery, plus lifecycle reconciliation/retention and acknowledgement recovery when the app is closed. Configure authenticated RTDN or a durable server reconciliation job under separate authorization; no polling automation or cloud deployment was created here.
6. Run licensed test purchases/restore on the next approved test artifact, including interruption, pending completion, acknowledgement retry, cross-account theft, expiry/hold/refund/revocation and DB/audio preservation. No live purchase or paid API/device store checkout was performed by this worker.

Current v23 remains the existing Internal Testing version without these account/subscription changes. Local code/tests are preparation evidence, not real purchase acceptance.

## Local verification (2026-10-04)

- TypeScript compile: passed.
- Full offline Jest: **94 suites / 1,111 passed / 2 online-only skipped**. This adds 89 tests to the reported PR 3 baseline. Test providers/transports/keys are visibly fake; the default Jest external-network guard remains in force.
- Covered server/query authority, account theft, allowed products/plans, purchase lifecycle states and expiry, encrypted token close/reopen, foreign DB/hardlink protection, cross-connection/out-of-order verification, multi-purchase status races, revoked/expired sessions, trusted delivery failure, acknowledgement retry, restore duplicates, changed offers/prices, logout during checkout, and HTTP auth/body/error/concurrency release boundaries.
- `git diff --check`: passed.
- `expo install --check`: online attempt blocked by HTTP proxy Forbidden. Offline advisory check reports dependencies up to date; it explicitly warns that offline validation is unreliable. No dependency upgrade was applied.
- `expo-doctor`: 18/21. Expo schema and React Native Directory checks failed due network access/DNS; the existing native/app-config synchronization advisory remains. No prebuild/config synchronization was applied.
- Published Billing 9.1.0 AAR manifest inspected: billing permission present. No full Android SDK/Gradle build, signed AAB, licensed device/store checkout, real account sign-in, live purchase, provider OAuth call, cloud deployment, credentials/configuration mutation or merge occurred. A narrowly scoped draft GitHub handoff is separately authorized after review. Final native compile/registration is delegated to the parent integration.

Independent reviewer reproduced and checked fixes for asynchronous stale entitlement publication, installment checkout mismatch, refreshed price/phase checks and cancellation generation. The final reviewed contract is provider-neutral and preserves mandatory server revalidation; paid-commerce projection remains a separate approved integration gate.
