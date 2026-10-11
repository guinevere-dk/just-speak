import { syntheticFeedbackCases, syntheticFeedbackMarkdown } from '../fixtures/syntheticFeedbackReferences';
import { AnswerGenerationOutput, AnswerGenerationRequest } from '../../src/ai/contracts';
import { ANSWER_GENERATION_SYSTEM_PROMPT } from '../../src/server/serverOpenAiAdapters';
import {
  LUNA_EDITOR_PROMPT, MODEL_IDS, balancedSchedule, editorUserContent, loadReferenceCases,
  geminiPayload, makeBlindMap, normalizeGemini, normalizeOpenAi, onePassUserContent,
  openAiPayload, redactForLocalEvidence,
  renderBlindPack, structuralAudit,
} from '../../scripts/blindFeedbackComparison08H';

const item = { id: 1, question: 'Describe your home.', answer: 'I live near work.' };
const request: AnswerGenerationRequest = { requestId: 'case-1', promptEn: item.question,
  taskType: 'description', originalStoryText: item.answer, requestedStyle: 'simple' };
const valid = (): AnswerGenerationOutput => ({ schema_version: '1.1', status: 'ready',
  answer: 'I live near work.', question_alignment: 'on_question',
  feedback_cards: [{ type: 'story_flow', title_ko: '이야기 흐름', message_ko: '사는 곳을 먼저 말했어요.' }],
  expressions: [{ english_expression: 'near work', meaning_ko: '직장 근처',
    usage_example: 'I live near work.', source_type: 'ai_suggested_expression' }],
  provider_metadata: { provider: 'openai', model: 'gpt-5.6-luna', style: 'simple' } });
const productShape = () => { const { provider_metadata: _metadata, ...rest } = valid(); return rest; };

test('the exact five synthetic parser inputs and balanced 20-slot schedule are fixed', () => {
  const cases = loadReferenceCases(syntheticFeedbackMarkdown);
  expect(cases).toEqual(syntheticFeedbackCases);
  expect(cases).toHaveLength(5);
  expect(cases.map(entry => entry.id)).toEqual([1, 2, 3, 4, 5]);
  expect(cases.every(entry => entry.question.length > 10 && entry.answer.length > 10)).toBe(true);
  const schedule = balancedSchedule();
  expect(schedule).toHaveLength(20);
  for (const system of ['luna2', 'mini', 'gemini', 'terra'])
    expect(schedule.filter(entry => entry.system === system)).toHaveLength(5);
  for (const caseId of [1, 2, 3, 4, 5])
    expect(new Set(schedule.filter(entry => entry.caseId === caseId).map(entry => entry.system)).size).toBe(4);
  expect(schedule.slice(0, 4).map(entry => entry.system)).not.toEqual(schedule.slice(4, 8).map(entry => entry.system));
  expect(onePassUserContent(item)).toBe('Question (EN): Describe your home.\nQuestion (KO): \nUser Story: I live near work.\nRequested Style: simple');
});

test('reference parser rejects missing cases and malformed question/answer rather than fabricating a fallback', () => {
  expect(() => loadReferenceCases('')).toThrow('EXPECTED_FIVE_REFERENCE_CASES');
  expect(() => loadReferenceCases(syntheticFeedbackMarkdown.split('# 5번 피드백')[0])).toThrow('EXPECTED_FIVE_REFERENCE_CASES');
  expect(() => loadReferenceCases(syntheticFeedbackMarkdown.replace('“Describe your home.”','unquoted'))).toThrow('INVALID_REFERENCE_CASE_1');
  expect(() => loadReferenceCases(syntheticFeedbackMarkdown.replace('I live near work.',''))).toThrow('INVALID_REFERENCE_CASE_1');
});

test('blind mapping is a bijection and the editor only repairs the first pass', () => {
  const map = makeBlindMap();
  expect(Object.keys(map)).toEqual(['A', 'B', 'C', 'D', 'E']);
  expect(new Set(Object.values(map))).toEqual(new Set(['luna1', 'luna2', 'mini', 'gemini', 'terra']));
  const content = editorUserContent(item, valid());
  expect(content).toContain(item.question);
  expect(content).toContain(item.answer);
  expect(content).toContain('First-pass schema 1.1 draft JSON');
  expect(LUNA_EDITOR_PROMPT).toMatch(/smallest necessary repairs|smallest necessary/i);
  expect(LUNA_EDITOR_PROMPT).toMatch(/Do NOT add any location, person, activity, event, emotion/i);
  expect(LUNA_EDITOR_PROMPT).toMatch(/uncertain detail/i);
  expect(LUNA_EDITOR_PROMPT).toMatch(/internal contradictions/i);
  expect(LUNA_EDITOR_PROMPT).toMatch(/natural, repeatable adult spoken English/i);
  expect(LUNA_EDITOR_PROMPT).toMatch(/idiomatic, reusable chunks/i);
  expect(ANSWER_GENERATION_SYSTEM_PROMPT).toMatch(/uncertain/i);
  expect(MODEL_IDS).toEqual({ luna2: 'gpt-5.6-luna', mini: 'gpt-5.4-mini',
    gemini: 'gemini-3.8-flash', terra: 'gpt-5.6-terra' });
});

