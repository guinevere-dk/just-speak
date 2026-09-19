/**
 * telemetry.v1.ts
 * AI 파이프라인 지연/비용 및 진단 계측 계약 (v1.0)
 * 
 * 제품 불변 규칙:
 * - 사용자의 민감한 원문 자체를 telemetry log에 복제하지 않는다.
 * - 비용값을 임의로 계산하거나 하드코딩하지 않는다 (provider가 제공할 때만 기록).
 */

import { PipelineOperation, ValidationResult } from './common.v1';

export interface TelemetryLog {
  provider: string;
  model: string;
  operation: PipelineOperation;
  started_at: string;
  finished_at: string;
  latency_ms: number;
  time_to_first_byte_ms?: number;
  total_response_ms?: number;
  input_units_or_tokens?: number;
  output_units_or_tokens?: number;
  provider_reported_cost?: number;
  retry_count: number;
  success_or_failure: 'success' | 'failure';
  schema_validation_result: 'passed' | 'failed';
  error_code?: string;
  // Execution & Reasoning tracking (추론 설정 및 실측 토큰/비용 불확실성 추적)
  reasoning_mode?: string;
  thinking_level?: string;
  max_output_tokens?: number;
  actual_input_tokens?: number;
  actual_output_tokens?: number;
  reasoning_tokens?: number;
  actual_provider_cost?: number;
  provider_pacing_delay_ms?: number;
}

/**
 * Telemetry log 유효성 및 개인정보 누출 방지 검사
 */
export function validateTelemetryLog(log: any): ValidationResult {
  const errors: string[] = [];
  if (!log || typeof log !== 'object') {
    return { valid: false, errors: ['Telemetry log must be an object'] };
  }

  if (typeof log.provider !== 'string' || !log.provider.trim()) {
    errors.push('provider must be a non-empty string');
  }
  if (typeof log.model !== 'string' || !log.model.trim()) {
    errors.push('model must be a non-empty string');
  }
  const allowedOps: PipelineOperation[] = ['transcription', 'answer_generation', 'practice_analysis'];
  if (!allowedOps.includes(log.operation)) {
    errors.push(`operation must be one of: ${allowedOps.join(', ')}`);
  }
  if (typeof log.latency_ms !== 'number' || log.latency_ms < 0) {
    errors.push('latency_ms must be a non-negative number');
  }
  if (log.time_to_first_byte_ms !== undefined && (typeof log.time_to_first_byte_ms !== 'number' || log.time_to_first_byte_ms < 0)) {
    errors.push('time_to_first_byte_ms must be a non-negative number');
  }
  if (log.total_response_ms !== undefined && (typeof log.total_response_ms !== 'number' || log.total_response_ms < 0)) {
    errors.push('total_response_ms must be a non-negative number');
  }
  if (typeof log.retry_count !== 'number' || log.retry_count < 0) {
    errors.push('retry_count must be a non-negative number');
  }
  if (log.success_or_failure !== 'success' && log.success_or_failure !== 'failure') {
    errors.push('success_or_failure must be "success" or "failure"');
  }
  if (log.schema_validation_result !== 'passed' && log.schema_validation_result !== 'failed') {
    errors.push('schema_validation_result must be "passed" or "failed"');
  }

  // 개인정보 보호: 텔레메트리 객체 내에 원문 텍스트 필드가 침범했는지 검사
  const forbiddenTextKeys = ['raw_text', 'transcript', 'story_text', 'user_text', 'answer_text', 'audio_path'];
  for (const key of forbiddenTextKeys) {
    if (key in log) {
      errors.push(`Sensitive text key '${key}' must not be stored in telemetry log`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 벤치마크 및 운영 비용/성공률 지표 요약 인터페이스
 */
export interface OperationCostSummary {
  readonly operation: PipelineOperation | 'e2e';
  readonly total_attempts: number;
  readonly validated_successes: number;
  readonly observed_critical_errors: number;
  readonly observed_critical_error_description: string; // e.g., "0 / 20 observed critical failures"
  readonly total_cost_usd: number;
  readonly cost_per_validated_success_usd: number | null;
}

/**
 * Telemetry 로그 목록으로부터 작업별(ASR, GEN, E2E) 비용 및 검증 성공당 실질 비용 산출
 */
export function calculateOperationCostSummary(
  logs: TelemetryLog[],
  operation: PipelineOperation | 'e2e',
  criticalErrorCount: number = 0
): OperationCostSummary {
  const targetLogs = operation === 'e2e' 
    ? logs 
    : logs.filter(l => l.operation === operation);

  const totalAttempts = targetLogs.length;
  const validatedSuccesses = targetLogs.filter(
    l => l.success_or_failure === 'success' && l.schema_validation_result === 'passed'
  ).length;

  const totalCostUsd = targetLogs.reduce(
    (sum, l) => sum + (l.provider_reported_cost || 0), 
    0
  );

  const costPerValidatedSuccess = validatedSuccesses > 0
    ? totalCostUsd / validatedSuccesses
    : null;

  return {
    operation,
    total_attempts: totalAttempts,
    validated_successes: validatedSuccesses,
    observed_critical_errors: criticalErrorCount,
    observed_critical_error_description: `${criticalErrorCount} / ${totalAttempts} observed critical failures`,
    total_cost_usd: totalCostUsd,
    cost_per_validated_success_usd: costPerValidatedSuccess,
  };
}
