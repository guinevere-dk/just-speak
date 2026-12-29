import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Mic, Pause, Play, Square, Volume2, VolumeX } from 'lucide-react-native';
import { VocabularyItem } from '../../data/answerLearning';
import { emptyVocabularyProgress, VocabularyProgress, VocabularyRating } from '../../data/vocabularyStudy';
import { createEphemeralShadowingRecorder, EphemeralShadowingController, ShadowingState } from '../../services/ephemeralShadowingRecorder';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import { AppButton, MetaDotLine, MetaTag } from '../../components/ui';
import { colors, iconSpec, radius, shadows, spacing, typography } from '../../theme/tokens';

export type VocabularyDirection = 'english' | 'korean';

export function vocabularyFace(item: VocabularyItem, topic: string, direction: VocabularyDirection, answer: boolean) {
  const sources = item.sources.filter(source => topic === 'all' || source.topic === topic);
  const source = sources.find(value => value.example) ?? sources[0];
  const english = (direction === 'english') !== answer;
  return {
    english,
    title: english ? item.expression : item.meaning,
    example: english ? source?.example : source?.exampleKo,
  };
}

export function VocabularyCounts({ progress = emptyVocabularyProgress() }: { progress?: VocabularyProgress }) {
  if (progress.easy === 0 && progress.hard === 0) return null;
  const items: (string | false)[] = [
    progress.easy > 0 ? `쉽네 ${progress.easy}회` : false,
    progress.hard > 0 ? `어렵네 ${progress.hard}회` : false,
  ];
  return <MetaDotLine items={items} style={styles.countText} />;
}

function parseProgressRatio(progressText?: string, progressCurrent?: number, progressTotal?: number): number {
  if (typeof progressCurrent === 'number' && typeof progressTotal === 'number' && progressTotal > 0) {
    return Math.max(0, Math.min(1, progressCurrent / progressTotal));
  }
  if (progressText) {
    const match = /^(\d+)\s*\/\s*(\d+)$/.exec(progressText.trim());
    if (match) {
      const current = Number(match[1]);
      const total = Number(match[2]);
      if (total > 0) return Math.max(0, Math.min(1, current / total));
    }
  }
  return 0;
}

