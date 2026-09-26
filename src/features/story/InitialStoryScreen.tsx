import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Text, useWindowDimensions, View } from 'react-native';
import { ActionButton, PageScroll, Screen, ui } from '../../ui/primitives';
import { colors, layoutForWindow, type } from '../../ui/theme';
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
import { RecorderPanel } from '../../ui/RecorderPanel';

interface InitialStoryScreenProps {
  db: IDatabase; userId: string; family: QuestionFamily; variant: QuestionVariant;
  active: boolean; registerLeaveGuard: RegisterLeaveGuard; onNextQuestion: () => void;
  onStorySaved: (noteId: string, learningRecordId: string) => void;
}

/** The Speaking destination itself always records a NEW answer, including existing notes. */
export const InitialStoryScreen: React.FC<InitialStoryScreenProps> = ({ db, userId, family, variant, active, registerLeaveGuard, onNextQuestion, onStorySaved }) => {
  const disclosure = useAiDisclosure();
  const submissionRef = useRef(new SpeakingSubmission());
  const disclosurePending = useRef(false);
  const { draft, state } = useRecordingDraft('initial_story', active, registerLeaveGuard,
    () => disclosurePending.current || submissionRef.current.isBusy);
  const [progress, setProgress] = useState<string | null>(null), [error, setError] = useState<PipelineError | null>(null);
  const [meaning, setMeaning] = useState(false), [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const layout = layoutForWindow(useWindowDimensions().width);
  const editable = state.phase === 'ready' && !progress;
  useEffect(() => {
    const listener = QuestionSpeechService.addStateListener(event => setListening(event.state === 'speaking'));
    const background = AppState.addEventListener('change', value => { if (value !== 'active') void QuestionSpeechService.stopQuestionSpeech(); });
    if (!active) void QuestionSpeechService.stopQuestionSpeech();
    return () => { listener.remove(); background.remove(); void QuestionSpeechService.stopQuestionSpeech(); };
  }, [active]);
  const submit = async () => {
    if (!state.asset || state.phase !== 'recorded' || submissionRef.current.isBusy || submissionRef.current.isCompleted || disclosurePending.current) return;
    disclosurePending.current = true;
    try { await disclosure.run(async () => {
      setError(null); setProgress('답변을 정리하고 있어요...');
      try {
        await submissionRef.current.submit(() => executeLearningPipeline({
          db, userId, family, variant, audioAsset: state.asset!, requestedStyle: 'simple',
          providers: createGatewayAiProviders(), onProgress: stage => setProgress(getLearningProgressCopy(stage)),
        }), result => { draft.markCommitted(); onStorySaved(result.note.id, result.learningRecord.id); });
      } catch (cause: any) {
        setError(cause instanceof PipelineError ? cause : new PipelineError('recording_error', cause?.message || String(cause)));
      } finally { setProgress(null); }
    }); } finally { disclosurePending.current = false; }
  };
  const errorCopy = error ? getPipelineErrorCopy(error.stage, error) : null;
  return <Screen focus>
    {disclosure.notice}
    <PageScroll>
      <Text style={[type.title, { color: colors.ink, marginBottom: 28 }]}>그냥 말해</Text>
      <Text style={ui.muted}>오늘의 질문</Text>
      <Text style={{ fontSize: layout.questionSize, lineHeight: layout.questionLine, color: colors.ink, fontWeight: '600', marginVertical: 16 }}>{variant.prompt_en}</Text>
      {meaning ? <Text style={ui.muted}>{variant.meaning_ko}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <ActionButton label={listening ? '질문 듣기 중지' : '질문 듣기'} icon="volume-2" variant="quiet" disabled={!editable}
          testID="home-listen-question" onPress={() => void (async () => {
            try { if (listening) await QuestionSpeechService.stopQuestionSpeech(); else await QuestionSpeechService.speakQuestion(variant.prompt_en); }
            catch { setSpeechError('이 기기에서는 질문 음성을 재생할 수 없습니다.'); }
          })()} />
        <ActionButton label={meaning ? '뜻 숨기기' : '뜻 보기'} variant="quiet" onPress={() => setMeaning(!meaning)} />
      </View>
      {speechError ? <Text style={ui.muted}>{speechError}</Text> : null}
      {progress ? <View style={{ paddingVertical: 32, gap: 16 }}><ActivityIndicator color={colors.primary} /><Text style={ui.heading}>{progress}</Text></View> :
        <RecorderPanel draft={draft} state={state} active={active} beforeStart={async () => { await resolveSpeakingEntry(db, userId, family, variant); setError(null); }} />}
      {state.asset && state.phase === 'recorded' ? <ActionButton label="AI 피드백 받기" icon="arrow-right" onPress={() => void submit()} busy={Boolean(progress)} testID="speaking-submit" /> : null}
      {editable ? <ActionButton label="다른 질문" icon="refresh-cw" variant="quiet" onPress={() => void QuestionSpeechService.stopQuestionSpeech().then(onNextQuestion)} /> : null}
      {errorCopy ? <View style={ui.section} accessibilityRole="alert"><Text style={ui.heading}>{errorCopy.title}</Text><Text style={ui.body}>{errorCopy.message}</Text><Text style={ui.muted}>녹음은 남아 있어요. 다시 제출할 수 있습니다.</Text></View> : null}
    </PageScroll>
  </Screen>;
};
