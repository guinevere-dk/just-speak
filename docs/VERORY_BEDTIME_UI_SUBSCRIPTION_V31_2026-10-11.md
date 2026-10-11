# VERORY account UI and subscription regression v31 — 2026-10-11

Verified application source: `d016d0fb0446f471f14c8ddaf11e88a0e3fa863a` (main implementation `26632bbaef33c55aa87dab8305df7bc932cf6cc8`). Local branch: `codex/account-subscription-integration`. Debug build: **31 / `1.0.0-beta.5-dev.ui.1`**. This report's later documentation commit is separate from the source used for the APK and Gateway artifact.

The owner deferred existing-server ADC/Secret Files confirmation until tomorrow and authorized independent account UI spacing work and synthetic subscription regression during the six-hour sleep window. The requested window is 2026-10-11 14:23:29–20:23:29 UTC, or Oct 11 23:23–Oct 12 05:23 Korea time. The parent owns that window's follow-up and explicitly allowed this worker to finish early after the bounded authorized work. Verification/evidence was completed at **15:21:48 UTC / Oct 12 00:21:48 KST**; this is approximately 58 minutes of the requested window, not six hours of monitoring.

## Changes

Account verification, recovery/error and initial loading pages now use the shared bounded scroll layout, with 16/24 logical-pixel horizontal gutters and a 560 logical-pixel focus column. Loading has a readable progress message. The existing app root owns safe-area and keyboard insets; the state wrapper does not add a second inset. Normal learning screens and footer tabs are unchanged.

Email login/signup/reset/reauth forms use one modal safe root and a bounded scroll column. Inputs have 16-point text, a 50-point minimum height, padding and keyboard Next/Done behavior. Errors and progress wrap and expose accessibility announcements. Closing or hardware Back clears form inputs and hides late replies; the progress copy explains that closing does not cancel an already-started auth request. A synchronous lock prevents repeated submissions before repaint, and account-generation/unmount guards suppress stale messages. No real sign-in, signup, verification mail or logout was performed during this work.

Server-connection consent/retry actions have immediate duplicate-action locks, loading/error feedback and a 48-point checkbox target. Subscription actions use existing shared buttons/theme, a shorter wrapping management label, and explicit pending/hold/paused/unconfirmed/error guidance. Restoring remains available while a server-known subscription is pending or inactive; no device purchase display grants allowance. The app's default account endpoint remains absent and checkout remains off.

The subscription client had an actual local concurrency bug: a stalled operation for account A could block account B, and A's late completion/failure could unlock or erase B's state. Operation tickets now carry the account session and generation. Clearing an account retires its lock, old callbacks cannot publish or erase new state, and only the ticket that owns the lock may release it. Same-account actions remain serialized. Store callbacks during checkout coalesce into a subsequent server reconciliation; cancellation/offline results fail closed.

The v30 automatic first guest ownership flow, account-isolated learning registry, Google session, local recordings, no-backup behavior, AI-free reading/speaking practice, models/prompts and Play Integrity admission policy were not changed. The proposed free first/monthly 3 and paid total 33 including free allocation remain candidate product settings, not finalized commercial configuration. No additional payment or unlimited fallback was introduced.

## Local validation

| Check | Result |
| --- | --- |
| TypeScript | PASS |
| Complete offline Jest | **131 suites / 1,594 PASS / 2 intentional online-only skips / 0 FAIL** |
| Android offline build | PASS; final bundle rerun uses `EXPO_NO_DOTENV=1`, `EXPO_OFFLINE=1`, `EXPO_NO_TELEMETRY=1` |
| Expo offline dependency check | PASS, dependencies up to date; offline validation has the tool's reliability limitation |
| Gateway package | PASS, 96 files, Node 24.15.0 / SQLite / manifest hashes and exact source SHA checked |
| Fresh Expo doctor | Not run: no local cached executable; no dependency download added. Prior native/config-sync warning remains unclosed |

New inert-component tests exercise one safe form root, bounded scroll layout, keyboard Next/Done, immediate repeated taps, hardware Back during pending work, account generation changes, unmount and fresh-password retry. Subscription client tests cover canceled checkout without verification/grant, offline withdrawal of cached display, repeated/queued callbacks, A/B stalled operations and late errors, and a recreated client restoring a server-known canceled subscription with empty device inventory. UI tests cover pending/hold/paused, active/canceled/grace, expired/revoked/unknown and unconfirmed states. Existing server tests in the full run cover verified ownership, session fences, renewals, duplicate/out-of-order notifications, refunds, expiry, initial/monthly grant boundaries and duplicate debits. These are local mocks/SQLite fixtures; they do not prove an actual Play purchase or notification delivery.

APK SHA-256: `0c9f4aa1d791d39f14318fe8a1e101baaf2ec5d2ccff96fd79d56c691c72c8d6`.

Debug certificate SHA-256: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. The owner-provided original Debug keystore was read directly for the build; no new signer, copy, grant or Play upload key was created.