/** Independent cards lift upwards inside their viewport, without a binding or pivot. */
export function VocabularyCard({
  item,
  progress,
  topic,
  direction,
  active = true,
  compact = false,
  progressText,
  progressCurrent,
  progressTotal,
  showFlipHint = false,
  onFlipped,
  exposureId,
  onRate,
  onNext,
  onShowMastered,
  children,
}: {
  item: VocabularyItem | null;
  progress?: VocabularyProgress;
  topic: string;
  direction: VocabularyDirection;
  active?: boolean;
  compact?: boolean;
  progressText?: string;
  progressCurrent?: number;
  progressTotal?: number;
  showFlipHint?: boolean;
  onFlipped?: () => void;
  exposureId: string;
  onRate: (rating: VocabularyRating) => Promise<void>;
  onNext: () => void;
  onShowMastered: () => void;
  children?: React.ReactNode;
}) {
  const [answer, setAnswer] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const shadowingRef = useRef<EphemeralShadowingController | null>(null);
  if (!shadowingRef.current) shadowingRef.current = createEphemeralShadowingRecorder();
  const shadowing = shadowingRef.current;
  const [shadowState, setShadowState] = useState<ShadowingState>(() => shadowing.snapshot());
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
    const speechSub = QuestionSpeechService?.addStateListener?.(event => {
      if (alive.current && event.state !== 'speaking') setSpeaking(false);
    });
    const shadowSub = shadowing.subscribe(() => {
      if (alive.current) setShadowState(shadowing.snapshot());
    });
    const appStateSub = AppState?.addEventListener?.('change', nextState => {
      if (nextState !== 'active') {
        void QuestionSpeechService?.stopQuestionSpeech?.();
        if (alive.current) setSpeaking(false);
        void shadowing.handleBackground();
      }
    });
    return () => {
      alive.current = false; generation.current++;
      subscription.remove(); speechSub?.remove(); shadowSub(); appStateSub?.remove?.();
      hint?.stop(); turnAnimation.current?.stop(); curl.stopAnimation();
      void QuestionSpeechService?.stopQuestionSpeech?.();
      shadowing.dispose();
    };
  }, [curl, shadowing]);

  useEffect(() => {
    generation.current++;
    setAnswer(false); setError(false); setSpeaking(false); pendingRating.current = null;
    void QuestionSpeechService?.stopQuestionSpeech?.();
    void shadowing.clear();
  }, [exposureId, item?.key, direction, topic, shadowing]);

  useEffect(() => {
    if (!active) {
      setSpeaking(false);
      void QuestionSpeechService?.stopQuestionSpeech?.();
      void shadowing.clear();
    }
  }, [active, shadowing]);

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
  const toggleSpeak = (event?: { stopPropagation?: () => void }) => {
    event?.stopPropagation?.();
    if (!item) return;
    if (speaking) {
      setSpeaking(false);
      void QuestionSpeechService?.stopQuestionSpeech?.();
      return;
    }
    if (shadowState.phase === 'recording') void shadowing.cancelRecording();
    else if (shadowState.phase === 'playing') shadowing.stopPlaybackOnly();
    setSpeaking(true);
    void QuestionSpeechService?.speakQuestion?.(item.expression)?.catch?.(() => {
      if (alive.current) setSpeaking(false);
    });
  };
  const onPressShadowRecord = (event?: { stopPropagation?: () => void }) => {
    event?.stopPropagation?.();
    if (!item) return;
    setSpeaking(false);
    void QuestionSpeechService?.stopQuestionSpeech?.();
    if (shadowState.phase === 'recording') {
      void shadowing.stopRecordingAndPlay();
      return;
    }
    void shadowing.startRecording();
  };
  const onPressShadowPlay = (event?: { stopPropagation?: () => void }) => {
    event?.stopPropagation?.();
    if (!item) return;
    setSpeaking(false);
    void QuestionSpeechService?.stopQuestionSpeech?.();
    void shadowing.togglePlay();
  };

  // Preserve system font scaling; exceptionally long content can scroll at the readable minimum.
  const scrollNeeded = overflow && fitStep === 4;
  const isAnswerFace = Boolean(answer && item);

  const renderPage = (live: boolean) => (
    <View style={[styles.pageContent, isAnswerFace ? styles.pageBack : styles.pageFront, compact && styles.compactPage]}>
      <View style={styles.cardTopRow}>
        <View style={styles.cardTopMeta}>
          {item ? (
            <MetaTag
              testID={live ? 'vocabulary-card-face-tag' : undefined}
              label={isAnswerFace ? '정답' : '문제'}
              tone={isAnswerFace ? 'sage' : 'neutral'}
              style={isAnswerFace ? styles.backFaceTag : undefined}
            />
          ) : null}
          {item ? <VocabularyCounts progress={progress} /> : null}
        </View>
        {item ? (
          <View style={styles.cardTopActions}>
            <TouchableOpacity
              testID={live ? 'vocabulary-card-speak' : undefined}
              accessibilityRole="button"
              accessibilityLabel={speaking ? '발음 듣기 중지' : '발음 듣기'}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={toggleSpeak}
              style={styles.speakBtn}
            >
              {speaking ? (
                <VolumeX size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />
              ) : (
                <Volume2 size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              testID={live ? 'vocabulary-card-shadow' : undefined}
              accessibilityRole="button"
              accessibilityLabel={shadowState.phase === 'recording' ? '따라 말하기 녹음 정지' : shadowState.hasRecording ? '다시 따라 말하기' : '따라 말하기'}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              onPress={onPressShadowRecord}
              style={[styles.shadowChip, shadowState.phase === 'recording' && styles.shadowChipRecording]}
            >
              {shadowState.phase === 'recording' ? (
                <Square size={12} strokeWidth={iconSpec.strokeWidth} color={colors.danger} />
              ) : (
                <Mic size={13} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
              )}
              <Text
                numberOfLines={1}
                style={[styles.shadowChipText, shadowState.phase === 'recording' && styles.shadowChipTextRecording]}
              >
                {shadowState.phase === 'recording'
                  ? `0:${shadowState.elapsedSec.toString().padStart(2, '0')}`
                  : shadowState.hasRecording
                    ? '다시'
                    : '따라 말하기'}
              </Text>
            </TouchableOpacity>
            {shadowState.hasRecording && shadowState.phase !== 'recording' ? (
              <TouchableOpacity
                testID={live ? 'vocabulary-card-shadow-play' : undefined}
                accessibilityRole="button"
                accessibilityLabel={shadowState.phase === 'playing' ? '내 발음 중지' : '내 발음 듣기'}
                hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                onPress={onPressShadowPlay}
                style={[styles.shadowChip, shadowState.phase === 'playing' && styles.shadowChipPlaying]}
              >
                {shadowState.phase === 'playing' ? (
                  <Pause size={13} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />
                ) : (
                  <Play size={13} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
                )}
                <Text numberOfLines={1} style={[styles.shadowChipText, shadowState.phase === 'playing' && styles.shadowChipTextActive]}>
                  {shadowState.phase === 'playing' ? '재생 중' : '내 발음'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </View>

      {live && shadowState.error ? <Text testID="vocabulary-shadow-error" style={styles.shadowError}>{shadowState.error}</Text> : null}

      <View testID={live ? 'vocabulary-word-area' : undefined} style={styles.wordArea} onLayout={live ? event => setWordsHeight(Math.round(event.nativeEvent.layout.height)) : undefined}>
        <ScrollView
          ref={live ? wordScroll : undefined}
          testID={live ? 'vocabulary-card-content' : undefined}
          scrollEnabled={live && scrollNeeded}
          showsVerticalScrollIndicator={live && scrollNeeded}
          contentContainerStyle={[styles.words, scrollNeeded && styles.overflowWords]}
          keyboardShouldPersistTaps="handled"
        >
          <Text
            testID={live ? 'vocabulary-card-title' : undefined}
            onTextLayout={live ? event => recordHeight('title', event.nativeEvent.lines) : undefined}
            style={[styles.expression, { fontSize: 20 - fitStep / 2, lineHeight: 28 - fitStep / 2 }]}
          >
            {face?.title ?? '모두 외웠어요'}
          </Text>
          {hasExample ? (
            <Text
              testID={live ? 'vocabulary-card-example' : undefined}
              onTextLayout={live ? event => recordHeight('example', event.nativeEvent.lines) : undefined}
              style={[styles.example, { fontSize: 15 - fitStep / 4, lineHeight: 23 - fitStep / 4 }]}
            >
              {face?.example ?? '외운 표현에서 다시 공부할 수 있어요.'}
            </Text>
          ) : null}
        </ScrollView>
      </View>

      {!answer && item && showFlipHint ? <Text testID={live ? 'vocabulary-flip-hint' : undefined} style={styles.flipHint}>눌러서 뒤집기</Text> : null}
    </View>
  );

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
    if (shadowState.phase === 'recording') void shadowing.cancelRecording();
    else if (shadowState.phase === 'playing') shadowing.stopPlaybackOnly();
    if (!answer) onFlipped?.();
    locked.current = true; setBusy(true);
    animatePage(() => setAnswer(value => !value));
  };

  const rate = async (rating: VocabularyRating) => {
    if (!item || !answer || locked.current || (pendingRating.current && pendingRating.current !== rating)) return;
    if (shadowState.phase === 'recording') void shadowing.cancelRecording();
    else if (shadowState.phase === 'playing') shadowing.stopPlaybackOnly();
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

  const swipeRef = useRef({ canSwipe: false, rateHard: () => {}, rateEasy: () => {}, error: false, pending: null as VocabularyRating | null });
  swipeRef.current = {
    canSwipe: Boolean(answer && item && !busy),
    rateHard: () => void rate('hard'),
    rateEasy: () => void rate('easy'),
    error,
    pending: pendingRating.current,
  };
  const panResponder = useRef(
    PanResponder?.create
      ? PanResponder.create({
          onMoveShouldSetPanResponder: (_evt, gs) =>
            swipeRef.current.canSwipe && Math.abs(gs.dx) > 16 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.2,
          onPanResponderRelease: (_evt, gs) => {
            if (!swipeRef.current.canSwipe) return;
            if (gs.dx > 60 && (!swipeRef.current.error || swipeRef.current.pending === 'easy')) {
              swipeRef.current.rateEasy();
            } else if (gs.dx < -60 && (!swipeRef.current.error || swipeRef.current.pending === 'hard')) {
              swipeRef.current.rateHard();
            }
          },
        })
      : { panHandlers: {} },
  ).current;

  const remaining = Math.max(1, 3 - (progress?.cycleEasy ?? 0));
  const hardMain = '헷갈려요';
  const hardSub = '곧 다시';
  const easyMain = '외웠어요';
  const easySub = remaining <= 1 ? '외움 완료' : `${remaining}회 뒤`;
  const ratio = parseProgressRatio(progressText, progressCurrent, progressTotal);
  const frontLocked = !answer;
  const hardDisabled = frontLocked || busy || (error && pendingRating.current !== 'hard');
  const easyDisabled = frontLocked || busy || (error && pendingRating.current !== 'easy');
  const saveDisabledHard = answer && (busy || (error && pendingRating.current !== 'hard'));
  const saveDisabledEasy = answer && (busy || (error && pendingRating.current !== 'easy'));

  return (
    <View style={styles.book}>
      {progressText || children ? (
        <View style={styles.progressSection}>
          <View testID="vocabulary-card-header" style={styles.cardHeaderRow}>
            {progressText ? (
              <Text testID="vocabulary-card-progress" style={styles.progressText}>{progressText}</Text>
            ) : <View />}
            {children ? <View style={styles.directionSlot}>{children}</View> : null}
          </View>
          {progressText ? (
            <View testID="vocabulary-card-progress-bar" style={styles.progressTrack}>
              <View
                testID="vocabulary-card-progress-fill"
                style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%` }]}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      <View
        testID="vocabulary-card-viewport"
        style={styles.viewport}
        onLayout={event => setPageHeight(event.nativeEvent.layout.height)}
        {...panResponder.panHandlers}
      >
        <Pressable
          testID="vocabulary-card-flip"
          accessibilityRole="button"
          disabled={busy || !item || !!pendingRating.current}
          accessibilityLabel={item ? `${answer ? '정답' : '문제'} 카드, ${face?.title}` : '모두 외웠어요'}
          accessibilityHint="두 번 탭하여 카드의 반대쪽 보기"
          accessibilityState={{ disabled: busy || !item || !!pendingRating.current, busy }}
          onPress={flip}
          style={styles.cardTouch}
        >
          {renderPage(true)}
          {item ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.corner,
                isAnswerFace && styles.cornerBack,
                {
                  transform: [
                    { translateY: curl.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
                    { rotate: curl.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-8deg'] }) },
                  ],
                },
              ]}
            />
          ) : null}
        </Pressable>

        {outgoing ? (
          <Animated.View
            testID="vocabulary-turning-card"
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.turningPage,
              {
                transform: [
                  { perspective: 1000 },
                  { translateY: turn.interpolate({ inputRange: [0, 1], outputRange: [0, -pageHeight * 1.12] }) },
                  { rotateX: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '24deg'] }) },
                ],
                opacity: turn.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }),
              },
            ]}
          >
            {outgoing}
          </Animated.View>
        ) : null}
      </View>

      <View
        style={[styles.actionDock, { minHeight: Math.max(60, Math.ceil(38 * (fontScale ?? 1)) + 20) }]}
        testID="vocabulary-action-dock"
      >
        {item ? (
          <View style={[styles.actions, frontLocked && styles.actionsFrontLocked]} testID="vocabulary-rating-actions">
            <TouchableOpacity
              testID="vocabulary-rate-hard"
              accessibilityRole="button"
              accessibilityLabel={`${hardMain} · ${hardSub}`}
              accessibilityState={{ disabled: hardDisabled }}
              disabled={hardDisabled}
              onPress={() => void rate('hard')}
              style={[styles.ratingBtn, styles.ratingBtnHard, saveDisabledHard && styles.ratingBtnDisabled]}
            >
              <Text style={styles.ratingMainHard}>{hardMain}</Text>
              <Text style={styles.ratingSubHard}>{hardSub}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="vocabulary-rate-easy"
              accessibilityRole="button"
              accessibilityLabel={`${easyMain} · ${easySub}`}
              accessibilityState={{ disabled: easyDisabled }}
              disabled={easyDisabled}
              onPress={() => void rate('easy')}
              style={[styles.ratingBtn, styles.ratingBtnEasy, saveDisabledEasy && styles.ratingBtnEasyDisabled]}
            >
              <Text style={styles.ratingMainEasy}>{easyMain}</Text>
              <Text style={styles.ratingSubEasy}>{easySub}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <AppButton label="외운 표현 보기" variant="secondary" fullWidth onPress={onShowMastered} />
        )}
      </View>

      {error ? (
        <View style={styles.error} accessibilityLiveRegion="polite">
          <Text style={styles.errorText}>평가를 저장하지 못했어요. 같은 버튼으로 다시 시도해 주세요.</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  book: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: spacing.sm + 2,
  },
  progressSection: {
    gap: spacing.xs + 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 36,
  },
  directionSlot: {
    flexShrink: 0,
  },
  progressText: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.bgTrack,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.full,
    backgroundColor: colors.brandPrimary,
  },
  viewport: {
    flex: 1,
    minHeight: 160,
    maxHeight: 360,
    width: '100%',
    overflow: 'hidden',
    borderWidth: 0,
    borderRadius: radius.lg,
    backgroundColor: colors.bgSurface,
    ...shadows.card,
  },
  turningPage: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.bgSurface,
    backfaceVisibility: 'hidden',
  },
  cardTouch: {
    flex: 1,
    minHeight: 0,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  pageContent: {
    flex: 1,
    minHeight: 0,
    padding: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.xs + 2,
  },
  pageFront: {
    backgroundColor: colors.bgSurface,
  },
  pageBack: {
    backgroundColor: colors.brandPrimarySoft,
  },
  compactPage: {
    padding: spacing.sm + 2,
    paddingBottom: spacing.md,
    gap: spacing.xs + 2,
  },
  backFaceTag: {
    backgroundColor: colors.bgSurface,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    minHeight: 36,
  },
  cardTopMeta: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  cardTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  shadowChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 30,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSurface,
    flexShrink: 0,
  },
  shadowChipRecording: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  shadowChipPlaying: {
    borderColor: colors.brandPrimary,
    backgroundColor: colors.brandPrimarySoft,
  },
  shadowChipText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  shadowChipTextRecording: {
    color: colors.danger,
    fontWeight: '700',
  },
  shadowChipTextActive: {
    color: colors.brandPrimary,
    fontWeight: '700',
  },
  shadowError: {
    ...typography.micro,
    color: colors.danger,
    textAlign: 'right',
  },
  speakBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    ...typography.micro,
    fontWeight: '500',
    color: colors.textMuted,
  },
  wordArea: {
    flex: 1,
    minHeight: 0,
  },
  words: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  overflowWords: {
    justifyContent: 'flex-start',
  },
  expression: {
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  example: {
    color: colors.textSecondary,
    textAlign: 'center',
  },
  flipHint: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  corner: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 0,
    height: 0,
    borderTopWidth: 16,
    borderRightWidth: 16,
    borderTopColor: colors.bgSurfaceSubtle,
    borderRightColor: colors.bgCanvas,
  },
  cornerBack: {
    borderTopColor: colors.bgSurface,
  },
  actionDock: {
    minHeight: 60,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionsFrontLocked: {
    opacity: 0.35,
  },
  ratingBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 58,
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  ratingBtnHard: {
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ratingBtnEasy: {
    backgroundColor: colors.brandPrimary,
    borderWidth: 0,
  },
  ratingBtnDisabled: {
    opacity: 0.55,
  },
  ratingBtnEasyDisabled: {
    backgroundColor: colors.disabledBg,
  },
  ratingMainHard: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  ratingSubHard: {
    ...typography.micro,
    fontWeight: '500',
    color: colors.textMuted,
  },
  ratingMainEasy: {
    ...typography.bodyStrong,
    color: colors.textInverse,
  },
  ratingSubEasy: {
    ...typography.micro,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.8)',
  },
  error: {
    padding: spacing.sm,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
});
