# Approved development authentication and ownership — 2026-10-11

Implementation source: `164db3abb2a48d4a9a96fde8e3d3985601e076ad`, branch `codex/account-subscription-integration`. This follows the SDK auth/service/allowance implementation at `4252a050d2bcd0068b7a60523ff1bc6dc4ea563b` and its v26 handoff at `8a82a24`.

The human approved registering the installed Flip5 development signing certificate, using the existing Firebase Android app configuration, and enabling authentication/account ownership in a development build. Provider enablement was conditional on existing authorized access. New OAuth clients, keys, grants, permission expansion, staging credentials and LIVE deployment were excluded. The separately supplied original Debug keystore was read only for signing; it was not copied, changed or used as a Play upload key.

## Completed external configuration

- Firebase project `verory`, project number `14422954741`, existing Android app `1:14422954741:android:22bd27e05c1055b2076bbc`, package `com.justspeak.app`.
- Official existing Firebase CLI `apps:android:sha:create` succeeded for SHA-1 `5e8f16062ea3cd2c4a0d547876baa6f38cabf625` and SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. Created certificate resources ended in `sha/d0909c09ecc1d1fd` and `sha/9a60f42613f5b897`. No IAM/Integrity policy, OAuth-client or key creation operation was performed.
- The previously successful official SDK-config read was used to retrieve and strictly validate the existing project/package/app configuration. It is kept outside Git in `C:/Temp/verory-approved-auth-v27/google-services.json`; generated resources are confined to ignored Android build outputs. No raw configuration, API key or credential is included in evidence.
- The matched Android configuration still contains no existing Web OAuth client. The Google gate therefore remains closed. The global Web-client inventory is unknown; this is not a claim that the whole project has no Web client.

## Implemented activation boundary

`-PveroryDevelopmentAccountAuth=true` plus a validated external `-PveroryFirebaseConfigFile=...` enables only a Debug build. Config presence alone does not activate anything. Strict boolean native `AppBuildInfo` constants drive the development vault entry point. Native Firebase initialization also requires `BuildConfig.DEBUG`. The Gradle task graph rejects every Release task when the development opt-in is enabled; missing/invalid input fails before resource output. Default `ACCOUNT_VAULT_ENABLED` and `ACCOUNT_COMMERCE_ENABLED` remain false. Google additionally requires an already validated Web client; no client is created or inferred.

The SDK email signup/login/verification/reset and UID-preserving Google link logic is reused. Ownership initialization uses the existing separate no-backup metadata DB and marker, preserves learning DB8, and retains the downgrade guard. Google buttons explain pending configuration. Disabled commerce now explicitly explains that purchase/restore and account AI are awaiting connection instead of implying that login alone makes them usable. Local note reading/speaking practice remains free and does not use AI allowance.

## Verification

- Final typecheck: PASS.
- Debug config/strict native flag tests: 2 suites / 28 PASS with synthetic public config only.
- Initial whole `--runInBand`: 124 suites / 1,526 PASS / 2 intentional online-only skips / exit 0. After the final commerce copy change, two sequential whole attempts ended with Windows native exit `-1073740791` (`0xC0000409`) without a complete summary; they are not claimed as passes. Same final whole scope with `--maxWorkers=2`: **124 suites / 1,526 PASS / 2 skips / 0 failed / exit 0**. Exact native termination cause remains undiagnosed. No assertions or test scope were removed.
- Final Android `assembleDebug --offline`: PASS, 22 seconds. Explicit development flag with `assembleRelease --offline`: expected rejection `DEVELOPMENT_ACCOUNT_AUTH_REQUIRES_DEBUG_BUILD`, before tasks execute.
- Latest online Expo doctor: **19/21**, exit 1. Existing non-CNG native/app.json synchronization warning plus current patch recommendations: Expo 57.0.23 → ~57.0.27, expo-asset 57.0.17 → ~57.0.19, expo-sqlite 57.0.3 → ~57.0.4. Offline install check says up to date but explicitly warns that validation is unreliable offline; the online doctor is the current package evidence. No dependency/prebuild change was made.
- Gateway packaging: `92ffb5bd5aa2fe6b0e4a7f082dc1879946a884a4370202a8737885ee66886d3a`, 92 files, source `164db3a`. `node check.cjs`: `artifact_runtime_ok`, Node 24.15.0, in-memory SQLite only. No server was started or deployed.

