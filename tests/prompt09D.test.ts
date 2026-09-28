import { createHash } from 'crypto';
import { ANSWER_PROMPT_REVISION, PRODUCT_AI_MODELS } from '../src/config/aiModels';
import { ANSWER_GENERATION_SYSTEM_PROMPT } from '../src/server/serverOpenAiAdapters';

test('09D prompt has explicit immutable attribution and preserves canonical models', () => {
  expect(ANSWER_PROMPT_REVISION).toBe('p5-09d-f50a0d1');
  expect(createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex')).toBe('f50a0d1a662e8d5226c728f4eb99b3b4ff03ddf727c169c122335d5fe2784dc4');
  expect(PRODUCT_AI_MODELS).toEqual({ provider: 'openai', transcription: 'gpt-transcribe', answerGeneration: 'gpt-5.6-terra' });
});

test('prompt prefers natural adult spoken English and reusable repertoire over textbook wording', () => {
  for (const principle of [
    /Prefer natural adult spoken English over textbook-like, formal, written, academic, or literal English/,
    /more common everyday spoken phrase/,
    /easier to retrieve under speaking pressure/,
    /reusable across other spoken answers and topics/,
    /over question-specific template sentences/,
    /unnecessarily advanced idioms/,
  ]) expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(principle);
});

test('prompt asks for a real missing detail instead of inventing one and keeps corrections selective', () => {
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/Do not fabricate a missing event, time, place, person, feeling, or anecdote/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/say what kind of detail the learner would need to add/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/a shorter truthful script is better than a fluent invented one/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/Do not correct every error, do not pad to a minimum/);
});
