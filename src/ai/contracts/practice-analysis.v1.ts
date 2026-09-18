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
  requestId: string;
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
}

export interface PracticeAnalysisCorrection {
  kind: 'grammar_error' | 'optional_refinement';
  original_quote: string;
  suggested_correction: string;
  reason_ko: string;
}

export interface PracticeAnalysisOutput {
  schema_version: '1.0';
  status: AnalysisStatus;
  question_fit?: QuestionFit;
  evidence_backed_corrections?: PracticeAnalysisCorrection[];
  better_expressions?: ExpressionItem[];
  next_practice_suggestion?: string;
  error_message?: string;
  provider_metadata?: {
    provider: string;
    model?: string;
  };
  telemetry?: TelemetryLog;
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

  if (output.schema_version !== '1.0') {
    errors.push('schema_version must be "1.0"');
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
