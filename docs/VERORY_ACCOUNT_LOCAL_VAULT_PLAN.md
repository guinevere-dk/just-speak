# VERORY account and device vault: proposed implementation contract

2026-10-03 historical planning record. The parent subsequently authorized the disabled offline foundation; its implemented schema, validation and remaining gates are recorded in [the foundation report](VERORY_ACCOUNT_LOCAL_VAULT_FOUNDATION_REPORT.md). The proposal below is retained as design evidence, including earlier schema alternatives; it is not an account activation instruction. No provider configuration, credentials, remote writes, builds, deployment or live inference are authorized by this document.

## Verified baseline

- Repository: `guinevere-dk/just-speak`; clean initial workspace branch `work`, HEAD `d647e041e5ecea3374751b931ed0f9b004d3b24b`.
- Fetched and independently checked with `git ls-remote`: canonical `p1-ai-quality-spike` = `ea79d1b9545124faea1329c6c9db3d2784d02d24`; PR3 `p5-commerce-auth-foundation` = `12d8e6f4bfc5527702b7ef4318fe05b04142279a`.
- Created LOCAL branch `local/verory-account-vault-plan` at exactly PR3. Canonical and PR3 share `0658ef98bb37fbee18833295aa439750b6bc57b2`; canonical adds two merge commits, while PR3 adds five commerce/test commits. Canonical is not an ancestor of PR3. This is consistent with the supplied branch direction; no merge or rebase was performed.
- Read `AGENTS.md`, `docs/STATUS.md`, `docs/IMPLEMENTATION.md`, commerce foundation/storage documentation, storage and service implementations. No additional local AGENTS/SKILL files were found under the workspace, including its `.agents` and `.codex` directories.
- Learning schema is 8 (`src/data/migrations.ts:21`); commerce schema is independently 2 (`src/commerce/storage/schema.ts:3`). Commerce remains disabled and unwired. The supplied 1022-pass / 0-fail / 2-original-online-skip result is prior evidence until a fresh run is recorded below.
- Frozen 09C/09D, `gpt-transcribe`, `gpt-5.6-terra`, prompt attribution, Play Integrity, install quota, expiry, revocation, consent defaults, reveal and AI-free practice remain outside this slice.

## Recommended direction

Use existing local profiles as device vaults, a separate durable ownership registry, and a required scope at every learning-data boundary. Use Firebase Authentication for email/password and Google sign-in. Identity and authorization belong to the provider/server; local ownership does not create cloud sync or a cloud backup.

Prominent product copy, including the account panel and connection dialog:

> Notes and recordings are saved only on this device. Signing in does not back them up or sync them. Signing out hides this account's notes on this device; signing in to the same account restores access here.

Guest practice remains available without an account. Uninstalling or losing this device does not recover notes by signing in elsewhere. Logout, subscription cancellation, account deletion and device-data deletion are separate operations.

## Evidence: profile switching alone is insufficient

