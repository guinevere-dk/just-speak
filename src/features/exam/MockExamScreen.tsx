import React, { useEffect, useRef, useState } from 'react';
import { Alert, AppState, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { BrandLoader } from '../../components/ui';
import { colors as designColors, shadows } from '../../theme/tokens';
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
import { markAnswerUnread } from '../../data/noteIndicators';
import { TASK_TYPE_LABELS } from '../../data/questionPresentation';
import {
  buildFreeTrialMockExamQuestions,
  buildMockExamQuestions,
  FREE_TRIAL_DURATION_SECONDS,
  FREE_TRIAL_QUESTION_COUNT,
  isMockExamSilentAsrFailure,
  MOCK_EXAM_SILENT_ASR_REASON,
  mockExamDurationSeconds,
  MockExamDifficulty,
  MockExamItem,
  MockExamMode,
  mockExamQuestionCount,
  MockExamSession,
  mockExamSessionLabel,
  MockExamSessionSummary,
  shouldUsePaidMockExamTicket,
  summarizeMockExamFlow,
} from '../../domain/mockExam';
import { surveyInterestCount, SurveyState } from '../../domain/opicSurvey';
import { RECORDING_AUTO_STOP_SECONDS } from '../../config/recordingLimits';
import { AudioService } from '../../services/audioService';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import type { RegisterLeaveGuard } from '../../services/recordingDraft';
import { resumeQueuedSubmission } from '../../services/submissionRecoveryService';
import { ActionButton, Icon, Screen, ui } from '../../ui/primitives';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';
import { useRecordingDraft } from '../../ui/useRecordingDraft';
import { RecordingFeedbackBar } from '../../ui/RecordingFeedbackBar';
import { PracticeClassPicker } from '../goals/PracticeClassPicker';
import { usePracticeGoal } from '../goals/PracticeGoalContext';
import { SpeakingFeedbackRevealModal } from '../story/SpeakingFeedbackRevealModal';
import { aggregateMockExamAssessment, extractOpicAssessmentFromJson } from '../../domain/opicAssessment';
import { MockExamAssessmentHeroCard, OpicGradeBadge } from '../notes/OpicAssessmentCard';

type ScreenView = 'home' | 'briefing' | 'runner' | 'difficulty_adjust' | 'report';
type RunnerStage = 'listening' | 'replay_wait' | 'recording' | 'ready_fallback' | 'submitting';
type CheckStatus = 'idle' | 'active' | 'ok' | 'error';

let cachedMockExamEntitlements: { userId: string; halfCredits: number; fullCredits: number } | null = null;

export function resetMockExamEntitlementCacheForTest(): void {
  cachedMockExamEntitlements = null;
}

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
  isAdmin = false,
  accountExperience,
  registerLeaveGuard,
  onOpenNote,
  onOpenSurvey,
  onOpenStore,
  onDataChanged,
}: {
  db: IDatabase;
  userId: string;
  active: boolean;
  surveyState: SurveyState;
  isAdmin?: boolean;
  accountExperience?: AccountExperienceHandle;
  registerLeaveGuard: RegisterLeaveGuard;
  onOpenNote: (noteId: string, recordId: string | null) => void;
  onOpenSurvey?: () => void;
  onOpenStore?: () => void;
  onDataChanged: () => void;
}) {
  const goalContext = usePracticeGoal();
  const [view, setView] = useState<ScreenView>('home');
  const [mode, setMode] = useState<MockExamMode>('half');
  const [difficulty, setDifficulty] = useState<MockExamDifficulty>(3);
  const [briefingFreeTrial, setBriefingFreeTrial] = useState(false);
  const [activeExam, setActiveExam] = useState<{ session: MockExamSession; items: MockExamItem[] } | null>(null);
  const [history, setHistory] = useState<MockExamSessionSummary[]>([]);
  const [reportExam, setReportExam] = useState<{ session: MockExamSession; items: MockExamItem[] } | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  // Pre-exam briefing speaker & microphone hardware check
  const [speakerCheck, setSpeakerCheck] = useState<CheckStatus>('idle');
  const [micCheck, setMicCheck] = useState<CheckStatus>('idle');
  const [micCheckLevel, setMicCheckLevel] = useState(0);

  // Real-OPIc runner state (audio-only, auto-play, 5s replay wait, auto-record)
  const [runnerStage, setRunnerStage] = useState<RunnerStage>('listening');
  const [replayWindowSec, setReplayWindowSec] = useState(0);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recMeter, setRecMeter] = useState<number | undefined>();
  const [busy, setBusy] = useState(false);
  const [retryingAi, setRetryingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [classPromptRequest, setClassPromptRequest] = useState(0);
  const [coachingPreview, setCoachingPreview] = useState<{ noteId: string; recordId: string } | null>(null);

  const mounted = useRef(true);
  const savingAnswer = useRef(false);
  const analyzeQueue = useRef<Promise<void>>(Promise.resolve());
  const ticketedSessions = useRef<Set<string>>(new Set());
  const remainingRef = useRef(0);
  remainingRef.current = remainingSec;
  const activeExamRef = useRef<{ session: MockExamSession; items: MockExamItem[] } | null>(null);
  activeExamRef.current = activeExam;
  const runnerStageRef = useRef<RunnerStage>('listening');
  runnerStageRef.current = runnerStage;
  const autoPlayedKey = useRef<string | null>(null);
  const speechSawStart = useRef(false);
  const intentionalStop = useRef(false);
  const replayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoRecordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runnerGeneration = useRef(0);
  const speakerSubRef = useRef<{ remove(): void } | null>(null);
  const speakerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const micPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const micStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const precheckGenRef = useRef(0);

  const { width } = useWindowDimensions();
  const gutter = layoutForWindow(width).gutter;

  const { draft, state } = useRecordingDraft(
    'initial_story',
    active && (view === 'runner' || view === 'briefing'),
    registerLeaveGuard,
    () => savingAnswer.current,
    false,
    db,
  );

  const billingState = accountExperience?.state;
  const liveEntitlements = billingState?.creditBilling?.status?.entitlements ?? billingState?.entitlements ?? null;
  if (liveEntitlements) {
    cachedMockExamEntitlements = {
      userId,
      halfCredits: liveEntitlements.halfExamCredits,
      fullCredits: liveEntitlements.fullExamCredits,
    };
  }
  const effectiveEntitlements = liveEntitlements
    ?? (cachedMockExamEntitlements?.userId === userId
      ? {
        halfExamCredits: cachedMockExamEntitlements.halfCredits,
        fullExamCredits: cachedMockExamEntitlements.fullCredits,
      }
      : null);
  const [entitlementsPending, setEntitlementsPending] = useState(false);
  const entitlementsLoading = !!(
    accountExperience &&
    !effectiveEntitlements &&
    (billingState?.phase === 'idle' ||
      billingState?.phase === 'connecting' ||
      (billingState?.phase === 'ready' && !billingState?.billingError && entitlementsPending))
  );
  const allowanceLoading = !!(
    accountExperience &&
    !billingState?.allowance &&
    (billingState?.phase === 'idle' || billingState?.phase === 'connecting')
  );
  const hasServerBilling = !!accountExperience;
  const halfCredits = effectiveEntitlements?.halfExamCredits ?? 0;
  const fullCredits = effectiveEntitlements?.fullExamCredits ?? 0;
  const selectedModeCredits = mode === 'half' ? halfCredits : fullCredits;
  const aiRemaining = billingState?.allowance?.remaining ?? 0;
  const completedFreeTrial = history.find(entry => entry.session.isFreeTrial && entry.session.status === 'completed') ?? null;

  const clearRunnerTimers = () => {
    if (replayTimerRef.current) { clearInterval(replayTimerRef.current); replayTimerRef.current = null; }
    if (autoRecordTimerRef.current) { clearTimeout(autoRecordTimerRef.current); autoRecordTimerRef.current = null; }
    if (ttsFallbackTimerRef.current) { clearTimeout(ttsFallbackTimerRef.current); ttsFallbackTimerRef.current = null; }
  };

  const cleanupPrecheck = (resetStatuses = false) => {
    precheckGenRef.current++;
    speakerSubRef.current?.remove(); speakerSubRef.current = null;
    if (speakerTimerRef.current) { clearTimeout(speakerTimerRef.current); speakerTimerRef.current = null; }
    if (micPollRef.current) { clearInterval(micPollRef.current); micPollRef.current = null; }
    if (micStopRef.current) { clearTimeout(micStopRef.current); micStopRef.current = null; }
    void QuestionSpeechService.stopQuestionSpeech();
    if (draft.snapshot().phase !== 'ready') void draft.discard().catch(() => {});
    if (resetStatuses && mounted.current) {
      setSpeakerCheck('idle');
      setMicCheck('idle');
      setMicCheckLevel(0);
    }
  };

  const runSpeakerCheck = async () => {
    if (micCheck === 'active') return;
    const gen = ++precheckGenRef.current;
    speakerSubRef.current?.remove(); speakerSubRef.current = null;
    if (speakerTimerRef.current) { clearTimeout(speakerTimerRef.current); speakerTimerRef.current = null; }
    setSpeakerCheck('active');
    setError(null);
    let sawSpeaking = false;
    speakerSubRef.current = QuestionSpeechService.addStateListener(event => {
      if (!mounted.current || precheckGenRef.current !== gen) return;
      if (event.state === 'speaking') { sawSpeaking = true; return; }
      if (event.state === 'error') {
        speakerSubRef.current?.remove(); speakerSubRef.current = null;
        if (speakerTimerRef.current) { clearTimeout(speakerTimerRef.current); speakerTimerRef.current = null; }
        setSpeakerCheck('error');
        setError('스피커 테스트 음성을 재생하지 못했어요. 기기 음량을 확인해 주세요.');
        return;
      }
      if (event.state === 'idle' && sawSpeaking) {
        speakerSubRef.current?.remove(); speakerSubRef.current = null;
        if (speakerTimerRef.current) { clearTimeout(speakerTimerRef.current); speakerTimerRef.current = null; }
        setSpeakerCheck('ok');
      }
    });
    try {
      await QuestionSpeechService.speakQuestion("Hello. Let's check your speaker volume before starting the mock test.", { rate: 1.0 });
      speakerTimerRef.current = setTimeout(() => {
        if (!mounted.current || precheckGenRef.current !== gen) return;
        speakerSubRef.current?.remove(); speakerSubRef.current = null;
        setSpeakerCheck('ok');
      }, 5000);
    } catch {
      if (!mounted.current || precheckGenRef.current !== gen) return;
      speakerSubRef.current?.remove(); speakerSubRef.current = null;
      setSpeakerCheck('error');
      setError('스피커 테스트 음성을 재생하지 못했어요.');
    }
  };

  const runMicCheck = async () => {
    if (micCheck === 'active') return;
    const gen = ++precheckGenRef.current;
    speakerSubRef.current?.remove(); speakerSubRef.current = null;
    if (speakerTimerRef.current) { clearTimeout(speakerTimerRef.current); speakerTimerRef.current = null; }
    if (speakerCheck === 'active') setSpeakerCheck('idle');
    if (micPollRef.current) { clearInterval(micPollRef.current); micPollRef.current = null; }
    if (micStopRef.current) { clearTimeout(micStopRef.current); micStopRef.current = null; }
    setError(null);
    setMicCheck('active');
    setMicCheckLevel(0);
    try {
      await QuestionSpeechService.stopQuestionSpeech();
      if (draft.snapshot().phase !== 'ready') await draft.discard().catch(() => {});
      await draft.start(false);
      if (!mounted.current || precheckGenRef.current !== gen) {
        await draft.discard().catch(() => {});
        return;
      }
      micPollRef.current = setInterval(() => {
        if (!mounted.current || precheckGenRef.current !== gen) return;
        const st = draft.recordingStatus() ?? AudioService.getRecordingState();
        const meter = st.metering;
        setMicCheckLevel(meter === undefined ? 0.25 : Math.max(0.08, Math.min(1, (meter + 60) / 60)));
      }, 120);
      micStopRef.current = setTimeout(() => {
        if (micPollRef.current) { clearInterval(micPollRef.current); micPollRef.current = null; }
        void (async () => {
          try {
            if (!mounted.current || precheckGenRef.current !== gen) {
              await draft.discard().catch(() => {});
              return;
            }
            await draft.stop();
            const snap = draft.snapshot();
            const ok = snap.phase === 'recorded' && !!snap.asset && (snap.asset.duration_ms ?? 0) > 0 && (snap.asset.file_size_bytes ?? 0) > 0;
            await draft.discard().catch(() => {});
            if (!mounted.current || precheckGenRef.current !== gen) return;
            setMicCheckLevel(0);
            if (ok) {
              setMicCheck('ok');
            } else {
              setMicCheck('error');
              setError('마이크 입력이 감지되지 않았어요. 다시 테스트해 주세요.');
            }
          } catch {
            await draft.discard().catch(() => {});
            if (mounted.current && precheckGenRef.current === gen) {
              setMicCheckLevel(0);
              setMicCheck('error');
              setError('마이크 테스트에 실패했어요. 마이크 권한과 연결을 확인해 주세요.');
            }
          }
        })();
      }, 1800);
    } catch (e: any) {
      await draft.discard().catch(() => {});
      if (mounted.current && precheckGenRef.current === gen) {
        setMicCheckLevel(0);
        setMicCheck('error');
        setError(e?.message === 'PERMISSION_DENIED'
          ? '설정에서 마이크 권한을 허용한 뒤 다시 테스트해 주세요.'
          : '마이크를 시작하지 못했어요. 다시 시도해 주세요.');
      }
    }
  };

  // Ensure entitlements are loaded quickly without waiting on Play Billing SKU queries
  useEffect(() => {
    if (!active || !accountExperience) return;
    if (billingState?.phase === 'idle' && !billingState.busy) {
      void accountExperience.controller.connect().catch(() => {});
      return;
    }
    if (billingState?.phase === 'ready' && !liveEntitlements && !billingState.billingError) {
      let alive = true;
      setEntitlementsPending(true);
      const ctrl = accountExperience.controller;
      const task = typeof ctrl.loadEntitlements === 'function'
        ? ctrl.loadEntitlements()
        : !billingState.busy ? ctrl.loadBilling() : Promise.resolve(null);
      void Promise.resolve(task)
        .catch(() => {})
        .finally(() => { if (alive && mounted.current) setEntitlementsPending(false); });
      return () => { alive = false; };
    }
  }, [active, accountExperience, billingState?.phase, billingState?.busy, liveEntitlements, billingState?.billingError]);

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
      clearRunnerTimers();
      speakerSubRef.current?.remove(); speakerSubRef.current = null;
      if (speakerTimerRef.current) { clearTimeout(speakerTimerRef.current); speakerTimerRef.current = null; }
      if (micPollRef.current) { clearInterval(micPollRef.current); micPollRef.current = null; }
      if (micStopRef.current) { clearTimeout(micStopRef.current); micStopRef.current = null; }
      void QuestionSpeechService.stopQuestionSpeech();
    };
  }, []);

  useEffect(() => {
    if (active && view === 'home') void loadOverview();
  }, [db, userId, active, view]);

  // Backgrounding during precheck cleanly resets in-flight test
  useEffect(() => {
    if (!active || view !== 'briefing') return;
    const bgSub = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') cleanupPrecheck(false);
    });
    return () => bgSub.remove();
  }, [active, view]);

  // Countdown timer & background auto-pause while in runner or difficulty_adjust
  useEffect(() => {
    if (!active || (view !== 'runner' && view !== 'difficulty_adjust') || !activeExam) return;
    let ticks = 0;
    const interval = setInterval(() => {
      if (view !== 'runner') return;
      setRemainingSec(prev => {
        const next = Math.max(0, prev - 1);
        ticks++;
        if (ticks % 10 === 0 && activeExamRef.current?.session) {
          void updateMockExamProgress(db, userId, activeExamRef.current.session.id, { remainingSec: next }).catch(() => {});
        }
        return next;
      });
    }, 1000);
    const bgSub = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') {
        intentionalStop.current = true;
        clearRunnerTimers();
        autoPlayedKey.current = null;
        void QuestionSpeechService.stopQuestionSpeech();
        if (draft.snapshot().phase !== 'ready') void draft.discard().catch(() => {});
        const rem = remainingRef.current;
        const sess = activeExamRef.current?.session;
        if (sess) {
          void updateMockExamProgress(db, userId, sess.id, { remainingSec: rem }).catch(() => {});
          if (mounted.current) {
            setActiveExam(prev => prev ? { ...prev, session: { ...prev.session, remainingSec: rem } } : null);
          }
        }
        if (mounted.current) setView('home');
      }
    });
    return () => {
      clearInterval(interval);
      bgSub.remove();
      intentionalStop.current = true;
      clearRunnerTimers();
      void QuestionSpeechService.stopQuestionSpeech();
    };
  }, [db, userId, active, view, activeExam?.session.id]);

  // Live recording meter & auto-stop guard while recording in runner
  useEffect(() => {
    if (!active || view !== 'runner' || state.phase !== 'recording') {
      setRecMeter(undefined);
      return;
    }
    const poll = () => {
      const status = draft.recordingStatus() ?? AudioService.getRecordingState();
      setRecSeconds(status.durationMillis / 1000);
      setRecMeter(status.metering);
      if (status.durationMillis >= RECORDING_AUTO_STOP_SECONDS * 1000) {
        void draft.autoStop(status.durationMillis).catch(() => {});
      }
    };
    poll();
    const t = setInterval(poll, 150);
    return () => clearInterval(t);
  }, [active, view, state.phase, draft]);

  const beginQuestionRecording = (gen: number) => {
    if (!mounted.current || runnerGeneration.current !== gen) return;
    if (replayTimerRef.current) { clearInterval(replayTimerRef.current); replayTimerRef.current = null; }
    setReplayWindowSec(0);
    if (autoRecordTimerRef.current) clearTimeout(autoRecordTimerRef.current);
    autoRecordTimerRef.current = setTimeout(() => {
      if (!mounted.current || runnerGeneration.current !== gen) return;
      setRunnerStage('recording');
      setRecSeconds(0);
      void draft.start(false).catch((e: any) => {
        if (!mounted.current || runnerGeneration.current !== gen) return;
        setRunnerStage('ready_fallback');
        if (e?.message === 'PERMISSION_DENIED') {
          setError('마이크 권한을 허용한 뒤 아래 녹음 시작 버튼을 눌러 주세요.');
        }
      });
    }, 240);
  };

  const handlePlaybackCompleted = (openReplayWindow: boolean) => {
    if (!mounted.current || view !== 'runner') return;
    const gen = runnerGeneration.current;
    if (openReplayWindow) {
      // Wait 5 seconds BEFORE starting recording so user can choose Replay or prepare
      setRunnerStage('replay_wait');
      setReplayWindowSec(5);
      if (replayTimerRef.current) clearInterval(replayTimerRef.current);
      replayTimerRef.current = setInterval(() => {
        setReplayWindowSec(sec => {
          if (sec <= 1) {
            if (replayTimerRef.current) { clearInterval(replayTimerRef.current); replayTimerRef.current = null; }
            beginQuestionRecording(gen);
            return 0;
          }
          return sec - 1;
        });
      }, 1000);
      return;
    }
    beginQuestionRecording(gen);
  };

  // Auto-play question audio & wire completion -> 5s replay wait -> auto-record
  const currentRunnerIdx = activeExam?.session.currentIndex ?? 0;
  const currentRunnerItem = activeExam?.items[currentRunnerIdx] ?? activeExam?.items[0];
  useEffect(() => {
    if (!active || view !== 'runner' || !activeExam || !currentRunnerItem) return;
    const key = `${activeExam.session.id}:${currentRunnerItem.orderIndex}`;
    const gen = ++runnerGeneration.current;

    const speechSub = QuestionSpeechService.addStateListener(event => {
      if (!mounted.current || runnerGeneration.current !== gen) return;
      if (event.state === 'speaking') {
        speechSawStart.current = true;
        if (ttsFallbackTimerRef.current) { clearTimeout(ttsFallbackTimerRef.current); ttsFallbackTimerRef.current = null; }
        return;
      }
      if ((event.state === 'idle' || event.state === 'error') && speechSawStart.current) {
        speechSawStart.current = false;
        if (intentionalStop.current) {
          intentionalStop.current = false;
          return;
        }
        const latestItem = activeExamRef.current?.items[currentRunnerItem.orderIndex];
        const canOpenWindow = (latestItem?.replayCount ?? 1) < 2;
        handlePlaybackCompleted(canOpenWindow);
      }
    });

    if (autoPlayedKey.current !== key) {
      autoPlayedKey.current = key;
      clearRunnerTimers();
      intentionalStop.current = false;
      speechSawStart.current = false;
      setReplayWindowSec(0);
      setRecSeconds(0);
      setRunnerStage('listening');
      setError(null);
      void (async () => {
        try {
          if (draft.snapshot().phase !== 'ready') await draft.discard();
        } catch {}
        if (currentRunnerItem.replayCount === 0) {
          try {
            const updated = await updateMockExamItem(db, userId, activeExam.session.id, currentRunnerItem.orderIndex, {
              replayCount: 1,
            });
            if (mounted.current && runnerGeneration.current === gen) {
              setActiveExam(prev => prev ? {
                ...prev,
                items: prev.items.map(it => it.orderIndex === currentRunnerItem.orderIndex ? updated : it),
              } : null);
            }
          } catch {}
        }
        try {
          const fallbackMs = Math.min(24_000, Math.max(6_500, currentRunnerItem.promptEn.length * 105));
          ttsFallbackTimerRef.current = setTimeout(() => {
            if (mounted.current && runnerGeneration.current === gen && runnerStageRef.current === 'listening') {
              speechSawStart.current = false;
              const latestItem = activeExamRef.current?.items[currentRunnerItem.orderIndex];
              handlePlaybackCompleted((latestItem?.replayCount ?? 1) < 2);
            }
          }, fallbackMs);
          await QuestionSpeechService.speakQuestion(currentRunnerItem.promptEn, { rate: 1.0 });
        } catch {
          if (!mounted.current || runnerGeneration.current !== gen) return;
          speechSawStart.current = false;
          if (ttsFallbackTimerRef.current) { clearTimeout(ttsFallbackTimerRef.current); ttsFallbackTimerRef.current = null; }
          handlePlaybackCompleted(false);
        }
      })();
    }

    return () => {
      speechSub.remove();
    };
  }, [active, view, activeExam?.session.id, currentRunnerIdx]);

  const refreshReportIfViewing = async (sessionId: string) => {
    if (!mounted.current) return;
    const refreshed = await getMockExamSessionDetail(db, userId, sessionId).catch(() => null);
    if (mounted.current && refreshed) {
      setReportExam(prev => (prev?.session.id === sessionId ? refreshed : prev));
    }
  };

  const enqueueItemAnalysis = (sessionId: string, orderIndex: number, recordId: string) => {
    analyzeQueue.current = analyzeQueue.current.then(async () => {
      const vault = getVaultSession(db);
      if (!vault || !accountExperience || accountExperience.state.phase !== 'ready' || !accountExperience.state.aiReady) {
        await updateMockExamItem(db, userId, sessionId, orderIndex, { status: 'retry_pending' }).catch(() => {});
        await refreshReportIfViewing(sessionId);
        return;
      }
      try {
        await updateMockExamItem(db, userId, sessionId, orderIndex, { status: 'analyzing' });
        await refreshReportIfViewing(sessionId);
        const job = await vault.learning.prepareSavedAnswer(recordId);
        const sessionInfo = await getMockExamSessionDetail(db, userId, sessionId).catch(() => null);
        // Free trial sessions never touch paid mock exam tickets; they use regular AI coaching credits.
        const usePaidTicket = shouldUsePaidMockExamTicket({
          isFreeTrial: Boolean(sessionInfo?.session.isFreeTrial),
          isAdmin,
          hasTicketForSession: ticketedSessions.current.has(sessionId),
        });
        const mockSessionArg = usePaidTicket ? sessionId : undefined;
        const result = await resumeQueuedSubmission(vault, job, accountExperience, false, mockSessionArg);
        void markAnswerUnread(db, userId, result.learningRecord.id).catch(() => {});
        const summary = extractCoachingSummary(result.learningRecord.answer_generation_json);
        const itemAssessment = extractOpicAssessmentFromJson(result.learningRecord.answer_generation_json);
        await updateMockExamItem(db, userId, sessionId, orderIndex, {
          status: 'analyzed',
          transcript: result.learningRecord.transcript_raw,
          coachingSummary: summary ?? '코칭이 답변노트에 저장됐어요.',
          assessment: itemAssessment,
        });
        const updatedDetail = await getMockExamSessionDetail(db, userId, sessionId).catch(() => null);
        if (updatedDetail) {
          const summaryAssessment = aggregateMockExamAssessment(updatedDetail.items);
          if (summaryAssessment) {
            await updateMockExamProgress(db, userId, sessionId, { summaryAssessment }).catch(() => {});
          }
        }
        await refreshReportIfViewing(sessionId);
        if (mounted.current) onDataChanged();
      } catch (err) {
        const silentAsr = isMockExamSilentAsrFailure(err);
        await updateMockExamItem(db, userId, sessionId, orderIndex, {
          status: 'retry_pending',
          coachingSummary: silentAsr ? MOCK_EXAM_SILENT_ASR_REASON : null,
        }).catch(() => {});
        await refreshReportIfViewing(sessionId);
      }
    });
  };

  const prepareBriefing = () => {
    if (busy || activeExam) return;
    if (!surveyState.applied) {
      onOpenSurvey?.();
      return;
    }
    if (goalContext.available && !goalContext.goal) {
      setClassPromptRequest(n => n + 1);
      return;
    }
    if (hasServerBilling && selectedModeCredits <= 0 && !isAdmin) {
      onOpenStore?.();
      return;
    }
    setBriefingFreeTrial(false);
    setError(null);
    cleanupPrecheck(true);
    setView('briefing');
  };

  const prepareFreeTrialBriefing = () => {
    if (busy || activeExam || completedFreeTrial) return;
    if (goalContext.available && !goalContext.goal) {
      setClassPromptRequest(n => n + 1);
      return;
    }
    if (hasServerBilling && aiRemaining < FREE_TRIAL_QUESTION_COUNT) {
      onOpenStore?.();
      return;
    }
    setBriefingFreeTrial(true);
    setError(null);
    cleanupPrecheck(true);
    setView('briefing');
  };

  const confirmStartExam = async () => {
    if (busy || activeExam) return;
    if (speakerCheck !== 'ok' || micCheck !== 'ok') {
      setError('스피커와 마이크 테스트를 모두 완료해 주세요.');
      return;
    }
    if (!briefingFreeTrial && !surveyState.applied) {
      cleanupPrecheck(true);
      setView('home');
      onOpenSurvey?.();
      return;
    }
    if (briefingFreeTrial && hasServerBilling && aiRemaining < FREE_TRIAL_QUESTION_COUNT) {
      cleanupPrecheck(true);
      setError(`무료 2문항 체험에는 AI 코칭 ${FREE_TRIAL_QUESTION_COUNT}회가 필요해요 (현재 ${aiRemaining}회 보유).`);
      setView('home');
      return;
    }
    cleanupPrecheck(false);
    setBusy(true);
    setError(null);
    const sessionId = `exam_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    let ticketClaimedOnServer = false;
    try {
      if (!briefingFreeTrial && accountExperience && accountExperience.state.phase === 'ready') {
        if (selectedModeCredits > 0 || !isAdmin) {
          const res = await accountExperience.controller.startMockExamTicket(sessionId, mode);
          if (!res.ok) {
            setError(mode === 'half' ? '하프 모의시험 응시권이 부족해요.' : '실전 모의시험 응시권이 부족해요.');
            setView('home');
            return;
          }
          ticketClaimedOnServer = true;
          ticketedSessions.current.add(sessionId);
        }
      }
      const questions = briefingFreeTrial
        ? buildFreeTrialMockExamQuestions(surveyState.applied, PRACTICE_CATALOG)
        : buildMockExamQuestions(mode, difficulty, surveyState.applied, PRACTICE_CATALOG);
      const seconds = briefingFreeTrial ? FREE_TRIAL_DURATION_SECONDS : mockExamDurationSeconds(mode);
      const created = await createMockExamSession(db, userId, {
        id: sessionId,
        mode: briefingFreeTrial ? 'half' : mode,
        difficulty: briefingFreeTrial ? 3 : difficulty,
        remainingSec: seconds,
        questions,
        isFreeTrial: briefingFreeTrial,
      });
      if (!mounted.current) return;
      autoPlayedKey.current = null;
      setBriefingFreeTrial(false);
      setActiveExam(created);
      setRemainingSec(seconds);
      setView('runner');
    } catch (e: any) {
      if (ticketClaimedOnServer && accountExperience) {
        await accountExperience.controller.cancelMockExamTicket(sessionId).catch(() => {});
      }
      if (mounted.current) {
        setError(
          e?.message === 'MOCK_EXAM_FREE_TRIAL_ALREADY_USED'
            ? '무료 2문항 체험은 1회만 이용할 수 있어요.'
            : e?.message === 'MOCK_EXAM_ALREADY_IN_PROGRESS'
              ? '이미 중단된 모의시험이 있어요. 먼저 이어서 풀거나 종료해 주세요.'
              : '모의시험을 시작하지 못했어요. 다시 시도해 주세요.',
        );
        setView('home');
        void loadOverview();
      }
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
      intentionalStop.current = true;
      clearRunnerTimers();
      autoPlayedKey.current = null;
      await QuestionSpeechService.stopQuestionSpeech();
      if (draft.snapshot().phase !== 'ready') await draft.discard().catch(() => {});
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
      if (!session.isFreeTrial && accountExperience && accountExperience.state.phase === 'ready') {
        await accountExperience.controller.cancelMockExamTicket(session.id).catch(() => {});
      }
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
        i =>
          (i.status === 'recorded' ||
            (i.status === 'retry_pending' && i.coachingSummary !== MOCK_EXAM_SILENT_ASR_REASON)) &&
          i.learningRecordId,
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
    const inProgressCount = reportExam.items.filter(
      i => (i.status === 'recorded' || i.status === 'analyzing') && i.learningRecordId,
    ).length;
    const silentItems = reportExam.items.filter(
      i => i.status === 'retry_pending' && i.coachingSummary === MOCK_EXAM_SILENT_ASR_REASON,
    );
    const retryableFailedItems = reportExam.items.filter(
      i =>
        i.status === 'retry_pending' &&
        i.learningRecordId &&
        i.coachingSummary !== MOCK_EXAM_SILENT_ASR_REASON,
    );
    const failedCount = retryableFailedItems.length;
    const analyzedItems = reportExam.items.filter(
      i => i.status === 'analyzed' && i.coachingSummary,
    );
    const examAssessment = reportExam.session.summaryAssessment ?? aggregateMockExamAssessment(reportExam.items);
    return (
      <Screen>
        <ScrollView testID="mock-exam-report" contentContainerStyle={[styles.scrollBody, { paddingHorizontal: gutter }]}>
          <View style={styles.topActions}>
            <ActionButton
              testID="mock-exam-report-back"
              label="모의시험 목록으로"
              icon="arrow-left"
              variant="quiet"
              onPress={() => { setReportExam(null); setCoachingPreview(null); setView('home'); }}
            />
          </View>

          {inProgressCount > 0 || retryingAi ? (
            <View testID="mock-exam-analyzing-banner" style={styles.analyzingBanner}>
              <BrandLoader size="small" color={designColors.brandPrimary} />
              <Text style={styles.analyzingText}>
                전 문항 AI 코칭 분석 중 ({summary.analyzedCount}/{summary.answeredCount} 완료)
              </Text>
            </View>
          ) : null}

          {examAssessment ? <MockExamAssessmentHeroCard summary={examAssessment} /> : null}

          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{mockExamSessionLabel(reportExam.session)} 리포트</Text>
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
            <Text style={styles.sectionTitle}>시험 발화 패턴 요약</Text>
            {summary.coachingPoints.map(point => (
              <Text key={point} style={styles.bodyLine}>• {point}</Text>
            ))}
            <View style={styles.sectionDivider} />
            <Text style={styles.sectionTitle}>AI 문항별 핵심 피드백 종합</Text>
            {analyzedItems.length > 0 ? (
              analyzedItems.map(item => (
                <Text key={item.id} style={styles.coachingLine}>
                  • Q{item.orderIndex + 1}: {item.coachingSummary}
                </Text>
              ))
            ) : (
              <Text style={ui.muted}>
                {inProgressCount > 0 || retryingAi
                  ? 'AI가 각 답변을 분석하고 있어요. 완료되면 핵심 피드백이 자동으로 모여요.'
                  : '아직 생성된 AI 코칭 피드백이 없어요.'}
              </Text>
            )}
            {inProgressCount === 0 && !retryingAi && silentItems.length > 0 ? (
              <View testID="mock-exam-silent-notice" style={styles.silentNoticeBox}>
                <Text style={styles.silentNoticeText}>
                  말한 음성이 너무 짧거나 감지되지 않은 {silentItems.length}문항은 AI 분석을 진행하지 않았어요. (AI 코칭 횟수 미차감)
                </Text>
              </View>
            ) : null}
            {inProgressCount === 0 && !retryingAi && failedCount > 0 ? (
              <View style={{ marginTop: space.xs, gap: space.xs }}>
                <ActionButton
                  testID="mock-exam-retry-pending"
                  label={`실패한 ${failedCount}문항 AI 코칭 다시 받기`}
                  variant="secondary"
                  onPress={() => void retryPendingItems()}
                />
                {(accountExperience?.state.allowance?.remaining ?? 0) === 0 && onOpenStore ? (
                  <ActionButton label="이용권 · AI 코칭 충전하기" variant="quiet" onPress={onOpenStore} />
                ) : null}
              </View>
            ) : null}
          </View>

          {reportExam.session.isFreeTrial && onOpenStore ? (
            <View testID="mock-exam-trial-upgrade-banner" style={styles.trialUpgradeCard}>
              <Text style={styles.trialUpgradeTitle}>
                실전 15문항 또는 하프 6문항으로 내 진짜 OPIc 등급 확인하기
              </Text>
              <Text style={ui.muted}>
                2문항 미니 체험은 감 잡기용이에요. 서베이 콤보·돌발·롤플레이까지 포함한 전체 시험으로 정확한 등급과 약점을 진단받아 보세요.
              </Text>
              <ActionButton
                testID="mock-exam-trial-upgrade-cta"
                label="모의시험권 보러 가기"
                variant="accent"
                onPress={onOpenStore}
              />
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>문항별 기록 (답변노트 자동 저장)</Text>
          {reportExam.items.map(item => (
            <View key={item.id} testID={`mock-exam-report-item-${item.orderIndex}`} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.itemHeader}>
                  Q{item.orderIndex + 1} · {item.sectionLabel} ({TASK_TYPE_LABELS[item.taskType] ?? item.taskType})
                </Text>
                <View style={styles.rowGap}>
                  {item.assessment ? (
                    <OpicGradeBadge grade={item.assessment.estimatedGrade} compact testID={`mock-exam-item-grade-${item.orderIndex}`} />
                  ) : null}
                  <Text style={styles.badge}>
                    {item.status === 'analyzed'
                      ? '코칭 완료'
                      : item.status === 'analyzing'
                        ? 'AI 코칭 중'
                        : item.status === 'skipped'
                          ? '건너뜀'
                          : item.status === 'retry_pending'
                            ? item.coachingSummary === MOCK_EXAM_SILENT_ASR_REASON
                              ? '음성 미감지'
                              : '코칭 실패'
                            : '분석 대기'}
                  </Text>
                </View>
              </View>
              <Text style={styles.promptSmall}>{item.promptEn}</Text>
              {item.durationMs ? <Text style={ui.muted}>녹음 시간 {formatTimer(Math.round(item.durationMs / 1000))}</Text> : null}
              {item.coachingSummary ? (
                <Text style={item.coachingSummary === MOCK_EXAM_SILENT_ASR_REASON ? styles.silentItemNote : styles.coachingNote}>
                  {item.coachingSummary}
                </Text>
              ) : null}
              {item.status === 'analyzed' && item.noteId && item.learningRecordId ? (
                <View style={styles.reportActionsRow}>
                  <ActionButton
                    testID={`mock-exam-view-coaching-${item.orderIndex}`}
                    label="결과 확인하기"
                    variant="secondary"
                    style={{ flex: 1, minHeight: 44 }}
                    onPress={() => setCoachingPreview({ noteId: item.noteId!, recordId: item.learningRecordId! })}
                  />
                  <ActionButton
                    testID={`mock-exam-open-note-${item.orderIndex}`}
                    label="답변노트 보기"
                    variant="quiet"
                    style={{ minHeight: 44 }}
                    onPress={() => onOpenNote(item.noteId!, item.learningRecordId)}
                  />
                </View>
              ) : item.noteId ? (
                <ActionButton
                  testID={`mock-exam-open-note-${item.orderIndex}`}
                  label="답변노트 보기"
                  variant="quiet"
                  style={{ alignSelf: 'flex-start', paddingHorizontal: 0, minHeight: 40 }}
                  onPress={() => onOpenNote(item.noteId!, item.learningRecordId)}
                />
              ) : null}
            </View>
          ))}
        </ScrollView>
        {coachingPreview ? (
          <SpeakingFeedbackRevealModal
            allowReplay
            reporter={accountExperience?.controller}
            db={db}
            userId={userId}
            pending={coachingPreview}
            onCompleted={() => setCoachingPreview(null)}
            onDefer={() => setCoachingPreview(null)}
          />
        ) : null}
      </Screen>
    );
  }

  if (view === 'briefing') {
    const interests = surveyState.applied ? surveyInterestCount(surveyState.applied) : 0;
    const totalQ = briefingFreeTrial ? FREE_TRIAL_QUESTION_COUNT : mockExamQuestionCount(mode, difficulty);
    const totalMin = Math.round((briefingFreeTrial ? FREE_TRIAL_DURATION_SECONDS : mockExamDurationSeconds(mode)) / 60);
    const precheckReady = speakerCheck === 'ok' && micCheck === 'ok';
    const checkStatusText = (s: CheckStatus) =>
      s === 'ok' ? 'OK' : s === 'active' ? '확인 중' : s === 'error' ? '오류' : '확인 전';

    return (
      <Screen>
        <ScrollView testID="mock-exam-briefing" contentContainerStyle={[styles.scrollBody, { paddingHorizontal: gutter }]}>
          <View style={styles.topActions}>
            <ActionButton
              testID="mock-exam-briefing-back"
              label="뒤로"
              icon="arrow-left"
              variant="quiet"
              onPress={() => { cleanupPrecheck(true); setBriefingFreeTrial(false); setView('home'); }}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>{briefingFreeTrial ? '무료 2문항 체험 시작 전 안내' : '시험 시작 전 최종 안내'}</Text>
            <View style={styles.briefRow}>
              <Text style={ui.muted}>시험 유형</Text>
              <Text style={styles.briefValue}>
                {briefingFreeTrial ? `무료 2문항 체험 · ${totalQ}문항 (${totalMin}분)` : `${mode === 'half' ? '하프 모의시험' : '실전 모의시험'} · ${totalQ}문항 (${totalMin}분)`}
              </Text>
            </View>
            {!briefingFreeTrial && mode === 'full' ? (
              <View style={styles.briefRow}>
                <Text style={ui.muted}>시작 난이도</Text>
                <Text style={styles.briefValue}>{difficulty}단계</Text>
              </View>
            ) : null}
            <View style={styles.briefRow}>
              <Text style={ui.muted}>선택된 서베이</Text>
              <View style={styles.rowGap}>
                <Text style={styles.briefValue}>
                  {surveyState.applied ? `${interests}개 항목 선택됨` : '기본 빈출 주제로 출제'}
                </Text>
                {onOpenSurvey && !briefingFreeTrial ? (
                  <TouchableOpacity testID="mock-exam-briefing-edit-survey" onPress={() => { cleanupPrecheck(true); setView('home'); onOpenSurvey(); }}>
                    <Text style={styles.linkText}>서베이 변경</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
            {hasServerBilling ? (
              <View style={styles.briefRow}>
                <Text style={ui.muted}>{briefingFreeTrial ? '차감 안내' : '차감 응시권'}</Text>
                <Text style={styles.briefValue}>
                  {briefingFreeTrial
                    ? 'AI 코칭 2회 사용 (모의시험권 차감 없음)'
                    : selectedModeCredits > 0
                      ? `${mode === 'half' ? '하프' : '실전'} 1회 차감 (전 문항 AI 코칭 포함)`
                      : '관리자 체험 모드'}
                </Text>
              </View>
            ) : null}
          </View>

          <View testID="mock-exam-precheck-card" style={styles.card}>
            <Text style={styles.sectionTitle}>장비 테스트 (모두 OK 후 시작)</Text>
            <View style={styles.checkRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.itemHeader}>1. 스피커 테스트</Text>
                <Text style={ui.muted}>안내 음성이 잘 들리는지 확인해 주세요.</Text>
              </View>
              <Text testID="mock-exam-speaker-status" style={[styles.checkPill, speakerCheck === 'ok' && styles.checkPillOk, speakerCheck === 'error' && styles.checkPillError]}>
                {checkStatusText(speakerCheck)}
              </Text>
            </View>
            <View style={styles.rowGap}>
              <ActionButton
                testID="mock-exam-speaker-test"
                label={speakerCheck === 'active' ? '안내 음성 재생 중...' : speakerCheck === 'ok' ? '스피커 다시 듣기' : '스피커 테스트'}
                icon="volume-2"
                variant="secondary"
                disabled={busy || micCheck === 'active'}
                onPress={() => void runSpeakerCheck()}
                style={{ flex: 1, minHeight: 44 }}
              />
              {speakerCheck === 'active' ? (
                <ActionButton
                  testID="mock-exam-speaker-confirm"
                  label="들림 확인 OK"
                  variant="quiet"
                  onPress={() => {
                    precheckGenRef.current++;
                    speakerSubRef.current?.remove(); speakerSubRef.current = null;
                    if (speakerTimerRef.current) { clearTimeout(speakerTimerRef.current); speakerTimerRef.current = null; }
                    void QuestionSpeechService.stopQuestionSpeech();
                    setSpeakerCheck('ok');
                  }}
                  style={{ minHeight: 44 }}
                />
              ) : null}
            </View>

            <View style={[styles.checkRow, { marginTop: space.xs }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.itemHeader}>2. 마이크 테스트</Text>
                <Text style={ui.muted}>짧게 말하여 녹음이 정상 동작하는지 확인해요.</Text>
              </View>
              <Text testID="mock-exam-mic-status" style={[styles.checkPill, micCheck === 'ok' && styles.checkPillOk, micCheck === 'error' && styles.checkPillError]}>
                {checkStatusText(micCheck)}
              </Text>
            </View>
            {micCheck === 'active' ? (
              <View style={styles.meterTrack}>
                <View style={[styles.meterFill, { width: `${Math.max(10, Math.round(micCheckLevel * 100))}%` }]} />
              </View>
            ) : null}
            <ActionButton
              testID="mock-exam-mic-test"
              label={micCheck === 'active' ? '약 2초 녹음 확인 중...' : micCheck === 'ok' ? '마이크 다시 테스트' : '마이크 테스트'}
              icon="mic"
              variant="secondary"
              busy={micCheck === 'active'}
              disabled={busy || micCheck === 'active'}
              onPress={() => void runMicCheck()}
              style={{ minHeight: 44 }}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>모의시험 진행 규칙</Text>
            <Text style={styles.bodyLine}>• 실제 시험과 동일하게 질문 텍스트는 보이지 않고 음성으로만 출제됩니다.</Text>
            <Text style={styles.bodyLine}>• 문항이 시작되면 질문 음성이 즉시 자동 재생됩니다.</Text>
            <Text style={styles.bodyLine}>• 첫 청취가 끝나면 5초간 Replay(1회) 선택 및 준비 시간이 주어집니다.</Text>
            <Text style={styles.bodyLine}>• 5초 대기 후 자동으로 녹음이 시작되며 재녹음·일시정지는 불가합니다.</Text>
            <Text style={styles.bodyLine}>• {briefingFreeTrial ? '2문항 완료 후 예상 OPIc 등급과 4대 역량 미니 리포트가 생성됩니다.' : mode === 'full' ? '7번 문항 완료 후 실제 시험처럼 난이도 재조정 화면이 나옵니다.' : '하프 모의시험 6문항 완료 후 종합 등급·4대 역량 리포트가 생성됩니다.'}</Text>
          </View>

          {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
          {!precheckReady ? (
            <Text style={ui.muted}>스피커·마이크 테스트가 모두 OK로 확인되면 시험을 시작할 수 있어요.</Text>
          ) : null}

          <ActionButton
            testID="mock-exam-confirm-start"
            label={briefingFreeTrial ? '무료 2문항 체험 시작하기' : '모의 시험 시작하기'}
            variant="accent"
            busy={busy}
            disabled={busy || !precheckReady}
            onPress={() => void confirmStartExam()}
          />
        </ScrollView>
      </Screen>
    );
  }

  if (view === 'difficulty_adjust' && activeExam) {
    const applyMidAdjustment = async (delta: -1 | 0 | 1) => {
      if (busy) return;
      setBusy(true);
      try {
        const nextDiff = Math.max(1, Math.min(6, activeExam.session.difficulty + delta)) as MockExamDifficulty;
        const nextIdx = activeExam.session.currentIndex + 1;
        const updatedSession = await updateMockExamProgress(db, userId, activeExam.session.id, {
          difficulty: nextDiff,
          currentIndex: nextIdx,
          remainingSec: remainingRef.current,
        });
        if (!mounted.current) return;
        autoPlayedKey.current = null;
        setActiveExam({ ...activeExam, session: updatedSession });
        setView('runner');
      } finally {
        if (mounted.current) setBusy(false);
      }
    };

    return (
      <Screen focus>
        <ScrollView testID="mock-exam-difficulty-adjust" contentContainerStyle={[styles.scrollBody, { paddingHorizontal: gutter }]}>
          <View style={styles.card}>
            <Text style={styles.badge}>Self-Assessment · Q7 완료</Text>
            <Text style={styles.title}>난이도 재조정</Text>
            <Text style={ui.body}>
              지금까지 7문항의 난이도는 어떠셨나요? 실제 시험과 동일하게 남은 문항 난이도를 조정한 뒤 8번 문항으로 넘어갑니다.
            </Text>
            <View style={{ gap: space.sm, marginTop: space.xs }}>
              <ActionButton
                testID="mock-exam-adjust-same"
                label="현재 난이도와 비슷함 (유지)"
                disabled={busy}
                onPress={() => void applyMidAdjustment(0)}
              />
              <ActionButton
                testID="mock-exam-adjust-harder"
                label="조금 쉬웠음 (한 단계 올림)"
                variant="secondary"
                disabled={busy}
                onPress={() => void applyMidAdjustment(1)}
              />
              <ActionButton
                testID="mock-exam-adjust-easier"
                label="조금 어려웠음 (한 단계 낮춤)"
                variant="secondary"
                disabled={busy}
                onPress={() => void applyMidAdjustment(-1)}
              />
            </View>
          </View>
        </ScrollView>
      </Screen>
    );
  }

  if (view === 'runner' && activeExam) {
    const currentItem = activeExam.items[activeExam.session.currentIndex] ?? activeExam.items[0];
    const currentIdx = currentItem.orderIndex;
    const isLast = currentIdx >= activeExam.items.length - 1;
    const canReplay = runnerStage === 'replay_wait' && replayWindowSec > 0 && currentItem.replayCount < 2;
    const recTimeText = `${String(Math.floor(recSeconds / 60)).padStart(2, '0')}:${String(Math.floor(recSeconds % 60)).padStart(2, '0')}`;
    const meterLevel = recMeter === undefined ? 0 : Math.max(0, Math.min(1, (recMeter + 60) / 60));

    const replayStalledQuestion = async () => {
      if (busy) return;
      const gen = runnerGeneration.current;
      clearRunnerTimers();
      intentionalStop.current = false;
      speechSawStart.current = false;
      try {
        const fallbackMs = Math.min(24_000, Math.max(6_500, currentItem.promptEn.length * 105));
        ttsFallbackTimerRef.current = setTimeout(() => {
          if (mounted.current && runnerGeneration.current === gen && runnerStageRef.current === 'listening') {
            speechSawStart.current = false;
            const latestItem = activeExamRef.current?.items[currentIdx];
            handlePlaybackCompleted((latestItem?.replayCount ?? 1) < 2);
          }
        }, fallbackMs);
        await QuestionSpeechService.speakQuestion(currentItem.promptEn, { rate: 1.0 });
      } catch {
        if (mounted.current && runnerGeneration.current === gen) {
          handlePlaybackCompleted(false);
        }
      }
    };

    const handleReplay = async () => {
      if (!canReplay || busy) return;
      const gen = runnerGeneration.current;
      clearRunnerTimers();
      setReplayWindowSec(0);
      setRunnerStage('listening');
      intentionalStop.current = false;
      speechSawStart.current = false;
      try {
        if (draft.snapshot().phase !== 'ready') await draft.discard();
        const updated = await updateMockExamItem(db, userId, activeExam.session.id, currentIdx, {
          replayCount: 2,
        });
        if (mounted.current && runnerGeneration.current === gen) {
          setActiveExam(prev => prev ? {
            ...prev,
            items: prev.items.map(it => it.orderIndex === currentIdx ? updated : it),
          } : null);
        }
        const fallbackMs = Math.min(24_000, Math.max(6_500, currentItem.promptEn.length * 105));
        ttsFallbackTimerRef.current = setTimeout(() => {
          if (mounted.current && runnerGeneration.current === gen && runnerStageRef.current === 'listening') {
            speechSawStart.current = false;
            handlePlaybackCompleted(false);
          }
        }, fallbackMs);
        await QuestionSpeechService.speakQuestion(currentItem.promptEn, { rate: 1.0 });
      } catch {
        if (mounted.current && runnerGeneration.current === gen) {
          handlePlaybackCompleted(false);
        }
      }
    };

    const advanceAfterItem = async (itemsSnapshot: MockExamItem[]) => {
      if (!mounted.current) return;
      if (isLast) {
        await finishExam(activeExam.session);
        return;
      }
      if (activeExam.session.mode === 'full' && currentIdx === 6) {
        await updateMockExamProgress(db, userId, activeExam.session.id, {
          remainingSec: remainingRef.current,
        });
        if (!mounted.current) return;
        setActiveExam({ session: activeExam.session, items: itemsSnapshot });
        setView('difficulty_adjust');
        return;
      }
      const nextIndex = currentIdx + 1;
      const updatedSession = await updateMockExamProgress(db, userId, activeExam.session.id, {
        currentIndex: nextIndex,
        remainingSec: remainingRef.current,
      });
      if (!mounted.current) return;
      autoPlayedKey.current = null;
      setActiveExam({ session: updatedSession, items: itemsSnapshot });
    };

    const handleNext = async () => {
      if (busy || savingAnswer.current || runnerStage === 'listening' || runnerStage === 'replay_wait' || runnerStage === 'submitting') return;
      savingAnswer.current = true;
      setBusy(true);
      setError(null);
      setRunnerStage('submitting');
      try {
        intentionalStop.current = true;
        clearRunnerTimers();
        await QuestionSpeechService.stopQuestionSpeech();

        if (draft.snapshot().phase === 'recording' || draft.snapshot().phase === 'paused') {
          try {
            await draft.stop();
          } catch {
            await draft.discard().catch(() => {});
          }
        }

        const asset = draft.snapshot().asset;
        if (asset && draft.snapshot().phase === 'recorded') {
          const vault = getVaultSession(db);
          const saved = vault
            ? await vault.learning.saveLocalSpokenAnswer({
              familyId: currentItem.familyId,
              variantId: currentItem.variantId,
              promptSnapshot: currentItem.promptEn,
              variantVersion: 1,
              practiceGoal: goalContext.goal,
              recording: getScopedRecording(db, asset),
            })
            : await persistLocalSpokenAnswer(db, userId, {
              familyId: currentItem.familyId,
              variantId: currentItem.variantId,
              promptSnapshot: currentItem.promptEn,
              variantVersion: 1,
              practiceGoal: goalContext.goal,
            }, asset);
          const updatedItem = await updateMockExamItem(db, userId, activeExam.session.id, currentIdx, {
            status: 'recorded',
            noteId: saved.note.id,
            learningRecordId: saved.learningRecord.id,
            audioAssetId: asset.id,
            durationMs: asset.duration_ms ?? null,
          });
          draft.markCommitted();
          await draft.discard();
          const nextItems = activeExam.items.map(it => it.orderIndex === currentIdx ? updatedItem : it);
          enqueueItemAnalysis(activeExam.session.id, currentIdx, saved.learningRecord.id);
          onDataChanged();
          await advanceAfterItem(nextItems);
        } else {
          if (draft.snapshot().phase !== 'ready') await draft.discard().catch(() => {});
          const updatedItem = await updateMockExamItem(db, userId, activeExam.session.id, currentIdx, { status: 'skipped' });
          const nextItems = activeExam.items.map(it => it.orderIndex === currentIdx ? updatedItem : it);
          await advanceAfterItem(nextItems);
        }
      } catch {
        if (mounted.current) {
          setRunnerStage('ready_fallback');
          setError('답변을 저장하지 못했어요. 다시 Next를 눌러 주세요.');
        }
      } finally {
        savingAnswer.current = false;
        if (mounted.current) setBusy(false);
      }
    };

    const pauseAndLeave = async () => {
      intentionalStop.current = true;
      clearRunnerTimers();
      autoPlayedKey.current = null;
      await QuestionSpeechService.stopQuestionSpeech();
      if (draft.snapshot().phase !== 'ready') await draft.discard().catch(() => {});
      await updateMockExamProgress(db, userId, activeExam.session.id, { remainingSec: remainingRef.current });
      setView('home');
    };

    return (
      <Screen focus>
        <View testID="mock-exam-runner" style={[styles.runnerShell, { paddingHorizontal: gutter }]}>
          <View style={styles.examStageCard}>
            <View style={styles.runnerHeader}>
              <View>
                <Text style={styles.progressBadge} testID="mock-exam-progress">
                  Question {currentIdx + 1} of {activeExam.items.length}
                </Text>
                <Text style={ui.muted}>
                  {activeExam.session.isFreeTrial ? `무료 2문항 체험 · ${currentItem.sectionLabel}` : currentItem.sectionLabel}
                </Text>
              </View>
              <View style={styles.rowGap}>
                <Text style={styles.timerText} testID="mock-exam-timer">{formatTimer(remainingSec)}</Text>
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
            </View>

            <View style={styles.stageCenter}>
              <View style={[styles.audioOrb, (runnerStage === 'listening' || runnerStage === 'replay_wait') && styles.audioOrbListening, runnerStage !== 'submitting' && state.phase === 'recording' && styles.audioOrbRecording]}>
              {runnerStage === 'submitting' ? (
                <BrandLoader size="large" color={designColors.brandPrimary} />
              ) : (
                <Icon
                  name={runnerStage === 'listening' ? 'volume-2' : runnerStage === 'replay_wait' ? 'clock' : runnerStage === 'ready_fallback' ? 'circle' : 'mic'}
                  size={34}
                  color={runnerStage === 'listening' || runnerStage === 'replay_wait' ? colors.primary : runnerStage === 'ready_fallback' ? colors.muted : colors.danger}
                />
              )}
            </View>
            <Text testID="mock-exam-audio-status" style={styles.stageTitle}>
              {runnerStage === 'submitting'
                ? (isLast ? '답변을 저장하고 결과를 준비하고 있어요' : '답변을 저장하고 다음 문항으로 이동해요')
                : runnerStage === 'listening'
                  ? '질문을 들려드리고 있어요'
                  : runnerStage === 'replay_wait'
                    ? `다시 듣기 / 답변 준비 · ${replayWindowSec}초`
                    : state.phase === 'recording'
                      ? `답변 녹음 중 · ${recTimeText}`
                      : runnerStage === 'recording'
                        ? '녹음을 시작하고 있어요'
                        : '녹음 준비 중'}
            </Text>
            <Text style={[ui.muted, { textAlign: 'center' }]}>
              {runnerStage === 'submitting'
                ? '잠시만 기다려 주세요.'
                : runnerStage === 'listening'
                  ? '실전과 동일하게 질문 텍스트는 표시되지 않습니다.'
                  : runnerStage === 'replay_wait'
                    ? `다시 듣거나 바로 답변을 시작할 수 있어요. ${replayWindowSec}초 후 녹음이 자동으로 시작됩니다.`
                    : state.phase === 'recording'
                      ? `답변을 마친 뒤 아래 ${isLast ? 'Finish' : 'Next'} 버튼을 눌러 다음 문항으로 이동하세요.`
                      : runnerStage === 'recording'
                        ? '잠시만 기다려 주세요.'
                        : '자동 녹음을 시작하지 못했습니다. 아래 버튼으로 녹음을 시작해 주세요.'}
            </Text>
            {runnerStage === 'listening' ? (
              <ActionButton
                testID="mock-exam-stalled-retry"
                label="음성이 안 들리면 다시 듣기"
                variant="quiet"
                onPress={() => void replayStalledQuestion()}
              />
            ) : null}
            {runnerStage === 'replay_wait' ? (
              <View style={styles.stageActionRow}>
                <TouchableOpacity
                  testID="mock-exam-replay"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canReplay || busy }}
                  disabled={!canReplay || busy}
                  onPress={() => void handleReplay()}
                  style={[styles.replayBtn, (!canReplay || busy) && styles.btnDisabled]}
                >
                  <Icon name="rotate-ccw" size={16} color={canReplay ? colors.ink : colors.muted} />
                  <Text style={[styles.replayBtnText, !canReplay && { color: colors.muted }]}>
                    {`다시 듣기 (${replayWindowSec}s)`}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="mock-exam-start-record-now"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy }}
                  disabled={busy}
                  onPress={() => beginQuestionRecording(runnerGeneration.current)}
                  style={[styles.nextBtn, busy && styles.btnDisabled]}
                >
                  <Text style={styles.nextBtnText}>바로 답변 시작</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            {state.phase === 'recording' && runnerStage !== 'submitting' ? (
              <RecordingFeedbackBar
                seconds={recSeconds}
                metering={recMeter}
                recording
                compact
                showTimer={false}
                testIDPrefix="mock-exam-feedback"
              />
            ) : null}
            {runnerStage === 'ready_fallback' && state.phase !== 'recording' ? (
              <ActionButton
                testID="mock-exam-manual-record"
                label="녹음 시작"
                onPress={() => {
                  setError(null);
                  setRunnerStage('recording');
                  void draft.start(false).catch(() => setRunnerStage('ready_fallback'));
                }}
              />
            ) : null}
            {(runnerStage === 'recording' || runnerStage === 'ready_fallback') ? (
              <TouchableOpacity
                testID="mock-exam-next"
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => void handleNext()}
                style={[styles.nextBtn, { marginTop: space.xs, minWidth: 160 }, busy && styles.btnDisabled]}
              >
                {busy ? (
                  <BrandLoader size="small" color={designColors.textInverse} />
                ) : (
                  <Text style={styles.nextBtnText}>{isLast ? 'Finish' : 'Next >'}</Text>
                )}
              </TouchableOpacity>
            ) : null}
              {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            </View>
          </View>
        </View>
      </Screen>
    );
  }

  const answeredInActive = activeExam?.items.filter(i => ['recorded', 'analyzing', 'analyzed', 'retry_pending'].includes(i.status)).length ?? 0;
  const freeTrialCtaShown = !activeExam && !completedFreeTrial;

  return (
    <Screen>
      <ScrollView testID="mock-exam-home" contentContainerStyle={[styles.scrollBody, { paddingHorizontal: gutter }]}>
        <PracticeClassPicker
          triggerStyle={!goalContext.goal ? 'chip' : 'none'}
          openRequest={classPromptRequest}
          promptText="목표 반을 먼저 선택하면 모의시험 결과도 목표 기준에 맞춰 진단해 드려요."
        />

        {hasServerBilling ? (
          <View testID="mock-exam-ticket-bar" style={styles.ticketBar}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.ticketTitle}>내 모의시험 응시권</Text>
              <Text testID="mock-exam-ticket-counts" style={styles.ticketMeta}>
                {entitlementsLoading
                  ? '응시권 확인 중...'
                  : `하프 모의시험 ${halfCredits}회 · 실전 모의시험 ${fullCredits}회`}
              </Text>
            </View>
            {onOpenStore ? (
              <TouchableOpacity
                testID="mock-exam-ticket-buy"
                accessibilityRole="button"
                onPress={onOpenStore}
                style={styles.ticketBuyChip}
              >
                <Text style={styles.ticketBuyText}>구매하기</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {!activeExam ? (
          completedFreeTrial ? (
            <View testID="mock-exam-free-trial-done" style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>무료 2문항 체험 완료</Text>
                {completedFreeTrial.summaryAssessment ? (
                  <OpicGradeBadge grade={completedFreeTrial.summaryAssessment.estimatedGrade} compact testID="mock-exam-free-trial-grade" />
                ) : null}
              </View>
              <Text style={ui.muted}>
                1회 무료 체험을 마쳤어요. 미니 리포트를 다시 확인하거나 하프·실전 모의시험으로 전체 등급을 진단해 보세요.
              </Text>
              <View style={styles.rowGap}>
                <ActionButton
                  testID="mock-exam-free-trial-view-report"
                  label="무료 체험 완료 · 결과 다시 보기"
                  variant="secondary"
                  style={{ flex: 1 }}
                  onPress={() => void openReport(completedFreeTrial.session.id)}
                />
                {onOpenStore && halfCredits === 0 && fullCredits === 0 ? (
                  <ActionButton
                    testID="mock-exam-free-trial-store-cta"
                    label="응시권 보기"
                    variant="quiet"
                    onPress={onOpenStore}
                  />
                ) : null}
              </View>
            </View>
          ) : (
            <View testID="mock-exam-free-trial-card" style={styles.trialHeroCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>무료 2문항 미니 체험</Text>
                <Text style={styles.trialPill}>1회 체험</Text>
              </View>
              <Text style={ui.body}>
                실제 시험과 같은 음성 출제·녹음 흐름으로 2문항(자기소개 + 주제 1문항)을 체험하고 예상 OPIc 등급과 4대 역량 진단을 받아 보세요.
              </Text>
              <Text testID="mock-exam-free-trial-cost-note" style={styles.trialCostNote}>
                모의시험권 무료 · AI 코칭 2회 사용
              </Text>
              {hasServerBilling && aiRemaining < FREE_TRIAL_QUESTION_COUNT ? (
                <View style={{ gap: space.xs }}>
                  <Text testID="mock-exam-free-trial-insufficient" style={styles.errorText}>
                    무료 2문항 체험에는 AI 코칭 {FREE_TRIAL_QUESTION_COUNT}회가 필요해요 (현재 {aiRemaining}회 보유)
                  </Text>
                  {onOpenStore ? (
                    <ActionButton
                      testID="mock-exam-free-trial-buy"
                      label="이용권 · AI 코칭 충전하기"
                      onPress={onOpenStore}
                    />
                  ) : null}
                </View>
              ) : (
                <ActionButton
                  testID="mock-exam-free-trial-start"
                  label="무료 2문항 체험하기"
                  variant="accent"
                  busy={busy}
                  disabled={busy || allowanceLoading || !goalContext.ready}
                  onPress={prepareFreeTrialBriefing}
                />
              )}
            </View>
          )
        ) : null}

        {activeExam ? (
          <View testID="mock-exam-resume-card" style={styles.resumeCard}>
            <Text style={styles.sectionTitle}>
              {activeExam.session.isFreeTrial ? '진행 중인 무료 2문항 체험이 있어요' : '진행 중인 모의시험이 있어요'}
            </Text>
            <Text style={ui.body}>
              {mockExamSessionLabel(activeExam.session)} · {answeredInActive}/{activeExam.session.totalQuestions}문항 응답 · 남은 시간 {formatTimer(activeExam.session.remainingSec)}
            </Text>
            <Text style={ui.muted}>진행 중인 시험을 이어서 보거나 마친 뒤에만 새 모의시험을 시작할 수 있어요.</Text>
            <View style={styles.rowGap}>
              <ActionButton
                testID="mock-exam-resume"
                label={activeExam.session.isFreeTrial ? '이어서 체험 보기' : '이어서 시험 보기'}
                onPress={() => {
                  autoPlayedKey.current = null;
                  setRemainingSec(activeExam.session.remainingSec);
                  setView('runner');
                }}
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
                  label={activeExam.session.isFreeTrial ? '체험 취소' : hasServerBilling ? '시험 취소 (응시권 환불)' : '시험 취소'}
                  variant="quiet"
                  disabled={busy}
                  onPress={() => void cancelUnansweredExam(activeExam.session)}
                />
              )}
            </View>
          </View>
        ) : !surveyState.applied ? (
          <View testID="mock-exam-survey-required" style={styles.card}>
            <Text style={styles.title}>내 오픽 서베이를 먼저 설정해 주세요</Text>
            <Text style={ui.body}>
              실제 OPIc 시험은 서베이에서 선택한 주제(직업·거주·여가·취미·운동·여행)에 맞춰 문제가 출제됩니다. 서베이 설정 후 모의시험을 시작할 수 있어요.
            </Text>
            <ActionButton
              testID="mock-exam-open-survey"
              label="내 오픽 서베이 설정하기"
              variant={freeTrialCtaShown ? 'secondary' : 'primary'}
              onPress={() => onOpenSurvey?.()}
            />
          </View>
        ) : (
          <View testID="mock-exam-setup-card" style={styles.card}>
            <Text style={styles.title}>실전 OPIc 모의시험</Text>
            <Text style={ui.muted}>내 서베이({surveyInterestCount(surveyState.applied)}개 항목) 기반으로 음성 출제되며 모든 답변이 답변노트에 저장됩니다.</Text>
            <View style={styles.modeGrid}>
              <TouchableOpacity
                testID="mock-exam-mode-half"
                accessibilityRole="radio"
                accessibilityState={{ checked: mode === 'half' }}
                onPress={() => setMode('half')}
                style={[styles.modeOption, mode === 'half' && styles.modeOptionActive]}
              >
                <Text style={[styles.modeTitle, mode === 'half' && styles.modeTitleActive]}>하프 모의시험</Text>
                <Text style={styles.modeMeta}>6문항 · 15분</Text>
                {hasServerBilling ? <Text style={styles.modeCredit}>보유 {halfCredits}회</Text> : null}
              </TouchableOpacity>
              <TouchableOpacity
                testID="mock-exam-mode-full"
                accessibilityRole="radio"
                accessibilityState={{ checked: mode === 'full' }}
                onPress={() => setMode('full')}
                style={[styles.modeOption, mode === 'full' && styles.modeOptionActive]}
              >
                <Text style={[styles.modeTitle, mode === 'full' && styles.modeTitleActive]}>실전 모의시험</Text>
                <Text style={styles.modeMeta}>{mockExamQuestionCount('full', difficulty)}문항 · 40분</Text>
                {hasServerBilling ? <Text style={styles.modeCredit}>보유 {fullCredits}회</Text> : null}
              </TouchableOpacity>
            </View>

            {mode === 'full' ? (
              <View testID="mock-exam-difficulty" style={styles.diffBox}>
                <Text style={styles.diffLabel}>자가 난이도 선택 (1~2단계 12문항 · 3~6단계 15문항)</Text>
                <View style={styles.diffGrid}>
                  {([[1, 2, 3], [4, 5, 6]] as const).map((row, rowIdx) => (
                    <View key={rowIdx} style={styles.diffRow}>
                      {row.map(lv => (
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
                  ))}
                </View>
              </View>
            ) : (
              <View testID="mock-exam-half-info" style={styles.diffBox}>
                <Text style={styles.diffLabel}>하프 모의시험 구성 (난이도 무관 6문항 · 15분 고정)</Text>
                <Text style={ui.muted}>자기소개 1 + 서베이 콤보 3 + 롤플레이 2문항으로 구성돼요.</Text>
              </View>
            )}

            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}

            {hasServerBilling && selectedModeCredits <= 0 ? (
              <View style={{ gap: space.xs }}>
                <Text style={ui.muted}>
                  {mode === 'half' ? '하프 모의시험' : '실전 모의시험'} 응시권이 0회예요. 응시권을 구매하면 전 문항 AI 코칭까지 함께 받을 수 있어요.
                </Text>
                <ActionButton
                  testID="mock-exam-buy-cta"
                  label={`${mode === 'half' ? '하프' : '실전'} 모의시험권 구매하기`}
                  variant={freeTrialCtaShown ? 'secondary' : 'primary'}
                  onPress={() => onOpenStore?.()}
                />
                {hasServerBilling && isAdmin ? (
                  <ActionButton
                    testID="mock-exam-admin-start"
                    label="관리자 체험으로 준비 화면 보기"
                    variant="quiet"
                    disabled={busy || !goalContext.ready}
                    onPress={() => { setBriefingFreeTrial(false); setError(null); cleanupPrecheck(true); setView('briefing'); }}
                  />
                ) : null}
              </View>
            ) : (
              <ActionButton
                testID="mock-exam-start"
                label={`${mockExamQuestionCount(mode, difficulty)}문항 모의시험 준비하기`}
                variant={freeTrialCtaShown ? 'secondary' : 'accent'}
                busy={busy}
                disabled={busy || entitlementsLoading || !goalContext.ready}
                onPress={prepareBriefing}
              />
            )}
          </View>
        )}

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
                    {mockExamSessionLabel(item.session)} ({item.session.totalQuestions}문항)
                  </Text>
                  <View style={styles.rowGap}>
                    {item.summaryAssessment ? (
                      <OpicGradeBadge grade={item.summaryAssessment.estimatedGrade} compact testID={`mock-exam-history-grade-${item.session.id}`} />
                    ) : null}
                    <Text style={styles.badge}>응답 {item.answeredCount}/{item.session.totalQuestions}</Text>
                  </View>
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
  ticketBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    backgroundColor: designColors.bgSurface,
    borderRadius: radius.md,
    borderWidth: 0,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    ...shadows.card,
  },
  ticketTitle: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.muted },
  ticketMeta: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.ink },
  ticketBuyChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: designColors.brandPrimarySoft,
  },
  ticketBuyText: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: designColors.brandPrimary },
  card: {
    backgroundColor: designColors.bgSurface,
    borderRadius: radius.md,
    borderWidth: 0,
    padding: space.md,
    gap: space.sm,
    ...shadows.card,
  },
  resumeCard: {
    backgroundColor: designColors.brandPrimarySoft,
    borderRadius: radius.md,
    borderWidth: 0,
    padding: space.md,
    gap: space.sm,
    ...shadows.card,
  },
  trialHeroCard: {
    backgroundColor: designColors.bgSurface,
    borderRadius: radius.md,
    borderWidth: 0,
    padding: space.md,
    gap: space.sm,
    ...shadows.card,
  },
  trialPill: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colors.accentButton,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  trialCostNote: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    color: colors.inkSubtle,
    backgroundColor: designColors.bgSurfaceSubtle,
    borderWidth: 0,
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  silentNoticeBox: {
    backgroundColor: designColors.bgSurfaceSubtle,
    borderRadius: radius.sm,
    borderWidth: 0,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    marginTop: space.xs,
  },
  silentNoticeText: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.inkSubtle,
  },
  silentItemNote: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
    fontWeight: '500',
  },
  trialUpgradeCard: {
    backgroundColor: designColors.warningSoft,
    borderRadius: radius.md,
    borderWidth: 0,
    padding: space.md,
    gap: space.sm,
    ...shadows.card,
  },
  trialUpgradeTitle: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.ink,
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
    borderColor: designColors.border,
    borderRadius: radius.md,
    padding: space.md,
    gap: 2,
    backgroundColor: designColors.bgSurface,
  },
  modeOptionActive: { borderColor: designColors.brandPrimary, backgroundColor: designColors.brandPrimarySoft },
  modeTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.ink },
  modeTitleActive: { color: designColors.brandPrimary },
  modeMeta: { fontSize: 12, lineHeight: 18, color: colors.muted },
  modeCredit: { fontSize: 12, lineHeight: 18, fontWeight: '700', color: colors.primary, marginTop: 2 },
  diffBox: { gap: space.xs },
  diffLabel: { fontSize: 12, lineHeight: 18, color: colors.muted },
  diffGrid: { gap: 8 },
  diffRow: { flexDirection: 'row', gap: 8 },
  diffPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSubtle,
  },
  diffPillActive: { backgroundColor: designColors.brandPrimarySoft, borderColor: designColors.brandPrimary },
  diffPillText: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.ink },
  diffPillTextActive: { color: designColors.brandPrimary, fontWeight: '700' },
  briefRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  briefValue: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.ink },
  linkText: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: colors.primary },
  checkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  checkPill: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colors.muted,
    backgroundColor: colors.surfaceSubtle,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  checkPillOk: { color: colors.primary, backgroundColor: colors.soft },
  checkPillError: { color: colors.danger, backgroundColor: colors.dangerSoft },
  runnerShell: { flex: 1, paddingTop: space.sm, paddingBottom: space.lg },
  runnerHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingBottom: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  timerText: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  progressBadge: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.ink },
  pauseBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: colors.soft },
  pauseBtnText: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.ink },
  examStageCard: {
    flex: 1,
    backgroundColor: designColors.bgSurface,
    borderRadius: radius.lg,
    borderWidth: 0,
    padding: space.lg,
    ...shadows.card,
  },
  stageCenter: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
  },
  audioOrb: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: designColors.bgSurfaceSubtle,
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioOrbListening: { backgroundColor: designColors.brandPrimarySoft },
  audioOrbRecording: { backgroundColor: designColors.dangerSoft },
  stageTitle: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  meterTrack: { width: '100%', height: 6, borderRadius: 3, backgroundColor: colors.surfaceSubtle, overflow: 'hidden' },
  meterFill: { height: '100%', backgroundColor: colors.accent, borderRadius: 3 },
  stageActionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: space.sm, marginTop: space.xs },
  replayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    minHeight: 48,
  },
  replayBtnText: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.ink },
  nextBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: designColors.brandPrimary,
    minHeight: 48,
    minWidth: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.surface },
  btnDisabled: { opacity: 0.45 },
  statsGrid: { flexDirection: 'row', gap: space.sm },
  statBox: { flex: 1, backgroundColor: colors.surfaceSubtle, borderRadius: radius.sm, padding: space.sm, gap: 2 },
  statLabel: { fontSize: 11, lineHeight: 16, color: colors.muted },
  statValue: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.ink },
  bodyLine: { fontSize: 13, lineHeight: 20, color: colors.inkSubtle },
  coachingLine: { fontSize: 13, lineHeight: 20, color: colors.ink, fontWeight: '500' },
  sectionDivider: { height: 1, backgroundColor: colors.line, marginVertical: space.xs },
  analyzingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: designColors.brandPrimarySoft,
    borderRadius: radius.md,
    borderWidth: 0,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  analyzingText: { flex: 1, fontSize: 13, lineHeight: 19, fontWeight: '700', color: colors.primary },
  reportActionsRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  itemHeader: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.ink },
  promptSmall: { fontSize: 13, lineHeight: 19, color: colors.inkSubtle },
  coachingNote: { fontSize: 13, lineHeight: 19, color: colors.primary, fontWeight: '500' },
  errorText: { fontSize: 13, lineHeight: 19, color: colors.danger, textAlign: 'center' },
});
