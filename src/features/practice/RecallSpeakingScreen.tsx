import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import {
  AnswerVersion,
  AudioAsset,
  InitialStory,
  QuestionVariant,
} from '../../domain/types';
import { completeSpeakingAttempt } from '../../data/repository';
import { AudioService } from '../../services/audioService';
import { FileStorageService } from '../../services/fileStorage';
import { loadRecallQuestionContext, resolveRecallQuestion } from './recallQuestion';

interface RecallSpeakingScreenProps {
  db: IDatabase;
  noteId: string;
  answerVersionId: string;
  questionOverride?: QuestionVariant;
  onFinishSpeaking: (noteId: string) => void;
  onExit: () => void;
}

export const RecallSpeakingScreen: React.FC<RecallSpeakingScreenProps> = ({
  db,
  noteId,
  answerVersionId,
  questionOverride,
  onFinishSpeaking,
  onExit,
}) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answerVersion, setAnswerVersion] = useState<AnswerVersion | null>(null);
  const [initialStory, setInitialStory] = useState<InitialStory | null>(null);

  // Script peek state
  const [showScript, setShowScript] = useState(false);
  const [scriptOpened, setScriptOpened] = useState(false);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingStarting, setIsRecordingStarting] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAsset, setRecordedAsset] = useState<AudioAsset | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  // Save state
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const actionIdRef = useRef<string>('');
  const persistedRef = useRef<boolean>(false);
  const currentAudioUriRef = useRef<string | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        const context = await loadRecallQuestionContext(db, noteId, answerVersionId, questionOverride);
        setAnswerVersion(context.answer);
        setInitialStory(context.story);
      } catch {
        setLoadError('질문과 연습 대본을 불러오지 못했어요.');
      } finally {
        setLoading(false);
      }
    }

    loadData();

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      AudioService.stopPlayback();
      if (!persistedRef.current && currentAudioUriRef.current) {
        FileStorageService.deleteFileSafe(currentAudioUriRef.current);
      }
    };
  }, [noteId, answerVersionId, questionOverride]);

  const handleToggleScript = () => {
    if (!showScript) {
      setScriptOpened(true);
    }
    setShowScript(!showScript);
  };

  const handleStartRecording = async () => {
    if (isRecording || isRecordingStarting) return;
    setIsRecordingStarting(true);
    try {
      await AudioService.startRecording();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((sec) => sec + 1);
      }, 1000);
    } catch (err: any) {
      if (err.message === 'PERMISSION_DENIED') {
        Alert.alert('마이크 권한 필요', '녹음을 진행하려면 마이크 권한이 필요합니다.');
      } else {
        Alert.alert('녹음을 시작하지 못했어요', '잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setIsRecordingStarting(false);
    }
  };

  const handleStopRecording = async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);

    try {
      const asset = await AudioService.stopRecordingAndVerify('practice_speaking');
      if (currentAudioUriRef.current && currentAudioUriRef.current !== asset.file_uri) {
        await FileStorageService.deleteFileSafe(currentAudioUriRef.current);
      }
      currentAudioUriRef.current = asset.file_uri;
      actionIdRef.current = 'act_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
      setRecordedAsset(asset);
    } catch (err: any) {
      Alert.alert('녹음을 저장하지 못했어요', '한 번 더 녹음해 주세요.');
    }
  };

  const confirmReRecord = () => {
    Alert.alert('다시 녹음할까요?', '새 녹음을 마치면 현재 녹음이 바뀝니다.', [
      { text: '취소', style: 'cancel' },
      { text: '다시 녹음', onPress: () => void handleStartRecording() },
    ]);
  };

  const handleTogglePlayback = async () => {
    if (!recordedAsset) return;
    if (isPlayingAudio) {
      AudioService.stopPlayback();
      setIsPlayingAudio(false);
    } else {
      try {
        await AudioService.playAudio(recordedAsset.file_uri);
        setIsPlayingAudio(true);
      } catch {
        Alert.alert('녹음을 재생하지 못했어요', '잠시 후 다시 시도해 주세요.');
      }
    }
  };

  const handleSaveSpeakingAttempt = async () => {
    if (!recordedAsset || !answerVersion || !actionIdRef.current) return;

    setIsSaving(true);
    try {
      await completeSpeakingAttempt(db, {
        noteId,
        answerVersionId,
        ...resolveRecallQuestion(questionOverride, initialStory),
        audioAsset: recordedAsset,
        clientActionId: actionIdRef.current,
        scriptOpened,
      }, async (uri) => {
        await FileStorageService.deleteFileSafe(uri);
      });

      persistedRef.current = true;
      setIsSaved(true);
      Alert.alert('연습을 저장했어요', '답변노트에서 녹음과 AI 피드백을 확인할 수 있어요.', [
        { text: '기록 확인하기', onPress: () => onFinishSpeaking(noteId) },
      ]);
    } catch {
      Alert.alert('연습을 저장하지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      setIsSaving(false);
    }
  };

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <Text>{loadError}</Text>
        <TouchableOpacity style={styles.exitBtn} onPress={onExit} accessibilityRole="button" accessibilityLabel="돌아가기">
          <Text style={styles.exitText}>돌아가기</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onExit} style={styles.exitBtn} accessibilityRole="button" accessibilityLabel="나가기">
          <Text style={styles.exitText}>✕ 나가기</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>대본 없이 다시 말하기</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.selectedQuestion}>
          <Text style={styles.selectedQuestionLabel}>질문</Text>
          <Text style={styles.selectedQuestionText}>{questionOverride?.prompt_en || initialStory?.prompt_snapshot}</Text>
        </View>
        {/* Info Banner */}
        <View style={styles.infoBanner}>
          <Text style={styles.infoTitle}>질문에 답해 보세요</Text>
          <Text style={styles.infoDesc}>
            기억나는 내용으로 말해 보세요. 필요하면 대본을 잠깐 확인할 수 있어요.
          </Text>
        </View>

        {/* Script Peek Section (Hidden by Default) */}
        <View style={styles.scriptSection}>
          <View style={styles.scriptHeaderRow}>
            <Text style={styles.sectionLabel}>대본</Text>
            {scriptOpened ? (
              <View style={styles.peekedBadge}>
                <Text style={styles.peekedBadgeText}>대본을 참고한 연습</Text>
              </View>
            ) : null}
          </View>

          {showScript ? (
            <View style={styles.scriptVisibleBox}>
              <Text style={styles.scriptText}>{answerVersion?.content}</Text>
            </View>
          ) : (
            <View style={styles.scriptHiddenBox}>
              <Text style={styles.hiddenNoticeText}>
                대본 없이 먼저 말해 보세요.
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.toggleScriptBtn}
            onPress={handleToggleScript}
            accessibilityRole="button"
            accessibilityLabel={showScript ? '대본 숨기기' : '대본 살짝 보기'}
          >
            <Text style={styles.toggleScriptBtnText}>
              {showScript ? '대본 숨기기' : '대본 살짝 보기'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Real Recording Section */}
        <View style={styles.recordingSection}>
          <Text style={styles.sectionLabel}>내 목소리 녹음</Text>

          <View style={styles.recordBox}>
            {isRecording ? (
              <View style={styles.recordingActive}>
                <Text style={styles.recordingPulse}>녹음 중</Text>
                <Text style={styles.timerText}>{formatSeconds(recordSeconds)}</Text>
                <TouchableOpacity
                  style={styles.stopBtn}
                  onPress={handleStopRecording}
                  accessibilityRole="button"
                  accessibilityLabel="녹음 마치기"
                  testID="record-stop"
                >
                  <Text style={styles.stopBtnText}>녹음 마치기</Text>
                </TouchableOpacity>
              </View>
            ) : recordedAsset ? (
              <View style={styles.recordedResult}>
                <Text style={styles.recordedTitle}>녹음 완료</Text>

                <View style={styles.playbackRow}>
                  <TouchableOpacity
                    style={styles.playBtn}
                    onPress={handleTogglePlayback}
                    accessibilityRole="button"
                    accessibilityLabel={isPlayingAudio ? '녹음 듣기 중지' : '녹음 듣기'}
                  >
                    <Text style={styles.playBtnText}>{isPlayingAudio ? '듣기 중지' : '녹음 듣기'}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.reRecordBtn}
                    onPress={confirmReRecord}
                    accessibilityRole="button"
                    accessibilityLabel="다시 녹음하기"
                  >
                    <Text style={styles.reRecordBtnText}>다시 녹음</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.startBtn}
                onPress={handleStartRecording}
                disabled={isRecordingStarting}
                accessibilityRole="button"
                accessibilityLabel="녹음 시작"
                accessibilityState={{ disabled: isRecordingStarting, busy: isRecordingStarting }}
                testID="recall-start-recording"
              >
                {isRecordingStarting ? <ActivityIndicator color="#4F46E5" /> : <Text style={styles.micIcon}>🎙️</Text>}
                <Text style={styles.startBtnTitle}>{isRecordingStarting ? '녹음을 준비하고 있어요...' : '녹음 시작'}</Text>
                <Text style={styles.startBtnDesc}>질문에 답해 보세요</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Save Speaking Attempt Button */}
        {recordedAsset ? (
          <TouchableOpacity
            style={[styles.saveAttemptBtn, (isSaving || isSaved) && styles.disabledBtn]}
            disabled={isSaving || isSaved}
            onPress={handleSaveSpeakingAttempt}
            accessibilityRole="button"
            accessibilityLabel="다시 말하기 연습 저장"
            accessibilityState={{ disabled: isSaving || isSaved, busy: isSaving }}
            testID="recall-save-attempt"
          >
            {isSaving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : isSaved ? (
              <Text style={styles.saveAttemptBtnText}>답변노트에 저장됨</Text>
            ) : (
              <Text style={styles.saveAttemptBtnText}>연습 저장하기</Text>
            )}
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  selectedQuestion: { backgroundColor: '#FFFFFF', padding: 16, borderRadius: 12, marginBottom: 16 },
  selectedQuestionLabel: { fontSize: 13, color: '#4F46E5', fontWeight: '700', marginBottom: 8 },
  selectedQuestionText: { fontSize: 17, lineHeight: 25, color: '#111827', fontWeight: '600' },
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  exitBtn: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  exitText: {
    fontSize: 15,
    color: '#6B7280',
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  infoBanner: {
    backgroundColor: '#EEF2FF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#4338CA',
    marginBottom: 4,
  },
  infoDesc: {
    fontSize: 13,
    color: '#4B5563',
    lineHeight: 19,
  },
  scriptSection: {
    marginBottom: 24,
  },
  scriptHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
  },
  peekedBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  peekedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4338CA',
  },
  scriptVisibleBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#4F46E5',
    marginBottom: 10,
  },
  scriptText: {
    fontSize: 16,
    lineHeight: 24,
    color: '#111827',
  },
  scriptHiddenBox: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    marginBottom: 10,
  },
  hiddenNoticeText: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
  },
  toggleScriptBtn: {
    alignSelf: 'center',
    paddingVertical: 6,
  },
  toggleScriptBtnText: {
    fontSize: 13,
    color: '#4F46E5',
    fontWeight: '600',
  },
  recordingSection: {
    marginBottom: 24,
  },
  recordBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginTop: 8,
    minHeight: 160,
    justifyContent: 'center',
  },
  startBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 160,
    minHeight: 120,
  },
  micIcon: {
    fontSize: 48,
    marginBottom: 8,
  },
  startBtnTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#DC2626',
  },
  startBtnDesc: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 4,
  },
  recordingActive: {
    alignItems: 'center',
  },
  recordingPulse: {
    fontSize: 16,
    fontWeight: '700',
    color: '#DC2626',
    marginBottom: 6,
  },
  timerText: {
    fontSize: 32,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 16,
  },
  stopBtn: {
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
  },
  stopBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  recordedResult: {
    alignItems: 'center',
    width: '100%',
  },
  recordedTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#059669',
    marginBottom: 4,
  },
  recordedSub: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 16,
  },
  playbackRow: {
    flexDirection: 'row',
    gap: 12,
  },
  playBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  playBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  reRecordBtn: {
    backgroundColor: '#F3F4F6',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  reRecordBtnText: {
    color: '#4B5563',
    fontWeight: '600',
    fontSize: 14,
  },
  saveAttemptBtn: {
    backgroundColor: '#4F46E5',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  saveAttemptBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
