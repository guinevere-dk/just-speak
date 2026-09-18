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
  input_units_or_tokens?: number;
  output_units_or_tokens?: number;
  provider_reported_cost?: number;
  retry_count: number;
  success_or_failure: 'success' | 'failure';
  schema_validation_result: 'passed' | 'failed';
  error_code?: string;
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
