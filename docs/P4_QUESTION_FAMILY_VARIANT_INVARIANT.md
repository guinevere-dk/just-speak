# P4-MVP-02 — Question Family / Variant invariant

## Source audit before implementation

Baseline: `459cdb4f709cc24cdf1bb8fd4e33e0e7576eb5a4`, branch `p1-ai-quality-spike`, tag `p4-mvp-core-entry-flow-pass`.

QuestionFamily = one reusable answer intent (one personal story, opinion, or content scaffold).
QuestionVariant = an alternate prompt asking for substantially the same answer content within that intent.
Topic = broad classification only; it never authorizes note or answer reuse.

The invariant applies to a relevant answer scaffold for the Family. Structural checks cannot judge whether arbitrary user-written text actually answers a question; semantic compatibility is a human-review responsibility.

| Original Family / title / topic | Variant and exact answer task | One reusable answer intent? | Audit | Planned correction |
| --- | --- | --- | --- | --- |
| `fam_travel_desc` / 기억에 남는 여행 장소 묘사 / travel | `var_travel_desc_1`: describe a memorable visited place, its appearance and significance. `var_travel_desc_2`: describe an impressive travel destination and what stands out. | Yes: the same visited place and memorable features. Different detail cues do not require another story. | PASS | Keep IDs, prompts and Family. |
| `fam_travel_exp` / 여행 중 겪은 뜻밖의 문제와 해결 / travel | `var_travel_exp_1`: narrate an unexpected travel problem and its resolution. `var_travel_exp_2`: narrate a difficult travel challenge from start to finish. | Yes: one travel difficulty, sequence of events and outcome. Keep the Family scoped to problem/challenge episodes. | PASS | Keep IDs, prompts and Family. |
| `fam_music_routine` / 음악 감상 습관과 좋아하는 장르 / music | `var_music_1`: music preferences plus usual listening time/place. `var_music_2`: listening routine plus favorite artists or genres. | Yes: habitual listening and preferences; artist/genre is an optional detail cue. | PASS | Keep IDs, prompts and Family. |
| `fam_park_routine` / 자주 가는 공원과 그곳에서 하는 활동 / park | `var_park_1`: a frequently visited park and usual activities. `var_park_2`: a neighborhood outdoor park and its scenery. | Not guaranteed: the frequently visited park can be outside the neighborhood; the neighborhood park need not be visited. Activities and scenery also emphasize different content. | QUESTIONABLE | Retire this mixed Family from new selection; preserve both old variants and all historical rows. Add distinct frequent-park and neighborhood-park Families with new IDs for the same two existing prompts. |
| `fam_home_change` / 현재 집과 어릴 적 살던 집의 비교 / home | `var_home_comp_1`: compare childhood/current homes and key differences. `var_home_comp_2`: describe noticeable differences between those same homes. | Yes: the same two homes and comparison structure. | PASS | Keep IDs, prompts and Family. |

The park repair replaces two active entries, rather than adding new question content. Both new Families need new IDs: leaving either old ID active would silently assume that every existing park note was based on that narrower intent. Existing park notes remain accessible through Notes with their original prompt and answer lineage.

## Source findings

- `UNIQUE(user_id, family_id)` already scopes notes by Family, not topic. AnswerVersion → note and session → answer composite foreign keys already protect answer ownership.
- Home used all `SEED_VARIANTS`, with no active/retired distinction.
- `resolveSpeakingEntry` trusted the caller's family/variant pair. Recall loading fetched an answer by ID without checking its note. Speaking persistence checked only that a variant existed, not that it matched the note's Family; reading persistence had the same Family gap.
- Attempts already store exact variant ID, prompt snapshot, variant version and answer-version ID. P3 analysis resolves the saved attempt and original answer, not the current answer pointer.
- Existing database startup only seeded content on a fresh install; additive content synchronization is required for existing users, without a schema migration.

## Implementation and verification

**Verdict: P4_MVP02_PASS (2026-09-22).**

### Representation and identity

