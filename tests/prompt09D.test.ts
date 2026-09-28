import { createHash } from 'crypto';
import { ANSWER_PROMPT_REVISION, PRODUCT_AI_MODELS } from '../src/config/aiModels';
import { ANSWER_GENERATION_SYSTEM_PROMPT } from '../src/server/serverOpenAiAdapters';

test('09D-E prompt has explicit immutable attribution and preserves canonical models', () => {
  expect(ANSWER_PROMPT_REVISION).toBe('p5-09d-e-7568ce6');
  expect(createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex')).toBe('7568ce6c8de016a19df0a0a86fad9205746fe39352142c12b148434c19820229');
  expect(PRODUCT_AI_MODELS).toEqual({ provider: 'openai', transcription: 'gpt-transcribe', answerGeneration: 'gpt-5.6-terra' });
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
