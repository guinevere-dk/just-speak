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
import { colors, radius, shadows, spacing, typography } from '../theme/tokens';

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
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
        onPress={() => apply(nextSpeechRate(rate))}
        style={[styles.cycleBtn, custom && styles.cycleBtnActive, disabled && styles.disabled]}
      >
        <Text style={[styles.cycleText, custom && styles.cycleTextActive]}>
          {formatSpeechRate(rate)}
        </Text>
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
    minHeight: 38,
    minWidth: 50,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleBtnActive: {
    backgroundColor: colors.brandPrimarySoft,
    borderColor: colors.brandPrimary,
  },
  cycleText: {
    ...typography.label,
    fontSize: 13,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  cycleTextActive: {
    color: colors.brandPrimary,
    fontWeight: '700',
  },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgTrack,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
  },
  segmentBtn: {
    minHeight: 32,
    minWidth: 46,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.bgSurface,
    ...shadows.pill,
  },
  segmentText: {
    ...typography.micro,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  segmentTextActive: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.5,
  },
});
