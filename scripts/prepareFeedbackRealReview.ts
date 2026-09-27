/** Evaluation-only five-case review. `prepare` is offline; dispatch requires separate paid-call approval. */
import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { AnswerGenerationOutput, AnswerGenerationRequest, validateAnswerGenerationOutput } from '../src/ai/contracts';
import { ANSWER_GENERATION_SYSTEM_PROMPT, ServerOpenAiLunaAnswerGenerationProvider } from '../src/server/serverOpenAiAdapters';
import { createFeedbackEvaluationCapture } from './feedbackEvaluationCapture';

const root = path.resolve(__dirname, '..');
const runId = process.env.JUST_SPEAK_FEEDBACK_EVAL_RUN_ID || 'p5-08d-next';
if (!/^[a-z0-9-]{1,50}$/.test(runId)) throw new Error('INVALID_EVALUATION_RUN_ID');
const outputDir = path.join(root, '.local-beta', 'feedback-eval', runId);
const samplePath = path.join(root, 'docs', '피드백_Sample.md');
const packPath = path.join(outputDir, 'P5_FEEDBACK_REAL_REVIEW.md');
const ledgerPath = path.join(outputDir, 'P5_FEEDBACK_REAL_REVIEW_ATTEMPTS.json');
const promptHash = createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex');
const source = fs.readFileSync(samplePath, 'utf8');
const sections = source.split(/^# .*피드백\s*$/m).map(part => part.trim()).filter(Boolean);
if (sections.length !== 5) throw new Error(`EXPECTED_FIVE_CASES: found ${sections.length}`);

const guidance = [
  '집에 있으면 쉬고 충전된다는 의도와 INTJ/homebody 개성을 살린다. 반복과 무너진 표현 중 영향이 큰 것만 고친다.',
  '질문은 집에서 보낸 특정 하루인데 답은 주말 애견카페 루틴이라는 이탈을 첫 카드에서 말한다. 집에서 보낸 하루를 지어내지 않는다.',
  'flower/fur와 한국어 탐색 표현은 확실성의 정도를 표시하며 해석한다. 강아지를 안는 장면과 감정을 쉬운 표현으로 살린다.',
  '코로나로 신혼여행이 바뀌고 유럽 여행 중 니스가 기억에 남았다는 흐름을 살린다. 과거시제와 직역 중 핵심만 고친다.',
  '첫 문장의 대면 소통 방향이 본문과 반대라는 점을 잡는다. 친구 집에 전화하면 부모님이 먼저 받던 장면을 살리고 직역을 줄인다.',
];

const cases = sections.map((section, index) => {
  const questionBlock = section.split('## 문제')[1]?.split('## 답변')[0]?.trim();
  const answer = section.split('## 답변')[1]?.split('## 피드백')[0]?.trim();
  const reference = section.split('## 피드백')[1]?.trim();
  const question = questionBlock?.match(/[“"]([^”"]+)[”"]/)?.[1];
  if (!question || !answer || !reference) throw new Error(`INVALID_SAMPLE_CASE_${index + 1}`);
  return { number: index + 1, question, answer, reference, guidance: guidance[index] };
});

function structuralChecks(output: AnswerGenerationOutput, request: AnswerGenerationRequest, caseNumber: number): string[] {
  const checks: string[] = [];
  const validation = validateAnswerGenerationOutput(output, request);
  checks.push(`계약: ${validation.valid ? 'PASS' : `FAIL (${validation.errors.join('; ')})`}`);
  checks.push(`대본: ${output.answer?.trim() ? 'PASS' : 'FAIL'}`);
  checks.push(`카드 수: ${output.feedback_cards?.length && output.feedback_cards.length <= 5 ? 'PASS' : 'FAIL'}`);
  checks.push(`표현 수: ${output.expressions?.length && output.expressions.length <= 3 ? 'PASS' : 'FAIL'}`);
  checks.push(`점수 필드: ${JSON.stringify(output).match(/"(?:score|rating|grade)"\s*:/i) ? 'FAIL' : 'PASS'}`);
  checks.push(`빈 카드: ${output.feedback_cards?.some(card => !card.title_ko?.trim() || ('message_ko' in card ? !card.message_ko?.trim() : !card.corrections?.length)) ? 'FAIL' : 'PASS'}`);
  checks.push(`질문 이탈 첫 카드: ${caseNumber === 2 ? (output.feedback_cards?.[0]?.type === 'core_diagnosis' ? 'PASS' : 'FAIL') : '해당 없음'}`);
  checks.push(`대본 카드 중복: ${output.answer && output.feedback_cards?.some(card => 'message_ko' in card && card.message_ko.includes(output.answer!)) ? 'FAIL' : 'PASS'}`);
  checks.push(`표현 예문 대본 포함: ${output.expressions?.every(expression => output.answer?.includes(expression.usage_example)) ? 'PASS' : 'FAIL'}`);
  checks.push('새 고유명사/사건: 사람 검토 필요 (자동 판정 불가)');
  return checks;
}

function renderPack(outputs: Array<AnswerGenerationOutput | null>, attempts: Array<{ caseNumber: number; status: string; error?: string }> = []) {
  const lines = ['# P5 피드백 실제 모델 검토', '', `실행: ${runId} · 모델: gpt-5.6-luna · AnswerGeneration만 사용 · ASR 없음`,
    `프롬프트 SHA-256: ${promptHash}`,
    '', '상태: ' + (attempts.length === 0 ? 'REAL FEEDBACK REVIEW AUTHORIZATION REQUIRED' :
      `실 API 호출 ${attempts.length}/5건, 정상 출력 ${outputs.filter(Boolean).length}건. 언어 품질은 사용자 검토 대기.`),
    '', '샘플 피드백은 코칭 행동의 기준이며, 동일 문장 재현을 요구하지 않습니다.', ''];
  for (const item of cases) {
    const output = outputs[item.number - 1];
    const attempt = attempts.find(entry => entry.caseNumber === item.number);
    const request: AnswerGenerationRequest = { requestId: `case-${item.number}`, promptEn: item.question,
      taskType: 'description', originalStoryText: item.answer, requestedStyle: 'simple' };
    lines.push(`## 사례 ${item.number}`, '', '### A. Question', '', item.question, '', '### B. User Answer', '', item.answer,
      '', '### C. Reference feedback characteristics', '', item.guidance, '', '<details><summary>원본 참고 피드백</summary>', '',
      item.reference, '', '</details>', '', '### D. New model practice script', '',
      output?.answer || (attempt ? `출력 없음 (${attempt.status}${attempt.error ? `: ${attempt.error}` : ''})` : '호출 전'), '', '### E. New feedback cards', '');
    if (output?.feedback_cards) for (const card of output.feedback_cards) {
      lines.push(`- **${card.type} — ${card.title_ko}**: ${'message_ko' in card ? card.message_ko : card.corrections.map(c => `${c.original} → ${c.improved} (${c.reason_ko})`).join('; ')}`);
    } else lines.push(attempt ? '출력 없음' : '호출 전');
    lines.push('', '### F. Takeaway expressions', '');
    if (output?.expressions) for (const expression of output.expressions) lines.push(`- **${expression.english_expression}** — ${expression.meaning_ko}\n  - ${expression.usage_example}`);
    else lines.push(attempt ? '출력 없음' : '호출 전');
    lines.push('', '### Structural checks', '');
    if (output) lines.push(...structuralChecks(output, request, item.number).map(check => `- ${check}`));
    else lines.push('- 실제 출력 없음: 구조 검사 불가');
    const diagnosticPath = path.join(outputDir, `case-${item.number}-diagnostic.json`);
    if (fs.existsSync(diagnosticPath)) {
      const diagnostic = JSON.parse(fs.readFileSync(diagnosticPath, 'utf8'));
      lines.push(`- 처리 단계: ${diagnostic.failure_stage || 'success'}`);
      for (const entry of diagnostic.issues || []) lines.push(`- ${entry.code}: ${entry.path}`);
      lines.push(`- 토큰: 입력 ${diagnostic.usage?.input_tokens ?? '미상'}, 출력 ${diagnostic.usage?.output_tokens ?? '미상'}`);
    }
    lines.push('');
  }
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(packPath, lines.join('\n'), 'utf8');
  return packPath;
}

async function main() {
  const mode = process.argv[2] || 'prepare';
  if (mode === 'prepare') {
    if (fs.existsSync(ledgerPath)) throw new Error('REVIEW_ALREADY_DISPATCHED: preserve the completed review pack');
    process.stdout.write(`${renderPack(cases.map(() => null))}\n`);
    return;
  }
  if (mode !== 'dispatch-five') throw new Error('USE_PREPARE_OR_DISPATCH_FIVE');
  if (process.env.JUST_SPEAK_FEEDBACK_EVAL_AUTHORIZATION !== `APPROVED:${runId}:5`) {
    throw new Error('REAL_FEEDBACK_REVIEW_AUTHORIZATION_REQUIRED');
  }
  if (!process.env.OPENAI_API_KEY) throw new Error('SERVER_API_KEY_REQUIRED');
  // A durable ledger is created before the first request so a crash cannot cause a second run.
  fs.mkdirSync(outputDir, { recursive: true });
  if (fs.existsSync(ledgerPath)) throw new Error('REVIEW_ATTEMPTS_ALREADY_EXIST: never repeat these five calls');
  const attempts: Array<{ caseNumber: number; status: string; error?: string }> = [];
  fs.writeFileSync(ledgerPath, JSON.stringify(attempts, null, 2), { flag: 'wx' });
  let calls = 0;
  const provider = new ServerOpenAiLunaAnswerGenerationProvider({ isLiveCallAuthorized: true,
    betaBeforeDispatch: () => { if (++calls > 5) throw new Error('FIVE_CALL_CAP_EXCEEDED'); },
    answerGenerationEvaluation: createFeedbackEvaluationCapture(outputDir, promptHash) });
  const outputs: Array<AnswerGenerationOutput | null> = cases.map(() => null);
  for (const item of cases) {
    const request: AnswerGenerationRequest = { requestId: `case-${item.number}`, promptEn: item.question,
      taskType: 'description', originalStoryText: item.answer, requestedStyle: 'simple' };
    const attempt = { caseNumber: item.number, status: 'dispatch_reserved' };
    attempts.push(attempt);
    fs.writeFileSync(ledgerPath, JSON.stringify(attempts, null, 2));
    try {
      outputs[item.number - 1] = await provider.generateAnswer(request);
      fs.writeFileSync(path.join(outputDir, `case-${item.number}-output.json`), JSON.stringify(outputs[item.number - 1], null, 2));
      attempt.status = 'completed';
    } catch (error) {
      attempt.status = 'failed';
      (attempt as { error?: string }).error = error instanceof Error ? error.message : 'UNKNOWN_ERROR';
    } finally {
      fs.writeFileSync(ledgerPath, JSON.stringify(attempts, null, 2));
      renderPack(outputs, attempts);
    }
  }
  process.stdout.write(`${packPath}\nCalls dispatched: ${calls}\n`);
}

void main().catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
