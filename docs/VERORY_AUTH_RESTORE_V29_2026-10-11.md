# Verified Google session restoration — build 29

Implementation `ba41d530405fbda46cf72a661240a7220728b882`, branch `codex/account-subscription-integration`.

After the human selected their Google account, v28 displayed the guest ownership decision with 8 learning-record units. That state requires a successful Firebase SDK account, verified email and forced current-token validation. No account identifier/email/token/password was output or captured. No ownership choice was made.

The first v28 authenticated cold restart displayed the fixed storage-open error. Inspection found initial SDK identity events can supersede the startup restore; its normal `VAULT_SESSION_STALE` rejection was being caught as a fatal boundary initialization failure. `restoreInitialAccountState` now ignores only that typed cancellation while the controller owns the newer generation. Storage/auth failures and untyped errors still propagate; learning access stays revoked until the current generation verifies authority. A composed synthetic initial-user-event regression proves the newer connection decision without guest claim, sign-out or learning/audio changes; three rejection regressions preserve fail-closed behavior.

Final typecheck PASS; whole offline Jest 124 suites / 1,530 PASS / 2 online-only skips / 0 failure / exit 0. Offline Android build PASS in 61s. Same approved Debug certificate verified, `adb install -r --no-streaming` succeeded. APK 155,701,174 bytes; SHA-256 `0f96a05732e8f9438ca6878ea5028c1a2a3eb2c1ec5d08bac46483fc160ebdb7`. Candidate is **29 / 1.0.0-beta.5-dev.auth.4**; original Firebase configuration/auth credentials and storage were retained.

v29 post-update cold startup restored authenticated/verified state and the 8-record decision. A separate `am force-stop` + `am start -W` cold restart then reconfirmed the same state at **2026-10-11T10:42:07.597Z**: fixed initialization error absent, no auth error, both connect/separate options visible. No new account selection, credentials, sign-out, connection/separation/cancel choice, private screenshot, AI/payment or private upload was performed. Shell, ADB and app restoration were successful. An earlier transient exec transport interruption recovered; it was not an access-policy denial.

The screen's 8 is `question_learning_records` plus notes having no learning record. Earlier preservation QA counted 7 visible note-family cards and 6 visible vocabulary rows, a different measure. No per-record/private content query was used to attribute the difference. Vocabulary is not counted by the 8-unit query.

Next explicit human decision:

- **Connect to this account** binds the existing guest profile's local notes, recordings and vocabulary to the selected account, leaving files on-device. A new empty guest profile is created; logout later hides that account's records and the same account restores them on this device.
- **Keep in guest** preserves the existing guest profile and creates a separate empty account profile. It does not import the guest records.
- **Cancel** would log out; it was not selected.

Firebase authentication/session restoration is verified. Gateway account authority, service participation, subscription and AI staging remain unconnected/disabled. No previous provider403 query, new key/OAuth/grant/permission, LIVE/Play/push, deletion/reset or denied-access retry occurred. Existing models/prompts/Integrity policy remain unchanged.

Sanitized observed status: `artifacts/verification-20261011/auth-session-v29-summary.json`. There are no authenticated-user or account-picker screenshots.
