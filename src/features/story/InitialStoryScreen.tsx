import { FeedbackBugReport } from './FeedbackBugReport';
import { feedbackFailure } from './feedbackFailure';
import { getVaultSession, getScopedRecording } from '../../accounts/learningAccess';
import type { AccountExperienceHandle } from '../../accounts/accountExperience';
import type { AuthenticatedAccount } from '../../accounts/authProvider';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Check, RefreshCw, SlidersHorizontal, Volume2 } from 'lucide-react-native';
import { AppButton, BrandLoader, NavTrigger, SurfaceCard } from '../../components/ui';
import { colors, iconSpec, layout as designLayout, radius, spacing, typography } from '../../theme/tokens';
import { ModalSafeAreaProvider, PageScroll, Screen } from '../../ui/primitives';
import { IDatabase } from '../../data/databaseInterface';
import { QuestionFamily, QuestionVariant } from '../../domain/types';
import { RegisterLeaveGuard } from '../../services/recordingDraft';
import { executeLearningPipeline, PipelineError, PipelineStage } from '../../services/learningPipelineService';
import { createGatewayAiProviders } from '../../ai/adapters/gatewayAiProvider';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import { useAiDisclosure } from '../settings/AiDataDisclosure';
import { getLearningProgressCopy } from '../ux/learnerCopy';
import { SpeakingSubmission } from './speakingSubmission';
import { resolveSpeakingEntry } from '../home/resolveSpeakingEntry';
import { useRecordingDraft } from '../../ui/useRecordingDraft';
import { notifyBetaChange, syncBetaCompletions } from '../../services/betaParticipationService';
import { ensureSpeakingAllowance } from '../../services/speakingAllowanceService';
import { RecorderPanel } from '../../ui/RecorderPanel';
import { AccountStatusHeader } from '../profile/AccountStatusHeader';
import { useAiCoachingAllowance } from '../profile/useAiCoachingAllowance';
import { createCostInvocationId } from '../../ai/contracts/costTrace';
import { AnswerFlowHint } from './AnswerFlowHint';
import { QuestionMetadata } from '../../ui/QuestionMetadata';
import { usePracticeGoal } from '../goals/PracticeGoalContext';
import { PracticeGoalLabel } from '../goals/PracticeGoalLabel';
import { PracticeClassPicker } from '../goals/PracticeClassPicker';
import type { PracticeGoal } from '../../domain/practiceGoal';
import { DailyRetentionStrip } from '../home/DailyRetentionStrip';
import { SpeechRateControl } from '../../ui/SpeechRateControl';

interface InitialStoryScreenProps {
  showAccountHeader?: boolean;
  accountIdentity?: Pick<AuthenticatedAccount, 'email' | 'displayName'> | null;
  accountExperience?: AccountExperienceHandle;
  localOnly?: boolean;
  onOpenNotes?: () => void;
  onOpenSubscription?: () => void;
  onRequestLogin?: () => void;
  onOpenSurvey?: () => void;
  retentionRefreshKey?: number;
  onOpenCramGuide?: () => void;
  pinnedSourceLabel?: string;
  onReturnToCram?: () => void;
  db: IDatabase;
  userId: string;
  family: QuestionFamily;
  variant: QuestionVariant;
  active: boolean;
  registerLeaveGuard: RegisterLeaveGuard;
  onNextQuestion: () => void | Promise<void>;
  discoveryBusy?: boolean;
  hasAlternative?: boolean;
  beforeRecord?: () => Promise<void>;
  onLocalRecordingSaved?: (noteId: string, recordId: string) => void;
  onSubmissionSettled?: (error: unknown, jobId?: string | null) => void;
  onCancelAdditional?: () => void;
  onStorySaved: (noteId: string, learningRecordId: string) => void;
}

