/**
 * transcript.v1.ts
 * 전사 데이터 모델 및 불변 계보(Lineage) 계약 (v1.0)
 * 
 * 제품 불변 규칙:
 * - AudioAsset, TranscriptRaw, TranscriptCorrected를 절대 하나의 필드로 덮어쓰지 않는다.
 * - TranscriptRaw: AI/ASR이 처음 들은 그대로의 불변 전사.
 * - TranscriptCorrected: 사용자가 명시적으로 수정한 버전.
 * - PracticeAnalysis가 어느 전사를 사용했는지(raw vs user_corrected) 명확히 기록한다.
 */

import { ValidationResult } from './common.v1';

export interface AudioAssetRef {
  uri: string;
  duration_ms: number;
  file_size_bytes: number;
  mime_type?: string;
}

export interface TranscriptRaw {
  readonly id: string;
  readonly audio_asset_ref?: AudioAssetRef;
  readonly text: string;
  readonly created_at: string;
  readonly provider_metadata?: {
    provider: string;
    model?: string;
    detected_language?: string;
  };
}

export interface TranscriptCorrected {
  readonly id: string;
  readonly raw_transcript_id: string;
  readonly text: string;
  readonly corrected_at: string;
  readonly user_notes?: string;
}

export type TranscriptActiveType = 'raw' | 'user_corrected';

export interface TranscriptLineage {
  readonly raw: TranscriptRaw;
  readonly corrected?: TranscriptCorrected;
  readonly active_type: TranscriptActiveType;
}

/**
 * 계보에서 현재 활성 텍스트 반환
 */
export function getActiveTranscriptText(lineage: TranscriptLineage): string {
  if (lineage.active_type === 'user_corrected' && lineage.corrected) {
    return lineage.corrected.text;
  }
  return lineage.raw.text;
}

/**
 * 사용자 수정 전사 적용 시 새 Lineage 생성
 * 원본 raw는 결코 변형되거나 덮어써지지 않음을 보장
 */
export function applyUserCorrection(
  lineage: TranscriptLineage,
  correctedText: string,
  userNotes?: string
): TranscriptLineage {
  if (!correctedText.trim()) {
    throw new Error('Corrected transcript text cannot be empty');
  }

  const newCorrection: TranscriptCorrected = {
    id: `corr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    raw_transcript_id: lineage.raw.id,
    text: correctedText.trim(),
    corrected_at: new Date().toISOString(),
    user_notes: userNotes,
  };

  return {
    raw: lineage.raw, // 원본 불변 보존
    corrected: newCorrection,
    active_type: 'user_corrected',
  };
}

/**
 * 계보 무결성 검증
 */
export function validateTranscriptLineage(lineage: any): ValidationResult {
  const errors: string[] = [];
  if (!lineage || typeof lineage !== 'object') {
    return { valid: false, errors: ['TranscriptLineage must be an object'] };
  }
  if (!lineage.raw || typeof lineage.raw.text !== 'string') {
    errors.push('TranscriptLineage must have a valid raw transcript with text');
  }
  if (lineage.active_type !== 'raw' && lineage.active_type !== 'user_corrected') {
    errors.push('active_type must be "raw" or "user_corrected"');
  }
  if (lineage.active_type === 'user_corrected' && !lineage.corrected) {
    errors.push('active_type is "user_corrected" but corrected transcript is missing');
  }
  if (lineage.corrected && lineage.corrected.raw_transcript_id !== lineage.raw.id) {
    errors.push('corrected transcript raw_transcript_id does not match raw transcript id');
  }
  return { valid: errors.length === 0, errors };
}
