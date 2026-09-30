import { createHash } from 'crypto';
import { ANSWER_PROMPT_REVISION, PRODUCT_AI_MODELS } from '../src/config/aiModels';
import { ANSWER_GENERATION_SYSTEM_PROMPT } from '../src/server/serverOpenAiAdapters';
import { PARK_SELECTED_PRIORITY_ISSUE_TYPES } from './fixtures/feedbackPriority09H';

test('09D-H prompt has explicit immutable attribution and preserves canonical models', () => {
  expect(ANSWER_PROMPT_REVISION).toBe('p5-09d-h-9072212');
  expect(createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex')).toBe('9072212331a0c7425fac9f6add846fa17446299f5ffa267ca00e7f089c2de6c3');
  expect(PRODUCT_AI_MODELS).toEqual({ provider: 'openai', transcription: 'gpt-transcribe', answerGeneration: 'gpt-5.6-terra' });
});

test('prompt spends limited feedback attention on the highest-value issues first', () => {
  for (const principle of [
    /learner attention as a scarce budget/,
    /What is MOST WORTH correcting for this learner/,
    /\(1\) question fit, core intent, or central contradiction/,
    /\(2\) meaning and communication clarity/,
    /\(3\) high-value unnatural spoken English/,
    /\(4\) story flow only when it materially improves communication/,
    /optional intensifier/,
    /already-natural sentence made only slightly nicer/,
    /Do not pad the result to a target count/,
  ]) expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(principle);
});

test('park-style micro-polish cannot outrank materially awkward spoken constructions', () => {
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/A simple easy-to-correct sentence is not automatically worth learner attention/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/translated or test-like opening as a high-value spoken-naturalness issue/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT.indexOf('(1) question fit')).toBeLessThan(
    ANSWER_GENERATION_SYSTEM_PROMPT.indexOf('(5) useful naturalness polish'),
  );
  expect(PARK_SELECTED_PRIORITY_ISSUE_TYPES).toEqual([
    'MEANING_CLARITY',
    'BROKEN_LOCATIVE_STRUCTURE',
    'TEST_LIKE_OPENING',
    'WRONG_SPOKEN_COLLOCATION',
  ]);
  expect(PARK_SELECTED_PRIORITY_ISSUE_TYPES).not.toContain('OPTIONAL_INTENSIFIER_POLISH');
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
});
