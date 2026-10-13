# Independent isolated transfer review

Reviewed baseline HEAD `65df157` / implementation `7d579fc` on 2026-10-13. No original source edits, actual accounts, devices, user-data reads, purchases, network activation or deletion performed.

## Findings

No critical/high owner-crossing or destructive overwrite defect established by this review. This is a source review plus 3 selected synthetic Jest suites, not native Android failure injection or real SDK/picker/process-death verification.

1. **P2 — forced-token amplification.** `TransferWorkspaceController.#verify` uses `AuthProvider.current`; native `AccountAuthModule.current` forces `getIdToken(true)`. A single controller `getIdToken(true)` performs identity verification twice, while its provider performs another `current` then explicit refresh: up to four forced refreshes per transfer boundary. Authenticate/prepare/bind also repeat refreshes. Root has accepted an identity-only cached check plus explicit refresh at actual transfer boundaries; verify the before/after UID, pending sign-in and epoch guards after integrating it.

2. **P2 — process-death quarantine residue.** `LearningTransferModule.kt:100` allocates private `learning_transfer_io/io-UUID.pending`; import writes decrypted archive there (195-201). Normal finally/forget clears the tracked in-memory file, but process death loses that handle and no later allocation/constructor enumerates stale generated files. Restart `clearOpened()` only clears its current null handle. Repeated interruptions can retain entire plaintext copies and consume the space required by the 80 MiB gate. This does not establish disclosure outside the private app directory. Add a narrowly scoped, bounded cleanup of only this module's generated I/O filenames during a subsequent explicitly authorized preparation; never infer deletion of user backups or durable restore journals. Test simulated restart and hostile/symlink/path cases without real user data.

3. **P2 — partial audio temporary residue.** `LearningTransferModule.kt:109-124` creates `Audio/transfer-UUID.pending` before streaming publication. Any read/hash/auth/write exception has no finally cleanup for that temporary path. Process death likewise leaves it untracked by the journal, which stores only the final `transfer-UUID.extension` target. Retry creates another temporary UUID. Add guarded cleanup for the current operation and a deliberate recovery policy excluding published recordings and journal-referenced final destinations. This is availability/private-residue exposure, not evidence of corrupted committed recordings.

4. **Readiness gap — fresh Google-only dedicated authentication.** The reviewed baseline controller supports only email/current, and its dedicated UI has no Google action. A cached verified Google SDK user can pass current, but a clean Play installation cannot reach that state through this route. Google authorized-account filtering does not prove an existing Firebase user: SDK sign-in with a Google credential may create a Firebase user. Any new implementation must accurately identify that limit and must not promise existing-only authentication without a technical existing-user gate or explicitly scoped later user authorization.

## Boundaries inspected

- Cold entry returns the dedicated route before `AppMain`; its native controller factory remains inert until user action. `FirebaseInitProvider` is explicitly removed in the app manifest, and absent from both current merged Debug/internal manifests.
- Auth/local/binding use explicit actions, generation capture and coordinator assertions; identity changes revoke the session without automatic current/token/storage calls.
- Cached UI consent callbacks are guarded by refs; duplicate taps are serialized. Existing tests cover revoked pre-tap consent, stale generations and unmounted UI. Withdrawal during a running native operation is not a separately implemented cancellation mechanism; picker Back/cancel is the supported cancellation.
- Native owner is verified against the named Firebase project/user and every stream boundary; output document authorities are restricted to local system providers. SDK tokens are never added to archive payloads. Errors passed to UI are fixed codes/generic copy; no raw password/token/path logging was found in inspected flow.
- Wrong password, truncated/corrupt archive and final/EOF violations fail before usable metadata/public audio/SQL restore. The shared Java streaming format tests cover these, but do not exercise Android SAF/Os or actual process death.
- Restore SQL preflight rolls back before file materialization, then regenerated files and owner-scoped rows/receipt commit as a transaction. Nonempty note/preference target is denied. Durable audio publication/SQL interruption and source-unavailable backup-only recovery have existing JVM/SQLite synthetic coverage.
- A completed restore remains nonempty on a later cold start, so the dedicated workspace rejects entering that target before its receipt-level repeated-import path. This is safe but should be reflected in user instructions; it is not proof that cold duplicate restore displays the repeated-file result.
- Default Release does not enable the dedicated route; current local internal build is unsigned and version collision is unconfirmed. No real publication readiness conclusion follows from compilation.

## Executed verification

Selected baseline tests: `transferWorkspaceController.test.ts`, `transferWorkspaceUi.test.ts`, `learningTransferService.test.ts` — **3 suites / 22 PASS / 0 failure**. JSON evidence is `scratch/transfer-failure-review/related-tests.json`. First default-sandbox attempt failed before Jest execution due Node realpath EPERM on `C:/Temp`; narrow approved local synthetic execution succeeded. Native streaming/interruption suites were read for coverage, not rerun by this reviewer.

Root is the sole source integrator. Findings were delivered immediately so its token/Google and residue changes can be checked independently after integration.

## Follow-up review of root's uncommitted hardening

All three P2 causes have corresponding source changes. Cached `currentIdentity` avoids forced refresh, while explicit native token retrieval checks the verified claim and captured UID/generation; provider checks identity before/after. The dedicated Google action uses authorized-only filtering with no broader fallback, and dual consent now explicitly discloses possible first Firebase account creation. This resolves the missing route implementation; it does not make Firebase-existing-user status or real OAuth execution verified.

Generated I/O is now owner-hash scoped; bounded 256-file sweep validates the entire generated filename set then each file again with owner checks. It runs only at explicit export/import, not startup. Audio publication temporaries use that owner I/O directory, cleanup on exceptions, then atomic rename and both directory fsyncs. No original Audio enumeration/deletion occurs. Legacy unattributed flat I/O and Audio temporary residue are intentionally untouched. Existing process-kill residue becomes eligible for the next authorized same-owner preparation, rather than disappearing immediately after a kill.

No new critical/high defect established. Two claim limits remain: (a) `clearOpened()` may discard a RAM-tracked old owner's active quarantine on teardown/new operation, so describe other-owner invariance as no sweep of untracked other-owner scratch/original data; (b) owner/close checks around delete are not a cross-thread atomic transaction, so an interrupted sweep can delete a subset of generated same-owner files before stopping. This affects disposable copies, not original/durable recordings.

SAF `wt` export can leave partial ciphertext after I/O/auth/process interruption and can truncate a pre-existing selected document. Picker cancellation occurs before copying; there is no independent in-flight cancel/rollback or automatic public-document cleanup. The operator guide must require a fresh file name, disallow overwrite, treat unsuccessful files as unverified, and require close/reopen/original comparison before any original-retention transition. No public partial-file deletion was authorized or performed here.

Independent follow-up Jest **4 suites / 57 PASS / 0 failures**: authProvider, transferWorkspaceController, transferWorkspaceUi, learningTransferService. Evidence: `scratch/transfer-failure-review/hardened-tests.json`. The native Java scratch tests were reviewed (12 synthetic checks, explicit actualAndroidProcessKill=false), not rerun by this reviewer. Android owner/picker/fsync/process death still need separately approved real-device validation.
