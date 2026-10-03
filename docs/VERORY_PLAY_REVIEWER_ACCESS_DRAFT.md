# VERORY Play reviewer access — draft only

2026-10-03. This is an English instruction template and implementation handoff. No reviewer account, password or server grant has been created or verified. Do not paste placeholders into a Play submission or assert that access works.

## Account management recommendation

Use a dedicated owner-managed Firebase email/password account through the same authentication and app UI as any other user. The parent supplied intended reviewer email `test.dksoft@gmail.com`; that does not establish an existing or working account. App support contact is `support.dksoft@gmail.com`. The owner sets a new password securely in the provider/app to replace the previously chat-exposed password, then enters the current secret directly in Play Console; do not ask for it in chat, preserve it in repository files, print it in logs or reuse any chat password. No special email matching, reviewer client flag, anonymous login, master token or authentication bypass.

Use an ordinary server account-scoped grant tied to the verified project/UID, with explicit allowed features, validity, revocation, limits and audit metadata. Price/quota/grant amount/expiration are configuration decisions for later authorization, not invented values. Grant admission uses the same server authorization and durable reservation/result/commit/recovery behavior as normal app access; preserve install attestation, existing quota, expiry, revocation, concurrency, consent and provider safety gates. Do not enable the currently disabled commerce repository as a side effect of writing instructions.

Synthetic notes only; no owner's or user's records, recordings or evaluation cases. Seed synthetic notes into the reviewer's current device vault using a later authorized server-distributed, account-scoped onboarding dataset or generate them through verified normal app use. Local notes do not sync: an owner device's preloaded notes will not appear on a reviewer's fresh installation. The exact fresh-install population method must be implemented and verified before instructions claim examples are available. Every account must use the same supported app behavior; account-specific access/data is handled through normal server grants and onboarding, never a hardcoded reviewer shortcut.

Manage the account and grant in the provider/admin tools through owner-approved operations. Check access before each review; keep it working through the review period under the approved validity policy. Revoke/rotate via the same normal tools after an explicitly authorized lifecycle event, and update Console credentials before any subsequent submission. Logout is independent from subscription cancellation or deletion.

## Draft Console fields — placeholders only

**Instruction name:** VERORY review account

**Intended username / email:** `test.dksoft@gmail.com` — not created or verified; do not submit until confirmed working.

**Password:** `[OWNER ENTERS CURRENT PASSWORD DIRECTLY IN CONSOLE]`

**Any other instructions:**

> Open VERORY and go to `[VERIFIED SETTINGS / ACCOUNT SCREEN LABELS]`. Select `[VERIFIED EMAIL SIGN-IN LABEL]` and sign in using the review account supplied in the credential fields. Use email sign-in for this account.
>
> If a dialog asks whether to connect existing records, select `[VERIFIED KEEP-IN-GUEST LABEL]` on a device containing unrelated guest notes. This does not upload or merge them.
>
> This account has `[VERIFIED ACCESS FEATURES AND VALIDITY]` through the app's normal account access system. `[VERIFIED ADDITIONAL ACCESS STEPS, OR VERIFIED STATEMENT THAT NONE ARE REQUIRED]`.
>
> To inspect a sample answer and feedback, `[VERIFIED FRESH-INSTALL SYNTHETIC-DATA STEPS]`. Open `[VERIFIED ANSWER NOTES LABEL]`, choose `[VERIFIED SYNTHETIC SAMPLE TITLE]`, and view the practice script, feedback and saved expressions. To try practice, tap `[VERIFIED PRACTICE LABEL]`. Microphone permission is required to record your own practice; recorded practice is saved on this device.
>
> Notes and recordings are device-only. Signing in does not sync notes from another device. Signing out hides this account's notes on the current device; signing back in to the same account restores access on that device. Guest practice remains available.
>
> To inspect new-answer AI feedback, `[VERIFIED NORMAL FLOW AND REQUIRED DISCLOSURE / PARTICIPATION STEPS]`. Optional quality-improvement sharing is independent from AI processing and can remain off.

Delete unsupported sentences and replace every placeholder only after observing the exact release candidate behavior. This template does not claim a real password, unlimited access, populated notes on fresh devices, waived verification or successful inference.

## Required evidence before Console handoff

1. Owner creates the intended `test.dksoft@gmail.com` account and sets a new password securely. Verify normal email sign-in and canonical UID through the approved provider/server. Do not copy password/token evidence into chat or files. Use `support.dksoft@gmail.com` as the app support contact in this handoff.
2. Server confirms matching, active account-scoped grant and ordinary safety gates. Rejection for another UID, expiry and revocation remains enforced.
3. On an authorized fresh Play-installed candidate, verify the exact screen labels, any verification/access steps, synthetic-data availability, allowed features, logout/relogin isolation and guest practice. No live inference/device/provider actions are authorized by this draft.
4. Owner fills actual credential fields directly into Console and updates the verified English steps. Submit only after explicit submission authorization.

Google's current guidance places access instructions under **Policy and programs → App content → Sign-in details**, with **Start/Manage → Add new instructions**; explain any special login steps in the additional-instructions field. The Console UI may label the section differently, so verify the owner's current view before handoff. Source: [Prepare your app for review](https://support.google.com/googleplay/android-developer/answer/9859455?hl=en), checked 2026-10-03. No Console changes were performed.
