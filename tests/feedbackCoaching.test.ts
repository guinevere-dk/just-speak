import { validateAnswerGenerationOutput } from '../src/ai/contracts';
import { ANSWER_GENERATION_COACHING_JSON_SCHEMA, ANSWER_GENERATION_SYSTEM_PROMPT } from '../src/server/serverOpenAiAdapters';

const example = (answer: string, expression: string, meaning: string) => ({
  english_expression: expression, meaning_ko: meaning, usage_example: answer,
  source_type: 'ai_suggested_expression' as const,
});
const message = (type: 'core_diagnosis' | 'intent_recovery' | 'story_flow' | 'next_practice', text: string) =>
  ({ type, title_ko: '코칭', message_ko: text });

const fixtures = [
  {
    name: 'understandable answer with collapsed expressions', alignment: 'on_question',
    answer: 'Being at home helps me relax.', expression: 'helps me relax',
    cards: [message('intent_recovery', '집에서 편안하다는 뜻을 살렸어요.'),
      { type: 'corrections', title_ko: '표현', corrections: [{ original: 'that rests me', improved: 'it helps me relax', reason_ko: '자연스러운 동사 표현' }] }],
  },
  {
    name: 'off-question weekend routine', alignment: 'needs_redirect',
    answer: 'We usually take our dog to a dog cafe on weekends.', expression: 'on weekends',
    cards: [message('core_diagnosis', '질문은 집에서 보낸 특정한 하루를 물었지만 답은 평소 주말 루틴이에요. 그날의 실제 일을 더해 주세요.'),
      message('next_practice', '특정한 하루를 골라 말해 보세요.')],
  },
  {
    name: 'mixed Korean and English with word search', alignment: 'on_question',
    answer: 'I pick up my dog and hold him in my arms.', expression: 'hold him in my arms',
    cards: [message('intent_recovery', '여기서 찾던 말은 아마 강아지를 들어 안는다는 뜻인 것 같아요.')],
  },
  {
    name: 'past trip with inconsistent tense', alignment: 'on_question',
    answer: 'We went to Jeju Island instead.', expression: 'went to Jeju Island instead',
    cards: [{ type: 'corrections', title_ko: '시제', corrections: [{ original: 'we go', improved: 'we went', reason_ko: '지난 여행 이야기' }] }],
  },
  {
    name: 'past versus present direct translation', alignment: 'on_question',
    answer: 'Back then, we called our friends at home.', expression: 'Back then',
    cards: [message('story_flow', '과거와 지금의 차이를 첫 문장에서 분명히 해 주세요.'),
      { type: 'corrections', title_ko: '표현', corrections: [{ original: 'we just messenger', improved: 'we just message each other', reason_ko: '동사로 말하기' }] }],
  },
] as const;

test.each(fixtures)('$name produces a valid content-driven coaching structure', fixture => {
  const output = {
    schema_version: '1.1', status: 'ready', question_alignment: fixture.alignment,
    answer: fixture.answer, feedback_cards: fixture.cards,
    expressions: [example(fixture.answer, fixture.expression, '연습할 표현')],
  };
  expect(validateAnswerGenerationOutput(output)).toEqual({ valid: true, errors: [] });
  expect(output.feedback_cards.length).toBeGreaterThan(0);
  expect(output.feedback_cards.length).toBeLessThanOrEqual(5);
  expect(output.expressions).toHaveLength(1);
  expect(output).not.toHaveProperty('score');
});

test('off-question diagnosis is first; filler, invented example, score and excessive corrections are rejected', () => {
  const base = {
    schema_version: '1.1', status: 'ready', question_alignment: 'needs_redirect',
    answer: 'We take our dog to a cafe.',
    feedback_cards: [message('core_diagnosis', '질문은 하루 종일 집에 있던 날이지만 답은 평소 외출 루틴이에요.')],
    expressions: [example('We take our dog to a cafe.', 'take our dog', '데려가다')],
  };
  expect(validateAnswerGenerationOutput({ ...base, feedback_cards: [message('next_practice', '다시 해 봐요.')] }).valid).toBe(false);
  expect(validateAnswerGenerationOutput({ ...base, feedback_cards: [message('core_diagnosis', ' ')] }).valid).toBe(false);
  expect(validateAnswerGenerationOutput({ ...base, expressions: [example('Invented sentence.', 'take our dog', '데려가다')] }).valid).toBe(false);
  expect(validateAnswerGenerationOutput({ ...base, score: 3 }).valid).toBe(false);
  expect(validateAnswerGenerationOutput({ ...base, feedback_cards: [message('story_flow', `중복: ${base.answer}`)] }).valid).toBe(false);
  expect(validateAnswerGenerationOutput({ ...base, feedback_cards: [{ type: 'corrections', title_ko: '교정', corrections:
    Array.from({ length: 6 }, () => ({ original: 'x', improved: 'y', reason_ko: '이유' })) }] }).valid).toBe(false);
  expect(validateAnswerGenerationOutput({ ...base, feedback_cards: [{ type: 'corrections', title_ko: '교정',
    corrections: [{ original: 'imagined user quote', improved: 'I have a dog', reason_ko: '뜻' }] }] }, {
    requestId: 'fixture', promptEn: 'Question', taskType: 'description', originalStoryText: 'I grew a dog', requestedStyle: 'simple',
  }).valid).toBe(false);
});

