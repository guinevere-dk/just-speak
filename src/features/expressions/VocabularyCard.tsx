import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { VocabularyItem } from '../../data/answerLearning';
import { emptyVocabularyProgress, VocabularyProgress, VocabularyRating } from '../../data/vocabularyStudy';
import { ActionButton } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';

export type VocabularyDirection = 'english' | 'korean';
export function vocabularyFace(item: VocabularyItem, topic: string, direction: VocabularyDirection, answer: boolean) {
  const sources = item.sources.filter(source => topic === 'all' || source.topic === topic);
  const source = sources.find(value => value.example) ?? sources[0];
  const english = (direction === 'english') !== answer;
  return { english, title: english ? item.expression : item.meaning,
    example: english ? source?.example : source?.exampleKo };
}

export function VocabularyCounts({ progress = emptyVocabularyProgress() }: { progress?: VocabularyProgress }) {
  return <View style={styles.counts} accessibilityLabel={`쉽네 ${progress.easy}회, 어렵네 ${progress.hard}회`}>
    <Text style={styles.countText}>쉽네 {progress.easy}회</Text>
    <Text style={styles.countText}>어렵네 {progress.hard}회</Text>
  </View>;
}

/** Independent cards lift upwards inside their viewport, without a binding or pivot. */
export function VocabularyCard({ item, progress, topic, direction, compact = false, exposureId, onRate, onNext, onShowMastered }: {
  item: VocabularyItem | null; progress?: VocabularyProgress; topic: string; direction: VocabularyDirection;
  compact?: boolean; exposureId: string; onRate: (rating: VocabularyRating) => Promise<void>; onNext: () => void; onShowMastered: () => void;
}) {
  const [answer, setAnswer] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const [reduced, setReduced] = useState(true), [outgoing, setOutgoing] = useState<React.ReactNode>(null);
  const [pageHeight, setPageHeight] = useState(300), [wordsHeight, setWordsHeight] = useState(0);
  const [fitStep, setFitStep] = useState(0);
  const [measured, setMeasured] = useState<{ key: string; title?: number; example?: number }>({ key: '' });
  const { width, height, fontScale } = useWindowDimensions();
  const wordScroll = useRef<ScrollView>(null);
  const turn = useRef(new Animated.Value(0)).current;
  const curl = useRef(new Animated.Value(0)).current;
  const locked = useRef(false), alive = useRef(true), pendingRating = useRef<VocabularyRating | null>(null);
  const generation = useRef(0);
  const turnAnimation = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    alive.current = true;
    let hint: Animated.CompositeAnimation | undefined;
    const update = (value: boolean) => {
      if (!alive.current) return;
      setReduced(value);
      if (value) { hint?.stop(); curl.setValue(0); turnAnimation.current?.stop(); }
    };
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (!alive.current) return;
      update(value);
      if (!value) {
        hint = Animated.sequence([0, 1].flatMap(() => [
          Animated.timing(curl, { toValue: 1, duration: 380, useNativeDriver: true }),
          Animated.timing(curl, { toValue: 0, duration: 420, useNativeDriver: true }),
        ]));
        hint.start();
      }
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => { alive.current = false; generation.current++; subscription.remove(); hint?.stop(); turnAnimation.current?.stop(); curl.stopAnimation(); };
  }, [curl]);

  useEffect(() => {
    generation.current++;
    setAnswer(false); setError(false); pendingRating.current = null;
  }, [exposureId, direction, topic]);

  const face = item ? vocabularyFace(item, topic, direction, answer) : null;
  useEffect(() => {
    setFitStep(0);
    wordScroll.current?.scrollTo({ y: 0, animated: false });
  }, [exposureId, answer, width, height, fontScale, wordsHeight]);
  // Text measurements survive height-only viewport changes; native text layout may not fire again.
  const measureKey = JSON.stringify([exposureId, answer, face?.title, face?.example, width, fontScale, fitStep]);
  const hasExample = !!face?.example || !item;
  const textHeight = measured.key === measureKey && measured.title !== undefined && (!hasExample || measured.example !== undefined)
    ? measured.title + (hasExample ? measured.example! + 8 : 0) : 0;
  const overflow = wordsHeight > 0 && textHeight > wordsHeight - 8;
  useEffect(() => {
    if (overflow && fitStep < 4) setFitStep(value => value + 1);
  }, [overflow, fitStep, measureKey]);
  const recordHeight = (part: 'title' | 'example', lines: readonly { height: number }[]) => {
    const size = Math.ceil(lines.reduce((sum, line) => sum + line.height, 0));
    setMeasured(previous => previous.key === measureKey && previous[part] === size ? previous
      : { ...(previous.key === measureKey ? previous : { key: measureKey }), [part]: size });
  };
  // Preserve system font scaling; exceptionally long content can scroll at the readable minimum.
  const scrollNeeded = overflow && fitStep === 4;
  const renderPage = (live: boolean) => <View style={[styles.pageContent, compact && styles.compactPage]}>
    {item ? <VocabularyCounts progress={progress} /> : null}
    <View testID={live ? 'vocabulary-word-area' : undefined} style={styles.wordArea} onLayout={live ? event => setWordsHeight(Math.round(event.nativeEvent.layout.height)) : undefined}>
      <ScrollView ref={live ? wordScroll : undefined} testID={live ? 'vocabulary-card-content' : undefined} scrollEnabled={live && scrollNeeded} showsVerticalScrollIndicator={live && scrollNeeded}
        contentContainerStyle={[styles.words, scrollNeeded && styles.overflowWords]} keyboardShouldPersistTaps="handled">
        <Text testID={live ? 'vocabulary-card-title' : undefined} onTextLayout={live ? event => recordHeight('title', event.nativeEvent.lines) : undefined}
          style={[styles.expression, { fontSize: 20 - fitStep / 2, lineHeight: 28 - fitStep / 2 }]}>{face?.title ?? '모두 외웠어요'}</Text>
        {hasExample ? <Text testID={live ? 'vocabulary-card-example' : undefined} onTextLayout={live ? event => recordHeight('example', event.nativeEvent.lines) : undefined}
          style={[styles.example, { fontSize: 15 - fitStep / 4, lineHeight: 23 - fitStep / 4 }]}>
          {face?.example ?? '외운 표현에서 다시 공부할 수 있어요.'}</Text> : null}
      </ScrollView>
    </View>
  </View>;

  const animatePage = (change: () => void) => {
    curl.stopAnimation(); curl.setValue(0);
    if (reduced) { change(); locked.current = false; setBusy(false); return; }
    setOutgoing(renderPage(false)); turn.setValue(0); change();
    turnAnimation.current = Animated.timing(turn, {
      toValue: 1, duration: 280, easing: Easing.inOut(Easing.cubic), useNativeDriver: true,
    });
    turnAnimation.current.start(() => {
      if (!alive.current) return;
      setOutgoing(null); locked.current = false; setBusy(false);
    });
  };

  const flip = () => {
    if (!item || locked.current || pendingRating.current) return;
    locked.current = true; setBusy(true);
    animatePage(() => setAnswer(value => !value));
  };
  const rate = async (rating: VocabularyRating) => {
    if (!item || !answer || locked.current || (pendingRating.current && pendingRating.current !== rating)) return;
    locked.current = true; setBusy(true); setError(false); pendingRating.current = rating;
    const token = generation.current;
    try {
      await onRate(rating);
      if (!alive.current || generation.current !== token) return;
      animatePage(() => { setAnswer(false); onNext(); });
    } catch {
      if (alive.current && generation.current === token) { setError(true); locked.current = false; setBusy(false); }
    }
  };

  return <View style={styles.book}>
    <View testID="vocabulary-card-viewport" style={styles.viewport} onLayout={event => setPageHeight(event.nativeEvent.layout.height)}>
        <Pressable testID="vocabulary-card-flip" accessibilityRole="button" disabled={busy || !item || !!pendingRating.current}
          accessibilityLabel={item ? `${answer ? '정답' : '문제'} 카드, ${face?.title}` : '모두 외웠어요'}
          accessibilityHint="두 번 탭하여 카드의 반대쪽 보기" accessibilityState={{ disabled: busy || !item || !!pendingRating.current, busy }}
          onPress={flip} style={styles.cardTouch}>
          {renderPage(true)}
          {item ? <Animated.View pointerEvents="none" style={[styles.corner, { transform: [
            { translateY: curl.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
            { rotate: curl.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-8deg'] }) },
          ] }]} /> : null}
        </Pressable>
      {outgoing ? <Animated.View testID="vocabulary-turning-card" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[styles.turningPage, {
          transform: [{ perspective: 1000 },
            { translateY: turn.interpolate({ inputRange: [0, 1], outputRange: [0, -pageHeight * 1.12] }) },
            { rotateX: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '24deg'] }) }],
          opacity: turn.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }),
        }]}>{outgoing}</Animated.View> : null}
    </View>
    <View style={[styles.actionDock, { minHeight: Math.max(50, Math.ceil(22 * (fontScale ?? 1)) + 24) }]} testID="vocabulary-action-dock">
    {answer && item ? <View style={styles.actions} testID="vocabulary-rating-actions">
      <ActionButton testID="vocabulary-rate-hard" label="어렵네" variant="secondary" disabled={busy || (error && pendingRating.current !== 'hard')}
        onPress={() => void rate('hard')} style={styles.action} />
      <ActionButton testID="vocabulary-rate-easy" label="쉽네" disabled={busy || (error && pendingRating.current !== 'easy')}
        onPress={() => void rate('easy')} style={styles.action} />
    </View> : !item ? <ActionButton label="외운 표현 보기" variant="secondary" onPress={onShowMastered} /> : null}
    </View>
    {error ? <View style={styles.error} accessibilityLiveRegion="polite">
      <Text style={styles.errorText}>평가를 저장하지 못했어요. 같은 버튼으로 다시 시도해 주세요.</Text>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  book: { flex: 1, minHeight: 0, width: '100%', maxWidth: 440, alignSelf: 'center', gap: space.sm },
  viewport: { width: '100%', aspectRatio: 2, maxHeight: 220, flexShrink: 1, minHeight: 0, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.surface },
  turningPage: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.surface, backfaceVisibility: 'hidden' },
  cardTouch: { flex: 1, minHeight: 0, borderRadius: radius.lg, overflow: 'hidden' },
  pageContent: { flex: 1, minHeight: 0, padding: 10, paddingBottom: 14, gap: 6 },
  compactPage: { padding: 8, paddingBottom: 12, gap: 6 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: 2 },
  countText: { ...type.caption, color: colors.muted },
  wordArea: { flex: 1, minHeight: 0 },
  words: { flexGrow: 1, justifyContent: 'center', paddingVertical: 4, gap: 8 },
  overflowWords: { justifyContent: 'flex-start' },
  expression: { fontWeight: '700', color: colors.ink, textAlign: 'center' },
  example: { color: colors.inkSubtle, textAlign: 'center' },
  corner: { position: 'absolute', bottom: -1, right: -1, width: 0, height: 0,
    borderTopWidth: 16, borderRightWidth: 16, borderTopColor: '#E4EBE6', borderRightColor: colors.canvas },
  actionDock: { minHeight: 50 },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1, minWidth: 0 },
  error: { padding: space.sm }, errorText: { ...type.small, color: colors.danger },
});
