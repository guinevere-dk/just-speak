# P3-PRACTICE-03A-RECALL-ANALYSIS-OFFLINE

## 1. Verdict

**P3_PRACTICE03A_DEVICE_LOCKED** — a new physical-device recording was durably accepted, sent through the Android multipart gateway path, transcribed by mock ASR, analyzed separately, and restored after a cold restart without duplicate requests. The default Jest suite is now offline; current provider accessibility remains untested.

## 2. Existing architecture reused

Reused `Transcription`, `PracticeAnalysis`, `GatewayAiProvider`, `gatewayServer`, `IDatabase`, the existing migration engine, and `NoteDetailScreen` history. Historical `practice_attempts`, `practice_sessions`, `audio_assets`, `answer_versions`, `question_learning_records`, and `PracticeSummary` keep their meanings. No AnswerGeneration operation is invoked by recall analysis.

New code is limited to an attempt-specific analysis table, resumable service, contract 1.1 recall fields, deterministic gateway recall fixture, and focused tests. No new model operation/provider, numeric grade, or pronunciation analysis was introduced.

## 3. Data model

`practice_attempt_analyses` stores:

| Evidence/state | Column |
| --- | --- |
| RecallTranscriptRaw | `recall_transcript_raw` |
| Transcription contract | `transcription_schema_version` (`1.0`) |
| PracticeAnalysis | `practice_analysis_json` |
| Analysis contract | `analysis_schema_version` (`1.1` for recall coaching) |
| Persistent stage | `status` |
| Failure stage | `error_stage`, `error_message` |
| Resume/concurrency ownership | `run_owner` |
| Historical links | `practice_attempt_id`, `answer_version_id` |
| Timestamps | `created_at`, `updated_at`, `completed_at` |

Schema version is **4**. Additive migration supports checkpoint v2. The installed device unexpectedly had a draft v3 table and completed contract-1.0 analysis; a transactional table migration preserves those original rows while introducing `UNIQUE(practice_attempt_id, analysis_schema_version)`. Successful transcript evidence and completed outputs cannot be overwritten by updates. Insert-only conflict handling cannot erase a saved stage.

A database claim prevents two starts in the same mobile process, including separate repository objects, from running together. A new app process can reclaim a stale owner after explicit resume. This ownership design assumes the application's single mobile process, not a multi-process job server. Compatible previously saved transcription is reused even when the analysis contract changes.

## 4. Comparison semantics

The service accepts only a persisted attempt ID, resolves its session/note/family, and uses the attempt's original prompt snapshot and bound AnswerVersion. Current-answer selection is never consulted. Recommended expressions are loaded only from the learning record associated with that exact version.

Baseline is the earliest persisted initial learning-record `transcript_raw`; typed story text is not substituted for ASR evidence. The recall transcript belongs to the accepted attempt. `script_opened = 0` means `UNAIDED_RECALL`; `1` means `ASSISTED_RECALL`, without penalties. Missing baseline uses standalone coaching and rejects improvement claims. Comparisons require quotes present in both transcripts. The scaffold is not a similarity target.

Recall output remains the canonical PracticeAnalysis operation, using backward-compatible optional request context and schema 1.1 output. Initial contract-1.0 records remain readable. Future live serialization includes baseline, historical scaffold, question, recall, expressions, and assistance, but live model execution was not tested or authorized.

## 5. Files changed

- Domain/contracts: `src/domain/types.ts`, `src/ai/contracts/practice-analysis.v1.ts`.
- Persistence: `src/data/schema.ts`, `src/data/recallAnalysisSchema.ts`, `src/data/migrations.ts`, `src/data/repository.ts`.
- Pipeline: `src/services/recallAnalysisService.ts`.
- Gateway: `src/ai/adapters/gatewayAiProvider.ts`, `src/server/gatewayServer.ts`, `src/server/mockRecallAnalysis.ts`, `src/server/serverOpenAiAdapters.ts`.
- UI: `src/features/notes/NoteDetailScreen.tsx`; explicit start/retry, collapsed saved feedback, persisted interruption recovery, and a clear mock-result label.
- Tests: recall loop, migration, gateway, fixture/helper files; existing gateway/security tests now explicitly distinguish multipart transport and unauthorized live mode.
- Docs: this report plus STATUS and IMPLEMENTATION additions.

## 6. Build identity

