import {FeedbackBugReport} from './FeedbackBugReport';
import {feedbackFailure} from './feedbackFailure';
import {getVaultSession,getScopedRecording} from '../../accounts/learningAccess';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {AuthenticatedAccount} from '../../accounts/authProvider';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { ActionButton, Icon, PageScroll, Screen, ui } from '../../ui/primitives';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';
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
import { onBetaChange, notifyBetaChange, syncBetaCompletions } from '../../services/betaParticipationService';
import { getSpeakingAllowance, ensureSpeakingAllowance } from '../../services/speakingAllowanceService';
import { AllowanceView } from '../../commerce/billing/allowancePolicy';
import { RecorderPanel } from '../../ui/RecorderPanel';
import {AccountStatusHeader} from '../profile/AccountStatusHeader';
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
  showAccountHeader?:boolean; accountIdentity?:Pick<AuthenticatedAccount,'email'|'displayName'>|null; accountExperience?:AccountExperienceHandle; localOnly?: boolean; onOpenNotes?:()=>void; onOpenSubscription?:()=>void; onRequestLogin?:()=>void; onOpenSurvey?:()=>void;
  retentionRefreshKey?: number; onOpenCramGuide?: () => void; pinnedSourceLabel?: string; onReturnToCram?: () => void;
  db: IDatabase; userId: string; family: QuestionFamily; variant: QuestionVariant;
  active: boolean; registerLeaveGuard: RegisterLeaveGuard; onNextQuestion: () => void | Promise<void>;
  discoveryBusy?: boolean; hasAlternative?: boolean; beforeRecord?: () => Promise<void>;
  onLocalRecordingSaved?:(noteId:string,recordId:string)=>void;
  onSubmissionSettled?:(error:unknown,jobId?:string|null)=>void; onCancelAdditional?:()=>void;
  onStorySaved: (noteId: string, learningRecordId: string) => void;
}

