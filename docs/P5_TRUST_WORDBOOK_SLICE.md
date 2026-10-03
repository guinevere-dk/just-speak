# VERORY trust and wordbook slice — offline evidence

Stacked base: `p5-09e-a-discovery-review-foundation` at `777c0ef8d9fa83b8832fd0211f5866e2fca9ac7c`. This change excludes 09EA implementation from its PR diff. The docs-only acceptance commit records the user-reported v22 scope separately.

AI processing copy now distinguishes optional/default-OFF quality consent and local practice. Disclosure version 2, acknowledgement keys, gate behavior, server and consent defaults are unchanged. Audio is ephemeral for requested transcription and excluded from quality collection. Playback uses existing native services with truthful missing-file/general errors, explicit press to retry, rapid-start suppression and stale completion cleanup; speech error events are handled.

Wordbook expansion shows full stored meanings and per-source examples (or an honest missing-example message), questions, dates and mock attribution. Each action selects its exact note/record pair. Ownership is re-read through `getAnswerItems`; missing/foreign pairs stay on the wordbook. Routing uses `openAnswer` and mandatory Speaking reveal. Screen and hardware Back return to the mounted wordbook and FlatList, retaining search/topic/expanded state. The JS test proves hook-state and component identity only; actual native scroll restoration remains unverified. The existing note practice entry is reused. Opening/listening does not create practice counts or recordings.

## Verification (cloud Linux)

- Baseline full Jest: 879 passed / 2 skipped / 12 failed, 77 passed suites / 5 failed suites.
- Final full Jest: 890 passed / 2 skipped / 12 failed, 78 passed suites / 5 failed suites. Exact failure-name sets are equal; no newly failing test. The approved earlier 11-failure report is historical and is not used as an exemption.
- Focused regressions: 20 suites / 188 tests passed (09C, discovery, reveal, security, wordbook, playback and offline practice).
- Baseline and final `npm run typecheck`: passed. `git diff --check`: passed.
- New tests cover playback late resolution/rejection, rapid presses, missing file versus unknown error, native speech events, exact multiple sources, absent examples, missing/foreign records, Android/screen Back, pending reveal, mounted wordbook state, and zero practice counts from navigation. Existing answerLearning offline practice, 09C consent/security, discovery and reveal tests are included in focused regressions.
- Default test boundary blocks external fetch; only local synthetic upstreams are used. No live AI, cloud build, deployment, device install, version/tag or merge. Optional Quality Signal can send nonblocking events: this slice promises zero ASR/AnswerGeneration/PracticeAnalysis from practice, not zero network of every kind.

## Reproduced failures

Eight total failures are related to unavailable historical audio/gold/provider fixtures. Four diagnostics failures are Linux cleanup assertions using a Windows `\\` path separator (`TEST_TEMP_PATH_OUTSIDE_TMPDIR`). No unrelated tests or fixtures were changed.

- `ai-quality/stage1Runner.test.ts` — JM-P1B Stage 1 Guarded Runner & 58-Call Matrix Suite Dry-Run Execution Mode & Gold Manifest Integrity runStage1Benchmark in dry-run mode completes with 0 attempted calls and estimated spend <= $2.00
- `ai-quality/stage1Runner.test.ts` — JM-P1B Stage 1 Guarded Runner & 58-Call Matrix Suite Dry-Run Execution Mode & Gold Manifest Integrity checkStage1RunnerPreflight loads exact 5 human verified transcripts from gold manifest with zero fallback
- `ai-quality/stage1Runner.test.ts` — JM-P1B Stage 1 Guarded Runner & 58-Call Matrix Suite Execution Verdict Separation & Failure Forensics Integrity Dry-run execution exposes execution_verdict = NOT_EXECUTED (dry-run is not execution)
- `ai-quality/stage1Runner.test.ts` — JM-P1B Stage 1 Guarded Runner & 58-Call Matrix Suite Provider Capability & Exact Outbound Model ID Integrity Provider capability snapshot exists and confirms model visibility without secret leakage
- `ai-quality/stage1Runner.test.ts` — JM-P1B Stage 1 Guarded Runner & 58-Call Matrix Suite DeepSeek Model Registry & Planned Canary Preflight (Research Only) DeepSeek preflight reports BLOCKED_MISSING_DEEPSEEK_CREDENTIAL when DEEPSEEK_API_KEY is not set
- `ai-quality/targetedRetestPrep.test.ts` — JM-P1B-MISTRAL-QWEN-TARGETED-RETEST-PREP: Guardrails & Configuration 4. Preflight & Budget Safeguards Preflight succeeds in dry-run mode and returns TARGETED_RETEST_DRY_RUN_READY
- `server/answerGenerationDiagnostics.test.ts` — explicit evaluation capture against a local synthetic upstream invalid output retains raw response and sanitized stage, with no secrets
- `server/answerGenerationDiagnostics.test.ts` — explicit evaluation capture against a local synthetic upstream production path stores no raw response without the explicit observer
- `server/answerGenerationDiagnostics.test.ts` — explicit evaluation capture against a local synthetic upstream successful evaluation stores parsed output and token usage alongside raw response
- `server/answerGenerationDiagnostics.test.ts` — explicit evaluation capture against a local synthetic upstream HTTP/provider failure is classified only in evaluation artifacts
- `server/blindFeedbackComparison08H.test.ts` — the exact five reference inputs and balanced 20-slot schedule are fixed
- `ai-quality/qwenRetest.test.ts` — JM-P1B-QWEN-FINAL-RETEST: Guardrails & Matrix Specification 3. Preflight & Budget Safeguards Preflight succeeds in dry-run mode and returns QWEN_RETEST_DRY_RUN_READY

