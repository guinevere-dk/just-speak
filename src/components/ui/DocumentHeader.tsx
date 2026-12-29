import React from 'react';
import { Platform, StatusBar, StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { colors, iconSpec, layout, radius, spacing, typography } from '../../theme/tokens';

function useSafeTopInset(enabled: boolean): number {
  if (!enabled) return 0;
  let insetTop = 0;
  try {
    const mod = require('react-native-safe-area-context') as {
      useSafeAreaInsets?: () => { top?: number };
    };
    const insets = mod?.useSafeAreaInsets?.();
    if (typeof insets?.top === 'number') insetTop = insets.top;
  } catch {
    insetTop = 0;
  }
  if (insetTop === 0 && Platform?.OS === 'android') {
    const barHeight = typeof StatusBar?.currentHeight === 'number' ? StatusBar.currentHeight : 0;
    if (barHeight > 0) return barHeight;
  }
  return insetTop;
}

export interface DocumentHeaderProps {
  title: string;
  onBack: () => void;
  backLabel?: string;
  disabled?: boolean;
  safeAreaTop?: boolean;
  testID?: string;
  actions?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Fixed top header for full-screen policy/info documents, purchase modals, and settings sub-screens.
 * Renders outside ScrollView so the back affordance stays pinned while content scrolls.
 */
export function DocumentHeader({
  title,
  onBack,
  backLabel = '뒤로 가기',
  disabled = false,
  safeAreaTop = true,
  testID,
  actions,
  style,
}: DocumentHeaderProps) {
  const topInset = useSafeTopInset(safeAreaTop);

  return (
    <View
      testID={testID ? `${testID}-header` : 'document-header'}
      style={[
        styles.container,
        topInset > 0 && { paddingTop: topInset },
        style,
      ]}
    >
      <View style={styles.bar}>
        <TouchableOpacity
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onBack}
          style={styles.backButton}
        >
          <ArrowLeft
            size={iconSpec.size.lg}
            strokeWidth={iconSpec.strokeWidth}
            color={disabled ? colors.disabledText : colors.textPrimary}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          />
        </TouchableOpacity>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
    </View>
  );
}

const rawStyles = {
  container: {
    backgroundColor: colors.bgCanvas,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  bar: {
    minHeight: layout.headerHeight,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  backButton: {
    minWidth: layout.touchTargetMin,
    minHeight: layout.touchTargetMin,
    borderRadius: radius.sm,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  title: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
    flex: 1,
    paddingRight: spacing.sm,
  },
  actions: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
  },
};

const styles = typeof StyleSheet?.create === 'function' ? StyleSheet.create(rawStyles) : rawStyles;
