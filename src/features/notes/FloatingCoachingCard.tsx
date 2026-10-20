import React from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { AtomicFeedbackItem } from './atomicFeedback';
import { FeedbackAnchorMode, feedbackCategoryLabel } from './feedbackRevealAnchors';

export function FloatingCoachingCard({
  item,
  index,
  total,
  hasMatchedSource,
  animatedValue,
  anchorTop,
  anchorMode,
  maxHeight,
  busy,
  compact = false,
  onPrevious,
  onAdvance,
  onHeight,
}: {
  item: AtomicFeedbackItem;
  index: number;
  total: number;
  hasMatchedSource: boolean;
  animatedValue: Animated.Value;
  anchorTop: number;
  anchorMode: FeedbackAnchorMode;
  maxHeight: number;
  busy: boolean;
  compact?: boolean;
  onPrevious: () => void;
  onAdvance: () => void;
  onHeight: (height: number) => void;
}) {
  const categoryLabel = feedbackCategoryLabel(item);
  const accessibilityText = [
    `피드백 ${index + 1} / ${total}`,
    categoryLabel,
    item.improvedExpression ? `추천 표현: ${item.improvedExpression}` : '',
    !item.improvedExpression ? item.title : '',
    item.explanation,
  ].filter(Boolean).join('. ');

  return <Animated.View
    testID="floating-coaching-card"
    onLayout={event => onHeight(event.nativeEvent.layout.height)}
    accessibilityLabel={`${accessibilityText}. ${index < total - 1 ? '다음 피드백 보기' : '답변노트로 이동'}`}
    style={[styles.card, { top: anchorTop, maxHeight, opacity: animatedValue, transform: [
      { translateY: animatedValue.interpolate({ inputRange: [0, 0.72, 1], outputRange: [10, -1, 0] }) },
      { scale: animatedValue.interpolate({ inputRange: [0, 0.72, 1], outputRange: [0.96, 1.02, 1] }) },
    ] }]}
    accessibilityValue={{ text: `${anchorMode}, ${index + 1} / ${total}` }}
  >
    <View pointerEvents="none" testID="feedback-speech-tail" style={styles.tail}/>
    <ScrollView
      style={[styles.bodyScroll, { maxHeight: Math.max(40, maxHeight - 88) }]}
      contentContainerStyle={styles.body}
      nestedScrollEnabled
    >
      <Pressable
        style={styles.coachingContent}
        accessibilityRole="button"
        accessibilityLabel={accessibilityText}
        accessibilityHint={index < total - 1 ? '다음 피드백 보기' : '답변노트로 이동'}
        disabled={busy}
        onPress={onAdvance}
        testID={index < total - 1 ? 'feedback-reveal-next' : 'feedback-reveal-finish'}
      >
        {!compact?<View style={styles.categoryPill}>
          <Text style={styles.categoryText}>{categoryLabel}</Text>
        </View>:null}
        {item.improvedExpression
          ? <Text style={styles.recommendation}>{item.improvedExpression}</Text>
          : <Text style={styles.title}>{item.title}</Text>}
        {!hasMatchedSource && item.sourceQuote ? <View style={styles.sourceFallback} testID="atomic-source-fallback">
          <Text style={styles.sourceFallbackLabel}>말한 표현</Text>
          <Text style={styles.sourceFallbackText}>{item.sourceQuote}</Text>
        </View> : null}
        <Text style={styles.explanation}>{item.explanation}</Text>
      </Pressable>
    </ScrollView>
    <View style={[styles.footer, index > 0 && styles.footerWithPrevious]}>
      {index > 0 ? <ActionButton label="이전" icon="chevron-left" variant="quiet" disabled={busy}
        onPress={onPrevious} testID="feedback-reveal-prev" /> : null}
      <Pressable
        accessible={false}
        disabled={busy}
        onPress={onAdvance}
        style={styles.progressAction}
        testID="feedback-reveal-progress"
      >
        <Text style={styles.tapHint}>
          {index + 1} / {total} · {index < total - 1 ? '탭해서 다음' : '탭하면 답변노트로 이동'}
        </Text>
      </Pressable>
    </View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: space.sm,
    right: space.sm,
    zIndex: 3,
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 7 },
    borderWidth: 0,
    borderRadius: radius.xl,
    borderTopLeftRadius: radius.sm,
    backgroundColor: colors.soft,
    padding: space.lg,
    gap: space.sm,
    overflow: 'visible',
  },
  tail: {position:'absolute',top:-5,left:24,width:14,height:14,backgroundColor:colors.soft,transform:[{rotate:'45deg'}]},
  coachingContent: {
    minHeight: 0,
    gap: space.md,
  },
  categoryPill: {
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  categoryText: {
    ...type.caption,
    color: colors.inkSubtle,
    fontWeight: '700',
  },
  title: {
    ...type.heading,
    color: colors.ink,
  },
  recommendation: {
    ...type.title,
    color: colors.ink,
    fontSize: 20,
    lineHeight: 28,
  },
  explanation: {
    ...type.body,
    color: colors.inkSubtle,
  },
  sourceFallback: {
    gap: space.xs,
    paddingVertical: space.xs,
  },
  sourceFallbackLabel: {
    ...type.caption,
    color: colors.muted,
    fontWeight: '700',
  },
  sourceFallbackText: {
    ...type.small,
    color: colors.inkSubtle,
  },
  bodyScroll: {
    flexGrow: 0,
    minHeight: 0,
  },
  body: {
    paddingBottom: space.xs,
  },
  tapHint: {
    ...type.caption,
    color: colors.muted,
    fontWeight: '600',
    textAlign: 'right',
  },
  progressAction: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  footerWithPrevious: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineSubtle,
    paddingTop: space.sm,
  },
});
