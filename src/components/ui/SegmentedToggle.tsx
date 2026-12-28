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
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  role = 'button',
  testID,
  style,
}: SegmentedToggleProps<T>) {
  return (
    <View testID={testID} style={[styles.track, style]}>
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
            style={[styles.pill, selected && styles.pillActive]}
          >
            <Text style={[styles.label, selected && styles.labelActive]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgTrack,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
  },
  pill: {
    minHeight: 36,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: 7,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: colors.bgSurface,
    ...shadows.pill,
  },
  label: {
    ...typography.label,
    color: colors.textMuted,
  },
  labelActive: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
});
