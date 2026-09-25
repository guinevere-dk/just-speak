import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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
  const submissionRef = useRef(new SpeakingSubmission());
  const audioUriRef = useRef<string | null>(null);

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
  return <SafeAreaView style={styles.page}>
    {disclosure.notice}
    <ScrollView contentContainerStyle={styles.content}>
      <TouchableOpacity onPress={cancel} disabled={busy || recording} accessibilityRole="button" accessibilityLabel="취소하고 돌아가기">
        <Text style={styles.link}>← 뒤로</Text>
      </TouchableOpacity>
      <Text style={styles.title}>질문에 답하기</Text>
      <Text style={styles.question}>{variant.prompt_en}</Text>
      <Text style={styles.meaning}>{variant.meaning_ko}</Text>
      {recording ? <TouchableOpacity style={styles.primary} onPress={stopRecording} disabled={stopping}
        accessibilityRole="button" accessibilityLabel="녹음 마치기" testID="record-stop">
        <Text style={styles.primaryText}>{stopping ? '녹음을 저장하고 있어요...' : '녹음 마치기'}</Text>
      </TouchableOpacity> : <TouchableOpacity style={styles.primary} onPress={startRecording} disabled={busy}
        accessibilityRole="button" accessibilityLabel={asset ? '다시 녹음하기' : '녹음 시작하기'} testID="record-start">
        <Text style={styles.primaryText}>{starting ? '녹음을 준비하고 있어요...' : asset ? '다시 녹음' : '녹음 시작'}</Text>
      </TouchableOpacity>}
      {asset && !recording ? <>
        <Text style={styles.message}>새 답변 녹음 완료 · {Math.round((asset.duration_ms || 0) / 1000)}초</Text>
        <TouchableOpacity style={styles.primary} onPress={submit} disabled={busy}
          accessibilityRole="button" accessibilityLabel="답변 제출" accessibilityState={{ disabled: busy, busy: Boolean(progress) }} testID="speaking-submit">
          <Text style={styles.primaryText}>{progress ? '처리 중...' : '답변 제출'}</Text>
        </TouchableOpacity>
      </> : null}
      {progress ? <View style={styles.status}><ActivityIndicator /><Text style={styles.message}>{progress}</Text></View> : null}
      {errorCopy ? <View style={styles.error} accessibilityRole="alert">
        <Text style={styles.errorTitle}>{errorCopy.title}</Text><Text>{errorCopy.message}</Text>
        <Text style={styles.message}>녹음은 이 화면에 남아 있어요. 다시 제출할 수 있습니다.</Text>
      </View> : null}
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F8F9FA' },
  content: { padding: 24, paddingBottom: 48 },
  link: { color: '#4F46E5', fontSize: 16, marginBottom: 24 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 20 },
  question: { fontSize: 20, lineHeight: 29, fontWeight: '600', color: '#111827', marginBottom: 12 },
  meaning: { fontSize: 14, color: '#6B7280', marginBottom: 28 },
  primary: { backgroundColor: '#4F46E5', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 12 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  message: { color: '#374151', fontSize: 14, marginTop: 14 },
  status: { alignItems: 'center', marginTop: 24 },
  error: { backgroundColor: '#FEF2F2', padding: 16, borderRadius: 12, marginTop: 20 },
  errorTitle: { color: '#B91C1C', fontWeight: '700', marginBottom: 8 },
});