- Keep the existing Family/note/AnswerVersion model and `UNIQUE(user_id, family_id)`. No new table, schema change, or schema-version bump (still v4).
- Add static, reviewable `answer_intent` to each Family and `answer_task` to each Variant, plus `selection_status: active | retired`. These developer fields do not appear in the learner UI.
- Home consumes only active catalog entries. Selection is data-driven; tests cycle catalogs of 1, 3 and 1,001 entries. No topic-based answer lookup or per-Family navigation branch.
- Retain all original 5 Family IDs and 10 Variant IDs with their exact stored fields. `tests/fixtures/p4OriginalCatalog.json` was extracted from starting commit `459cdb4f709cc24cdf1bb8fd4e33e0e7576eb5a4` and checks those identities independently of current seed definitions.
- Retire `fam_park_routine`, `var_park_1`, `var_park_2` from new Home selection. Add `fam_park_frequent` / `var_park_frequent_1` and `fam_park_neighborhood` / `var_park_neighborhood_1`, copying the respective original prompts exactly. `replaces_variant_id` is an audit link only; historical resolution never follows it.
- Result: **6 active Families / 10 active Variants**, or **7 Families / 12 Variants including retained history**. No new question wording or bank expansion. Existing park users prepare new answers for the corrected intents; their old note remains in Notes and can practice its original InitialStory question. No automatic answer cloning or pointer change.
- On fresh and existing database startup, `syncQuestionCatalog` validates and inserts missing rows in one transaction. Existing Family meaning fields and Variant parent/prompt/meaning/version must match; conflicting redefinitions fail and roll back. Adding reviewed content does not require a DDL migration.

### Runtime boundaries

- `resolveSpeakingEntry`: selected Variant must be active and match the supplied Family, prompt and version. Lookup uses exact Family ID; returned note owner and AnswerVersion owner are checked.
- `loadRecallQuestionContext`: answer must belong to the note; question must belong to its Family; an override must match the stored prompt/version. Load failures show an error and return action before recording controls.
- InitialStory creation, reading/speaking acceptance and learning-record persistence reject incompatible Variant/Family or AnswerVersion/note associations. Retired mixed-family notes accept only their original story Variant for new practice.
- P2 checks Family/Variant identity before invoking any provider. This closes an exposed correctness gap without changing the provider workflow.
- PracticeAttempt retains `question_variant_id`, `prompt_snapshot`, `variant_version`, and `answer_version_id`. P3 analyses still read the saved attempt's answer rather than the current answer pointer. No historic record or audio reference is rewritten.

### Automated evidence

| Check | Result |
| --- | --- |
| `npx --offline tsc --noEmit` | PASS |
| Catalog / invariant / Home / SQLite / migration / recall focused run | PASS: 66 tests before one additional provider-boundary test; final invariant suite independently passed all 8 tests |
| Final `npm test -- --runInBand` | PASS: 33 suites, 452 passed, 2 online-only tests skipped |
| P3 reading, speaking, analysis and analysis migration regressions | PASS in full run |
| Same Family A1/A2, then explicit v1 → v2 switch | Same note/current answer reused; each attempt retains exact Variant and original v1/v2 association |
| HOME description vs HOME comparison fixture | Comparison enters its own preparation flow; description answer never reused; forged Family pairs and cross-note answers rejected |
| Old park DB fixture → current catalog, repeated startup | Rows in notes, stories, answers, sessions, attempts, P2 records, P3 analyses, audio and current pointers identical; original prompt/answer restored; no migration action; foreign-key check empty |
| Wrong Family before P2 invocation | All three provider spies uncalled; no history writes |
| Historical reparent/prompt-edit attempts | Rejected without persisted changes |
| `EXPO_OFFLINE=1 npx --offline --no-install expo install --check` | Dependencies up to date; Expo warns offline validation is less reliable |
| `npx --offline --no-install expo-doctor` | Unavailable: `ENOTCACHED`; cache-only lookup, no download or network retry |
| `git diff --check` / `git diff -- artifacts/benchmark` | Clean / zero diff |

