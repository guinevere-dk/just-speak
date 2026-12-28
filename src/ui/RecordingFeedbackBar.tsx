import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import {
  computeWaveformBarScales,
  evaluateRecordingPacing,
  normalizeMeterLevel,
  RecordingPacingTone,
} from '../domain/recordingFeedback';
import { colors, radius, spacing, typography } from '../theme/tokens';

const BAR_COUNT = 16;

function toneColor(tone: RecordingPacingTone): string {
  if (tone === 'success') return colors.brandPrimary;
  if (tone === 'accent' || tone === 'warning') return colors.warning;
  return colors.brandMuted;
}

export function formatRecordingClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(safe / 60).toString().padStart(2, '0')}:${Math.floor(safe % 60).toString().padStart(2, '0')}`;
}

export function RecordingFeedbackBar({
  seconds,
  metering,
  recording,
  paused = false,
  goalSeconds,
  compact = false,
  statusText,
  showTimer = true,
  headerRight,
  testIDPrefix = 'recording-feedback',
  infoRowTestID,
}: {
  seconds: number;
  metering?: number;
  recording: boolean;
  paused?: boolean;
  goalSeconds?: number;
  compact?: boolean;
  statusText?: string;
  showTimer?: boolean;
  headerRight?: React.ReactNode;
  testIDPrefix?: string;
  infoRowTestID?: string;
}) {
  const activeRecording = recording && !paused;
  const normalizedLevel = activeRecording ? normalizeMeterLevel(metering) : null;
  const fallbackPulseActive = activeRecording && normalizedLevel === null;
  const historyRef = useRef<number[]>(Array(BAR_COUNT).fill(0));
  const pulse = useRef(new Animated.Value(0.35)).current;

  if (normalizedLevel !== null) {
    historyRef.current = [...historyRef.current.slice(1), normalizedLevel];
  } else if (!recording && !paused) {
    historyRef.current = Array(BAR_COUNT).fill(0);
  }

  useEffect(() => {
    if (!activeRecording) {
      pulse.stopAnimation();
      pulse.setValue(0.35);
      return;
    }
    let mounted = true;
    let animation: Animated.CompositeAnimation | undefined;
    const start = (reduced: boolean) => {
      if (!mounted) return;
      animation?.stop();
      pulse.setValue(reduced ? 0.55 : 0.35);
      if (!reduced && Animated?.loop && Animated?.sequence && Animated?.timing) {
        animation = Animated.loop(
          Animated.sequence([
            Animated.timing(pulse, { toValue: 0.9, duration: 550, useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 0.35, duration: 550, useNativeDriver: true }),
          ]),
        );
        animation.start();
      }
    };
    const sub = AccessibilityInfo?.addEventListener?.('reduceMotionChanged', start);
    if (AccessibilityInfo?.isReduceMotionEnabled) {
      void AccessibilityInfo.isReduceMotionEnabled().then(start).catch(() => start(true));
    } else {
      start(false);
    }
    return () => {
      mounted = false;
      animation?.stop();
      pulse.stopAnimation();
      sub?.remove?.();
    };
  }, [activeRecording, pulse]);

  const barMaxHeight = compact ? 20 : 28;
  const barScales = normalizedLevel !== null
    ? computeWaveformBarScales(normalizedLevel, BAR_COUNT, historyRef.current)
    : computeWaveformBarScales(paused ? 0 : 0.25, BAR_COUNT);
  const pacing = evaluateRecordingPacing(seconds, goalSeconds ? { maxSeconds: goalSeconds } : undefined);
  const fillColor = toneColor(pacing.tone);
  const clock = formatRecordingClock(seconds);

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={styles.headerRow} testID={infoRowTestID}>
        <View style={styles.timerGroup}>
          <Animated.View
            testID={`${testIDPrefix}-dot`}
            accessible={false}
            style={[
              styles.recordingDot,
              activeRecording
                ? {
                  backgroundColor: colors.recordingCoral,
                  opacity: pulse.interpolate({
                    inputRange: [0.35, 0.9],
                    outputRange: [0.35, 1],
                  }),
                }
                : styles.recordingDotPaused,
            ]}
          />
          {showTimer ? (
            <Text style={[styles.timer, compact && styles.timerCompact]} accessibilityLabel={`녹음 시간 ${clock}`}>
              {clock}
            </Text>
          ) : null}
          {statusText ? (
            <Text style={styles.inlineStatus} numberOfLines={1}>
              {statusText}
            </Text>
          ) : null}
        </View>
        {headerRight ? <View style={styles.headerRight}>{headerRight}</View> : null}
      </View>

      <View
        testID={`${testIDPrefix}-meter`}
        accessibilityLabel={paused ? '녹음 일시정지' : fallbackPulseActive ? '마이크 녹음 진행 중' : '실제 마이크 입력 크기'}
        style={[styles.meterRow, { height: barMaxHeight + 2 }]}
      >
        {fallbackPulseActive ? (
          <View testID={`${testIDPrefix}-pulse`} style={styles.pulseRow}>
            {Array.from({ length: BAR_COUNT }, (_, i) => {
              const env = 0.5 + Math.sin((i / (BAR_COUNT - 1)) * Math.PI) * 0.5;
              return (
                <Animated.View
                  key={i}
                  style={[
                    styles.meterBar,
                    {
                      height: barMaxHeight,
                      backgroundColor: colors.recordingCoral,
                      opacity: pulse.interpolate({
                        inputRange: [0.35, 0.9],
                        outputRange: [0.35, 0.95],
                      }),
                      transform: [
                        {
                          scaleY: pulse.interpolate({
                            inputRange: [0.35, 0.9],
                            outputRange: [0.22 * env, 0.9 * env],
                          }),
                        },
                      ],
                    },
                  ]}
                />
              );
            })}
          </View>
        ) : (
          barScales.map((scale, i) => {
            const lit = activeRecording && scale > 0.2;
            return (
              <View
                key={i}
                style={[
                  styles.meterBar,
                  {
                    height: barMaxHeight,
                    backgroundColor: lit ? colors.recordingCoral : colors.border,
                    transform: [{ scaleY: paused ? 0.2 : scale }],
                  },
                ]}
              />
            );
          })
        )}
      </View>

      <View style={styles.pacingWrap}>
        <View
          testID={`${testIDPrefix}-pacing-bar`}
          accessibilityRole="progressbar"
          accessibilityLabel="권장 답변 시간 진행"
          accessibilityValue={{ min: 0, max: 120, now: Math.min(120, Math.round(seconds)) }}
          style={[styles.pacingTrack, compact && styles.pacingTrackCompact]}
        >
          <View
            style={[
              styles.recommendedZone,
              {
                left: `${pacing.recommendedStartRatio * 100}%`,
                width: `${(pacing.recommendedEndRatio - pacing.recommendedStartRatio) * 100}%`,
              },
            ]}
          />
          <View
            style={[
              styles.pacingFill,
              {
                width: `${Math.max(2, pacing.progressRatio * 100)}%`,
                backgroundColor: fillColor,
              },
            ]}
          />
        </View>
        <View style={styles.pacingScaleRow}>
          <Text style={styles.scaleText}>0:00</Text>
          <Text style={styles.scaleRecommended}>권장 1:00~1:30 · 최대 3분</Text>
          <Text style={styles.scaleText}>2:00+</Text>
        </View>
        <Text
          testID={`${testIDPrefix}-pacing-label`}
          numberOfLines={compact ? 1 : undefined}
          style={[styles.pacingLabel, { color: fillColor }]}
        >
          {pacing.label}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    gap: spacing.sm,
  },
  wrapCompact: {
    gap: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: spacing.sm,
  },
  timerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
    flexShrink: 1,
  },
  headerRight: {
    flexShrink: 0,
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  recordingDotPaused: {
    backgroundColor: colors.textMuted,
    opacity: 0.6,
  },
  timer: {
    ...typography.timer,
    color: colors.textPrimary,
  },
  timerCompact: {
    fontSize: 18,
    lineHeight: 24,
  },
  meterRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pulseRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  meterBar: {
    flex: 1,
    minWidth: 3,
    maxWidth: 6,
    borderRadius: radius.full,
  },
  inlineStatus: {
    ...typography.caption,
    color: colors.textMuted,
    flexShrink: 1,
  },
  pacingWrap: {
    width: '100%',
    gap: 4,
  },
  pacingTrack: {
    position: 'relative',
    width: '100%',
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.bgTrack,
    overflow: 'hidden',
  },
  pacingTrackCompact: {
    height: 5,
  },
  recommendedZone: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: colors.brandPrimarySoft,
  },
  pacingFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.full,
  },
  pacingScaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scaleText: {
    fontSize: 11,
    lineHeight: 14,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  scaleRecommended: {
    fontSize: 11,
    lineHeight: 14,
    color: colors.brandPrimary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  pacingLabel: {
    ...typography.micro,
    textAlign: 'center',
  },
});