test('old 1.0 records remain valid and the new schema separates one script from optional card types', () => {
  expect(validateAnswerGenerationOutput({ schema_version: '1.0', status: 'ready', answer: 'Old stored script.' }).valid).toBe(true);
  expect(ANSWER_GENERATION_COACHING_JSON_SCHEMA.required).toContain('answer');
  expect(ANSWER_GENERATION_COACHING_JSON_SCHEMA.required).toContain('feedback_cards');
  expect(JSON.stringify(ANSWER_GENERATION_COACHING_JSON_SCHEMA)).not.toContain('score');
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/Do not fabricate a missing event/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/FIRST/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/more common everyday spoken phrase/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/ONE biggest communication problem/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/opening claim, main comparison, conclusion, or timeline says the opposite/);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/specific scene, detail, or intent/);
});

test.each([
  ['homebody: retain intent but rebuild broken wording', [/Preserve the learner's facts, intended meaning/, /Do NOT preserve malformed grammar/, /silently check every practice-script sentence/i]],
  ['whole day at home: diagnose routine drift without fiction', [/materially drifts from the question/, /core_diagnosis card FIRST/, /Do not fabricate a missing event/]],
  ['dog and fur: recover uncertain mixed-language intent', [/If Korean, self-correction, or a searched-for word/, /intent_recovery card with clear uncertainty/, /Never claim certainty/]],
  ['past honeymoon trip: spoken narrative with selective tense fixes', [/specific anecdotes/, /tense, direct translation/, /rich may use slightly richer vocabulary/, /must remain idiomatic spoken English/]],
  ['technology comparison: elevate reversal and reject calques', [/main comparison, conclusion, or timeline says the opposite/, /FIRST feedback card MUST normally be a specific core_diagnosis/, /Reject awkward calques/, /worth memorizing/]],
] as const)('%s is represented in the coaching contract', (_case, principles) => {
  for (const principle of principles) expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(principle);
});

test.each([
  ['uncertain source meaning is not a new concrete fact', [/Separate language repair from factual inference/, /uncertain fragment is NOT evidence for a specific new place, activity, person, or action/, /omit a nonessential detail from the practice script/, /intent_recovery card with clear uncertainty/]],
  ['clear language errors can still be repaired', [/confidently repair broken wording when context strongly establishes the meaning/, /Preserve the learner's facts, intended meaning/, /Do NOT preserve malformed grammar/]],
  ['the final script is consistent as a whole', [/read the WHOLE practice script as one answer/, /direct contradictions/, /reversed comparison direction/, /incompatible timelines/, /phone\/technology claims/, /tense\/time claims that change meaning/, /omit or generalize the uncertain detail/]],
  ['central reversal precedes correction without forcing ordinary diagnoses', [/FIRST feedback card MUST normally be a specific core_diagnosis/, /Do not bury it only in corrections/, /Do not add a core_diagnosis for ordinary grammar errors/]],
  ['spoken simplicity applies at both levels', [/more common everyday spoken phrase/, /shorter, easier to retrieve under speaking pressure/, /Requested Style simple strongly favors high-frequency conversational chunks/, /rich may use slightly richer vocabulary/, /must remain idiomatic spoken English/]],
  ['takeaways follow the final script and remain reusable', [/Finalize the truthful, natural practice script FIRST/, /reasonably compact, memorable chunks/, /reusable across other spoken answers/, /worth memorizing/, /Never keep bad wording in the script to supply an expression/]],
] as const)('%s has an explicit prompt rule', (_behavior, principles) => {
  for (const principle of principles) expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(principle);
});
