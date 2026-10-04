# VERORY offline account/local-vault foundation

Historical foundation checkpoint. The later authorized native/session/UI source integration and current activation gates are recorded in [the integration report](VERORY_ACCOUNT_NATIVE_INTEGRATION_REPORT.md).

2026-10-04. Implemented on LOCAL branch `local/verory-account-vault-plan`, off verified PR3 `12d8e6f4bfc5527702b7ef4318fe05b04142279a`. Design evidence is committed in `b491a91`; reviewed source/tests are committed in `5c1bf77`. This report covers the parent-authorized offline foundation only. No account UI, authentication, reviewer access or release is activated.

## Implemented behavior

- A dedicated metadata registry binds existing DB8 profiles to one guest vault and provider issuer/subject account keys. It does not use email as identity, verify authentication or synchronize data. Existing single-profile data starts as guest without rewriting learning rows or audio.
- First-account connection requires a captured explicit decision, guest profile, registry revision and record count. Connecting binds the guest profile to the account and rotates the guest pointer; declining creates an empty account profile. Returning accounts never automatically import subsequent guest records. Competing or stale decisions reject.
- The coordinator invalidates the previous session before a transition. Logout resolves the guest vault while retaining account data. Session transactions check ownership/revision and session activity around awaits and after completion. Cancellation hooks support abort signals, native request cancellation, cache/media cleanup and suppression of late success/failure; actual app/SDK adapters remain a gate.
- `ScopedLearningRepository` exposes vetted offline operations rather than arbitrary SQL. Note, record, version, session, attempt, analysis, script, history, reveal, local quality and local beta operations join through the active profile. Quality preparation cannot combine A consent with B data. Network/provider dispatch and destructive/global audio maintenance are absent.
- A recorder must reserve a fresh contained output URI before creating bytes, then finish that originating session's opaque reservation. Saves require its opaque draft and recheck physical identity. Published and unsaved recordings are protected against cross-vault raw handles, forged handles, URI reuse, live hardlink/symlink aliases and stale callbacks. Playback/history reads also check unsaved reservations under the registry lock and recheck identity before transaction completion. Files are never deleted by this foundation.
- Missing unrelated audio is harmless only when the adapter proves an absent leaf in a contained canonical parent. Unsafe/unresolvable paths quarantine access. URI ownership persists; an inode reused at a different path is allowed only when the prior path no longer aliases the file.

`ACCOUNT_VAULT_ENABLED` is false. The existing app does not import the account foundation. Production single-profile repositories and direct screen SQL remain unchanged, so this is **not a claim that the current app supports safe account switching**. The full app boundary must be integrated before activation. Local ownership is application access isolation, not encryption or cloud backup.

## Files and actual schema

| File | Role |
| --- | --- |
| `src/accounts/contracts.ts` | Disabled flag, captured account/scope/decision contracts, required marker/audio adapters, opaque recording types |
| `src/accounts/localVaultRegistry.ts` | Isolated registry bootstrap, strict schema/reference validation, CAS claims, locked binding/file ownership |
| `src/accounts/localVaultCoordinator.ts` | Minted sessions, transitions, guarded transactions, request/cancellation lifecycle |
| `src/accounts/nodeVaultStorage.ts` | Node-only synthetic fixture/tool adapter; no mobile import |
| `src/data/scopedLearningRepository.ts` | Account-scoped offline repository facade |
| `src/accounts/entrypointInventory.ts` | Explicit disposition of exported legacy data/service callables |
| `tests/accounts/*` | Real temporary DB8/registry fixtures, synthetic audio, boundary/race regressions, AST inventory coverage |

Learning DB remains **schema 8**; commerce remains **schema 2 and disabled**. No learning migration was introduced. The bounded new sidecar is `verory_local_vaults_v1.db`, application ID `0x56564c54`, schema 1. Its exact DDL is defined in `VAULT_REGISTRY_TABLES`:

- `vault_bindings(profile_id PRIMARY KEY, owner_key UNIQUE)`: `guest` or canonical JSON issuer/subject key. Validation enforces exactly one guest, valid accounts and existing DB8 profiles.
- `vault_state(singleton_id=1 PRIMARY KEY, installation_id UNIQUE, revision, guest_profile_id REFERENCES vault_bindings)`.
- `vault_recording_owners(file_uri PRIMARY KEY, file_identity, profile_id REFERENCES vault_bindings)`.

The separate noncredential initialization marker must be durable and app-private with coordinated no-backup behavior. It is written before registry initialization. A missing/corrupt marker/store/schema or profile reference rejects; interrupted initialization parks rather than reclassifying claimed notes. Native recovery remains a future gate. A failed claim can leave an empty unbound DB8 profile; it stays invisible and is retained. An unsaved recording reservation also remains retained across logout/restart; there is no automatic resume/overwrite/delete policy.