| Boundary | Present evidence | Required change |
| --- | --- | --- |
| Startup/profile | `App.tsx:67`, `repository.ts:36`: `local_profiles LIMIT 1`, no account binding | Resolve a guest or authenticated account vault through the registry; never fallback to first profile after initialization |
| Lists/discovery/repertoire | `answerLearning.ts:14`, `questionDiscovery.ts:4`, vocabulary derives from answer rows | Retain profile filtering; obtain profile from active scope, not arbitrary caller ID |
| Answer/script/history | `repository.ts:75–127,351,408,715,777–843`; `answerLearning.ts` ID-only script/attempt functions | Join through owning note and require active profile on reads, writes and idempotent retry paths |
| Screen SQL | `NoteDetailScreen.tsx:49`, `PracticeHistory.tsx:25–40`, `TenReadScreen.tsx:64–73` | Remove direct sensitive SQL; repository must authorize note/record/session/attempt/audio before rendering or playback |
| Reveal | `feedbackRevealService.ts` scopes payload/pending lookup, but progress/start/completion use record ID only | Apply ownership and epoch checks to all state reads and mutations; preserve timestamps/phase semantics |
| QualitySignal | `qualitySignalService.ts:32,45,78,92`: consent has user ID; payload, signal and counters do not verify it | Verify record ownership before local access or collection; account A consent cannot upload B data |
| Beta receipts | `betaParticipationService.ts:34`: startup scans all records; other methods use record ID | Scope scan and completion/reporting; never replay hidden vault data under another session |
| Pipeline/old analysis | `learningPipelineService.ts:190,301`; `recallAnalysisService.ts:21` | Check ownership at entry, before dispatch, and within persistence transaction; cover retry and legacy callers without enabling Practice AI |
| Transport/logout | `gatewayTransport.ts` owns only per-request timeout controllers/upload tasks | Session owner tracks and cancels active JSON requests, native uploads, token refresh and pending callbacks; stale results cannot publish after switch |
| Audio | Metadata/files are shared storage; `reconcileAudioAssets` scans all verified assets | Resolve playback/upload URI only from an owned record or attempt; internal nondeleting maintenance may inspect all assets but cannot expose results |

Some existing callers are safe through a preceding scoped list lookup, but that is not a reusable repository boundary. The isolation claim must be supported by denied direct-ID access and race tests, not an account label or hidden tab. This is application access isolation, not encryption of the learning DB or protection against a compromised OS/rooted device.

## Ownership and transitions

One guest profile and at most one local profile per provider account per installation suffice for the approved first-login direction. Profile IDs remain opaque local identifiers. Account identity is a verified issuer/project plus Firebase UID, not email, Google display name, installation token, local profile ID or an unsigned client claim.

| Event | Contract |
| --- | --- |
| Existing single-profile installation, first registry initialization | Register that profile as guest without changing learning rows/files; count submitted answers and legacy-only notes distinctly |
| Existing multiple profiles without registry | Park ambiguous initialization; do not silently choose `LIMIT 1` or claim all profiles |
| First sign-in to account A on this device, guest has N records | Ask explicitly: connect these N existing records to A on this device, keep them in guest, or cancel; show what the count includes and device-only copy |
| Connect | After valid authentication and explicit decision, atomically bind guest profile to A and rotate guest pointer to a newly created empty guest profile; preserve every note/record/attempt/audio ID and file |
| Keep in guest | Create an empty A profile; guest data stays guest. A sees only A profile |
| Cancel/dialog/process death before decision | No claim; guest remains active; no paid/account dispatch until transition resolved |
| Guest has no records | Create/resolve A vault without claiming other profiles; no invented N-record prompt |
| Logout A | Immediately invalidate active epoch, cancel account work, clear credentials/caches, stop media, unmount learning screens, then publish guest scope; A data is retained and hidden |
| Login B | Resolve B only; never show or attach A data. First-login prompt may mention current guest data only |
| Relogin A | Restore A vault on this device, including scripts, counts, history, QualitySignal and reveal state; do not automatically attach new guest records |
| Expired server session/offline | Disable account-dependent dispatch; authenticated SDK-restored same-account local viewing/practice may continue offline. If local identity cannot be restored, show guest without exposing claimed data |
| Later guest import into an established account vault | Outside first chunk; requires explicit selection/conflict policy. No silent family merges or reassignment |

This avoids moving notes between profiles and preserves existing `UNIQUE(user_id,family_id)` semantics. The connection dialog is for local ownership, independent from optional QualitySignal consent and required AI disclosure. Preserve profile-keyed optional consent state as part of the claimed vault; never broaden it or opt the user in because of login. Reconcile remote optional-consent state before any later collection.

## Schema/storage proposal before implementation

DB8 already supplies profile ownership and child relationships, but no durable guest/account binding. `display_name` is presentation data; repurposing it as identity or password/token storage is rejected. Existing credential storage is install-scoped, not a vault registry.

