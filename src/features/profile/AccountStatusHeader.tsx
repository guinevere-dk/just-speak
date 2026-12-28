import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { ChevronRight, RefreshCw } from 'lucide-react-native';
import type { AuthenticatedAccount } from '../../accounts/authProvider';
import type { AllowanceView } from '../../commerce/billing/allowancePolicy';
import { AppButton } from '../../components/ui';
import { BRAND_NAME } from '../../config/brand';
import { colors, iconSpec, layout, radius, spacing, typography } from '../../theme/tokens';
import { layoutForWindow } from '../../ui/theme';

export function AccountStatusHeader({
  identity,
  allowance,
  remaining = allowance?.remaining ?? null,
  loading = false,
  error = false,
  needsConsent = false,
  showAllowanceBadge = true,
  onRetry,
  onOpenProfile,
  onRequestLogin,
  inset = true,
  centerSlot,
}: {
  identity?: Pick<AuthenticatedAccount, 'email' | 'displayName'> | null;
  allowance?: AllowanceView | null;
  remaining?: number | null;
  inset?: boolean;
  loading?: boolean;
  error?: boolean;
  needsConsent?: boolean;
  showAllowanceBadge?: boolean;
  onRetry?: () => void;
  onOpenProfile?: () => void;
  onRequestLogin?: () => void;
  centerSlot?: React.ReactNode;
}) {
  const { width, fontScale = 1 } = useWindowDimensions();
  const isUnknown = loading || remaining === null;
  const credits = !isUnknown && allowance?.model === 'credit-packs';

  const badgeA11yLabel = loading
    ? 'AI 코칭 횟수 확인 중'
    : remaining === null
      ? 'AI 코칭 횟수 확인 전'
      : credits
        ? `AI 코칭 ${remaining}회 남음, 무료 ${allowance.freeRemaining}회, 구매 ${allowance.purchasedRemaining}회${allowance.reserved ? `, ${allowance.reserved}회 처리 중` : ''}`
        : allowance
          ? `AI 코칭 ${remaining} / ${allowance.total}회 남음`
          : `AI 코칭 ${remaining}회 남음`;

  return (
    <View
      testID="learning-account-header"
      style={[styles.header, { paddingHorizontal: inset ? layoutForWindow(width).gutter : 0 }]}
    >
      <View
        testID="learning-account-brand"
        style={[styles.brand, { minWidth: Math.ceil(36 + 100 * Math.max(1, fontScale)) }]}
      >
        <View style={styles.wordmark}>
          <Image
            testID="learning-brand-icon"
            source={require('../../../assets/brand/speaking-mark.png')}
            style={styles.mark}
            accessible={false}
            resizeMode="contain"
          />
          <Text
            testID="learning-account-name"
            accessibilityRole="header"
            style={styles.name}
            numberOfLines={1}
          >
            {BRAND_NAME}
          </Text>
        </View>
        {!identity && onRequestLogin ? (
          <AppButton
            testID="learning-login"
            label="로그인"
            variant="secondary"
            size="sm"
            style={styles.login}
            onPress={onRequestLogin}
          />
        ) : null}
      </View>
      {centerSlot}
      {showAllowanceBadge ? (
        <View style={styles.feedback}>
          <View
            testID="learning-account-allowance"
            style={styles.balance}
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={badgeA11yLabel}
          >
            <Text style={styles.label}>AI 코칭</Text>
            <View
              testID="learning-feedback-value-slot"
              style={[styles.valueSlot, { minHeight: Math.ceil(22 * Math.max(1, fontScale)) }]}
            >
              <Text testID="learning-feedback-count" style={styles.count}>
                {isUnknown ? '—' : remaining}
                {isUnknown ? null : credits ? (
                  <Text style={styles.total}>회</Text>
                ) : allowance ? (
                  <Text style={styles.total}> / {allowance.total}</Text>
                ) : (
                  <Text style={styles.total}>회</Text>
                )}
              </Text>
            </View>
          </View>
          {error && onRetry && !loading ? (
            <TouchableOpacity
              testID="learning-feedback-retry"
              accessibilityRole="button"
              accessibilityLabel="AI 코칭 횟수 다시 확인"
              style={styles.action}
              onPress={onRetry}
            >
              <RefreshCw
                size={16}
                strokeWidth={iconSpec.strokeWidth}
                color={colors.textPrimary}
                accessible={false}
              />
            </TouchableOpacity>
          ) : null}
          {needsConsent && onOpenProfile && !loading ? (
            <TouchableOpacity
              testID="learning-feedback-open-profile"
              accessibilityRole="button"
              accessibilityLabel="AI 이용 안내 확인"
              style={styles.action}
              onPress={onOpenProfile}
            >
              <ChevronRight
                size={16}
                strokeWidth={iconSpec.strokeWidth}
                color={colors.textPrimary}
                accessible={false}
              />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: layout.headerHeight,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    backgroundColor: colors.bgCanvas,
  },
  brand: {
    flex: 1,
    gap: spacing.sm,
  },
  wordmark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  mark: {
    width: 28,
    height: 28,
    borderRadius: 7,
  },
  name: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  login: {
    alignSelf: 'flex-start',
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  feedback: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    backgroundColor: colors.bgSurfaceSubtle,
    borderRadius: radius.full,
    borderWidth: 0,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    gap: spacing.xs,
  },
  balance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  valueSlot: {
    justifyContent: 'center',
  },
  label: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  count: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  total: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  action: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
