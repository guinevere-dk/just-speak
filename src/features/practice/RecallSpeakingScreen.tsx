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
      } catch (err: any) {
        setLoadError(err.message || '질문과 대본을 확인할 수 없습니다.');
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
        Alert.alert('녹음 시작 실패', err.message);
      }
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
      Alert.alert('녹음 검증 실패', '녹음 파일 확인에 실패했습니다: ' + err.message);
    }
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
      } catch (err: any) {
        Alert.alert('재생 오류', err.message);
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
      Alert.alert('저장 완료', '다시 말하기 녹음이 질문노트에 안전하게 저장되었습니다!', [
        { text: '기록 확인하기', onPress: () => onFinishSpeaking(noteId) },
      ]);
    } catch (err: any) {
      Alert.alert('저장 실패', err.message);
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
        <Text style={styles.headerTitle}>대본 숨기고 다시 말하기</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.selectedQuestion}>
          <Text style={styles.selectedQuestionLabel}>질문</Text>
          <Text style={styles.selectedQuestionText}>{questionOverride?.prompt_en || initialStory?.prompt_snapshot}</Text>
        </View>
        {/* Info Banner */}
        <View style={styles.infoBanner}>
          <Text style={styles.infoTitle}>🎯 실제 말하기 연습</Text>
          <Text style={styles.infoDesc}>
            10번 읽으며 익힌 기억을 떠올려 실제 내 목소리로 녹음해보세요. 완벽하게 외우지 않아도 의미가 통하면 충분합니다.
          </Text>
        </View>

        {/* Script Peek Section (Hidden by Default) */}
        <View style={styles.scriptSection}>
          <View style={styles.scriptHeaderRow}>
            <Text style={styles.sectionLabel}>대본 확인 (기본 숨김)</Text>
            {scriptOpened ? (
              <View style={styles.peekedBadge}>
                <Text style={styles.peekedBadgeText}>대본 열람 기록됨</Text>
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
                🙈 대본이 숨겨져 있습니다. 기억나는 대로 편안하게 말씀해보세요.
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
              {showScript ? '대본 다시 숨기기 ▲' : '대본 살짝 보기 ▼ (열람 여부 기록)'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Real Recording Section */}
        <View style={styles.recordingSection}>
          <Text style={styles.sectionLabel}>내 목소리 녹음</Text>

          <View style={styles.recordBox}>
            {isRecording ? (
              <View style={styles.recordingActive}>
                <Text style={styles.recordingPulse}>🔴 실시간 녹음 진행 중</Text>
                <Text style={styles.timerText}>{formatSeconds(recordSeconds)}</Text>
                <TouchableOpacity
                  style={styles.stopBtn}
                  onPress={handleStopRecording}
                  accessibilityRole="button"
                  accessibilityLabel="녹음 마치기"
                >
                  <Text style={styles.stopBtnText}>녹음 마치기 ⏹️</Text>
                </TouchableOpacity>
              </View>
            ) : recordedAsset ? (
              <View style={styles.recordedResult}>
                <Text style={styles.recordedTitle}>✅ 녹음 파일 생성 완료</Text>
                <Text style={styles.recordedSub}>
                  파일 크기: {(recordedAsset.file_size_bytes / 1024).toFixed(1)} KB (Document 내부 보존)
                </Text>

                <View style={styles.playbackRow}>
                  <TouchableOpacity
                    style={styles.playBtn}
                    onPress={handleTogglePlayback}
                    accessibilityRole="button"
                    accessibilityLabel="녹음 듣기 또는 정지"
                  >
                    <Text style={styles.playBtnText}>{isPlayingAudio ? '정지 ⏹️' : '녹음 확인 듣기 ▶️'}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.reRecordBtn}
                    onPress={handleStartRecording}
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
                accessibilityRole="button"
                accessibilityLabel="말하기 녹음 시작하기"
              >
                <Text style={styles.micIcon}>🎙️</Text>
                <Text style={styles.startBtnTitle}>말하기 녹음 시작</Text>
                <Text style={styles.startBtnDesc}>누르면 마이크 권한 확인 후 바로 녹음됩니다</Text>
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
            accessibilityLabel="다시 말하기 연습 완료 저장"
          >
            {isSaving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : isSaved ? (
              <Text style={styles.saveAttemptBtnText}>✓ 질문노트에 저장 완료</Text>
            ) : (
              <Text style={styles.saveAttemptBtnText}>다시 말하기 기록 저장하기 →</Text>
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
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  peekedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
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
