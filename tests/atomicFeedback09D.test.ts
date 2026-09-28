import { normalizeFeedbackToAtomicItems, matchTranscriptSource, MAX_ATOMIC_FEEDBACK_ITEMS } from '../src/features/notes/atomicFeedback';
import { validateAnswerGenerationOutput } from '../src/ai/contracts';

const output = (feedback_cards: any[]) => ({ schema_version: '1.1', status: 'ready', answer: 'A natural practice script.',
  question_alignment: 'on_question', feedback_cards, expressions: [] }) as any;
const correction = (i: number) => ({ original: `source ${i}`, improved: `better ${i}`, reason_ko: `이유 ${i}` });

test('1 core + 5 corrections + 1 next practice becomes seven one-idea cards', () => {
  const items = normalizeFeedbackToAtomicItems(output([
    { type: 'core_diagnosis', title_ko: '핵심', message_ko: '질문에 맞춰 보세요.' },
    { type: 'corrections', title_ko: '더 자연스럽게', corrections: Array.from({ length: 5 }, (_, i) => correction(i)) },
    { type: 'next_practice', title_ko: '다음 연습', message_ko: '한 가지를 덧붙여 보세요.' },
  ]));
  expect(items).toHaveLength(7);
  expect(items.filter(item => item.improvedExpression)).toHaveLength(5);
  expect(items.every(item => !Array.isArray((item as any).corrections))).toBe(true);
  expect(new Set(items.map(item => item.key)).size).toBe(7);
});

test('one correction becomes exactly one correction card', () => {
  const items = normalizeFeedbackToAtomicItems(output([{ type: 'corrections', title_ko: '표현', corrections: [correction(1)] }]));
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ sourceQuote: 'source 1', improvedExpression: 'better 1' });
});

test('a strong answer may expose three meaningful cards without padding', () => {
  const items = normalizeFeedbackToAtomicItems(output([
    { type: 'corrections', title_ko: '더 자연스럽게', corrections: [correction(1), correction(2)] },
    { type: 'next_practice', title_ko: '다음 연습', message_ko: '실제 기억 한 가지를 덧붙여 보세요.' },
  ]));
  expect(items).toHaveLength(3);
});

test('twelve candidates are trimmed to the ten highest-value atomic cards without merging', () => {
  const items = normalizeFeedbackToAtomicItems(output([
    { type: 'core_diagnosis', title_ko: '핵심', message_ko: '가장 큰 문제' },
    { type: 'corrections', title_ko: '표현', corrections: Array.from({ length: 10 }, (_, i) => correction(i)) },
    { type: 'next_practice', title_ko: '다음', message_ko: '다음 연습' },
  ]));
  expect(items).toHaveLength(MAX_ATOMIC_FEEDBACK_ITEMS);
  expect(items[0].category).toBe('CORE_ISSUE');
  expect(items.every(item => typeof item.explanation === 'string')).toBe(true);
});

test('source matching is exact or safely normalized and never guesses ambiguous spans', () => {
  const transcript = "First, We  don't book our rooms. Then we left.";
  expect(matchTranscriptSource(transcript, "We  don't book our rooms.")).toEqual({ start: 7, end: 32, matchedBy: 'exact' });
  expect(matchTranscriptSource(transcript, 'we dont book our rooms')).toMatchObject({ start: 7, matchedBy: 'normalized' });
  expect(matchTranscriptSource('I stayed home. I stayed home.', 'I stayed home')).toBeNull();
  expect(matchTranscriptSource(transcript, 'a sentence that is absent')).toBeNull();
  const longTranscript = `${'Earlier context. '.repeat(80)}A unique phrase near the end.`;
  const longMatch = matchTranscriptSource(longTranscript, 'A unique phrase near the end.');
  expect(longMatch?.start).toBeGreaterThan(900);
});

test('a quote mismatch keeps schema 1.1 output valid so it cannot trigger an LLM retry solely for highlight', () => {
  const result = output([{ type: 'corrections', title_ko: '표현', corrections: [
    { original: 'punctuation-normalized quote', improved: 'natural wording', reason_ko: '더 자연스러워요.' },
  ] }]);
  result.expressions = [{ english_expression: 'natural wording', meaning_ko: '자연스러운 표현', usage_example: 'A natural practice script.', source_type: 'ai_suggested_expression' }];
  expect(validateAnswerGenerationOutput(result, { promptEn: 'Question', originalStoryText: 'different transcript', requestId: 'r', taskType: 'description', requestedStyle: 'simple' })).toEqual({ valid: true, errors: [] });
});

test('legacy schema 1.0 remains readable and schema 1.1 normalization is additive', () => {
  expect(normalizeFeedbackToAtomicItems({ schema_version: '1.0', status: 'ready', answer: 'Legacy.' } as any)).toEqual([]);
  expect(validateAnswerGenerationOutput({ schema_version: '1.0', status: 'ready', answer: 'Legacy.' }).valid).toBe(true);
});