Default Jest's external-fetch guard reported zero external attempts. Local mock gateway tests and rejected authorization fixtures run in-process/on loopback; their `mode: live` log text is not an upstream invocation. No live gateway was started for device verification, no external provider called, and no online research performed. External network attempts **0**, external OpenAI calls **0**, paid API cost **$0**.

### Release build and physical device

- `android\gradlew.bat -p android assembleRelease --offline` → **BUILD SUCCESSFUL** (35 seconds).
- Build-time HEAD: `459cdb4f709cc24cdf1bb8fd4e33e0e7576eb5a4` plus this task's P4-02 changes. Application source was unchanged between this build and the final checkpoint; later edits were documentation only. Final source commit is resolved by lightweight tag `p4-question-family-variant-invariant-pass`.
- APK: `android/app/build/outputs/apk/release/app-release.apk`; **79,431,082 bytes**.
- SHA-256: `6CAC00EA8E3CA245568A25E957213552B465E14623B30339F4374176B83AEC83`.
- Timestamp: **2026-09-22 21:23:16 +09:00**.
- Device: Samsung Galaxy Z Flip 5, `SM-F731N`, serial `R3CW70K1F9N`.
- `adb install -r` → **Success**. No uninstall, data clear or DB reset. Force-stop/cold start also verified.
- Metro required at runtime: **NO**. No listeners on local gateway port 3000 or Metro port 8081 during verification. The build's local JS bundling step is separate from a runtime Metro server.

| Physical observation | Evidence |
| --- | --- |
| Existing notes retained | Same 5 notes before/after installation; 23/23 visible text nodes identical, including home 10 reads, park 10 reads + 3 recalls, travel experience 1 read |
| Same-Family reuse | `var_travel_desc_1` and `var_travel_desc_2` enter recall with their own exact English prompt and the identical existing Udo Island answer |
| Different Family / same travel topic | `var_travel_exp_1` opens its existing train-ticket-loss answer, not the Udo answer |
| Corrected park intents | Both questions enter InitialStory with empty answer fields, distinct titles and exact original prompt wording; mixed historical note not reused |
| P2/history restored | Park answer/P2 screen 29/29 text nodes and history screen 29/29 text nodes identical; original 886.0 KB recording reference remains verified; recall audio references remain visible |
| Stored P3 analysis restored | Expanded latest saved feedback screen 32/32 text nodes identical. Lower analysis text also preserved; a scroll-position difference includes one additional original-story node after installation |
| Legacy practice usable | Recall from the existing park note shows its original `Describe a park you frequently visit...` question, with no remapping to a new catalog ID |
| Counts after navigation and cold restart | Original 23-node note list/counts identical; no new practice, story or recording saved |

Device checks establish visible prompts, scripts, history and restored analysis. The non-debuggable Release does not expose internal SQLite IDs through the UI; exact ID/row preservation and answer-version lineage are proven separately by real-SQLite integration tests. No microphone recording or AI request was needed. Screenshots/XML remain under ignored `scratch/p4-02/` and are not committed.

### Checkpoint scope and remaining work

Only P4-02 source, tests and documentation belong in commit `p4: enforce question family variant semantics`; lightweight tag `p4-question-family-variant-invariant-pass`. No push.

Three unrelated P1B human-review working files remain unstaged and byte-identical to the start:

| File under `artifacts/p1b-stage2/stage2_screening_1789824272596/human_review/` | SHA-256 |
| --- | --- |
| `human_audit_decisions.json` | `0D907BBA7A8F69BA1DB8DE62221EB3E73A0E4D61F479C7011A7FD101453641AD` |
| `stage2_ai_assisted_final_review.json` | `B14B5998CDC53E6B1EC9FFD4AB80D855D215B8EB4FA474098A42F92DCE5C1852` |
| `stage2_review_audit_summary.json` | `97CCB00BB7D28BF85FA75FD763D1EF506FF3EEEDB8862E2327A2B92DCCF85364` |

Next recommendation: **QUESTION-CATALOG-SCALE**. Identity rules, active selection and additive synchronization support expansion; each proposed Family still needs human semantic review. Current prompts remain development fixtures with `production_eligible = 0`.