## Remaining device QA

No supported native preview/browser/device is exposed in this environment; no screenshots were generated. Hook/controller and source evidence is not device evidence. On an authorized device, verify long meaning/example expansion, multiple-source choice, search/topic/expanded-row and exact scroll restoration after both Back paths, local TTS failure/event recovery, missing recording message, rapid play/stop and record/navigation races, and offline practice. Native audio/TTS timing and actual FlatList scroll position still require this device check.

## Playback cancellation review correction

Review confirmed two in-scope issues: an advertised Stop press was discarded while native start was pending, and queued TTS could start after navigation/practice cancellation. The native queued-start weakness existed at the base and is hardened here rather than attributed to this slice as a new regression.

Native `speak()` waits in `withReadyEngine` and only resolves after `engine.speak`; stopping after that promise resolves cannot prevent a late start. `QuestionSpeechModule` now captures a cancellation generation on the same main queue as `stop`, checks it before any queued `engine.speak`, and filters utterance events by active utterance ID on that queue. The shared JS service also guards its awaited pre-stop, preventing a cancelled continuation from enqueuing a later native request. Existing engine, offline voice choice and public service API remain intact. Stale note completion does not issue another global stop that could cancel a newer Home caller. Same-kind Stop is handled before the busy guard for both original audio and TTS.

Focused cancellation/shared-caller checks: 6 suites / 53 tests passed, covering deferred engine readiness, stale completion, both double-toggle Stop actions, shared Home/question/recording callers and utterance filtering. Tests use a native bridge timing model and source guards; they are not Android execution. No `kotlinc`/`gradle` executable or configured Android SDK was available, so no native compile or device run was attempted and no toolchain was installed. Actual first-use TTS initialization, event ordering and record/navigation overlap remain required device QA.

Corrected aggregate rerun after final reviewer findings: **897 passed / 2 skipped / the identical 12 baseline failures**, 79 passed suites / 5 failed suites. Typecheck and diff check passed. The raw baseline, initial-final and corrected-final Jest JSON files are preserved in `/workspace/verory-evidence`, with SHA-256 digests, exact file/test-name sets and equality comparison in `failure-set-comparison.json`. This location is a cloud-workspace evidence artifact, not a repository/device artifact. Native scroll remains unverified.

## Flip5 first-original-playback correction

Parent-reported physical Flip5 QA at `c058135a` passed TTS cancellation, exact three-source wordbook navigation, both Back paths and actual scroll restoration, with existing data preserved after schema 6→8. Those device results supersede the earlier unverified scroll status for that installed head; they are not a device retest of this correction. The parent also reported successful offline Windows Kotlin compilation at that same head. This correction changes no Kotlin or native dependencies.