/** The Speaking destination itself always records a NEW answer, including existing notes. */
export const InitialStoryScreen: React.FC<InitialStoryScreenProps> = ({
  showAccountHeader=true,accountIdentity,accountExperience,localOnly=false,onOpenNotes,onOpenSubscription,onRequestLogin,onOpenSurvey,retentionRefreshKey=0,onOpenCramGuide,pinnedSourceLabel,onReturnToCram,db, userId, family, variant, active, registerLeaveGuard, onNextQuestion, onStorySaved, discoveryBusy = false, hasAlternative = true, beforeRecord,onSubmissionSettled,onCancelAdditional,onLocalRecordingSaved,
}) => {
  const disclosure = useAiDisclosure(false,true);
  const goalContext=usePracticeGoal();
  const recordingGoal=useRef<PracticeGoal|null>(null);
  // Readiness is transient: a signed-in account must not turn into a local-only
  // recorder during refresh/offline errors. The submit preflight still owns AI authority.
  const localPracticeOnly=localOnly&&(!accountExperience||accountExperience.state.connectionOnly===true);
  const attemptedAsset=useRef<string|null>(null);
  const submissionRef = useRef(new SpeakingSubmission());
  const disclosurePending = useRef(false),localSavePending=useRef(false);
  const nextQuestionPending = useRef(false);
  const costInvocation = useRef<{ assetId: string; id: string } | null>(null);
  const [switchingQuestion, setSwitchingQuestion] = useState(false);
  const { draft, state } = useRecordingDraft('initial_story', active, registerLeaveGuard,
    () => localSavePending.current || disclosurePending.current || submissionRef.current.isBusy, false, db);
  const [progress, setProgress] = useState<string | null>(null), [progressStage, setProgressStage] = useState<PipelineStage | null>(null), [error, setError] = useState<PipelineError | null>(null);
  const [meaning, setMeaning] = useState(false), [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [savingLocal,setSavingLocal]=useState(false),[localSaveError,setLocalSaveError]=useState('');
  const window = useWindowDimensions();
  const layout = layoutForWindow(window.width);
  const compactHeight = window.height < 800;
  const compactWide = compactHeight && window.width >= 500;
  const [remaining,setRemaining]=useState<number|null>(null);
  const [accountAllowance,setAccountAllowance]=useState<AllowanceView|null>(null);
  useEffect(()=>{if(localOnly||accountExperience)return;let mounted=true;const refresh=()=>{void getSpeakingAllowance().then(s=>{if(mounted){setRemaining(s.remaining);setAccountAllowance(s.account);}}).catch(()=>{if(mounted){setRemaining(null);setAccountAllowance(null);}});};if(active)refresh();const remove=onBetaChange(refresh);return()=>{mounted=false;remove();};},[active,localOnly,accountExperience]);
  const displayedAllowance=accountExperience?accountExperience.state.allowance:accountAllowance;
  const displayedRemaining=accountExperience?displayedAllowance?.remaining??null:remaining;
  const [quotaOpen,setQuotaOpen]=useState(false);
  const [classPromptRequest,setClassPromptRequest]=useState(0);
  const recordingExhausted=!localPracticeOnly&&!!(displayedAllowance?.exhausted||displayedAllowance?.remaining===0);
  useEffect(()=>{if(!active||!recordingExhausted)setQuotaOpen(false);},[active,recordingExhausted]);
  const requestRecording=()=>{
    if(!active||!goalContext.ready)return false;
    if(goalContext.available&&!goalContext.goal){setClassPromptRequest(n=>n+1);return false;}
    if(localPracticeOnly)return true;
    if(recordingExhausted){setQuotaOpen(true);return false;}
    return true;
  };
  const retrySameAsset=!!state.asset&&attemptedAsset.current===state.asset.id;
  const editable = state.phase === 'ready' && !progress && !discoveryBusy && !switchingQuestion;

  useEffect(() => {
    const listener = QuestionSpeechService.addStateListener(event => setListening(event.state === 'speaking'));
    const background = AppState.addEventListener('change', value => { if (value !== 'active') void QuestionSpeechService.stopQuestionSpeech(); });
    if (!active) void QuestionSpeechService.stopQuestionSpeech();
    return () => { listener.remove(); background.remove(); void QuestionSpeechService.stopQuestionSpeech(); };
  }, [active]);

  const nextQuestion = async () => {
    if (nextQuestionPending.current || discoveryBusy || !hasAlternative || draft.snapshot().phase !== 'ready') return;
    nextQuestionPending.current = true; setSwitchingQuestion(true);
    try {
      await QuestionSpeechService.stopQuestionSpeech();
      if (draft.snapshot().phase === 'ready') await onNextQuestion();
    } catch { setSpeechError('질문을 바꾸지 못했어요. 다시 시도해 주세요.'); }
    finally { nextQuestionPending.current = false; setSwitchingQuestion(false); }
  };
  const submit = async () => {
    if (localPracticeOnly || error || (displayedRemaining === 0&&!retrySameAsset) || !state.asset || state.phase !== 'recorded' || submissionRef.current.isBusy || submissionRef.current.isCompleted || disclosurePending.current) return;
    disclosurePending.current = true;
    try {
      await disclosure.run(async () => {
        setError(null);
        setProgressStage('transcribing');
        setProgress('답변을 정리하고 있어요...');
        let submissionError:unknown=null,preparedJobId:string|null=null;
        const scope=getVaultSession(db);
        try {
          if(scope&&scope.snapshot.ownerKey!=='guest')preparedJobId=await scope.learning.prepareNewAnswer({family,variant,requestedStyle:'simple',practiceGoal:recordingGoal.current,recording:getScopedRecording(db,state.asset!)});
          const dispatch=async()=>{
           attemptedAsset.current=state.asset!.id;
           await submissionRef.current.submit(() => {
            const previous = costInvocation.current?.assetId === state.asset!.id ? costInvocation.current.id : undefined;
            const invocationId = createCostInvocationId();
            costInvocation.current = { assetId: state.asset!.id, id: invocationId };
            return executeLearningPipeline({
              db, userId, family, variant, audioAsset: state.asset!, requestedStyle: 'simple',practiceGoal:recordingGoal.current,
              costInvocationId: invocationId, costRetryKind: previous ? 'manual' : 'initial', costRetryOfInvocationId: previous,
              providers: accountExperience?createGatewayAiProviders(undefined,{session:accountExperience.controller.vault}):createGatewayAiProviders(), onProgress: stage => { setProgressStage(stage); setProgress(getLearningProgressCopy(stage)); },
            });
           }, result => { draft.markCommitted(); onStorySaved(result.note.id, result.learningRecord.id); });
          };
          if(accountExperience)await accountExperience.controller.runAnswer(attemptedAsset.current===state.asset!.id,dispatch);
          else{await ensureSpeakingAllowance();await syncBetaCompletions(db);await dispatch();}
        } catch (cause: any) {
          submissionError=cause;
          if(preparedJobId&&scope&&scope.snapshot.ownerKey!=='guest'){
            try{await scope.learning.archiveSubmission(preparedJobId);}catch{}
            draft.markCommitted();
          }
          setError(cause instanceof PipelineError ? cause : new PipelineError('asr_error', cause?.message || String(cause), 1, cause));
        } finally { setProgress(null); setProgressStage(null); notifyBetaChange();onSubmissionSettled?.(submissionError,preparedJobId); }
      });
    } finally { disclosurePending.current = false; }
  };

  const saveLocal=async()=>{
    if(!active||!localPracticeOnly||localSavePending.current||state.phase!=='recorded'||!state.asset||state.committed)return;
    localSavePending.current=true;setSavingLocal(true);setLocalSaveError('');
    try{
      const scope=getVaultSession(db);if(!scope)throw Error('LOCAL_VAULT_REQUIRED');scope.assertActive();
      const result=await scope.learning.saveLocalSpokenAnswer({familyId:family.id,variantId:variant.id,promptSnapshot:variant.prompt_en,variantVersion:variant.variant_version,practiceGoal:recordingGoal.current,recording:getScopedRecording(db,state.asset)});
      scope.assertActive();draft.markCommitted();onLocalRecordingSaved?.(result.note.id,result.learningRecord.id);
    }catch{setLocalSaveError(draft.snapshot().committed?'녹음은 저장됐어요. 답변노트에서 확인해 주세요.':'녹음을 저장하지 못했어요. 현재 녹음은 남아 있어요. 다시 시도해 주세요.');}
    finally{localSavePending.current=false;setSavingLocal(false);}
  };
  const errorCopy = error ? feedbackFailure(error) : null;

  return (
    <Screen focus>
      <PageScroll contentContainerStyle={compactHeight ? styles.compactScroll : undefined}>
        {showAccountHeader?<AccountStatusHeader inset={false} identity={accountIdentity} allowance={displayedAllowance} remaining={displayedRemaining} onRequestLogin={onRequestLogin}/>:null}
        {!onCancelAdditional?<DailyRetentionStrip db={db} userId={userId} active={active} refreshKey={retentionRefreshKey}/>:null}
        {pinnedSourceLabel && onReturnToCram ? (
          <View testID="pinned-cram-banner" style={styles.pinnedBanner}>
            <Text numberOfLines={1} style={styles.pinnedBannerText}>{pinnedSourceLabel}</Text>
            <TouchableOpacity
              testID="pinned-cram-back"
              accessibilityRole="button"
              accessibilityLabel="벼락치기로 돌아가기"
              onPress={onReturnToCram}
              style={styles.pinnedBannerBtn}
            >
              <Text style={styles.pinnedBannerBtnText}>벼락치기로 돌아가기</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={[styles.questionCard, compactHeight && styles.compactQuestionCard]}>
          <QuestionMetadata family={family} variant={variant} title={family.title_ko || '오늘의 질문'} compact={compactHeight}/>
          <Text style={[styles.questionText, {
            fontSize: compactHeight ? Math.min(layout.questionSize, 22) : layout.questionSize,
            lineHeight: compactHeight ? Math.min(layout.questionLine, 30) : layout.questionLine,
          }]}>
            {variant.prompt_en}
          </Text>
          {meaning ? (
            <View style={styles.meaningBox}>
              <Text style={styles.meaningText}>{variant.meaning_ko}</Text>
            </View>
          ) : null}
          <View style={styles.questionActions}>
            <ActionButton
              label={listening ? '중지' : '듣기'}
              accessibilityLabel={listening ? '질문 듣기 중지' : '질문 듣기'}
              style={{minHeight:48,paddingHorizontal:space.sm,paddingVertical:space.sm}}
              icon="volume-2"
              variant="quiet"
              disabled={!editable}
              testID="home-listen-question"
              onPress={() => void (async () => {
                try {
                  if (listening) await QuestionSpeechService.stopQuestionSpeech();
                  else await QuestionSpeechService.speakQuestion(variant.prompt_en);
                } catch {
                  setSpeechError('이 기기에서는 질문 음성을 재생할 수 없습니다.');
                }
              })()}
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
            <ActionButton
              label={meaning ? '뜻 숨기기' : '뜻'}
              accessibilityLabel={meaning ? '뜻 숨기기' : '뜻 보기'}
              accessibilityState={{expanded:meaning}}
              style={{minHeight:48,paddingHorizontal:space.sm,paddingVertical:space.sm}}
              variant="quiet"
              icon={meaning ? 'eye-off' : 'eye'}
              onPress={() => setMeaning(!meaning)}
            />
            <AnswerFlowHint family={family} variant={variant}
              available={active && (state.phase === 'ready' || state.phase === 'paused') &&
                !progress && !discoveryBusy && !switchingQuestion && !savingLocal && !quotaOpen} />
          </View>
          {speechError ? <Text style={styles.errorText}>{speechError}</Text> : null}
          <PracticeGoalLabel goal={state.phase==='ready'?goalContext.goal:recordingGoal.current} compact />
          {goalContext.available&&goalContext.ready&&!goalContext.error?<PracticeClassPicker triggerStyle={state.phase==='ready'&&!goalContext.goal?'chip':'none'} openRequest={classPromptRequest} promptText="목표 반을 먼저 선택하면 문장 수와 시간에 맞춰 코칭해 드려요." />:null}
          {goalContext.error?<View><Text style={ui.muted}>연습 목표를 확인하지 못했어요.</Text><ActionButton label="다시 확인" variant="quiet" onPress={goalContext.reload}/></View>:null}
        </View>

        {onCancelAdditional?<View style={ui.section}><Text style={ui.muted}>같은 질문에 새 답변을 남겨요.</Text><ActionButton testID="additional-answer-cancel" label="답변노트로 돌아가기" variant="quiet" onPress={onCancelAdditional}/></View>:null}
        {!accountExperience&&remaining===0&&!accountAllowance?<Text style={ui.muted}>무료 AI 코칭 횟수를 모두 사용했어요. 저장된 답변노트와 연습은 계속 무료로 이용할 수 있어요.</Text>:null}
        {progress ? (() => {
          const activeStepIdx = progressStage === 'persisting' ? 2 : progressStage === 'generating_answer' || progressStage === 'analyzing_practice' ? 1 : 0;
          const progressSteps = ['1 음성 확인', '2 추천 답변', '3 노트 저장'];
          return (
            <View testID="speaking-progress-card" style={styles.progressCard}>
              <ActivityIndicator size="large" color={colors.primary} />
              <View style={styles.progressStepRow}>
                {progressSteps.map((label, idx) => {
                  const isDone = idx < activeStepIdx;
                  const isCurrent = idx === activeStepIdx;
                  return (
                    <View key={label} style={[styles.progressStepChip, isCurrent && styles.progressStepChipActive, isDone && styles.progressStepChipDone]}>
                      {isDone ? <Icon name="check" size={12} color={colors.primary} /> : null}
                      <Text style={[styles.progressStepText, (isCurrent || isDone) && styles.progressStepTextActive]}>{label}</Text>
                    </View>
                  );
                })}
              </View>
              <Text style={styles.progressText}>{progress}</Text>
              <Text style={styles.progressEta}>보통 10~15초 정도 걸려요</Text>
            </View>
          );
        })() : (
          <RecorderPanel
            draft={draft}
            state={state}
            active={active}
            compact={compactHeight}
            readyPrompt={compactWide ? '영어로 막히면 한국어로 말해도 돼요. 추천 영어 답변으로 바꿔드려요.' : '영어로 막히면 한국어로 말해도 돼요.\n내 이야기로 추천 영어 답변을 만들어 드려요.'}
            goalSeconds={recordingGoal.current?.seconds}
            disabled={discoveryBusy || switchingQuestion || savingLocal || !goalContext.ready}
            beforeStart={async () => {
              if (nextQuestionPending.current || discoveryBusy) throw new Error('QUESTION_SELECTION_IN_PROGRESS');
              await beforeRecord?.();
              await resolveSpeakingEntry(db, userId, family, variant);
              if(!goalContext.ready)throw Error('PRACTICE_GOAL_UNAVAILABLE');
              recordingGoal.current=goalContext.goal?{...goalContext.goal}:null;
              setError(null);
            }}
            onRequestStart={requestRecording}
            confirmStop={false}
            onSubmit={localPracticeOnly?undefined:submit}
            onRepeatPractice={localPracticeOnly?async()=>{await draft.discard();setLocalSaveError('');}:undefined}
            submitDisabled={!!error||(displayedRemaining === 0&&!retrySameAsset)}
          />
        )}

        {localPracticeOnly?<View testID="local-speaking-home">
          {state.phase==='recorded'&&!state.committed?<ActionButton testID="local-recording-save" label="녹음 저장" icon="check" busy={savingLocal} onPress={()=>void saveLocal()}/>:null}
          {localSaveError?<Text accessibilityRole="alert" style={ui.body}>{localSaveError}</Text>:null}
        </View>:null}
        {state.phase === 'ready' && !progress ? (
          <>
            <View style={styles.discoveryRow}>
              <ActionButton
                label="다른 질문"
                disabled={!editable || !hasAlternative}
                testID="discovery-next"
                icon="refresh-cw"
                variant="quiet"
                onPress={() => void nextQuestion()}
                style={[styles.nextQuestionButton, compactHeight && styles.compactNextQuestionButton, onOpenSurvey ? { flex: 1 } : null]}
              />
              {onOpenSurvey ? (
                <ActionButton
                  label="서베이·주제"
                  disabled={!editable}
                  testID="discovery-survey"
                  icon="sliders"
                  variant="quiet"
                  onPress={onOpenSurvey}
                  style={[styles.nextQuestionButton, compactHeight && styles.compactNextQuestionButton, { flex: 1 }]}
                />
              ) : null}
            </View>
            {onOpenCramGuide && !onCancelAdditional ? (
              <TouchableOpacity
                testID="home-open-cram-guide"
                accessibilityRole="button"
                accessibilityLabel="벼락치기 가이드 열기"
                disabled={!editable}
                onPress={onOpenCramGuide}
                style={[styles.cramQuickBar, !editable && styles.cramQuickBarDisabled]}
              >
                <View style={styles.cramQuickLeft}>
                  <Icon name="zap" size={14} color={colors.accentButton} />
                  <Text numberOfLines={1} style={styles.cramQuickText}>벼락치기 가이드 · 유형별 4단계 공략·기출 보기</Text>
                </View>
                <Icon name="chevron-right" size={16} color={colors.muted} />
              </TouchableOpacity>
            ) : null}
          </>
        ) : null}

        {errorCopy ? (
          <View style={styles.alertCard} accessibilityRole="alert">
            <Text style={styles.alertTitle}>AI 코칭을 마치지 못했어요</Text>
            <Text style={styles.alertMessage}>{errorCopy.message}</Text>
            <FeedbackBugReport reporter={accountExperience?.controller} screen="recording-feedback" code={errorCopy.code} contextKey={state.asset?.id??variant.id}/>
          </View>
        ) : null}
      </PageScroll>
      {active&&recordingExhausted&&quotaOpen?<Modal testID="speaking-quota-dialog" visible transparent animationType="none" onRequestClose={()=>setQuotaOpen(false)}>
        <View style={styles.quotaScrim}>
          <View style={styles.quotaCard} accessibilityViewIsModal>
            <ScrollView contentContainerStyle={styles.quotaContent}>
              <Text testID="speaking-quota-title" accessibilityRole="header" style={styles.quotaTitle}>{displayedAllowance?.model==='credit-packs'?'AI 코칭 횟수를 모두 사용했어요.':'이번 달 AI 코칭을 모두 사용했어요.'}</Text>
              <Text testID="speaking-quota-balance" accessibilityLabel={displayedAllowance?.model==='credit-packs'?'AI 코칭 0회 남음':`AI 코칭 0 / ${displayedAllowance?.total}회 남음`} style={styles.quotaBalance}>{displayedAllowance?.model==='credit-packs'?'0회 남음':`0 / ${displayedAllowance?.total}`}</Text>
              <Text style={styles.quotaMessage}>여기까지 잘 오셨어요. 저장된 답변노트와 말하기 연습은 계속 무료예요. AI 코칭이 더 필요하면 이용권을 충전해 이어서 받을 수 있어요.</Text>
              {(displayedAllowance?.model==='credit-packs'||displayedAllowance?.plan==='free')&&onOpenSubscription?<ActionButton testID="speaking-quota-subscribe" label={displayedAllowance?.model==='credit-packs'?'횟수권 보기':'구독하러 가기'} onPress={()=>{setQuotaOpen(false);onOpenSubscription();}}/>:null}
              <ActionButton testID="speaking-quota-close" label="닫기" variant="secondary" onPress={()=>setQuotaOpen(false)}/>
            </ScrollView>
          </View>
        </View>
      </Modal>:null}
      {disclosure.notice}
    </Screen>
  );
};

const styles = StyleSheet.create({
  quotaScrim: {flex:1,justifyContent:'center',alignItems:'center',padding:space.xl,backgroundColor:'rgba(0,0,0,0.4)'},
  quotaCard: {width:'100%',maxWidth:420,maxHeight:'100%',borderRadius:radius.xl,backgroundColor:colors.surface,overflow:'hidden'},
  quotaContent: {padding:space.xl,gap:space.lg},
  quotaTitle: {...type.heading,color:colors.ink,textAlign:'center'},
  quotaBalance: {fontSize:36,lineHeight:46,fontWeight:'700',color:colors.ink,textAlign:'center',marginBottom:space.xs},
  quotaMessage: {...type.small, color:colors.inkSubtle, textAlign:'center', marginBottom:space.sm},
  questionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    marginVertical: space.sm,
    gap: space.md,
  },
  compactScroll: {
    paddingTop: space.xs,
    paddingBottom: space.sm,
  },
  compactQuestionCard: {
    padding: space.md,
    marginVertical: space.xs,
    gap: space.sm,
  },
  questionText: {
    color: colors.ink,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  meaningBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  meaningText: {
    ...type.body,
    color: colors.inkSubtle,
  },
  questionActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
  },
  errorText: {
    ...type.caption,
    color: colors.danger,
  },
  progressCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    marginVertical: space.lg,
  },
  progressStepRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.xs,
  },
  progressStepChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSubtle,
  },
  progressStepChipActive: {
    borderColor: colors.ink,
    backgroundColor: colors.soft,
  },
  progressStepChipDone: {
    borderColor: colors.primary,
    backgroundColor: colors.soft,
  },
  progressStepText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: colors.muted,
  },
  progressStepTextActive: {
    color: colors.ink,
    fontWeight: '700',
  },
  progressText: {
    ...type.heading,
    color: colors.ink,
    textAlign: 'center',
  },
  progressEta: {
    ...type.caption,
    color: colors.muted,
    textAlign: 'center',
  },
  discoveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  pinnedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: 7,
    marginBottom: 4,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  pinnedBannerText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colors.accentButton,
  },
  pinnedBannerBtn: {
    flexShrink: 0,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pinnedBannerBtnText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    color: colors.ink,
    includeFontPadding: false,
  },
  cramQuickBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
    minHeight: 40,
    paddingHorizontal: space.md,
    paddingVertical: 8,
    marginTop: space.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cramQuickBarDisabled: { opacity: 0.55 },
  cramQuickLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cramQuickText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.ink,
  },
  nextQuestionButton: {
    marginVertical: space.md,
  },
  compactNextQuestionButton: {
    marginVertical: 0,
    minHeight: 44,
    paddingVertical: space.sm,
  },
  alertCard: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.danger,
    padding: space.lg,
    marginVertical: space.md,
    gap: space.xs,
  },
  alertTitle: {
    ...type.heading,
    color: colors.danger,
  },
  alertMessage: {
    ...type.body,
    color: colors.ink,
  },
  alertCaption: {
    ...type.small,
    color: colors.muted,
  },
});
