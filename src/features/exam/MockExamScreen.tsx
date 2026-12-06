import React, { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import type { AccountExperienceHandle } from '../../accounts/accountExperience';
import { getScopedRecording, getVaultSession } from '../../accounts/learningAccess';
import type { IDatabase } from '../../data/databaseInterface';
import {
  createMockExamSession,
  getActiveMockExamSession,
  getMockExamSessionDetail,
  listMockExamSessions,
  updateMockExamItem,
  updateMockExamProgress,
} from '../../data/mockExams';
import { PRACTICE_CATALOG } from '../../data/practiceCatalog';
import { persistLocalSpokenAnswer } from '../../data/localSpokenAnswer';
import { TASK_TYPE_LABELS } from '../../data/questionPresentation';
import {
  buildMockExamQuestions,
  mockExamDurationSeconds,
  MockExamDifficulty,
  MockExamItem,
  MockExamMode,
  mockExamQuestionCount,
  MockExamSession,
  MockExamSessionSummary,
  summarizeMockExamFlow,
} from '../../domain/mockExam';
import type { SurveyState } from '../../domain/opicSurvey';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import type { RegisterLeaveGuard } from '../../services/recordingDraft';
import { resumeQueuedSubmission } from '../../services/submissionRecoveryService';
import { ActionButton, Icon, Screen, ui } from '../../ui/primitives';
import { RecorderPanel } from '../../ui/RecorderPanel';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';
import { useRecordingDraft } from '../../ui/useRecordingDraft';
import { PracticeClassPicker } from '../goals/PracticeClassPicker';
import { usePracticeGoal } from '../goals/PracticeGoalContext';

type ScreenView = 'home' | 'runner' | 'report';

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function extractCoachingSummary(answerGenerationJson: string | null | undefined): string | null {
  if (!answerGenerationJson || answerGenerationJson === 'null') return null;
  try {
    const parsed = JSON.parse(answerGenerationJson);
    const cards = Array.isArray(parsed?.feedback_cards) ? parsed.feedback_cards : [];
    const primary = cards.find((c: any) => c.type === 'core_diagnosis') ?? cards.find((c: any) => c.type === 'next_practice') ?? cards[0];
    if (!primary) return null;
    if (typeof primary.message_ko === 'string' && primary.message_ko.trim()) return primary.message_ko.trim();
    if (typeof primary.title_ko === 'string' && primary.title_ko.trim()) return primary.title_ko.trim();
  } catch {
    return null;
  }
  return null;
}

export function MockExamScreen({
  db,
  userId,
  active,
  surveyState,
  accountExperience,
  registerLeaveGuard,
  onOpenNote,
  onOpenStore,
  onDataChanged,
}: {
  db: IDatabase;
  userId: string;
  active: boolean;
  surveyState: SurveyState;
  accountExperience?: AccountExperienceHandle;
  registerLeaveGuard: RegisterLeaveGuard;
  onOpenNote: (noteId: string, recordId: string | null) => void;
  onOpenStore?: () => void;
  onDataChanged: () => void;
}) {
  const goalContext = usePracticeGoal();
  const [view, setView] = useState<ScreenView>('home');
  const [mode, setMode] = useState<MockExamMode>('half');
  const [difficulty, setDifficulty] = useState<MockExamDifficulty>(3);
  const [activeExam, setActiveExam] = useState<{ session: MockExamSession; items: MockExamItem[] } | null>(null);
  const [history, setHistory] = useState<MockExamSessionSummary[]>([]);
  const [reportExam, setReportExam] = useState<{ session: MockExamSession; items: MockExamItem[] } | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [showPromptText, setShowPromptText] = useState(true);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retryingAi, setRetryingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [classPromptRequest, setClassPromptRequest] = useState(0);

  const mounted = useRef(true);
  const savingAnswer = useRef(false);
  const analyzeQueue = useRef<Promise<void>>(Promise.resolve());
  const remainingRef = useRef(0);
  remainingRef.current = remainingSec;
  const activeSessionRef = useRef<MockExamSession | null>(null);
  activeSessionRef.current = activeExam?.session ?? null;

  const { width } = useWindowDimensions();
  const gutter = layoutForWindow(width).gutter;

  const { draft, state } = useRecordingDraft(
    'initial_story',
    active && view === 'runner',
    registerLeaveGuard,
    () => savingAnswer.current,
    false,
    db,
  );

  const loadOverview = async () => {
    try {
      const [ongoing, past] = await Promise.all([
        getActiveMockExamSession(db, userId),
        listMockExamSessions(db, userId, 15),
      ]);
      if (!mounted.current) return;
      setActiveExam(ongoing);
      setHistory(past.filter(entry => entry.session.status === 'completed'));
      if (ongoing) setRemainingSec(ongoing.session.remainingSec);
    } catch {
      if (mounted.current) setError('모의시험 기록을 불러오지 못했어요.');
    }
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void QuestionSpeechService.stopQuestionSpeech();
    };
  }, []);

  useEffect(() => {
    if (active && view === 'home') void loadOverview();
  }, [db, userId, active, view]);

  // Countdown timer & periodic progress checkpoint while in runner view
  useEffect(() => {
    if (!active || view !== 'runner' || !activeExam) return;
    let ticks = 0;
    const interval = setInterval(() => {
      setRemainingSec(prev => {
        const next = Math.max(0, prev - 1);
        ticks++;
        if (ticks % 10 === 0 && activeSessionRef.current) {
          void updateMockExamProgress(db, userId, activeSessionRef.current.id, { remainingSec: next }).catch(() => {});
        }
        return next;
      });
    }, 1000);
    const bgSub = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') {
        void QuestionSpeechService.stopQuestionSpeech();
        if (activeSessionRef.current) {
          void updateMockExamProgress(db, userId, activeSessionRef.current.id, { remainingSec: remainingRef.current }).catch(() => {});
        }
      }
    });
    const speechSub = QuestionSpeechService.addStateListener(event => {
      if (mounted.current) setListening(event.state === 'speaking');
    });
    return () => {
      clearInterval(interval);
      bgSub.remove();
      speechSub.remove();
      void QuestionSpeechService.stopQuestionSpeech();
    };
  }, [db, userId, active, view, activeExam?.session.id]);

  const enqueueItemAnalysis = (sessionId: string, orderIndex: number, recordId: string) => {
    analyzeQueue.current = analyzeQueue.current.then(async () => {
      const vault = getVaultSession(db);
      const canAi = !!(
        vault &&
        accountExperience &&
        accountExperience.state.phase === 'ready' &&
        accountExperience.state.aiReady &&
        (accountExperience.state.allowance?.remaining ?? 0) > 0
      );
      if (!canAi || !vault || !accountExperience) {
        await updateMockExamItem(db, userId, sessionId, orderIndex, { status: 'retry_pending' }).catch(() => {});
        return;
      }
      try {
        await updateMockExamItem(db, userId, sessionId, orderIndex, { status: 'analyzing' });
        const job = await vault.learning.prepareSavedAnswer(recordId);
        const result = await resumeQueuedSubmission(vault, job, accountExperience, false);
        const summary = extractCoachingSummary(result.learningRecord.answer_generation_json);
        await updateMockExamItem(db, userId, sessionId, orderIndex, {
          status: 'analyzed',
          transcript: result.learningRecord.transcript_raw,
          coachingSummary: summary ?? '코칭이 답변노트에 저장됐어요.',
        });
        if (mounted.current) {
          const refreshed = await getMockExamSessionDetail(db, userId, sessionId);
          if (mounted.current && refreshed) {
            setReportExam(prev => (prev?.session.id === sessionId ? refreshed : prev));
          }
          onDataChanged();
        }
      } catch {
        await updateMockExamItem(db, userId, sessionId, orderIndex, { status: 'retry_pending' }).catch(() => {});
      }
    });
  };

  const startNewExam = async () => {
    if (busy) return;
    if (goalContext.available && !goalContext.goal) {
      setClassPromptRequest(n => n + 1);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const questions = buildMockExamQuestions(mode, difficulty, surveyState.applied, PRACTICE_CATALOG);
      const seconds = mockExamDurationSeconds(mode);
      const sessionId = `exam_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const created = await createMockExamSession(db, userId, {
        id: sessionId,
        mode,
        difficulty,
        remainingSec: seconds,
        questions,
      });
      if (!mounted.current) return;
      setActiveExam(created);
      setRemainingSec(seconds);
      setShowPromptText(true);
      setView('runner');
    } catch {
      if (mounted.current) setError('모의시험을 시작하지 못했어요. 다시 시도해 주세요.');
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const openReport = async (sessionId: string) => {
    const detail = await getMockExamSessionDetail(db, userId, sessionId);
    if (!mounted.current || !detail) return;
    setReportExam(detail);
    setView('report');
  };

  const finishExam = async (sessionToFinish: MockExamSession) => {
    setBusy(true);
    try {
      await QuestionSpeechService.stopQuestionSpeech();
      await updateMockExamProgress(db, userId, sessionToFinish.id, {
        remainingSec: remainingRef.current,
        status: 'completed',
      });
      const detail = await getMockExamSessionDetail(db, userId, sessionToFinish.id);
      if (!mounted.current) return;
      setActiveExam(null);
      if (detail) {
        setReportExam(detail);
        setView('report');
      } else {
        setView('home');
      }
      onDataChanged();
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const cancelUnansweredExam = async (session: MockExamSession) => {
    setBusy(true);
    try {
      await updateMockExamProgress(db, userId, session.id, { status: 'canceled' });
      await loadOverview();
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const retryPendingItems = async () => {
    if (!reportExam || retryingAi) return;
    setRetryingAi(true);
    try {
      const targets = reportExam.items.filter(
        i => (i.status === 'retry_pending' || i.status === 'recorded') && i.learningRecordId,
      );
      for (const item of targets) {
        enqueueItemAnalysis(reportExam.session.id, item.orderIndex, item.learningRecordId!);
      }
      await analyzeQueue.current;
      const refreshed = await getMockExamSessionDetail(db, userId, reportExam.session.id);
      if (mounted.current && refreshed) setReportExam(refreshed);
    } finally {
      if (mounted.current) setRetryingAi(false);
    }
  };

  if (view === 'report' && reportExam) {
    const summary = summarizeMockExamFlow(reportExam.session, reportExam.items, goalContext.goal);
    const hasPendingAi = reportExam.items.some(i => ['recorded', 'analyzing', 'retry_pending'].includes(i.status) && i.learningRecordId);
    return (
      <Screen>
        <ScrollView testID="mock-exam-report" contentContainerStyle={[styles.scrollBody, { paddingHorizontal: gutter }]}>
          <View style={styles.topActions}>
            <ActionButton
              testID="mock-exam-report-back"
              label="모의시험 목록으로"
              icon="arrow-left"
              variant="quiet"
              onPress={() => { setReportExam(null); setView('home'); }}
            />
          </View>

          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{reportExam.session.mode === 'half' ? '하프 모의시험' : '실전 모의시험'} 리포트</Text>
              <Text style={styles.badge}>
                응답 {summary.answeredCount}/{summary.totalCount}
              </Text>
            </View>
            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>총 발화 시간</Text>
                <Text style={styles.statValue}>{formatTimer(summary.totalDurationSec)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>문항당 평균</Text>
                <Text style={styles.statValue}>{summary.avgDurationSec}초</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>평균 추정 문장</Text>
                <Text style={styles.statValue}>{summary.avgSentences !== null ? `${summary.avgSentences}문장` : '집계 중'}</Text>
              </View>
            </View>
          </View>

          <View testID="mock-exam-flow-coaching" style={styles.card}>
            <Text style={styles.sectionTitle}>전체 시험 흐름 종합 코칭</Text>
            {summary.coachingPoints.map(point => (
              <Text key={point} style={styles.bodyLine}>• {point}</Text>
            ))}
            {hasPendingAi ? (
              <View style={{ marginTop: space.xs, gap: space.xs }}>
                <ActionButton
                  testID="mock-exam-retry-pending"
                  label={retryingAi ? '문항별 AI 코칭 진행 중...' : '미완료 문항 AI 코칭 받기'}
                  variant="secondary"
                  busy={retryingAi}
                  disabled={retryingAi}
                  onPress={() => void retryPendingItems()}
                />
                {(accountExperience?.state.allowance?.remaining ?? 0) === 0 && onOpenStore ? (
                  <ActionButton label="AI 코칭 횟수 충전하기" variant="quiet" onPress={onOpenStore} />
                ) : null}
              </View>
            ) : null}
          </View>

          <Text style={styles.sectionTitle}>문항별 기록 (답변노트 자동 저장)</Text>
          {reportExam.items.map(item => (
            <View key={item.id} testID={`mock-exam-report-item-${item.orderIndex}`} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.itemHeader}>
                  Q{item.orderIndex + 1} · {item.sectionLabel} ({TASK_TYPE_LABELS[item.taskType] ?? item.taskType})
                </Text>
                <Text style={styles.badge}>
                  {item.status === 'analyzed'
                    ? '코칭 완료'
                    : item.status === 'analyzing'
                      ? '코칭 중'
                      : item.status === 'skipped'
                        ? '건너뜀'
                        : item.status === 'retry_pending'
                          ? '코칭 대기'
                          : '녹음 저장'}
                </Text>
              </View>
              <Text style={styles.promptSmall}>{item.promptEn}</Text>
              {item.durationMs ? <Text style={ui.muted}>녹음 시간 {formatTimer(Math.round(item.durationMs / 1000))}</Text> : null}
              {item.coachingSummary ? <Text style={styles.coachingNote}>{item.coachingSummary}</Text> : null}
              {item.noteId ? (
                <ActionButton
                  testID={`mock-exam-open-note-${item.orderIndex}`}
                  label="답변노트에서 자세히 보기"
                  variant="quiet"
                  style={{ alignSelf: 'flex-start', paddingHorizontal: 0, minHeight: 40 }}
                  onPress={() => onOpenNote(item.noteId!, item.learningRecordId)}
                />
              ) : null}
            </View>
          ))}
        </ScrollView>
      </Screen>
    );
  }

  if (view === 'runner' && activeExam) {
    const currentItem = activeExam.items[activeExam.session.currentIndex] ?? activeExam.items[0];
    const currentIdx = currentItem.orderIndex;
    const isLast = currentIdx >= activeExam.items.length - 1;
    const replaysLeft = Math.max(0, 2 - currentItem.replayCount);

    const playQuestion = async () => {
      if (listening) {
        await QuestionSpeechService.stopQuestionSpeech();
        return;
      }
      if (replaysLeft <= 0) return;
      try {
        const updatedItem = await updateMockExamItem(db, userId, activeExam.session.id, currentIdx, {
          replayCount: currentItem.replayCount + 1,
        });
        if (mounted.current) {
          setActiveExam(prev => prev ? {
            ...prev,
            items: prev.items.map(it => it.orderIndex === currentIdx ? updatedItem : it),
          } : null);
        }
        await QuestionSpeechService.speakQuestion(currentItem.promptEn);
      } catch {
        if (mounted.current) setError('질문 음성을 재생하지 못했어요.');
      }
    };

    const advanceOrFinish = async (itemsSnapshot: MockExamItem[]) => {
      if (!mounted.current) return;
      if (isLast) {
        await finishExam(activeExam.session);
        return;
      }
      const nextIndex = currentIdx + 1;
      const updatedSession = await updateMockExamProgress(db, userId, activeExam.session.id, {
        currentIndex: nextIndex,
        remainingSec: remainingRef.current,
      });
      if (!mounted.current) return;
      setActiveExam({ session: updatedSession, items: itemsSnapshot });
    };

    const submitRecording = async () => {
      if (!state.asset || state.phase !== 'recorded' || savingAnswer.current) return;
      savingAnswer.current = true;
      setError(null);
      try {
        await QuestionSpeechService.stopQuestionSpeech();
        const vault = getVaultSession(db);
        const saved = vault
          ? await vault.learning.saveLocalSpokenAnswer({
            familyId: currentItem.familyId,
            variantId: currentItem.variantId,
            promptSnapshot: currentItem.promptEn,
            variantVersion: 1,
            practiceGoal: goalContext.goal,
            recording: getScopedRecording(db, state.asset),
          })
          : await persistLocalSpokenAnswer(db, userId, {
            familyId: currentItem.familyId,
            variantId: currentItem.variantId,
            promptSnapshot: currentItem.promptEn,
            variantVersion: 1,
            practiceGoal: goalContext.goal,
          }, state.asset);
        const updatedItem = await updateMockExamItem(db, userId, activeExam.session.id, currentIdx, {
          status: 'recorded',
          noteId: saved.note.id,
          learningRecordId: saved.learningRecord.id,
          audioAssetId: state.asset.id,
          durationMs: state.asset.duration_ms ?? null,
        });
        draft.markCommitted();
        await draft.discard();
        const nextItems = activeExam.items.map(it => it.orderIndex === currentIdx ? updatedItem : it);
        enqueueItemAnalysis(activeExam.session.id, currentIdx, saved.learningRecord.id);
        onDataChanged();
        await advanceOrFinish(nextItems);
      } catch {
        if (mounted.current) setError('녹음을 저장하지 못했어요. 다시 시도해 주세요.');
      } finally {
        savingAnswer.current = false;
      }
    };

    const skipQuestion = async () => {
      if (savingAnswer.current || busy) return;
      setBusy(true);
      try {
        await QuestionSpeechService.stopQuestionSpeech();
        if (state.phase === 'recorded') await draft.discard();
        const updatedItem = await updateMockExamItem(db, userId, activeExam.session.id, currentIdx, { status: 'skipped' });
        const nextItems = activeExam.items.map(it => it.orderIndex === currentIdx ? updatedItem : it);
        await advanceOrFinish(nextItems);
      } finally {
        if (mounted.current) setBusy(false);
      }
    };

    const pauseAndLeave = async () => {
      await QuestionSpeechService.stopQuestionSpeech();
      await updateMockExamProgress(db, userId, activeExam.session.id, { remainingSec: remainingRef.current });
      setView('home');
    };

    return (
      <Screen focus>
        <ScrollView testID="mock-exam-runner" contentContainerStyle={[styles.scrollBody, { paddingHorizontal: gutter }]}>
          <View style={styles.runnerHeader}>
            <Text style={styles.timerText} testID="mock-exam-timer">남은 시간 {formatTimer(remainingSec)}</Text>
            <Text style={styles.progressBadge} testID="mock-exam-progress">{currentIdx + 1} / {activeExam.items.length}</Text>
            <TouchableOpacity
              testID="mock-exam-pause"
              accessibilityRole="button"
              accessibilityLabel="모의시험 일시중단"
              onPress={() => void pauseAndLeave()}
              style={styles.pauseBtn}
            >
              <Text style={styles.pauseBtnText}>일시중단</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.badge}>{currentItem.sectionLabel}</Text>
              <Text style={ui.muted}>{TASK_TYPE_LABELS[currentItem.taskType] ?? currentItem.taskType}</Text>
            </View>
            {showPromptText ? <Text style={styles.questionPrompt}>{currentItem.promptEn}</Text> : <Text style={ui.muted}>실전처럼 질문 음성만 듣고 답해 보세요.</Text>}
            <View style={styles.rowGap}>
              <ActionButton
                testID="mock-exam-listen"
                label={listening ? '중지' : `질문 듣기 (${replaysLeft}/2)`}
                icon={listening ? 'volume-x' : 'volume-2'}
                variant="secondary"
                disabled={!listening && replaysLeft <= 0}
                onPress={() => void playQuestion()}
                style={{ minHeight: 44, paddingVertical: 6, paddingHorizontal: 12 }}
              />
              <ActionButton
                label={showPromptText ? '질문 숨기기' : '질문 보기'}
                icon={showPromptText ? 'eye-off' : 'eye'}
                variant="quiet"
                onPress={() => setShowPromptText(v => !v)}
                style={{ minHeight: 44, paddingVertical: 6, paddingHorizontal: 10 }}
              />
            </View>
          </View>

          {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}

          <RecorderPanel
            draft={draft}
            state={state}
            active={active && view === 'runner'}
            readyPrompt="실전처럼 1분 30초 안팎으로 편하게 답해 보세요."
            goalSeconds={goalContext.goal?.seconds ?? 90}
            confirmStop={false}
            submitLabel={isLast ? '답변 제출 · 채점' : '저장하고 다음 문제'}
            onSubmit={submitRecording}
          />

          <View style={styles.runnerFooter}>
            <ActionButton
              testID="mock-exam-skip"
              label={isLast ? '이 문항 건너뛰고 채점' : '건너뛰기'}
              variant="quiet"
              disabled={busy || state.phase === 'recording'}
              onPress={() => void skipQuestion()}
            />
            <ActionButton
              testID="mock-exam-finish-early"
              label="여기까지 채점·종료"
              variant="quiet"
              disabled={busy || state.phase === 'recording'}
              onPress={() => void finishExam(activeExam.session)}
            />
          </View>
        </ScrollView>
      </Screen>
    );
  }

  const answeredInActive = activeExam?.items.filter(i => ['recorded', 'analyzing', 'analyzed', 'retry_pending'].includes(i.status)).length ?? 0;

  return (
    <Screen>
      <ScrollView testID="mock-exam-home" contentContainerStyle={[styles.scrollBody, { paddingHorizontal: gutter }]}>
        <PracticeClassPicker
          triggerStyle={!goalContext.goal ? 'chip' : 'none'}
          openRequest={classPromptRequest}
          promptText="목표 반을 먼저 선택하면 모의시험 결과도 목표 기준에 맞춰 진단해 드려요."
        />

        {activeExam ? (
          <View testID="mock-exam-resume-card" style={styles.resumeCard}>
            <Text style={styles.sectionTitle}>중단된 모의시험이 있어요</Text>
            <Text style={ui.body}>
              {activeExam.session.mode === 'half' ? '하프 모의시험' : '실전 모의시험'} · {answeredInActive}/{activeExam.session.totalQuestions}문항 응답 · 남은 시간 {formatTimer(activeExam.session.remainingSec)}
            </Text>
            <View style={styles.rowGap}>
              <ActionButton
                testID="mock-exam-resume"
                label="이어서 풀기"
                onPress={() => { setRemainingSec(activeExam.session.remainingSec); setView('runner'); }}
              />
              {answeredInActive > 0 ? (
                <ActionButton
                  testID="mock-exam-resume-finish"
                  label="여기까지 채점·종료"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => void finishExam(activeExam.session)}
                />
              ) : (
                <ActionButton
                  testID="mock-exam-cancel"
                  label="시험 취소"
                  variant="quiet"
                  disabled={busy}
                  onPress={() => void cancelUnansweredExam(activeExam.session)}
                />
              )}
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.title}>실전 OPIc 모의시험</Text>
          <Text style={ui.muted}>내 서베이 기반으로 출제되고, 녹음한 모든 답변은 답변노트에 자동 저장됩니다.</Text>
          <View style={styles.modeGrid}>
            <TouchableOpacity
              testID="mock-exam-mode-half"
              accessibilityRole="radio"
              accessibilityState={{ checked: mode === 'half' }}
              onPress={() => setMode('half')}
              style={[styles.modeOption, mode === 'half' && styles.modeOptionActive]}
            >
              <Text style={styles.modeTitle}>하프 모의시험</Text>
              <Text style={styles.modeMeta}>6문항 · 15분</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="mock-exam-mode-full"
              accessibilityRole="radio"
              accessibilityState={{ checked: mode === 'full' }}
              onPress={() => setMode('full')}
              style={[styles.modeOption, mode === 'full' && styles.modeOptionActive]}
            >
              <Text style={styles.modeTitle}>실전 모의시험</Text>
              <Text style={styles.modeMeta}>{mockExamQuestionCount('full', difficulty)}문항 · 40분</Text>
            </TouchableOpacity>
          </View>

          {mode === 'full' ? (
            <View testID="mock-exam-difficulty" style={styles.diffBox}>
              <Text style={styles.diffLabel}>자가 난이도 선택 (1~2단계 12문항 · 3~6단계 15문항)</Text>
              <View style={styles.diffRow}>
                {([1, 2, 3, 4, 5, 6] as const).map(lv => (
                  <TouchableOpacity
                    key={lv}
                    testID={`mock-exam-diff-${lv}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: difficulty === lv }}
                    onPress={() => setDifficulty(lv)}
                    style={[styles.diffPill, difficulty === lv && styles.diffPillActive]}
                  >
                    <Text style={[styles.diffPillText, difficulty === lv && styles.diffPillTextActive]}>{lv}단계</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
          <ActionButton
            testID="mock-exam-start"
            label={`${mockExamQuestionCount(mode, difficulty)}문항 모의시험 시작하기`}
            busy={busy}
            disabled={busy || !goalContext.ready}
            onPress={() => void startNewExam()}
          />
        </View>

        <View testID="mock-exam-history" style={{ gap: space.sm }}>
          <Text style={styles.sectionTitle}>이전 모의시험 기록</Text>
          {history.length === 0 ? (
            <View style={styles.card}>
              <Text style={ui.muted}>아직 완료한 모의시험이 없어요. 첫 모의시험을 보고 전체 흐름 리포트를 받아 보세요.</Text>
            </View>
          ) : (
            history.map(item => (
              <TouchableOpacity
                key={item.session.id}
                testID={`mock-exam-history-${item.session.id}`}
                accessibilityRole="button"
                onPress={() => void openReport(item.session.id)}
                style={styles.card}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.itemHeader}>
                    {item.session.mode === 'half' ? '하프 모의시험' : '실전 모의시험'} ({item.session.totalQuestions}문항)
                  </Text>
                  <Text style={styles.badge}>응답 {item.answeredCount}/{item.session.totalQuestions}</Text>
                </View>
                <Text style={ui.muted}>
                  {item.session.createdAt.slice(0, 10)} · AI 코칭 완료 {item.analyzedCount}문항 · 리포트 보기
                </Text>
              </TouchableOpacity>
            ))
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollBody: { paddingTop: space.sm, paddingBottom: space.xxxl, gap: space.md },
  topActions: { flexDirection: 'row', alignItems: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    gap: space.sm,
  },
  resumeCard: {
    backgroundColor: colors.soft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    padding: space.md,
    gap: space.sm,
  },
  title: { ...type.heading, fontSize: 18, color: colors.ink },
  sectionTitle: { ...type.subheading, fontSize: 15, color: colors.ink },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  rowGap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  badge: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: colors.ink,
    backgroundColor: colors.soft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  modeGrid: { flexDirection: 'row', gap: space.sm },
  modeOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: space.md,
    gap: 2,
    backgroundColor: colors.surfaceSubtle,
  },
  modeOptionActive: { borderColor: colors.primary, backgroundColor: colors.soft },
  modeTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.ink },
  modeMeta: { fontSize: 12, lineHeight: 18, color: colors.muted },
  diffBox: { gap: space.xs },
  diffLabel: { fontSize: 12, lineHeight: 18, color: colors.muted },
  diffRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  diffPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSubtle,
  },
  diffPillActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  diffPillText: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.ink },
  diffPillTextActive: { color: colors.surface },
  runnerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  timerText: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  progressBadge: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.muted },
  pauseBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: colors.soft },
  pauseBtnText: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.ink },
  questionPrompt: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: colors.ink },
  runnerFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: space.xs },
  statsGrid: { flexDirection: 'row', gap: space.sm },
  statBox: { flex: 1, backgroundColor: colors.surfaceSubtle, borderRadius: radius.sm, padding: space.sm, gap: 2 },
  statLabel: { fontSize: 11, lineHeight: 16, color: colors.muted },
  statValue: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.ink },
  bodyLine: { fontSize: 13, lineHeight: 20, color: colors.inkSubtle },
  itemHeader: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.ink },
  promptSmall: { fontSize: 13, lineHeight: 19, color: colors.inkSubtle },
  coachingNote: { fontSize: 13, lineHeight: 19, color: colors.primary, fontWeight: '500' },
  errorText: { fontSize: 13, lineHeight: 19, color: colors.danger },
});
