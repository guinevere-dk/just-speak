import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ActionButton, PageScroll, Screen, ui } from '../../ui/primitives';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';
import { IDatabase } from '../../data/databaseInterface';
import { QuestionFamily, QuestionVariant } from '../../domain/types';
import { RegisterLeaveGuard } from '../../services/recordingDraft';
import { executeLearningPipeline, PipelineError } from '../../services/learningPipelineService';
import { createGatewayAiProviders } from '../../ai/adapters/gatewayAiProvider';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import { useAiDisclosure } from '../settings/AiDataDisclosure';
import { getLearningProgressCopy, getPipelineErrorCopy } from '../ux/learnerCopy';
import { SpeakingSubmission } from './speakingSubmission';
import { resolveSpeakingEntry } from '../home/resolveSpeakingEntry';
import { useRecordingDraft } from '../../ui/useRecordingDraft';
import { onBetaChange, notifyBetaChange, syncBetaCompletions } from '../../services/betaParticipationService';
import { getSpeakingAllowance, ensureSpeakingAllowance } from '../../services/speakingAllowanceService';
import { AllowanceView, allowanceCopy } from '../../commerce/billing/allowancePolicy';
import { RecorderPanel } from '../../ui/RecorderPanel';
import { BRAND_NAME } from '../../config/brand';
import { createCostInvocationId } from '../../ai/contracts/costTrace';

interface InitialStoryScreenProps {
  db: IDatabase; userId: string; family: QuestionFamily; variant: QuestionVariant;
  active: boolean; registerLeaveGuard: RegisterLeaveGuard; onNextQuestion: () => void | Promise<void>;
  discoveryBusy?: boolean; hasAlternative?: boolean; beforeRecord?: () => Promise<void>;
  onStorySaved: (noteId: string, learningRecordId: string) => void;
}

