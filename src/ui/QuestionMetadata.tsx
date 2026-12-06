import React, { useState } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { QuestionFamily, QuestionVariant } from '../domain/types';
import { getQuestionPresentation } from '../data/questionPresentation';
import { colors, radius, space, type } from './theme';

export function QuestionMetadata({ family, variant, title, compact = false }: { family: QuestionFamily; variant?: QuestionVariant; title?: string; compact?: boolean }) {
  const labels = getQuestionPresentation(family, variant);
  const { fontScale } = useWindowDimensions();
  const [linkError, setLinkError] = useState(false);
  return <View style={styles.container} testID="question-metadata">
    <View style={styles.row}>
      <View style={styles.badge}><Text style={styles.badgeText} accessibilityLabel={`주제: ${labels.topicLabel}`}>{labels.topicLabel}</Text></View>
      <View style={styles.badge}><Text style={styles.badgeText} accessibilityLabel={`문제 유형: ${labels.taskLabel}`}>{labels.taskLabel}</Text></View>
      {labels.unexpected ? <View style={[styles.badge, styles.unexpected]}>
        <Text style={styles.unexpectedText} accessibilityLabel="돌발 주제 대비">돌발 대비</Text>
      </View> : null}
      {title ? <View style={[styles.titleSlot, fontScale >= 1.3 && styles.expandedTitle]}>
        <View style={[styles.badge, styles.titleBadge]}>
          <Text style={[styles.badgeText, styles.titleBadgeText]} numberOfLines={fontScale >= 1.3 ? undefined : 1} ellipsizeMode="tail" accessibilityLabel={`질문: ${title}`}>{title}</Text>
        </View>
      </View> : null}
    </View>
    {labels.source ? <TouchableOpacity accessibilityRole="link" accessibilityLabel={`응시 후기 출처: ${labels.source.title}`}
      hitSlop={compact ? { top: 10, bottom: 10, left: 8, right: 8 } : undefined}
      style={[styles.sourceLink, compact && styles.compactSourceLink]} onPress={() => {
        setLinkError(false);
        void Linking.openURL(labels.source!.url).catch(() => setLinkError(true));
      }}><Text style={styles.sourceText}>응시 후기 기반 연습문제 · 출처 보기</Text></TouchableOpacity> : null}
    {linkError ? <Text style={styles.sourceText} accessibilityRole="alert">출처를 열지 못했어요.</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  titleSlot: { flex: 1, minWidth: 0 },
  titleBadge: { alignSelf: 'flex-start' },
  expandedTitle: { flexBasis: '100%' },
  badge: { backgroundColor: colors.soft, borderRadius: radius.md, paddingHorizontal: space.sm, paddingVertical: space.xs, maxWidth: '100%' },
  badgeText: { ...type.caption, color: colors.primary, fontWeight: '700' },
  titleBadgeText: { flexShrink: 1 },
  unexpected: { backgroundColor: colors.surfaceSubtle },
  unexpectedText: { ...type.caption, color: colors.inkSubtle, fontWeight: '700' },
  sourceLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  compactSourceLink: { minHeight: 28 },
  sourceText: { ...type.caption, color: colors.muted },
});
