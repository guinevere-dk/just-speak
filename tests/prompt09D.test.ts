import { createHash } from 'crypto';
import { ANSWER_PROMPT_REVISION, PRODUCT_AI_MODELS } from '../src/config/aiModels';
import { ANSWER_GENERATION_SYSTEM_PROMPT } from '../src/server/serverOpenAiAdapters';
import { PARK_SELECTED_PRIORITY_ISSUE_TYPES } from './fixtures/feedbackPriority09H';
import { BALANCED_CASE_EXPECTS_OVERALL, MOVIE_DOMINANT_ISSUE } from './fixtures/dominantCoaching09I';

test('09D-J prompt has explicit immutable attribution and preserves canonical models', () => {
  expect(ANSWER_PROMPT_REVISION).toBe('p5-09d-j-bedac86');
  expect(createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex')).toBe('bedac8661e21cfeea3d17a69043dea2bb028adf616945c4cb7f2081116c9362d');
  expect(PRODUCT_AI_MODELS).toEqual({ provider: 'openai', transcription: 'gpt-transcribe', answerGeneration: 'gpt-5.6-terra' });
});

test('prompt spends limited feedback attention on the highest-value issues first', () => {
  for (const principle of [
    /learner attention as a scarce budget/,
    /What is MOST WORTH correcting for this learner/,
    /\(1\) question fit, task fulfillment, or central contradiction/,
    /\(2\) central meaning and communication clarity/,
    /\(3\) a dominant story-balance or organization problem/,
    /\(4\) high-value unnatural spoken English/,
    /\(5\) other story flow only when it materially improves communication/,
    /optional intensifier/,
    /already-natural sentence made only slightly nicer/,
    /Do not pad the result to a target count/,
  ]) expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(principle);
});

test('park-style micro-polish cannot outrank materially awkward spoken constructions', () => {
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/A simple easy-to-correct sentence is not automatically worth learner attention/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/translated or test-like opening as a high-value spoken-naturalness issue/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT.indexOf('(1) question fit')).toBeLessThan(
    ANSWER_GENERATION_SYSTEM_PROMPT.indexOf('(6) optional naturalness polish'),
  );
  expect(PARK_SELECTED_PRIORITY_ISSUE_TYPES).toEqual([
    'MEANING_CLARITY',
    'BROKEN_LOCATIVE_STRUCTURE',
    'TEST_LIKE_OPENING',
    'WRONG_SPOKEN_COLLOCATION',
  ]);
  expect(PARK_SELECTED_PRIORITY_ISSUE_TYPES).not.toContain('OPTIONAL_INTENSIFIER_POLISH');
});

test('dominant question-fit or story-balance issue becomes optional first overall coaching', () => {
  expect(MOVIE_DOMINANT_ISSUE).toEqual({
    issueType: 'DOMINANT_STORY_BALANCE',
    anchorMode: 'OVERALL_START',
    outranks: 'EXPRESSION_MICRO_POLISH',
  });
  expect(BALANCED_CASE_EXPECTS_OVERALL).toBe(false);
  for (const principle of [
    /Is there one issue that most affects whether this answer satisfies the question or communicates the intended story/,
    /spending disproportionate time on secondary plot\/details/,
    /make one concrete core_diagnosis the FIRST overall feedback item/,
    /If NO, omit core_diagnosis/,
    /do not force a generic overall card/,
  ]) expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(principle);
});

test('opening diagnosis and final wrap-up have distinct non-duplicating jobs', () => {
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/opening core_diagnosis explains WHAT the biggest issue is/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/final next_practice point explains WHAT TO DO on the next attempt/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/must never repeat it verbatim/);
});

test('prompt prefers natural adult spoken English and reusable repertoire over textbook wording', () => {
  for (const principle of [
    /Prefer natural adult spoken English over textbook-like, formal, written, academic, or literal English/,
    /more common everyday spoken phrase/,
    /easier to retrieve under speaking pressure/,
    /reuse it across several unrelated speaking topics/,
    /NOT a copied full answer sentence/,
    /roughly 1–8 words/,
    /topic-specific names or nouns/,
    /unnecessarily advanced idioms/,
  ]) expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(principle);
});

test('prompt requires a reusable repertoire self-check before final output', () => {
  for (const check of [
    /shorter than a normal answer sentence/,
    /several unrelated topics/,
    /natural adult conversation/,
    /worth remembering/,
    /supported by the answer\/practice script/,
  ]) expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(check);
});

test('prompt asks for a real missing detail instead of inventing one and keeps corrections selective', () => {
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/Do not fabricate a missing event, time, place, person, feeling, or anecdote/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/say what kind of detail the learner would need to add/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/a shorter truthful script is better than a fluent invented one/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/Do not correct every error, do not pad to a minimum/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/speaks mostly or entirely in Korean/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/corresponding natural English chunk\/sentence used in answer/);
});
