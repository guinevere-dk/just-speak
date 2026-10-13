# Backup-only recovery and fixed-source review — 2026-10-13

**Preserved v1 candidate:** current development is the isolated [streaming v2 candidate](VERORY_STREAMING_LEARNING_TRANSFER_2026-10-13.md). No actual user-data transfer is authorized; v1 imports are unsupported by v2. This report/source/builds remain audit evidence.

Production/test source: `04258176d5eaa958be8bf75864d75cfc9821668e`, local branch `codex/local-learning-transfer`. The independent original review remains pinned to `5d0201484d52287c704aa2106eb1f85710b4919d`. This follow-up supersedes the 5d02014 candidate for use; its source, review ZIP and frozen builds are retained for audit. Existing e892272 internal previews and LIVE are preserved. No device or actual user-data operation occurred.

## Independent review and fixes

The separate reviewer examined the fixed 5d02014 implementation diff and reported two defects:

| Severity | Original location | Finding | Current fix |
| --- | --- | --- | --- |
| P1 | `LearningTransferModule.kt:138,167` | Import MIME allowlist and extension switch reject `audio/m4a`, which the actual recorders save (`audioService.ts:199`, `nativeVaultRecording.ts:107`). Export can succeed while reopen/restore fails. | A shared production Java codec accepts `audio/m4a` alongside the existing supported MIME types. Export validates MIME before reading the source, and open/materialize use the same codec. |
| P2 | `LearningTransferModule.kt:199–200` | The original SAF output stream writes/flushes/closes without file synchronization; success does not establish durable storage. | Export opens a descriptor in `wt` mode, writes, flushes, calls `fd.sync()`, and closes the stream before returning success. A synchronization exception fails the export. |

The follow-up reviewer confirmed both code causes were fixed and found no new confirmed defect in the reviewed changes. This is a code-review result, not proof of Android storage-provider support or hardware durability. The [original complete review package](../artifacts/verification-20261013/learning-transfer-independent-review/review-package-manifest.json) remains unchanged.

## Backup alone, original inaccessible

`learningTransferBackupOnly.test.ts` connects the actual production cipher, new shared archive codec and staging state machine through the JVM host adapter to the actual scoped SQLite repository and JS transfer service. The synthetic SDK and picker are explicitly mocked. The Windows registry directory-fsync adapter is also mocked; file force and atomic publication use generated JVM files. Cached host `org.json` differs from the Android platform runtime.

The test exports backup B, invalidates the original session, then makes original reads fail with `ENOENT`. Node reads/stat/lstat/realpath and original DB methods are trapped. The Java adapter rejects access to the original root before any I/O; production `open()` itself takes no source reader. Original fixture files are retained during the test rather than removed. **Node and Java original read attempts are both zero.**

The fresh target starts with no notes. The test compares counts for all 16 transfer tables, semantic contents of every row present, generated expression/feedback JSON, new identities/destinations and SHA-256 of all archived audio. Three source tables have zero rows in this fixture; their zero counts are verified, and this test does not claim a populated example of every table. The generated audio bytes exercise MIME/path/hash handling, not actual audio decoding or playback.

After successful import, **both the entire learning database and registry are closed and reopened with new handles**. The captured data is stable. Importing B again returns the committed receipt without calling materialization or adding rows/files. Other account, wrong password, corrupted tag and truncation are rejected before file materialization/rows. A second scenario interrupts after file publication, then after actual SQL writes; cold DB/registry reopen and retry reuse the published file and avoid duplicate rows/bytes. The original fixture audio hash remains unchanged before generated-fixture cleanup.

This is stronger than a registry-only reopen or an import that can still read the original. It is **not an actual Android app cold-start, uninstall, Play installation or real-user migration result**.

## Verification

