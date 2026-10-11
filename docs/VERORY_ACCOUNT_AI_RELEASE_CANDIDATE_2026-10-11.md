# VERORY account AI and billing lifecycle candidate — 2026-10-11

Latest follow-up: [activation matrix, speaking preflight fix, preserved aggregate counts and current QA](VERORY_ACCOUNT_ACTIVATION_MATRIX_2026-10-11.md). This report retains the earlier f75d675 evidence and APK hash; use the follow-up JSON for the final rebuilt APK.

This continues local integration commit `9ff76e7` on `codex/account-subscription-integration`.
The earlier [integration report](VERORY_ACCOUNT_SUBSCRIPTION_INTEGRATION_2026-10-11.md) is a historical snapshot; this report supersedes its AI-dispatch, RTDN and candidate-device status.
No remote push/merge, Play publication, LIVE Gateway deployment/configuration, OAuth grant, new credential, actual payment or paid AI call was performed.

## Implemented behavior

- Native package metadata remains the single display authority. The local development candidate is **code 25 / `1.0.0-beta.5-dev.accounts.1`**, distinct from Play's code 24 / `play.12`. Source, Expo and Gradle fallbacks agree.
- A verified Firebase account exchange binds the originating local vault session to the Gateway transport. The binding lives above navigation, so leaving Settings does not silently disable it. Logout/session invalidation cancels requests and removes the binding. An old transport cannot become the next account's transport.
- Account AI requests use all existing installation/Play Integrity, participation, daily provider limits, rate and concurrency controls. Account headers without an explicitly mounted account handler return 503; they never fall back to installation beta authority. Existing beta traffic retains its prior behavior.
- The shipped product uses ASR + final answer-generation with one stable submission ID and allowance reservation for a successful new-answer AI feedback result. SQLite transactions admit the final available credit once. Stage claims are durable before provider dispatch, preventing duplicate calls after concurrent requests or a process failure. The unmounted generic factory also has a legacy recall-analysis branch, exercised only by synthetic tests; it is not connected to shipped practice screens or approved as a subscription benefit. Existing repeated reading/speaking practice remains local, free and non-AI.
- The original models, prompts and output validators remain in use. Result payloads are encrypted with AES-256-GCM in a separate `account-ai.sqlite`; neither request text nor audio is journaled. A validated final result is retained before an immutable allowance receipt is committed, then delivered only to its verified owner. A lost response can be recovered without another provider call or charge.
- Changed input, a second final-operation kind, another account or an unfinished job from a superseded session cannot recover/reuse a job. A committed receipt can be recovered by a fresh verified session of the same account. Recovery has an explicit TTL; expiry does not grant another call.
- Definite pre-dispatch safety denial or terminal invalid provider output releases the reservation exactly once and marks that job ID failed. Uncertain timeout/disconnection retains the pending reservation and never permits redispatch. There is no automatic additional payment or unlimited fallback.
- Auth/account rejection does not invalidate the independent installation credential. Account data is denied entry to installation-only beta research/quality endpoints. Guest quality collection remains unchanged; enabling account research capture needs an account-scoped collection design and approval.
- Allowance schema v2 adds purchase/order revocation tombstones. Only an exact owned v1 ledger upgrades transactionally; balances and receipts survive. Foreign, altered or learning databases are rejected before mutation. None of the user's learning databases are opened or migrated by this ledger.
- RTDN push verifies Google's OIDC signature through the official SDK and checks exact audience, expected service-account email, verified email, issuer and expiry before parsing a bounded body. The configured Pub/Sub subscription and app package must match.
- Duplicate/out-of-order subscription notifications requery `subscriptionsv2.get`; notification type/time/message ID never grant credits. A background worker cannot claim an unbound purchase or fabricate a signed-in user. It withholds existing paid authority while querying and publishes only fresh provider evidence. The next authenticated account request reconciles a successful renewal once.
- Full subscription void/refund notifications are confirmed using the read-only, paginated Voided Purchases API. A revocation tombstone targets the hash of purchase reference and successful order; an old-order refund cannot permanently revoke a newer renewal. Pending refund review, one-time products and quantity-partial refunds remain unsupported and require manual handling; the code never approves/declines refunds or cancels a subscription.

## Candidate allowance policy; not a final product approval

Initial free 3 equals the first monthly free 3; later free periods supply 3. Paid periods supply **33 total**, including free usage during the qualifying current free period. Proposed price is KRW 12,900/month; the checkout uses actual configured Play product/offer pricing, with no default SKU or fabricated price.

