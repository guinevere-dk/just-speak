# VERORY local server account connection — 2026-10-11

Implementation commit: `1fce6c35ccd1f4389b07bffaedc226e0bb09d3bb`, branch `codex/account-subscription-integration`. This completes local code and synthetic integration; actual staging activation remains blocked on owner-confirmed existing targets/settings. [Exact screen paths, non-secret inputs and approval boundaries](VERORY_ACCOUNT_SERVER_CONNECTION_GUIDE_2026-10-11.md).

## Result

The client can exchange a verified SDK account against an explicitly supplied server, request versioned service consent, then display the durable server allowance. Repeated callbacks coalesce; expiry, interrupted responses, offline retry and account invalidation clear stale authority. Network/body/SDK waits are bounded. Account AI routing captures that server's immutable origin; global LIVE configuration cannot silently receive staging account headers.

The explicit server composition reuses the existing Firebase revocation verifier, installation admission, account sessions, participation store, subscription verifier and allowance ledger. A free-only configuration can omit Publisher entirely; purchasing fails closed. Previously paid records remain withheld if Publisher becomes unavailable. Optional encrypted receipts enable only new-answer AI dispatch; generic practice-analysis is blocked. No runtime mount, live configuration, credentials, model/prompt or native installation was changed.

An explicit staging endpoint factory obtains strict native Integrity proof into memory only. It rejects the known LIVE origin, never reads/writes its persistent credential, and performs no setup-time calls. The server retains revoked installation identity across fresh bootstrap. The candidate policy is first-period free3 and subsequent monthly free3, or paid total33 including spent free usage; no duplicate initial grant or paid bonus free3. KRW12,900 and UTC enrollment-anniversary semantics remain decisions before real activation.

## Verified evidence

- `npm run typecheck`: exit0, PASS.
- `npm test -- --maxWorkers=2`: 126 suites PASS; 1,555 tests PASS, 2 intentional online-only skips, 0 failures, exit0; 33.389s.
- `npm run gateway:build`: exit0, 93 payload files; source revision matches implementation commit. Artifact `a7449f6cb9ed95b8fc463bb0d2062f0140217bbdbda108139ce903acb42d92c6` under `dist/beta-gateway/`. No listener or deployment started.
- Real localhost HTTP, temporary synthetic SQLite, synthetic SDK/Publisher seams and mock upstream cover free/paid boundaries, idempotent grants/debits, restore/renewal, unavailable Publisher, consent interruption, email verification, account switching, storage reopen, expired sessions, offline/stalled responses, late completion, immutable routing and local-practice policy. The full suite also covers existing cancellation/expiry/RTDN and installation revocation behavior.
- [Sanitized evidence JSON](../artifacts/verification-20261011/account-server-connection-summary.json). Detailed local logs are `scratch/account-server-typecheck-final.log`, `scratch/account-server-full-final.log` and `scratch/account-server-package.json`; they are not committed deployment inputs.

## Actual connection blockers

1. Resolved at 12:00 UTC: the parent task used the previously approved **귀니비어's workspace** (`tea-dapqba8473hc73bt7u30`) for read-only service inventory including previews. Only LIVE was returned; no separate staging was found in that workspace list. Other workspaces are not covered. Repeated workspace-selection approval is unnecessary. [Minimum staging approval proposal](VERORY_FREE_ONLY_STAGING_APPROVAL_2026-10-11.md).
2. Existing non-LIVE HTTPS staging origin/service and approved verifier ADC/secret-file presence/path are unconfirmed. The known LIVE `srv-dapr62s9v7es739l8ejg` is excluded. No secrets should be supplied in chat.
3. Publisher app-scoped authorization, exact product/base-plan IDs/status/price, existing authenticated RTDN resources, separately approved storage keys and retention decisions remain unconfirmed. Free-only staging validation can proceed without Publisher once authentication/install/storage are approved; paid operation cannot.
4. Direct Debug Flip5 installation is not verified to satisfy strict Play-recognized/LICENSED/signer requirements. An approved installation path is necessary before actual staging E2E; security requirements are unchanged.

The app currently receives no `serverEndpoint`; checkout remains off. Flip5 remains the previously verified v30/dev.auth.5 with 7 visible note cards and 6 vocabulary rows; that earlier evidence is not a claim that this new server connection was device-tested. No new UI capture or APK was produced for this server-only connection task. No actual Firebase/staging/purchase/paid-AI E2E has been run. Original data, previous access denials, account-delete/retention restrictions and LIVE monitoring remain preserved. No push, merge, Play publication, new authentication/grants or external resource changes were performed.
