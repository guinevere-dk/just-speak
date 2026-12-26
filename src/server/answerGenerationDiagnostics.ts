import { AnswerGenerationOutput, AnswerGenerationRequest, enforceKoreanMixGuardrail, parseOpicAssessment, validateAnswerGenerationOutput } from '../ai/contracts';
import { normalizeRepertoireExpressions } from './repertoireQuality';

export type AnswerFailureStage = 'http_provider' | 'missing_model_content' | 'json_parse' |
  'schema_parse' | 'semantic_validation' | 'unsupported_schema_version' | 'unexpected_provider_envelope';
export interface AnswerDiagnosticIssue {
  code: string;
  path: string;
  expected?: string;
  received?: string;
}
export interface AnswerDiagnostic {
  failure_stage: AnswerFailureStage;
  issues: AnswerDiagnosticIssue[];
}
export interface AnswerProcessingResult {
  output?: AnswerGenerationOutput;
  diagnostic?: AnswerDiagnostic;
  /** Non-fatal, content-free repertoire cleanup signals for evaluation only. */
  softQualityIssues?: AnswerDiagnosticIssue[];
  raw_model_content?: string;
  usage?: { input_tokens?: number; output_tokens?: number; cached_tokens?: number; cache_write_tokens?: number; reasoning_tokens?: number };
}
/** Explicit evaluation hook. Production never supplies this observer or stores raw content. */
export interface AnswerGenerationEvaluationObserver {
  captureRaw(input: { caseId: string; model: 'gpt-5.6-luna' | 'gpt-5.6-terra'; httpStatus: number; responseBody: string }): Promise<void> | void;
  captureResult(input: { caseId: string; model: 'gpt-5.6-luna' | 'gpt-5.6-terra'; httpStatus: number; result: AnswerProcessingResult }): Promise<void> | void;
}

const kind = (value: unknown): string => value === undefined ? 'missing' : value === null ? 'null'
  : Array.isArray(value) ? 'array' : typeof value;
const issue = (code: string, path: string, expected?: string, received?: unknown): AnswerDiagnosticIssue =>
  ({ code, path, ...(expected ? { expected, received: kind(received) } : {}) });
const fail = (failure_stage: AnswerFailureStage, issues: AnswerDiagnosticIssue[], raw_model_content?: string,
  usage?: AnswerProcessingResult['usage']): AnswerProcessingResult =>
  ({ diagnostic: { failure_stage, issues }, raw_model_content, usage });
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const tokenCount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;

