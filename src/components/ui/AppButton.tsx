import React from 'react';
import {
  AccessibilityState,
  Insets,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  ViewStyle,
} from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { BrandLoader } from './BrandLoader';

export type AppButtonVariant = 'primary' | 'secondary' | 'ghost' | 'dangerText';
export type AppButtonSize = 'sm' | 'md' | 'lg';

export interface AppButtonProps {
  label: string;
  variant?: AppButtonVariant;
  size?: AppButtonSize;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  busy?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  onPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  hitSlop?: Insets;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function AppButton({
  label,
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  busy = false,
  disabled = false,
  fullWidth = false,
  onPress,
  testID,
  accessibilityLabel,
  accessibilityState,
  hitSlop,
  style,
  textStyle,
}: AppButtonProps) {
  const inactive = Boolean(disabled || busy);
  const textColor = disabled
    ? colors.disabledText
    : variant === 'primary'
      ? colors.textInverse
      : variant === 'dangerText'
        ? colors.danger
        : variant === 'ghost'
          ? colors.textSecondary
          : colors.textPrimary;

  const loaderColor =
    variant === 'primary'
      ? disabled
        ? colors.disabledText
        : colors.textInverse
      : variant === 'dangerText'
        ? colors.danger
        : colors.brandPrimary;

  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{
        ...accessibilityState,
        disabled: inactive,
        busy: Boolean(busy),
      }}
      disabled={inactive}
      hitSlop={hitSlop}
      onPress={onPress}
      style={[
        styles.base,
        sizeStyles[size],
        variantStyles[variant],
        disabled && variant === 'primary' && styles.primaryDisabled,
        disabled && variant !== 'primary' && styles.subtleDisabled,
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      {busy ? <BrandLoader size="small" color={loaderColor} /> : leftIcon}
      <Text style={[styles.label, size === 'sm' && styles.labelSm, { color: textColor }, textStyle]}>
        {label}
      </Text>
      {!busy ? rightIcon : null}
    </TouchableOpacity>
  );
}

const rawStyles = {
  base: {
    borderRadius: radius.md,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: spacing.xs + 2,
  },
  fullWidth: {
    width: '100%' as const,
  },
  primaryDisabled: {
    backgroundColor: colors.disabledBg,
  },
  subtleDisabled: {
    opacity: 0.6,
  },
  label: {
    ...typography.bodyStrong,
    textAlign: 'center' as const,
    flexShrink: 1,
  },
  labelSm: {
    ...typography.label,
  },
};

const rawSizeStyles = {
  sm: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  md: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  lg: {
    minHeight: 52,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
};

const rawVariantStyles = {
  primary: {
    backgroundColor: colors.brandPrimary,
    borderWidth: 0,
  },
  secondary: {
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  dangerText: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
};

const createStyles = typeof StyleSheet?.create === 'function' ? StyleSheet.create : <T,>(x: T) => x;
const styles = createStyles(rawStyles);
const sizeStyles = createStyles(rawSizeStyles);
const variantStyles = createStyles(rawVariantStyles);
