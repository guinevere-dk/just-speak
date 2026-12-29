import React from 'react';
import { StyleSheet, View, ViewProps } from 'react-native';
import { colors, radius, shadows, spacing } from '../../theme/tokens';

export interface SurfaceCardProps extends ViewProps {
  compact?: boolean;
  padded?: boolean;
}

export function SurfaceCard({
  compact = false,
  padded = true,
  style,
  children,
  ...props
}: SurfaceCardProps) {
  return (
    <View
      {...props}
      style={[
        styles.card,
        padded && (compact ? styles.compactPadding : styles.defaultPadding),
        style,
      ]}
    >
      {children}
    </View>
  );
}

const rawStyles = {
  card: {
    backgroundColor: colors.bgSurface,
    borderRadius: radius.lg,
    borderWidth: 0,
    ...shadows.card,
  },
  defaultPadding: {
    padding: spacing.lg,
  },
  compactPadding: {
    padding: spacing.md,
  },
};

const styles = typeof StyleSheet?.create === 'function' ? StyleSheet.create(rawStyles) : rawStyles;
