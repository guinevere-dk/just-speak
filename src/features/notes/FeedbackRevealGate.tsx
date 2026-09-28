import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AnswerGenerationOutput } from '../../ai/contracts';
import { IDatabase } from '../../data/databaseInterface';
import { completeFeedbackReveal, getFeedbackRevealState, saveFeedbackRevealProgress, startFeedbackReveal } from '../../services/feedbackRevealService';
import { ActionButton, Icon, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { AtomicFeedbackBody } from './FeedbackContent';
import { matchTranscriptSource, normalizeFeedbackToAtomicItems } from './atomicFeedback';

type GateMode = 'loading' | 'legacy' | 'intro' | 'feedback' | 'complete';

export function FeedbackRevealGate({ db, recordId, transcript, answer, children }: React.PropsWithChildren<{
  db: IDatabase;
  recordId: string;
  transcript: string;
  answer: AnswerGenerationOutput | null;
}>) {
  const items = useMemo(() => normalizeFeedbackToAtomicItems(answer), [answer]);
  const [mode, setMode] = useState<GateMode>('loading');
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const cardAnim = useRef(new Animated.Value(1)).current;
  const transcriptScroll = useRef<ScrollView | null>(null);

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

  const current = items[index];
  const match = current ? matchTranscriptSource(transcript, current.sourceQuote) : null;

  useEffect(() => {
    if (mode !== 'feedback') return;
    if (reducedMotion === null) return;
    cardAnim.stopAnimation();
    if (match && transcript.length > 0) {
      const ratio = match.start / transcript.length;
      transcriptScroll.current?.scrollTo({ y: Math.max(0, ratio * 220 - 40), animated: !reducedMotion });
    }
    if (reducedMotion) { cardAnim.setValue(1); return; }
    cardAnim.setValue(0);
    Animated.timing(cardAnim, { toValue: 1, duration: 180, useNativeDriver: true }).start();
  }, [cardAnim, index, match?.start, mode, reducedMotion, transcript.length]);

  if (mode === 'loading') return <View style={styles.loading} testID="feedback-reveal-loading"><ActivityIndicator color={colors.primary} /></View>;
  if (mode === 'legacy' || mode === 'complete') return <>{children}</>;

  const begin = async () => {
    if (busy) return;
    setBusy(true);
    try { await startFeedbackReveal(db, recordId); setMode('feedback'); } finally { setBusy(false); }
  };
  const previous = async () => {
    if (busy || index <= 0) return;
    const next = index - 1; setIndex(next);
  };
  const next = async () => {
    if (busy || index >= items.length - 1) return;
    const nextIndex = index + 1;
    setBusy(true);
    try { await saveFeedbackRevealProgress(db, recordId, nextIndex); setIndex(nextIndex); } finally { setBusy(false); }
  };
  const finish = async () => {
    if (busy) return;
    setBusy(true);
    try { await completeFeedbackReveal(db, recordId, Math.max(0, items.length - 1)); setMode('complete'); } finally { setBusy(false); }
  };

  return <View style={styles.wrap} testID="mandatory-feedback-reveal">
    <View style={styles.transcriptSection}>
      <Text style={styles.eyebrow}>내가 이렇게 말했어요</Text>
      <ScrollView ref={transcriptScroll} style={styles.transcriptPanel} contentContainerStyle={styles.transcriptContent}
        nestedScrollEnabled accessibilityLabel={`내가 말한 내용. ${transcript}`}>
        <Text style={styles.transcriptText}>
          {match ? <>
            {transcript.slice(0, match.start)}
            <Text style={styles.highlight}>{transcript.slice(match.start, match.end)}</Text>
            {transcript.slice(match.end)}
          </> : transcript}
        </Text>
      </ScrollView>
    </View>

    {mode === 'intro' ? <View style={styles.introCard} testID="feedback-reveal-intro">
      <Icon name="message-circle" color={colors.ink} />
      <Text style={styles.introTitle}>말한 내용을 먼저 확인했어요</Text>
      <Text style={ui.muted}>이제 꼭 필요한 피드백을 한 가지씩 볼게요.</Text>
      <ActionButton label="피드백 보기" variant="primary" busy={busy} onPress={() => void begin()} testID="feedback-reveal-start" />
    </View> : <>
      <View style={styles.progressRow}>
        <Text style={styles.progress} testID="feedback-reveal-progress">{items.length ? index + 1 : 0} / {items.length}</Text>
      </View>
      {current ? <Animated.View testID="feedback-reveal-card" style={[styles.card, { opacity: cardAnim,
        transform: [{ translateY: cardAnim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) },
          { scale: cardAnim.interpolate({ inputRange: [0, 1], outputRange: [0.99, 1] }) }] }] }>
        <Text style={styles.cardTitle}>{current.title}</Text>
        <AtomicFeedbackBody item={current} />
      </Animated.View> : <View style={styles.card}><Text style={ui.muted}>표시할 피드백이 없어요.</Text></View>}
      <View style={styles.actions}>
        {index > 0 ? <ActionButton label="이전" icon="chevron-left" variant="secondary" disabled={busy}
          onPress={() => void previous()} testID="feedback-reveal-prev" /> : <View />}
        {index < items.length - 1 ? <ActionButton label="다음" icon="chevron-right" variant="primary" busy={busy}
          onPress={() => void next()} testID="feedback-reveal-next" /> : <ActionButton label="연습 대본 보기" icon="arrow-right"
          variant="primary" busy={busy} onPress={() => void finish()} testID="feedback-reveal-finish" />}
      </View>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  loading: { minHeight: 220, alignItems: 'center', justifyContent: 'center' },
  wrap: { gap: space.lg, paddingBottom: space.xl },
  transcriptSection: { gap: space.sm },
  eyebrow: { ...type.heading, fontSize: 16, color: colors.ink },
  transcriptPanel: { maxHeight: 260, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.surface },
  transcriptContent: { padding: space.lg },
  transcriptText: { ...type.body, color: colors.ink, lineHeight: 27 },
  highlight: { backgroundColor: colors.soft, textDecorationLine: 'underline', textDecorationColor: colors.muted },
  introCard: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: space.lg, gap: space.sm, backgroundColor: colors.surface },
  introTitle: { ...type.subheading, color: colors.ink },
  progressRow: { alignItems: 'center' },
  progress: { ...type.small, fontWeight: '700', fontVariant: ['tabular-nums'], color: colors.ink },
  card: { minHeight: 170, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: space.lg, gap: space.md, backgroundColor: colors.surface },
  cardTitle: { ...type.subheading, color: colors.ink },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
});
