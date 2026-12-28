import React from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import { colors, spacing, typography } from '../../theme/tokens';

export interface UnderlineTabItem<T extends string> {
  value: T;
  label: string;
  testID?: string;
}

export interface UnderlineTabsProps<T extends string> {
  tabs: readonly UnderlineTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
  testID,
  style,
}: UnderlineTabsProps<T>) {
  return (
    <View testID={testID} style={[styles.container, style]}>
      {tabs.map(tab => {
        const selected = tab.value === value;
        return (
          <TouchableOpacity
            key={tab.value}
            testID={tab.testID}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(tab.value)}
            style={styles.tab}
          >
            <Text style={[styles.label, selected && styles.labelActive]}>{tab.label}</Text>
            <View style={[styles.indicator, selected && styles.indicatorActive]} />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.lg,
  },
  tab: {
    minHeight: 42,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.sm,
  },
  label: {
    ...typography.label,
    color: colors.textMuted,
    paddingBottom: spacing.sm,
  },
  labelActive: {
    color: colors.brandPrimary,
    fontWeight: '700',
  },
  indicator: {
    height: 2,
    width: '100%',
    backgroundColor: 'transparent',
  },
  indicatorActive: {
    backgroundColor: colors.brandPrimary,
  },
});