Preferred: keep `just_speak_v1.db` schema 8 and create an isolated device-only SQLite registry, proposed filename `verory_local_vaults_v1.db`, with its own application ID/version, path validation, transactions and integrity checks:

- `vault_bindings(profile_id PRIMARY KEY, owner_kind CHECK guest/account, issuer, subject, revision, created_at)`. Guest identity fields must be NULL; account issuer/subject must be nonempty. Unique `(issuer,subject)` for accounts, plus at most one guest binding.
- `vault_state(singleton_id CHECK = 1 PRIMARY KEY, guest_profile_id REFERENCES vault_bindings(profile_id) ON DELETE RESTRICT, initialized_at)`. Validate that referenced binding is guest inside transitions and at open.
- A persisted native initialization marker in a separate app-private no-backup location identifies whether registry bootstrap has already occurred. No account token/password is stored in this registry. A missing/corrupt registry after initialization fails closed; it must not turn a formerly claimed profile into guest.

There is no cross-database FK to DB8: validate that each bound profile exists in DB8 before publication and on reopen. Reject unknown app IDs, schema mismatches, future versions, overlapping paths, missing references and ambiguous ownership. New registry initialization is bounded new metadata storage, not a learning-table migration. Its DDL remains a proposal, not shipped code.

Cross-file transaction rule: create a new empty profile in a learning DB transaction BEFORE registry claim/rotation. Registry `BEGIN IMMEDIATE` compares expected guest/profile/revision and first-login account absence, then commits binding plus guest rotation together. Publish active scope only after successful durable commit. An interrupted earlier profile creation can leave an empty unbound profile, which remains invisible and is never selected as fallback; retain it rather than deleting data. Claim retry is idempotent for the same account and rejects another account. No profile or note reparenting is needed.

Before shipping, prove bootstrap-marker write ordering, missing registry/marker combinations, crash recovery, and storage locking using temporary fixtures. Do not ship a registry if these cannot be made cleanly fail-closed. If this proof fails, return to the parent with a bounded alternative: DB8→9 adds only ownership/state tables with FKs to `local_profiles`, within one transaction, no learning-table rebuild or content/file rewrite. No learning migration is authorized in this planning slice; propose and authorize it before edits.

Earlier app versions still use `LIMIT 1` and cannot enforce new ownership. Downgrading to an older build cannot be presented as safe isolation; include that limit in later release/rollback planning. This task produces no new v23 build.

## Scope and cancellation contract

Proposed local scope: `{ profileId, owner: guest | verifiedAccountKey, epoch }`, minted only by the vault/session coordinator. Repository interfaces require it. A supplied `userId`, account string, object cast or old callback is not independent identity evidence.

- A record/script/attempt/session read or mutation joins to `user_question_notes.user_id = scope.profileId`; enforce the same predicate in transactions and idempotency-hit returns. Shared question catalog can remain public. Metadata counts and error paths cannot reveal another vault's existence/content.
- Audio is authorized through owned initial-story, submitted-answer or practice-attempt references before obtaining its URI. Newly recorded unpublished audio belongs to a captured draft scope; a cross-scope save, reused foreign audio ID or arbitrary URI cannot adopt it. Scope change stops recording/playback and discards only the current unsaved draft under existing cleanup rules.
- Reads recheck epoch before publishing state; writes check it inside the serialized transaction. Coordinate session transitions with writes so a stale operation cannot begin after invalidation. A commit that finished before logout may remain in A but cannot navigate or render into guest/B.
- Session transition blocks new account dispatch synchronously. Abort/cancel all account-owned operations and reject late token/bootstrap/provider callbacks even if cancellation is ignored by a dependency. Clear note routes, search/cache, vocabulary, history, discovery state, preferences and pending reveal; keyed-remount the learning subtree.
- Abort is not proof of server rollback. Preserve durable result/credit rules; do not refund, re-dispatch or reassign committed work because of logout. A later same-account authenticated recovery may fetch its receipt.
- Ordinary logout invokes provider sign-out and revokes any app server session introduced by integration. Do not globally revoke every device by default. Server auth must independently reject expired/revoked tokens and disabled accounts. Provider-wide revocation/account deletion remain separate explicitly authorized operations.