- Starting HEAD: `088da4b4024dc45737cabae7db4a66823cdd7afe`.
- Starting tag: `p3-practice-recall-speaking-pass`.
- Branch: `p1-ai-quality-spike`.
- Build: `android\gradlew.bat -p android assembleRelease --offline`, using the existing local Gradle cache; `EXPO_NO_DOTENV=1`, live authorization disabled.
- APK: `android/app/build/outputs/apk/release/app-release.apk`.
- Bytes: **79,418,058**.
- SHA-256: `60434FFE827BB57CDECD60F20BA1CF4F07B670E4596A99AD364C71667BFBD152`.
- APK timestamp: **2026-09-22 10:22:19 UTC** / **19:22:19 KST**.
- Installation completed by **2026-09-22 19:23:37 KST**, `adb install -r` succeeded; no app-data wipe.
- Closeout re-ran `assembleRelease --offline` against current source (Gradle reported success and left the unchanged APK bytes/hash above), then `adb install -r` succeeded again at **2026-09-22 19:55:09 KST**; the Node/Jest-only changes did not alter Android bundle bytes.
- Device: **SM-F731N**, serial **R3CW70K1F9N**.
- Metro required: **NO**; no listener on port 8081.

## 7. Gateway mock evidence

Gateway health: `upstreamMode=mock`, `liveAuthorized=false`; bound to loopback and reached through ADB reverse. The mock runner did not load dotenv or a key, and mock server construction does not instantiate live adapters.

The earlier accepted recall attempt was already analyzed by the installed draft. Preserving its successful ASR correctly meant reusing its transcript for contract 1.1; that earlier result was partial device evidence, not a new-audio upload proof:

- Device ASR requests: **0**; ASR request ID: **N/A**.
- Device local audio bytes / gateway received bytes for a new ASR upload: **NOT VERIFIED** (history displays the existing recording as 48.0 KB; this is not an exact-byte transport proof).
- Device PracticeAnalysis requests: **1**.
- Request ID: `req_pa_recall_mucj2kxq_dmgqtr4fsmd`.
- Attempt: `att_spk_mu9fcald_m2ff1di`.
- Historical answer: `av_mu8x4m8c_ki0ep1f`.
- Actual context: `fam_park_routine`, `var_park_1`, `description`, baseline present, `UNAIDED_RECALL` / `script_hidden`.
- Gateway logged context hashes and IDs, not transcript text. Baseline and reused recall had identical hashes, so no improvement was fabricated.
- Live gateway call ledger: **[]**. New gateway OpenAI inference calls: **0**; paid API cost: **$0**.

Automated HTTP tests separately upload eight actual test bytes via the native-upload test stand-in and traverse both real gateway operations. These tests are not presented as physical-device audio proof.

The subsequent **new** physical microphone attempt closed that gap. The user supplied speech on the connected `SM-F731N`; the normal Recall Speaking flow saved the new recording before the explicit feedback action. The script was opened during the attempt, so its recorded assistance is accurately **ASSISTED_RECALL** (`script_peeked`). No quality claim is made about the private speech or deterministic mock transcript.

| New-device evidence | Observed value |
| --- | --- |
| Note / family | `note_mu8x4m86_08mjjxi` / `fam_park_routine` |
| PracticeAttempt | `att_spk_muckch32_xye7je3` (distinct from old `att_spk_mu9fcald_m2ff1di`) |
| Bound AnswerVersion | `av_mu8x4m8c_ki0ep1f` |
| AudioAsset ID | Not directly available from the non-debuggable Release sandbox |
| Durable UI recording | 236.5 KB in saved attempt history, still present after cold restart |
| Local byte count declared in multipart | 242,158 (`file_size_bytes` from the persisted device audio asset) |
| Gateway multipart file bytes | **242,158** |
| MIME / gateway audio SHA-256 | `audio/m4a` / `24e778fecd7f501b84bd8a6825e731625709745bf96688a50f57a2e9d927b2e9` |
| Mock ASR | **1**, `req_asr_recall_muckf2n5_4abyqzu7zpa` |
| Mock PracticeAnalysis | **1**, `req_pa_recall_muckf2p2_n7eemtjanu` |
| AnswerGeneration / live ledger | **0** / `[]` |

The new mock gateway started with both ledgers empty and health `upstreamMode=mock`, `liveAuthorized=false`; ADB reverse exposed only the loopback gateway to the device. The ASR request arrived first with nonzero audio bytes and a new request ID. The later PracticeAnalysis request carried this exact attempt ID, the original question/version links, baseline-present flag and baseline hash, a distinct new recall-transcript hash, and `ASSISTED_RECALL`. The UI displayed the saved recall text and coaching with an explicit mock-result label. The service and SQLite tests verify transcript persistence before analysis; the device evidence shows the saved result and post-restart restoration, although direct SQLite extraction is unavailable on this Release build.

## 8. Persistence / cold restore

After the new APK's migration, all **29** text nodes of the initial note view exactly matched the pre-install snapshot (including original script and initial transcript).

Existing accepted audio → persisted draft transcript reused → explicit analysis button → real HTTP PracticeAnalysis → saved contract-1.1 result → `am force-stop` → cold launch → same note/history → saved feedback opened.

