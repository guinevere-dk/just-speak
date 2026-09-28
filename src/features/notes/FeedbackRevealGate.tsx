import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { AnswerGenerationOutput } from '../../ai/contracts';
import { IDatabase } from '../../data/databaseInterface';
import { completeFeedbackReveal, getFeedbackRevealState, saveFeedbackRevealProgress, startFeedbackReveal } from '../../services/feedbackRevealService';
import { ActionButton, Icon, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { matchTranscriptSource, normalizeFeedbackToAtomicItems } from './atomicFeedback';
import { FloatingCoachingCard } from './FloatingCoachingCard';
import { revealStageLayout } from './feedbackRevealLayout';
import { TranscriptStage } from './TranscriptStage';

type GateMode = 'loading' | 'legacy' | 'intro' | 'feedback' | 'complete';

export function FeedbackRevealGate({ db, recordId, transcript, answer, onRevealFocus, children }: React.PropsWithChildren<{
  db: IDatabase;
  recordId: string;
  transcript: string;
  answer: AnswerGenerationOutput | null;
  /** Brings the persistent stage into the parent viewport once, never per card. */
  onRevealFocus?: (contentOffsetY: number, animated: boolean) => void;
}>) {
  const items = useMemo(() => normalizeFeedbackToAtomicItems(answer), [answer]);
  const [mode, setMode] = useState<GateMode>('loading');
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [highlightVisible, setHighlightVisible] = useState(false);
  const [cardHeight, setCardHeight] = useState(0);
  const [stageY, setStageY] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const stageFocused = useRef(false);
  const cardAnim = useRef(new Animated.Value(1)).current;
  const { height, fontScale } = useWindowDimensions();
  const layout = revealStageLayout(height, fontScale);

  useEffect(() => {
    let mounted = true;
    void getFeedbackRevealState(db, recordId).then(state => {
      if (!mounted) return;
      if (!state) setMode('legacy');
      else if (state.feedback_reveal_completed_at) setMode('complete');
      else {
        setIndex(Math.min(Math.max(0, state.progress_index), Math.max(0, items.length - 1)));
        setMode(state.feedback_reveal_started_at ? 'feedback' : 'intro');
      }
    }).catch(() => { if (mounted) setMode('legacy'); });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReducedMotion);
    return () => { mounted = false; subscription?.remove(); };
  }, [db, recordId, items.length]);

  useEffect(() => {
    if (stageFocused.current || stageY === null || reducedMotion === null || (mode !== 'intro' && mode !== 'feedback')) return;
    stageFocused.current = true;
    onRevealFocus?.(Math.max(0, stageY - space.sm), !reducedMotion);
  }, [mode, onRevealFocus, reducedMotion, stageY]);

  const current = items[index];
  const match = current ? matchTranscriptSource(transcript, current.sourceQuote) : null;

  useEffect(() => {
    if (mode !== 'feedback' || reducedMotion === null || !current) return;
    cardAnim.stopAnimation();
    setHighlightVisible(true);
    if (reducedMotion) {
      cardAnim.setValue(1);
      setBusy(false);
      return;
    }
    cardAnim.setValue(0);
    Animated.sequence([
      Animated.delay(70),
      Animated.timing(cardAnim, { toValue: 0.72, duration: 130, useNativeDriver: true }),
      Animated.timing(cardAnim, { toValue: 1, duration: 70, useNativeDriver: true }),
    ]).start(() => setBusy(false));
  }, [cardAnim, current?.key, index, mode, reducedMotion]);

  if (mode === 'loading') return <View style={styles.loading} testID="feedback-reveal-loading"><ActivityIndicator color={colors.primary} /></View>;
  if (mode === 'legacy' || mode === 'complete') return <>{children}</>;

  const begin = async () => {
    if (busy || !items.length) return;
    setBusy(true);
    try { await startFeedbackReveal(db, recordId); setMode('feedback'); }
    catch { setBusy(false); }
  };

  const exitCurrentCard = () => new Promise<void>(resolve => {
    if (reducedMotion) { cardAnim.setValue(0); resolve(); return; }
    Animated.timing(cardAnim, { toValue: 0, duration: 90, useNativeDriver: true }).start(() => resolve());
  });

  const moveTo = async (nextIndex: number, persist: boolean) => {
    if (busy || nextIndex < 0 || nextIndex >= items.length) return;
    setBusy(true);
    try {
      await exitCurrentCard();
      setHighlightVisible(false);
      if (persist) await saveFeedbackRevealProgress(db, recordId, nextIndex);
      setIndex(nextIndex);
    } catch {
      cardAnim.setValue(1);
      setHighlightVisible(true);
      setBusy(false);
    }
  };

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await exitCurrentCard();
      setHighlightVisible(false);
      await completeFeedbackReveal(db, recordId, Math.max(0, items.length - 1));
      setMode('complete');
    } catch {
      cardAnim.setValue(1);
      setHighlightVisible(true);
      setBusy(false);
    }
  };

  const reservedBottom = mode === 'feedback'
    ? Math.min(layout.cardMaxHeight, Math.max(190, cardHeight || Math.round(layout.cardMaxHeight * 0.82))) + space.lg
    : 190;

  return <View style={[styles.revealStage, { height: layout.stageHeight }]} testID="mandatory-feedback-reveal"
    onLayout={event => setStageY(event.nativeEvent.layout.y)}>
    <TranscriptStage
      transcript={transcript}
      match={match}
      highlightVisible={mode === 'feedback' && highlightVisible}
      activationKey={current?.key || 'intro'}
      reducedMotion={Boolean(reducedMotion)}
      bottomPadding={mode === 'feedback' ? layout.transcriptBottomPadding : 220}
      reservedBottom={reservedBottom}
    />

    {mode === 'intro' ? <View style={styles.introCard} testID="feedback-reveal-intro">
      <Icon name="message-circle" color={colors.ink} />
      <Text style={styles.introTitle}>말한 내용을 먼저 확인했어요</Text>
      <Text style={ui.muted}>이제 꼭 필요한 피드백을 한 가지씩 볼게요.</Text>
      <ActionButton label="피드백 보기" variant="primary" busy={busy} onPress={() => void begin()} testID="feedback-reveal-start" />
    </View> : null}

    {mode === 'feedback' ? <>
      <View pointerEvents="none" style={[styles.scrim, { height: reservedBottom + space.md }]} testID="feedback-reveal-soft-scrim" />
      {current ? <FloatingCoachingCard
        item={current}
        index={index}
        total={items.length}
        hasMatchedSource={Boolean(match)}
        animatedValue={cardAnim}
        maxHeight={layout.cardMaxHeight}
        busy={busy}
        onPrevious={() => void moveTo(index - 1, false)}
        onNext={() => void moveTo(index + 1, true)}
        onFinish={() => void finish()}
        onHeight={setCardHeight}
      /> : <View style={styles.emptyCard}><Text style={ui.muted}>표시할 피드백이 없어요.</Text></View>}
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  loading: { minHeight: 220, alignItems: 'center', justifyContent: 'center' },
  revealStage: { position: 'relative', width: '100%', paddingBottom: space.sm },
  introCard: {
    position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, zIndex: 2, elevation: 4,
    borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: space.lg, gap: space.sm,
    backgroundColor: colors.surface,
  },
  introTitle: { ...type.subheading, color: colors.ink },
  scrim: {
    position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 1, borderRadius: radius.lg,
    backgroundColor: 'rgba(20,20,20,0.045)',
  },
  emptyCard: {
    position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, padding: space.lg,
    borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.surface,
  },
});