## Authentication recommendation and gates

Recommendation: Firebase Authentication, email/password and Google providers, native SDK integration through React Native Firebase (`app`/`auth`) with Android Credential Manager for Google. This repo already has committed native Android code. Use vendor SDK password/session handling; no app password DB, homemade token signature check, anonymous provider login, email-based identity shortcut or special reviewer branch. Firebase is a recommendation, not an activated service.

Use a small provider-neutral adapter so fakes can test the coordinator offline. Extend the unwired commerce identity contract to distinguish auth issuer/subject and sign-in method; its existing `provider: 'google'` assumption cannot represent email/password. Authentication methods linked by normal provider reauthentication may share a UID; same email alone cannot link or merge local vaults. Verify provider-linking behavior before enabling that UX: current Firebase documentation flags a linking issue in some projects.

Server: Firebase Admin SDK verifies client ID token with the configured project and revocation check; derive the canonical account key from verified claims. Firebase identity remains separate from the existing install-scoped `jmb_` credential. Do not put Firebase JWT into the current BetaStore bearer parser or replace Play Integrity. A later authorized route can require both verified account identity and existing install/safety gates for account operations. Keep current beta routing and frozen quota/expiry/revocation semantics.

Configuration gates requiring parent/owner handoff:

1. Approved Firebase project, region/data handling and provider policy; enable email/password and Google in the intended project. No project creation here.
2. Register existing package `com.justspeak.app` and actual signing certificate fingerprints; Google OAuth web client ID, updated native config and authorized redirects where needed. No client/project credential creation or new permissions here.
3. Approve SDK versions compatible with Expo 57/RN 0.86; native dependency and existing handwritten Android integration review. No `prebuild --clean`, build or device installation in this slice.
4. Server Admin credentials supplied through owner-managed secrets, configured issuer/project, revoked/disabled-user tests, session lifecycle and failure behavior; never bundle server secrets or log tokens/passwords.
5. Email verification/reset/delivery and account linking policy exercised through vendor flows. Passwords are entered by the owner directly into trusted provider/app UI, never supplied through chat.
6. Intended reviewer email `test.dksoft@gmail.com`, owner-created replacement password and verified grant/access, followed by correct Play Console instructions. The email was supplied by the parent; the account is not created or verified. App support contact is `support.dksoft@gmail.com`. Password/access placeholders remain until verified; no existing Console or privacy content is changed by this plan.