Gateway artifact: `bc8292b7b39c123fb6a9bbf4f94f8905b0c5f7d3f5d523bddfaf5728f79660fb`, source `d016d0fb0446f471f14c8ddaf11e88a0e3fa863a`. It is local only.

## Flip5 and privacy

The same-signer v30→v31 in-place update succeeded. **Google session, first-install time, 7 note cards, 6 visible vocabulary rows and all four tabs were preserved after cold relaunch.** At 150% and 200% text scale, account text retained horizontal gutters (72 physical pixels on each side), logout remained accessible and four tabs remained present. The original 0.9 font scale was restored. The settings screen's native version text matches the installed `1.0.0-beta.5-dev.ui.1` metadata. These are public target/bounds and aggregate checks, not full visual/accessibility certification.

Results are recorded in [sanitized device evidence](../artifacts/verification-20261011/bedtime-ui-v31/flip5-v31-public-qa.json), [public native-version check](../artifacts/verification-20261011/bedtime-ui-v31/flip5-v31-version-qa.json), and the [overall summary](../artifacts/verification-20261011/bedtime-ui-subscription-v31-summary.json). QA uses only public target IDs/bounds and aggregate counts; raw UI XML and account identifiers remain in memory. Actual user screens are not captured. No note detail, audio, vocabulary content, logout or account selector is opened. Native logged-out forms/IME are intentionally not reached by logging out the existing Google session; mock handlers and the synthetic views cover those cases instead.

## Synthetic comparison deliverables

All six images explicitly say they are source-derived **synthetic layout diagrams, not device/browser screenshots**. Inert actual React component trees are compared against baseline `7b9a6cda2abba9f3ab7b187ac6de40fb51280f81`, then drawn with Pillow. No actual account, email, password, note or recording is used. Approximate layout is not proof of Android IME, scroll, accessibility or physical fold/window behavior.

- [320px account verification gutter](../artifacts/verification-20261011/bedtime-ui-v31/verification-320.png)
- [840px bounded email form](../artifacts/verification-20261011/bedtime-ui-v31/form-840.png)
- [320px, 200% text, synthetic keyboard](../artifacts/verification-20261011/bedtime-ui-v31/keyboard-320-scale2.png)
- [412px loading and close, 150% text](../artifacts/verification-20261011/bedtime-ui-v31/busy-412.png)
- [320px long account text/error, 200% text](../artifacts/verification-20261011/bedtime-ui-v31/error-320-scale2.png)
- [320px pending subscription, 150% text](../artifacts/verification-20261011/bedtime-ui-v31/subscription-pending-320.png)

Library saving is **blocked, not complete**. The current three unmodified Library helper scripts were refreshed into an ignored private scratch directory. One ordered six-image prepared-upload batch failed before preparation with `Library prepare_uploads is not available`; no Library IDs or successful creations were returned. The listed tool capability exists in this conversation, but the helper's hosted discovery did not expose it. No retry with a different connector, direct-action fallback, URL transfer or duplicate write was attempted. Library [SKILL.md](skill://plugin_connector_1p_1b8ff8edfc1481918b252c8277e23125/library/SKILL.md) requires its [prepared-upload instruction](skill://plugin_connector_1p_1b8ff8edfc1481918b252c8277e23125/library/references/prepared-uploads.md), which says: “Never switch a started helper write to a direct action.” The six local files and [ordered failure/hash evidence](../artifacts/verification-20261011/bedtime-ui-v31/library-save-summary.json) remain available for later authorized Library recovery.

## Five release stages and remaining gates

| Stage | State after this work |
| --- | --- |
| 1. Login/local records | Existing Google login and automatic local ownership retained; same-signer update preservation checked separately |
| 2. Server/allowance | Local candidate verified; actual existing-server ADC/Secret Files confirmation deferred until tomorrow |
| 3. Subscription | Client/server mock regression complete; actual test purchase, restore, RTDN renewal/cancel/expiry delivery unverified |
| 4. UI | Account spacing, forms, error/loading/Back/tap handling implemented; six synthetic comparisons; authenticated native checks in evidence; logged-out native IME/small-folded-window interaction remains unverified |
| 5. Play integration/private transition | Awaiting approved server credentials/strict Play proof and reviewed activation/release; not published |

The current release gate remains **2/5 (actual server connection waiting)**; independent stage3/4 local work advanced. Existing-server canary source/runtime/retention/deployment approval is still required as described in [the concrete approval guide](VERORY_EXISTING_GATEWAY_CANARY_APPROVAL_2026-10-11.md). No restricted account-delete/retention or Firebase access was retried. No new credentials, permissions, resources, LIVE configuration/deployment, remote push/merge, Play publication, real purchase, paid AI, private upload, data deletion/reset, backup or retention change occurred. LIVE remains the published telemetry source `2c7e5c970cdf95a587178ed988dee1d6b2ada609` on the existing service.
