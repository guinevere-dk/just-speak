# P4-MVP-03 — Question catalog scale pilot

Date: 2026-09-22. Starting checkpoint: `076c39ca913c64a304b5eb99a20a9556e56ce039`, tag `p4-question-family-variant-invariant-pass`, branch `p1-ai-quality-spike`.

## Scope and result

The received P4-03 request specified the mission and steps 0–6, ending during the topic-coverage paragraph. The **first-pass authoring state** had **24 active Families, 48 active Variants, 13 Topics**, with two variants per active Family. The subsequent independent P4-03B audit and final freeze state are recorded at the end of this report.

The pilot adds **18 Families and 38 originally written prompts**: two new prompts extend the corrected park intents, and 36 prompts belong to the 18 new intents. The original 7 Family IDs and 12 Variant IDs, including retired records, retain their meanings. See [all prompts, Korean meanings and the 24-Family semantic audit](P4_QUESTION_CATALOG_PILOT_CONTENT.md).

## Organization and authoring rules

- `src/data/questions/index.ts` combines 13 coherent topic packs. `pack.ts` supplies common metadata for reviewed original content; IDs remain explicit literals. `seedData.ts` retains compatibility exports and the pre-existing development answer samples.
- New Family IDs use `fam_<topic>_<answer_intent>`; new Variant IDs use `var_<topic>_<answer_intent>_<n>`. Numbers are explicit stable suffixes, never array positions. Titles, ordering and pack moves cannot generate or rename IDs. Old naming conventions remain untouched.
- `QuestionFamily` remains one reusable answer intent; `QuestionVariant` remains alternate wording for that intent; `topic` remains classification only. No Family is inferred from topic alone.
- Reuse the existing closed `task_type` field for internal archetypes. Add `routine`, `problem_solution`, `change_over_time`, `preference_reason` alongside the existing `description`, `experience`, `comparison`, `roleplay`, `opinion`. Existing values remain unchanged. `answer_task` stays Variant-level prose explaining exactly what the prompt asks; no duplicate archetype field was added.
- These labels are internal authoring aids, not an official OPIc taxonomy. The pilot is neither an exhaustive official bank nor a claim of official exam wording.
- Structural checks cover duplicate IDs and active prompts, missing parents, empty prompts/meanings/intents, task types, versions, review/source flags, inactive parents and empty active Families. They do not infer semantic equivalence. Every proposed pair still requires content review.
- New content goes into its topic pack and automatically reaches selection and database synchronization. There are no new screens, ID switches, schema migrations or hardcoded 48-question navigation rules. Existing generic tests exercise selection with 1,001 temporary entries; the product contains only the pilot content.

## Original authorship and review status

No web browsing, question-bank copying, commercial scraping or external sources were used. Codex authored the 38 new prompts and reviewed the full pilot's task compatibility, English wording and Korean meanings. This is an in-task editorial review, not independent human review or official certification.

New prompts use `source_type = original_app_authored`. Original seed prompts retain `source_type = original_development_fixture` permanently. The 48 reviewed active prompts use `review_status = pilot_reviewed` and `production_eligible = 1`; here eligibility means suitable for this app's MVP pilot. Retired park prompts keep `development_only` / `0`.

The review flags are mutable editorial metadata, distinct from question identity. `syncQuestionCatalog` may update only `review_status` and `production_eligible` after verifying the existing ID, parent, prompt, Korean meaning, version and original source. All inserts and review updates share one transaction; any identity conflict rolls them all back. No question identity, prompt snapshot, user note, answer, practice history, analysis or audio reference is rewritten. Schema version remains **4**.

`tests/fixtures/p402Catalog.json` records the complete starting catalog directly from the P4-02 source before modularization. Earlier P4-02 identity tests now exclude only the two intentionally mutable editorial fields; every original ID, source, prompt, parent and version remains protected.

## Validation

- `npx --offline tsc --noEmit`: PASS.
- Focused catalog/Family/Home/contract tests: PASS; scale tests additionally cover content limits, source/ID preservation, full Home cycling, reordered packs, all 24 Family note boundaries, production HOME description versus comparison, P4-02 startup compatibility, and atomic rollback of review changes.
- `npm test -- --runInBand`: **34 suites passed; 463 tests passed; 2 online-only tests skipped**. P2/P3 regressions remain green. Model benchmark runners and online capability commands were not invoked.
- `EXPO_OFFLINE=1 npx --offline --no-install expo install --check`: dependencies up to date (offline reliability warning). `expo-doctor` is not locally cached, as established in P4-02; no package fetch was attempted for it.
- External application AI calls **0**; paid API cost **$0**. No live gateway, transcription call or model benchmark run. The default offline test guard observes zero external fetch attempts; local mock gateway unit tests are not external provider calls.
- `git diff -- artifacts/benchmark`: zero. The three pre-existing P1B review files remain unrelated and untouched.

## Device verification