The product usage unit is successful **new-answer AI feedback**. Earlier inference that recall analysis belongs to the 33-use product was incorrect and is withdrawn. Legacy/generic analysis contracts do not imply product activation. Practice AI remains absent; stored-note review, reading and repeated speaking have no extra allowance debit.

The candidate free period uses the account's UTC enrollment anniversary, clamping short months and returning to the original day afterward. No carryover. An upgrade after 2 free uses leaves 31/33. A real successful renewal supplies a fresh 33 once; grace extensions, restore, expiry changes and duplicate notifications do not. Resubscription after a new free period also deducts its already-used free credits. A timestamp tie between old and new paid periods chooses the currently eligible period.

Outstanding uncertain jobs block upgrade. An expired paid period cannot add free credits in an overlapping free anniversary window; free access returns at the next eligible boundary. UTC anniversary vs Korea calendar month, that expiry behavior, failed-job retry UX and supported replacement/resubscription cases need a final product decision.

## Activation and external approval requirements

The local candidate deliberately retains `ACCOUNT_VAULT_ENABLED=false`, `ACCOUNT_COMMERCE_ENABLED=false` and native auth gates. `runGateway.ts` does not mount billing, allowance AI or RTDN handlers. Shipping code/compiling factories is not a LIVE rollout or proof of an actual authenticated purchase.

