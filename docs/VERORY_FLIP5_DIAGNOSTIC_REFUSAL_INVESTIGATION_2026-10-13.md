# Flip5 diagnostic refusal: source/evidence investigation — 2026-10-13

This follow-up inspected only local saved evidence, source, the already copied public installed APK, and official Android documentation. **No new device command, retry, install, permission change, cleanup, implementation or build was performed.**

## Exact command and evidence limit

The last failed command was:

```text
adb -s R3CW70K1F9N shell "run-as com.justspeak.app /data/user/0/com.justspeak.app/cache/verory-metadata-native-8dd8c9b21f484d0aa4cac452d13892e9 10351"
```

Saved result: `NATIVE_EXECUTION_FAILED`, exitCode1, permission keyword detection `true`. The detector matched one or more of `permission denied`, `not permitted`, `avc: denied`, `eacces`, `eperm` in stderr. **The raw stderr and which pattern matched were not retained.** Therefore the exact OS sentence, errno and SELinux versus DAC/linker mechanism cannot be recovered from existing evidence; no error text is fabricated and no retry was used to obtain it. Recording only a boolean left this diagnostic limitation.

The native tool's own UID/DB/stat error path prints JSON `METADATA_FAILED` and exits2; success prints aggregates and exits0. The observed no-JSON/exit1 belongs to launch/loading rather than a normal program response. The blocked object is the generated cache executable, not an observed SQLite record query. `run-as pwd` and code write/chmod previously succeeded, so this does **not establish that Android rejected all app-data access**. Learning DB readability itself remains unverified.

The already copied public APK confirms installed targetSdk36, minSdk24, arm64-v8a. [Official Android behavior for target29+](https://developer.android.com/about/versions/10/behavior-changes-10#removed-execute-permission-for-app-home-directory) forbids direct execve from writable app-home files and directs apps to package executable code in the APK. This is consistent with the cache-exec refusal, but is an inference, not the missing device AVC/errno proof. No linker/root/permission workaround is proposed or executed.

The independent Java attempt ended134 without an aggregate result. Its cause also cannot be uniquely reconstructed from the retained filtered fields. It is not a proven database access refusal either.

## Uploaded code files

These names come from the saved local upload state, not a new device listing:

- `cache/verory-metadata-ad77ff5108604f74be70932e73222775.dex`: latest diagnostic Dex,11,196 bytes, mode0400. Local code SHA256 `4b149c24891a0ee19073aba913235d806b3d1f98290e7986fc46e24ca802fae5` matches recorded upload.
- `cache/verory-metadata-native-8dd8c9b21f484d0aa4cac452d13892e9`: arm64 diagnostic ELF/SQLite,1,219,192 bytes, mode0500. Local code SHA256 `a48fbc7e213fe3bee1b1eedef7e60140c153a4a4ada033d34c2287d240a4e2fe` matches recorded upload.
- One initial `cache/verory-metadata-<32hex>.dex` was also uploaded. Its exact random filename was overwritten in the local state when the second Dex was created. It is **unknown**, not guessed or recovered through a device query.

Their uploaded contents are executable code, fixed count/stat query strings and the SQLite library. No user records, query output, audio, authentication data or private keys were embedded/written into the binaries. Current presence/content on the phone was not rechecked; they are expected leftovers of the successful code uploads. No device cleanup occurred after the instruction to stop.

## Existing screens and supported APIs

The note list displays topic/family **answer counts** (`summary.answerCount`, `family.answers.length`). These do not equal a guaranteed total note-row count: multiple answers and legacy notes have different semantics. No whole-note total scalar is currently rendered. The wordbook renders a filtered/virtualized FlatList and has no total counter; counting only the viewport is incomplete, and dumping its content/XML would exceed the numbers-only privacy scope. There is no existing recording file-count/sum/max display or externally callable aggregate endpoint. The Settings version display is available, but no screen was opened in this investigation.

The source already supports numeric SQL `getFirstAsync` and file metadata `File.exists`/`File.size`/`Directory.list` within the app's own process. A reviewed built-in diagnostic could use Android's OPEN_READONLY/query_only and return only counts/bytes under validated owned paths. This describes supported APIs and a possible future implementation; it is **not an instruction to obtain the same protected data by an alternate path now**. No code/API was invoked on the phone or added to the app.

Cold launch is not reliably auth/network inert: `AccountAppBoundary` restores the account, the Firebase provider calls native `current()`, and native `current()` forces `getIdToken(true)`; failure can signOut. That behavior is shared by installed31 and candidate32 (the intervening native change only broadens the internal-Play opt-in gate). Do not weaken verification, launch a cold app or invoke a login/refresh flow merely to get numbers within the current investigation.

Do not use `captureTransfer`, export/verify, stopRecording, UI-content capture, DB copying or missing-file size0 as metadata shortcuts. File.size0 may mean missing/unreadable, so it cannot prove an empty collection or cap fit. Current installation remains unattempted, current counts/bytes remain unverified, and actual8MiB/12MiB suitability remains unknown.

[Structured evidence, paths and source-only conclusions](../artifacts/verification-20261013/flip5-update-preflight-blocked/investigation.json).