/** The Speaking destination itself always records a NEW answer, including existing notes. */
export const InitialStoryScreen: React.FC<InitialStoryScreenProps> = ({
  db, userId, family, variant, active, registerLeaveGuard, onNextQuestion, onStorySaved, discoveryBusy = false, hasAlternative = true, beforeRecord,
}) => {
  const disclosure = useAiDisclosure();
  const submissionRef = useRef(new SpeakingSubmission());
  const disclosurePending = useRef(false);
  const nextQuestionPending = useRef(false);
  const costInvocation = useRef<{ assetId: string; id: string } | null>(null);
  const [switchingQuestion, setSwitchingQuestion] = useState(false);
  const { draft, state } = useRecordingDraft('initial_story', active, registerLeaveGuard,
    () => disclosurePending.current || submissionRef.current.isBusy, false, db);
  const [progress, setProgress] = useState<string | null>(null), [error, setError] = useState<PipelineError | null>(null);
  const [meaning, setMeaning] = useState(false), [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const layout = layoutForWindow(useWindowDimensions().width);
  const [remaining,setRemaining]=useState<number|null>(null);
  const [accountAllowance,setAccountAllowance]=useState<AllowanceView|null>(null);
  useEffect(()=>{let mounted=true;const refresh=()=>{void getSpeakingAllowance().then(s=>{if(mounted){setRemaining(s.remaining);setAccountAllowance(s.account);}}).catch(()=>{if(mounted){setRemaining(null);setAccountAllowance(null);}});};if(active)refresh();const remove=onBetaChange(refresh);return()=>{mounted=false;remove();};},[active]);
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
    if (remaining === 0 || !state.asset || state.phase !== 'recorded' || submissionRef.current.isBusy || submissionRef.current.isCompleted || disclosurePending.current) return;
    disclosurePending.current = true;
    try {
      await disclosure.run(async () => {
        setError(null);
        setProgress('답변을 정리하고 있어요...');
        try {
          await ensureSpeakingAllowance();
          await syncBetaCompletions(db);
          await submissionRef.current.submit(() => {
            const previous = costInvocation.current?.assetId === state.asset!.id ? costInvocation.current.id : undefined;
            const invocationId = createCostInvocationId();
            costInvocation.current = { assetId: state.asset!.id, id: invocationId };
            return executeLearningPipeline({
              db, userId, family, variant, audioAsset: state.asset!, requestedStyle: 'simple',
              costInvocationId: invocationId, costRetryKind: previous ? 'manual' : 'initial', costRetryOfInvocationId: previous,
              providers: createGatewayAiProviders(), onProgress: stage => setProgress(getLearningProgressCopy(stage)),
            });
          }, result => { draft.markCommitted(); onStorySaved(result.note.id, result.learningRecord.id); });
        } catch (cause: any) {
          setError(cause instanceof PipelineError ? cause : new PipelineError('asr_error', cause?.message || String(cause), 1, cause));
        } finally { setProgress(null); notifyBetaChange(); }
      });
    } finally { disclosurePending.current = false; }
  };

  const errorCopy = error ? getPipelineErrorCopy(error.stage, error) : null;

  return (
    <Screen focus>
      {disclosure.notice}
      <PageScroll>
        <View style={styles.headerArea}>
          <Text style={styles.brandTitle}>{BRAND_NAME}</Text>
        </View>

        <View style={styles.questionCard}>
          <View style={styles.badgeRow}>
            <View style={styles.topicBadge}>
              <Text style={styles.topicBadgeText}>{family.title_ko || '오늘의 질문'}</Text>
            </View>
          </View>
          <Text style={[styles.questionText, { fontSize: layout.questionSize, lineHeight: layout.questionLine }]}>
            {variant.prompt_en}
          </Text>
          {meaning ? (
            <View style={styles.meaningBox}>
              <Text style={styles.meaningText}>{variant.meaning_ko}</Text>
            </View>
          ) : null}
          <View style={styles.questionActions}>
            <ActionButton
              label={listening ? '질문 듣기 중지' : '질문 듣기'}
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
            <ActionButton
              label={meaning ? '뜻 숨기기' : '뜻 보기'}
              variant="quiet"
              icon={meaning ? 'eye-off' : 'eye'}
              onPress={() => setMeaning(!meaning)}
            />
          </View>
          {speechError ? <Text style={styles.errorText}>{speechError}</Text> : null}
        </View>

        {accountAllowance?<View testID="speaking-account-allowance"><Text style={ui.muted}>{allowanceCopy(accountAllowance).balance}</Text><Text style={ui.muted}>{allowanceCopy(accountAllowance).renewal}</Text>{accountAllowance.exhausted?<Text style={ui.body}>{allowanceCopy(accountAllowance).notice} 설정에서 구독을 확인할 수 있어요.</Text>:null}</View>:null}
        {remaining!==null&&!accountAllowance?<Text style={ui.muted}>{remaining===0?'이번 베타에서 제공된 AI 피드백 50회를 모두 사용했어요. 저장된 노트와 연습은 계속 이용할 수 있어요.':`AI 피드백 ${remaining}회 남음`}</Text>:null}
        {progress ? (
          <View style={styles.progressCard}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.progressText}>{progress}</Text>
          </View>
        ) : (
          <RecorderPanel
            draft={draft}
            state={state}
            active={active}
            disabled={discoveryBusy || switchingQuestion}
            beforeStart={async () => {
              if (nextQuestionPending.current || discoveryBusy) throw new Error('QUESTION_SELECTION_IN_PROGRESS');
              await beforeRecord?.();
              await resolveSpeakingEntry(db, userId, family, variant);
              setError(null);
            }}
            onSubmit={submit}
            submitDisabled={remaining === 0}
          />
        )}

        {state.phase === 'ready' && !progress ? (
          <ActionButton
            label="다른 질문"
            disabled={!editable || !hasAlternative}
            testID="discovery-next"
            icon="refresh-cw"
            variant="quiet"
            onPress={() => void nextQuestion()}
            style={styles.nextQuestionButton}
          />
        ) : null}

        {errorCopy ? (
          <View style={styles.alertCard} accessibilityRole="alert">
            <Text style={styles.alertTitle}>{errorCopy.title}</Text>
            <Text style={styles.alertMessage}>{errorCopy.message}</Text>
            <Text style={styles.alertCaption}>녹음은 남아 있어요. 다시 제출할 수 있습니다.</Text>
          </View>
        ) : null}
      </PageScroll>
    </Screen>
  );
};

const styles = StyleSheet.create({
  headerArea: {
    paddingVertical: space.sm,
    marginBottom: space.sm,
  },
  brandTitle: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  questionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    marginVertical: space.sm,
    gap: space.md,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topicBadge: {
    backgroundColor: colors.soft,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  topicBadgeText: {
    ...type.caption,
    color: colors.primary,
    fontWeight: '700',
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
    padding: space.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    marginVertical: space.lg,
  },
  progressText: {
    ...type.heading,
    color: colors.ink,
    textAlign: 'center',
  },
  nextQuestionButton: {
    marginVertical: space.md,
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
