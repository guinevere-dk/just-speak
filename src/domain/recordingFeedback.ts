export const RECOMMENDED_SPEAKING_MIN_SECONDS = 60;
export const RECOMMENDED_SPEAKING_MAX_SECONDS = 90;
export const PACING_TRACK_MAX_SECONDS = 120;

export type RecordingPacingZone = 'warming' | 'building' | 'recommended' | 'wrapping' | 'long';
export type RecordingPacingTone = 'navy' | 'success' | 'accent' | 'warning';

export interface RecordingPacingEvaluation {
  zone: RecordingPacingZone;
  progressRatio: number;
  recommendedStartRatio: number;
  recommendedEndRatio: number;
  label: string;
  tone: RecordingPacingTone;
}

/** Normalize dB metering into [0, 1]. Returns null when metering is unavailable. */
export function normalizeMeterLevel(metering: number | undefined): number | null {
  if (metering === undefined || typeof metering !== 'number' || !Number.isFinite(metering)) {
    return null;
  }
  const normalized = (metering + 55) / 50;
  return Math.max(0, Math.min(1, normalized));
}

/** Compute scaleY factors in [0.18, 1.0] for lightweight waveform bars. */
export function computeWaveformBarScales(
  level: number,
  barCount = 16,
  history?: readonly number[],
): number[] {
  const safeCount = Math.max(1, Math.floor(barCount));
  const clampedLevel = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  const result: number[] = [];
  for (let i = 0; i < safeCount; i++) {
    const position = safeCount === 1 ? 0.5 : i / (safeCount - 1);
    const envelope = 0.55 + Math.sin(position * Math.PI) * 0.45;
    let sample = clampedLevel;
    if (history && history.length > 0) {
      const idx = Math.min(history.length - 1, Math.floor((i / safeCount) * history.length));
      const rawSample = history[idx];
      sample = Number.isFinite(rawSample) ? Math.max(0, Math.min(1, rawSample)) : clampedLevel;
    }
    const scaled = 0.18 + sample * envelope * 0.82;
    result.push(Math.max(0.18, Math.min(1, scaled)));
  }
  return result;
}

export function evaluateRecordingPacing(
  seconds: number,
  options?: { minSeconds?: number; maxSeconds?: number; trackMaxSeconds?: number },
): RecordingPacingEvaluation {
  const safeSec = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minSeconds = options?.minSeconds ?? RECOMMENDED_SPEAKING_MIN_SECONDS;
  const maxSeconds = options?.maxSeconds ?? RECOMMENDED_SPEAKING_MAX_SECONDS;
  const trackMaxSeconds = Math.max(maxSeconds, options?.trackMaxSeconds ?? PACING_TRACK_MAX_SECONDS);
  const progressRatio = Math.max(0, Math.min(1, safeSec / trackMaxSeconds));
  const recommendedStartRatio = Math.max(0, Math.min(1, minSeconds / trackMaxSeconds));
  const recommendedEndRatio = Math.max(recommendedStartRatio, Math.min(1, maxSeconds / trackMaxSeconds));

  if (safeSec < 15) {
    return {
      zone: 'warming',
      progressRatio,
      recommendedStartRatio,
      recommendedEndRatio,
      label: '권장 1:00~1:30 · 편하게 이어가 보세요',
      tone: 'navy',
    };
  }
  if (safeSec < minSeconds) {
    return {
      zone: 'building',
      progressRatio,
      recommendedStartRatio,
      recommendedEndRatio,
      label: '권장 1:00~1:30 · 조금 더 구체적으로 말해 보세요',
      tone: 'navy',
    };
  }
  if (safeSec <= maxSeconds) {
    return {
      zone: 'recommended',
      progressRatio,
      recommendedStartRatio,
      recommendedEndRatio,
      label: '좋아요! 권장 답변 구간이에요 (1:00~1:30)',
      tone: 'success',
    };
  }
  if (safeSec <= trackMaxSeconds) {
    return {
      zone: 'wrapping',
      progressRatio,
      recommendedStartRatio,
      recommendedEndRatio,
      label: '충분히 말했어요 · 자연스럽게 마무리해 보세요',
      tone: 'accent',
    };
  }
  return {
    zone: 'long',
    progressRatio: 1,
    recommendedStartRatio,
    recommendedEndRatio,
    label: '2분 경과 · 핵심만 정리하고 마쳐 보세요',
    tone: 'warning',
  };
}