/** The Speaking destination itself always records a NEW answer, including existing notes. */
export const InitialStoryScreen: React.FC<InitialStoryScreenProps> = ({
  showAccountHeader = true,
  accountIdentity,
  accountExperience,
  localOnly = false,
  onOpenSubscription,
  onRequestLogin,
  onOpenSurvey,
  retentionRefreshKey = 0,
  pinnedSourceLabel,
  onReturnToCram,
  db,
  userId,
  family,
  variant,
  active,
  registerLeaveGuard,
  onNextQuestion,
  onStorySaved,
  discoveryBusy = false,
  hasAlternative = true,
  beforeRecord,
  onSubmissionSettled,
  onCancelAdditional,
  onLocalRecordingSaved,
}) => {
  const disclosure = useAiDisclosure(false, true);
  const goalContext = usePracticeGoal();
  const recordingGoal = useRef<PracticeGoal | null>(null);
  const localPracticeOnly = localOnly && (!accountExperience || accountExperience.state.connectionOnly === true);
  const attemptedAsset = useRef<string | null>(null);
  const submissionRef = useRef(new SpeakingSubmission());
  const disclosurePending = useRef(false);
  const localSavePending = useRef(false);
  const nextQuestionPending = useRef(false);
  const costInvocation = useRef<{ assetId: string; id: string } | null>(null);
  const [switchingQuestion, setSwitchingQuestion] = useState(false);
  const { draft, state } = useRecordingDraft(
    'initial_story',
    active,
    registerLeaveGuard,
    () => localSavePending.current || disclosurePending.current || submissionRef.current.isBusy,
    false,
    db,
  );
  const [progress, setProgress] = useState<string | null>(null);
  const [progressStage, setProgressStage] = useState<PipelineStage | null>(null);
  const [error, setError] = useState<PipelineError | null>(null);
  const [meaning, setMeaning] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [savingLocal, setSavingLocal] = useState(false);
  const [localSaveError, setLocalSaveError] = useState('');
  const window = useWindowDimensions();
  const compactHeight = window.height < 800;
  const coaching = useAiCoachingAllowance({
    accountExperience,
    authenticated: Boolean(accountIdentity),
    localOnly,
    active,
  });
  const displayedAllowance = coaching.allowance;
  const displayedRemaining = coaching.remaining;
  const [quotaOpen, setQuotaOpen] = useState(false);
  const [classPromptRequest, setClassPromptRequest] = useState(0);
  const recordingExhausted = !localPracticeOnly && !!(displayedAllowance?.exhausted || displayedAllowance?.remaining === 0);
  useEffect(() => {
    if (!active || !recordingExhausted) setQuotaOpen(false);
  }, [active, recordingExhausted]);

  const requestRecording = () => {
    if (!active || !goalContext.ready) return false;
    if (goalContext.available && !goalContext.goal) {
      setClassPromptRequest(n => n + 1);
      return false;
    }
    if (localPracticeOnly) return true;
    if (recordingExhausted) {
      setQuotaOpen(true);
      return false;
    }
    return true;
  };
  const retrySameAsset = !!state.asset && attemptedAsset.current === state.asset.id;
  const editable = state.phase === 'ready' && !progress && !discoveryBusy && !switchingQuestion;

  useEffect(() => {
    const listener = QuestionSpeechService.addStateListener(event => setListening(event.state === 'speaking'));
    const background = AppState.addEventListener('change', value => {
      if (value !== 'active') void QuestionSpeechService.stopQuestionSpeech();
    });
    if (!active) void QuestionSpeechService.stopQuestionSpeech();
    return () => {
      listener.remove();
      background.remove();
      void QuestionSpeechService.stopQuestionSpeech();
    };
  }, [active]);

  const nextQuestion = async () => {
    if (nextQuestionPending.current || discoveryBusy || !hasAlternative || draft.snapshot().phase !== 'ready') return;
    nextQuestionPending.current = true;
    setSwitchingQuestion(true);
    try {
      await QuestionSpeechService.stopQuestionSpeech();
      if (draft.snapshot().phase === 'ready') await onNextQuestion();
    } catch {
      setSpeechError('질문을 바꾸지 못했어요. 다시 시도해 주세요.');
    } finally {
      nextQuestionPending.current = false;
      setSwitchingQuestion(false);
    }
  };

  const submit = async () => {
    if (
      localPracticeOnly ||
      error ||
      (displayedRemaining === 0 && !retrySameAsset) ||
      !state.asset ||
      state.phase !== 'recorded' ||
      submissionRef.current.isBusy ||
      submissionRef.current.isCompleted ||
      disclosurePending.current
    ) {
      return;
    }
    disclosurePending.current = true;
    try {
      await disclosure.run(async () => {
        setError(null);
        setProgressStage('transcribing');
        setProgress('답변을 정리하고 있어요...');
        let submissionError: unknown = null;
        let preparedJobId: string | null = null;
        const scope = getVaultSession(db);
        try {
          if (scope && scope.snapshot.ownerKey !== 'guest') {
            preparedJobId = await scope.learning.prepareNewAnswer({
              family,
              variant,
              requestedStyle: 'simple',
              practiceGoal: recordingGoal.current,
              recording: getScopedRecording(db, state.asset!),
            });
          }
          const dispatch = async () => {
            attemptedAsset.current = state.asset!.id;
            await submissionRef.current.submit(
              () => {
                const previous = costInvocation.current?.assetId === state.asset!.id ? costInvocation.current.id : undefined;
                const invocationId = createCostInvocationId();
                costInvocation.current = { assetId: state.asset!.id, id: invocationId };
                return executeLearningPipeline({
                  db,
                  userId,
                  family,
                  variant,
                  audioAsset: state.asset!,
                  requestedStyle: 'simple',
                  practiceGoal: recordingGoal.current,
                  costInvocationId: invocationId,
                  costRetryKind: previous ? 'manual' : 'initial',
                  costRetryOfInvocationId: previous,
                  providers: accountExperience
                    ? createGatewayAiProviders(undefined, { session: accountExperience.controller.vault })
                    : createGatewayAiProviders(),
                  onProgress: stage => {
                    setProgressStage(stage);
                    setProgress(getLearningProgressCopy(stage));
                  },
                });
              },
              result => {
                draft.markCommitted();
                onStorySaved(result.note.id, result.learningRecord.id);
              },
            );
          };
          if (accountExperience) {
            await accountExperience.controller.runAnswer(attemptedAsset.current === state.asset!.id, dispatch);
          } else {
            await ensureSpeakingAllowance();
            await syncBetaCompletions(db);
            await dispatch();
          }
        } catch (cause: any) {
          submissionError = cause;
          if (preparedJobId && scope && scope.snapshot.ownerKey !== 'guest') {
            try {
              await scope.learning.archiveSubmission(preparedJobId);
            } catch {}
            draft.markCommitted();
          }
          setError(cause instanceof PipelineError ? cause : new PipelineError('asr_error', cause?.message || String(cause), 1, cause));
        } finally {
          setProgress(null);
          setProgressStage(null);
          notifyBetaChange();
          onSubmissionSettled?.(submissionError, preparedJobId);
        }
      });
    } finally {
      disclosurePending.current = false;
    }
  };

  const saveLocal = async () => {
    if (!active || !localPracticeOnly || localSavePending.current || state.phase !== 'recorded' || !state.asset || state.committed) return;
    localSavePending.current = true;
    setSavingLocal(true);
    setLocalSaveError('');
    try {
      const scope = getVaultSession(db);
      if (!scope) throw Error('LOCAL_VAULT_REQUIRED');
      scope.assertActive();
      const result = await scope.learning.saveLocalSpokenAnswer({
        familyId: family.id,
        variantId: variant.id,
        promptSnapshot: variant.prompt_en,
        variantVersion: variant.variant_version,
        practiceGoal: recordingGoal.current,
        recording: getScopedRecording(db, state.asset),
      });
      scope.assertActive();
      draft.markCommitted();
      onLocalRecordingSaved?.(result.note.id, result.learningRecord.id);
    } catch {
      setLocalSaveError(
        draft.snapshot().committed
          ? '녹음은 저장됐어요. 답변노트에서 확인해 주세요.'
          : '녹음을 저장하지 못했어요. 현재 녹음은 남아 있어요. 다시 시도해 주세요.',
      );
    } finally {
      localSavePending.current = false;
      setSavingLocal(false);
    }
  };

  const errorCopy = error ? feedbackFailure(error) : null;
  const activeGoal = state.phase === 'ready' ? goalContext.goal : recordingGoal.current;

  return (
    <Screen focus>
      <PageScroll contentContainerStyle={compactHeight ? styles.compactScroll : styles.defaultScroll}>
        {showAccountHeader ? (
          <AccountStatusHeader
            inset={false}
            showAllowanceBadge
            identity={accountIdentity}
            allowance={displayedAllowance}
            remaining={displayedRemaining}
            loading={coaching.loading}
            onRequestLogin={onRequestLogin}
          />
        ) : null}

        {!onCancelAdditional ? (
          <DailyRetentionStrip
            db={db}
            userId={userId}
            active={active}
            refreshKey={retentionRefreshKey}
          />
        ) : null}

        {pinnedSourceLabel && onReturnToCram ? (
          <View testID="pinned-cram-banner" style={styles.pinnedBanner}>
            <Text numberOfLines={1} style={styles.pinnedBannerText}>{pinnedSourceLabel}</Text>
            <NavTrigger
              kind="push"
              testID="pinned-cram-back"
              label="벼락치기로 돌아가기"
              active
              onPress={onReturnToCram}
              style={styles.pinnedBannerTrigger}
              textStyle={styles.pinnedBannerTriggerText}
            />
          </View>
        ) : null}

        <SurfaceCard compact={compactHeight} style={styles.questionCard}>
          <QuestionMetadata
            family={family}
            variant={variant}
            title={family.title_ko || '오늘의 질문'}
            compact={compactHeight}
          />
          <Text style={[styles.questionText, compactHeight && styles.compactQuestionText]}>
            {variant.prompt_en}
          </Text>
          {meaning ? (
            <View style={styles.meaningBox}>
              <Text style={styles.meaningText}>{variant.meaning_ko}</Text>
            </View>
          ) : null}
          <View style={styles.questionToolbar}>
            <View style={styles.audioGroup}>
              <AppButton
                label={listening ? '중지' : '듣기'}
                accessibilityLabel={listening ? '질문 듣기 중지' : '질문 듣기'}
                variant="secondary"
                size="sm"
                leftIcon={
                  <Volume2
                    size={15}
                    strokeWidth={iconSpec.strokeWidth}
                    color={!editable ? colors.disabledText : colors.textPrimary}
                    accessible={false}
                  />
                }
                disabled={!editable}
                testID="home-listen-question"
                onPress={() =>
                  void (async () => {
                    try {
                      if (listening) await QuestionSpeechService.stopQuestionSpeech();
                      else await QuestionSpeechService.speakQuestion(variant.prompt_en);
                    } catch {
                      setSpeechError('이 기기에서는 질문 음성을 재생할 수 없습니다.');
                    }
                  })()
                }
              />
              <SpeechRateControl
                compact
                disabled={!editable}
                testIDPrefix="home-speech-rate"
                onChange={rate => {
                  if (listening) {
                    void QuestionSpeechService.speakQuestion(variant.prompt_en, { rate }).catch(() => {});
                  }
                }}
              />
            </View>
            <View style={styles.assistGroup}>
              <NavTrigger
                kind="sheet"
                label="뜻"
                active={meaning}
                expanded={meaning}
                accessibilityLabel={meaning ? '뜻 숨기기' : '뜻 보기'}
                onPress={() => setMeaning(!meaning)}
                style={styles.toolbarTrigger}
              />
              <AnswerFlowHint
                family={family}
                variant={variant}
                available={
                  active &&
                  (state.phase === 'ready' || state.phase === 'paused') &&
                  !progress &&
                  !discoveryBusy &&
                  !switchingQuestion &&
                  !savingLocal &&
                  !quotaOpen
                }
              />
            </View>
          </View>
          {speechError ? <Text style={styles.errorText}>{speechError}</Text> : null}
          {activeGoal ? (
            <PracticeGoalLabel
              goal={activeGoal}
              compact
              divider
              onPressClass={
                state.phase === 'ready' && goalContext.available && goalContext.ready
                  ? () => setClassPromptRequest(n => n + 1)
                  : undefined
              }
            />
          ) : goalContext.available && goalContext.ready && !goalContext.error ? (
            <View style={styles.unsetGoalRow}>
              <NavTrigger
                kind="push"
                label="목표 반 선택"
                testID="practice-class-chip"
                onPress={() => setClassPromptRequest(n => n + 1)}
                style={styles.unsetGoalTrigger}
              />
            </View>
          ) : null}
          <PracticeClassPicker
            triggerStyle="none"
            openRequest={classPromptRequest}
            promptText="목표 반을 먼저 선택하면 문장 수와 시간에 맞춰 코칭해 드려요."
          />
          {goalContext.error ? (
            <View style={styles.goalErrorRow}>
              <Text style={styles.mutedText}>연습 목표를 확인하지 못했어요.</Text>
              <AppButton label="다시 확인" variant="ghost" size="sm" onPress={goalContext.reload} />
            </View>
          ) : null}
        </SurfaceCard>

        {onCancelAdditional ? (
          <View style={styles.additionalRow}>
            <Text style={styles.mutedText}>같은 질문에 새 답변을 남겨요.</Text>
            <AppButton
              testID="additional-answer-cancel"
              label="답변노트로 돌아가기"
              variant="ghost"
              size="sm"
              onPress={onCancelAdditional}
            />
          </View>
        ) : null}
        {!accountExperience && displayedRemaining === 0 && !displayedAllowance ? (
          <Text style={styles.mutedText}>
            무료 AI 코칭 횟수를 모두 사용했어요. 저장된 답변노트와 연습은 계속 무료로 이용할 수 있어요.
          </Text>
        ) : null}

        <View style={styles.actionZone}>
          {progress ? (() => {
            const activeStepIdx = progressStage === 'persisting' ? 2 : progressStage === 'generating_answer' || progressStage === 'analyzing_practice' ? 1 : 0;
            const progressSteps = ['1 음성 확인', '2 추천 답변', '3 노트 저장'];
            return (
              <SurfaceCard testID="speaking-progress-card" style={styles.progressCard}>
                <BrandLoader centered size="large" />
                <View style={styles.progressStepRow}>
                  {progressSteps.map((label, idx) => {
                    const isDone = idx < activeStepIdx;
                    const isCurrent = idx === activeStepIdx;
                    return (
                      <View
                        key={label}
                        style={[
                          styles.progressStepChip,
                          (isCurrent || isDone) && styles.progressStepChipActive,
                        ]}
                      >
                        {isDone ? (
                          <Check
                            size={12}
                            strokeWidth={iconSpec.strokeWidth}
                            color={colors.brandPrimary}
                            accessible={false}
                          />
                        ) : null}
                        <Text
                          style={[
                            styles.progressStepText,
                            (isCurrent || isDone) && styles.progressStepTextActive,
                          ]}
                        >
                          {label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <Text style={styles.progressText}>{progress}</Text>
                <Text style={styles.progressEta}>보통 10~15초 정도 걸려요</Text>
              </SurfaceCard>
            );
          })() : (
            <RecorderPanel
              draft={draft}
              state={state}
              active={active}
              compact={compactHeight}
              readyPrompt="영어로 막히면 한국어로 말해도 돼요."
              goalSeconds={recordingGoal.current?.seconds}
              disabled={discoveryBusy || switchingQuestion || savingLocal || !goalContext.ready}
              beforeStart={async () => {
                if (nextQuestionPending.current || discoveryBusy) throw new Error('QUESTION_SELECTION_IN_PROGRESS');
                await beforeRecord?.();
                await resolveSpeakingEntry(db, userId, family, variant);
                if (!goalContext.ready) throw Error('PRACTICE_GOAL_UNAVAILABLE');
                recordingGoal.current = goalContext.goal ? { ...goalContext.goal } : null;
                setError(null);
              }}
              onRequestStart={requestRecording}
              confirmStop={false}
              onSubmit={localPracticeOnly ? undefined : submit}
              onRepeatPractice={
                localPracticeOnly
                  ? async () => {
                      await draft.discard();
                      setLocalSaveError('');
                    }
                  : undefined
              }
              submitDisabled={!!error || (displayedRemaining === 0 && !retrySameAsset)}
            />
          )}

          {localPracticeOnly ? (
            <View testID="local-speaking-home" style={styles.localSaveWrap}>
              {state.phase === 'recorded' && !state.committed ? (
                <AppButton
                  testID="local-recording-save"
                  label="녹음 저장"
                  variant="primary"
                  fullWidth
                  leftIcon={
                    <Check
                      size={16}
                      strokeWidth={iconSpec.strokeWidth}
                      color={colors.textInverse}
                      accessible={false}
                    />
                  }
                  busy={savingLocal}
                  onPress={() => void saveLocal()}
                />
              ) : null}
              {localSaveError ? (
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {localSaveError}
                </Text>
              ) : null}
            </View>
          ) : null}

          {state.phase === 'ready' && !progress ? (
            <View style={styles.discoveryRow}>
              <AppButton
                label="다른 질문"
                variant="secondary"
                size="sm"
                leftIcon={
                  <RefreshCw
                    size={15}
                    strokeWidth={iconSpec.strokeWidth}
                    color={!editable || !hasAlternative ? colors.disabledText : colors.textPrimary}
                    accessible={false}
                  />
                }
                disabled={!editable || !hasAlternative}
                testID="discovery-next"
                onPress={() => void nextQuestion()}
              />
              {onOpenSurvey ? (
                <NavTrigger
                  kind="push"
                  label="서베이·주제"
                  leftIcon={
                    <SlidersHorizontal
                      size={15}
                      strokeWidth={iconSpec.strokeWidth}
                      color={!editable ? colors.disabledText : colors.textSecondary}
                      accessible={false}
                    />
                  }
                  disabled={!editable}
                  testID="discovery-survey"
                  onPress={onOpenSurvey}
                />
              ) : null}
            </View>
          ) : null}
        </View>

        {errorCopy ? (
          <View style={styles.alertCard} accessibilityRole="alert">
            <Text style={styles.alertTitle}>AI 코칭을 마치지 못했어요</Text>
            <Text style={styles.alertMessage}>{errorCopy.message}</Text>
            <FeedbackBugReport
              reporter={accountExperience?.controller}
              screen="recording-feedback"
              code={errorCopy.code}
              contextKey={state.asset?.id ?? variant.id}
            />
          </View>
        ) : null}
      </PageScroll>

      {active && recordingExhausted && quotaOpen ? (
        <Modal
          testID="speaking-quota-dialog"
          visible
          transparent
          animationType="none"
          onRequestClose={() => setQuotaOpen(false)}
        >
          <ModalSafeAreaProvider>
            <View style={styles.quotaScrim}>
              <View style={styles.quotaCard} accessibilityViewIsModal>
                <ScrollView contentContainerStyle={styles.quotaContent}>
                  <Text testID="speaking-quota-title" accessibilityRole="header" style={styles.quotaTitle}>
                    {displayedAllowance?.model === 'credit-packs'
                      ? 'AI 코칭 횟수를 모두 사용했어요.'
                      : '이번 달 AI 코칭을 모두 사용했어요.'}
                  </Text>
                  <Text
                    testID="speaking-quota-balance"
                    accessibilityLabel={
                      displayedAllowance?.model === 'credit-packs'
                        ? 'AI 코칭 0회 남음'
                        : `AI 코칭 0 / ${displayedAllowance?.total}회 남음`
                    }
                    style={styles.quotaBalance}
                  >
                    {displayedAllowance?.model === 'credit-packs'
                      ? '0회 남음'
                      : `0 / ${displayedAllowance?.total}`}
                  </Text>
                  <Text style={styles.quotaMessage}>
                    여기까지 잘 오셨어요. 저장된 답변노트와 말하기 연습은 계속 무료예요. AI 코칭이 더 필요하면 이용권을 충전해 이어서 받을 수 있어요.
                  </Text>
                  {(displayedAllowance?.model === 'credit-packs' || displayedAllowance?.plan === 'free') &&
                  onOpenSubscription ? (
                    <AppButton
                      testID="speaking-quota-subscribe"
                      label={displayedAllowance?.model === 'credit-packs' ? '횟수권 보기' : '구독하러 가기'}
                      variant="primary"
                      fullWidth
                      onPress={() => {
                        setQuotaOpen(false);
                        onOpenSubscription();
                      }}
                    />
                  ) : null}
                  <AppButton
                    testID="speaking-quota-close"
                    label="닫기"
                    variant="secondary"
                    fullWidth
                    onPress={() => setQuotaOpen(false)}
                  />
                </ScrollView>
              </View>
            </View>
          </ModalSafeAreaProvider>
        </Modal>
      ) : null}
      {disclosure.notice}
    </Screen>
  );
};

const styles = StyleSheet.create({
  defaultScroll: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.xl,
  },
  compactScroll: {
    paddingTop: spacing.xxs,
    paddingBottom: spacing.sm,
  },
  questionCard: {
    marginVertical: spacing.sm,
    gap: spacing.md,
  },
  questionText: {
    ...typography.questionEn,
    color: colors.textPrimary,
  },
  compactQuestionText: {
    fontSize: 19,
    lineHeight: 27,
  },
  meaningBox: {
    backgroundColor: colors.bgSurfaceSubtle,
    borderRadius: radius.md,
    borderWidth: 0,
    padding: spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.brandPrimary,
  },
  meaningText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  questionToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  audioGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  assistGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  toolbarTrigger: {
    minHeight: 38,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  unsetGoalRow: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.sm,
    alignItems: 'flex-start',
  },
  unsetGoalTrigger: {
    minHeight: 36,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  goalErrorRow: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  additionalRow: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
  mutedText: {
    ...typography.caption,
    color: colors.textMuted,
    flexShrink: 1,
  },
  actionZone: {
    minHeight: designLayout.recordingZoneMinHeight,
    justifyContent: 'flex-start',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  progressCard: {
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  progressStepRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  progressStepChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 0,
    backgroundColor: colors.bgSurfaceSubtle,
  },
  progressStepChipActive: {
    backgroundColor: colors.brandPrimarySoft,
  },
  progressStepText: {
    ...typography.micro,
    color: colors.textMuted,
  },
  progressStepTextActive: {
    color: colors.brandPrimary,
    fontWeight: '700',
  },
  progressText: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  progressEta: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  localSaveWrap: {
    gap: spacing.xs,
  },
  discoveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: spacing.sm,
  },
  pinnedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginBottom: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 0,
    backgroundColor: colors.brandPrimarySoft,
  },
  pinnedBannerText: {
    flex: 1,
    minWidth: 0,
    ...typography.micro,
    color: colors.brandPrimary,
  },
  pinnedBannerTrigger: {
    flexShrink: 0,
    minHeight: 36,
    paddingHorizontal: spacing.xs,
    paddingVertical: 0,
  },
  pinnedBannerTriggerText: {
    ...typography.micro,
    color: colors.brandPrimary,
  },
  alertCard: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.lg,
    borderWidth: 0,
    padding: spacing.lg,
    marginVertical: spacing.md,
    gap: spacing.xs,
  },
  alertTitle: {
    ...typography.sectionTitle,
    color: colors.danger,
  },
  alertMessage: {
    ...typography.body,
    color: colors.textPrimary,
  },
  quotaScrim: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
    backgroundColor: colors.scrim,
  },
  quotaCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    borderRadius: radius.xl,
    backgroundColor: colors.bgSurface,
    overflow: 'hidden',
  },
  quotaContent: {
    padding: spacing.xxl,
    gap: spacing.lg,
  },
  quotaTitle: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  quotaBalance: {
    fontSize: 36,
    lineHeight: 46,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  quotaMessage: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
});
