import React from 'react';
import {
  Insets,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  ViewStyle,
} from 'react-native';
import { ArrowUpRight, ChevronDown, ChevronRight } from 'lucide-react-native';
import { colors, iconSpec, spacing, typography } from '../../theme/tokens';

export interface NavTriggerProps {
  label: string;
  kind: 'push' | 'jump' | 'sheet';
  onPress: () => void;
  leftIcon?: React.ReactNode;
  disabled?: boolean;
  active?: boolean;
  expanded?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'link';
  hitSlop?: Insets;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  iconColor?: string;
}

const DEFAULT_HIT_SLOP: Insets = { top: 6, bottom: 6, left: 6, right: 6 };

export const NavTrigger = React.forwardRef<
  React.ComponentRef<typeof TouchableOpacity>,
  NavTriggerProps
>(function NavTrigger(
  {
    label,
    kind,
    onPress,
    leftIcon,
    disabled = false,
    active = false,
    expanded,
    testID,
    accessibilityLabel,
    accessibilityRole = 'button',
    hitSlop = DEFAULT_HIT_SLOP,
    style,
    textStyle,
    iconColor,
  },
  ref,
) {
  const tint = disabled
    ? colors.disabledText
    : active
      ? colors.brandPrimary
      : colors.textSecondary;
  const resolvedIconColor = disabled ? colors.disabledText : (iconColor ?? tint);

  const TrailingIcon =
    kind === 'push' ? ChevronRight : kind === 'jump' ? ArrowUpRight : ChevronDown;

  return (
    <TouchableOpacity
      ref={ref}
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{
        disabled: Boolean(disabled),
        ...(expanded !== undefined ? { expanded } : {}),
      }}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      style={[styles.trigger, style]}
    >
      {leftIcon}
      <Text
        style={[
          styles.label,
          { color: tint },
          active && !disabled && styles.labelActive,
          textStyle,
        ]}
      >
        {label}
      </Text>
      <TrailingIcon
        size={15}
        strokeWidth={iconSpec.strokeWidth}
        color={resolvedIconColor}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      />
    </TouchableOpacity>
  );
});

const rawStyles = {
  trigger: {
    minHeight: 40,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: spacing.xs,
    borderWidth: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  label: {
    ...typography.label,
    flexShrink: 1,
  },
  labelActive: {
    fontWeight: '700' as const,
  },
};

const styles = typeof StyleSheet?.create === 'function' ? StyleSheet.create(rawStyles) : rawStyles;
