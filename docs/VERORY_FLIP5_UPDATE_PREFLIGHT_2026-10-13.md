# Flip5 update preflight stopped before install — 2026-10-13

**Follow-up clarification:** the retained evidence indicates cached diagnostic executable launch/loading refusal, not a demonstrated learning-DB access denial. Raw stderr was not preserved. [Exact command, known filenames, limits and source-only API review](VERORY_FLIP5_DIAGNOSTIC_REFUSAL_INVESTIGATION_2026-10-13.md).

The user authorized the same-signer development update and record-count/audio-size metadata check at2026-10-13 03:56 UTC. Backups/export/migration/deletion/authentication/new credentials/payment/AI/server changes remain excluded.

Approved desktop and Flip5 connection confirmed: SM-F731N, API36, exactly the expected device. Candidate dd11399/f83e5d3 APK SHA256 `52ada31fed55a6521640910ad35986920cac8e3190496780dc7f7d9935e43994` matches the frozen evidence. The actual installed static APK was read for its certificate only; no learning DB/audio/auth store was copied. Installed and candidate Debug certificate SHA256 are identical: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`.

Preflight installed version is31 / `1.0.0-beta.5-dev.ui.1`, firstInstallTime `2026-09-18 14:50:41`, lastUpdateTime `2026-10-12 00:15:24`, debuggable. Candidate32 would not be a downgrade. Android36 uses appId in dumpsys; this public parser difference was corrected without reading private fields.

## Actual blocker

No SQLite CLI is available on the phone. A temporary aggregate-only Java Dex used fixed learning tables with OPEN_READONLY/query_only and file stat, without Firebase/app UI/SDK/network calls. Its standalone app_process ended134 without an aggregate response. A native alternative used the existing bundled SQLite source, OPEN_READONLY/NOFOLLOW/query_only and fixed app paths under the same existing run-as app UID.

The native executable's launch was **refused by the device** (exit1, permission refusal detected). The failed step was:

`adb -s <approved Flip5> shell run-as com.justspeak.app <generated cache native aggregate helper> <expected app UID>`

This was an Android execution refusal, not an automatic approval-review rejection. Device work stopped immediately. No root, different identity, linker execution workaround, policy change, learning-DB copying or other data-access fallback was attempted after refusal.

## Outcome

**Install attempts0. The update was not performed.** Required pre-install counts and recording bytes remain unavailable, so no post-install count/firstInstallTime comparison or8MiB/12MiB fit claim is possible. The old7-note/6-vocabulary observations remain historical and are not substituted for current data.

Generated diagnostic code only remains in the app cache because all device activity stopped on refusal. It contains no user records, voice or credentials; no original data/cache reset or cleanup was performed. No app UI, login/Google selection, backup button, recording/playback, private upload, paid AI, credential creation, server change or remote publication was initiated. Release gate remains2/5.

The next step needs a reviewed app-contained read-only aggregate method or direct human aggregate confirmation within a revised explicit scope. The denied helper execution must not be retried or bypassed, and installation must not silently skip the pre-install requirements.

[Sanitized proof and boundary](../artifacts/verification-20261013/flip5-update-preflight-blocked/summary.json).
