/** Evaluation-only comparison. Never imported by the product gateway. */
import * as fs from 'fs';
import * as path from 'path';
import { createHash, randomInt } from 'crypto';
import { execFileSync } from 'child_process';
import { config as loadEnv } from 'dotenv';
import { AnswerGenerationOutput, AnswerGenerationRequest, validateAnswerGenerationOutput } from '../src/ai/contracts';
import { ANSWER_GENERATION_COACHING_JSON_SCHEMA, ANSWER_GENERATION_SYSTEM_PROMPT } from '../src/server/serverOpenAiAdapters';
import { AnswerDiagnostic, processAnswerGenerationResponse } from '../src/server/answerGenerationDiagnostics';

export type SystemId = 'luna1' | 'luna2' | 'mini' | 'gemini' | 'terra';
export type NewSystemId = Exclude<SystemId, 'luna1'>;
export type CandidateLabel = 'A' | 'B' | 'C' | 'D' | 'E';
export interface ReferenceCase { readonly id: number; readonly question: string; readonly answer: string; }
export interface CandidateResult {
  readonly output?: AnswerGenerationOutput;
  readonly diagnostic?: AnswerDiagnostic;
  readonly latencyMs?: number;
  readonly usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number;
    cachedInputTokens?: number; thinkingTokens?: number };
  readonly httpStatus?: number;
  readonly firstPassHash?: string;
  readonly secondPassHash?: string;
  readonly changed?: boolean;
  readonly fieldsChanged?: string[];
}

export const MODEL_IDS: Record<NewSystemId, string> = {
  luna2: 'gpt-5.6-luna', mini: 'gpt-5.4-mini', gemini: 'gemini-3.8-flash', terra: 'gpt-5.6-terra',
};
export const LUNA_EDITOR_PROMPT = `You are a strict editor of an existing Korean-speaking English-coach AnswerGeneration result. The original question and learner answer are evidence; the first-pass JSON is a draft, not new factual evidence. Make the smallest necessary repairs and return ONLY the same schema_version 1.1 JSON shape.
Do not generate a fresh story. Preserve the learner's actual facts, intent, personal scenes, and voice. Do NOT add any location, person, activity, event, emotion, or factual detail unless the original learner answer clearly supports it. Omit a nonessential uncertain detail or mark an interpretation as uncertain in feedback; never silently turn it into fact.
Check the complete practice script for internal contradictions, reversed comparisons, incompatible timeline or phone-use claims, awkward calques, and needlessly formal wording. Resolve each using the original answer, not speculation. Prefer simple, natural, repeatable adult spoken English.
Keep the biggest communication issue first: question drift or a central meaning reversal normally requires a concrete core_diagnosis first; ordinary grammar does not. Keep only high-impact corrections whose original quotes occur exactly in the learner's answer. Preserve the dynamic card structure and 1–3 expressions.
Finalize the script before choosing expressions. Keep only idiomatic, reusable chunks actually present in the final script. Each usage_example must be a sentence copied exactly and contiguously from that final script. No scores, review notes, self-rating, chain of thought, or new fields.`;

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, '.local-beta', 'model-comparison-08h');
const sha = (value: string): string => createHash('sha256').update(value).digest('hex');
const json = (file: string): any => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeNew = (file: string, value: unknown): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2), { flag: 'wx' });
};
const allowedCase = (id: number): void => { if (!Number.isInteger(id) || id < 1 || id > 5) throw new Error('INVALID_CASE_ID'); };
const caseDir = (label: CandidateLabel, caseId: number): string => { allowedCase(caseId); return path.join(DIR, `case-${caseId}`, label); };