- Local command: `android\gradlew.bat -p android assembleRelease --offline`, with Expo offline mode and telemetry disabled. **BUILD SUCCESSFUL**, 17 seconds. No cloud build.
- Build source: starting HEAD `076c39ca913c64a304b5eb99a20a9556e56ce039` plus this P4-03 working tree. No application source edits followed the build.
- APK: `android/app/build/outputs/apk/release/app-release.apk`, **79,455,338 bytes**, SHA-256 `2B58636272C1273CE1F20C52117029F32B25599C487795462BD8B27C427B862C`, timestamp **2026-09-22 21:59:57 +09:00**.
- Physical Samsung Galaxy Z Flip 5 (`SM-F731N`, `R3CW70K1F9N`): `adb install -r` succeeded. No data clear, uninstall, microphone recording or AI request. No runtime Metro required; local ports 3000/8081 had no listeners.
- Before/after installation: all **23 note-list text nodes identical**, including the existing 5 notes and their counts. The park history screen's **29 text nodes also identical**, including 10 reads, 3 recalls, original question snapshot, 886.0 KB original audio reference and recall audio reference.
- Home displays both new current-home variants and home relaxation variants, continuing beyond the old 10-question range through the new park wording and neighborhood questions. New English/Korean content renders within the unchanged layout, including the longer neighborhood-change prompt.
- Existing HOME comparison note remains present. Starting `var_home_current_description_1` opens InitialStory with the exact selected prompt and an empty script field, proving that the existing HOME comparison answer is not silently reused by topic.
- Stored park P3 feedback opens with its saved transcript and analysis UI; no new provider request. Force-stop/cold-start restores the same 23-node note list and counts.
- Physical checks establish UI-visible identity, retained history and content rendering. Exact DB IDs/rows, review-only updates, all-48 selection and all-24 note boundaries are verified by SQLite/unit tests; internal IDs were not extracted from this non-debuggable Release.

Local XML/screenshots/helper scripts stay in ignored `scratch/p4-03/` (or `scratch/`). No APK, audio, environment file or P1B artifact belongs in the source change.

## Preserved unrelated working files

All three P1B files retain their starting SHA-256 values:

| File under `artifacts/p1b-stage2/stage2_screening_1789824272596/human_review/` | SHA-256 |
| --- | --- |
| `human_audit_decisions.json` | `0D907BBA7A8F69BA1DB8DE62221EB3E73A0E4D61F479C7011A7FD101453641AD` |
| `stage2_ai_assisted_final_review.json` | `B14B5998CDC53E6B1EC9FFD4AB80D855D215B8EB4FA474098A42F92DCE5C1852` |
| `stage2_review_audit_summary.json` | `97CCB00BB7D28BF85FA75FD763D1EF506FF3EEEDB8862E2327A2B92DCCF85364` |

The first P4-03 request did not include a commit message/tag instruction; its implementation initially remained in the working tree. P4-03B later supplied the explicit freeze checkpoint below.

## P4-MVP-03B independent audit and freeze

The second-pass reviewer re-read all 13 packs and the 48 active English/Korean prompt pairs from source, challenged all 24 first-pass Family groupings, and found one genuine failure: `fam_travel_exp` combined an unexpected problem requiring resolution with a broad difficult trip challenge. Its existing Family and two Variant IDs, prompts, source labels and historical note ownership remain intact but inactive. Two new, narrow one-Variant Families reissue those original fixture wordings with new stable IDs; no original text is relabeled as app authored. The new Families never inherit the old note's `AnswerVersion` automatically. [The separate second-pass audit ledger](P4_QUESTION_CATALOG_PILOT_CONTENT.md#second-pass-independent-semantic-audit--p4-mvp-03b) documents all 48 active Variant IDs, 25 Family verdicts, cross-Family collision decisions and exactly five highest-risk Families.

Final active catalog: **25 Families / 48 Variants / 13 Topics**. Retired: **2 Families / 4 Variants**. Internal task types among active Families: description 8, routine 5, experience 4, problem_solution 4, preference_reason 2, comparison 1, change_over_time 1. Active verdicts: **25 PASS / 0 QUESTIONABLE / 0 FAIL**. The P4-03 batch contributed **38 newly written prompts**; second-pass prompt wording edits **0**, Family splits **1**, merges **0**. No audio, survey, provider or gateway feature was added.

The P4-02 fixture and migration tests confirm immutable Family/Variant IDs, parentage, original English/Korean wording, source labels and prompt snapshots. Retirement changes only catalog selection status and editorial `review_status`/`production_eligible`; the DB sync checks old identity before updates. A test creates a prior travel note, performs the expanded sync twice, and verifies the old story and prompt remain while both new travel Families open a new InitialStory. A transaction test rejects an old ID with a changed prompt, parent Family or source and rolls back all inserts and review updates. The corrected park split and P3 provenance guards remain covered. Home tests cycle all 48 current questions and reorder packs; the existing generic test cycles 1,001 synthetic variants without a hardcoded pilot size.

Validation after the correction: `npx --offline tsc --noEmit` **PASS**; six focused catalog/Family/Home/P3 suites **66 passed**; `npm test -- --runInBand` **34 suites, 465 passed, 2 online-only skipped**. The default Jest guard rejects nonlocal `fetch` and observed **0 external network attempts**. Application external OpenAI calls **0**, paid API cost **$0**, benchmark diff **0**. The three unrelated P1B file hashes remain the same as above.

Runtime catalog source changed, so `android\gradlew.bat -p android assembleRelease --offline` rebuilt successfully and `adb install -r` installed the result on the same physical `SM-F731N` without clearing app data. Final APK: **79,455,886 bytes**, SHA-256 **638982B2230EBB1DC474D8FAD97BE370F7D1D94D8F5BBE3F39D9EE9D30C6FAF4**. Before/after install, the Notes list's **31 visible text/accessibility entries**, old travel note's **30 entries** and park history's **35 entries** matched exactly. The old travel note still showed its user-written v2 answer and one completed read; park P3 saved feedback reopened. Home showed the corrected travel problem and challenge prompts with matching Korean meanings. Each opened an empty InitialStory despite the old travel note, while the second destination-description Variant opened the existing same-Family recall flow. A cold restart left the Notes list identical. UI checks do not expose internal DB IDs; the SQLite tests establish the exact identity and transaction properties.

Git freeze: stage only P4-03/P4-03B code, tests and docs; exclude APK, scratch evidence and all unrelated P1B artifacts. Required one-commit message: `p4: scale validated question catalog`; lightweight tag: `p4-question-catalog-scale-pilot-pass`. No push.
