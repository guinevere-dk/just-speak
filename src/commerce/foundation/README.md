# Commerce/account foundation — disabled and unwired

These modules are process-local domain models, not live login, billing, authorization or durable accounting. `COMMERCE_FOUNDATION_ENABLED` is always false. Nothing imports them from App, Gateway, BetaStore, QualityStore, Play Integrity or the learning pipeline. The only verifier implementation is a fake inside the test file. No product, price, included quota, OAuth credentials or provider rate is configured here.

Account identity, account sessions, local profiles, install attestation and store purchases are separate concepts. `planAccountLogout` describes effects only; it does not execute logout. It must never cancel a purchase, erase notes/audio/practice, delete an account or relabel a local profile. Account switching and shared-device workspace ownership remain open design decisions.

The entitlement projection accepts only the verifier's queried snapshot and checks purchase/account/package/product mapping. Pending, hold, paused, expired, revoked, unknown, stale or future-dated verification fails closed. Canceled-but-unexpired and grace retain model eligibility. A notification only requests requery; it cannot grant. Overlapping verification is fenced so late callbacks cannot replace newer results. Eligibility in this model is never permission to call AI.

The credit model separates reserved, committed, released and refunded jobs. The same account/job identity is immutable across amounts, inputs and periods. Final failure releases a reservation; explicit refund reverses a commit once. Terminal jobs never silently restart. This model is synchronous within one instance only: process restart loses jobs, and two instances cannot safely share allocations. It must not be shipped as durable billing.

Before integration:

- Choose and approve account provider/product policy. Verify signed ID tokens on the server; define session refresh, expiry and revocation. Client AccountState is not authentication evidence.
- Create a real server-side Play verifier with credentials managed separately. Validate package, allowed products and obfuscated account mapping, handle linked tokens, acknowledgement retry and reconciliation. Authenticate/deduplicate RTDN and query current provider state; never trust notification contents or client purchase claims.
- Persist allocations, purchase ownership, period grants and immutable job transitions in atomic transactions with unique constraints. Repeated renewal/restore cannot duplicate credits. Implement cross-process concurrency, restart recovery and expiry/refund policy. Store results or result receipts before credit commit; local completion acknowledgements alone are insufficient proof. Provider dispatch cost limits remain distinct from user credits.
- Define receipt/result retention without silently enabling quality collection. Separate purchase-token protection from non-secret purchase references; never log credentials or learning content.
- Add explicit server account authorization alongside existing safety limits. Preserve the frozen beta path, models/prompt, consent defaults, schema 8, local storage, original audio and AI-free practice. No existing routing or gate was changed here.
- Resolve account-switch/local-workspace ownership and trial linking before enabling account UI. Preserve IDs and files, avoid implicit sync/profile migrations, and keep local viewing/practice available offline and after logout/expiry.
- Implement restore, cancellation management, grace/hold/expiry/revocation, account deletion and support/refund flows. Deletion, subscription cancellation and device-data removal are separate operations.
- Test fake then licensed-store purchases, interrupted purchase/acknowledgement, duplicate/reordered notifications, account/token theft, multi-device restore, verified-result/credit consistency, persistence recovery and original DB/audio preservation. Real integration/device/legal readiness is not established by these tests.

Pricing remains unfinalized. Historical 12,900/120 values are not implemented promises; exact production-model cost and policy still require measurement/approval.
