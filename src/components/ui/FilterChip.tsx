import React from 'react';
import { LayoutChangeEvent, StyleProp, StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';

export interface FilterChipProps {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  role?: 'button' | 'tab';
  onLayout?: (event: LayoutChangeEvent) => void;
  onPress?: () => void;
  leftIcon?: React.ReactNode;
  testID?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function FilterChip({
  label,
  selected = false,
  disabled = false,
  role = 'button',
  onLayout,
  onPress,
  leftIcon,
  testID,
  accessibilityLabel,
  style,
}: FilterChipProps) {
  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      onLayout={onLayout}
      onPress={onPress}
      style={[
        styles.chip,
        selected ? styles.selected : styles.unselected,
        disabled && styles.disabled,
        style,
      ]}
    >
      {leftIcon}
      <Text style={[styles.label, selected ? styles.labelSelected : styles.labelUnselected]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const rawStyles = {
  chip: {
    minHeight: 38,
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: spacing.xs + 2,
  },
  unselected: {
    backgroundColor: colors.bgSurface,
    borderColor: colors.border,
  },
  selected: {
    backgroundColor: colors.brandPrimarySoft,
    borderColor: colors.brandPrimary,
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    ...typography.caption,
  },
  labelUnselected: {
    color: colors.textSecondary,
    fontWeight: '600' as const,
  },
  labelSelected: {
    color: colors.brandPrimary,
    fontWeight: '700' as const,
  },
};

const styles = typeof StyleSheet?.create === 'function' ? StyleSheet.create(rawStyles) : rawStyles;
