import {FeedbackBugReport} from './FeedbackBugReport';
import {AiResultSafety} from '../notes/AiResultSafety';
import type {AiReporter} from '../../config/aiSafety';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnswerGenerationOutput } from '../../ai/contracts';
import { IDatabase } from '../../data/databaseInterface';
import {
  completeFeedbackReveal,
  FeedbackRevealAnswerData,
  getFeedbackRevealAnswerData,
  getFeedbackRevealState,
  PendingFeedbackRevealAnswer,
  resolveFeedbackRevealPhase,
  saveFeedbackRevealProgress,
  startFeedbackReveal,
} from '../../services/feedbackRevealService';
import { ActionButton } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { AtomicFeedbackItem, normalizeFeedbackToAtomicItems } from '../notes/atomicFeedback';
import { orderFeedbackForReveal } from '../notes/feedbackRevealAnchors';
import { FloatingCoachingCard } from '../notes/FloatingCoachingCard';
import { speakingRevealModalLayout } from '../notes/feedbackRevealLayout';
import { TranscriptStage } from '../notes/TranscriptStage';
import { LevelUpSuggestionBanner, RecordingFacts } from '../goals/PracticeGoalLabel';
import { parseOpicAssessment } from '../../domain/opicAssessment';
import { OpicGradeBadge } from '../notes/OpicAssessmentCard';

type RevealPhase = 'loading' | 'coaching' | 'finishing' | 'error';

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

