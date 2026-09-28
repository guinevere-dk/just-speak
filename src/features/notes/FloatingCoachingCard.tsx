import React from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { AtomicFeedbackItem } from './atomicFeedback';
import { AtomicFeedbackBody } from './FeedbackContent';

export function FloatingCoachingCard({
  item,
  index,
  total,
  hasMatchedSource,
  animatedValue,
  maxHeight,
  busy,
  onPrevious,
  onNext,
  onFinish,
  onHeight,
}: {
  item: AtomicFeedbackItem;
  index: number;
  total: number;
  hasMatchedSource: boolean;
  animatedValue: Animated.Value;
  maxHeight: number;
  busy: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onFinish: () => void;
  onHeight: (height: number) => void;
}) {
  const accessibilityText = [
    `피드백 ${index + 1} / ${total}`,
    item.title,
    item.improvedExpression ? `추천 표현: ${item.improvedExpression}` : '',
    item.explanation,
  ].filter(Boolean).join('. ');

  return <Animated.View
    testID="floating-coaching-card"
    onLayout={event => onHeight(event.nativeEvent.layout.height)}
    style={[styles.card, { height: maxHeight, maxHeight, opacity: animatedValue, transform: [
      { translateY: animatedValue.interpolate({ inputRange: [0, 0.72, 1], outputRange: [10, -1, 0] }) },
      { scale: animatedValue.interpolate({ inputRange: [0, 0.72, 1], outputRange: [0.96, 1.02, 1] }) },
    ] }]}
  >
    <View style={styles.coachingContent} accessible accessibilityLabel={accessibilityText}>
      <View style={styles.header}>
        <Text style={styles.progress} testID="feedback-reveal-progress">{index + 1} / {total}</Text>
        <Text style={styles.title}>{item.title}</Text>
      </View>
      <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.body} nestedScrollEnabled>
        <AtomicFeedbackBody
          item={item}
          showSourceQuote={!hasMatchedSource}
          strikeSourceQuote={false}
        />
      </ScrollView>
    </View>
    <View style={styles.actions}>
      {index > 0 ? <ActionButton label="이전" icon="chevron-left" variant="quiet" disabled={busy}
        onPress={onPrevious} testID="feedback-reveal-prev" /> : <View style={styles.actionPlaceholder} />}
      {index < total - 1 ? <ActionButton label="다음" icon="chevron-right" variant="primary" busy={busy}
        onPress={onNext} testID="feedback-reveal-next" style={styles.primaryAction} /> :
        <ActionButton label="연습 대본 보기" icon="arrow-right" variant="primary" busy={busy}
          onPress={onFinish} testID="feedback-reveal-finish" style={styles.primaryAction} />}
    </View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: space.sm,
    right: space.sm,
    bottom: space.sm,
    zIndex: 3,
    elevation: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 7 },
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: space.lg,
    gap: space.sm,
    overflow: 'hidden',
  },
  header: {
    gap: 3,
  },
  coachingContent: {
    flex: 1,
    minHeight: 0,
    gap: space.sm,
  },
  progress: {
    ...type.caption,
    color: colors.muted,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  title: {
    ...type.subheading,
    color: colors.ink,
  },
  bodyScroll: {
    flex: 1,
    minHeight: 0,
  },
  body: {
    paddingBottom: space.xs,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineSubtle,
    paddingTop: space.sm,
  },
  actionPlaceholder: {
    minWidth: 72,
  },
  primaryAction: {
    minHeight: 44,
    flexShrink: 1,
  },
});
