# P5 Feedback Reveal & Atomic Coaching Experience

Task: `P5-MVP-09D-I`
Source checkpoint target: `p5-transcript-preview-coaching-ready`

## Product rationale

New AI results no longer enter Answer Note before coaching. Speaking owns answering and the mandatory first coaching pass; Answer Note owns the saved script, reference feedback, repertoire, practice, and history. After a successful submission, the learner remains on Speaking and first sees only the complete recognized transcript. Coaching starts only after the learner taps `피드백 시작`. Only the final coaching-card tap completes the reveal and opens the exact saved Answer Note.

## Speaking-hosted ownership (09D-G)

The canonical route is `Speaking → transcript preview → anchored coaching → exact Answer Note`. Submission persists the result normally but does not select the Answer Note tab. The client retains the exact submitted-answer and note IDs rather than guessing from the latest timestamp. The transcript popup opens automatically; it does not expose the first correction until the explicit `피드백 시작` action.

The native modal keeps Speaking as the selected underlying context and blocks backdrop, swipe, close-button, bottom-tab, and ordinary Android Back bypass. Back moves to the previous coaching point when possible and otherwise remains in the reveal. The coaching card itself is the primary next target. Its secondary hint reads `N / TOTAL · 탭해서 다음`, while the final item announces that tapping opens Answer Note.

On the final tap, the client persists reveal completion, dismisses both overlay layers, and navigates to the exact submitted Answer Note at its normal top state. Attempts to open an incomplete result from elsewhere are intercepted and rehosted in the Speaking modal. Answer Note contains no mandatory-reveal gate and never replays a completed first pass.

Process restart recovery queries the existing SQLite v8 reveal row joined to its owned note and restores the transcript, saved index, and highlight without re-uploading audio, regenerating AI output, or duplicating a result. Fresh submissions still use their exact in-memory IDs. No schema migration was required. A structurally valid result with zero atomic items receives one local generic completion card so it cannot trap the learner; this fallback makes no AI call.

## Transcript preview and reveal phases (09D-I)

The mandatory flow has three explicit product phases: `PREVIEW`, `COACHING`, and `COMPLETE`. They are derived from the existing schema-8 timestamps rather than persisted in a new column: incomplete with `feedback_reveal_started_at = NULL` is PREVIEW, started but incomplete is COACHING, and a completion timestamp is COMPLETE. This keeps app restart and process-death restoration deterministic without schema 9.

PREVIEW renders the stable transcript stage, no source match, no highlight, no coaching card, and no `0 / N` progress. The modal reserves a scroll-safe footer for the single `피드백 시작` CTA. Merely opening, reading, backgrounding, or restoring preview does not start feedback, increment progress, or unlock Answer Note. Tapping the CTA first persists `feedback_reveal_started_at`, then activates the existing anchored first item. A restart before that tap returns to preview; a restart after it restores the saved coaching index and its source anchor. Neither route dispatches AI.

## Atomic feedback rule

AnswerGeneration schema 1.1 remains the stored and server-facing contract. `normalizeFeedbackToAtomicItems()` is a deterministic presentation adapter:

- each non-correction feedback card becomes one atomic item;
- each member of a `corrections` array becomes its own atomic item;
- stable keys use the stored card/correction positions;
- source order is preserved for the selected items;
- the learner-facing limit is 10;
- if more than 10 candidates exist, category importance selects the highest-value ten and lower-value candidates are dropped rather than merged.

No schema 1.2 was introduced. Historical schema 1.0 output remains readable, and schema 1.1 remains exportable with its actual historical structure.

## Source quote matching and fallback

Expression corrections use their stored `original` value as the optional source quote. Matching is local and deterministic:

1. one unambiguous exact match;
2. one unambiguous case/Unicode/whitespace/punctuation-safe normalized match;
3. otherwise no highlight.

Ambiguous and missing matches never guess a span. The feedback item remains visible without a transcript highlight. A quote mismatch is no longer a semantic AnswerGeneration failure and cannot by itself cause an LLM retry.

## First-pass reveal and persistence

SQLite v8 adds `feedback_reveal_state` with a submitted-answer primary key, current progress, started/completed timestamps, and timestamps for auditing state changes. New results insert an incomplete row in the same learning-record transaction. Starting feedback, advancing, and completing are separate writes; opening or leaving the screen never completes it.

The reveal has no skip, view-all, or direct Answer Note action. Previous is available after item one, Next advances through the stored items, and the final action is `연습 대본 보기`. Reopening an incomplete result resumes its highest persisted position. A completed result opens the normal Answer Note directly.

