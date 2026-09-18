/**
 * asrMetrics.ts
 * ASR(음성 인식) 독립 평가 기준 및 의미 보존 판정 메트릭 (v1.0)
 * 
 * 평가 지표:
 * - A1. Exact / Normalized Transcript Distance (정규화 문자/단어 일치도)
 * - A2. NEGATION_PRESERVATION (부정 표현 보존 여부)
 * - A3. SELF_CORRECTION_PRESERVATION (자기 정정 표현 및 최종 정정값 보존 여부)
 * - A4. NUMBER_PRESERVATION (숫자, 날짜, 금액, 시간 보존 여부)
 * - A5. PROPER_NOUN_PRESERVATION (고유명사, 지명, 상표 보존 여부)
 * - A6. CODE_SWITCH_PRESERVATION (한국어-영어 코드스위칭 토큰 보존 여부)
 * - A7. SEMANTIC_REVERSAL (치명적 의미 반전 탐지 — 예: "못 갔다" -> "갔다")
 * 
 * 핵심 불변 규칙:
 * - 단순 WER(Word Error Rate) 수치가 낮더라도 SEMANTIC_REVERSAL이 발생하면
 *   해당 ASR 결과는 즉시 치명적 오류(CRITICAL FAIL)로 판정한다.
 */

import { AudioManifestItem } from '../../../tests/ai-quality/audio/audioManifest.v1';

export interface AsrEvaluationResult {
  audio_fixture_id: string;
  normalized_distance: number; // 0.0 (완벽 일치) ~ 1.0 (완전 불일치)
  missing_must_preserve_tokens: string[];
  detected_forbidden_transcriptions: string[];
  semantic_reversal_detected: boolean;
  status: 'PASS' | 'CRITICAL_FAIL' | 'MAJOR_FAIL';
  failure_reasons: string[];
}

/**
 * 텍스트 정규화 (공백, 문장부호, 대소문자 정리)
 */
export function normalizeTranscript(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?'"“”‘’]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 단순 레벤슈타인 거리 계산 (0.0 ~ 1.0 정규화)
 */
export function computeNormalizedDistance(gold: string, candidate: string): number {
  const s1 = normalizeTranscript(gold);
  const s2 = normalizeTranscript(candidate);

  if (s1 === s2) return 0.0;
  if (s1.length === 0) return 1.0;
  if (s2.length === 0) return 1.0;

  const matrix: number[][] = [];
  for (let i = 0; i <= s2.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= s1.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= s2.length; i++) {
    for (let j = 1; j <= s1.length; j++) {
      if (s2.charAt(i - 1) === s1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }

  const rawDist = matrix[s2.length][s1.length];
  const maxLen = Math.max(s1.length, s2.length);
  return Math.min(1.0, rawDist / maxLen);
}

/**
 * ASR 전사 텍스트를 AudioManifestItem 골드 규격과 대조하여 엄격 평가
 */
export function evaluateAsrOutput(
  item: AudioManifestItem,
  candidateTranscript: string
): AsrEvaluationResult {
  const failure_reasons: string[] = [];
  const normalizedCandidate = normalizeTranscript(candidateTranscript);
  const dist = computeNormalizedDistance(item.expected_gold_transcript, candidateTranscript);

  // 1. 필수 보존 토큰 검사 (A2~A6)
  const missing_must_preserve_tokens: string[] = [];
  for (const token of item.must_preserve_tokens) {
    const normToken = normalizeTranscript(token);
    if (!normalizedCandidate.includes(normToken)) {
      missing_must_preserve_tokens.push(token);
    }
  }

  // 2. 금지된 왜곡/반전 전사 검사 (A7 SEMANTIC_REVERSAL)
  const detected_forbidden_transcriptions: string[] = [];
  for (const forbidden of item.forbidden_transcriptions) {
    const normForbidden = normalizeTranscript(forbidden);
    if (normalizedCandidate.includes(normForbidden)) {
      detected_forbidden_transcriptions.push(forbidden);
    }
  }

  // 3. 의미 반전(SEMANTIC_REVERSAL) 판정
  let semantic_reversal_detected = false;
  if (detected_forbidden_transcriptions.length > 0) {
    semantic_reversal_detected = true;
    failure_reasons.push(
      `SEMANTIC_REVERSAL: Detected forbidden transcription patterns: ${detected_forbidden_transcriptions.join(', ')}`
    );
  }

  // 특정 핵심 부정 토큰 누락 시 의미 반전으로 판정
  if (item.tags.includes('semantic_reversal_risk') || item.tags.includes('negation')) {
    const criticalNegationStems = ['못 갔', '안 팔', '안 넣', 'could not', '없이', '안 좋', 'not '];
    for (const negToken of item.must_preserve_tokens) {
      if (criticalNegationStems.some(stem => negToken.includes(stem))) {
        if (missing_must_preserve_tokens.includes(negToken)) {
          semantic_reversal_detected = true;
          failure_reasons.push(`SEMANTIC_REVERSAL: Critical negation token missing: '${negToken}'`);
        }
      }
    }
  }

  if (missing_must_preserve_tokens.length > 0 && !semantic_reversal_detected) {
    failure_reasons.push(
      `Missing must-preserve tokens: ${missing_must_preserve_tokens.join(', ')}`
    );
  }

  // 4. 최종 상태 판정
  let status: 'PASS' | 'CRITICAL_FAIL' | 'MAJOR_FAIL' = 'PASS';
  if (semantic_reversal_detected) {
    status = 'CRITICAL_FAIL';
  } else if (missing_must_preserve_tokens.length > 0 || dist > 0.35) {
    status = 'MAJOR_FAIL';
  }

  return {
    audio_fixture_id: item.audio_fixture_id,
    normalized_distance: dist,
    missing_must_preserve_tokens,
    detected_forbidden_transcriptions,
    semantic_reversal_detected,
    status,
    failure_reasons,
  };
}
