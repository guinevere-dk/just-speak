# Source-only investigation and safe aggregate diagnostics

Source `13cdeaaa38333d2660379a2371fe55f5df54f2f1` on `codex/offline-metadata-diagnostics`. [Verification summary](../artifacts/verification-20261013/metadata-safe-diagnostics/summary.json).

This follows the installed v32 result at `9ce104c`: one approved numeric-only attempt displayed the generic `metadata-unavailable` message. That evidence contains no underlying exception, stage or numeric snapshot. It cannot establish access denial, database/schema state, actual counts or audio bytes. No further device command, installation, user-data query, login, credential operation, backup, playback or remote action was performed for this investigation.

## Confirmed source defect and its limits

The old module called `SQLiteDatabase.execSQL("BEGIN")` after opening OPEN_READONLY and enabling query_only. Android SQLiteSession reinterprets raw BEGIN as EXCLUSIVE; it is not the DEFERRED read transaction used by the earlier Node/better-sqlite3 fixture. The previous host test therefore missed an Android-specific mismatch. This is a confirmed code defect and a plausible v32 failure path, not proof of the actual Flip5 cause. See [Android16 SQLiteSession executeSpecial](https://raw.githubusercontent.com/aosp-mirror/platform_frameworks_base/android16-release/core/java/android/database/sqlite/SQLiteSession.java).

Local code uses API35+ `beginTransactionReadOnly()` and `endTransaction()`, preserving OPEN_READONLY, query_only and the custom corruption handler. Android implements this API as a DEFERRED read-only transaction; see [SQLiteDatabase read-only API implementation](https://raw.githubusercontent.com/aosp-mirror/platform_frameworks_base/android16-release/core/java/android/database/sqlite/SQLiteDatabase.java). SDK<35 and missing runtime API return SDK_UNSUPPORTED without a writable/raw-SQL fallback. This narrows this opt-in diagnostic feature to API35+; publishing variants, ordinary app minimum SDK24 and existing flags are unchanged. No new APK was built or installed, so the phone still has the previous v32 implementation.

## Prerequisites checked in current source

| Prerequisite | Verified source condition | New safe failure |
|---|---|---|
| Entry gate | Explicit Debug metadata flag plus existing vault/Google/canary flags; no normal app evaluation before continuation | GATE / GATE_CLOSED or SDK_UNSUPPORTED |
| DB path | App files canonical root + SQLite/just_speak_v1.db; Expo SQLite's default directory and database.ts filename match | DB_PATH / DB_MISSING, PATH_UNSAFE, ACCESS_DENIED or IO_FAILED |
| DB file | Own UID, regular file, single hardlink, no symlink/canonical mismatch; existing-only open | DB_PATH / PATH_UNSAFE |
| DB open | OPEN_READONLY + NO_LOCALIZED_COLLATORS; corruption handler throws instead of deleting | DB_OPEN / DB_OPEN_FAILED, DB_CORRUPT, ACCESS_DENIED or SQLITE_FAILED |
| Read snapshot | query_only; API35 read-only DEFERRED transaction; no raw BEGIN/ROLLBACK | READ_SNAPSHOT / READONLY_VIOLATION, SDK_UNSUPPORTED or SQLITE_FAILED |
| Schema | CURRENT_SCHEMA_VERSION=8; metadata requires PRAGMA user_version=8; does not run migration | SCHEMA / SCHEMA_UNSUPPORTED |
| Tables | Fixed 16 learning tables plus question_families/question_variants must exist; table names never returned | TABLES / TABLES_UNSUPPORTED or SQLITE_FAILED |
| Vocabulary | Fixed scalar JSON aggregate; unsupported JSON function still yields unknown wordbook, not zero | VOCABULARY / SQLITE_FAILED for other failures |
| References/audio | Bounded fixed roots Audio and just_speak_recordings; lstat/list only, own UID, no links/foreign paths | REFERENCES, REFERENCED_AUDIO or STORED_AUDIO / typed safe code |
| Owner registry | Separate noBackup/verory_local_vaults, registry + marker; metadata does not open/read/initialize it, restore auth or bind an owner | Not a prerequisite of this all-local aggregate route |
| JS result | Closed numeric success schema or closed failure envelope; contradictions/unknown fields rejected | BRIDGE / SNAPSHOT_INVALID or DIAGNOSTIC_INVALID |

The source conditions above are not observations of the device's actual DB, file modes, schema, owner marker or permissions. Existing app UID/first-install continuity is package evidence only. No ownership registry fallback, migration, authorization relaxation, alternate directory or permission retry was introduced.

## Diagnostic transport and stop behavior

Native failure resolves only `{failure:{version:1,type,stage,code}}`, with 17 fixed codes and 13 fixed stages. Semantic types are CONFIGURATION, STORAGE, DATABASE, FORMAT, LIFECYCLE and INTERNAL. Errno EACCES/EPERM, SecurityException and SQLiteAccessPermException map to ACCESS_DENIED. Generic cannot-open and IO errors remain DB_OPEN_FAILED/IO_FAILED rather than being guessed as access denial. Negative directory listing remains DIRECTORY_UNREADABLE; it does not assert a permission cause. No raw paths, errno values, messages, stack traces, Throwable/cause objects, identities, SQL, row contents or partial counts cross the bridge. No application log or diagnostic file is written on the device.

JS validates exact failure keys, enum membership, type/code agreement and version; malicious/unknown payloads become DIAGNOSTIC_INVALID. Legacy native rejection becomes NATIVE_FAILURE_UNCLASSIFIED without reading error message/code/stack/userInfo. Invalid numeric success becomes SNAPSHOT_INVALID. All displays are created from the closed constants. Error cleanup preserves the first failure rather than replacing its stage with a second cleanup error.

The Debug page shows the safe type/stage/code. Any failed inspection locks both inspection and normal-app continuation for that mounted page, including cached handlers before repaint. ACCESS_DENIED adds an explicit stop/no-alternate-path notice. It does not auto-retry, request credentials, enter account initialization or grant extra permissions. Closure/unmount guards prevent late error writes.

## Local verification

- TypeScript PASS; `git diff --check` PASS.
- Five related suites / 34 PASS: numeric bridge, safe diagnostics, offline UI, normal app discovery and existing ownership startup assertions.
- Java diagnostic checks2 PASS, exhaustively covering 17 codes × 13 stages with constant message/no cause/no stack; existing file policy checks9 PASS.
- The actual aggregate SQL runs against an existing host SQLite opened readonly, with DB bytes unchanged and writes rejected. A clearly labeled Android semantic model makes old raw BEGIN select EXCLUSIVE and fail; explicit DEFERRED reads pass. It does not execute Android framework code.
- API signature verified in installed android-36 SDK; final Debug Kotlin compile PASS. No assemble/bundle task, new APK, emulator/device operation or Android runtime assertion was performed.

The previous full142/1661 run belongs to the prior candidate. This targeted validation is for the new local diagnostic changes; no full-suite result or actual phone success is inferred. The remaining blocker is observing a safe diagnostic code on a separately approved future native build/run. Until then, actual failure cause, counts, byte totals and cap-fit remain UNVERIFIED. An ACCESS_DENIED result must stop, never trigger an alternate access path.

## Subsequently authorized corrected validation

One corrected APK update and one offline aggregate were subsequently authorized and completed; prior no-device statements describe the source-only phase. Full143/1669 PASS/2 skips and actual successful DB aggregation are recorded in [the corrected validation report](VERORY_FLIP5_DIAGNOSTIC_UPDATE_2026-10-13.md). Recording references remain21 unsafe, so transfer fit is unverified. No additional aggregate or update was attempted.
