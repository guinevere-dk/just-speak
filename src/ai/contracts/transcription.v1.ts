/**
 * transcription.v1.ts
 * 음성 전사(ASR) 독립 작업 계약 (v1.0)
 * 
 * 제품 불변 규칙:
 * - provider가 실제 language segment confidence를 지원하지 않는다면 가짜 confidence를 만들지 않는다.
 * - status != 'ready' 상태의 불완전한 결과는 정상 완료로 취급하지 않는다.
 */

import { AnalysisStatus, ValidationResult, checkNoAdministrativeFields } from './common.v1';
import { AudioAssetRef } from './transcript.v1';
import { TelemetryLog, validateTelemetryLog } from './telemetry.v1';
import { CostTrace } from './costTrace';

export interface TranscriptionRequest {
  costTrace?: CostTrace;
  submissionId?: string;
  requestId: string;
  audioAsset: AudioAssetRef;
  localeHints?: string[]; // e.g. ['ko-KR', 'en-US']
  maxDurationSeconds?: number;
}

export interface DetectedLanguageSegment {
  language: 'ko' | 'en' | 'mixed' | 'unknown';
  start_ms?: number;
  end_ms?: number;
  text?: string;
  confidence?: number; // 공급사가 실제 제공할 때만 기록 (가짜 confidence 금지)
}

export interface TranscriptionOutput {
  schema_version: '1.0';
  status: AnalysisStatus;
  transcript_raw?: string;
  detected_language_segments?: DetectedLanguageSegment[];
  uncertainty_warnings?: string[];
  provider_metadata?: {
    provider: string;
    model?: string;
    requestId?: string;
  };
  telemetry?: TelemetryLog;
  error_message?: string;
}

export function validateTranscriptionOutput(output: any): ValidationResult {
  const errors: string[] = [];
  if (!output || typeof output !== 'object') {
    return { valid: false, errors: ['Transcription output must be an object'] };
  }

  // 관리 필드 침범 검사
  errors.push(...checkNoAdministrativeFields(output, 'TranscriptionOutput'));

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
    if (typeof output.transcript_raw !== 'string' || !output.transcript_raw.trim()) {
      errors.push('transcript_raw must be a non-empty string when status is "ready"');
    }
  }

  if (output.detected_language_segments) {
    if (!Array.isArray(output.detected_language_segments)) {
      errors.push('detected_language_segments must be an array');
    } else {
      for (let i = 0; i < output.detected_language_segments.length; i++) {
        const seg = output.detected_language_segments[i];
        if (!seg || typeof seg !== 'object') {
          errors.push(`detected_language_segments[${i}] must be an object`);
          continue;
        }
        const allowedLangs = ['ko', 'en', 'mixed', 'unknown'];
        if (!allowedLangs.includes(seg.language)) {
          errors.push(`detected_language_segments[${i}].language is invalid: ${seg.language}`);
        }
        if (seg.confidence !== undefined && (typeof seg.confidence !== 'number' || seg.confidence < 0 || seg.confidence > 1)) {
          errors.push(`detected_language_segments[${i}].confidence must be between 0 and 1 if provided`);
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