export function SpeakingFeedbackRevealModal({ reporter,db, userId, pending, onCompleted, onDefer, allowReplay = false }: {
  reporter?:AiReporter;db: IDatabase;
  userId: string;
  pending: PendingFeedbackRevealAnswer;
  onCompleted: (noteId: string, recordId: string) => void;
  onDefer?: () => void;
  allowReplay?: boolean;
}) {
  const [data, setData] = useState<FeedbackRevealAnswerData | null>(null);
  const [displayFailureCode,setDisplayFailureCode]=useState('LOCAL_RESULT_READ_FAILED');
  const [phase, setPhase] = useState<RevealPhase>('loading');
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(true);
  const [highlightVisible, setHighlightVisible] = useState(false);
  const [cardHeight, setCardHeight] = useState(0);
  const [cardAnchorTop, setCardAnchorTop] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const [transcriptReady, setTranscriptReady] = useState(false);
  const entranceStarted = useRef(false);
  const alreadyCompleted = useRef(false);
  const actionScope=useRef({epoch:0,active:false,locked:false});
  const onCompletedRef = useRef(onCompleted);
  const transcriptAnim = useRef(new Animated.Value(0)).current;
  const cardAnim = useRef(new Animated.Value(0)).current;
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const layout = speakingRevealModalLayout(width, height, fontScale, insets.top, insets.bottom);

  const answer = useMemo(() => data ? parseAnswer(data.answerGenerationJson) : null, [data]);
  const assessment = useMemo(() => parseOpicAssessment(answer?.assessment), [answer]);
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
    actionScope.current={epoch:actionScope.current.epoch+1,active:true,locked:false};
    setDisplayFailureCode('LOCAL_RESULT_READ_FAILED');
    setData(null);setPhase('loading');setBusy(true);setReducedMotion(null);
    setTranscriptReady(false);entranceStarted.current=false;transcriptAnim.setValue(0);
    void Promise.all([
      getFeedbackRevealAnswerData(db, userId, pending.recordId),
      getFeedbackRevealState(db, pending.recordId),
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
    ]).then(async ([record, reveal, reduceMotion]) => {
      if (!mounted) return;
      if (!record || record.noteId !== pending.noteId || !reveal) { setPhase('error'); setBusy(false); return; }
      const restoredPhase = resolveFeedbackRevealPhase(reveal);
      if (restoredPhase === 'COMPLETE' && !allowReplay) { onCompletedRef.current(record.noteId, record.recordId); return; }
      alreadyCompleted.current = restoredPhase === 'COMPLETE';
      const restoredAnswer = parseAnswer(record.answerGenerationJson);
      const restored = normalizeFeedbackToAtomicItems(restoredAnswer);
      const restoredCount = orderFeedbackForReveal(
        restored.length ? restored : [EMPTY_FEEDBACK_FALLBACK],
        record.transcript,
      ).length;
      // Start the saved feedback pass on open, without another CTA or AI call.
      if(restoredPhase!=='COACHING'&&restoredPhase!=='COMPLETE')await startFeedbackReveal(db, record.recordId);
      if(!mounted)return;
      setData(record);
      setIndex(restoredPhase === 'COMPLETE' ? 0 : Math.min(Math.max(0, reveal.progress_index), restoredCount - 1));
      setReducedMotion(reduceMotion);
      setPhase('coaching');
    }).catch(() => { if (mounted) { setPhase('error'); setBusy(false); } });
    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReducedMotion);
    return () => { mounted = false; actionScope.current.active=false; actionScope.current.epoch++; subscription?.remove(); };
  }, [db, pending.noteId, pending.recordId, userId,transcriptAnim]);

  useEffect(() => {
    if (!data || reducedMotion === null || phase !== 'coaching' || entranceStarted.current) return;
    entranceStarted.current = true;
    let cancelled = false;
    void (async () => {
      transcriptAnim.setValue(0);
      await animateTo(transcriptAnim, 1, reducedMotion ? 80 : 210);
      if (!cancelled) {
        setTranscriptReady(true);
      }
    })().catch(() => { if (!cancelled) { setPhase('error'); setBusy(false); } });
    return () => { cancelled = true; };
  }, [data, phase, reducedMotion, transcriptAnim]);

  useEffect(() => {
    if (phase !== 'coaching' || !transcriptReady || reducedMotion === null || !current || !currentReveal) return;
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
  }, [cardAnim, current?.key, currentReveal, index, match, phase, reducedMotion, transcriptReady]);

  const exitCurrentCard = () => new Promise<void>(resolve => {
    if (reducedMotion) { cardAnim.setValue(0); resolve(); return; }
    Animated.timing(cardAnim, { toValue: 0, duration: 90, useNativeDriver: true }).start(() => resolve());
  });

  const moveTo = async (nextIndex: number) => {
    if (!data || busy || actionScope.current.locked || !actionScope.current.active || nextIndex < 0 || nextIndex >= items.length) return;
    const ticket=actionScope.current.epoch;actionScope.current.locked=true;setBusy(true);
    try {
      await exitCurrentCard();
      if(!actionScope.current.active||ticket!==actionScope.current.epoch)return;
      setHighlightVisible(false);
      if(!actionScope.current.active||ticket!==actionScope.current.epoch)return;
      if(!alreadyCompleted.current)await saveFeedbackRevealProgress(db, data.recordId, nextIndex);
      if(!actionScope.current.active||ticket!==actionScope.current.epoch)return;
      setCardAnchorTop(null);
      setCardHeight(0);
      setIndex(nextIndex);
    } catch {
      if(actionScope.current.active&&ticket===actionScope.current.epoch){setDisplayFailureCode('LOCAL_PROGRESS_SAVE_FAILED');setPhase('error');setBusy(false);}
    } finally {if(ticket===actionScope.current.epoch)actionScope.current.locked=false;}
  };

  const finish = async () => {
    if (!data || busy || actionScope.current.locked || !actionScope.current.active) return;
    const ticket=actionScope.current.epoch;actionScope.current.locked=true;setBusy(true);
    try {
      await exitCurrentCard();
      if(!actionScope.current.active||ticket!==actionScope.current.epoch)return;
      setHighlightVisible(false);
      if(!actionScope.current.active||ticket!==actionScope.current.epoch)return;
      if(!alreadyCompleted.current)await completeFeedbackReveal(db, data.recordId, Math.max(0, items.length - 1));
      if(!actionScope.current.active||ticket!==actionScope.current.epoch)return;
      setPhase('finishing');
      await animateTo(transcriptAnim, 0, reducedMotion ? 60 : 140);
      if(actionScope.current.active&&ticket===actionScope.current.epoch)onCompletedRef.current(data.noteId, data.recordId);
    } catch {
      if(!actionScope.current.active||ticket!==actionScope.current.epoch)return;
      setDisplayFailureCode('LOCAL_PROGRESS_SAVE_FAILED');
      setPhase('error');
      transcriptAnim.setValue(1);
      cardAnim.setValue(1);
      setHighlightVisible(currentReveal?.anchorMode === 'SOURCE_ANCHORED' && Boolean(match));
      setBusy(false);
    } finally {if(ticket===actionScope.current.epoch)actionScope.current.locked=false;}
  };

  const handleBack = () => {
    if(phase==='error'&&!busy){onDefer?.();return;}
    if (phase === 'coaching' && index > 0 && !busy) void moveTo(index - 1);
  };

  const effectiveCardHeight = Math.min(layout.cardMaxHeight, Math.max(184, cardHeight || layout.cardMaxHeight));
  const footerHeight = fontScale >= 1.3 ? 72 : 52;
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
        style={[styles.transcriptPopup, { width: layout.modalWidth, height: phase==='error'&&fontScale<1.3?Math.min(layout.modalHeight,400):layout.modalHeight,
          opacity: phase === 'loading' || phase === 'error' ? 1 : transcriptAnim,
          transform: [{ scale: reducedMotion ? 1 : transcriptAnim.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] }) }] }]}
        testID="speaking-transcript-popup"
      >
        {data && phase!=='error' ? <>
          <View style={{paddingHorizontal:16,gap:6}}>
            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}>
              <View style={{flex:1}}><RecordingFacts durationMs={data.durationMs} transcript={data.transcript} goal={data.practiceGoal}/></View>
              {assessment ? <OpicGradeBadge grade={assessment.estimatedGrade} compact testID="feedback-reveal-grade-badge" /> : null}
            </View>
            {phase==='coaching'?<LevelUpSuggestionBanner db={db} userId={userId} refreshKey={pending.recordId} compact />:null}
          </View>
          <TranscriptStage
            transcript={data.transcript}
            match={phase === 'coaching' ? match : null}
            highlightVisible={phase === 'coaching' && highlightVisible}
            activationKey={current?.key || 'empty'}
            reducedMotion={Boolean(reducedMotion)}
            bottomPadding={layout.transcriptBottomPadding}
            plain footerInset={footerHeight}
            reservedBottom={reservedBottom}
            anchorMode={phase === 'coaching' ? currentReveal?.anchorMode || 'SAFE_FLOATING_FALLBACK' : 'SAFE_FLOATING_FALLBACK'}
            cardHeight={phase === 'coaching' ? effectiveCardHeight : 0}
            onAnchorTopChange={setCardAnchorTop}
          />
          {phase === 'coaching' ? <>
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
              compact={fontScale>=1.3&&layout.modalHeight<560}
              onPrevious={() => void moveTo(index - 1)}
              onAdvance={() => index < items.length - 1 ? void moveTo(index + 1) : void finish()}
              onHeight={setCardHeight}
            />
          </> : null}
          <View testID="feedback-result-footer" style={[styles.resultFooter,{minHeight:footerHeight}]}><AiResultSafety compact contextKey={pending.recordId} answer={answer} reporter={reporter}/></View>
        </> : phase === 'error' ? <ScrollView style={{flex:1}} contentContainerStyle={[styles.center,{flex:undefined,flexGrow:1}]} accessibilityRole="alert">
          <Text style={styles.errorTitle}>코칭을 불러오지 못했어요</Text>
          <Text style={styles.errorBody}>저장된 결과 확인 필요</Text>
          <Text testID="feedback-display-no-extra-charge" style={styles.errorBody}>새 요청·추가 차감 없음</Text>
          {onDefer?<ActionButton testID="feedback-read-defer" label="답변노트에서 확인" variant="secondary" onPress={onDefer}/>:null}
          <FeedbackBugReport reporter={reporter} screen="result-display" code={displayFailureCode} contextKey={pending.recordId}/>
        </ScrollView> : <View style={styles.center}>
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
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.06,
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
  resultFooter: {
    position: 'absolute', left: space.lg, right: space.lg, bottom: 0,
    justifyContent: 'center', backgroundColor: colors.surface,
  },
});
