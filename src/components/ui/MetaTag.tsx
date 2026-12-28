import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';

export interface MetaTagProps {
  label: string;
  tone?: 'default' | 'brand';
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
  return (
    <View
      testID={testID}
      style={[
        styles.tag,
        tone === 'brand' ? styles.brandTag : styles.defaultTag,
        style,
      ]}
    >
      <Text
        accessibilityLabel={accessibilityLabel ?? label}
        numberOfLines={truncate ? 1 : undefined}
        ellipsizeMode={truncate ? 'tail' : undefined}
        style={[
          styles.label,
          tone === 'brand' ? styles.brandLabel : styles.defaultLabel,
          truncate && styles.truncate,
          textStyle,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    borderWidth: 0,
    borderRadius: radius.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    maxWidth: '100%',
    alignSelf: 'flex-start',
  },
  defaultTag: {
    backgroundColor: colors.bgSurfaceSubtle,
  },
  brandTag: {
    backgroundColor: colors.brandPrimarySoft,
  },
  label: {
    ...typography.micro,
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
});