| Required item | Concrete setup to review before activation |
|---|---|
| Firebase Android | Owner-approved existing `verory` project config for `com.justspeak.app`, with actual intended signing fingerprints, provided externally via `-PveroryFirebaseConfigFile=...`. No config or secret is copied to Git. Validate email/password provider and a synthetic test account in that project. |
| Firebase server | Same project ID and approved runtime ADC; `verifyIdToken(..., true)` needs `firebaseauth.users.get` for revoked/disabled/deleted-user checks. `VERORY_ACCOUNT_AUTH_ENABLED=1` and optional Google provider gate need a separate rollout approval. Existing access has not been enlarged. |
| Google sign-in | Approved Web client/provider/consent configuration and signing identities. Creation of a new OAuth client/grant or consent change is an approval boundary; Google sign-in remains gated. |
| Play product | Approve product ID, one auto-renewing monthly base-plan ID, localized KRW price and allowance semantics; configure `VERORY_PLAY_SUBSCRIPTION_PRODUCTS_JSON`. `VERORY_PLAY_ALLOW_TEST_PURCHASES=1` belongs only in an approved license-test environment. No product/price was created or changed. |
| Publisher authority | Separately approved `https://www.googleapis.com/auth/androidpublisher` credentials. Official Play setup lists financial-data access and Manage orders/subscriptions; scope them to this app and review their broader refund/cancellation capability. The implementation calls get/acknowledge/list-voided only. Existing Play Integrity authority must not be implicitly reused or expanded. [Official setup](https://developers.google.com/android-publisher/getting_started). |
| RTDN | Approved topic plus authenticated push subscription, exact HTTPS endpoint/audience and push service-account email. Grant Play's notification publisher identity `google-play-developer-notifications@system.gserviceaccount.com` topic-level publish only. Pub/Sub's service agent needs `iam.serviceAccounts.getOpenIdToken` (or the documented Token Creator role) scoped to the push auth service account; the operator configuring it needs `iam.serviceAccounts.actAs`. Do not grant broad project administration. [Play RTDN setup](https://developer.android.com/google/play/billing/getting-ready), [push authentication](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions). |
| Persistent stores | Approved single-host disk/ACL, backups and encryption-key provisioning for subscription tokens and account AI results. Explicit result-retention duration, physical cleanup policy and key rotation require approval; the candidate only enforces recovery TTL and does not delete stored results automatically. No production key has been generated. |
| Runtime composition | Connect verified `AccountSessionService`, `SqliteSubscriptionStore`, `SqliteAllowanceLedger`, explicit `SqliteAccountAiResults` and `refreshAccountAllowance` to the optional factories in a separately approved staging environment. Mount the RTDN handler with dedicated OIDC auth. Test mock composition first; no hidden env flag activates these handlers. |
| Operations | Reconcile uncertain provider dispatches using trusted provider evidence; no automatic refund/redispatch timer. Add dead-letter/manual handling for unsupported refund-review notices and verify RTDN retry delivery, backup restore, key rotation and crash recovery on the target Linux host. |
| Privacy/release | Account creation stays unavailable pending verified in-app/web deletion-request paths and retention disclosures. Earlier denied deletion/retention access was not retried. Account research/quality collection remains unavailable until it has account ownership fences. Linked replacement tokens, Play-center out-of-app resubscribe, prepaid/installments and offers are deliberately rejected pending atomic ownership reconciliation. |

Any new credential, permission expansion, OAuth grant, external setup, deployment or Play publication needs the owner's concrete approval. These are remaining external/launch blockers, not evidence that the local implementation failed.

## Verification and device evidence

Final counts, APK hash, signing certificate, package metadata and screenshot paths are recorded in [the verification JSON](../artifacts/verification-20261011/account-ai-candidate-summary.json).

| Check | Verified outcome |
|---|---|
| Final whole offline Jest run | **121 suites / 1489 passed / 2 intentional online-only skips / 0 failures** |
| Additional paid HTTP/lifecycle composition after the whole run | Account AI suite **12/12 passed**, including the added real HTTP + verified Publisher ledger + background hold/renewal test; no production code changed afterward |
| TypeScript | PASS, including the additional composition test |
| Gateway packager | PASS, 90 files; final content-addressed artifact is rebuilt against the resulting local commit |
| Final Android APK | `assembleDebug --offline` PASS; embedded Hermes bundle; no Metro dependency |
| Expo dependency check | Up to date, with offline validation reliability warning |
| Expo doctor | 20/21; known native/non-CNG app.json synchronization warning |
| Flip5 install | Same signer; `adb install -r` Success; code 25 / dev.accounts.1; first installation time remains `2026-09-18 14:50:41` |
| Version display | PASS; [native version/name screenshot](../artifacts/verification-20261011/flip5-candidate-v25-settings-version.png) |
| Account/subscription display | [Gated preparation screen](../artifacts/verification-20261011/flip5-candidate-v25-settings-account.png); actual login/checkout remains unverified |
| Four tab taps | Process survival only; no private contents inspected, no claim of full notes/vocabulary acceptance |
| Cold relaunch | PASS; fresh PID, MainActivity foreground and [speaking screen rendered](../artifacts/verification-20261011/flip5-candidate-v25-cold-relaunch.png) |

APK SHA-256: `0f9c79c0fa541d449ddfe51174991a6554a479e8770aaf42894ef028fbf22888`. Public Debug signer SHA-256: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`.
The device still shows the existing installation beta allowance (50); it has not been silently converted to the candidate account 3/33 policy. The prior 7-note/6-vocabulary counts were not reverified or exported.

The tests use synthetic Firebase/Publisher/OIDC seams, localhost HTTP and real temporary SQLite stores. No actual Firebase login, Google purchase, authenticated Google RTDN, paid AI, or private voice upload occurs. The default Jest network guard denies external fetch; logs labelled `live` are local fixture telemetry.

Meaningful coverage includes final-credit competition across independent processes/connections and actual HTTP requests; duplicate stage admission; ASR/final one-credit flow; lost-response recovery across reopen; encrypted result and wrong-key recovery; logout and A/B scope; stale/offline verification; invalid output vs uncertain timeout; retained-result commit failure; free month boundaries; upgrade/resubscribe non-stacking; exact v1 migration vs foreign schema; renewal/cancel/grace/hold/pause/expiry/revocation; duplicate/reordered notifications; paginated full refund confirmation; old-order refund vs newer benefit; OIDC rejection and aborted background publication.

The same-signer update uses only the directly authorized existing Debug key, not the Play upload key. It is a local development APK. `adb install -r` preserves installed application data; no uninstall, downgrade, database reset, recording operation or personal-data extraction is permitted. Preserved first-install timestamp/UID and UI navigation are evidence of an update, not a byte-for-byte audit of personal notes/audio/vocabulary.

## Official protocol references

- [RTDN schemas](https://developer.android.com/google/play/billing/rtdn-reference): wake-ups require authoritative state queries; refund-review notification is not a completed refund.
- [Voided Purchases list](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.voidedpurchases/list): read-only paginated lookup, 30-day window and per-order renewal identity.
- [Billing integration](https://developer.android.com/google/play/billing/integrate): current official example uses Billing 9.1.0, server verification and acknowledgement; renewals are not initial acknowledgements.
