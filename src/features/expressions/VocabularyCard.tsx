import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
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
  return <View style={styles.counts} accessibilityLabel={`쉽다 ${progress.easy}회, 아직 못 외웠다 ${progress.hard}회`}>
    <Text style={styles.countText}>쉽다 {progress.easy}회</Text>
    <Text style={styles.countText}>아직 못 외웠다 {progress.hard}회</Text>
  </View>;
}

/** A leaf turns about its top binding; content beneath is never mirrored. */
export function VocabularyCard({ item, progress, topic, direction, exposureId, onRate, onNext, onShowMastered }: {
  item: VocabularyItem | null; progress?: VocabularyProgress; topic: string; direction: VocabularyDirection;
  exposureId: string; onRate: (rating: VocabularyRating) => Promise<void>; onNext: () => void; onShowMastered: () => void;
}) {
  const [answer, setAnswer] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const [reduced, setReduced] = useState(true), [outgoing, setOutgoing] = useState<React.ReactNode>(null);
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
  const page = <View style={styles.pageContent}>
    {item ? <VocabularyCounts progress={progress} /> : null}
    <View style={styles.words}>
      <Text testID="vocabulary-card-title" style={styles.expression}>{face?.title ?? '모두 외웠어요'}</Text>
      {face?.example ? <Text testID="vocabulary-card-example" style={styles.example}>{face.example}</Text> : null}
      {!item ? <Text style={styles.example}>외운 표현에서 다시 공부할 수 있어요.</Text> : null}
    </View>
  </View>;

  const animatePage = (change: () => void) => {
    curl.stopAnimation(); curl.setValue(0);
    if (reduced) { change(); locked.current = false; setBusy(false); return; }
    setOutgoing(page); turn.setValue(0); change();
    turnAnimation.current = Animated.timing(turn, {
      toValue: 1, duration: 320, easing: Easing.inOut(Easing.cubic), useNativeDriver: true,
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
    <View style={styles.binding} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2, 3, 4, 5].map(index => <View key={index} style={styles.ring} />)}
    </View>
    <View style={styles.paperStack}>
      <View style={[styles.sheet, styles.backSheet]} pointerEvents="none" />
      <View style={[styles.sheet, styles.middleSheet]} pointerEvents="none" />
      <View style={styles.sheet}>
        <Pressable testID="vocabulary-card-flip" accessibilityRole="button" disabled={busy || !item || !!pendingRating.current}
          accessibilityLabel={item ? `${answer ? '정답' : '문제'} 카드, ${face?.title}` : '모두 외웠어요'}
          accessibilityHint="두 번 탭하여 카드의 반대쪽 보기" accessibilityState={{ disabled: busy || !item || !!pendingRating.current, busy }}
          onPress={flip} style={styles.cardTouch}>
          {page}
          {item ? <Animated.View pointerEvents="none" style={[styles.corner, { transform: [
            { translateY: curl.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
            { rotate: curl.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-8deg'] }) },
          ] }]} /> : null}
        </Pressable>
      </View>
      {outgoing ? <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[styles.sheet, styles.turningPage, {
          transformOrigin: 'center top',
          transform: [{ perspective: 1000 }, { rotateX: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '170deg'] }) }],
          opacity: turn.interpolate({ inputRange: [0, 0.52, 1], outputRange: [1, 1, 0] }),
        }]}>{outgoing}</Animated.View> : null}
    </View>
    {answer && item ? <View style={styles.actions} testID="vocabulary-rating-actions">
      <ActionButton testID="vocabulary-rate-hard" label="아직 못 외웠다" variant="secondary" disabled={busy || (error && pendingRating.current !== 'hard')}
        onPress={() => void rate('hard')} style={styles.action} />
      <ActionButton testID="vocabulary-rate-easy" label="이제 쉽다" disabled={busy || (error && pendingRating.current !== 'easy')}
        onPress={() => void rate('easy')} style={styles.action} />
    </View> : null}
    {error ? <View style={styles.error} accessibilityLiveRegion="polite">
      <Text style={styles.errorText}>평가를 저장하지 못했어요. 같은 버튼으로 다시 시도해 주세요.</Text>
    </View> : null}
    {!item ? <ActionButton label="외운 표현 보기" variant="secondary" onPress={onShowMastered} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  book: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: 20, gap: space.lg },
  binding: { position: 'absolute', top: 4, left: 24, right: 24, flexDirection: 'row', justifyContent: 'space-evenly', zIndex: 3 },
  ring: { width: 10, height: 28, borderWidth: 2, borderColor: '#A3ADA9', borderRadius: 6, backgroundColor: colors.canvas },
  paperStack: { marginBottom: 10 },
  sheet: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.surface },
  backSheet: { position: 'absolute', left: 9, right: 9, top: 10, bottom: -10, backgroundColor: '#EDF0ED' },
  middleSheet: { position: 'absolute', left: 4, right: 4, top: 5, bottom: -5, backgroundColor: '#F5F7F5' },
  turningPage: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backfaceVisibility: 'hidden', elevation: 3,
    shadowColor: '#172D25', shadowOpacity: 0.13, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  cardTouch: { borderRadius: radius.lg, overflow: 'hidden' },
  pageContent: { minHeight: 310, padding: space.xl, paddingTop: 28, paddingBottom: 38, gap: space.xl },
  counts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: 2 },
  countText: { ...type.caption, color: colors.muted },
  words: { flex: 1, justifyContent: 'center', paddingVertical: space.xl, gap: space.lg },
  expression: { fontSize: 26, lineHeight: 37, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  example: { ...type.body, color: colors.inkSubtle, textAlign: 'center' },
  corner: { position: 'absolute', bottom: -1, right: -1, width: 0, height: 0,
    borderTopWidth: 28, borderRightWidth: 28, borderTopColor: '#E4EBE6', borderRightColor: colors.canvas,
    shadowColor: '#183D2E', shadowOffset: { width: -2, height: -2 }, shadowOpacity: 0.12, shadowRadius: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flex: 1, minWidth: 120 },
  error: { padding: space.sm }, errorText: { ...type.small, color: colors.danger },
});
