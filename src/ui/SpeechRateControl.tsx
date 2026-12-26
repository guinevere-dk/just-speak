import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  formatSpeechRate,
  nextSpeechRate,
  setSpeechRate,
  SPEECH_RATE_PRESETS,
  SpeechRatePreset,
  useSpeechRate,
} from '../services/speechRatePreference';
import { colors, radius, space, type } from './theme';

export function SpeechRateControl({
  compact = false,
  disabled = false,
  testIDPrefix = 'speech-rate',
  onChange,
}: {
  compact?: boolean;
  disabled?: boolean;
  testIDPrefix?: string;
  onChange?: (rate: SpeechRatePreset) => void;
}) {
  const rate = useSpeechRate();

  const apply = (next: SpeechRatePreset) => {
    if (disabled) return;
    const saved = setSpeechRate(next);
    onChange?.(saved);
  };

  if (compact) {
    const custom = rate !== 1.0;
    return (
      <TouchableOpacity
        testID={`${testIDPrefix}-cycle`}
        accessibilityRole="button"
        accessibilityLabel={`듣기 배속 ${formatSpeechRate(rate)}, 눌러서 변경`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        onPress={() => apply(nextSpeechRate(rate))}
        style={[styles.cycleBtn, custom && styles.cycleBtnActive, disabled && styles.disabled]}
      >
        <Text style={[styles.cycleText, custom && styles.cycleTextActive]}>{formatSpeechRate(rate)}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View testID={`${testIDPrefix}-group`} style={[styles.segment, disabled && styles.disabled]}>
      {SPEECH_RATE_PRESETS.map(preset => {
        const selected = rate === preset;
        return (
          <TouchableOpacity
            key={preset}
            testID={`${testIDPrefix}-${preset}`}
            accessibilityRole="tab"
            accessibilityLabel={`듣기 배속 ${formatSpeechRate(preset)}`}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => apply(preset)}
            style={[styles.segmentBtn, selected && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
              {formatSpeechRate(preset)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cycleBtn: {
    minHeight: 36,
    minWidth: 48,
    paddingHorizontal: space.sm + 2,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  cycleText: {
    ...type.caption,
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  cycleTextActive: {
    color: colors.surface,
  },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.soft,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
  },
  segmentBtn: {
    minHeight: 30,
    minWidth: 44,
    paddingHorizontal: space.sm,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.primary,
  },
  segmentText: {
    ...type.caption,
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  segmentTextActive: {
    color: colors.surface,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.5,
  },
});
