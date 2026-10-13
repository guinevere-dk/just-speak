# Isolated learning transfer implementation and local proof

Runtime/source revision: **7d579fc81a9a7f60ca9e94893ed27c233533d6aa** on **codex/isolated-learning-transfer**, based on approval-plan revision77e5345. Only local implementation, synthetic tests and local builds were performed. No new device installation, Firebase account action, user-data backup/restore, purchase, paid AI, upload, push, merge, Play publication or LIVE deployment was performed. The previously verified Flip5 app remains source5437d24; the new preview is not installed.

## Result

An explicit Debug/internal-Play opt-in entry selects backup or restore before constructing an inert controller. It bypasses MainApp, normal account restoration, Commerce, Gateway and learning preferences. Opening the entry does not invoke AccountAuth, DB/registry, Billing or transfer methods. Incomplete flags remain on an unavailable page. Ordinary release variants retain transfer=false.

The user separately confirms existing-account authentication, local metadata preparation and owner binding. Email/password signs into an existing account only; current-SDK identity inspection is another explicit action. This route does not sign up, link providers, obtain a Google grant or sign out automatically. Native identity observation emits only a changed marker; it never refreshes a token. Changes revoke capabilities and invalidate captured generations. Fresh native identity/token checks remain mandatory at transfer boundaries. Stale handlers cannot reuse old consent to prepare or bind another account.

Backup offers export and reopen/source comparison only. Restore omits guest claim and export, preserves guest records and requires an empty owner target including topic preferences. Existing binding and explicit connect/separate decisions reuse the existing registry/coordinator rather than creating another ownership scheme. Each transfer has separate confirmation and a user-only 12–128 character archive password. Secrets clear before pending submission; secure fields disable autofill, and async completion cannot update an unmounted screen.

The transfer reader now reuses the proven Context alias resolver and allowed Audio/just_speak_recordings roots. Canonical, UID, regular-file, link and no-follow checks remain. Existing VRYTR2 streaming authentication/final-EOF checks, same-owner capture, temporary quarantine, SQL preflight, durable stage/receipt and duplicate-recovery behavior are reused. No model, prompt, feedback, Integrity policy or server access rule changed.

Fresh Google-only authentication is unavailable in this dedicated route. An independent fresh Play restoration therefore requires an already supported existing verified password account, or a separately approved and implemented Google authentication path. Do not remove Debug before proving that path and independent restoration.

## Verification

- TypeScript PASS; Debug Kotlin/bundle compile PASS; signed Debug assembly PASS; unsigned internal Play assembly PASS.
- All **147 repository suites** covered: **1,693 passed, 2 intentional skips, zero failed**. The initial 148/1696 log included a three-test scratch duplicate; it was excluded from canonical coverage and its generated file renamed .fixture.ts. No repository suite was omitted or duplicated. [Canonical coverage](../artifacts/verification-20261013/isolated-transfer/full-suite-summary.json).
- New controller6, UI6 and layout6 tests cover inert entry, actual consent/cached handlers, late SDK/storage results, identity changes, separate/empty restore and mode separation. Existing transfer and vault suites remain covered.
- Production SubscriptionClient/SubscriptionService/durable SQLite integration adds3 tests. It covers pending/provider outage/hold, spent free allowance within total33, duplicate restore/cancel/grace, one renewal refill, exact expiry, DB reopening and cross-account denial. All store/auth/Publisher inputs are synthetic; no real purchase proof.
- Actual Gradle dry-run rejects transfer=true without isolated Debug metadata/auth prerequisites and rejects malformed uppercase TRUE. Wrapper fake-process tests verify internal-only -TransferWorkspace, separate artifact paths and redaction without real keys.
- Reused Screen/PageScroll/SafeWindow: 320/360/840 widths, 200% text, virtual Android keyboard and short-height source tests PASS. [320px synthetic preview](../artifacts/verification-20261013/isolated-transfer/backup-320.html), [large-text/virtual-keyboard preview](../artifacts/verification-20261013/isolated-transfer/restore-320-scale2-keyboard.html). These are approximate static HTML from actual TSX, not browser/native screenshots. Actual Flip5 folding, IME, TalkBack, picker, auth and restoration remain unverified; capture limitations were not retried.
- Expo dependency check says up to date with its offline reliability caveat. Doctor20/21: existing native-project/non-CNG app.json synchronization warning remains; no prebuild or dependency mutation was performed.
- Independent read-only review found no confirmed critical blocker in the new source; this is not actual-device or Firebase proof.

## Preserved candidates

[Package evidence](../artifacts/verification-20261013/isolated-transfer/package-verification.json) binds both files to source7d579fc. Version32 is a private preview/default, not a Console-confirmed public number.

| Candidate | Bytes | SHA256 | Status |
|---|---:|---|---|
| [Debug APK](../.local-beta/isolated-transfer/7d579fc81a9a7f60ca9e94893ed27c233533d6aa/VERORY_transfer_debug.apk) | 58,570,084 | 2cc409ae7e654304b7dfbb3cddb0db9dd98b15fdf21c7d211fe60660a0b1b45d | fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c; exact previous approved requested permissions;32/transfer-preview; not installed |
| [Internal AAB](../.local-beta/isolated-transfer/7d579fc81a9a7f60ca9e94893ed27c233533d6aa/VERORY_transfer_internal_unsigned.aab) | 25,801,905 | 3cd5d7888e4d9fceba0bfe818723e37271d25d94e7c1054f5af7e9fc56865489 | unsigned;32/internal-play.preview; not install/upload/publication ready |

Actual AAB base manifest/resources were locally converted with aapt2 for metadata inspection. DEX confirms transfer/internal-canary=true and metadata/DEBUG=false. Debug DEX's encoded default DEBUG=false is overwritten by its verified clinit parsing true; package is debuggable. Both manifests are packagecom.justspeak.app/min24/target36. Native transfer requires26; read-only metadata requires35. Preview testing is scoped to the previously approved Flip5/API36; other versions are unverified. Derived metadata APKs are scratch inspection inputs and must never be installed.

## Remaining real gates and operator guide

[05:30 KST operator guide](VERORY_USER_ACTION_GUIDE_0530KST_2026-10-14.md) provides exact source labels, non-secret inputs, expected outcomes, stop conditions, estimated time and separate permissions for update, original-retaining backup/reopen, independent restore and final removal. Passwords remain user-entered with automation/capture paused.

Play24/source2c7e5c9 has no restore module. Debug fac61745 and Play CF312918 are different signers; uploadE7E31AC2 is different again. Confirm a fresh signed restore-capable Play candidate, Console version, same-owner authentication, encrypted independent copy and independent restoration before any destructive transition. Existing account-deletion/retention access restrictions remain parked.

Purchase remains closed in the free-only canary. Final product/base-plan/price, tester and actual Publisher/RTDN authority are unverified. Initial3=first-month3, later monthly3 and paid total33 are the implemented test policy, with proposed KRW12,900 still requiring product confirmation. LIVE Render/source2c7e5c9 and release gate2/5 remain unchanged. No new credential/grant or broadened authorization was created.

Sleep-window receipt:2026-10-13 13:26:04 UTC. Revised final-report deadline:2026-10-13 20:30:00 UTC =2026-10-14 05:30 KST, replacing the previous21:26:04 UTC deadline. This worker's local evidence is delivered to the existing parent run; it does not create another recurring report or claim unattended device work.