The first original-recording playback exposed a concrete controller error: `poll()` interpreted `!player.playing` as completion and dropped the player/UI state during startup. In installed `expo-audio` 57.0.5, Android `AudioModule` reads `playing` from `ref.isPlaying`, which can be false while the source prepares or buffers; `AudioPlayer.currentStatus` distinguishes `idle`, `buffering`, `ready` and `ended`. `didJustFinish` arrives in a status event, and native errors are sent in an event while subsequent snapshots contain `error=null`. [Expo Audio status reference](https://docs.expo.dev/versions/latest/sdk/audio/).

The note controller now consumes the existing player's `playbackStatusUpdate` event and polls `currentStatus` as a fallback. Only explicit `didJustFinish`, `ended`, cancellation or error clears the Stop control. Startup, pause and buffering keep the same cancellable player. Error/status-read failures show the generic user-driven retry message; callbacks are guarded by generation plus player identity, and subscriptions are removed on completion/error/cancellation. Prior TTS cancellation is unchanged. No automatic retry, storage, schema, count or audio-file change.

Synthetic tests reproduce a deferred first ready state with repeated polls and confirm the next tap stops rather than creates another player. Additional cases cover pause/rebuffer, event completion, polled ended state, native error, inaccessible status and callbacks already queued at cancellation. Focused broader regression: **11 suites / 117 tests passed**. Full aggregate: **904 passed / 2 skipped / identical 12 failures**, with exact names matching both the frozen `777c0ef8` baseline and previous `c058135a` raw results. Typecheck and diff check passed. New raw JSON, logs and exact comparison are preserved in `/workspace/verory-evidence/startup-final.json` and `startup-failure-set-comparison.json`.

Remaining: parent-arranged build and physical retest of first playback (including a long original recording), Stop during startup/buffering, completion/error handling and record/navigation races at the new head. This executor did not build, install, transfer personal audio, deploy, merge or tag anything.

## Subscribe before native source preparation

Installed `expo-audio` 57.0.5 confirms the early-error race identified in source review: `AudioPlayer.init` calls `setMediaSource` for a non-null constructor source; that method invokes `ref.prepare()`. `onPlayerError` emits an error in a one-shot status update, while subsequent `currentStatus` snapshots return `error=null`. Attaching the controller listener after `AudioService.playAudio()` returns can therefore miss an early decoder error. Exact installed Kotlin excerpts and SHA-256 source hashes, plus package-lock integrity, are preserved at `/workspace/verory-evidence/expo-audio-57.0.5-native-semantics.txt`.

For the note path only, the service now constructs an empty player, runs the controller's before-load hook to attach the status listener, then calls `replace(fileUri)` and `play()`. Native `createMediaItem(null)` produces no source, so the constructor cannot prepare the recording before listener registration. The generation guard rejects cancelled setup before any source is loaded. Terminal events during preparation release the player and cannot be overwritten by the returned promise. Existing one-argument shared callers keep the original source-construction/play route. No native dependency, Kotlin, storage or counter changes.

New integration tests execute the actual AudioService/controller against a synthetic native-player model: error during source preparation with all later snapshots clear, successful unready startup with Stop, cancellation during the awaited file check and legacy shared-call compatibility. Focused: **12 suites / 122 tests passed**. Full: **909 passed / 2 skipped / identical 12 baseline failures**, with exact names matching preserved `777c0ef8`, `c058135a` and `aafa64d` runs. Typecheck/diff checks passed. Raw final JSON and exact comparison: `/workspace/verory-evidence/beforeload-final.json` and `beforeload-failure-set-comparison.json`. Physical retest at the new head remains parent-arranged; no build/install/deployment was performed here.

## Playback ownership audit after async cancellation

The d0ee41e before-load hook was too late to guard shared effects: an old note request could finish its awaited file check after cancellation and release a newer active player or request playback mode before the hook rejected it. The complete path now has an eligibility predicate plus service generation checked before any shared effect, after file/mode awaits, after creation, after listener setup and before/after source/play operations. A newer playback request or recording start invalidates older playback reservations. Cancelled creation releases only its own object; cleanup never releases another active player.

Note cancellation, completion and error cleanup now pass their exact player to `stopPlayback(expectedPlayer)`. A stale player cannot stop a newer owner or invalidate a newer pending request. The existing no-argument stop remains global and invalidates pending playback. Sequential ordinary one-argument playback keeps its prior source/play route; overlapping calls allow the newer request to own playback.

An already-issued native audio-mode call cannot be cancelled by a later JS predicate. Therefore only the two existing AudioService mode calls are ordered: recording reserves ownership before its TTS/permission waits, prevents new playback starts, waits behind prior mode work, then applies recording mode. This preserves existing recording options, prepare/record/save flow and data writes; it does not replace the recording engine. A cancelled queued playback mode is skipped, and a rejected mode does not poison later calls.

Regression coverage includes file resolve/reject after newer playback, file completion after practice starts, mode completion after a newer request, recording-mode ordering, stale status/cancel cleanup, scoped cleanup during a newer file check, cancellation during construction/setup and cleanup with a throwing pause. Focused broader regression: **12 suites / 132 tests passed**. Full: **919 passed / 2 skipped / identical 12 baseline failures**, 80 passed suites / 5 failed suites. Typecheck/diff checks passed; exact failure names match all preserved prior raw runs. Evidence: `/workspace/verory-evidence/ownership-final.json`, `ownership-failure-set-comparison.json` and `ownership-regressions.log`.

The parent build candidate must be superseded by this head before installation. Physical first-playback/error/Stop and record/navigation retest remains parent-arranged. No native source, model, prompt, schema, counters or data files changed; no build/install/merge/tag/deployment was performed in this executor.
