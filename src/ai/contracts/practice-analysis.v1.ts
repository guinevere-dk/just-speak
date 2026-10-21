/**
 * practice-analysis.v1.ts
 * 말하기 연습 분석(PracticeAnalysis) 독립 작업 계약 (v1.0)
 * 
 * 제품 불변 규칙:
 * - 당시 실제 제시 질문 스냅샷과 사용된 전사(raw vs user_corrected), 기준 대본을 기반으로 분석한다.
 * - 대본과의 단순 문자열 일치도를 점수화하지 않는다.
 * - 질문 적합성, 근거 기반 교정, 선택적 표현 개선을 제시한다.
 * - 교정 근거(original_quote)는 실제 사용된 전사에 존재하는 내용이어야 한다 (없는 실수 날조 금지).
 * - UI ID, 횟수, 날짜, 결제 등의 관리 데이터는 AI가 생성하지 않는다.
 */

import { AnalysisStatus, ValidationResult, checkNoAdministrativeFields } from './common.v1';
import { ExpressionItem } from './answer-generation.v1';
import { TelemetryLog, validateTelemetryLog } from './telemetry.v1';

export type QuestionFit = 'well_matched' | 'partially_matched' | 'off_topic';
export type HelpState = 'script_hidden' | 'script_peeked';

export interface PracticeAnalysisRequest {
  practiceGoal?: import('../../domain/practiceGoal').PracticeGoal | null;
  requestId: string;
  submissionId?: string;
  presentedQuestionSnapshot: {
    variantId: string;
    promptEn: string;
    promptKo?: string;
    taskType: string;
  };
  transcriptUsed: {
    type: 'raw' | 'user_corrected';
    text: string;
  };
  rawTranscriptText: string;
  userCorrectedTranscriptText?: string;
  answerVersionUsed: {
    id: string;
    answerText: string;
    style?: 'simple' | 'rich';
  };
  helpState: HelpState;
  baselineTranscriptText?: string;
  recommendedExpressions?: string[];
  isRecallSpeaking?: boolean;
  recallContext?: {
    practiceAttemptId: string;
    noteId: string;
    familyId: string;
    assistance: 'UNAIDED_RECALL' | 'ASSISTED_RECALL';
  };
}

export interface PracticeAnalysisCorrection {
  kind: 'grammar_error' | 'optional_refinement';
  original_quote: string;
  suggested_correction: string;
  reason_ko: string;
}

export interface PracticeAnalysisOutput {
  schema_version: '1.0' | '1.1';
  status: AnalysisStatus;
  question_fit?: QuestionFit;
  evidence_backed_corrections?: PracticeAnalysisCorrection[];
  better_expressions?: ExpressionItem[];
  next_practice_suggestion?: string;
  attempt_summary?: string;
  improvements_from_baseline?: string[];
  maintained_strengths?: string[];
  used_learned_expressions?: string[];
  next_focus_point?: string;
  assistance_note?: string;
  comparison_mode?: 'baseline_comparison' | 'standalone';
  assistance?: 'UNAIDED_RECALL' | 'ASSISTED_RECALL';
  comparison_evidence?: { before_quote: string; after_quote: string }[];
  error_message?: string;
  provider_metadata?: {
    provider: string;
    model?: string;
  };
  telemetry?: TelemetryLog;
}

/** Literal recall evidence only; keep the historical candidate order and strings. */
export function deriveUsedLearnedExpressions(candidates: readonly string[] | undefined, recallTranscriptRaw: string): string[] {
  const transcript = recallTranscriptRaw.toLowerCase();
  return (candidates || []).filter(expression => transcript.includes(expression.toLowerCase()));
}

