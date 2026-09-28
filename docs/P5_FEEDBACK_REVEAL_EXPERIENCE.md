# P5 Feedback Reveal & Atomic Coaching Experience

Task: `P5-MVP-09D`
Source checkpoint target: `p5-feedback-reveal-ready`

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

## Normal Answer Note

After reveal completion, the established learning-center order remains:

1. 연습 대본
2. 피드백
3. 익힐 표현
4. 연습 및 기록

The persistent feedback carousel uses the same atomic adapter, so it cannot reconstruct a multi-correction mega-card.

## Spoken-English and fact rules

The canonical models remain `gpt-transcribe` and `gpt-5.6-terra`; Practice AI remains absent. The 09D prompt revision is `p5-09d-f50a0d1`, SHA-256 `f50a0d1a662e8d5226c728f4eb99b3b4ff03ddf727c169c122335d5fe2784dc4`.

The prompt now explicitly prefers natural adult spoken English over textbook-like, formal, written, academic, or literal wording. It favors common phrases that are easy to retrieve aloud and short reusable repertoire chunks over question-specific templates or unnecessarily advanced idioms. It still preserves the learner's supported facts and meaning. Missing details must be requested from the learner, not filled with plausible inventions.

Historical Quality Cases keep their original prompt version/hash. Only newly generated 09D cases receive the new attribution.

## Quality Signal locked/edit UX

Before selection, the result-level control shows only `도움됐어요` and `아쉬워요`. Thumbs-down opens a temporary contained modal with the existing eight reasons. A successful save closes the picker and replaces the controls with one compact icon/text summary and `피드백 바꾸기`.

A saved reaction is locked from ordinary tapping. Only `피드백 바꾸기` enters edit mode. Cancelling edit or closing the reason picker preserves the stored reaction and reason. Intentional changes continue to update the same local/server Quality Signal row and cause no AI call.

## Microinteraction and accessibility

A fresh successful save triggers one 250–420 ms capped type-like summary reveal and one Feather thumb scale/shine sequence. Hydrated saved state renders directly and does not replay. There is no sound, confetti, emoji glyph, loop, or new haptic dependency.

Reduced-motion state disables letter-by-letter and scale animation. The saved summary exposes a full TalkBack label including the reaction, optional reason, and edit action. Feedback-card entry uses only a short opacity/translate/scale focus transition. Transcript highlighting uses neutral gray/underline styling rather than error red or transcript-wide strike-through.

## Non-goals

This milestone does not add pronunciation/accent/grammar scores, OPIc prediction, model routing, fine-tuning, audio upload, Golden Set automation, analytics, gamification, per-card reactions, or forced reveal for historical answers. It does not redesign unrelated screens or change 09C consent, privacy, Play Integrity, quota, authentication, revocation, or export semantics. Render deployment and Google Play publication are outside this checkpoint.

## Prepared Play artifact

- Package: `com.justspeak.app`
- Version: `1.0.0-beta.5-play.5` (`versionCode 17`)
- AAB: `.local-beta/09b-a/play-aab/VERORY-internal-v17.aab`
- SHA-256: `7B82B96693A4033C7FABE425C5E95BF766134958D7699B6A373B82B22EF9C1CE`
- Upload certificate SHA-256: `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`
- Debuggable: `false`
- Published: no