All **31** text nodes in that earlier result view matched before/after restart exactly. Opening the note/history before analysis produced zero gateway calls. Opening the saved result after restart kept totals at **ASR 0 / PracticeAnalysis 1**: zero additional calls.

For the **new** accepted attempt, the expanded result view had **32** text nodes, including saved status, recall text, coaching, and the assisted-recall label. After `am force-stop`, cold relaunch, return to the same note/history, and opening **저장된 피드백 보기**, the 32-node visible text sequence matched exactly. The new mock gateway ledger remained **ASR 1 / PracticeAnalysis 1** and the live ledger remained empty. The saved audio history still showed 236.5 KB. This proves the UI restored persisted output without re-running either operation.

The non-debuggable Release sandbox prevented direct ADB database extraction; device evidence is UI restoration plus gateway ledger. Exact row preservation and JSON equality are separately covered by real on-disk SQLite close/reopen tests.

## 9. Failure/resume evidence

Automated real SQLite test: ASR succeeds → transcript saved → analysis fails → DB closes → DB reopens with stale analyzing owner → explicit retry → completed result.

Totals: **ASR 1 / PracticeAnalysis 2**. A further close/reopen/completed invocation adds **0 / 0** calls. Failed ASR invokes analysis **0** times. Malformed/failed outputs never become completed results. Duplicate concurrent starts produce only one provider pair and one row.

## 10. Provenance / preservation

- Initial TranscriptRaw overwritten: **NO**.
- Initial question_learning_record overwritten: **NO**.
- AnswerVersion overwritten: **NO**.
- Historical PracticeAttempt relinked: **NO**.
- Recall audio overwritten: **NO**; this feature never writes or deletes audio.
- P1B benchmark changes: **0** (`git diff artifacts/benchmark` empty).
- Three pre-existing P1B human-review modifications retained with identical SHA-256 hashes.
- No audio, APK, screenshots, XML, raw logs, credentials, or unrelated P1B changes are included in the implementation commit.

## 11. Validation and procedural deviation

- `npx tsc --noEmit`: **PASS**.
- Final focused recall/migration/gateway run: **4 suites / 29 tests PASS**.
- Initial focused run: **6 suites / 50 tests PASS**; the later installed-draft migration regression is additionally included in final full validation.
- Prior offline full validation: **30 suites / 425 tests PASS**, using an extra Jest setup argument and historical snapshot replay. This is superseded by the final default-suite validation below.
- New recall pipeline tests: **17**; gateway tests: **8**; on-disk recall migration tests: **2**.
- Normal unguarded `npm test -- --runInBand` earlier: **423/424 passed**, with existing `tests/ai-quality/providerCapability.test.ts:48` failing its current model-accessibility assertion. That file and historical artifacts were not changed to hide the failure.
- **Historical deviation:** the first unguarded full run attempted an OpenAI Models API metadata lookup. No model inference was invoked; successful remote metadata completion was not established. This earlier attempted request is not included in the later zero-attempt final-validation claim.
- **Final default suite:** `offlineValidation.cjs` now loads from `jest.config.js`, blocks non-loopback `fetch`, counts attempted external fetches, and fails the suite if the count is nonzero. The two current-provider assertions in `providerCapability.test.ts` are explicitly online-only and skipped by default. `npm test -- --runInBand` passed **30 suites, 423 passed, 2 skipped, 425 total** with **0 external fetch attempts**. No saved snapshot is replayed as current accessibility.
- Manual online-only command: `npm run test:online:provider-capability` (sets `RUN_ONLINE_PROVIDER_CAPABILITY=1`). **Not run in this task**. Current provider accessibility: **not validated**.
- `npx expo install --check` with dotenv disabled and offline mode: dependencies up to date, with Expo's offline-validation caveat.
- Expo Doctor (cached executable after npx registry access failed): **18/21**; config-schema and Directory metadata checks blocked by network, plus existing native-folder/prebuild config-sync warning.
- P1B diff: **0**. No actual OpenAI inference calls; paid API cost **$0**.

## 12. Git checkpoint

Original implementation commit message: `p3: add persistent recall analysis pipeline`. Device-lock closeout commit: `p3: lock offline recall analysis device path`.

PASS tag: `p3-practice-recall-analysis-offline-pass` on the closeout commit. No push. Unrelated user/P1B changes preserved: **YES**.

## 13. Live readiness

**P3-PRACTICE-03B-LIVE-VERIFY = READY**

- The required new physical-audio mock path and cold restore are proven; the default product suite is offline.
- Current live-provider accessibility is deliberately untested and belongs to the separately authorized live-verification milestone.

No real OpenAI call is authorized by this checkpoint.
