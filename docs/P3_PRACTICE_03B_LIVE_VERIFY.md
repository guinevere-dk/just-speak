# P3-PRACTICE-03B-LIVE-VERIFY

## Verdict and scope

**P3_PRACTICE03B_PASS**. One new user-spoken, physical-device Recall Speaking attempt was saved and analyzed through the production Android → GatewayAiProvider → local App Gateway → OpenAI path. The live operations were exactly `gpt-transcribe` and a separate `gpt-5.6-luna` PracticeAnalysis. The result survived force-stop and cold relaunch without another OpenAI request. The earlier [03A proof](P3_PRACTICE_03A_RECALL_ANALYSIS_OFFLINE.md) was mock/offline; this report concerns live inference only. No AnswerGeneration, `/models`, billing, benchmark, fallback, or online provider-capability request was made.

## Starting and device identity

- Starting branch/commit/tag: `p1-ai-quality-spike` / `63c6728675cdf50eb64b51275145bbe1e87a289c` / `p3-practice-recall-analysis-offline-pass`.
- Device: `SM-F731N`, ADB serial `R3CW70K1F9N`; standalone Release APK, no Metro. Runtime/mobile source did not change, so no rebuild or reinstall was required.
- Installed build identity from the prior exact install: `android/app/build/outputs/apk/release/app-release.apk`, 79,418,058 bytes, SHA-256 `60434FFE827BB57CDECD60F20BA1CF4F07B670E4596A99AD364C71667BFBD152`, build timestamp 2026-09-22 10:22:19 UTC.
- Existing park note: `note_mu8x4m86_08mjjxi`, family `fam_park_routine`, 10 completed reads and practiced AnswerVersion `av_mu8x4m8c_ki0ep1f`.
- The note moved from 12 to 13 completed attempts. The new top Recall row has device UI timestamp `2026-09-22 11:22:27`, displays **대본 안 보고 말함**, and had **AI 피드백 받기** before analysis. Old mock-analyzed attempt `att_spk_muckch32_xye7je3` was not reused.
- New PracticeAttempt ID and AudioAsset ID cannot be extracted from this non-debuggable Release sandbox (`run-as` refuses access). The distinct new top row, single recording, saved audio, and later first-time live ASR request establish the attempt's identity without inventing IDs. Its AnswerVersion ID follows the same unchanged current version passed by the normal Recall Speaking navigation and historically bound in `completeSpeakingAttempt`.
- The user recorded one new physical microphone answer with the script hidden. The saved audio displayed 126.6 KB, was locally playable before analysis and again after cold restart, and had persisted duration **8.077 s**. No second recording was made.

## Pre-live gate and request construction

- `npx tsc --noEmit`: pass. Focused recall/migration/gateway tests: 4 suites, 29 tests passed. Default `npm test -- --runInBand`: 30 suites, 423 passed, 2 online-only tests skipped; non-loopback fetch attempts 0. `git diff artifacts/benchmark` empty.
- Server-side `.env.local` held a key entry; only presence was checked, never its value. It is gitignored and was loaded only inside the local Node gateway process. The Android client uses `GatewayAiProvider` with no API credential.
- The task-local runner required `OPENAI_UPSTREAM_MODE=live` and `OPENAI_LIVE_AUTHORIZED=1` for its one process. Its outbound fetch gate allowed only `POST /v1/audio/transcriptions` with `gpt-transcribe` and `POST /v1/responses` with `gpt-5.6-luna` plus the canonical `practice_analysis` structured-output name. It counted outgoing requests before sending, capped each operation at 2 and total at 4, and rejected every other endpoint/model. The ignored task-local run ledger stored metadata only. Existing production inference settings, prompts, and strict schema were unchanged.
- Local health showed `upstreamMode=live`, `liveAuthorized=true`; both the gateway call ledger and task-local outbound counter started at 0. ADB reverse connected the device to the loopback-bound gateway.

## Complete external inference-call ledger

| Operation | Model | Attempt | HTTP | Latency | Gateway request ID | OpenAI request ID | Usage | Result |
| --- | --- | ---: | ---: | ---: | --- | --- | --- | --- |
| Transcription | `gpt-transcribe` | 1/2 | 200 | 2,099 ms | `req_asr_recall_mucl791w_z5r83v5vau9` | `req_fd6e400ff3ab4b2e83a57498aeab42b4` | audio 8.077 s | success |
| PracticeAnalysis | `gpt-5.6-luna` | 1/2 | 200 | 8,995 ms | `req_pa_recall_mucl7aqf_wjb4rfle3x` | `req_bb511a5a5c36481a8b6f65173aa9310a` | input 1,053; output 625; total 1,678 tokens | success |

