# P5 Feedback Reveal & Atomic Coaching Experience

Task: `P5-MVP-09D-E`
Source checkpoint target: `p5-feedback-reveal-polish-ready`

## Product rationale

New AI results no longer open as an already-finished Answer Note. The learner first sees the ASR transcript, then every selected coaching point one at a time, and only after the final point moves to the practice script and normal Answer Note. This preserves VERORY's question-note model while making the transition from the learner's own speech to the improved script understandable.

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

## Floating reveal model

The mandatory first pass treats the transcript as one persistent stage. It is mounted once and remains readable while only the active source highlight and scroll position change. The coaching item is an absolutely positioned floating card inside a bounded stage, not another section appended to the document. A soft neutral scrim, restrained elevation, and compact maximum height detach the coaching card without hiding the transcript or bottom navigation.

Moving between cards is deliberately sequenced: the current card exits, its highlight clears, the next safe span is located and gently scrolled into the unobscured viewport when needed, the new neutral highlight appears, and the next card lands. Manual transcript scrolling remains available and auto-scroll does nothing when the target is already adequately visible. Previous restores the prior highlight and card; leaving or using system back never marks the reveal complete.

Matched source text is canonical in the transcript. The floating card therefore omits the duplicate `원문` block and never strikes the source through. For an unmatched or ambiguous source, no span is guessed; the card remains usable and may show its stored source quote as a small neutral fallback without strike-through. Abstract core, story-flow, and next-practice cards need no artificial highlight.

Card entry is a one-shot 180–270 ms fade/pop sequence (`0.96 → 1.02 → 1`) and exit is a short 90 ms fade/scale transition. Reduced motion uses immediate state without spring or scale bounce. There is no sound, confetti, animation loop, or new haptic dependency. The card is vertically scroll-safe for larger fonts, and its accessibility label includes progress, coaching title, recommendation, and explanation; navigation controls retain logical focus order.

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

## Prepared Play artifact

- Package: `com.justspeak.app`
- Version: `1.0.0-beta.5-play.6` (`versionCode 18`)
- AAB: `.local-beta/09d-e/play-aab/VERORY-internal-v18.aab`
- SHA-256: `BC762165D0C6DC1F46C319951C2174E4AA08E5BB4E38BB4BB0907F659519992B`
- Upload certificate SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`
- Debuggable: `false`
- Published: no; the live v17 Internal Testing and Render deployment are unchanged
