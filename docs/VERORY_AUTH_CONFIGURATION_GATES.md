# VERORY Firebase authentication configuration gates

Prepared 2026-10-04. This is implementation/configuration evidence, not proof of a working Firebase project, reviewer account, or uploaded Internal Testing release. Version 23 is the existing live Internal Testing build and does not acquire these changes automatically.

The client uses normal Firebase Authentication SDK email/password sign-in and Google Credential Manager followed by Firebase `GoogleAuthProvider`. It contains no special reviewer identity, local password database, REST password implementation, anonymous/custom/master-token login, or provider emulator fallback. `AuthenticatedAccount.issuer` is `https://securetoken.google.com/<Firebase project ID>` and `subject` is the SDK Firebase UID; `email` is display-only. Local account ownership remains device-only and is not cloud note/audio synchronization.

## Current gate state

The parent provider worker now reports the dedicated public project **`verory`**, Spark plan, with Email/Password enabled and passwordless email disabled. Google, Firestore, Storage and Analytics were not configured. Public provider page: https://console.firebase.google.com/project/verory/authentication/providers. This is parent-supplied Console evidence; no Firebase Authentication or real-user operation was performed here. Android registration and external client configuration are now verified as described below; reviewer access and runtime server ADC remain separate gates. `AccountAuth.configured()` returns false unless the owner explicitly supplies both `verory_auth_enabled` (boolean true) and `verory_auth_project_id` (string) plus Firebase Android resources whose project ID matches exactly. Missing configuration initializes no named SDK app and makes no auth network request. Google additionally needs `verory_google_auth_enabled` true and a valid `default_web_client_id`. Neither readiness boolean is provided in this change. These configuration flags are release/configuration gates, not authentication or server authorization.

The source registers the native module in the existing React package and removes Firebase's merged `FirebaseInitProvider` with `tools:node="remove"` so generated resources cannot automatically initialize a default SDK app while explicit gates are disabled; this module initializes its named app itself. The disabled integration debug build now verifies Kotlin compilation and removal of this provider from the packaged manifest; provider/device E2E remains unverified. Account UI must remain unavailable until vault, note/audio/history, cache, transport and lifecycle isolation pass native/device verification too. Firebase readiness alone cannot activate account isolation.

## Owner configuration and verification

### External Android client config (2026-10-04 follow-up)

The registered Android client is `com.justspeak.app`, app ID
`1:14422954741:android:22bd27e05c1055b2076bbc`, project `verory` / `14422954741`.
Its official CLI config was recovered using an existing authorized account and
is stored outside the Git worktree. No client API key is committed or logged.