The gateway received **129,663** actual audio file bytes, MIME `audio/m4a`, from the new device recording. This is the exact upload size; the UI rounded it to 126.6 KB. The ASR request ran from 2026-09-22 11:24:44.570 to 11:24:46.669 UTC. The analysis request ran from 11:24:46.786 to 11:24:55.781 UTC. Cached-input tokens were not captured by the current gateway telemetry; this report does not invent a value. The ledger contains exactly two successful external inference requests. There were zero `/models` and AnswerGeneration requests.

## Output, provenance, and semantics

The live RecallTranscriptRaw was non-empty (12 English words in the device view) and mentioned the park/walk question topic. The existing service saves the validated transcript to `practice_attempt_analyses` before constructing/sending the separate PracticeAnalysis request; the gateway timestamps show the second request began after ASR completed. Direct row extraction is unavailable on the Release device, but the live result and transcript were saved and cold-restored. The on-disk SQLite tests verify this stage order and resume behavior.

The PracticeAnalysis request is built from the accepted attempt's question snapshot, historically bound AnswerVersion, earliest initial TranscriptRaw baseline when present, newly persisted live recall transcript, recommended expressions where available, and actual `UNAIDED_RECALL` state. It does not consult the current-answer pointer during analysis. The canonical schema-1.1 validator accepted the live output; a rejected output could not have reached completed/saved UI state. The UI displayed the live transcript, summary, practice state, baseline change, maintained strengths, corrections, and next focus. It displayed no mock-fixture label or raw JSON. An audit of visible result text found no positive acoustic/pronunciation, accent, intonation, stress, or numeric OPIc-score claim. This is end-to-end behavior verification, not an ASR or coaching-quality benchmark.

## Persistence, preservation, and retries

After saving the live result, the app was force-stopped and cold-launched. The same 13th attempt still showed 126.6 KB audio, `대본 안 보고 말함`, and **저장된 피드백 보기**. Opening it restored the saved feedback and transcript; the 32 visible text nodes of the result view matched the pre-restart view exactly. Additional scroll exposed the live coaching sections, and the recording replayed from persistent storage. Gateway and task-local counters remained **ASR 1 / PracticeAnalysis 1 / total 2** after reopening and playback. No retry or fallback was needed.

The initial-story and summary portion of the note view matched before and after live analysis across 19 text nodes. The recall service updates only the attempt-specific analysis table, and existing DB constraints/tests preserve the initial TranscriptRaw, initial learning record, AnswerVersion, accepted attempt linkage, and audio. No user audio or local DB was deleted or reset. P1B benchmark diff remained 0; the three unrelated P1B human-review worktree changes were left untouched.

## Estimated request cost

Using the task's fixed price snapshot: ASR `8.077 / 60 × $0.0045 = $0.000605775`; Luna input `1,053 × $0.20 / 1M = $0.000210600`, output `625 × $1.20 / 1M = $0.000750000`, Luna subtotal **$0.000960600**. Total estimated task API cost: **$0.001566375**. Because cached-input usage was not captured, the estimate prices all input tokens at the uncached rate. Exact account-level billed amount was not independently queried.

## Shutdown and security

The live gateway process was terminated immediately after cold-restore verification; port 3000 stopped responding and ADB reverse was removed. Default source configuration remains mock/fail-closed, with no persistent live flag. Client-source search found zero `OPENAI_API_KEY` symbol files; `.env.local` is untracked and ignored. The key, Authorization header, raw audio, and private full transcript are absent from this report and committed files. The online provider-capability test was not run.

## Final offline regression and checkpoint

Final `npx tsc --noEmit` passed. The focused recall/migration/gateway run passed 4 suites and 29 tests. Default `npm test -- --runInBand` passed 30 suites, with 423 passed and the two online-only provider-capability tests skipped. Its non-loopback fetch guard observed 0 external attempts. `git diff artifacts/benchmark` and `git diff --check` were clean. No production code change was required. This documentation-only checkpoint uses commit message `p3: verify live recall analysis loop` and lightweight tag `p3-practice-recall-analysis-live-pass`; no push.

**P3-MVP-PRACTICE-LOOP = PASS**
