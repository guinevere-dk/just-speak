import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';

export interface MetaTagProps {
  label: string;
  tone?: 'default' | 'brand' | 'neutral' | 'sage';
  truncate?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function MetaTag({
  label,
  tone = 'default',
  truncate = false,
  accessibilityLabel,
  testID,
  style,
  textStyle,
}: MetaTagProps) {
  const isBrandTone = tone === 'brand' || tone === 'sage';
  return (
    <View
      testID={testID}
      style={[
        styles.tag,
        !truncate && styles.noShrink,
        isBrandTone ? styles.brandTag : styles.defaultTag,
        style,
      ]}
    >
      <Text
        accessibilityLabel={accessibilityLabel ?? label}
        numberOfLines={truncate ? 1 : undefined}
        ellipsizeMode={truncate ? 'tail' : undefined}
        textBreakStrategy="simple"
        style={[
          styles.label,
          !truncate && styles.noShrink,
          isBrandTone ? styles.brandLabel : styles.defaultLabel,
          truncate && styles.truncate,
          textStyle,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const rawStyles = {
  tag: {
    borderWidth: 0,
    borderRadius: radius.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    maxWidth: '100%' as const,
    alignSelf: 'flex-start' as const,
  },
  noShrink: {
    flexShrink: 0,
  },
  defaultTag: {
    backgroundColor: colors.bgSurfaceSubtle,
  },
  brandTag: {
    backgroundColor: colors.brandPrimarySoft,
  },
  label: {
    ...typography.micro,
    includeFontPadding: false,
    paddingHorizontal: 1,
  },
  defaultLabel: {
    color: colors.textSecondary,
  },
  brandLabel: {
    color: colors.brandPrimary,
  },
  truncate: {
    flexShrink: 1,
  },
};

const styles = typeof StyleSheet?.create === 'function' ? StyleSheet.create(rawStyles) : rawStyles;
