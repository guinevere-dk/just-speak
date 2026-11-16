import { createServer } from 'http';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { AnswerGenerationRequest } from '../../src/ai/contracts';
import { processAnswerGenerationResponse } from '../../src/server/answerGenerationDiagnostics';
import { ServerOpenAiLunaAnswerGenerationProvider } from '../../src/server/serverOpenAiAdapters';
import { createFeedbackEvaluationCapture } from '../../scripts/feedbackEvaluationCapture';
import { listenLocalHttp } from '../helpers/localHttp';
import { isStrictDescendant } from '../helpers/tempPath';

const request: AnswerGenerationRequest = { requestId: 'case-1', promptEn: 'Describe your home.', taskType: 'description',
  originalStoryText: 'I live near work.', requestedStyle: 'simple' };
const valid = () => ({ schema_version: '1.1', status: 'ready', answer: 'I live near work.', question_alignment: 'on_question',
  feedback_cards: [{ type: 'story_flow', title_ko: '흐름', message_ko: '사는 곳을 먼저 말했어요.' }],
  expressions: [{ english_expression: 'near work', meaning_ko: '직장 근처', usage_example: 'I live near work.',
    source_type: 'ai_suggested_expression' }] });
const envelope = (content: unknown) => JSON.stringify({ status: 'completed', usage: { input_tokens: 20, output_tokens: 40 },
  output: [{ type: 'message', content: [{ type: 'output_text', text: typeof content === 'string' ? content : JSON.stringify(content) }] }] });

test.each([
  ['malformed provider JSON', '{', 'json_parse', 'PROVIDER_BODY_JSON'],
  ['unexpected provider envelope', JSON.stringify({ unrelated: true }), 'unexpected_provider_envelope', 'PROVIDER_CONTENT_SHAPE'],
  ['missing model content', JSON.stringify({ output: [] }), 'missing_model_content', 'MODEL_CONTENT_MISSING'],
  ['malformed model JSON', envelope('{'), 'json_parse', 'MODEL_CONTENT_JSON'],
  ['missing practice script', envelope({ ...valid(), answer: undefined }), 'schema_parse', 'PRACTICE_SCRIPT'],
  ['wrong feedback cards type', envelope({ ...valid(), feedback_cards: 'not an array' }), 'schema_parse', 'FEEDBACK_CARDS_TYPE'],
  ['invalid card type', envelope({ ...valid(), feedback_cards: [{ type: 'score', title_ko: '점수', message_ko: 'X' }] }), 'schema_parse', 'FEEDBACK_CARD_KIND'],
  ['wrong correction field type', envelope({ ...valid(), feedback_cards: [{ type: 'corrections', title_ko: '교정', corrections: [
    { original: ['I live'], improved: 'I live near work.', reason_ko: '자연스럽게' }] }] }), 'schema_parse', 'CORRECTION_FIELD'],
  ['too many expressions', envelope({ ...valid(), expressions: Array.from({ length: 4 }, () => valid().expressions[0]) }), 'schema_parse', 'EXPRESSIONS_COUNT'],
  ['unsupported schema', envelope({ ...valid(), schema_version: '9.0' }), 'unsupported_schema_version', 'SCHEMA_VERSION_UNSUPPORTED'],
] as const)('%s has a safe processing stage', (_name, raw, stage, code) => {
  const result = processAnswerGenerationResponse(raw, request);
  expect(result.diagnostic).toMatchObject({ failure_stage: stage, issues: [{ code }] });
  expect(JSON.stringify(result.diagnostic)).not.toMatch(/PRIVATE_MISSING_QUOTE|PRIVATE_EXAMPLE|I live near work/);
});

test('an unmatched repertoire example is omitted as a soft quality issue without rejecting the answer', () => {
  const result = processAnswerGenerationResponse(envelope({ ...valid(), expressions: [
    { ...valid().expressions[0], usage_example: 'PRIVATE_EXAMPLE' },
  ] }), request);
  expect(result.diagnostic).toBeUndefined();
  expect(result.output?.expressions).toEqual([]);
  expect(result.softQualityIssues).toEqual([{ code: 'REPERTOIRE_EXPRESSION_NOT_IN_EXAMPLE', path: 'expressions[0]' }]);
});

test('an unmatched correction quote preserves a valid result and delegates optional highlighting to the client', () => {
  const raw = envelope({ ...valid(), feedback_cards: [{ type: 'corrections', title_ko: '교정', corrections: [
    { original: 'PRIVATE_MISSING_QUOTE', improved: 'I live near work.', reason_ko: '자연스럽게' }] }] });
  expect(processAnswerGenerationResponse(raw, request)).toMatchObject({ output: { schema_version: '1.1' } });
});