## Device artifact and public evidence

Final APK: `android/app/build/outputs/apk/debug/app-debug.apk`, 157,808,661 bytes, SHA-256 `bfad8e38b99c2bab8f497f4324267ba0582e9c8be17f832b9c1cce8b34e869e2`. APK certificate was verified against the registered original Debug SHA-1/SHA-256 before `adb install -r --no-streaming`; update succeeded.

Flip5 `SM-F731N` / `R3CW70K1F9N`: installed **27 / 1.0.0-beta.5-dev.auth.2**; appId `10351`, firstInstallTime `2026-09-18 14:50:41` preserved. Dedicated registry DB and marker presence was checked without reading contents. Cold relaunch, four tabs, native version, public login/signup/reset forms and enabled native client configuration passed. **7 notes and 6 visible vocabulary rows** were counted in memory; no private text, record IDs, audio or DB contents were exported. Google remains disabled; empty form submissions remain disabled. No actual account was created or authenticated, mail sent, credential entered, recording played/uploaded, payment made or AI invoked. Device account-switch/link/verification and real server composition remain unverified.

Public screenshots (visually inspected): `artifacts/verification-20261011/flip5-auth-v27-{signup,login,reset,settings-account,settings-version,cold-relaunch}.png`. The adjacent `auth-approved-v27-summary.json` provides exact final capture hashes/device aggregate evidence.

The requested **v26** public screenshots were saved to Library, without new QA/upload content:

| Capture | Library file ID | File ID |
| --- | --- | --- |
| `flip5-auth-v26-signup.png` | `libfile_0152e0b9bf8081918d2e66ce12213d50` | `file_0000000006108206b55b7c45d6455cd5` |
| `flip5-auth-v26-settings-version.png` | `libfile_02ea460101548191a0a2d5e9c3550987` | `file_000000003200820989f48cefdf4bb7f8` |

Cloud saves are confirmed. Prepared uploads were unavailable before transfer; the documented ordered direct-create fallback saved both once. Windows xattr writeback was unsupported; complete returned metadata was retained as local ignored sidecars. No duplicate upload or new share grant was created.

## Exact remaining administrator/user actions

1. The prior `gcloud` bearer GETs to Identity Toolkit provider configuration returned **service HTTP 403**, proven by the recorded HTTP response handling. They were not approval-review denials. They were not retried, written through, or bypassed through Console/another account. New human approval does not establish service authority. The provider states are **unknown**; email/password and Google enablement are **not completed** by this task. An authorized project administrator must directly confirm Email/Password enabled and Google provider state.
2. If an existing Web OAuth client belongs to the approved project and is already configured for Google, provide the existing approved Android SDK configuration or public existing Web client ID/configuration for validation. Do not create a new OAuth client/key/grant under this approval. If enabling Google would create a client, stop for separate authorization. Google device login/account selection requires a secure user handoff.
3. Once email provider state is confirmed, the human can enter credentials directly on Flip5 to test signup, explicit verification mail, verification link/refresh, reset and login/logout. Do not send passwords or tokens in chat. The current SDK is available, but no claim of real provider/auth success is made.
4. Authenticated service-consent/allowance/billing/AI activation still requires an approved staging URL, existing approved verifier credential/authority, server store paths/keys/retention readiness and Publisher/RTDN/product configuration. No staging credential search or LIVE mounting was attempted. Candidate initial=first-month free 3 / later monthly free 3 / paid total 33 at nominal KRW12,900 remains a proposal; it does not add free 3 to paid 33 or charge local practice. Existing internal-beta guest 50 is preserved and is not the account product grant.

No remote push/merge, new Play publication, LIVE Gateway deployment/configuration, Play Integrity relaxation, actual purchase/paid AI/private audio upload/data deletion/reset or denied worktree/retention access retry was performed. The original Documents/ChatGPT checkout was preserved.
