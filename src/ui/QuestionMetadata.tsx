import React, { useState } from 'react';
import { Linking, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { MetaTag, NavTrigger } from '../components/ui';
import { getQuestionPresentation } from '../data/questionPresentation';
import { QuestionFamily, QuestionVariant } from '../domain/types';
import { colors, spacing, typography } from '../theme/tokens';

export function QuestionMetadata({
  family,
  variant,
  title,
  compact = false,
}: {
  family: QuestionFamily;
  variant?: QuestionVariant;
  title?: string;
  compact?: boolean;
}) {
  const labels = getQuestionPresentation(family, variant);
  const { fontScale } = useWindowDimensions();
  const [linkError, setLinkError] = useState(false);

  return (
    <View style={styles.container} testID="question-metadata">
      <View style={styles.row}>
        <MetaTag label={labels.topicLabel} accessibilityLabel={`주제: ${labels.topicLabel}`} />
        <MetaTag label={labels.taskLabel} accessibilityLabel={`문제 유형: ${labels.taskLabel}`} />
        {labels.unexpected ? (
          <MetaTag label="돌발 대비" accessibilityLabel="돌발 주제 대비" />
        ) : null}
        {title ? (
          <View style={[styles.titleSlot, fontScale >= 1.3 && styles.expandedTitle]}>
            <MetaTag
              label={title}
              truncate={fontScale < 1.3}
              accessibilityLabel={`질문: ${title}`}
            />
          </View>
        ) : null}
      </View>
      {labels.source ? (
        <View style={styles.sourceRow}>
          <Text style={styles.sourceCaption}>응시 후기 기반 연습문제 · </Text>
          <NavTrigger
            kind="push"
            label="출처 보기"
            accessibilityRole="link"
            accessibilityLabel={`응시 후기 출처: ${labels.source.title}`}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            style={[styles.sourceTrigger, compact && styles.compactSourceTrigger]}
            textStyle={styles.sourceTriggerText}
            onPress={() => {
              setLinkError(false);
              void Linking.openURL(labels.source!.url).catch(() => setLinkError(true));
            }}
          />
        </View>
      ) : null}
      {linkError ? (
        <Text style={styles.sourceError} accessibilityRole="alert">
          출처를 열지 못했어요.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  titleSlot: {
    flex: 1,
    minWidth: 0,
  },
  expandedTitle: {
    flexBasis: '100%',
  },
  sourceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  sourceCaption: {
    ...typography.micro,
    fontWeight: '500',
    color: colors.textMuted,
  },
  sourceTrigger: {
    minHeight: 44,
    paddingHorizontal: 0,
    paddingVertical: 0,
    alignSelf: 'flex-start',
  },
  compactSourceTrigger: {
    minHeight: 28,
  },
  sourceTriggerText: {
    ...typography.micro,
    color: colors.textSecondary,
  },
  sourceError: {
    ...typography.micro,
    color: colors.danger,
  },
});