Every guarded learning transaction acquires the metadata lock before the learning lock. A new empty profile is created and committed before the registry claim transaction, avoiding unsupported cross-database atomicity. Registry binding plus guest rotation commit together. Node file/path/fsync and physical inode guarantees have been proven only in synthetic host fixtures.

## Verification

Final source commit `5c1bf77`:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | PASS, exit 0 |
| `npx jest tests/accounts --runInBand` | PASS: 3 suites, 30 tests, 0 failures |
| `npm test -- --runInBand --json --outputFile=/tmp/verory-vault-final-jest.json` | PASS: 93 suites, 1052 tests, 0 failures, 2 original online-only skips; 29.708 seconds |
| Independent review | No remaining P1 issue in reviewed offline foundation; reviewer independently confirmed focused tests and typecheck |
| `git diff --cached --check` | PASS for source/test commit |
| `npx expo install --check` | BLOCKED: HTTP proxy network error `Forbidden`; dependency validation did not complete |
| `npx expo-doctor` | 18/21 checks passed; Expo schema fetch failed `EAI_AGAIN exp.host`, React Native Directory returned unexpected response; existing native-folder/app-config synchronization warning remains |

The baseline was freshly verified at 90 suites / 1022 pass / 0 fail / 2 original online skips, so this adds 30 tests. External-fetch blocking remained enabled in Jest; no online inference test was enabled. Host caches were redirected to `/tmp` because default home caches were unavailable; package versions/lockfile were unchanged. Network failures above are reported as incomplete diagnostics, not successful checks, and no workaround or dependency repair was attempted.

Synthetic checks include claim/decline/relogin/restoration, count/revision changes, ambiguous initialization, restart, missing/corrupt metadata, failed partial claim rollback, competing claims, cross-ID selector/write denial, idempotent AI-free practice, consent isolation, logout during reads/writes, late requests, pre-record URI reservation, pending recordings and alias ownership. Original fixture learning content and original synthetic recording bytes/hashes remain unchanged through isolation/denial tests. Tests do not establish integrity of a real user's device data.

Evidence logs remain in `/tmp/verory-vault-typecheck.log`, `/tmp/verory-vault-focused.log`, `/tmp/verory-vault-final-jest.log`, `/tmp/verory-vault-final-jest.json`, `/tmp/verory-vault-expo-check.log`, `/tmp/verory-vault-expo-doctor.log` for this workspace session. Review regressions were fixed before the final checks: unsaved recording transfer, stale post-transaction results, recorder overwrite admission, reused inode handling, finished-draft alias replacement, and published audio pointing at foreign unsaved reservations.

## Remaining activation and owner gates

1. **Native storage/recorder contract:** implement isolated durable registry/marker adapters and contained stable file identities; prove backup/restore, fsync/locking, path aliases and interruption behavior on the supported platform. The recorder must reserve a known fresh output URI before any bytes are written. Existing Expo recorder paths are not yet integrated; do not substitute a permissive identity adapter or reserve after recording.
2. **Complete app boundary:** replace first-profile fallback/direct sensitive screen SQL and all raw audio/history/reveal/pipeline/quality/beta entrypoints with the scoped boundary. Use scoped lists for repertoire, keyed remounts, synchronous media/cache cleanup, request/upload/token-refresh cancellation and late-result gates. The inventory checks exported callable disposition, not complete UI/direct-SQL wiring. No fallback to a raw repository after a vault error. Ship prominent device-only copy and the explicit N-record connection dialog. Guest practice stays free.
3. **Verified auth and server grants:** Firebase Authentication remains the recommendation for email/password plus Google sign-in. `StableAccount` is a trusted offline seam, not a token verifier. Actual approved provider project/configuration, native SDK/Google setup, signing fingerprints, credential management and server signature/issuer/audience/expiry/revocation/disabled-user enforcement require separate parent/owner handoff. No SDK/project/OAuth/account configuration was created. Preserve Play Integrity, install quota, cost, expiry, revocation and frozen models/prompts. Logout does not cancel subscriptions or delete accounts/data.
4. **Reviewer handoff:** intended email `test.dksoft@gmail.com` and support contact `support.dksoft@gmail.com` are documented, but the account/grant are uncreated and unverified. Owner must set a replacement password securely in provider/app UI and later enter it directly in Console. No password was requested, guessed, stored or reproduced. Use normal authentication and a server account-scoped grant, synthetic notes only, with the same app behavior. Fresh-install synthetic content availability must be implemented and verified; device-local seed notes do not sync. [English Play access instructions](VERORY_PLAY_REVIEWER_ACCESS_DRAFT.md) remain explicitly draft with access/password/steps placeholders; do not submit them.
5. **Release validation:** complete the blocked Expo checks and later authorized platform/auth/device verification. Old builds still use first-profile fallback; safe downgrade/rollback cannot be assumed. No v23 build or new release was produced.

No push, merge, deployment, cloud build, device action, credential submission, reviewer/provider account creation, live AI/provider inference call or permissions expansion occurred. The frozen09C/09D behavior, model names and prompts, existing learning DB/audio and production UI are unchanged.