export function loadReferenceCases(source: string): ReferenceCase[] {
  const sections = source.split(/^# .*피드백\s*$/m).map(part => part.trim()).filter(Boolean);
  if (sections.length !== 5) throw new Error('EXPECTED_FIVE_REFERENCE_CASES');
  return sections.map((section, index) => {
    const questionBlock = section.split('## 문제')[1]?.split('## 답변')[0]?.trim();
    const answer = section.split('## 답변')[1]?.split('## 피드백')[0]?.trim();
    const question = questionBlock?.match(/[“"]([^”"]+)[”"]/)?.[1];
    if (!question || !answer) throw new Error(`INVALID_REFERENCE_CASE_${index + 1}`);
    return { id: index + 1, question, answer };
  });
}

export function onePassUserContent(item: ReferenceCase): string {
  return `Question (EN): ${item.question}\nQuestion (KO): \nUser Story: ${item.answer}\nRequested Style: simple`;
}
export function editorUserContent(item: ReferenceCase, draft: AnswerGenerationOutput): string {
  return `Question (EN): ${item.question}\nOriginal User Answer: ${item.answer}\nFirst-pass schema 1.1 draft JSON: ${JSON.stringify(draft)}`;
}
export function makeBlindMap(): Record<CandidateLabel, SystemId> {
  const systems: SystemId[] = ['luna1', 'luna2', 'mini', 'gemini', 'terra'];
  for (let i = systems.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [systems[i], systems[j]] = [systems[j], systems[i]];
  }
  return Object.fromEntries((['A','B','C','D','E'] as CandidateLabel[]).map((letter, i) => [letter, systems[i]])) as Record<CandidateLabel, SystemId>;
}
const labelFor = (map: Record<CandidateLabel, SystemId>, id: SystemId): CandidateLabel => {
  const label = (Object.keys(map) as CandidateLabel[]).find(key => map[key] === id);
  if (!label) throw new Error('MISSING_CANDIDATE_LABEL');
  return label;
};
export function balancedSchedule(): Array<{ caseId: number; system: NewSystemId }> {
  const systems: NewSystemId[] = ['mini','gemini','terra','luna2'];
  return Array.from({ length: 5 }, (_, caseIndex) =>
    Array.from({ length: 4 }, (_, slot) => ({ caseId: caseIndex + 1, system: systems[(caseIndex + slot) % 4] }))).flat();
}

const sensitiveKey = /authorization|api[_-]?key|access[_-]?token|secret|password|x-goog-api-key/i;
export function redactForLocalEvidence(value: unknown, secrets: string[] = []): unknown {
  if (Array.isArray(value)) return value.map(entry => redactForLocalEvidence(entry, secrets));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !sensitiveKey.test(key))
    .map(([key, entry]) => [key, redactForLocalEvidence(entry, secrets)]));
  if (typeof value === 'string') {
    let safe = value.replace(/Bearer\s+[^\s"']+/gi, '[REDACTED_TOKEN]')
      .replace(/^Authorization:.*$/gim, '[REDACTED_HEADER]');
    for (const secret of secrets.filter(Boolean)) safe = safe.split(secret).join('[REDACTED]');
    return safe;
  }
  return value;
}
function safeResponseBody(body: string): string {
  const secrets = [process.env.OPENAI_API_KEY || '', process.env.GEMINI_API_KEY || ''];
  try { return JSON.stringify(redactForLocalEvidence(JSON.parse(body), secrets)); }
  catch { return redactForLocalEvidence(body, secrets) as string; }
}
const issue = (stage: AnswerDiagnostic['failure_stage'], code: string, at: string): AnswerDiagnostic =>
  ({ failure_stage: stage, issues: [{ code, path: at }] });

export function normalizeOpenAi(body: string, request: AnswerGenerationRequest, model: string): CandidateResult {
  const processed = processAnswerGenerationResponse(body, request);
  return { output: processed.output && { ...processed.output,
    provider_metadata: { provider: 'openai', model, style: request.requestedStyle } },
    diagnostic: processed.diagnostic,
    usage: { inputTokens: processed.usage?.input_tokens, outputTokens: processed.usage?.output_tokens,
      totalTokens: processed.usage?.input_tokens !== undefined && processed.usage?.output_tokens !== undefined
        ? processed.usage.input_tokens + processed.usage.output_tokens : undefined,
      cachedInputTokens: processed.usage?.cached_tokens } };
}
export function normalizeGemini(body: string, request: AnswerGenerationRequest): CandidateResult {
  let envelope: any;
  try { envelope = JSON.parse(body); }
  catch { return { diagnostic: issue('json_parse', 'PROVIDER_BODY_JSON', 'provider.body') }; }
  if (!envelope || !Array.isArray(envelope.candidates))
    return { diagnostic: issue('unexpected_provider_envelope', 'PROVIDER_CANDIDATES', 'provider.candidates') };
  const parts = envelope.candidates[0]?.content?.parts;
  const content = Array.isArray(parts) ? parts.filter((part: any) => !part.thought && typeof part.text === 'string')
    .map((part: any) => part.text).join('') : '';
  const thinkingTokens = envelope.usageMetadata?.thoughtsTokenCount;
  const visibleOutputTokens = envelope.usageMetadata?.candidatesTokenCount;
  const usage = { inputTokens: envelope.usageMetadata?.promptTokenCount,
    outputTokens: typeof visibleOutputTokens === 'number' && typeof thinkingTokens === 'number'
      ? visibleOutputTokens + thinkingTokens : visibleOutputTokens,
    totalTokens: envelope.usageMetadata?.totalTokenCount,
    cachedInputTokens: envelope.usageMetadata?.cachedContentTokenCount,
    thinkingTokens };
  if (!content.trim()) return { diagnostic: issue('missing_model_content', 'MODEL_CONTENT_MISSING', 'provider.candidates[0].content.parts'), usage };
  const processed = processAnswerGenerationResponse(JSON.stringify({ output_text: content }), request);
  return { output: processed.output && { ...processed.output,
    provider_metadata: { provider: 'google', model: MODEL_IDS.gemini, style: request.requestedStyle } },
    diagnostic: processed.diagnostic, usage };
}

function loadBaseline(): any {
  const baseline = json(path.join(ROOT, '.local-beta', 'feedback08g', 'real-feedback-rereview.json'));
  if (baseline.source_commit !== '13c6cf4e8e312dd40b03a4ae170fae6b516641e6' || baseline.cases?.length !== 5)
    throw new Error('INVALID_08G_BASELINE');
  return baseline;
}
function frozenState() {
  const cases = loadReferenceCases(fs.readFileSync(path.join(ROOT, 'docs', '피드백_Sample.md'), 'utf8'));
  const baseline = loadBaseline();
  const promptHash = sha(ANSWER_GENERATION_SYSTEM_PROMPT);
  if (baseline.prompt_hash !== promptHash) throw new Error('PROMPT_DIFFERS_FROM_08G_BASELINE');
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  try { execFileSync('git', ['merge-base', '--is-ancestor', baseline.source_commit, 'HEAD'], { cwd: ROOT }); }
  catch { throw new Error('08F_SOURCE_NOT_IN_CURRENT_LINEAGE'); }
  return { sourceCommit: head, promptHash, editorHash: sha(LUNA_EDITOR_PROMPT),
    schemaHash: sha(JSON.stringify(ANSWER_GENERATION_COACHING_JSON_SCHEMA)),
    harnessHash: sha(fs.readFileSync(__filename, 'utf8')),
    cases: cases.map(item => ({ caseId: item.id, questionHash: sha(item.question), answerHash: sha(item.answer),
      firstPassHash: sha(JSON.stringify(baseline.cases[item.id - 1].output)) })) };
}
function assertFrozen(manifest: any): void {
  if (JSON.stringify(manifest.freeze) !== JSON.stringify(frozenState())) throw new Error('EVALUATION_FREEZE_CHANGED');
}
function prepare(): void {
  if (fs.existsSync(path.join(DIR, 'manifest.json'))) throw new Error('COMPARISON_ALREADY_PREPARED');
  const freeze = frozenState();
  const map = makeBlindMap();
  writeNew(path.join(DIR, 'blind-map.json'), map);
  writeNew(path.join(DIR, 'manifest.json'), { task: 'P5-MVP-08H', freeze, schedule: balancedSchedule(),
    modelIds: MODEL_IDS,
    settings: { openai: { reasoningEffort: 'none', maxOutputTokens: 1200 },
      gemini: { thinkingLevel: 'LOW', maxOutputTokens: 1200 } } });
  fs.writeFileSync(path.join(DIR, 'call-ledger.ndjson'), '', { flag: 'wx' });
  process.stdout.write('Comparison prepared offline; 0 new calls.\n');
}
function readLedger(): any[] {
  const file = path.join(DIR, 'call-ledger.ndjson');
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
}
function appendLedger(row: any): void {
  fs.appendFileSync(path.join(DIR, 'call-ledger.ndjson'), JSON.stringify(row) + '\n');
}
function requestFor(item: ReferenceCase): AnswerGenerationRequest {
  return { requestId: `case-${item.id}`, promptEn: item.question, taskType: 'description',
    originalStoryText: item.answer, requestedStyle: 'simple' };
}
function baselineOutput(caseId: number): AnswerGenerationOutput {
  allowedCase(caseId);
  return loadBaseline().cases[caseId - 1].output as AnswerGenerationOutput;
}
export function openAiPayload(model: string, item: ReferenceCase, system: NewSystemId): object {
  const editing = system === 'luna2';
  return { model, input: [
    { role: 'system', content: editing ? LUNA_EDITOR_PROMPT : ANSWER_GENERATION_SYSTEM_PROMPT },
    { role: 'user', content: editing ? editorUserContent(item, baselineOutput(item.id)) : onePassUserContent(item) },
  ], store: false, reasoning: { effort: 'none' }, max_output_tokens: 1200,
  text: { format: { type: 'json_schema', name: 'answer_generation_coaching', strict: true,
    schema: ANSWER_GENERATION_COACHING_JSON_SCHEMA } } };
}
export function geminiPayload(item: ReferenceCase): object {
  return { system_instruction: { parts: [{ text: ANSWER_GENERATION_SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: onePassUserContent(item) }] }],
    generationConfig: { thinkingConfig: { thinkingLevel: 'LOW' }, maxOutputTokens: 1200,
      responseFormat: { text: { mimeType: 'application/json', schema: ANSWER_GENERATION_COACHING_JSON_SCHEMA } } } };
}
async function dispatchOne(system: NewSystemId, item: ReferenceCase, label: CandidateLabel): Promise<void> {
  const directory = caseDir(label, item.id);
  fs.mkdirSync(directory, { recursive: true });
  if (fs.existsSync(path.join(directory, 'raw.json'))) throw new Error('CALL_ALREADY_HAS_RAW_ARTIFACT');
  const sequence = readLedger().filter(row => row.event === 'dispatch_reserved').length + 1;
  if (sequence > 20) throw new Error('TWENTY_CALL_CAP_EXCEEDED');
  appendLedger({ event: 'dispatch_reserved', callNumber: sequence, system, caseId: item.id, at: new Date().toISOString() });
  const started = Date.now();
  let status = 0;
  try {
    const google = system === 'gemini';
    const model = MODEL_IDS[system];
    const response = await fetch(google
      ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
      : 'https://api.openai.com/v1/responses', {
      method: 'POST', headers: google
        ? { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! }
        : { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY!}` },
      body: JSON.stringify(google ? geminiPayload(item) : openAiPayload(model, item, system)),
      signal: AbortSignal.timeout(90000),
    });
    status = response.status;
    const responseBody = await response.text();
    const latencyMs = Date.now() - started;
    const requestId = response.headers.get('x-request-id') || response.headers.get('x-goog-request-id') || undefined;
    writeNew(path.join(directory, 'raw.json'), { caseId: item.id, model: MODEL_IDS[system],
      promptHash: system === 'luna2' ? sha(LUNA_EDITOR_PROMPT) : sha(ANSWER_GENERATION_SYSTEM_PROMPT),
      httpStatus: status, requestId, receivedAt: new Date().toISOString(),
      responseBody: safeResponseBody(responseBody) }); // Always before parse/validation.
    let result: CandidateResult;
    if (!response.ok) result = { diagnostic: issue('http_provider', 'HTTP_STATUS', 'provider.status') };
    else result = google ? normalizeGemini(responseBody, requestFor(item))
      : normalizeOpenAi(responseBody, requestFor(item), model);
    if (system === 'luna2' && result.output) {
      const first = baselineOutput(item.id);
      const fields = ['answer','question_alignment','feedback_cards','expressions'].filter(key =>
        JSON.stringify((first as any)[key]) !== JSON.stringify((result.output as any)[key]));
      result = { ...result, firstPassHash: sha(JSON.stringify(first)), secondPassHash: sha(JSON.stringify(result.output)),
        changed: fields.length > 0, fieldsChanged: fields };
    }
    writeNew(path.join(directory, 'diagnostic.json'), { caseId: item.id, model: MODEL_IDS[system],
      promptHash: system === 'luna2' ? sha(LUNA_EDITOR_PROMPT) : sha(ANSWER_GENERATION_SYSTEM_PROMPT),
      httpStatus: status, requestId, latencyMs,
      failureStage: result.diagnostic?.failure_stage || null, issues: result.diagnostic?.issues || [], usage: result.usage,
      firstPassHash: result.firstPassHash, secondPassHash: result.secondPassHash,
      changed: result.changed, fieldsChanged: result.fieldsChanged });
    if (result.output) writeNew(path.join(directory, 'parsed.json'), result.output);
    appendLedger({ event: 'completed', callNumber: sequence, system, caseId: item.id,
      success: Boolean(result.output), failureStage: result.diagnostic?.failure_stage || null,
      at: new Date().toISOString() });
  } catch {
    if (!fs.existsSync(path.join(directory, 'diagnostic.json')))
      writeNew(path.join(directory, 'diagnostic.json'), { caseId: item.id, model: MODEL_IDS[system],
        httpStatus: status, latencyMs: Date.now() - started,
        failureStage: status ? 'local_processing' : 'http_provider',
        issues: [{ code: status ? 'LOCAL_EVIDENCE_OR_PROCESSING_FAILURE' : 'TRANSPORT_FAILURE', path: 'evaluation' }] });
    appendLedger({ event: 'completed', callNumber: sequence, system, caseId: item.id, success: false,
      failureStage: status ? 'local_processing' : 'http_provider', at: new Date().toISOString() });
  }
}
async function dispatch(): Promise<void> {
  const manifest = json(path.join(DIR, 'manifest.json'));
  assertFrozen(manifest);
  loadEnv({ path: path.join(ROOT, '.env.local'), quiet: true });
  if (!process.env.OPENAI_API_KEY?.trim() || !process.env.GEMINI_API_KEY?.trim())
    throw new Error('APPROVED_PROVIDER_CREDENTIAL_MISSING: no requests dispatched');
  if (process.env.JUST_SPEAK_BLIND_08H_AUTHORIZATION !== 'APPROVED_20_CALLS_08H')
    throw new Error('BLIND_COMPARISON_AUTHORIZATION_GATE');
  const map = json(path.join(DIR, 'blind-map.json')) as Record<CandidateLabel, SystemId>;
  const cases = loadReferenceCases(fs.readFileSync(path.join(ROOT, 'docs', '피드백_Sample.md'), 'utf8'));
  const schedule = manifest.schedule as ReturnType<typeof balancedSchedule>;
  for (const slot of schedule) {
    assertFrozen(manifest);
    const rows = readLedger();
    if (rows.some(row => row.event === 'dispatch_reserved' && row.system === slot.system && row.caseId === slot.caseId)) continue;
    if (rows.filter(row => row.event === 'dispatch_reserved').length >= 20) break;
    await dispatchOne(slot.system, cases[slot.caseId - 1], labelFor(map, slot.system));
  }
  process.stdout.write(`New dispatches: ${readLedger().filter(row => row.event === 'dispatch_reserved').length}/20\n`);
}

export function renderBlindPack(cases: ReferenceCase[], outputs: Record<CandidateLabel, Array<AnswerGenerationOutput | null>>): string {
  const lines = ['# 그냥 말해 — 블라인드 피드백 비교', '',
    '다섯 사례의 연습 대본·피드백·익힐 표현을 읽고 자연스럽게 판단해 주세요. 후보 글자는 모든 사례에서 같은 시스템을 뜻합니다.',
    '없는 사실, 어색한 말하기, 핵심 문제의 순서, 이야기 보존, 대본 앞뒤의 일치, 외울 만한 표현을 살펴보세요.',
    '모델·제공자·가격·속도 정보는 선택을 마칠 때까지 공개하지 않습니다.', ''];
  for (const item of cases) {
    lines.push(`## 사례 ${item.id}`, '', '### 질문', '', item.question, '', '### 내 원답변', '', item.answer, '');
    for (const letter of ['A','B','C','D','E'] as CandidateLabel[]) {
      const result = outputs[letter]?.[item.id - 1];
      lines.push(`### 후보 ${letter}`, '');
      if (!result) { lines.push('이 후보는 이번 사례에서 유효한 결과를 만들지 못했습니다.', ''); continue; }
      lines.push('**연습 대본**', '', result.answer || '', '', '**피드백**', '');
      for (const card of result.feedback_cards || []) {
        if (card.type === 'corrections') {
          lines.push(`- **${card.title_ko}**`);
          for (const correction of card.corrections) lines.push(`  - ${correction.original} → ${correction.improved} (${correction.reason_ko})`);
        } else lines.push(`- **${card.title_ko}**: ${card.message_ko}`);
      }
      lines.push('', '**익힐 표현**', '');
      for (const expression of result.expressions || [])
        lines.push(`- **${expression.english_expression}** — ${expression.meaning_ko}\n  - ${expression.usage_example}`);
      lines.push('');
    }
    lines.push('**내 선택**', '', '1위: ___  ', '2위: ___  ', '탈락시키고 싶은 후보: ___  ', '메모: ______________________________', '');
  }
  return lines.join('\n');
}
export function structuralAudit(output: AnswerGenerationOutput | null, item: ReferenceCase): Record<string, unknown> {
  if (!output) return { parseSuccess: false, schemaSuccess: false };
  const check = validateAnswerGenerationOutput(output, requestFor(item));
  if (!output.answer || !output.feedback_cards || !output.expressions)
    return { parseSuccess: true, schemaSuccess: false, sanitizedIssues: ['REQUIRED_FIELD_MISSING'] };
  const cards = output.feedback_cards;
  const cardMessages = cards.map(card => 'message_ko' in card ? card.message_ko : '');
  const script = output.answer.trim();
  const expressions = output.expressions;
  return {
    parseSuccess: true, schemaSuccess: check.valid,
    sanitizedIssues: check.valid ? [] : check.errors.map(() => 'CONTRACT_VALIDATION'),
    feedbackCardCount: cards.length,
    expressionCount: expressions.length,
    emptyFields: !script || cards.some(card => !card.title_ko.trim() ||
      ('message_ko' in card ? !card.message_ko.trim() : card.corrections.length === 0)) ||
      expressions.some(expression => !expression.english_expression.trim() || !expression.meaning_ko.trim() || !expression.usage_example.trim()),
    expressionExamplesInScript: expressions.every(expression => script.includes(expression.usage_example)),
    scriptDuplicatedInCard: cardMessages.some(message => message.includes(script)),
    questionDriftFirst: item.id === 2 ? cards[0]?.type === 'core_diagnosis' : null,
    centralContradictionFirst: item.id === 5 ? cards[0]?.type === 'core_diagnosis' : null,
    knownStringIndicators: {
      coworkingSpace: item.id === 1 ? /coworking space/i.test(script) : null,
      makeAnEffort: item.id === 2 ? /make an effort/i.test(script) : null,
      confidentWriting: item.id === 3 ? /i was writing/i.test(script) : null,
      basedOnOurPromise: item.id === 5 ? /based on our promise/i.test(script) : null,
    },
    properNounsAndEvents: 'human review required',
  };
}
const PRICING_USD_PER_MILLION: Record<SystemId, { input: number; cached: number; output: number }> = {
  luna1: { input: 0.20, cached: 0.02, output: 1.20 },
  luna2: { input: 0.20, cached: 0.02, output: 1.20 },
  mini: { input: 0.75, cached: 0.075, output: 4.50 },
  gemini: { input: 0.75, cached: 0.075, output: 3.75 },
  terra: { input: 2.00, cached: 0.20, output: 12.00 },
};
function knownCost(usage: CandidateResult['usage'], system: SystemId): number | null {
  if (typeof usage?.inputTokens !== 'number' || typeof usage.outputTokens !== 'number') return null;
  const rate = PRICING_USD_PER_MILLION[system];
  const cached = Math.min(usage.cachedInputTokens || 0, usage.inputTokens);
  return ((usage.inputTokens - cached) * rate.input + cached * rate.cached + usage.outputTokens * rate.output) / 1_000_000;
}
const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b);
  return sorted.length % 2 ? sorted[Math.floor(sorted.length / 2)]
    : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
};
function renderOperationalReport(map: Record<CandidateLabel, SystemId>,
  outputs: Record<CandidateLabel, Array<AnswerGenerationOutput | null>>): string {
  const baseline = loadBaseline();
  const lines = ['# P5 08H operational comparison — SEALED UNTIL BLIND PICKS', '',
    'Pricing observed 2026-09-27; USD per 1M text tokens. Estimates exclude ASR and taxes.',
    'OpenAI: https://developers.openai.com/api/docs/pricing',
    'Gemini: https://ai.google.dev/gemini-api/docs/pricing', '',
    '| Candidate | System | Provider | Valid / 5 | Tokens (input / output / total) | Median new-call latency | Estimated USD / answer | Estimated USD / 100 answers |',
    '|---|---|---|---:|---|---:|---:|---:|'];
  for (const letter of ['A','B','C','D','E'] as CandidateLabel[]) {
    const system = map[letter];
    const usageRows: NonNullable<CandidateResult['usage']>[] = [];
    const latencies: number[] = [];
    const costs: number[] = [];
    for (let id = 1; id <= 5; id++) {
      const original = baseline.cases[id - 1];
      const firstUsage = { inputTokens: original.token_usage?.input_tokens,
        outputTokens: original.token_usage?.output_tokens,
        totalTokens: original.token_usage?.total_tokens };
      if (system === 'luna1') {
        usageRows.push(firstUsage);
        const cost = knownCost(firstUsage, 'luna1');
        if (cost !== null) costs.push(cost);
        continue;
      }
      const file = path.join(caseDir(letter, id), 'diagnostic.json');
      const current = fs.existsSync(file) ? json(file) : {};
      if (current.usage) usageRows.push(system === 'luna2' ? {
        inputTokens: typeof current.usage.inputTokens === 'number' && typeof firstUsage.inputTokens === 'number'
          ? current.usage.inputTokens + firstUsage.inputTokens : undefined,
        outputTokens: typeof current.usage.outputTokens === 'number' && typeof firstUsage.outputTokens === 'number'
          ? current.usage.outputTokens + firstUsage.outputTokens : undefined,
        totalTokens: typeof current.usage.totalTokens === 'number' && typeof firstUsage.totalTokens === 'number'
          ? current.usage.totalTokens + firstUsage.totalTokens : undefined,
      } : current.usage);
      if (typeof current.latencyMs === 'number') latencies.push(current.latencyMs);
      const secondCost = knownCost(current.usage, system);
      const firstCost = system === 'luna2' ? knownCost(firstUsage, 'luna1') : 0;
      if (secondCost !== null && firstCost !== null) costs.push(secondCost + firstCost);
    }
    const tokenTotal = (key: 'inputTokens' | 'outputTokens' | 'totalTokens') => {
      const values = usageRows.map(row => row[key]);
      return values.every(value => typeof value === 'number') && values.length === 5
        ? values.reduce<number>((sum, value) => sum + (value || 0), 0).toString() : 'partial';
    };
    const averageCost = costs.length === 5 ? costs.reduce((a,b) => a+b, 0) / 5 : null;
    const latency = median(latencies);
    lines.push(`| ${letter} | ${system} | ${system === 'gemini' ? 'Google' : 'OpenAI'} | ${outputs[letter].filter(Boolean).length}/5 | ${tokenTotal('inputTokens')} / ${tokenTotal('outputTokens')} / ${tokenTotal('totalTokens')} | ${latency === null ? 'unavailable' : `${Math.round(latency)} ms${system === 'luna2' ? ' (editor only)' : ''}`} | ${averageCost === null ? 'unavailable' : averageCost.toFixed(6)} | ${averageCost === null ? 'unavailable' : (averageCost * 100).toFixed(4)} |`);
  }
  lines.push('', 'The Luna one-pass historical run has no reliable latency record. Luna two-pass latency above measures only the new editor call; combined end-to-end latency is unavailable.',
    'Provider complexity: the OpenAI candidates can reuse the existing provider infrastructure; Gemini requires separate credentials, adapter, and monitoring; Luna two-pass requires two sequential requests.',
    'Costs are arithmetic estimates from returned token counts and dated standard prices; missing usage prevents a complete estimate. No model preference is inferred here.');
  return lines.join('\n');
}
function render(): void {
  const manifest = json(path.join(DIR, 'manifest.json'));
  assertFrozen(manifest);
  const map = json(path.join(DIR, 'blind-map.json')) as Record<CandidateLabel, SystemId>;
  const cases = loadReferenceCases(fs.readFileSync(path.join(ROOT, 'docs', '피드백_Sample.md'), 'utf8'));
  const rows = readLedger();
  if (rows.filter(row => row.event === 'dispatch_reserved').length !== 20) throw new Error('COMPARISON_INCOMPLETE');
  const outputs = {} as Record<CandidateLabel, Array<AnswerGenerationOutput | null>>;
  for (const letter of ['A','B','C','D','E'] as CandidateLabel[]) {
    outputs[letter] = cases.map(item => {
      if (map[letter] === 'luna1') {
        const base = loadBaseline().cases[item.id - 1];
        return base.parse_result === 'accepted' ? base.output as AnswerGenerationOutput : null;
      }
      const file = path.join(caseDir(letter, item.id), 'parsed.json');
      return fs.existsSync(file) ? json(file) as AnswerGenerationOutput : null;
    });
  }
  const pack = renderBlindPack(cases, outputs);
  if (/gpt-5|gemini|openai|google|luna|terra|mini|provider_metadata|response_id|token usage|latency/i.test(pack))
    throw new Error('BLIND_PACK_IDENTITY_LEAK');
  fs.writeFileSync(path.join(DIR, 'P5_MODEL_BLIND_REVIEW.md'), pack, { flag: 'wx' });
  const audit = Object.fromEntries((['A','B','C','D','E'] as CandidateLabel[]).map(letter =>
    [letter, cases.map(item => structuralAudit(outputs[letter][item.id - 1], item))]));
  writeNew(path.join(DIR, 'structural-audit.json'), audit);
  fs.writeFileSync(path.join(DIR, 'P5_MODEL_OPERATIONAL_COMPARISON_SEALED.md'),
    renderOperationalReport(map, outputs), { flag: 'wx' });
  process.stdout.write('Blind quality pack created. Identity mapping remains sealed.\n');
}

if (require.main === module) {
  const mode = process.argv[2];
  const task = mode === 'prepare' ? Promise.resolve(prepare()) : mode === 'dispatch' ? dispatch()
    : mode === 'render' ? Promise.resolve(render()) : Promise.reject(new Error('USE_PREPARE_DISPATCH_OR_RENDER'));
  void task.catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
}
