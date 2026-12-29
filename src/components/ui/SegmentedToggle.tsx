import React from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import { colors, radius, shadows, spacing, typography } from '../../theme/tokens';

export interface SegmentedToggleOption<T extends string> {
  value: T;
  label: string;
  testID?: string;
  accessibilityLabel?: string;
}

export interface SegmentedToggleProps<T extends string> {
  options: readonly SegmentedToggleOption<T>[];
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  role?: 'button' | 'tab';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  role = 'button',
  size = 'md',
  fullWidth = false,
  testID,
  style,
}: SegmentedToggleProps<T>) {
  const isSm = size === 'sm';
  return (
    <View testID={testID} style={[styles.track, fullWidth && styles.trackFullWidth, style]}>
      {options.map(option => {
        const selected = option.value === value;
        return (
          <TouchableOpacity
            key={option.value}
            testID={option.testID}
            accessibilityRole={role}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[styles.pill, isSm && styles.pillSm, fullWidth && styles.pillFullWidth, selected && styles.pillActive]}
          >
            <Text
              numberOfLines={1}
              textBreakStrategy="simple"
              style={[
                styles.label,
                isSm && styles.labelSm,
                fullWidth ? styles.labelFullWidth : styles.labelAuto,
                selected && styles.labelActive,
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const rawStyles = {
  track: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: colors.bgTrack,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
  },
  trackFullWidth: {
    width: '100%' as const,
  },
  pill: {
    minHeight: 36,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: 7,
    borderRadius: radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  pillFullWidth: {
    flex: 1,
    paddingHorizontal: spacing.sm + 2,
  },
  pillSm: {
    minHeight: 30,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 4,
  },
  pillActive: {
    backgroundColor: colors.bgSurface,
    ...shadows.pill,
  },
  label: {
    ...typography.label,
    fontWeight: '700' as const,
    color: colors.textMuted,
    textAlign: 'center' as const,
    includeFontPadding: false,
  },
  labelSm: {
    ...typography.micro,
    fontWeight: '700' as const,
  },
  labelFullWidth: {
    width: '100%' as const,
  },
  labelAuto: {
    flexShrink: 0,
  },
  labelActive: {
    color: colors.textPrimary,
    fontWeight: '700' as const,
  },
};

const styles = typeof StyleSheet?.create === 'function' ? StyleSheet.create(rawStyles) : rawStyles;
