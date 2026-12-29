import React from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Lock } from 'lucide-react-native';
import { colors, iconSpec, spacing, typography } from '../../theme/tokens';

export interface UnderlineTabItem<T extends string> {
  value: T;
  label: string;
  testID?: string;
  accessibilityLabel?: string;
  locked?: boolean;
}

export interface UnderlineTabsProps<T extends string> {
  tabs: readonly UnderlineTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  equalWidth?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
  equalWidth = false,
  testID,
  style,
}: UnderlineTabsProps<T>) {
  return (
    <View testID={testID} style={[styles.container, equalWidth && styles.equalContainer, style]}>
      {tabs.map(tab => {
        const selected = tab.value === value;
        const labelColor = selected ? colors.brandPrimary : colors.textMuted;
        return (
          <TouchableOpacity
            key={tab.value}
            testID={tab.testID}
            accessibilityRole="tab"
            accessibilityLabel={tab.accessibilityLabel ?? tab.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(tab.value)}
            style={[styles.tab, equalWidth && styles.equalTab, tab.locked && styles.lockedTab]}
          >
            <View style={styles.labelRow}>
              <Text
                numberOfLines={equalWidth ? 1 : undefined}
                style={[styles.label, selected && styles.labelActive]}
              >
                {tab.label}
              </Text>
              {tab.locked ? (
                <Lock
                  size={11}
                  strokeWidth={iconSpec.strokeWidth}
                  color={labelColor}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                />
              ) : null}
            </View>
            <View style={[styles.indicator, selected && styles.indicatorActive]} />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const rawStyles = {
  container: {
    flexDirection: 'row' as const,
    alignItems: 'stretch' as const,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.lg,
  },
  equalContainer: {
    gap: spacing.xs,
  },
  tab: {
    minHeight: 42,
    justifyContent: 'space-between' as const,
    alignItems: 'center' as const,
    paddingTop: spacing.sm,
  },
  equalTab: {
    flex: 1,
    minWidth: 0,
  },
  lockedTab: {
    opacity: 0.72,
  },
  labelRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 3,
    paddingBottom: spacing.sm,
    maxWidth: '100%' as const,
  },
  label: {
    ...typography.label,
    color: colors.textMuted,
    flexShrink: 1,
  },
  labelActive: {
    color: colors.brandPrimary,
    fontWeight: '700' as const,
  },
  indicator: {
    height: 2,
    width: '100%' as const,
    backgroundColor: 'transparent',
  },
  indicatorActive: {
    backgroundColor: colors.brandPrimary,
  },
};

const styles = typeof StyleSheet?.create === 'function' ? StyleSheet.create(rawStyles) : rawStyles;