describe('explicit evaluation capture against a local synthetic upstream', () => {
  let server: ReturnType<typeof createServer>, baseUrl: string, directory: string, response: string, status: number;
  let logs: string[], spy: jest.SpyInstance;
  beforeEach(async () => {
    directory = mkdtempSync(join(tmpdir(), 'just-speak-feedback-eval-'));
    response = envelope({ ...valid(), feedback_cards: 'not an array' }); status = 200;
    logs = []; spy = jest.spyOn(console, 'log').mockImplementation(line => logs.push(String(line)));
    server = createServer((req, res) => { req.resume(); res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(response); });
    baseUrl = await listenLocalHttp(server);
  });
  afterEach(async () => {
    spy.mockRestore(); server.closeAllConnections(); await new Promise<void>(done => server.close(() => done()));
    if (!isStrictDescendant(tmpdir(),directory)) throw new Error('TEST_TEMP_PATH_OUTSIDE_TMPDIR');
    rmSync(directory, { recursive: true, force: true });
  });
  const invoke = (observer?: ReturnType<typeof createFeedbackEvaluationCapture>) =>
    new ServerOpenAiLunaAnswerGenerationProvider({ apiKey: 'synthetic-test-key', baseUrl, isLiveCallAuthorized: true,
      betaBeforeDispatch: () => {}, answerGenerationEvaluation: observer }).generateAnswer(request);

  test('invalid output retains raw response and sanitized stage, with no secrets', async () => {
    response = JSON.stringify({ ...JSON.parse(response), Authorization: 'Bearer PRIVATE_TOKEN', api_key: 'PRIVATE_API_KEY' });
    await expect(invoke(createFeedbackEvaluationCapture(directory, 'synthetic-prompt-hash')))
      .rejects.toMatchObject({ code: 'INVALID_UPSTREAM_OUTPUT' });
    const raw = readFileSync(join(directory, 'case-1-raw.json'), 'utf8');
    const diagnostic = JSON.parse(readFileSync(join(directory, 'case-1-diagnostic.json'), 'utf8'));
    expect(raw).toContain('not an array');
    expect(raw).not.toMatch(/Authorization|PRIVATE_TOKEN|PRIVATE_API_KEY|synthetic-test-key/);
    expect(diagnostic).toMatchObject({ model: 'gpt-5.6-luna', caseId: 'case-1', promptHash: 'synthetic-prompt-hash',
      failure_stage: 'schema_parse', issues: [{ code: 'FEEDBACK_CARDS_TYPE', path: 'feedback_cards', expected: 'array', received: 'string' }],
      usage: { input_tokens: 20, output_tokens: 40 } });
    expect(JSON.stringify(logs)).not.toMatch(/not an array|PRIVATE_TOKEN|PRIVATE_API_KEY/);
  });
  test('production path stores no raw response without the explicit observer', async () => {
    await expect(invoke()).rejects.toMatchObject({ code: 'INVALID_UPSTREAM_OUTPUT' });
    expect(existsSync(join(directory, 'case-1-raw.json'))).toBe(false);
    expect(existsSync(join(directory, 'case-1-diagnostic.json'))).toBe(false);
  });
  test('successful evaluation stores parsed output and token usage alongside raw response', async () => {
    response = envelope(valid());
    await expect(invoke(createFeedbackEvaluationCapture(directory, 'synthetic-prompt-hash')))
      .resolves.toMatchObject({ answer: 'I live near work.', schema_version: '1.1' });
    const raw = JSON.parse(readFileSync(join(directory, 'case-1-raw.json'), 'utf8'));
    const diagnostic = JSON.parse(readFileSync(join(directory, 'case-1-diagnostic.json'), 'utf8'));
    expect(raw).toMatchObject({ caseId: 'case-1', model: 'gpt-5.6-luna', promptHash: 'synthetic-prompt-hash' });
    expect(diagnostic).toMatchObject({ failure_stage: null, usage: { input_tokens: 20, output_tokens: 40 },
      parsedOutput: { answer: 'I live near work.' } });
  });
  test('HTTP/provider failure is classified only in evaluation artifacts', async () => {
    status = 503; response = JSON.stringify({ error: 'temporary upstream failure' });
    await expect(invoke(createFeedbackEvaluationCapture(directory, 'synthetic-prompt-hash'))).rejects.toBeDefined();
    expect(JSON.parse(readFileSync(join(directory, 'case-1-diagnostic.json'), 'utf8')).failure_stage).toBe('http_provider');
  });
});
