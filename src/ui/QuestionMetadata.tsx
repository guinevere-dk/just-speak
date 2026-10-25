import React, { useState } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { QuestionFamily, QuestionVariant } from '../domain/types';
import { getQuestionPresentation } from '../data/questionPresentation';
import { colors, radius, space, type } from './theme';

export function QuestionMetadata({ family, variant }: { family: QuestionFamily; variant?: QuestionVariant }) {
  const labels = getQuestionPresentation(family, variant);
  const [linkError, setLinkError] = useState(false);
  return <View style={styles.container} testID="question-metadata">
    <View style={styles.row}>
      <View style={styles.badge}><Text style={styles.badgeText} accessibilityLabel={`주제: ${labels.topicLabel}`}>{labels.topicLabel}</Text></View>
      <View style={styles.badge}><Text style={styles.badgeText} accessibilityLabel={`문제 유형: ${labels.taskLabel}`}>{labels.taskLabel}</Text></View>
      {labels.unexpected ? <View style={[styles.badge, styles.unexpected]}>
        <Text style={styles.unexpectedText} accessibilityLabel="돌발 주제 대비">돌발 대비</Text>
      </View> : null}
    </View>
    {labels.source ? <TouchableOpacity accessibilityRole="link" accessibilityLabel={`응시 후기 출처: ${labels.source.title}`}
      style={styles.sourceLink} onPress={() => {
        setLinkError(false);
        void Linking.openURL(labels.source!.url).catch(() => setLinkError(true));
      }}><Text style={styles.sourceText}>응시 후기 기반 연습문제 · 출처 보기</Text></TouchableOpacity> : null}
    {linkError ? <Text style={styles.sourceText} accessibilityRole="alert">출처를 열지 못했어요.</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: space.xs },
  badge: { backgroundColor: colors.soft, borderRadius: radius.md, paddingHorizontal: space.sm, paddingVertical: space.xs, maxWidth: '100%' },
  badgeText: { ...type.caption, color: colors.primary, fontWeight: '700', flexShrink: 1 },
  unexpected: { backgroundColor: colors.surfaceSubtle },
  unexpectedText: { ...type.caption, color: colors.inkSubtle, fontWeight: '700', flexShrink: 1 },
  sourceLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  sourceText: { ...type.caption, color: colors.muted },
});
