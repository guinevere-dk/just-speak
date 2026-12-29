import { SavedRecordingFeedback } from './SavedRecordingFeedback';
import type { AccountExperienceHandle } from '../../accounts/accountExperience';
import { getVaultSession, getVaultLearning, authorizeVaultAudio, isVaultDatabaseActive } from '../../accounts/learningAccess';
import { AiResultSafety, answerOriginLabel } from './AiResultSafety';
import type { AiReporter } from '../../config/aiSafety';
import { getAudioAssetById } from '../../data/repository';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Mic,
  MoreHorizontal,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { IDatabase } from '../../data/databaseInterface';
import {
  ReadingProgress,
  discardUncoachedAnswerRecord,
  getReadingProgress,
  AnswerItem,
  getAnswerItems,
  getDefaultPracticeScript,
  getLearningExpressions,
  topicLabel,
} from '../../data/answerLearning';
import { markAnswerSeen } from '../../data/noteIndicators';
import type { SubmissionSummary } from '../../services/submissionJournal';
import { AnswerVersion, AudioAsset } from '../../domain/types';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../../ai/contracts';
import { NotePlayback } from '../../services/notePlayback';
import { AudioService } from '../../services/audioService';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import { LeaveGuard, RegisterLeaveGuard } from '../../services/recordingDraft';
import { AppButton, BrandLoader, MetaDotLine, MetaTag, SurfaceCard, UnderlineTabs } from '../../components/ui';
import { colors, iconSpec, radius, shadows, spacing, typography } from '../../theme/tokens';
import { PageScroll, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { layoutForWindow } from '../../ui/theme';
import { CompactExpressionsList, FeedbackCarousel, parseStored } from './FeedbackContent';
import { OpicAssessmentCard } from './OpicAssessmentCard';
import { parseOpicAssessment } from '../../domain/opicAssessment';
import { buildAnswerComparison } from '../../domain/answerDiff';
import { getReadingMilestoneCopy } from '../../domain/dailyStudy';
import { FeedbackSignal } from './FeedbackSignal';
import { PracticeHistory } from './PracticeHistory';
import { AudioPlayback } from '../../ui/AudioPlayback';
import { SpeechRateControl } from '../../ui/SpeechRateControl';
import { AnswerPractice } from '../practice/AnswerPractice';
import { LevelUpSuggestionBanner, PracticeGoalLabel, RecordingFacts } from '../goals/PracticeGoalLabel';
import { splitComparisonIntoSentencePairs } from './answerDiffView';

function useSafeBottomInset(): number {
  try {
    const mod = require('react-native-safe-area-context') as {
      useSafeAreaInsets?: () => { bottom?: number };
    };
    const insets = mod?.useSafeAreaInsets?.();
    return typeof insets?.bottom === 'number' ? insets.bottom : 0;
  } catch {
    return 0;
  }
}

export function NoteDetailScreen({ surveyPrompt, feedbackBlocked = false, accountExperience, pendingSubmissions, onOpenSubmission, onFeedbackSaved, onFeedbackPending, onOpenProfile, onOpenSubscription, reporter, localOnly = false, db, userId, noteId, learningRecordId, contextIds, active, registerLeaveGuard, onBack, backLabel, onAnswerChange, onDataChange, onNewAnswer }: {
  surveyPrompt?: React.ReactNode;
  feedbackBlocked?: boolean; accountExperience?: AccountExperienceHandle; pendingSubmissions?: SubmissionSummary[]; onOpenSubmission?: (job: string) => void; onFeedbackSaved?: (noteId: string, recordId: string) => void; onFeedbackPending?: () => void; onOpenProfile?: () => void; onOpenSubscription?: () => void;
  reporter?: AiReporter; localOnly?: boolean; onNewAnswer?: (recordId: string) => void;
  db: IDatabase; userId: string; noteId: string; learningRecordId?: string | null; contextIds?: string[];
  active: boolean; registerLeaveGuard: RegisterLeaveGuard; onBack: () => void; backLabel?: string;
  onAnswerChange: (noteId: string, recordId: string) => void; onDataChange: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stackActions = layoutForWindow(width, fontScale).stack;
  const bottomInset = useSafeBottomInset();

  // Preserve exact useState slot order 0..13 relied upon by existing tests.
  const [items, setItems] = useState<AnswerItem[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false);
  const [script, setScript] = useState<AnswerVersion | null>(null);
  const [audio, setAudio] = useState<AudioAsset | null>(null), [refresh, setRefresh] = useState(0);
  const [isPracticing, setIsPracticing] = useState(false);
  const [isSpeakingScript, setIsSpeakingScript] = useState(false);
  const [isPlayingOriginal, setIsPlayingOriginal] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false), [moreOpen, setMoreOpen] = useState(false), [practiceMode, setPracticeMode] = useState<'reading' | 'speaking'>('speaking'), [readingProgress, setReadingProgress] = useState<ReadingProgress | null>(null);
  const [detailTab, setDetailTab] = useState<'script' | 'compare' | 'expressions'>('script');
  const [discardBusy, setDiscardBusy] = useState(false);

  const loadEpoch = useRef(0);
  const markedSeen = useRef<Set<string>>(new Set());
  const localGuard = useRef<LeaveGuard | null>(null), moving = useRef(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const playbackSource = useRef({ db, asset: audio });
  playbackSource.current = { db, asset: audio };
  const playback = useRef<NotePlayback | null>(null);
  if (!playback.current) playback.current = new NotePlayback({
    speak: text => QuestionSpeechService.speakQuestion(text),
    stopSpeech: () => QuestionSpeechService.stopQuestionSpeech(),
    play: async (uri, beforeLoad, canStart) => {
      const source = playbackSource.current;
      if (getVaultLearning(source.db)) {
        if (!source.asset || source.asset.file_uri !== uri) throw Error('VAULT_ACCESS_DENIED');
        await authorizeVaultAudio(source.db, source.asset);
      }
      return AudioService.playAudio(uri, beforeLoad, () => canStart() && isVaultDatabaseActive(source.db));
    },
    stopAudio: player => AudioService.stopPlayback(player),
  }, state => {
    setIsSpeakingScript(state.kind === 'script');
    setIsPlayingOriginal(state.kind === 'original');
    setPlaybackError(state.error);
  });
  const registerPractice = useCallback<RegisterLeaveGuard>(guard => { localGuard.current = guard; }, []);
  const current = items.find(item => item.id === learningRecordId) || (!learningRecordId ? items.find(item => item.note_id === noteId) : null);

  const load = async () => {
    const ticket = ++loadEpoch.current, isCurrent = () => ticket === loadEpoch.current && isVaultDatabaseActive(db);
    try {
      const rows = await getAnswerItems(db, userId);
      const row = rows.find(item => item.id === learningRecordId) || (!learningRecordId ? rows.find(item => item.note_id === noteId) : null);
      const selectedScript = row ? await getDefaultPracticeScript(db, row) : null;
      let progress: ReadingProgress | null = null;
      try { progress = row && selectedScript ? await getReadingProgress(db, row.id, selectedScript.id) : null; } catch { /* Existing notes remain accessible if progress cannot be read. */ }
      const originalAudio = row?.audio_asset_id ? await getAudioAssetById(db, row.audio_asset_id) : null;
      if (!isCurrent()) return;
      setItems(rows); setScript(selectedScript); setReadingProgress(progress); setAudio(originalAudio); setError(false);
    } catch (err) {
      if (isCurrent()) throw err;
    }
  };

  useEffect(() => {
    setLoading(true); setIsPracticing(false); setShowOriginal(false); setMoreOpen(false); setDetailTab('script');
    setIsPlayingOriginal(false);
    setIsSpeakingScript(false);
    const work = load(), ticket = loadEpoch.current;
    void work.catch(() => { if (ticket === loadEpoch.current) setError(true); }).finally(() => { if (ticket === loadEpoch.current) setLoading(false); });
    return () => {
      loadEpoch.current++;
      playback.current?.cancel();
    };
  }, [db, noteId, learningRecordId]);

  useEffect(() => {
    setDetailTab('script');
  }, [current?.id, script?.id]);

  useEffect(() => {
    if (!active || isPracticing) { playback.current?.cancel(); return; }
    const listener = QuestionSpeechService.addStateListener(event => playback.current?.speechState(event.state));
    const timer = setInterval(() => playback.current?.poll(), 250);
    return () => { listener.remove(); clearInterval(timer); playback.current?.cancel(); };
  }, [active, isPracticing, noteId, learningRecordId]);

  useEffect(() => { markedSeen.current.clear(); }, [db, userId]);

  useEffect(() => {
    if (!active || !current || !current.answer_version_id || markedSeen.current.has(current.id)) return;
    markedSeen.current.add(current.id);
    void markAnswerSeen(db, userId, current.id).then(changed => {
      if (changed && isVaultDatabaseActive(db)) onDataChange();
    }).catch(() => {});
  }, [active, db, userId, current?.id, current?.answer_version_id]);

  useEffect(() => {
    if (!active) return;
    registerLeaveGuard(async () => !localGuard.current || await localGuard.current());
    return () => registerLeaveGuard(null);
  }, [active, registerLeaveGuard]);

  const move = async (action: () => void) => {
    if (moving.current) return;
    moving.current = true;
    try {
      if (localGuard.current && !await localGuard.current()) return;
      playback.current?.cancel();
      await QuestionSpeechService.stopQuestionSpeech();
      setIsPracticing(false);
      action();
    } finally {
      moving.current = false;
    }
  };

  const context = contextIds?.length ? contextIds.map(id => items.find(item => item.id === id)).filter((item): item is AnswerItem => Boolean(item))
    : items.filter(item => item.family_id === current?.family_id);
  const position = context.findIndex(item => item.id === current?.id);

  const switchAnswer = (offset: number) => {
    const next = context[position + offset];
    if (next) void move(() => { onAnswerChange(next.note_id, next.id); });
  };

  const toggleScriptSpeech = async () => {
    if (active && script?.content) await playback.current?.toggle('script', script.content);
  };
  const toggleOriginalPlayback = async () => {
    if (active && audio) await playback.current?.toggle('original', audio.file_uri);
  };

  if (loading) return <Screen><View style={styles.centerContainer}><BrandLoader centered size="large" /></View></Screen>;
  if (error) return <Screen><ScreenHeader title="답변노트" onBack={onBack} /><View style={styles.errorContainer}><Text style={ui.body}>답변을 불러오지 못했어요. 목록에서 다시 열어 주세요.</Text></View></Screen>;
  if (!current) return <Screen><ScreenHeader title="이전 질문노트" onBack={onBack} /><PageScroll><PracticeHistory reporter={reporter} db={db} noteId={noteId} active={active} legacy /></PageScroll></Screen>;

  const answer = parseStored<AnswerGenerationOutput>(current.answer_generation_json);
  const analysis = parseStored<PracticeAnalysisOutput>(current.practice_analysis_json);
  const assessment = parseOpicAssessment(answer?.assessment);
  const combinedExpressions = getLearningExpressions(current);
  const comparison = script ? buildAnswerComparison(current.transcript_raw, script.content) : null;
  const sentencePairs = comparison
    ? splitComparisonIntoSentencePairs(comparison.originalText, comparison.improvedText)
    : [];

  const resumeReading = !!readingProgress && readingProgress.completed > 0 && !readingProgress.finished;
  const canDiscardUncoached = !current.answer_version_id && !current.practice_session_id && !current.practice_attempt_id;
  const familyPending = pendingSubmissions?.filter(sub => sub.familyId === current.family_id && (!sub.sourceRecordId || !items.some(a => a.id === sub.sourceRecordId))) ?? [];
  const stickyBarVisible = Boolean(script && !isPracticing);

  const confirmDiscardUncoached = () => {
    if (!canDiscardUncoached || discardBusy) return;
    Alert.alert('보관한 녹음 삭제', 'AI 코칭을 완료하지 않은 녹음을 답변노트에서 삭제할까요?\n삭제한 녹음은 복구할 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setDiscardBusy(true);
            try {
              await discardUncoachedAnswerRecord(db, userId, current.id);
              onDataChange();
              onFeedbackPending?.();
              onBack();
            } catch {
              if (isVaultDatabaseActive(db)) Alert.alert('삭제 실패', '녹음을 삭제하지 못했어요. 다시 시도해 주세요.');
            } finally {
              if (isVaultDatabaseActive(db)) setDiscardBusy(false);
            }
          })();
        },
      },
    ]);
  };

  return (
    <Screen>
      <ScreenHeader
        title={current.title_ko}
        onBack={onBack}
        backLabel={backLabel ?? '답변노트 유형 목록으로 돌아가기'}
        actions={onNewAnswer ? (
          <TouchableOpacity
            testID="note-more"
            accessibilityRole="button"
            accessibilityLabel="답변 메뉴"
            accessibilityState={{ expanded: moreOpen }}
            style={ui.iconButton}
            onPress={() => setMoreOpen(v => !v)}
          >
            <MoreHorizontal size={20} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
          </TouchableOpacity>
        ) : null}
      />

      {context.length > 1 ? (
        <View style={styles.answerSelectorBar} testID="answer-carousel">
          <TouchableOpacity
            onPress={() => switchAnswer(-1)}
            disabled={position <= 0}
            accessibilityLabel="이전 답변"
            accessibilityRole="button"
            style={[styles.answerNavBtn, position <= 0 && styles.answerNavDisabled]}
            testID="answer-prev"
          >
            <ChevronLeft size={iconSpec.size.lg} strokeWidth={iconSpec.strokeWidth} color={position <= 0 ? colors.disabledText : colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.answerPositionText} testID="answer-position-text">
            답변 {position + 1} / {context.length}
          </Text>
          <TouchableOpacity
            onPress={() => switchAnswer(1)}
            disabled={position >= context.length - 1}
            accessibilityLabel="다음 답변"
            accessibilityRole="button"
            style={[styles.answerNavBtn, position >= context.length - 1 && styles.answerNavDisabled]}
            testID="answer-next"
          >
            <ChevronRight size={iconSpec.size.lg} strokeWidth={iconSpec.strokeWidth} color={position >= context.length - 1 ? colors.disabledText : colors.textPrimary} />
          </TouchableOpacity>
        </View>
      ) : null}

      <PageScroll
        key={current.id}
        contentContainerStyle={stickyBarVisible ? { paddingBottom: 104 + bottomInset } : undefined}
      >
        {familyPending.length && onOpenSubmission ? (
          <SurfaceCard style={styles.pendingCard} testID="note-pending-submissions">
            <Text style={styles.mutedText}>코칭 미완료 녹음 {familyPending.length}건</Text>
            <AppButton
              testID="note-open-pending-submission"
              label="미완료 코칭 확인"
              variant="secondary"
              onPress={() => void move(() => onOpenSubmission(familyPending[0].jobId))}
            />
          </SurfaceCard>
        ) : null}

        {onNewAnswer && moreOpen ? (
          <SurfaceCard compact style={styles.moreMenuCard}>
            <AppButton
              testID="note-new-answer"
              label="새 답변 추가"
              variant="ghost"
              onPress={() => void move(() => { setMoreOpen(false); onNewAnswer(current.id); })}
            />
          </SurfaceCard>
        ) : null}

        <View style={styles.questionHeader}>
          <MetaDotLine
            items={[
              topicLabel(current.topic),
              current.created_at.slice(0, 10),
              `읽기 ${current.reading_count}`,
              `말하기 ${current.speaking_count}`,
            ]}
          />
          <Text style={styles.promptText}>{current.prompt_en}</Text>
          <RecordingFacts durationMs={audio?.duration_ms} transcript={current.transcript_raw} goal={script?.practice_goal} />
          <LevelUpSuggestionBanner db={db} userId={userId} refreshKey={current.id + ':' + refresh} />
        </View>

        <UnderlineTabs
          testID="note-detail-tabs"
          equalWidth
          value={detailTab}
          onChange={setDetailTab}
          style={styles.detailTabs}
          tabs={[
            { value: 'script', label: '추천 답변', testID: 'note-tab-script' },
            { value: 'compare', label: '비교·코칭', testID: 'note-tab-compare' },
            { value: 'expressions', label: '익힐 표현', testID: 'note-tab-expressions' },
          ]}
        />

        {/* Keep practice-script-section ordered before <FeedbackCarousel for 09D contract */}
        {detailTab === 'script' ? (
          <View style={styles.sectionWrap} testID="practice-script-section">
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{script ? '연습 대본' : '답변 녹음'}</Text>
            </View>

            {isPracticing && script ? (
              <AnswerPractice
                key={current.id + ':' + script.id}
                db={db}
                localOnly={localOnly}
                userId={userId}
                recordId={current.id}
                script={script}
                initialMode={practiceMode}
                readingProgress={readingProgress}
                readingCount={current.reading_count}
                speakingCount={current.speaking_count}
                active={active}
                registerLeaveGuard={registerPractice}
                onSaved={async () => {
                  await load();
                  setRefresh(n => n + 1);
                  onDataChange();
                }}
                onExit={() => setIsPracticing(false)}
              />
            ) : script ? (
              <SurfaceCard style={styles.scriptCard} testID="practice-script-card">
                <Text testID="note-answer-origin" style={styles.mutedText}>
                  {answerOriginLabel(script.source_type, answer?.provider_metadata?.provider)}
                </Text>
                <PracticeGoalLabel goal={script.practice_goal} target />
                <Text style={styles.scriptText}>{script.content}</Text>

                {playbackError ? (
                  <Text accessibilityRole="alert" accessibilityLiveRegion="polite" testID="note-playback-error" style={ui.body}>
                    {playbackError}
                  </Text>
                ) : null}

                {readingProgress ? (
                  <View style={styles.readingProgressGroup}>
                    <Text testID="note-reading-progress" style={styles.mutedText}>
                      읽기 {readingProgress.completed} / 10{readingProgress.finished ? ' · 대본 없이 말해 볼까요?' : ''}
                    </Text>
                    <Text testID="note-reading-milestone" style={styles.readingMilestone}>
                      {getReadingMilestoneCopy(readingProgress.completed)}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.mutedText}>읽기 진척을 확인하지 못했어요.</Text>
                )}

                <View testID="note-script-actions" style={styles.scriptFooter}>
                  <View testID="note-audio-actions" style={styles.audioActionGroup}>
                    <AppButton
                      testID="script-listen-btn"
                      variant="secondary"
                      size="sm"
                      label={isSpeakingScript ? '중지' : '대본 듣기'}
                      accessibilityLabel={isSpeakingScript ? '대본 듣기 중지' : '대본 듣기'}
                      leftIcon={
                        isSpeakingScript ? (
                          <VolumeX size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
                        ) : (
                          <Volume2 size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
                        )
                      }
                      onPress={() => void toggleScriptSpeech()}
                    />

                    <SpeechRateControl
                      compact
                      testIDPrefix="note-speech-rate"
                      onChange={() => {
                        if (isSpeakingScript && script?.content) {
                          playback.current?.cancel();
                          void playback.current?.toggle('script', script.content);
                        }
                      }}
                    />

                    {audio ? (
                      <AppButton
                        testID="my-recording-listen-btn"
                        variant="secondary"
                        size="sm"
                        label={isPlayingOriginal ? '중지' : '내 녹음 듣기'}
                        accessibilityLabel={isPlayingOriginal ? '내 녹음 중지' : '내 녹음 듣기'}
                        leftIcon={
                          isPlayingOriginal ? (
                            <Pause size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
                          ) : (
                            <Play size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
                          )
                        }
                        onPress={() => void toggleOriginalPlayback()}
                      />
                    ) : null}
                  </View>
                </View>
              </SurfaceCard>
            ) : (
              <SurfaceCard style={styles.noScriptCard}>
                <Text style={styles.sectionTitle}>내 녹음</Text>
                {audio ? (
                  <AudioPlayback asset={audio} active={active} authorize={asset => authorizeVaultAudio(db, asset)} />
                ) : (
                  <Text style={styles.noScriptText}>녹음 파일을 확인하지 못했어요.</Text>
                )}
              </SurfaceCard>
            )}

            {current.id === 'local_learning_' + current.audio_asset_id && !current.answer_version_id && audio && getVaultSession(db)?.snapshot.ownerKey !== 'guest' && getVaultSession(db) && onFeedbackSaved ? (
              <SavedRecordingFeedback
                key={current.id}
                vault={getVaultSession(db)!}
                recordId={current.id}
                experience={accountExperience}
                active={active && !feedbackBlocked}
                registerLeaveGuard={registerPractice}
                onSaved={onFeedbackSaved}
                onPending={onFeedbackPending ?? (() => {})}
                onOpenProfile={onOpenProfile ?? (() => {})}
                onOpenSubscription={onOpenSubscription ?? (() => {})}
              />
            ) : null}

            {canDiscardUncoached ? (
              <AppButton
                testID="note-discard-uncoached"
                label="녹음 삭제"
                variant="dangerText"
                busy={discardBusy}
                disabled={discardBusy}
                onPress={confirmDiscardUncoached}
                style={{ marginTop: spacing.sm }}
              />
            ) : null}

            {current.transcript_raw ? (
              <View style={styles.originalAccordion}>
                <TouchableOpacity
                  testID="note-original-toggle"
                  accessibilityRole="button"
                  accessibilityLabel={showOriginal ? '내 원문 접기' : '내 원문 보기'}
                  accessibilityState={{ expanded: showOriginal }}
                  style={styles.historyToggle}
                  onPress={() => setShowOriginal(v => !v)}
                >
                  <Text style={styles.historyToggleText}>내 원문</Text>
                  {showOriginal ? (
                    <ChevronUp size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
                  ) : (
                    <ChevronDown size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
                  )}
                </TouchableOpacity>
                {showOriginal ? (
                  <SurfaceCard compact testID="note-original-comparison">
                    <Text style={styles.bodyText}>{current.transcript_raw}</Text>
                  </SurfaceCard>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {detailTab === 'compare' ? (
          <View style={styles.sectionWrap} testID="note-compare-section">
            {assessment ? <OpicAssessmentCard assessment={assessment} /> : null}

            {comparison ? (
              <View style={styles.compareBlocks}>
                {comparison.mode === 'word_diff' ? (
                  <SurfaceCard testID="note-diff-word-card" style={styles.diffCard}>
                    <Text style={styles.diffLegend}>취소선: 내 원문 · 연두 강조: 다듬은 표현</Text>
                    <Text testID="note-diff-word" style={styles.scriptText}>
                      {comparison.segments.map((seg, idx) => (
                        <Text
                          key={idx}
                          style={
                            seg.kind === 'removed'
                              ? styles.diffRemoved
                              : seg.kind === 'added'
                                ? styles.diffAdded
                                : styles.diffEqual
                          }
                        >
                          {idx > 0 ? ' ' : ''}
                          {seg.text}
                        </Text>
                      ))}
                    </Text>
                  </SurfaceCard>
                ) : null}

                {sentencePairs.length > 0 ? (
                  <View
                    testID={comparison.mode === 'stacked' ? 'note-diff-stacked' : 'note-diff-sentence-stack'}
                    style={styles.sentenceStack}
                  >
                    {sentencePairs.map((pair, idx) => (
                      <SurfaceCard key={idx} compact style={styles.sentencePairCard}>
                        {pair.original ? (
                          <View style={styles.sentencePart}>
                            <MetaTag label="원문" tone="neutral" />
                            <Text style={styles.sentenceOriginal}>{pair.original}</Text>
                          </View>
                        ) : null}
                        {pair.original && pair.improved ? <View style={styles.sentenceDivider} /> : null}
                        {pair.improved ? (
                          <View style={styles.sentencePart}>
                            <MetaTag label="다듬은 문장" tone="sage" />
                            <Text style={styles.sentenceImproved}>{pair.improved}</Text>
                          </View>
                        ) : null}
                      </SurfaceCard>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : current.transcript_raw ? (
              <SurfaceCard compact testID="note-original-comparison" style={styles.sentencePairCard}>
                <MetaTag label="내 원문" tone="neutral" />
                <Text style={styles.bodyText}>{current.transcript_raw}</Text>
              </SurfaceCard>
            ) : null}

            {answer || analysis ? (
              <View style={styles.carouselWrap}>
                <FeedbackCarousel analysis={analysis} answer={answer} />
                {surveyPrompt}
                {!localOnly ? <FeedbackSignal db={db} userId={userId} recordId={current.id} answer={answer} /> : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {detailTab === 'expressions' ? (
          <View style={styles.sectionWrap} testID="note-expressions-section">
            <CompactExpressionsList expressions={combinedExpressions} />
          </View>
        ) : null}

        {script || current.reading_count + current.speaking_count > 0 ? (
          <View style={styles.historyWrap}>
            <TouchableOpacity
              style={styles.historyToggle}
              onPress={() => setShowHistory(!showHistory)}
              accessibilityRole="button"
              accessibilityLabel={showHistory ? '지난 연습 기록 접기' : '지난 연습 기록 보기'}
            >
              <Text style={styles.historyToggleText}>
                연습 기록 {current.reading_count + current.speaking_count}
              </Text>
              {showHistory ? (
                <ChevronUp size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
              ) : (
                <ChevronDown size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
              )}
            </TouchableOpacity>
            {showHistory ? (
              <View style={styles.historyContent}>
                <PracticeHistory reporter={reporter} db={db} noteId={current.note_id} recordId={current.id} active={active} refresh={refresh} />
              </View>
            ) : null}
          </View>
        ) : null}

        <AiResultSafety compact key={current.id} contextKey={current.id} active={active} answer={answer} analysis={analysis} reporter={reporter} />
      </PageScroll>

      {stickyBarVisible ? (
        <View
          testID="note-sticky-action-bar"
          style={[
            styles.stickyBar,
            stackActions && styles.stickyBarStack,
            { paddingBottom: Math.max(spacing.md, bottomInset) },
          ]}
        >
          <AppButton
            testID="practice-reading-start"
            variant="secondary"
            label={resumeReading ? '읽기 이어하기' : '읽기'}
            leftIcon={<BookOpen size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />}
            onPress={() => {
              playback.current?.cancel();
              setPracticeMode('reading');
              setIsPracticing(true);
            }}
            style={stackActions ? undefined : styles.stickyBtn}
          />
          <AppButton
            testID="practice-start-btn"
            variant="primary"
            label="말하기"
            accessibilityLabel="대본 없이 말하기"
            leftIcon={<Mic size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.textInverse} />}
            onPress={() => {
              playback.current?.cancel();
              setPracticeMode('speaking');
              setIsPracticing(true);
            }}
            style={stackActions ? undefined : styles.stickyBtn}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorContainer: {
    padding: spacing.lg,
  },
  answerSelectorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    backgroundColor: colors.bgSurface,
  },
  answerNavBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  answerNavDisabled: {
    opacity: 0.35,
  },
  answerPositionText: {
    ...typography.label,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  pendingCard: {
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  moreMenuCard: {
    marginBottom: spacing.sm,
  },
  questionHeader: {
    marginBottom: spacing.sm,
    gap: spacing.xs + 2,
  },
  promptText: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
  },
  detailTabs: {
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  sectionWrap: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  scriptCard: {
    gap: spacing.md,
  },
  scriptText: {
    fontSize: 17,
    lineHeight: 28,
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  bodyText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  mutedText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  readingProgressGroup: {
    gap: 2,
  },
  readingMilestone: {
    ...typography.micro,
    color: colors.brandPrimary,
  },
  scriptFooter: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.md,
  },
  audioActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  noScriptCard: {
    alignItems: 'center',
    gap: spacing.md,
  },
  noScriptText: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  originalAccordion: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  compareBlocks: {
    gap: spacing.md,
  },
  diffCard: {
    gap: spacing.xs,
  },
  diffLegend: {
    ...typography.micro,
    color: colors.textMuted,
  },
  diffEqual: {
    color: colors.textPrimary,
  },
  diffRemoved: {
    color: colors.disabledText,
    textDecorationLine: 'line-through',
  },
  diffAdded: {
    backgroundColor: colors.brandPrimarySoft,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  sentenceStack: {
    gap: spacing.sm,
  },
  sentencePairCard: {
    gap: spacing.sm,
  },
  sentencePart: {
    gap: spacing.xs,
  },
  sentenceOriginal: {
    ...typography.body,
    color: colors.textSecondary,
  },
  sentenceDivider: {
    height: 1,
    backgroundColor: colors.divider,
  },
  sentenceImproved: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  carouselWrap: {
    gap: spacing.md,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  historyWrap: {
    marginTop: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  historyToggle: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  historyToggleText: {
    ...typography.label,
    color: colors.textMuted,
  },
  historyContent: {
    marginTop: spacing.xs,
  },
  stickyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.bgSurface,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    ...shadows.sheet,
  },
  stickyBarStack: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  stickyBtn: {
    flex: 1,
  },
});
