import React from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, spacing, typography } from '../../theme/tokens';

export interface BrandLoaderProps {
  size?: 'small' | 'large';
  color?: string;
  label?: string;
  centered?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function BrandLoader({
  size = 'small',
  color = colors.brandPrimary,
  label,
  centered = false,
  testID,
  accessibilityLabel,
  style,
}: BrandLoaderProps) {
  return (
    <View
      testID={testID}
      accessibilityLiveRegion={label ? 'polite' : undefined}
      style={[centered && styles.centered, label ? styles.withLabel : undefined, style]}
    >
      <ActivityIndicator size={size} color={color} accessibilityLabel={accessibilityLabel ?? label} />
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
}

const rawStyles = {
  centered: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  withLabel: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
  },
  label: {
    ...typography.caption,
    color: colors.textSecondary,
  },
};

const styles = typeof StyleSheet?.create === 'function' ? StyleSheet.create(rawStyles) : rawStyles;