The v7→v8 migration is additive. It creates a completed reveal row for every record already present at migration time, so historical notes are never forced through the new onboarding flow. Notes, scripts, practice ownership, recordings/audio metadata, vocabulary, quality consent, and quality signals are not rewritten.

## Speaking modal and floating reveal model

The mandatory first pass treats the transcript popup as one persistent stage above the Speaking screen. It is mounted once and remains readable while only the active source highlight and internal scroll position change. The coaching item is an absolutely positioned floating card above that popup, not another section appended to a document. A soft neutral scrim, restrained elevation, popup margins, and compact maximum height preserve the three-layer model: Speaking, transcript popup, coaching card.

Moving between cards is deliberately sequenced: the current card exits, its highlight clears, the next safe span is located and gently scrolled inside the popup into the unobscured viewport when needed, the new neutral highlight appears, and the next card lands. Manual transcript scrolling remains available and auto-scroll does nothing when the target is already adequately visible. Previous restores the prior highlight and card; backgrounding, restart, or system Back never marks the reveal complete.

Matched source text is canonical in the transcript. The floating card therefore omits the duplicate `원문` block and never strikes the source through. For an unmatched or ambiguous source, no span is guessed; the card remains usable and may show its stored source quote as a small neutral fallback without strike-through. Abstract core, story-flow, and next-practice cards need no artificial highlight.

Card entry is a one-shot 180–270 ms fade/pop sequence (`0.96 → 1.02 → 1`) and exit is a short 90 ms fade/scale transition. Reduced motion uses immediate state without spring or scale bounce. There is no sound, confetti, animation loop, or new haptic dependency. The card is vertically scroll-safe for larger fonts, and its accessibility label includes progress, coaching title, recommendation, and explanation; navigation controls retain logical focus order.

## Anchored top-to-bottom coaching journey (09D-H)

Mandatory coaching remains hosted by Speaking, but its placement is no longer a generic bottom overlay. `FeedbackAnchorResolver` assigns one of four presentation-only modes without mutating stored schema 1.1 output:

- `OVERALL_START`: at most one meaningful core/question-fit/meaning overview, below the transcript header with no fabricated highlight;
- `SOURCE_ANCHORED`: a uniquely matched source span is highlighted and the card is placed 12dp below its measured native text-line bounds;
- `WRAP_UP_END`: at most one next-practice synthesis, after the final transcript content with no fabricated highlight;
- `SAFE_FLOATING_FALLBACK`: unmatched or ambiguous source-oriented feedback stays visible in a stable neutral position without guessed coordinates.

The display adapter preserves selection quality as a separate concern, then renders the opening overview, source-linked cards sorted by ascending transcript offset, safe fallbacks, and the wrap-up. Next and Previous move the card and highlight as one unit. The transcript scrolls only when the measured source-plus-card region does not fit; bottom padding provides real scroll room without scrolling the underlying Speaking page. Native line measurements, rather than character-count coordinate math, determine the primary placement. Character estimation remains only a safe pre-measurement fallback.

The popup now has a calmer near-white surface, 24dp-class top/side spacing, a stronger title/body hierarchy, a subtle border/elevation, larger radius, and readable line height. The coaching card uses a neutral category pill, the recommended English as its strongest element, a secondary Korean explanation, and compact `N / TOTAL · 탭해서 다음` guidance. Matched cards still omit duplicated source and strike-through. Large-font content remains internally scrollable; TalkBack announces progress, category, recommendation, explanation, and next/final action. Reduced motion keeps identical semantics with immediate/simple-fade state.

## Dominant coaching and attention budget (09D-I)

Feedback selection asks what is most worth correcting, not merely what can be corrected. Before atomic corrections, the model decides whether one issue dominates task fulfillment or communication. Question drift, missing central content, meaning reversal, a missing comparison, or secondary plot/detail crowding out the requested personal reason can become the single first `core_diagnosis`/`OVERALL_START`. A balanced on-question answer receives no manufactured overview.

Candidate priority is question fit/task fulfillment, central meaning or communication clarity, dominant story balance/organization, high-value unnatural spoken English, other material story flow, then optional naturalness polish. Before spending each limited card, the model checks whether another unresolved issue would yield more learner improvement. Optional intensifiers, tiny stylistic upgrades, already-natural sentences made only slightly nicer, minor article/preposition trivia, and textbook grammar details must not displace stronger issues. Dynamic count and the 10-card maximum remain, with no target minimum or padding.

