import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnswerGenerationOutput } from '../../ai/contracts';
import { IDatabase } from '../../data/databaseInterface';
import {
  completeFeedbackReveal,
  FeedbackRevealAnswerData,
  getFeedbackRevealAnswerData,
  getFeedbackRevealState,
  PendingFeedbackRevealAnswer,
  saveFeedbackRevealProgress,
  startFeedbackReveal,
} from '../../services/feedbackRevealService';
import { colors, radius, space, type } from '../../ui/theme';
import { AtomicFeedbackItem, normalizeFeedbackToAtomicItems } from '../notes/atomicFeedback';
import { orderFeedbackForReveal } from '../notes/feedbackRevealAnchors';
import { FloatingCoachingCard } from '../notes/FloatingCoachingCard';
import { speakingRevealModalLayout } from '../notes/feedbackRevealLayout';
import { TranscriptStage } from '../notes/TranscriptStage';

type RevealPhase = 'loading' | 'transcript' | 'feedback' | 'finishing' | 'error';

const EMPTY_FEEDBACK_FALLBACK: AtomicFeedbackItem = {
  key: 'feedback-safe-empty-fallback',
  category: 'NEXT_PRACTICE',
  title: '답변을 확인했어요',
  explanation: '연습 대본에서 더 자연스럽게 다듬어 볼게요.',
  displayOrder: 0,
};

function parseAnswer(json: string): AnswerGenerationOutput | null {
  try { return JSON.parse(json) as AnswerGenerationOutput; } catch { return null; }
}

function animateTo(value: Animated.Value, toValue: number, duration: number) {
  return new Promise<void>(resolve => {
    Animated.timing(value, { toValue, duration, useNativeDriver: true }).start(() => resolve());
  });
}

