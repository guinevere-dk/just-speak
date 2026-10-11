# Google-ready development build 28 — 2026-10-11

Source: `a6c3b32ef312ddeea4b05748062b3ef33b610798`, branch `codex/account-subscription-integration`. Only the version identifiers changed from the approved Debug auth/vault implementation at `164db3a`; the owner-provided client configuration remains outside Git.

## Provided configuration

The human supplied the exact original `C:/Users/Guiny/Documents/ChatGPT/just-speak/google-services.json` and reported completing Firebase Console settings. The parent independently observed email/password enabled in the user's Console screenshot. This task read only that provided file, using existing file permissions, validated it, and copied it to `C:/Temp/verory-approved-google-v28/google-services.json`; the original fingerprint was unchanged. Raw config/API keys/OAuth client IDs were not printed, logged, committed or uploaded. No previous provider HTTP403 query, denied worktree access or alternate account/Console route was retried.

Validated matches: project `verory`, project number `14422954741`, package `com.justspeak.app`, Android app `1:14422954741:android:22bd27e05c1055b2076bbc`; one existing Web OAuth client in the matched Android configuration, with the expected project-number prefix; an Android OAuth mapping to the same package and original Debug SHA-1 `5e8f16062ea3cd2c4a0d547876baa6f38cabf625`. Native resources now enable Google through the already approved Debug-only opt-in. No key, OAuth client/grant, Firebase provider, IAM permission or Integrity policy was created or changed by this task.

## Build and preservation

Typecheck PASS; complete whole offline Jest `--maxWorkers=2`: 124 suites / 1,526 PASS / 2 intentional online skips / 0 failed / exit 0. `assembleDebug --offline` PASS in 1m20s using the existing approved Debug keystore. Dependencies unchanged; the last online Expo doctor remains 19/21, with the prior non-CNG warning and Expo/asset/sqlite patch differences documented in the v27 report. It was not rerun for this config-only follow-up.

APK `android/app/build/outputs/apk/debug/app-debug.apk`: **155,700,330 bytes**, SHA-256 **`3f7ed9edfa839fe61d30a039af329822b08cc0ea2f77445db8263613031227cf`**. `apksigner verify --print-certs` confirms the original Debug SHA-1 above and SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. Same-signer `adb install -r --no-streaming` succeeded on Flip5 `SM-F731N` / `R3CW70K1F9N`.

Actual native version: **28 / 1.0.0-beta.5-dev.auth.3**. appId `10351`, firstInstallTime `2026-09-18 14:50:41` preserved; lastUpdateTime `2026-10-11 19:17:11` in device time. Cold relaunch/native account-vault startup and four-tab preservation QA PASS. **7 notes / 6 visible vocabulary rows** retained; identifiers/private text stayed in memory and were not exported. Public login/signup/reset forms, enabled Google button and native version captured and visually inspected before any login attempt. Existing no-backup ownership metadata was reused; no guest/account claim, deletion/reset, recording playback/upload or private content inspection was performed.

## Official login entry and secure handoff

After verifying the public enabled Google button, the task initiated the official native Credential Manager request. Auto-select is explicitly false in `AccountAuthModule.kt`. The focused system component confirmed at `2026-10-11T10:21:27.031Z` was **`com.android.credentialmanager/com.android.credentialmanager.CredentialSelectorActivity`**. Only this system component was read after the button tap; no selector screenshot, account-list UI dump, identifier, password or token was read/captured/logged, and no account was selected by automation. No further device action occurred after leaving the official selector for the human.

The exact next step is: **on Flip5, select the intended Google account directly in the open official selection screen**. Credentials stay on the device. Actual Firebase sign-in success remains unconfirmed; this confirms configured SDK, enabled button and official UI entry only. Email signup, verification mail/link, password input/reset, Google account selection and account ownership connection remain explicit human actions. Existing controller logic invalidates the prior UI scope before sign-in, requires verified identity before ownership connection, offers explicit connect/separate decisions for guest records, and does not merge accounts by email or upload notes/audio.

App server account authority/service consent/allowance/billing/AI staging is still unconnected. `ACCOUNT_COMMERCE_ENABLED=false`; the UI explicitly says purchase/restore and account AI are awaiting connection. Google/Firebase authentication does not establish Gateway authorization or subscription entitlement. No actual purchase/paid AI, private upload, LIVE deploy/configuration, Play publication, remote push/merge or new credentials/permission expansion occurred.

## Evidence

Public images: `artifacts/verification-20261011/flip5-auth-v28-{settings-account,settings-version,login,signup,reset}.png`. Structured metadata and exact capture hashes: `artifacts/verification-20261011/google-ready-v28-summary.json`. No Google selector or authenticated-user screenshot is included. The earlier v26/v27 Library captures remain historical evidence and are not represented as v28.