The sanitized park regression protects this attention-budget behavior: a materially test-like opening, wrong collocation, unclear quantity/construction, and broken locative structure outrank an optional intensifier such as changing an already understandable location sentence only to add “right.” The fixture protects issue priority rather than hardcoding those strings into production selection logic. Source-linked presentation is then independently reordered by transcript position.

The opening overview explains what the biggest issue is. The optional final `next_practice` instead gives a concrete next-attempt plan and must not repeat the opening verbatim or act as a second diagnosis. The sanitized movie fixture protects this distinction and ensures long secondary plot explanation with an underdeveloped personal reason is eligible to outrank expression micro-polish. A separate balanced fixture protects the valid zero-overall case.

The new immutable prompt revision is `p5-09d-i-ae62f22`, SHA-256 `ae62f22f37b012915f6c32f3f6625a89d5462c9c678087ddeff130a02594c79c`. Historical `p5-09d-h-9072212` and earlier cases retain their original attribution. Models remain `gpt-transcribe` and `gpt-5.6-terra`; Practice AI remains absent. Repertoire, fact preservation, and soft-validation rules are unchanged.

## Normal Answer Note

After reveal completion, the established learning-center order remains:

1. 연습 대본
2. 피드백
3. 익힐 표현
4. 연습 및 기록

The persistent feedback carousel uses the same atomic adapter, so it cannot reconstruct a multi-correction mega-card.

## Spoken-English, repertoire, and fact rules

The canonical models remain `gpt-transcribe` and `gpt-5.6-terra`; Practice AI remains absent. The deployed 09D prompt remains historical revision `p5-09d-f50a0d1`, SHA-256 `f50a0d1a662e8d5226c728f4eb99b3b4ff03ddf727c169c122335d5fe2784dc4`. New 09D-E generation uses revision `p5-09d-e-7568ce6`, SHA-256 `7568ce6c8de016a19df0a0a86fad9205746fe39352142c12b148434c19820229` after deployment; this checkpoint does not deploy it.

The prompt explicitly prefers natural adult spoken English over textbook-like, formal, written, academic, or literal wording. Repertoire is defined as 1–3 short, portable spoken chunks or patterns—preferably roughly 1–8 words—not copied practice-script sentences. Before selecting an item, the model checks that it is shorter than a normal answer sentence, reusable in several unrelated topics, natural in adult conversation, worth remembering, and supported by the answer or practice script. Topic-specific nouns, long clauses, academic transitions, and mechanically sliced fragments are discouraged. A corrected sentence is not automatically repertoire.

Usage examples should preferably be exact practice-script sentences containing the selected expression as an exact or safely normalized span. A deterministic server normalizer preserves exact provenance when it can map safely, removes duplicate or clearly sentence-like weak items, and never invents a replacement chunk. Expression length, sentence-likeness, and example alignment are soft quality diagnostics: they neither invalidate the otherwise usable AnswerGeneration result nor trigger an LLM retry. It is acceptable to retain fewer than three items, including none, rather than manufacture a weak expression.

The prompt still preserves the learner's supported facts and meaning. Missing details must be requested from the learner, not filled with plausible inventions.

Historical Quality Cases and saved repertoire remain unchanged with their original prompt version/hash. Only newly generated 09D-E cases receive the new attribution.

## Quality Signal locked/edit UX

Before selection, the result-level control shows only `도움됐어요` and `아쉬워요`. Thumbs-down opens a temporary contained modal with the existing eight reasons. A successful save closes the picker and replaces the controls with one compact icon/text summary and `피드백 바꾸기`.

A saved reaction is locked from ordinary tapping. Only `피드백 바꾸기` enters edit mode. Cancelling edit or closing the reason picker preserves the stored reaction and reason. Intentional changes continue to update the same local/server Quality Signal row and cause no AI call.

## Microinteraction and accessibility

A fresh successful save triggers one 250–420 ms capped type-like summary reveal and one Feather thumb scale/shine sequence. Hydrated saved state renders directly and does not replay. There is no sound, confetti, emoji glyph, loop, or new haptic dependency.

Reduced-motion state disables letter-by-letter and scale animation. The saved summary exposes a full TalkBack label including the reaction, optional reason, and edit action. Feedback-card entry uses only a short opacity/translate/scale focus transition. Transcript highlighting uses neutral gray/underline styling rather than error red or transcript-wide strike-through.

## Non-goals

This milestone does not add pronunciation/accent/grammar scores, OPIc prediction, model routing, fine-tuning, audio upload, Golden Set automation, analytics, gamification, per-card reactions, or forced reveal for historical answers. It does not redesign unrelated screens or change 09C consent, privacy, Play Integrity, quota, authentication, revocation, or export semantics. Render deployment and Google Play publication are outside this checkpoint.

