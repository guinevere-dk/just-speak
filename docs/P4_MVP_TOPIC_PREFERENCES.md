# P4-MVP-04 — 연습 주제 선택

Date: 2026-09-22. Starting commit `40212f04b5471d84331696a4fe8fcde303178f2a`, tag `p4-question-catalog-scale-pilot-pass`, branch `p1-ai-quality-spike`.

This is an app topic-preference feature, **not a verified reproduction of the official OPIc Background Survey**. It neither adds survey onboarding nor changes question Family semantics, difficulty, catalog content, audio, or AI selection.

## Semantics and UI

- `ALL_TOPICS` is the default when a user has no preference row. It means every **currently active** Topic, including future additions. It does not store today's 13 Topic IDs as a frozen default list.
- `CUSTOM` stores an explicit list of stable Topic IDs. Effective IDs are intersected with current active Topic IDs. New Topics are excluded until explicitly selected.
- If every saved custom ID is stale or retired, loading deterministically changes the preference to `ALL_TOPICS` and persists the recovery. Valid IDs are retained; stale IDs alongside them are removed. Damaged JSON also recovers to `ALL_TOPICS`. This prevents an empty Home pool.
- Settings shows `연습 주제`, `전체 주제`, and 13 active Topics with Korean labels in an explicit display order. Tapping a Topic while using ALL starts a one-Topic CUSTOM selection; further taps add/remove Topics. The final selected Topic cannot be removed; the screen explains why. There is no first-launch gate or Home survey card. Internal IDs are never shown to learners; an unlabelled future Topic gets a temporary Korean fallback label until authored.
- Stable catalog Topic IDs are persisted, never labels, Family IDs, Variant positions, or UI ordering. Labels may change without changing a saved preference.

## Persistence and migration

The existing local Expo SQLite DB (`just_speak_v1.db`) remains the canonical store. Schema version **5** adds only `topic_preferences(user_id PRIMARY KEY, mode, selected_topic_ids_json)` with a foreign key to `local_profiles`; no settings framework or network store was introduced. Fresh users have no row and therefore receive `ALL_TOPICS`. A CUSTOM row contains stable IDs as JSON. Changing preferences writes only that row. Existing v4 databases gain the table non-destructively; question rows, notes, scripts, attempts, analysis, and audio references are not migrated or rewritten.

Startup loads the preference after the local profile and before Home renders. The selected Home Variant ID is kept if eligible, or moved to the first eligible active Variant when a new selection excludes it. `getEligibleQuestionCatalog` is the single discovery filter: active Families and Variants intersect the enabled Topic pool. Home's existing question cycle and speaking entry operate on its result. The Notes list and all historical read paths do not use this filter. P4 Family/Variant provenance guards still determine answer reuse and stored question identity.

## Automated verification

- Default absent row → ALL, all 25 Families/48 active Variants/13 Topics; no frozen list written.
- CUSTOM HOME+MUSIC → eight active Variants only; no excluded Topic, no immediate repeat, exact Home Variant and Family passed to speaking.
- Synthetic new active Topic → included in ALL and excluded in existing CUSTOM. A missing display label does not reveal its ID.
- Last Topic toggle → prevented. Stale-only or malformed CUSTOM → persisted ALL recovery; mixed valid/stale selection → valid IDs only.
- File-backed SQLite close/reopen → identical CUSTOM mode and stable IDs. Simulated v4 migration adds only the new table, retains the profile, and is idempotent.
- PARK note, AnswerVersion, speaking attempt, audio metadata and history → unchanged after CUSTOM excludes PARK; no gateway fetch. P4 catalog, Family, Home and P3 provenance tests remain green.
- `npx --offline tsc --noEmit`: PASS. Six focused Topic/Home/catalog/Family/P3 suites: **56 passed**. `npm test -- --runInBand`: **35 suites, 473 passed, 2 online-only skipped**. The default Jest network guard observed **0 external attempts**. External OpenAI calls **0**; paid API cost **$0**. `git diff -- artifacts/benchmark`: **0**.

## Physical Android proof

Offline Release built from the current P4-04 source with `android\gradlew.bat -p android assembleRelease --offline`; no Metro, cloud build, microphone recording, gateway, or provider call. Final APK `android/app/build/outputs/apk/release/app-release.apk`: **79,467,346 bytes**, SHA-256 **C6EEA92C6A51C2AA443A6146B09220C371258396574EF5B9BDE3ACB7563E4F5B**, timestamp **2026-09-22 23:05:19 +09:00**. `adb install -r` succeeded on physical Samsung `SM-F731N` (`R3CW70K1F9N`) without data wipe.

1. Before/after installation, all **31 Notes screen text/accessibility entries** matched, including the existing five notes and their practice counts.
2. Settings initially showed `전체 주제`. Selecting only `집` immediately replaced the currently displayed travel question with a HOME question. Adding `음악` and `여행` kept that now-eligible HOME question unchanged.
3. Under CUSTOM HOME+MUSIC+TRAVEL, the current question plus **10 successive `다른 질문` presses** yielded only those Topics, with no immediate duplicate. English/Korean meaning for the selected MUSIC question matched, and `말하기 시작` showed that exact prompt in the existing recall flow. Unit tests establish its exact Variant ID and Family argument; the Release UI does not expose internal IDs.
4. Force-stop and cold relaunch restored the three selected Topics. Home stayed in the filtered pool. The disabled PARK note remained visible with **13 completed practices**, its saved original prompt/audio reference, and saved P3 feedback.
5. Restoring `전체 주제` brought PARK back into Home rotation after 12 `다른 질문` presses. The final APK was installed again after the last source edit; ALL remained selected and the 31 Notes entries still matched the pre-install snapshot. A one-Topic CUSTOM selection visibly refused deselecting its last Topic, then ALL was restored.

Scratch XML and prompt/topic comparison data remain ignored under `scratch/p4-04/`. The APK, scratch evidence, environment files, and unrelated P1B review artifacts are not part of the source checkpoint.
