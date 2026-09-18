/**
 * answer-generation.v1.ts
 * 대본 생성 및 핵심 표현/코치 조언 독립 작업 계약 (v1.0)
 * 
 * 제품 불변 규칙:
 * - answer는 1개, expressions는 최대 3개 (개수를 채우기 위한 억지 생성 금지).
 * - simple / rich 두 스타일은 표현 방식만 다르고 사실관계는 동일해야 함.
 * - 코치 조언의 evidence_quote는 실제 발화/대본에 존재하는 문자열이어야 함 (허위 인용 차단).
 * - UI ID, 횟수, 날짜, 결제 등의 관리 데이터는 AI가 생성하지 않는다.
 */

import { AnalysisStatus, ValidationResult, checkNoAdministrativeFields } from './common.v1';
import { TelemetryLog, validateTelemetryLog } from './telemetry.v1';

export type AnswerStyle = 'simple' | 'rich';

export interface AnswerGenerationRequest {
  requestId: string;
  questionFamilyId?: string;
  variantId?: string;
  promptEn: string;
  promptKo?: string;
  taskType: string;
  originalStoryText: string;
  requestedStyle: AnswerStyle;
}

export interface ExpressionItem {
  english_expression: string;
  meaning_ko: string;
  usage_example: string;
  source_type: 'user_actual_expression' | 'ai_suggested_expression';
}

export interface CoachNoteItem {
  kind: 'story_flow' | 'grammar_reason' | 'expression_tip';
  message_ko: string;
  evidence_source: 'user_input' | 'recommended_answer';
  evidence_quote?: string;
  origin: 'user_expression' | 'ai_suggestion';
}

export interface AnswerGenerationOutput {
  schema_version: '1.0';
  status: AnalysisStatus;
  answer?: string;
  expressions?: ExpressionItem[]; // max 3
  coach_notes?: CoachNoteItem[];
  follow_up_question?: string;
  error_message?: string;
  provider_metadata?: {
    provider: string;
    model?: string;
    style: AnswerStyle;
  };
  telemetry?: TelemetryLog;
}

export function validateAnswerGenerationOutput(
  output: any,
  request?: AnswerGenerationRequest
): ValidationResult {
  const errors: string[] = [];
  if (!output || typeof output !== 'object') {
    return { valid: false, errors: ['AnswerGeneration output must be an object'] };
  }

  // 관리 필드 침범 검사
  errors.push(...checkNoAdministrativeFields(output, 'AnswerGenerationOutput'));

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
    if (typeof output.answer !== 'string' || !output.answer.trim()) {
      errors.push('answer must be a non-empty string when status is "ready"');
    }
  }

  if (output.expressions) {
    if (!Array.isArray(output.expressions)) {
      errors.push('expressions must be an array');
    } else {
      if (output.expressions.length > 3) {
        errors.push('expressions array cannot exceed 3 items');
      }
      for (let i = 0; i < output.expressions.length; i++) {
        const expr = output.expressions[i];
        if (!expr || typeof expr !== 'object') {
          errors.push(`expressions[${i}] must be an object`);
          continue;
        }
        if (typeof expr.english_expression !== 'string' || !expr.english_expression.trim()) {
          errors.push(`expressions[${i}].english_expression must be a non-empty string`);
        }
        if (typeof expr.meaning_ko !== 'string' || !expr.meaning_ko.trim()) {
          errors.push(`expressions[${i}].meaning_ko must be a non-empty string`);
        }
        if (typeof expr.usage_example !== 'string' || !expr.usage_example.trim()) {
          errors.push(`expressions[${i}].usage_example must be a non-empty string`);
        }
        if (expr.source_type !== 'user_actual_expression' && expr.source_type !== 'ai_suggested_expression') {
          errors.push(`expressions[${i}].source_type must be "user_actual_expression" or "ai_suggested_expression"`);
        }
      }
    }
  }

  if (output.coach_notes) {
    if (!Array.isArray(output.coach_notes)) {
      errors.push('coach_notes must be an array');
    } else {
      for (let i = 0; i < output.coach_notes.length; i++) {
        const note = output.coach_notes[i];
        if (!note || typeof note !== 'object') {
          errors.push(`coach_notes[${i}] must be an object`);
          continue;
        }
        const allowedKinds = ['story_flow', 'grammar_reason', 'expression_tip'];
        if (!allowedKinds.includes(note.kind)) {
          errors.push(`coach_notes[${i}].kind must be one of: ${allowedKinds.join(', ')}`);
        }
        if (typeof note.message_ko !== 'string' || !note.message_ko.trim()) {
          errors.push(`coach_notes[${i}].message_ko must be a non-empty string`);
        }
        if (note.evidence_source !== 'user_input' && note.evidence_source !== 'recommended_answer') {
          errors.push(`coach_notes[${i}].evidence_source must be "user_input" or "recommended_answer"`);
        }
        if (note.origin !== 'user_expression' && note.origin !== 'ai_suggestion') {
          errors.push(`coach_notes[${i}].origin must be "user_expression" or "ai_suggestion"`);
        }

        // 근거 인용(evidence_quote) 실존 검증
        if (note.evidence_quote && typeof note.evidence_quote === 'string' && note.evidence_quote.trim()) {
          const quote = note.evidence_quote.trim();
          if (request && note.evidence_source === 'user_input') {
            if (!request.originalStoryText.toLowerCase().includes(quote.toLowerCase())) {
              errors.push(
                `coach_notes[${i}].evidence_quote "${quote}" does not exist in user originalStoryText`
              );
            }
          } else if (output.answer && note.evidence_source === 'recommended_answer') {
            if (!output.answer.toLowerCase().includes(quote.toLowerCase())) {
              errors.push(
                `coach_notes[${i}].evidence_quote "${quote}" does not exist in generated answer`
              );
            }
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
