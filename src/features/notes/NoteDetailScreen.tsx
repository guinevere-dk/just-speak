import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AudioPlayer } from 'expo-audio';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerItem, getAnswerItems, getDefaultPracticeScript, topicLabel } from '../../data/answerLearning';
import { AnswerVersion, AudioAsset } from '../../domain/types';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../../ai/contracts';
import { AudioService } from '../../services/audioService';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import { LeaveGuard, RegisterLeaveGuard } from '../../services/recordingDraft';
import { ActionButton, Icon, PageScroll, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { CompactExpressionsList, FeedbackCarousel, parseStored } from './FeedbackContent';
import { PracticeHistory } from './PracticeHistory';
import { AnswerPractice } from '../practice/AnswerPractice';

export function NoteDetailScreen({ db, userId, noteId, learningRecordId, contextIds, active, registerLeaveGuard, onBack, onAnswerChange, onDataChange }: {
  db: IDatabase; userId: string; noteId: string; learningRecordId?: string | null; contextIds?: string[];
  active: boolean; registerLeaveGuard: RegisterLeaveGuard; onBack: () => void;
  onAnswerChange: (noteId: string, recordId: string) => void; onDataChange: () => void;
}) {
  const [items, setItems] = useState<AnswerItem[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false);
  const [script, setScript] = useState<AnswerVersion | null>(null);
  const [audio, setAudio] = useState<AudioAsset | null>(null), [refresh, setRefresh] = useState(0);
  const [isPracticing, setIsPracticing] = useState(false);
  const [isSpeakingScript, setIsSpeakingScript] = useState(false);
  const [isPlayingOriginal, setIsPlayingOriginal] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const localGuard = useRef<LeaveGuard | null>(null), moving = useRef(false);
  const originalPlayer = useRef<AudioPlayer | null>(null);
  const scrollRef = useRef<ScrollView | null>(null), practiceTop = useRef(0);
  const registerPractice = useCallback<RegisterLeaveGuard>(guard => { localGuard.current = guard; }, []);
  const current = items.find(item => item.id === learningRecordId) || (!learningRecordId ? items.find(item => item.note_id === noteId) : null);

  const load = async () => {
    const rows = await getAnswerItems(db, userId); setItems(rows);
    const row = rows.find(item => item.id === learningRecordId) || (!learningRecordId ? rows.find(item => item.note_id === noteId) : null);
    setScript(row ? await getDefaultPracticeScript(db, row) : null);
    setAudio(row?.audio_asset_id ? await db.getFirstAsync<AudioAsset>('SELECT * FROM audio_assets WHERE id=?', [row.audio_asset_id]) : null);
    setError(false);
  };

  useEffect(() => {
    setLoading(true); setIsPracticing(false);
    setIsPlayingOriginal(false);
    setIsSpeakingScript(false);
    void load().catch(() => setError(true)).finally(() => setLoading(false));
    return () => {
      AudioService.stopPlayback();
      originalPlayer.current = null;
      void QuestionSpeechService.stopQuestionSpeech();
    };
  }, [db, noteId, learningRecordId]);

  useEffect(() => {
    const listener = QuestionSpeechService.addStateListener(event => {
      setIsSpeakingScript(event.state === 'speaking');
    });
    return () => {
      listener.remove();
      void QuestionSpeechService.stopQuestionSpeech();
      AudioService.stopPlayback();
    };
  }, []);

  useEffect(() => {
    if (!isPlayingOriginal) return;
    const timer = setInterval(() => {
      if (!originalPlayer.current?.playing) {
        originalPlayer.current = null;
        setIsPlayingOriginal(false);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [isPlayingOriginal]);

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
      AudioService.stopPlayback();
      await QuestionSpeechService.stopQuestionSpeech();
      setIsPracticing(false);
      action();
    } finally {
      moving.current = false;
    }
  };

  const context = contextIds?.length ? contextIds.map(id => items.find(item => item.id === id)).filter((item): item is AnswerItem => Boolean(item))
    : items.filter(item => item.topic === current?.topic);
  const position = context.findIndex(item => item.id === current?.id);

  const switchAnswer = (offset: number) => {
    const next = context[position + offset];
    if (next) void move(() => { onAnswerChange(next.note_id, next.id); });
  };

  const toggleScriptSpeech = async () => {
    if (isSpeakingScript) {
      await QuestionSpeechService.stopQuestionSpeech();
      setIsSpeakingScript(false);
    } else if (script?.content) {
      try {
        AudioService.stopPlayback();
        setIsPlayingOriginal(false);
        setIsSpeakingScript(true);
        await QuestionSpeechService.speakQuestion(script.content);
      } catch {
        setIsSpeakingScript(false);
      }
    }
  };

  const toggleOriginalPlayback = async () => {
    if (isPlayingOriginal) {
      AudioService.stopPlayback();
      originalPlayer.current = null;
      setIsPlayingOriginal(false);
    } else if (audio) {
      try {
        await QuestionSpeechService.stopQuestionSpeech();
        setIsSpeakingScript(false);
        setIsPlayingOriginal(true);
        originalPlayer.current = await AudioService.playAudio(audio.file_uri);
      } catch {
        originalPlayer.current = null;
        setIsPlayingOriginal(false);
      }
    }
  };

  if (loading) return <Screen><View style={styles.centerContainer}><ActivityIndicator color={colors.primary} /></View></Screen>;
  if (error) return <Screen><ScreenHeader title="답변노트" onBack={onBack} /><View style={styles.errorContainer}><Text style={ui.body}>답변을 불러오지 못했어요. 목록에서 다시 열어 주세요.</Text></View></Screen>;
  if (!current) return <Screen><ScreenHeader title="이전 질문노트" onBack={onBack} /><PageScroll><PracticeHistory db={db} noteId={noteId} active={active} legacy /></PageScroll></Screen>;

  const answer = parseStored<AnswerGenerationOutput>(current.answer_generation_json);
  const analysis = parseStored<PracticeAnalysisOutput>(current.practice_analysis_json);

  // Combine unique expressions from AnswerGeneration and PracticeAnalysis
  const combinedExpressions: Array<{ english_expression: string; meaning_ko: string; usage_example?: string; source_type?: string; source_group?: 'answer' | 'analysis' }> = [];
  const seenExp = new Set<string>();

  if (answer?.expressions) {
    for (const exp of answer.expressions) {
      const key = `${exp.english_expression.trim().toLowerCase()}::${exp.meaning_ko.trim()}::${exp.source_type}::answer`;
      if (!seenExp.has(key)) {
        seenExp.add(key);
        combinedExpressions.push({ ...exp, source_group: 'answer' });
      }
    }
  }

  if (analysis?.better_expressions) {
    for (const exp of analysis.better_expressions) {
      const key = `${exp.english_expression.trim().toLowerCase()}::${exp.meaning_ko.trim()}::${exp.source_type}::analysis`;
      if (!seenExp.has(key)) {
        seenExp.add(key);
        combinedExpressions.push({ ...exp, source_group: 'analysis' });
      }
    }
  }

  return (
    <Screen>
      <ScreenHeader title={topicLabel(current.topic)} onBack={onBack} backLabel="답변노트 목록으로 돌아가기" />

      {/* Explicit Answer Navigation Bar (Swipe removed for answers) */}
      <View style={styles.answerSelectorBar} testID="answer-carousel">
        <TouchableOpacity
          onPress={() => switchAnswer(-1)}
          disabled={position <= 0}
          accessibilityLabel="이전 답변"
          accessibilityRole="button"
          style={[styles.answerNavBtn, position <= 0 && styles.answerNavDisabled]}
          testID="answer-prev"
        >
          <Icon name="chevron-left" size={20} color={position <= 0 ? colors.disabledText : colors.ink} />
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
          <Icon name="chevron-right" size={20} color={position >= context.length - 1 ? colors.disabledText : colors.ink} />
        </TouchableOpacity>
      </View>

      <PageScroll key={current.id} scrollRef={scrollRef}>
        {/* Compact Context */}
        <View style={styles.questionHeader}>
          <Text style={styles.contextMeta}>
            {topicLabel(current.topic)} · {current.created_at.slice(0, 10)} · 읽기 {current.reading_count}회 · 말하기 {current.speaking_count}회
          </Text>
          <Text style={styles.promptText} numberOfLines={isPracticing ? 1 : undefined}>{current.prompt_en}</Text>
        </View>

        {/* ============================================================ */}
        {/* SECTION 1: 연습 대본 (Practice Script First) */}
        {/* ============================================================ */}
        <View style={styles.sectionWrap} onLayout={event => { practiceTop.current = event.nativeEvent.layout.y; }}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>연습 대본</Text>
          </View>

          {isPracticing && script ? (
            <View style={styles.embeddedPracticeWrap}>
              <AnswerPractice
                key={current.id + ':' + script.id}
                db={db}
                recordId={current.id}
                script={script}
                active={active}
                registerLeaveGuard={registerPractice}
                onSaved={async () => {
                  await load();
                  setRefresh(n => n + 1);
                  onDataChange();
                }}
                onExit={() => setIsPracticing(false)}
              />
            </View>
          ) : script ? (
            <View style={styles.scriptCard}>
              <Text style={styles.scriptText}>{script.content}</Text>

              {/* Controls row: Listen to script, Listen to original recording, Start practice */}
              <View style={styles.scriptFooter}>
                <View style={styles.audioActionGroup}>
                  <TouchableOpacity
                    onPress={() => void toggleScriptSpeech()}
                    accessibilityRole="button"
                    accessibilityLabel={isSpeakingScript ? '대본 듣기 중지' : '대본 듣기'}
                    style={styles.iconActionBtn}
                    testID="script-listen-btn"
                  >
                    <Icon name={isSpeakingScript ? 'volume-x' : 'volume-2'} size={18} color={colors.ink} />
                    <Text style={styles.iconActionLabel}>대본 듣기</Text>
                  </TouchableOpacity>

                  {audio ? (
                    <TouchableOpacity
                      onPress={() => void toggleOriginalPlayback()}
                      accessibilityRole="button"
                      accessibilityLabel={isPlayingOriginal ? '내 녹음 중지' : '내 녹음 듣기'}
                      style={styles.iconActionBtn}
                      testID="my-recording-listen-btn"
                    >
                      <Icon name={isPlayingOriginal ? 'pause' : 'play'} size={18} color={colors.ink} />
                      <Text style={styles.iconActionLabel}>내 녹음 듣기</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <ActionButton
                  label="연습하기"
                  icon="mic"
                  variant="primary"
                  onPress={() => {
                    setIsPracticing(true);
                    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: practiceTop.current, animated: true }));
                  }}
                  testID="practice-start-btn"
                  style={styles.practiceBtn}
                />
              </View>
            </View>
          ) : (
            <View style={styles.noScriptCard}>
              <Text style={styles.noScriptText}>저장된 추천 답변이 아직 없어요.</Text>
            </View>
          )}
        </View>

        {/* ============================================================ */}
        {/* SECTION 2: 피드백 (Feedback Carousel) */}
        {/* ============================================================ */}
        <View style={styles.sectionWrap}>
          <FeedbackCarousel analysis={analysis} answer={answer} />
        </View>

        {/* ============================================================ */}
        {/* SECTION 3: 익힐 표현 (Compact Expressions List) */}
        {/* ============================================================ */}
        <View style={styles.sectionWrap}>
          <CompactExpressionsList expressions={combinedExpressions} />
        </View>

        {/* ============================================================ */}
        {/* Past Attempts Accordion (Compact, Unobtrusive) */}
        {/* ============================================================ */}
        <View style={styles.historyWrap}>
          <TouchableOpacity
            style={styles.historyToggle}
            onPress={() => setShowHistory(!showHistory)}
            accessibilityRole="button"
            accessibilityLabel={showHistory ? '지난 연습 기록 접기' : '지난 연습 기록 보기'}
          >
            <Text style={styles.historyToggleText}>
              지난 연습 기록 ({current.reading_count + current.speaking_count}회)
            </Text>
            <Icon name={showHistory ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
          </TouchableOpacity>
          {showHistory ? (
            <View style={styles.historyContent}>
              <PracticeHistory db={db} noteId={current.note_id} recordId={current.id} active={active} refresh={refresh} />
            </View>
          ) : null}
        </View>
      </PageScroll>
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
    padding: space.lg,
  },
  answerSelectorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSubtle,
    backgroundColor: colors.surface,
  },
  answerNavBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  answerNavDisabled: {
    opacity: 0.3,
  },
  answerPositionText: {
    ...type.small,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  questionHeader: {
    marginBottom: space.sm,
    gap: 4,
  },
  contextMeta: {
    ...type.caption,
    color: colors.muted,
  },
  promptText: {
    ...type.title,
    fontSize: 18,
    lineHeight: 26,
    color: colors.ink,
  },
  sectionWrap: {
    marginTop: space.md,
    gap: space.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  sectionTitle: {
    ...type.heading,
    fontSize: 16,
    color: colors.ink,
  },
  scriptCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    gap: space.md,
  },
  scriptText: {
    fontSize: 17,
    lineHeight: 28,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  scriptFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: space.md,
    gap: space.sm,
  },
  audioActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  iconActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
  },
  iconActionLabel: {
    ...type.caption,
    fontWeight: '600',
    color: colors.ink,
  },
  practiceBtn: {
    minHeight: 40,
    paddingHorizontal: space.lg,
  },
  embeddedPracticeWrap: {
    marginTop: space.xs,
  },
  noScriptCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    alignItems: 'center',
    gap: space.md,
  },
  noScriptText: {
    ...type.body,
    color: colors.muted,
    textAlign: 'center',
  },
  historyWrap: {
    marginTop: space.lg,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  historyToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.sm,
  },
  historyToggleText: {
    ...type.small,
    fontWeight: '600',
    color: colors.muted,
  },
  historyContent: {
    marginTop: space.xs,
  },
});
