import React from 'react';
import { Text, View } from 'react-native';
import { AppButton, NavTrigger, SurfaceCard } from '../../components/ui';
import { colors, spacing, typography } from '../../theme/tokens';
import { SurveyState, surveySummary } from '../../domain/opicSurvey';

export function SurveyEntry({ state, onOpen }: { state: SurveyState; onOpen: () => void }) {
  const summary = surveySummary(state);
  return (
    <SurfaceCard testID="survey-entry" style={styles.card}>
      <Text style={styles.heading}>내 오픽 서베이</Text>
      <Text style={styles.muted}>{summary.text}</Text>
      <View style={styles.divider} />
      <NavTrigger
        testID="survey-open"
        kind="push"
        label={summary.button}
        iconColor={colors.textMuted}
        onPress={onOpen}
        style={styles.navRow}
        textStyle={styles.navLabel}
      />
    </SurfaceCard>
  );
}

export function SurveyFeedbackPrompt({ onOpen, onDismiss, busy = false, error }: {
  onOpen: () => void; onDismiss: () => void; busy?: boolean; error?: string | null;
}) {
  return (
    <SurfaceCard testID="survey-feedback-prompt" style={styles.card}>
      <Text style={styles.heading}>시험에서 고를 주제로 연습해 볼까요?</Text>
      <Text style={styles.body}>내 오픽 서베이를 설정하면 선택한 항목에 맞는 질문으로 연습할 수 있어요.</Text>
      <AppButton label="서베이 설정하기" variant="primary" fullWidth onPress={onOpen} disabled={busy} />
      <AppButton label="나중에" variant="ghost" fullWidth onPress={onDismiss} disabled={busy} />
      {error ? <Text style={styles.muted} accessibilityLiveRegion="polite">{error}</Text> : null}
    </SurfaceCard>
  );
}

const styles = {
  card: { gap: spacing.sm },
  heading: { ...typography.cardTitle, color: colors.textPrimary },
  body: { ...typography.body, color: colors.textPrimary },
  muted: { ...typography.caption, color: colors.textSecondary, lineHeight: 20 },
  divider: { height: 1, backgroundColor: colors.divider, marginTop: spacing.xs },
  navRow: {
    justifyContent: 'space-between' as const,
    paddingHorizontal: 0,
    minHeight: 44,
  },
  navLabel: {
    flex: 1,
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
};
