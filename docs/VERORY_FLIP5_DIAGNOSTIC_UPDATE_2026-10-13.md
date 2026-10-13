# Corrected metadata APK: one approved update and one aggregate

Source `8abcf66ec9363ee730b97a713d0ba1e100b10591`, branch `codex/offline-metadata-diagnostics`. Full offline validation: all143 listed suites / 1669 PASS / 2 intentional skips / 0 FAIL; TypeScript and Debug APK build PASS. Previous native diagnostic2 + stat-policy9 checks remain applicable to unchanged source. No manifest, normal app entry, auth/provider or server changes were added; recording roots, DB8, all-local aggregate units and no-voice-content boundary are unchanged.

The parent explicitly authorized this one corrected same-signer update and one offline aggregate under the user's accepted missing pre-install baseline. Preflight verified the approved Flip5 SM-F731N/API36, appId10351, original first-install timestamp, existing v32 APK hash94597ed…, installed/candidate Debug certificate fac61745…, and identical requested permissions. One `adb install -r` returned Success/exit0. No uninstall/reset/grant flags were used.

Corrected candidate: `.local-beta/offline-metadata-diagnostics/8abcf66ec9363ee730b97a713d0ba1e100b10591/VERORY_8abcf66_metadata_debug.apk`, 60,621,579 bytes, SHA-256 `13880ecfc6e188f83a2c0de19ef1a086df9e91f12d5619cc237aab84f10a58f2`. Version remains32 / 1.0.0-beta.5-dev.canary.1. The actual installed public base APK was read and its hash exactly matched the corrected candidate, so same-version numbering does not obscure which implementation is installed. appId and firstInstallTime2026-09-18 14:50:41 remain unchanged; lastUpdateTime device2026-10-13 20:49:34.

The app cold-started the login-before metadata screen in610ms. Initial UI ID/button state was verified before one inspect tap. The aggregate succeeded and displayed:

| Unit | Observed |
|---|---:|
| Profiles owning notes / profile-family groups | 1 / 7 |
| Note rows / submitted answer rows | 7 / 7 |
| SQL vocabulary aggregate | 18 |
| Referenced assets / confirmed referenced files | 21 / 0 |
| Missing references / unsafe references | 0 / 21 |
| Confirmed reference sum / maximum | 0 / 0 bytes |
| Regular files in allowed recording folders | 30 |
| Folder file sum | 9,850,755 bytes |
| Folder maximum file | 2,185,178 bytes |
| Folder missing / unsafe | 0 / 0 |

The folder values are below the temporary audio caps (12,582,912 total bytes, 8,388,608 per file, 1,024 files). **Actual transfer fit remains UNVERIFIED:** all21 references are unsafe, so reference0 bytes means zero confirmed bytes, not empty audio. Folder files include possible orphans and have not been mapped to the21 references. Logical JSON size, durability, account authorization and restorability were not tested. SQL18 is a different aggregation/filter/normalization unit from earlier visible6; no vocabulary growth/preservation conclusion is inferred.

There was no explicit OS/permission denial or native failure code from this successful aggregate. Unsafe URI/root/link/owner/duplicate/dangling-reference categories are not distinguished by the current success payload. Their cause remains unresolved; no raw URI/path observations, alternate roots, further aggregate, code change or second update were attempted. The old asymmetric explicit storage alias normalization is a source-level candidate for review, not an observed cause.

UI XML evidence records the initial screen and actual result. One optional screenshot attempt failed PNG signature validation (`UI_CAPTURE_FAILED_STOP`); no valid screenshot was saved, raw cause is unknown, and it was not retried. No further device command was performed afterward.

No normal app continuation, login/token refresh request, new credential, backup/export/restore, data movement/deletion, voice-content read/hash/playback, paid AI/payment, external cache diagnostic execution, push/merge/Play/LIVE change was performed. No packet-level network trace was collected. Package continuity and a successful readonly aggregate do not prove every pre-update row/audio byte is identical because the pre-install aggregate baseline is unavailable. Release gate remains2/5.

[Actual update and aggregate evidence](../artifacts/verification-20261013/flip5-diagnostic-update/summary.json), [complete suite coverage](../artifacts/verification-20261013/flip5-diagnostic-update/full-suite-coverage.json), [source-only failure investigation](VERORY_METADATA_SAFE_DIAGNOSTICS_2026-10-13.md).