export function validatePracticeAnalysisOutput(
  output: any,
  request?: PracticeAnalysisRequest
): ValidationResult {
  const errors: string[] = [];
  if (!output || typeof output !== 'object') {
    return { valid: false, errors: ['PracticeAnalysis output must be an object'] };
  }

  // 관리 필드 침범 검사
  errors.push(...checkNoAdministrativeFields(output, 'PracticeAnalysisOutput'));

  // 음향/발음/억양/점수 금지 검사 (음향 분석 미지원 원칙)
  const forbiddenAcousticFields = [
    'pronunciation_score',
    'pronunciation',
    'intonation_score',
    'intonation',
    'accent_score',
    'accent',
    'fluency_score',
    'opic_score',
    'score',
  ];
  for (const field of forbiddenAcousticFields) {
    if (field in output) {
      errors.push(`Acoustic/scoring field '${field}' is not supported and must not be present in PracticeAnalysisOutput`);
    }
  }

  if (!['1.0', '1.1'].includes(output.schema_version)) {
    errors.push('schema_version must be "1.0" or "1.1"');
  }

  if (request?.isRecallSpeaking && output.status === 'ready') {
    if (output.schema_version !== '1.1') errors.push('Recall coaching requires schema 1.1');
    const hasBaseline = Boolean(request.baselineTranscriptText?.trim());
    if (output.comparison_mode !== (hasBaseline ? 'baseline_comparison' : 'standalone')) errors.push('Invalid comparison mode');
    const assistance = request.helpState === 'script_peeked' ? 'ASSISTED_RECALL' : 'UNAIDED_RECALL';
    if (output.assistance !== assistance) errors.push('Assistance must match the accepted attempt');
    for (const field of ['attempt_summary','next_focus_point','assistance_note']) {
      if (typeof output[field] !== 'string' || !output[field].trim()) errors.push(`${field} is required for recall coaching`);
    }
    if (!Array.isArray(output.maintained_strengths)) errors.push('maintained_strengths is required');
    if (!Array.isArray(output.improvements_from_baseline)) errors.push('improvements_from_baseline is required');
    const improvements = Array.isArray(output.improvements_from_baseline) ? output.improvements_from_baseline : [];
    const evidence = Array.isArray(output.comparison_evidence) ? output.comparison_evidence : [];
    if (!hasBaseline && (improvements.length || evidence.length)) errors.push('Missing baseline forbids comparison claims');
    if (evidence.length !== improvements.length) errors.push('Every improvement needs before/after evidence');
    for (const item of evidence) {
      if (!item?.before_quote?.trim() || !request.baselineTranscriptText?.includes(item.before_quote) ||
          !item?.after_quote?.trim() || !request.transcriptUsed.text.includes(item.after_quote)) errors.push('Comparison quotes must exist in both transcripts');
    }
    const coaching = JSON.stringify([output.attempt_summary, output.improvements_from_baseline,
      output.maintained_strengths, output.next_focus_point, output.next_practice_suggestion,
      output.assistance_note, output.evidence_backed_corrections?.map((c: any) => c.reason_ko)]);
    if (/pronunciation|accent|intonation|phonetic|vowel|consonant|acoustic|speech clarity|stress improved|발음|억양|강세|음향|유창성/i.test(coaching)) errors.push('Transcript-only coaching cannot make acoustic claims');
    if (!hasBaseline && /처음보다|최초.*대비|이전보다|향상|개선되|improv|better than|more .*than before/i.test(coaching)) errors.push('Standalone coaching cannot claim improvement');
    if (assistance === 'ASSISTED_RECALL' && /대본 없이|unaided|without.*script/i.test(coaching)) errors.push('Assisted recall cannot be described as unaided');
    if (output.evidence_backed_corrections?.length > 2 || improvements.length > 3) errors.push('Recall coaching must stay compact');
    for (const expression of output.used_learned_expressions || []) {
      if (typeof expression !== 'string') continue; // The field-type check below reports this safely.
      if (!request.recommendedExpressions?.includes(expression)) {
        errors.push('Expression is not in the learned expression bank');
      } else if (!deriveUsedLearnedExpressions([expression], request.transcriptUsed.text).length) {
        errors.push('Learned expression is not present in the recall transcript');
      }
    }
  }

  const allowedStatuses: AnalysisStatus[] = [
    'ready',
    'needs_detail',
    'unable_to_analyze',
    'failed',
    'PROVIDER_NOT_CONNECTED',
  ];
  if (!allowedStatuses.includes(output.status)) {
    errors.push(`Invalid status: ${output.status}`);
  }

  if (output.status === 'ready') {
    const allowedFits: QuestionFit[] = ['well_matched', 'partially_matched', 'off_topic'];
    if (!output.question_fit || !allowedFits.includes(output.question_fit)) {
      errors.push(`question_fit must be one of: ${allowedFits.join(', ')} when status is "ready"`);
    }
  }

  // 검증: 회상 말하기 코칭 필드
  if (output.attempt_summary !== undefined && (typeof output.attempt_summary !== 'string' || !output.attempt_summary.trim())) {
    errors.push('attempt_summary must be a non-empty string when provided');
  }

  if (output.improvements_from_baseline !== undefined) {
    if (!Array.isArray(output.improvements_from_baseline)) {
      errors.push('improvements_from_baseline must be an array of strings');
    } else if (output.improvements_from_baseline.some((item: any) => typeof item !== 'string' || !item.trim())) {
      errors.push('improvements_from_baseline entries must be non-empty strings');
    }
  }

  if (output.maintained_strengths !== undefined) {
    if (!Array.isArray(output.maintained_strengths)) {
      errors.push('maintained_strengths must be an array of strings');
    } else if (output.maintained_strengths.some((item: any) => typeof item !== 'string' || !item.trim())) {
      errors.push('maintained_strengths entries must be non-empty strings');
    }
  }

  if (output.used_learned_expressions !== undefined) {
    if (!Array.isArray(output.used_learned_expressions)) {
      errors.push('used_learned_expressions must be an array of strings');
    } else if (output.used_learned_expressions.some((item: any) => typeof item !== 'string' || !item.trim())) {
      errors.push('used_learned_expressions entries must be non-empty strings');
    }
  }

  if (output.next_focus_point !== undefined && (typeof output.next_focus_point !== 'string' || !output.next_focus_point.trim())) {
    errors.push('next_focus_point must be a non-empty string when provided');
  }

  if (output.assistance_note !== undefined && (typeof output.assistance_note !== 'string' || !output.assistance_note.trim())) {
    errors.push('assistance_note must be a non-empty string when provided');
  }

  if (output.evidence_backed_corrections) {
    if (!Array.isArray(output.evidence_backed_corrections)) {
      errors.push('evidence_backed_corrections must be an array');
    } else {
      for (let i = 0; i < output.evidence_backed_corrections.length; i++) {
        const corr = output.evidence_backed_corrections[i];
        if (!corr || typeof corr !== 'object') {
          errors.push(`evidence_backed_corrections[${i}] must be an object`);
          continue;
        }
        if (corr.kind !== 'grammar_error' && corr.kind !== 'optional_refinement') {
          errors.push(`evidence_backed_corrections[${i}].kind must be "grammar_error" or "optional_refinement"`);
        }
        if (typeof corr.original_quote !== 'string' || !corr.original_quote.trim()) {
          errors.push(`evidence_backed_corrections[${i}].original_quote must be a non-empty string`);
        }
        if (typeof corr.suggested_correction !== 'string' || !corr.suggested_correction.trim()) {
          errors.push(`evidence_backed_corrections[${i}].suggested_correction must be a non-empty string`);
        }
        if (typeof corr.reason_ko !== 'string' || !corr.reason_ko.trim()) {
          errors.push(`evidence_backed_corrections[${i}].reason_ko must be a non-empty string`);
        }

        // 실제 사용된 전사 내 인용구 존재 여부 엄격 검증
        if (request && corr.original_quote) {
          const usedText = request.transcriptUsed.text;
          if (!usedText.toLowerCase().includes(corr.original_quote.trim().toLowerCase())) {
            errors.push(
              `evidence_backed_corrections[${i}].original_quote "${corr.original_quote}" does not exist in the analyzed transcript (${request.transcriptUsed.type})`
            );
          }
        }
      }
    }
  }

  if (output.telemetry) {
    const teleRes = validateTelemetryLog(output.telemetry);
    if (!teleRes.valid) {
      errors.push(...teleRes.errors.map(e => `telemetry: ${e}`));
    }
  }

  return { valid: errors.length === 0, errors };
}
