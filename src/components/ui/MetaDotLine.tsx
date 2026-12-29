import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle } from 'react-native';
import { colors, typography } from '../../theme/tokens';

export interface MetaDotLineProps {
  items: readonly (string | null | undefined | false)[];
  numberOfLines?: number;
  testID?: string;
  accessibilityLabel?: string;
  style?: StyleProp<TextStyle>;
}

export function MetaDotLine({
  items,
  numberOfLines,
  testID,
  accessibilityLabel,
  style,
}: MetaDotLineProps) {
  const valid = items.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  if (valid.length === 0) return null;
  const text = valid.join(' · ');
  return (
    <Text
      testID={testID}
      numberOfLines={numberOfLines}
      accessibilityLabel={accessibilityLabel ?? text}
      style={[styles.text, style]}
    >
      {text}
    </Text>
  );
}

const rawStyles = {
  text: {
    ...typography.caption,
    color: colors.textSecondary,
    includeFontPadding: false,
  },
};

const styles = typeof StyleSheet?.create === 'function' ? StyleSheet.create(rawStyles) : rawStyles;
