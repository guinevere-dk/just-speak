/**
 * transcripts.test.ts
 * 전사 원본(TranscriptRaw)과 사용자 수정본(TranscriptCorrected)의 분리 및 불변성 검증 (v1.0)
 * 
 * 제품 불변 규칙:
 * - AudioAsset, TranscriptRaw, TranscriptCorrected를 절대 하나의 필드로 덮어쓰지 않는다.
 * - TranscriptRaw는 AI/ASR이 처음 들은 그대로 불변 보존된다.
 * - 사용자가 전사를 수정해도 원본 전사는 변경되지 않으며 명확한 계보(Lineage)로 분리된다.
 */

import {
  TranscriptRaw,
  TranscriptLineage,
  applyUserCorrection,
  getActiveTranscriptText,
  validateTranscriptLineage,
} from '../../src/ai/contracts/transcript.v1';

describe('Transcript Model Lineage & Immutability Verification', () => {
  const initialRaw: TranscriptRaw = {
    id: 'raw_tr_001',
    text: 'I went to Italy... no, I wanted to go to Italy but canceled.',
    created_at: '2026-09-18T10:00:00.000Z',
    audio_asset_ref: {
      uri: 'file:///data/audio/rec_001.m4a',
      duration_ms: 12500,
      file_size_bytes: 45000,
    },
    provider_metadata: {
      provider: 'test-asr',
      model: 'asr-v1',
      detected_language: 'en',
    },
  };

  test('Initial lineage holds raw transcript with active_type = "raw"', () => {
    const lineage: TranscriptLineage = {
      raw: initialRaw,
      active_type: 'raw',
    };

    expect(lineage.raw.text).toBe('I went to Italy... no, I wanted to go to Italy but canceled.');
    expect(lineage.corrected).toBeUndefined();
    expect(getActiveTranscriptText(lineage)).toBe(initialRaw.text);

    const valid = validateTranscriptLineage(lineage);
    expect(valid.valid).toBe(true);
  });

  test('User correction creates new lineage while TranscriptRaw remains strictly unchanged', () => {
    const originalLineage: TranscriptLineage = {
      raw: initialRaw,
      active_type: 'raw',
    };

    const userCorrectedText = 'I wanted to go to Italy for my honeymoon, but due to COVID-19, we canceled the trip.';
    const updatedLineage = applyUserCorrection(originalLineage, userCorrectedText, '자체 정정 및 코로나 맥락 명확화');

    // 1. 원본 raw transcript는 1글자도 변경되지 않음 (불변)
    expect(updatedLineage.raw.id).toBe(initialRaw.id);
    expect(updatedLineage.raw.text).toBe(initialRaw.text);
    expect(updatedLineage.raw.created_at).toBe(initialRaw.created_at);

    // 2. 수정본이 분리된 엔터티로 생성됨
    expect(updatedLineage.corrected).toBeDefined();
    expect(updatedLineage.corrected?.raw_transcript_id).toBe(initialRaw.id);
    expect(updatedLineage.corrected?.text).toBe(userCorrectedText);
    expect(updatedLineage.active_type).toBe('user_corrected');

    // 3. getActiveTranscriptText는 수정본 텍스트 반환
    expect(getActiveTranscriptText(updatedLineage)).toBe(userCorrectedText);

    // 4. 기존 originalLineage 객체 자체도 불변
    expect(originalLineage.active_type).toBe('raw');
    expect(originalLineage.corrected).toBeUndefined();

    // 5. Lineage 유효성 통과
    const valid = validateTranscriptLineage(updatedLineage);
    expect(valid.valid).toBe(true);
  });

  test('validateTranscriptLineage catches broken references', () => {
    const brokenLineage: any = {
      raw: initialRaw,
      corrected: {
        id: 'corr_999',
        raw_transcript_id: 'DIFFERENT_RAW_ID', // Mismatch!
        text: 'Some text',
        corrected_at: new Date().toISOString(),
      },
      active_type: 'user_corrected',
    };

    const result = validateTranscriptLineage(brokenLineage);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('raw_transcript_id does not match'))).toBe(true);
  });

  test('Empty corrected text is rejected', () => {
    const lineage: TranscriptLineage = {
      raw: initialRaw,
      active_type: 'raw',
    };

    expect(() => applyUserCorrection(lineage, '   ')).toThrow('Corrected transcript text cannot be empty');
  });
});
