import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ActionButton, PageScroll, RecordingControl, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { colors, layoutForWindow, space, type } from '../../ui/theme';
import { IDatabase } from '../../data/databaseInterface';
import { AudioAsset, QuestionFamily, QuestionVariant } from '../../domain/types';
import { AudioService } from '../../services/audioService';
import { FileStorageService } from '../../services/fileStorage';
import { executeLearningPipeline, PipelineError } from '../../services/learningPipelineService';
import { createGatewayAiProviders } from '../../ai/adapters/gatewayAiProvider';
import { useAiDisclosure } from '../settings/AiDataDisclosure';
import { getLearningProgressCopy, getPipelineErrorCopy } from '../ux/learnerCopy';
import { SpeakingSubmission } from './speakingSubmission';

interface InitialStoryScreenProps {
  db: IDatabase;
  userId: string;
  family: QuestionFamily;
  variant: QuestionVariant;
  onStorySaved: (noteId: string, learningRecordId: string) => void;
  onBusyChange: (busy: boolean) => void;
  onCancel: () => void;
}

/** A normal speaking entry records one new answer. Practice starts in the answer note. */
export const InitialStoryScreen: React.FC<InitialStoryScreenProps> = ({ db, userId, family, variant, onStorySaved, onBusyChange, onCancel }) => {
  const disclosure = useAiDisclosure();
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [asset, setAsset] = useState<AudioAsset | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<PipelineError | null>(null);
  const [seconds, setSeconds] = useState(0);
  const { width } = useWindowDimensions();
  const layout = layoutForWindow(width);
  const submissionRef = useRef(new SpeakingSubmission());
  const audioUriRef = useRef<string | null>(null);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  useEffect(() => () => {
    AudioService.stopPlayback();
    if (!submissionRef.current.isCompleted && audioUriRef.current) void FileStorageService.deleteFileSafe(audioUriRef.current);
  }, []);

  const startRecording = async () => {
    if (starting || stopping || recording || submissionRef.current.isBusy || submissionRef.current.isCompleted) return;
    setStarting(true);
    onBusyChange(true);
    try {
      await AudioService.startRecording();
      setRecording(true);
      setError(null);
    } catch (cause: any) {
      onBusyChange(false);
      Alert.alert('녹음을 시작하지 못했어요', cause?.message === 'PERMISSION_DENIED'
        ? '설정에서 마이크 권한을 허용한 뒤 다시 시도해 주세요.' : '잠시 후 다시 시도해 주세요.');
    } finally {
      setStarting(false);
    }
  };

  const stopRecording = async () => {
    if (!recording || stopping) return;
    setStopping(true);
    try {
      const next = await AudioService.stopRecordingAndVerify('initial_story');
      if (audioUriRef.current && audioUriRef.current !== next.file_uri) {
        await FileStorageService.deleteFileSafe(audioUriRef.current);
      }
      audioUriRef.current = next.file_uri;
      setAsset(next);
      setRecording(false);
      setError(null);
    } catch {
      setRecording(false);
      Alert.alert('녹음을 저장하지 못했어요', '다시 녹음해 주세요.');
    } finally {
      setStopping(false);
      onBusyChange(false);
    }
  };

  const submit = () => {
    if (!asset || submissionRef.current.isBusy || submissionRef.current.isCompleted) return;
    disclosure.run(async () => {
      if (submissionRef.current.isBusy || submissionRef.current.isCompleted) return;
      onBusyChange(true);
      setError(null);
      setProgress('답변을 정리하고 있어요...');
      try {
        await submissionRef.current.submit(() => executeLearningPipeline({
          db, userId, family, variant, audioAsset: asset, requestedStyle: 'simple',
          providers: createGatewayAiProviders(),
          onProgress: stage => setProgress(getLearningProgressCopy(stage)),
        }), result => onStorySaved(result.note.id, result.learningRecord.id));
      } catch (cause: any) {
        setError(cause instanceof PipelineError ? cause : new PipelineError('recording_error', cause?.message || String(cause)));
      } finally {
        onBusyChange(false);
        setProgress(null);
      }
    });
  };

  const cancel = () => {
    if (submissionRef.current.isBusy || recording || starting || stopping) return;
    onCancel();
  };

  const errorCopy = error ? getPipelineErrorCopy(error.stage, error) : null;
  const busy = Boolean(progress) || starting || stopping;
  return <Screen focus>
    {disclosure.notice}
    <ScreenHeader title="질문에 답하기" onBack={cancel} disabled={busy || recording} backLabel="취소하고 돌아가기" />
    <PageScroll>
      <Text style={[styles.question, { fontSize: layout.questionSize, lineHeight: layout.questionLine }]}>{variant.prompt_en}</Text>
      <Text style={styles.meaning}>{variant.meaning_ko}</Text>
      {progress ? <View style={styles.status} accessibilityLiveRegion="polite">
        <ActivityIndicator size="large" color={colors.primary} /><Text style={ui.heading}>{progress}</Text>
        <Text style={ui.muted}>완료되면 답변노트가 열립니다.</Text>
      </View> : <RecordingControl recording={recording} ready={Boolean(asset)} busy={starting || stopping}
        seconds={recording ? seconds : (asset?.duration_ms || 0) / 1000}
        onPress={recording ? stopRecording : startRecording} testID={recording ? 'record-stop' : 'record-start'} />}
      {asset && !recording ? <ActionButton label={progress ? '답변 정리 중...' : '답변 제출'} icon="arrow-right"
        onPress={submit} busy={busy} accessibilityLabel="답변 제출" testID="speaking-submit" /> : null}
      {errorCopy ? <View style={styles.error} accessibilityRole="alert">
        <Text style={styles.errorTitle}>{errorCopy.title}</Text><Text>{errorCopy.message}</Text>
        <Text style={styles.message}>녹음은 이 화면에 남아 있어요. 다시 제출할 수 있습니다.</Text>
      </View> : null}
    </PageScroll>
  </Screen>;
};

const styles = StyleSheet.create({
  question: { fontWeight: '600', color: colors.ink, marginBottom: space.md },
  meaning: { ...type.small, color: colors.muted, marginBottom: space.lg },
  message: { color: colors.ink, fontSize: 14, marginTop: 14 },
  status: { alignItems: 'center', paddingVertical: space.xxl, gap: space.lg },
  error: { backgroundColor: colors.dangerSoft, padding: 16, borderRadius: 12, marginTop: 20 },
  errorTitle: { color: colors.danger, fontWeight: '700', marginBottom: 8 },
});