- Related transfer tests: **3 suites / 21 PASS**, including the **3 new backup-only integration tests**.
- Full offline coverage at 0425817: **140 suites / 1,648 PASS / 2 intentional skips / 0 failures**. Successful first three 20-suite processes were retained; only the remaining 80 suites ran in fresh five-suite processes. The exact listed and covered sets match with no duplicate coverage. No completed group was rerun unnecessarily.
- TypeScript: PASS. Production cipher9/staging7 standalone checks remain covered by the preceding validation; the current integration additionally compiles and executes the shared production Java code.
- Earlier large-process Jest commands (`--runInBand`, monolithic and 20-suite group) exited with Windows `0xC0000409` before a summary. The exact Node/native runtime cause is unverified. Those incomplete runs are not counted as successful full verification. The completed split reports provide every suite's successful result. The existing wrapper uses PowerShell7 with fake signing inputs only.
- Source-rendered synthetic UI3 remains available in the [prior gallery](../artifacts/verification-20261013/learning-transfer-ui/manifest.json). No UI changed in this follow-up and no actual Flip5 screenshot was captured.

Machine-readable counts, checks, memory measurements, full coverage and new frozen build hashes are in [the evidence summary](../artifacts/verification-20261013/backup-only-recovery/summary.json). Debug APK build PASS in65s; unsigned internal APK/AAB build PASS in64s. Frozen archives contain the new native codec and audio/m4a marker; filename scans found no private key/database/token file. These scans do not prove absence of every possible sensitive byte. Debug signer matches the approved existing certificate. VersionCode32 remains Console-collision-unconfirmed; no artifact was installed or published.

## Local JVM memory boundary

The stress program runs the production cipher/codec on local JDK21 with `-Xmx512m`, sampling used heap every 1ms. Inputs have 12MiB audio, exactly 4MiB logical UTF-8 JSON, and 24MiB accepted authenticated plaintext; valid trailing JSON whitespace raises the exported approximately 20MiB frame to that maximum. It opens, validates and decodes every audio asset. Maximum asset count and maximum individual file size require different shapes.

| Condition | Audio shape | Sampled peak used heap | Result |
| --- | --- | --- | --- |
| Default compact strings | 8MiB + 4MiB | 210,543,248 bytes (200.79MiB) | PASS |
| Forced UTF-16 (`-XX:-CompactStrings`) | 8MiB + 4MiB | 249,976,448 bytes (238.40MiB) | PASS |
| Forced UTF-16 | 1,024 × 12KiB | 527,033,480 bytes (502.62MiB) | PASS |

These are **local JVM observations, not Flip5/ART measurements, a universal worst-case bound, or a reliable phone heap budget**. The sampler can miss short peaks; garbage collection and object representation affect results. Forced UTF-16 is a stress condition, not proof of Android equivalence. The near-512MiB observation shows the full-buffer/Base64 format has substantial memory cost. No streaming format or OOM safety claim was added.

**12MiB remains a temporary cap. Actual user record/audio sizes were not read, and suitability for that user's data is unverified.** Nothing is truncated or partially exported. Larger data and real device memory failures remain release blockers rather than permission to drop records.

## Remaining release and actual-user gates

1. Review the fixed candidate and memory limitation. Actual data size inspection/export/copy, chosen external backup destination/password handling and a same-signer Debug update need the corresponding human authorization. No such operation happened here.
2. Run authorized Flip5 checks for SAF `fd.sync()` support, storage durability, picker, real app restart, playback, record completeness and ART memory. A cache reopen alone is not power-loss durability proof.
3. Publish an approved **restore-capable target** with Console-confirmed version and working same-account login before considering uninstall. Current Play v24 and preserved e892272 do not contain restore. The previous 5d02014 build has the MIME defect and must not be used as a migration candidate. Current Debug and Play signers differ; no safe in-place Debug-to-Play replacement is established.
4. Actual migration/uninstall/fresh Play install and resulting new credentials require separate authorization. Ordinary target initialization creates new registry/install state; backup never transfers server rights or credentials.
5. Strict own-install proof, real SDK verifier/Play billing integration and release gate **2/5** remain unchanged. No LIVE/server/model/prompt/Integrity/build/signing/manifest policy changed in this follow-up. No remote push/merge/Play publish/deploy, payment, paid AI, private upload or user deletion occurred.

The known Library preparation block is preserved. No helper retry, alternative upload or Library write occurred; all evidence is local. Previously denied data/retention paths were not retried or bypassed.
