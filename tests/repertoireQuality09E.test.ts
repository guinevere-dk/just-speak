import { validateAnswerGenerationOutput } from '../src/ai/contracts';
import { processAnswerGenerationResponse } from '../src/server/answerGenerationDiagnostics';
import { isSentenceLikeRepertoire, normalizeRepertoireExpressions } from '../src/server/repertoireQuality';

const expression = (english_expression: string, usage_example: string, meaning_ko = '뜻') => ({
  english_expression, meaning_ko, usage_example, source_type: 'ai_suggested_expression' as const,
});

test('house comparison fixture keeps chunk-like repertoire instead of full answer sentences', () => {
  const answer = 'Everything was more analog back then. We had to write things by hand. These days, everything is faster. The biggest difference is convenience.';
  const result = normalizeRepertoireExpressions(answer, [
    expression('back then', 'Everything was more analog back then.'),
    expression('had to', 'We had to write things by hand.'),
    expression('by hand', 'We had to write things by hand.'),
  ]);
  expect(result.expressions.map(item => item.english_expression)).toEqual(['back then', 'had to', 'by hand']);
  expect(result.issues).toEqual([]);
});

test('a sentence-like item is a soft omission when shorter reusable alternatives exist', () => {
  const answer = 'These days, my life is much more convenient than it was when I was a child. Back then, we did everything by hand.';
  const result = normalizeRepertoireExpressions(answer, [
    expression('These days, my life is much more convenient than it was when I was a child.',
      'These days, my life is much more convenient than it was when I was a child.'),
    expression('back then', 'Back then, we did everything by hand.'),
    expression('by hand', 'Back then, we did everything by hand.'),
  ]);
  expect(result.expressions.map(item => item.english_expression)).toEqual(['back then', 'by hand']);
  expect(result.issues).toContainEqual({ code: 'REPERTOIRE_SENTENCE_LIKE', index: 0 });
});

test.each([
  ['travel', 'I ended up staying two more days.', 'ended up ~ing'],
  ['home', "It's one of my favorites.", 'one of my favorites'],
  ['music', 'I would rather listen to jazz at home.', "I'd rather ~"],
  ['pet', 'Taking care of him became part of my routine.', 'part of my routine'],
  ['technology', 'These days, I use it almost every day.', 'these days'],
])('%s fixture preserves a portable spoken chunk', (_topic, usageExample, chunk) => {
  const answer = usageExample;
  // Tilde patterns describe a reusable slot and need not appear literally;
  // fixtures use a concrete supported surface form for deterministic cleanup.
  const surface = chunk.includes('~') ? (chunk.startsWith("I'd") ? 'would rather' : 'ended up staying') : chunk;
  const result = normalizeRepertoireExpressions(answer, [expression(surface, usageExample)]);
  expect(result.expressions).toHaveLength(1);
  expect(result.expressions[0].english_expression).toBe(surface);
  expect(isSentenceLikeRepertoire(result.expressions[0].english_expression)).toBe(false);
});

test('normalized usage-example provenance maps back to the exact practice-script sentence', () => {
  const answer = 'Back then, we wrote everything by hand.';
  const result = normalizeRepertoireExpressions(answer, [expression('back then', 'back then we wrote everything by hand')]);
  expect(result.expressions[0].usage_example).toBe(answer);
});

test('weak repertoire never invalidates the whole generation or creates a retry-class diagnostic', () => {
  const modelOutput = { schema_version: '1.1', status: 'ready', answer: 'I live near work.', question_alignment: 'on_question',
    feedback_cards: [{ type: 'story_flow', title_ko: '흐름', message_ko: '사는 곳을 먼저 말했어요.' }],
    expressions: [expression('This full sentence is not supported by the final answer at all.', 'Unrelated example.')],
  };
  const envelope = JSON.stringify({ output_text: JSON.stringify(modelOutput) });
  const request = { requestId: 'soft-repertoire', promptEn: 'Describe your home.', taskType: 'description',
    originalStoryText: 'I live near work.', requestedStyle: 'simple' as const };
  const result = processAnswerGenerationResponse(envelope, request);
  expect(result.diagnostic).toBeUndefined();
  expect(result.output?.answer).toBe('I live near work.');
  expect(result.output?.expressions).toEqual([]);
  expect(result.softQualityIssues).toEqual([{ code: 'REPERTOIRE_SENTENCE_LIKE', path: 'expressions[0]' }]);
  expect(validateAnswerGenerationOutput(result.output, request).valid).toBe(true);
});

test('cleanup never invents a generic chunk by slicing unsupported text', () => {
  const result = normalizeRepertoireExpressions('I visited a small museum.', [
    expression('one of the places we visited', 'I visited a small museum.'),
  ]);
  expect(result.expressions).toEqual([]);
  expect(result.issues).toContainEqual({ code: 'REPERTOIRE_EXPRESSION_NOT_IN_EXAMPLE', index: 0 });
});

test('normalized provenance requires word boundaries rather than a partial-word collision', () => {
  const result = normalizeRepertoireExpressions('The party ended early.', [
    expression('art', 'The party ended early.'),
  ]);
  expect(result.expressions).toEqual([]);
  expect(result.issues).toContainEqual({ code: 'REPERTOIRE_EXPRESSION_NOT_IN_EXAMPLE', index: 0 });
});