Primary documentation checked 2026-10-03: [Expo Firebase integration](https://docs.expo.dev/guides/using-firebase/), [email/password](https://firebase.google.com/docs/auth/android/password-auth), [Google/Credential Manager setup](https://firebase.google.com/docs/auth/android/google-signin), [server ID-token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [revocation](https://firebase.google.com/docs/auth/admin/manage-sessions), [provider linking and current caveat](https://firebase.google.com/docs/auth/android/account-linking). The native SDK choice is an engineering recommendation from the repository and these docs, not verified compatibility on this app yet.

## Concrete implementation chunks for parent authorization

| Chunk | Files / deliverable | Boundary |
| --- | --- | --- |
| 1: offline isolation foundation, recommended next | New `src/accounts/localVaultRegistry.ts`, `localVaultCoordinator.ts`, `contracts.ts`, `src/data/scopedLearningRepository.ts`; refactor sensitive functions in `repository.ts`, `answerLearning.ts`, `questionDiscovery.ts`, reveal/quality/beta services; `tests/accounts/*` | Fake auth only, fixture storage and cancellation, commerce/auth still disabled, no account UI activation; retain DB8 unless registry proof forces a new proposal |
| 2: UI transition wiring | `App.tsx`, settings account section, connection dialog, note/history/practice/reveal/playback components and direct-SQL callers | Parent authorizes after chunk 1; fake session tests; device-only copy and keyed remount; no real credentials |
| 3: configured auth/server adapter | Vendor/native dependencies, `src/accounts/firebaseAuthAdapter.ts`, `src/server/accountAuthentication.ts`, scoped grant store/transport integration, identity foundation | Requires actual approved configuration and separate parent authorization; no inference/provider project creation implied |
| 4: reviewer verification/handoff | Owner-managed real reviewer account, server-scoped grant and synthetic local seed workflow; update [review draft](VERORY_PLAY_REVIEWER_ACCESS_DRAFT.md) after evidence | Separate provider/account/device/Console authorization; never submit placeholders |

Chunk 1 must cover all sensitive call sites before claiming isolation or enabling account switching; work can be split internally, but partial scoping is not releasable. Repository docs above describe proposed new files, not existing implementations.

## Acceptance evidence required

- A claims synthetic guest vault; logout shows only new guest; B shows only B; relogin A restores exact IDs, rows, original-audio byte hashes, chosen scripts, counts, historical analysis, repertoire sources, local signals and reveal phase/progress.
- Decline/cancel/zero-record/ambiguous legacy initialization; returning A with new guest records; same-family A/B notes; no implicit account linking or merge.
- Cross-vault direct note/record/version/session/attempt/audio IDs denied for every selector, write, retry and idempotency path. Quality case payload cannot pair A consent with B record. Startup beta sync never traverses hidden vaults.
- JSON/upload/auth refresh and late success/failure after logout/switch cannot dispatch, write, refill caches or navigate as new owner. Test switch during reads, serialized writes, consent changes, audio start, reveal save and durable receipt recovery.
- Disk reopen, duplicate/concurrent claim, crash before/after profile creation and registry commit, missing/corrupt metadata/marker, future schema, unexpected paths; fail closed without deleting/reclassifying records.
- Guest/offline repeated practice makes zero AI calls and keeps existing round/idempotency constraints. Optional QualitySignal stays optional and OFF by default for fresh profiles. AI disclosure remains its separate gate.
- Auth invalid signature/wrong project/wrong audience/expired/revoked/disabled user; grant for A cannot authorize B; no email/hardcoded reviewer bypass; Play Integrity/quota/cost/expiry/revocation remain enforced.
- Exact baseline typecheck and offline Jest, relevant SQLite/concurrency tests and later platform integration checks. Tests use synthetic data, fake auth/verifiers and local gateways only; real SDK/device/provider evidence is explicitly deferred.

## This planning slice's validation

Source, HEAD, branch divergence, status/diffs, tags and gates were inspected. No production source or learning schema edits have been made. Fresh results on PR3:

- `npm run typecheck`: PASS, exit 0.
- `npm test -- --runInBand --json --outputFile=/tmp/verory-plan-jest.json`: 90 suites passed, 1022 tests passed, 0 failed, 2 original online-only skips; 42.378 seconds. Default external-fetch blocking remained enabled. Logs: `/tmp/verory-plan-jest.log`, `/tmp/verory-plan-typecheck.log`.
- `/tmp/verory-vault-selector-audit.cjs`: PASS with a temporary in-memory DB and synthetic fixtures only. Added a second profile, confirmed scoped answer/reveal lookups exclude it, and demonstrated that existing ID-only record/audio/history functions have no account/profile gate. Learning schema stayed 8 and note rows were not reassigned. Result: `/tmp/verory-vault-selector-audit.json`. This is evidence of a missing future multi-account boundary, not a completed isolation implementation.
- Dependency installation succeeded after using npm and node-gyp caches under `/tmp`; default home-cache paths were unavailable. No package/lockfile changes, version upgrade or app build occurred.
- `git diff --check`: PASS. Only the two new planning documents are untracked changes on the local branch; HEAD remains PR3. No push, merge, deployment, device action, credential submission, account/project creation or live AI call occurred.

These offline checks do not establish real provider authentication, native SDK compatibility, reviewer access or actual device isolation. Parent authorization of chunk 1 is the next task boundary.
