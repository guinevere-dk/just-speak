import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import {
  computeWaveformBarScales,
  evaluateRecordingPacing,
  normalizeMeterLevel,
  RecordingPacingTone,
} from '../domain/recordingFeedback';
import { colors, radius, space, type } from './theme';

const BAR_COUNT = 16;

function toneColor(tone: RecordingPacingTone): string {
  if (tone === 'success') return colors.success;
  if (tone === 'accent') return colors.accent;
  if (tone === 'warning') return colors.warning;
  return colors.primary;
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
  testIDPrefix?: string;
  infoRowTestID?: string;
}) {
  const normalizedLevel = recording && !paused ? normalizeMeterLevel(metering) : null;
  const fallbackPulseActive = recording && !paused && normalizedLevel === null;
  const historyRef = useRef<number[]>(Array(BAR_COUNT).fill(0));
  const pulse = useRef(new Animated.Value(0.35)).current;

  if (normalizedLevel !== null) {
    historyRef.current = [...historyRef.current.slice(1), normalizedLevel];
  } else if (!recording && !paused) {
    historyRef.current = Array(BAR_COUNT).fill(0);
  }

  useEffect(() => {
    if (!fallbackPulseActive) {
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
  }, [fallbackPulseActive, pulse]);

  const barMaxHeight = compact ? 18 : 24;
  const barScales = normalizedLevel !== null
    ? computeWaveformBarScales(normalizedLevel, BAR_COUNT, historyRef.current)
    : computeWaveformBarScales(paused ? 0 : 0.25, BAR_COUNT);
  const pacing = evaluateRecordingPacing(seconds, goalSeconds ? { maxSeconds: goalSeconds } : undefined);
  const fillColor = toneColor(pacing.tone);
  const clock = formatRecordingClock(seconds);

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={styles.infoRow} testID={infoRowTestID}>
        {showTimer ? (
          <Text style={[styles.timer, compact && styles.timerCompact]} accessibilityLabel={`녹음 시간 ${clock}`}>
            {clock}
          </Text>
        ) : null}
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
                        backgroundColor: colors.accent,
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
              const lit = recording && !paused && scale > 0.2;
              return (
                <View
                  key={i}
                  style={[
                    styles.meterBar,
                    {
                      height: barMaxHeight,
                      backgroundColor: lit ? colors.accent : colors.line,
                      transform: [{ scaleY: paused ? 0.2 : scale }],
                    },
                  ]}
                />
              );
            })
          )}
        </View>
        {statusText ? (
          <Text style={styles.inlineStatus} numberOfLines={1}>
            {statusText}
          </Text>
        ) : null}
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
          <Text style={styles.scaleRecommended}>1:00~1:30 권장</Text>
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
    gap: space.sm,
  },
  wrapCompact: {
    gap: space.xs,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: space.sm,
  },
  timer: {
    fontSize: 20,
    lineHeight: 28,
    color: colors.ink,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  timerCompact: {
    fontSize: 17,
    lineHeight: 24,
  },
  meterRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  pulseRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  meterBar: {
    flex: 1,
    minWidth: 2,
    maxWidth: 6,
    borderRadius: radius.full,
  },
  inlineStatus: {
    ...type.caption,
    color: colors.muted,
    flexShrink: 0,
  },
  pacingWrap: {
    width: '100%',
    gap: 3,
  },
  pacingTrack: {
    position: 'relative',
    width: '100%',
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.lineSubtle,
    overflow: 'hidden',
  },
  pacingTrackCompact: {
    height: 6,
  },
  recommendedZone: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: '#DCEFE0',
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
    fontSize: 10,
    lineHeight: 14,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  scaleRecommended: {
    fontSize: 10,
    lineHeight: 14,
    color: colors.success,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  pacingLabel: {
    ...type.caption,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