Supply the optional Gradle property `-PveroryFirebaseConfigFile=<absolute-external-json-path>`.
`scripts/firebaseAndroidClientConfig.cjs` validates the exact project, number,
app ID and build package, rejects ambiguous clients/server secrets/unsafe paths,
and generates only the required Firebase Android resources under ignored
`android/app/build/generated/res/veroryFirebaseClient`. The mapping follows
[Firebase's documented manual XML resource generation](https://firebase.google.com/docs/android/google-services-plugin-and-file#values-in-the-xml-files).
No Google-services plugin, additional dependency or configuration file copy into
source is needed. An invalid supplied file rejects the build with a redacted error.
The declared generation task runs before resource builds and after `clean`.
It declares the helper, optional external JSON, package identity and generated
directory as inputs/outputs, performs validation on every invocation, and is
not remotely build-cacheable. Unchanged XML retains its timestamp for downstream
incremental resource reuse. Generated paths must remain under ignored Android
`build` directories; an unsupported relocated build path fails closed.
Omitting the property removes previous injected resource values on the next
resource build. Both native auth readiness booleans remain false even
with a valid config. Account vault and billing UI also remain disabled.

This replaces the earlier missing Android-registration/config gate only.
Server ADC, session/entitlement integration, reviewer access and approved
device/provider acceptance remain pending. Client config alone permits none
of those operations and does not enable authentication.

1. Use the owner-approved dedicated project `verory`. Existing unrelated projects must not be repurposed. Further project/user/client credential or security-setting operations still require the appropriate owner authorization.
2. Register or verify the Android application with exact application ID **`com.justspeak.app`**. Verify the current Play App Signing SHA-1/SHA-256 fingerprints in Play Console and register the relevant fingerprints with Firebase. An upload-key fingerprint is not a substitute for the installed Play app signing certificate. Register development certificate fingerprints only when that testing route is intended and approved.
3. Verify the enabled normal Email/Password provider against the release candidate. Google remains a separate future gate: verify authorized domains, support contact, app branding/consent screen, OAuth publishing/testing policy and owner-selected Firebase/API restrictions before enabling it. Configure Google's Web application OAuth client for Credential Manager `setServerClientId`; an Android OAuth client ID is not the server client ID.
4. Obtain the project-generated Android config for this application. Integrate its generated resources using the official Google services Gradle plugin or an equivalent verified resource generation process; this change deliberately adds neither a fake config nor a plugin configured against an unknown project. Expected Firebase resource values include `google_app_id`, `google_api_key`, `project_id` and `default_web_client_id`. The config/API key is project configuration, not a server administrator credential; apply the project's verified key restrictions. Never include a service-account private key in the app.
5. Supply explicit `verory_auth_project_id` matching `FirebaseOptions.projectId` and enable `verory_auth_enabled` only in the verified candidate. Enable the separate Google flag only after the Web client and signing fingerprints are verified. The module uses named SDK app `VERORY_ACCOUNT_AUTH` to keep account authentication separate from install/Play Integrity credentials.
6. The disabled server adapter now uses official Firebase Admin `verifyIdToken(token, true)` for the **same** project on each account request and revalidation. Provision approved runtime ADC outside the repository; its project-scoped principal needs `firebaseauth.users.get` to check revoked, disabled and deleted users. Signature verification with public certificates alone is insufficient. No account-creation, password-hash-reading, user-deletion, Firestore or Storage permission is required by this verifier. Deployment-specific ADC setup and permission verification remain an owner gate; no credentials or permissions were created here. Review [server account integration](VERORY_SERVER_ACCOUNT_INTEGRATION_REPORT.md), set the explicit disabled `.env.example` account configuration only after approval, and retain existing install/Play Integrity and quota controls.
7. Register the native module and verify actual SDK dependency resolution/Kotlin compilation in the authorized candidate build. Offline JS tests use a fake bridge and do not prove native compilation or provider E2E. Run real email + Google sign-in, relaunch/restore, explicit first-login claim/decline, logout while auth/token/AI requests are pending, account A/B separation, return to A, server revocation, and subscription purchase/restore in an approved Internal Testing install. Confirm all original DB8 learning rows/recording bytes remain preserved.

## Lifecycle contract and limits

The Firebase SDK owns auth persistence and token refresh; the adapter caches no token/password. UI password input is transient and must use `secureTextEntry`, be cleared after submit/cancel/unmount, and never enter logs, analytics, source files, prompts or persisted app state. This client offers sign-in for existing email accounts; account provisioning/password reset is an owner/provider management task until separately implemented.

The JS provider invalidates pending auth/current/token results on local logout and external account changes. Native logout clears Firebase auth, cancels the Google credential UI, and requests Credential Manager session cleanup. Firebase sign-in tasks cannot be cancelled; new native sign-ins remain blocked until an old task settles, and a late successful result is signed out without publishing an account. Native callbacks check both auth generation and current UID. Local vault/session/UI owners must immediately invalidate their own scopes before awaiting SDK cleanup. Logout does not cancel a subscription or delete any local account data.

`current()` requests a refreshed SDK ID token before returning a restored identity. The SDK refreshes expired tokens and rejects unavailable/rejected refresh operations. This is **not** an immediate revocation proof: the server must verify revoked/disabled sessions for each protected request. Local note isolation still depends on the scoped vault/session implementation and all native/UI selector paths being wired correctly.

Native errors and JS errors expose safe codes only. SDK exception messages, emails, passwords and tokens are not logged. Google cancellation is `AUTH_CANCELLED`; missing configuration is `AUTH_NOT_CONFIGURED` or `AUTH_GOOGLE_NOT_CONFIGURED`; overlapping requests are `AUTH_BUSY`; stale completion is `AUTH_SESSION_STALE`.

## Reviewer management

Requested reviewer email: **`test.dksoft@gmail.com`**. Support contact: **`support.dksoft@gmail.com`**. Neither address is a UID/grant bypass. A real reviewer account has not been created, authenticated or tested here. The owner must choose a replacement password and enter it only through the provider's secure interface. Use the ordinary Firebase account plus a server account-scoped grant and synthetic notes; expose no real user data. Play App Access instructions remain a draft with password/access placeholders until the real account works in the exact installed candidate. See [reviewer access draft](VERORY_PLAY_REVIEWER_ACCESS_DRAFT.md).

## SDK sources and offline evidence

Dependencies are pinned from official [Firebase Android setup](https://firebase.google.com/docs/auth/android/start), [Firebase email/password guide](https://firebase.google.com/docs/auth/android/password-auth), [Firebase Google sign-in guide](https://firebase.google.com/docs/auth/android/google-signin) and [Android Credential Manager API](https://developer.android.com/reference/androidx/credentials/CredentialManager): Firebase BoM **34.7.0**, resolved `firebase-auth` **24.0.1** compatible with the existing Kotlin compiler, Credential Manager **1.3.0**, Google ID **1.1.1**. See also [Firebase server ID-token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [server session/revocation management](https://firebase.google.com/docs/auth/admin/manage-sessions) and [Firebase API key guidance](https://firebase.google.com/docs/projects/api-keys).

`tests/accounts/authProvider.test.ts` exercises missing configuration with no native calls, strict identity validation, immutable issuer/UID with same-email separation, ordinary SDK forwarding, fresh token delegation, Google configuration rejection, concurrent sign-in, immediate logout notification, late success/failure rejection, external logout/switch invalidation, observer cleanup, and safe error redaction. All data and bridge responses are synthetic; no provider/network request is made.