## Local validation checkpoint

- TypeScript: pass.
- Jest: 75 suites passed; 822 tests passed and 2 were skipped.
- Focused fixture QA: 3, 6, and 10 cards; long transcript; unique, missing, and ambiguous source; short and long coaching content; large font; reduced motion; and 320dp/Flip-class, 411dp, and wide layouts.
- The 320dp resumed reveal keeps the recommendation, explanation, final CTA, transcript context, and bottom navigation within their safe regions.
- Gateway package: artifact `13d63350555d5b03202130cd6d0f85093497ee880193c306a593478973c8977a`; runtime check passed on Node 24.15.0 from implementation revision `dfa67cc27d5e39251b48a1b01768a0583fe6a73f`.
- Real implementation calls: ASR 0, AnswerGeneration 0, PracticeAnalysis 0.

## Historical 09D-E Play artifact

- Package: `com.justspeak.app`
- Version: `1.0.0-beta.5-play.6` (`versionCode 18`)
- AAB: `.local-beta/09d-e/play-aab/VERORY-internal-v18.aab`
- SHA-256: `BC762165D0C6DC1F46C319951C2174E4AA08E5BB4E38BB4BB0907F659519992B`
- Upload certificate SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`
- Debuggable: `false`
- This artifact was subsequently published as the current v18 Internal Testing build; it remains historical and is not rebuilt by 09D-G.

## 09D-G release boundary

09D-G is client-only. The deployed Render source, prompt revision `p5-09d-e-7568ce6`, models, Quality Signal architecture, and SQLite schema 8 are unchanged. The next candidate is `1.0.0-beta.5-play.7` (`versionCode 19`) and must remain unpublished until explicit approval.

## 09D-G local validation checkpoint

- Focused reveal/routing suites: 6 passed, 51 tests passed.
- TypeScript: pass.
- Full Jest: 76 suites passed; 830 tests passed and 2 were skipped.
- `git diff --check`: pass (line-ending notices only).
- Schema: remains v8; no migration.
- Signed Play AAB: `.local-beta/09d-g/play-aab/VERORY-internal-v19.aab`.
- Package/version: `com.justspeak.app`, `1.0.0-beta.5-play.7` (`versionCode 19`).
- AAB SHA-256: `172DCBB8E06A6BEDEF9CA39EAD4148A14664410896BAE8270B66651EB4690602`.
- Upload certificate SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`.
- Debuggable: false.
- Published: no. Render deployed: no.

A sanitized seven-card fixture was exercised on a local emulator using a same-signature update without uninstalling or clearing storage. It confirmed Speaking remained selected behind the modal, the transcript popup and first coaching card opened automatically, matched text highlighted without source duplication, tapping the title/recommendation/explanation advanced, Previous restored and persisted the prior index, process death restored card 4/7 and its highlight, and final-card tap persisted completion before opening the exact Answer Note. The emulator database was restored from its pre-QA backup afterward.

Expo diagnostics reproduced only the existing non-blocking native/prebuild synchronization advisory and patch-level recommendations (`expo` 57.0.23 → 57.0.26; `expo-asset` 57.0.17 → 57.0.18). No dependency maintenance was included in this client routing milestone.

## 09D-H local validation checkpoint