export function SpeakingFeedbackRevealModal({ db, userId, pending, onCompleted }: {
  db: IDatabase;
  userId: string;
  pending: PendingFeedbackRevealAnswer;
  onCompleted: (noteId: string, recordId: string) => void;
}) {
  const [data, setData] = useState<FeedbackRevealAnswerData | null>(null);
  const [phase, setPhase] = useState<RevealPhase>('loading');
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(true);
  const [highlightVisible, setHighlightVisible] = useState(false);
  const [cardHeight, setCardHeight] = useState(0);
  const [cardAnchorTop, setCardAnchorTop] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const entranceStarted = useRef(false);
  const onCompletedRef = useRef(onCompleted);
  const transcriptAnim = useRef(new Animated.Value(0)).current;
  const cardAnim = useRef(new Animated.Value(0)).current;
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const layout = speakingRevealModalLayout(width, height, fontScale, insets.top, insets.bottom);

  const answer = useMemo(() => data ? parseAnswer(data.answerGenerationJson) : null, [data]);
  const items = useMemo(() => {
    const normalized = normalizeFeedbackToAtomicItems(answer);
    return orderFeedbackForReveal(
      normalized.length ? normalized : [EMPTY_FEEDBACK_FALLBACK],
      data?.transcript || '',
    );
  }, [answer, data?.transcript]);
  const currentReveal = items[index];
  const current = currentReveal?.item;
  const match = currentReveal?.match || null;

  useEffect(() => { onCompletedRef.current = onCompleted; }, [onCompleted]);

  useEffect(() => {
    let mounted = true;
    void Promise.all([
      getFeedbackRevealAnswerData(db, userId, pending.recordId),
      getFeedbackRevealState(db, pending.recordId),
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
    ]).then(([record, reveal, reduceMotion]) => {
      if (!mounted) return;
      if (!record || record.noteId !== pending.noteId || !reveal) { setPhase('error'); setBusy(false); return; }
      if (reveal.feedback_reveal_completed_at) { onCompletedRef.current(record.noteId, record.recordId); return; }
      const restoredAnswer = parseAnswer(record.answerGenerationJson);
      const restored = normalizeFeedbackToAtomicItems(restoredAnswer);
      const restoredCount = orderFeedbackForReveal(
        restored.length ? restored : [EMPTY_FEEDBACK_FALLBACK],
        record.transcript,
      ).length;
      setData(record);
      setIndex(Math.min(Math.max(0, reveal.progress_index), restoredCount - 1));
      setReducedMotion(reduceMotion);
      setPhase('transcript');
    }).catch(() => { if (mounted) { setPhase('error'); setBusy(false); } });
    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReducedMotion);
    return () => { mounted = false; subscription?.remove(); };
  }, [db, pending.noteId, pending.recordId, userId]);

  useEffect(() => {
    if (!data || reducedMotion === null || phase !== 'transcript' || entranceStarted.current) return;
    entranceStarted.current = true;
    let cancelled = false;
    void (async () => {
      transcriptAnim.setValue(0);
      await animateTo(transcriptAnim, 1, reducedMotion ? 80 : 210);
      if (!reducedMotion) await new Promise(resolve => setTimeout(resolve, 140));
      await startFeedbackReveal(db, data.recordId);
      if (!cancelled) setPhase('feedback');
    })().catch(() => { if (!cancelled) { setPhase('error'); setBusy(false); } });
    return () => { cancelled = true; };
  }, [data, db, phase, reducedMotion, transcriptAnim]);

  useEffect(() => {
    if (phase !== 'feedback' || reducedMotion === null || !current || !currentReveal) return;
    cardAnim.stopAnimation();
    const sourceAnchored = currentReveal.anchorMode === 'SOURCE_ANCHORED' && Boolean(match);
    setHighlightVisible(sourceAnchored);
    cardAnim.setValue(0);
    const timer = setTimeout(() => {
      if (reducedMotion) { cardAnim.setValue(1); setBusy(false); return; }
      Animated.sequence([
        Animated.timing(cardAnim, { toValue: 0.72, duration: 130, useNativeDriver: true }),
        Animated.timing(cardAnim, { toValue: 1, duration: 70, useNativeDriver: true }),
      ]).start(() => setBusy(false));
    }, reducedMotion ? 0 : sourceAnchored ? 150 : 70);
    return () => clearTimeout(timer);
  }, [cardAnim, current?.key, currentReveal, index, match, phase, reducedMotion]);

  const exitCurrentCard = () => new Promise<void>(resolve => {
    if (reducedMotion) { cardAnim.setValue(0); resolve(); return; }
    Animated.timing(cardAnim, { toValue: 0, duration: 90, useNativeDriver: true }).start(() => resolve());
  });

  const moveTo = async (nextIndex: number) => {
    if (!data || busy || nextIndex < 0 || nextIndex >= items.length) return;
    setBusy(true);
    try {
      await exitCurrentCard();
      setHighlightVisible(false);
      await saveFeedbackRevealProgress(db, data.recordId, nextIndex);
      setCardAnchorTop(null);
      setCardHeight(0);
      setIndex(nextIndex);
    } catch {
      cardAnim.setValue(1);
      setHighlightVisible(currentReveal?.anchorMode === 'SOURCE_ANCHORED' && Boolean(match));
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!data || busy) return;
    setBusy(true);
    try {
      await exitCurrentCard();
      setHighlightVisible(false);
      await completeFeedbackReveal(db, data.recordId, Math.max(0, items.length - 1));
      setPhase('finishing');
      await animateTo(transcriptAnim, 0, reducedMotion ? 60 : 140);
      onCompletedRef.current(data.noteId, data.recordId);
    } catch {
      setPhase('feedback');
      transcriptAnim.setValue(1);
      cardAnim.setValue(1);
      setHighlightVisible(currentReveal?.anchorMode === 'SOURCE_ANCHORED' && Boolean(match));
      setBusy(false);
    }
  };

  const handleBack = () => {
    if (phase === 'feedback' && index > 0 && !busy) void moveTo(index - 1);
  };

  const effectiveCardHeight = Math.min(layout.cardMaxHeight, Math.max(184, cardHeight || layout.cardMaxHeight));
  const reservedBottom = effectiveCardHeight + space.md;

  return <Modal
    visible
    transparent
    animationType="none"
    statusBarTranslucent
    navigationBarTranslucent
    onRequestClose={handleBack}
  >
    <View
      style={[styles.overlay, { paddingTop: layout.overlayTopPadding, paddingBottom: layout.overlayBottomPadding,
        paddingHorizontal: layout.horizontalMargin }]}
      accessibilityViewIsModal
      testID="speaking-feedback-reveal-modal"
    >
      <Animated.View
        style={[styles.transcriptPopup, { width: layout.modalWidth, height: layout.modalHeight,
          opacity: phase === 'loading' || phase === 'error' ? 1 : transcriptAnim,
          transform: [{ scale: reducedMotion ? 1 : transcriptAnim.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] }) }] }]}
        testID="speaking-transcript-popup"
      >
        {data ? <>
          <TranscriptStage
            transcript={data.transcript}
            match={match}
            highlightVisible={phase === 'feedback' && highlightVisible}
            activationKey={current?.key || 'empty'}
            reducedMotion={Boolean(reducedMotion)}
            bottomPadding={layout.transcriptBottomPadding}
            reservedBottom={reservedBottom}
            anchorMode={currentReveal?.anchorMode || 'SAFE_FLOATING_FALLBACK'}
            cardHeight={effectiveCardHeight}
            onAnchorTopChange={setCardAnchorTop}
          />
          {phase === 'feedback' ? <>
            <FloatingCoachingCard
              item={current}
              index={index}
              total={items.length}
              hasMatchedSource={Boolean(match)}
              animatedValue={cardAnim}
              anchorTop={cardAnchorTop ?? space.xxl}
              anchorMode={currentReveal.anchorMode}
              maxHeight={layout.cardMaxHeight}
              busy={busy}
              onPrevious={() => void moveTo(index - 1)}
              onAdvance={() => index < items.length - 1 ? void moveTo(index + 1) : void finish()}
              onHeight={setCardHeight}
            />
          </> : null}
        </> : phase === 'error' ? <View style={styles.center} accessibilityRole="alert">
          <Text style={styles.errorTitle}>피드백을 불러오지 못했어요</Text>
          <Text style={styles.errorBody}>앱을 다시 열면 저장된 지점부터 이어서 볼 수 있어요.</Text>
        </View> : <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.loadingText}>말한 내용을 불러오고 있어요...</Text>
        </View>}
      </Animated.View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,20,20,0.18)',
  },
  transcriptPopup: {
    position: 'relative',
    maxWidth: 620,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    elevation: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    overflow: 'hidden',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.xl,
  },
  loadingText: { ...type.body, color: colors.muted, textAlign: 'center' },
  errorTitle: { ...type.heading, color: colors.ink, textAlign: 'center' },
  errorBody: { ...type.body, color: colors.muted, textAlign: 'center' },
});