/** Classifies a Responses API AnswerGeneration result without logging or persisting private content. */
export function processAnswerGenerationResponse(body: string, request: AnswerGenerationRequest, model: string = 'gpt-5.6-luna'): AnswerProcessingResult {
  let envelope: unknown;
  try { envelope = JSON.parse(body); }
  catch { return fail('json_parse', [issue('PROVIDER_BODY_JSON', 'provider.body', 'JSON object', body)]); }
  if (!object(envelope)) return fail('unexpected_provider_envelope',
    [issue('PROVIDER_ENVELOPE_TYPE', 'provider', 'object', envelope)]);
  const usageObject = object(envelope.usage) ? envelope.usage : {};
  const inputDetailsValue = usageObject.input_tokens_details ?? usageObject.prompt_tokens_details;
  const inputDetails = object(inputDetailsValue) ? inputDetailsValue : {};
  const outputDetailsValue = usageObject.output_tokens_details ?? usageObject.completion_tokens_details;
  const outputDetails = object(outputDetailsValue) ? outputDetailsValue : {};
  const usage = { input_tokens: tokenCount(usageObject.input_tokens ?? usageObject.prompt_tokens),
    output_tokens: tokenCount(usageObject.output_tokens ?? usageObject.completion_tokens),
    cached_tokens: tokenCount(inputDetails.cached_tokens), cache_write_tokens: tokenCount(inputDetails.cache_write_tokens),
    reasoning_tokens: tokenCount(outputDetails.reasoning_tokens) };
  let content: string | undefined;
  if (typeof envelope.output_text === 'string' && envelope.output_text.trim()) content = envelope.output_text;
  else if (Array.isArray(envelope.output)) {
    content = envelope.output.flatMap(item => object(item) && item.type === 'message' && Array.isArray(item.content)
      ? item.content.filter(object).map(part => typeof part.text === 'string' ? part.text : '') : []).join('');
  } else if (typeof envelope.output_text === 'string') content = envelope.output_text;
  else return fail('unexpected_provider_envelope',
    [issue('PROVIDER_CONTENT_SHAPE', 'provider.output', 'output array or output_text string', envelope.output)], undefined, usage);
  if (!content?.trim()) return fail('missing_model_content',
    [issue('MODEL_CONTENT_MISSING', 'provider.output_text', 'nonempty string', content)], content, usage);

  let parsed: unknown;
  try { parsed = JSON.parse(content); }
  catch { return fail('json_parse', [issue('MODEL_CONTENT_JSON', 'model.content', 'JSON object', content)], content, usage); }
  if (!object(parsed)) return fail('schema_parse', [issue('OUTPUT_OBJECT', 'output', 'object', parsed)], content, usage);
  if (parsed.schema_version !== '1.1') return fail('unsupported_schema_version',
    [issue('SCHEMA_VERSION_UNSUPPORTED', 'schema_version', '1.1', parsed.schema_version)], content, usage);

  const shape: AnswerDiagnosticIssue[] = [];
  const allowedRoot = new Set(['schema_version','status','answer','question_alignment','feedback_cards','expressions','assessment']);
  for (const key of Object.keys(parsed)) if (!allowedRoot.has(key)) shape.push(issue('UNEXPECTED_FIELD', `output.${key}`));
  if (parsed.status !== 'ready') shape.push(issue('STATUS', 'status', 'ready', parsed.status));
  if (typeof parsed.answer !== 'string' || !parsed.answer.trim())
    shape.push(issue('PRACTICE_SCRIPT', 'answer', 'nonempty string', parsed.answer));
  if (!['on_question','needs_redirect'].includes(String(parsed.question_alignment)))
    shape.push(issue('QUESTION_ALIGNMENT', 'question_alignment', 'on_question or needs_redirect', parsed.question_alignment));
  if (!Array.isArray(parsed.feedback_cards)) shape.push(issue('FEEDBACK_CARDS_TYPE', 'feedback_cards', 'array', parsed.feedback_cards));
  else {
    if (parsed.feedback_cards.length < 1 || parsed.feedback_cards.length > 5)
      shape.push(issue('FEEDBACK_CARDS_COUNT', 'feedback_cards', '1–5 items', parsed.feedback_cards));
    parsed.feedback_cards.forEach((card, i) => {
      if (!object(card)) { shape.push(issue('FEEDBACK_CARD_TYPE', `feedback_cards[${i}]`, 'object', card)); return; }
      if (!['core_diagnosis','corrections','intent_recovery','story_flow','next_practice'].includes(String(card.type)))
        shape.push(issue('FEEDBACK_CARD_KIND', `feedback_cards[${i}].type`, 'supported card type', card.type));
      if (typeof card.title_ko !== 'string' || !card.title_ko.trim())
        shape.push(issue('FEEDBACK_CARD_TITLE', `feedback_cards[${i}].title_ko`, 'nonempty string', card.title_ko));
      if (card.type === 'corrections') {
        if (!Array.isArray(card.corrections)) shape.push(issue('CORRECTIONS_TYPE', `feedback_cards[${i}].corrections`, 'array', card.corrections));
        else if (card.corrections.length < 1 || card.corrections.length > 5)
          shape.push(issue('CORRECTIONS_COUNT', `feedback_cards[${i}].corrections`, '1–5 items', card.corrections));
        else card.corrections.forEach((correction, j) => {
          if (!object(correction)) { shape.push(issue('CORRECTION_TYPE', `feedback_cards[${i}].corrections[${j}]`, 'object', correction)); return; }
          for (const key of ['original', 'improved', 'reason_ko'])
            if (typeof correction[key] !== 'string' || !correction[key].trim())
              shape.push(issue('CORRECTION_FIELD', `feedback_cards[${i}].corrections[${j}].${key}`, 'nonempty string', correction[key]));
        });
      } else if (typeof card.message_ko !== 'string' || !card.message_ko.trim())
        shape.push(issue('FEEDBACK_CARD_MESSAGE', `feedback_cards[${i}].message_ko`, 'nonempty string', card.message_ko));
    });
  }
  if (!Array.isArray(parsed.expressions)) shape.push(issue('EXPRESSIONS_TYPE', 'expressions', 'array', parsed.expressions));
  else if (parsed.expressions.length > 3)
    shape.push(issue('EXPRESSIONS_COUNT', 'expressions', '0–3 structurally valid items', parsed.expressions));
  else parsed.expressions.forEach((expression, i) => {
    if (!object(expression)) { shape.push(issue('EXPRESSION_TYPE', `expressions[${i}]`, 'object', expression)); return; }
    for (const key of ['english_expression', 'meaning_ko', 'usage_example'])
      if (typeof expression[key] !== 'string' || !expression[key].trim())
        shape.push(issue('EXPRESSION_FIELD', `expressions[${i}].${key}`, 'nonempty string', expression[key]));
    if (!['user_actual_expression', 'ai_suggested_expression'].includes(String(expression.source_type)))
      shape.push(issue('EXPRESSION_SOURCE_TYPE', `expressions[${i}].source_type`, 'supported source type', expression.source_type));
  });
  if (shape.length) return fail('schema_parse', shape.slice(0, 12), content, usage);

  const repertoire = normalizeRepertoireExpressions(
    parsed.answer as string,
    parsed.expressions as NonNullable<AnswerGenerationOutput['expressions']>,
  );
  const softIssues = repertoire.issues.map(entry => issue(entry.code, `expressions[${entry.index}]`));
  let assessment: AnswerGenerationOutput['assessment'];
  if (request.includeAssessment === true && parsed.assessment !== undefined) {
    const parsedAssessment = parseOpicAssessment(parsed.assessment);
    if (parsedAssessment) {
      assessment = enforceKoreanMixGuardrail(parsedAssessment, request.originalStoryText);
    } else {
      softIssues.push(issue('ASSESSMENT_MALFORMED_FALLBACK', 'assessment'));
    }
  }
  const output: AnswerGenerationOutput = { schema_version: '1.1', status: 'ready', answer: parsed.answer as string,
    question_alignment: parsed.question_alignment as 'on_question' | 'needs_redirect',
    feedback_cards: parsed.feedback_cards as AnswerGenerationOutput['feedback_cards'],
    expressions: repertoire.expressions,
    ...(assessment ? { assessment } : {}),
    provider_metadata: { provider: 'openai', model, style: request.requestedStyle } };
  const validation = validateAnswerGenerationOutput(output, request);
  if (!validation.valid) {
    // The validator can embed user quotes in its error strings. Map them to fixed codes only.
    const issues = validation.errors.slice(0, 12).map(error => {
      if (error.includes('.original is not in user speech')) return issue('QUOTE_NOT_IN_USER_SPEECH', 'feedback_cards[].corrections[].original');
      if (error.includes('off-question feedback must start')) return issue('QUESTION_DRIFT_NOT_FIRST', 'feedback_cards[0].type');
      if (error.includes('at most one next-practice')) return issue('NEXT_PRACTICE_COUNT', 'feedback_cards');
      if (error.includes('practice script must not be repeated wholesale')) return issue('SCRIPT_DUPLICATED_IN_CARD', 'feedback_cards[].message_ko');
      return issue('CONTRACT_VALIDATION', 'output');
    });
    const semantic = issues.every(entry => entry.code !== 'CONTRACT_VALIDATION');
    return fail(semantic ? 'semantic_validation' : 'schema_parse', issues, content, usage);
  }
  return { output, raw_model_content: content, usage,
    softQualityIssues: softIssues };
}