test('single-pass providers get identical semantic instructions, inputs, and logical schema', () => {
  const mini = openAiPayload(MODEL_IDS.mini, item, 'mini') as any;
  const terra = openAiPayload(MODEL_IDS.terra, item, 'terra') as any;
  const gemini = geminiPayload(item) as any;
  expect(mini.input[0].content).toBe(ANSWER_GENERATION_SYSTEM_PROMPT);
  expect(terra.input[0].content).toBe(ANSWER_GENERATION_SYSTEM_PROMPT);
  expect(gemini.system_instruction.parts[0].text).toBe(ANSWER_GENERATION_SYSTEM_PROMPT);
  expect(mini.input[1].content).toBe(onePassUserContent(item));
  expect(terra.input[1].content).toBe(onePassUserContent(item));
  expect(gemini.contents[0].parts[0].text).toBe(onePassUserContent(item));
  expect(mini.text.format.schema).toEqual(terra.text.format.schema);
  expect(mini.text.format.schema).toEqual(gemini.generationConfig.responseFormat.text.schema);
  expect(mini.max_output_tokens).toBe(1200);
  expect(terra.max_output_tokens).toBe(1200);
  expect(gemini.generationConfig.maxOutputTokens).toBe(1200);
});

test('OpenAI and Gemini adapters normalize the same schema 1.1 product result', () => {
  const content = JSON.stringify(productShape());
  const openai = normalizeOpenAi(JSON.stringify({ output_text: content,
    usage: { input_tokens: 30, output_tokens: 40 } }), request, MODEL_IDS.mini);
  const gemini = normalizeGemini(JSON.stringify({ candidates: [{ content: { parts: [{ text: content }] } }],
    usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 40, totalTokenCount: 70 } }), request);
  expect(openai.diagnostic).toBeUndefined();
  expect(gemini.diagnostic).toBeUndefined();
  expect(openai.output?.answer).toBe(valid().answer);
  expect(gemini.output?.answer).toBe(valid().answer);
  expect(openai.output?.feedback_cards).toEqual(gemini.output?.feedback_cards);
  expect(openai.usage?.totalTokens).toBe(70);
  expect(gemini.usage?.totalTokens).toBe(70);
  const withThinking = normalizeGemini(JSON.stringify({ candidates: [{ content: { parts: [{ text: content }] } }],
    usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 40, thoughtsTokenCount: 5,
      totalTokenCount: 75 } }), request);
  expect(withThinking.usage).toMatchObject({ inputTokens: 30, outputTokens: 45,
    thinkingTokens: 5, totalTokens: 75 });
  expect(normalizeGemini('{}', request).diagnostic?.failure_stage).toBe('unexpected_provider_envelope');
  expect(normalizeGemini('{"candidates":[{}]}', request).diagnostic?.failure_stage).toBe('missing_model_content');
});

test('local evidence redacts keys, bearer values, and known credentials', () => {
  const sample = { Authorization: 'Bearer private-one', nested: { api_key: 'private-two',
    content: 'Bearer private-three and hidden-value' } };
  const safe = JSON.stringify(redactForLocalEvidence(sample, ['hidden-value']));
  expect(safe).not.toMatch(/Authorization|api_key|private-one|private-two|private-three|hidden-value/);
  expect(safe).toContain('[REDACTED]');
});

test('blind pack has stable candidate labels and no operational identity metadata', () => {
  const cases = [item, { ...item, id: 2 }];
  const outputs = Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map(letter =>
    [letter, letter === 'E' ? [null, null] : [valid(), valid()]])) as any;
  const pack = renderBlindPack(cases, outputs);
  expect(pack.match(/### 후보 A/g)).toHaveLength(2);
  expect(pack.match(/### 후보 E/g)).toHaveLength(2);
  expect(pack.match(/이 후보는 이번 사례에서 유효한 결과를 만들지 못했습니다/g)).toHaveLength(2);
  expect(pack).toContain('1위: ___');
  expect(pack).toContain('2위: ___');
  expect(pack).not.toMatch(/gpt-5\.6-luna|gpt-5\.4-mini|gemini-3\.8-flash|provider_metadata|input_tokens|latencyMs/);
});

test('structural checks do not claim language quality', () => {
  const audit = structuralAudit(valid(), item);
  expect(audit).toMatchObject({ parseSuccess: true, schemaSuccess: true,
    feedbackCardCount: 1, expressionCount: 1, emptyFields: false,
    expressionExamplesInScript: true, scriptDuplicatedInCard: false,
    properNounsAndEvents: 'human review required' });
  expect(structuralAudit(null, item)).toEqual({ parseSuccess: false, schemaSuccess: false });
});