- Anchor/priority focused validation: 10 suites passed, 97 tests passed.
- TypeScript: pass.
- Full Jest: 77 suites passed; 844 tests passed and 2 were skipped.
- `git diff --check`: pass (line-ending notices only).
- Schema: remains v8; no migration and no stored model output rewrite.
- Prompt attribution: `p5-09d-h-9072212` / `9072212331a0c7425fac9f6add846fa17446299f5ffa267ca00e7f089c2de6c3`.
- Signed Play candidate: `.local-beta/09d-h/play-aab/VERORY-internal-v20.aab`.
- Package/version: `com.justspeak.app`, `1.0.0-beta.5-play.8` (`versionCode 20`).
- AAB SHA-256: `E50F2EF3A4A33F2A1AF9BF07D1E853C8CB4C3774EBBFF356AA9A56B401DE946F`.
- Upload certificate SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`; debuggable is false.
- Sanitized local fixture QA covered opening, unique-source, later-source, safe-fallback, wrap-up, Previous restore, large-font, and 320dp compact-footer states. The active source remains visible above its card, long card content scrolls internally, and the card does not cover bottom navigation.
- Real implementation calls: ASR 0, AnswerGeneration 0, PracticeAnalysis 0.
- Published: no. Render deployed: no.

## 09D-I local validation checkpoint

- Reveal phases: PREVIEW, COACHING, and COMPLETE are derived from the existing schema-8 reveal timestamps; no migration was added.
- Focused preview/coaching/priority validation: 8 suites passed, 80 tests passed.
- TypeScript: pass.
- Full Jest: 78 suites passed; 855 tests passed and 2 were skipped.
- `git diff --check`: pass (line-ending notices only).
- Gateway package build/runtime: pass with the 09D-I prompt contract; no live upstream call was made.
- Prompt attribution: `p5-09d-i-ae62f22` / `ae62f22f37b012915f6c32f3f6625a89d5462c9c678087ddeff130a02594c79c`.
- Signed Play candidate: `.local-beta/09d-i/play-aab/VERORY-internal-v21.aab`.
- Package/version: `com.justspeak.app`, `1.0.0-beta.5-play.9` (`versionCode 21`).
- AAB SHA-256: `9233F290625B1CF3B37D7F9157138FA032C1864DB6D7FBD7444DED7F2E4654A7`.
- Upload certificate SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`; debuggable is false.
- Sanitized emulator QA confirmed transcript-only Preview, explicit `피드백 시작`, no highlight/card/progress before start, Previous restore, six-card mandatory traversal, final exact-Answer-Note transition, Preview restoration after process restart, and item restoration after coaching had started. The emulator database was restored from its pre-QA backup afterward.
- Real implementation calls: ASR 0, AnswerGeneration 0, PracticeAnalysis 0.
- Published: no. Render deployed: no.

## 09D-I deployment checkpoint

The historical READY record above remains the pre-deployment local validation checkpoint. Deployment subsequently completed from source commit `ea92bd3a7cd99d7453113dc47365f683d8777efe` without changing the product source, prompt, models, database schema, or Quality Signal architecture.

- Render: deployed and live with `BETA_ENV=test`, live upstream authorization, health HTTP 200, and readiness HTTP 200.
- Models: ASR `gpt-transcribe`; AnswerGeneration `gpt-5.6-terra`; Practice AI remains absent.
- Prompt attribution: `p5-09d-i-ae62f22` / `ae62f22f37b012915f6c32f3f6625a89d5462c9c678087ddeff130a02594c79c`.
- Google Play: `com.justspeak.app` version `1.0.0-beta.5-play.9` (`versionCode 21`) is published to Internal Testing only.
- Production and Open Testing remain inactive.
- Real Play-installed v21 physical-device acceptance was still pending at this deployment checkpoint.

This checkpoint recorded deployment completion only and did not, by itself, close P5-MVP-09D.

## Final 09D product-owner acceptance and freeze

The product owner subsequently completed and accepted the real Play-installed v21 E2E experience. With implementation READY, the 09D-I Render prompt live, v21 available through Google Play Internal Testing, and the real-device UX accepted, P5-MVP-09D is closed as **PASS / FROZEN** with no remaining 09D blocker.

This final close records product-owner acceptance of the previously implemented, deployed, and exercised v21 experience. It does not claim a new independent device evidence packet, additional device logs, committed screenshots, ADB evidence, or new server evidence beyond the recorded QA and deployment history.

### Frozen canonical experience

- Speaking owns the first coaching experience: record → submit → AI processing → remain on Speaking → transcript popup.
- PREVIEW shows the full user transcript first, with no highlight, feedback card, or progress change, until the user taps `피드백 시작`.
- COACHING shows dynamic atomic feedback with one teaching point per card. Every selected item is mandatory; there is no Skip or View All.
- `OVERALL_START` presents a dominant overall issue without a fake source link. `SOURCE_ANCHORED` follows safely matched transcript spans in source order. `WRAP_UP_END` gives an actionable next-attempt plan. `SAFE_FLOATING_FALLBACK` preserves unmatched or ambiguous feedback without guessing a highlight.
- COMPLETE persists reveal completion, closes the popup, and opens the exact Answer Note. Completed and historical notes do not replay the mandatory reveal.
- Natural adult spoken English, high-value feedback selection, short reusable repertoire, fact preservation, and the compact locked Quality Signal edit flow remain frozen parts of 09D.
- Zero atomic feedback remains a safe local completion-message path rather than a deadlock. Repertoire may legitimately contain zero items rather than invented filler.

### Outside the 09D boundary

P5-MVP-09E-A Question Discovery & Review Pool Foundation is the next unstarted milestone. Deterministic question order, adjacent similar Family/Variant items, excessive `다른 질문` tapping, and discovery/review pool separation belong to 09E-A and are not 09D blockers. No question-discovery or review-scheduler implementation is included in this freeze checkpoint.
