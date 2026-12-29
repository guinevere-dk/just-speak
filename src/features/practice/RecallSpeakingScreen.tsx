import { getVaultSession, authorizeVaultAudio, isVaultDatabaseActive } from '../../accounts/learningAccess';
import type { RecordingPort } from '../../services/recordingDraft';
import { ActionButton, Icon, PageScroll, SafeWindow, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { BrandLoader } from '../../components/ui';
import { colors as designColors } from '../../theme/tokens';
import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Alert,
  AppState,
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
import { getRecallQuestionMetadata } from './recallQuestionMetadata';
import { QuestionMetadata } from '../../ui/QuestionMetadata';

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
  const portRef=useRef<RecordingPort|null>(null);
  if(!portRef.current){const session=getVaultSession(db);portRef.current=session?require('../../accounts/nativeVaultRecording').createScopedRecordingPort(session):AudioService;}
  const recording=portRef.current!;
  const scopedRecording=Boolean(getVaultSession(db));
  const removeDraft=(uri:string)=>scopedRecording?Promise.resolve():FileStorageService.deleteFileSafe(uri);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answerVersion, setAnswerVersion] = useState<AnswerVersion | null>(null);
  const [initialStory, setInitialStory] = useState<InitialStory | null>(null);
  const metadata = getRecallQuestionMetadata(questionOverride, initialStory);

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

  const captureVerifiedDraft = async (asset: AudioAsset) => {
    if (currentAudioUriRef.current && currentAudioUriRef.current !== asset.file_uri) {
      await removeDraft(currentAudioUriRef.current);
    }
    currentAudioUriRef.current = asset.file_uri;
    actionIdRef.current = 'act_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
    setRecordedAsset(asset);
  };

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
      void recording.discardRecording();
      if (!persistedRef.current && currentAudioUriRef.current) {
        removeDraft(currentAudioUriRef.current);
      }
    };
  }, [noteId, answerVersionId, questionOverride]);

  useEffect(()=>{
    if(!scopedRecording)return;
    const listener=AppState.addEventListener('change',next=>{
      if(next==='active'||!isRecording)return;
      if(timerRef.current)clearInterval(timerRef.current);setIsRecording(false);
      // Background interruption finalizes only a local draft. It never counts
      // practice or resumes the microphone automatically on foreground.
      void recording.stopRecordingAndVerify('practice_speaking').then(captureVerifiedDraft).catch(()=>{});
    });
    return()=>listener.remove();
  },[recording,isRecording,scopedRecording]);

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
      await recording.startRecording();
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
      const asset = await recording.stopRecordingAndVerify('practice_speaking');
      await captureVerifiedDraft(asset);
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
        await authorizeVaultAudio(db,recordedAsset);
        await AudioService.playAudio(recordedAsset.file_uri,undefined,()=>isVaultDatabaseActive(db));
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
        await removeDraft(uri);
      });

      persistedRef.current = true;
      setIsSaved(true);
      Alert.alert('연습을 저장했어요', '답변노트에서 녹음과 코칭을 확인할 수 있어요.', [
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
      <Screen style={styles.centerContainer}>
        <BrandLoader size="large" color={designColors.brandPrimary} />
      </Screen>
    );
  }

  if (loadError) {
    return (
      <Screen style={styles.centerContainer}>
        <Text>{loadError}</Text>
        <TouchableOpacity style={styles.exitBtn} onPress={onExit} accessibilityRole="button" accessibilityLabel="돌아가기">
          <Text style={styles.exitText}>돌아가기</Text>
        </TouchableOpacity>
      </Screen>
    );
  }

  return (
    <Screen style={styles.container}>
      <ScreenHeader title="대본 없이 다시 말하기" onBack={onExit} backLabel="나가기" />

      <PageScroll>
        <View style={styles.selectedQuestion}>
          {metadata ? <QuestionMetadata family={metadata.family} variant={metadata.variant}/> : null}

          <Text style={styles.selectedQuestionText}>{questionOverride?.prompt_en || initialStory?.prompt_snapshot}</Text>
        </View>
        {/* Info Banner */}
        <View style={styles.infoBanner}>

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
          ) : null}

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
                {isRecordingStarting ? <BrandLoader size="small" color={designColors.brandPrimary} /> : <View style={ui.recordButton}><Icon name="mic" size={32} color={colors.surface} /></View>}
                <Text style={styles.startBtnTitle}>{isRecordingStarting ? '녹음을 준비하고 있어요...' : '녹음 시작'}</Text>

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
              <BrandLoader size="small" color={designColors.textInverse} />
            ) : isSaved ? (
              <Text style={styles.saveAttemptBtnText}>답변노트에 저장됨</Text>
            ) : (
              <Text style={styles.saveAttemptBtnText}>연습 저장하기</Text>
            )}
          </TouchableOpacity>
        ) : null}
      </PageScroll>
    </Screen>
  );
};

const styles = StyleSheet.create({
  selectedQuestion: { marginBottom: space.lg },
  selectedQuestionText: { fontSize: 22, lineHeight: 32, color: colors.ink, fontWeight: '600' },
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  exitBtn: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  exitText: {
    fontSize: 15,
    color: colors.muted,
    fontWeight: '600',
  },
  infoBanner: { marginBottom: space.lg, },
  infoDesc: { ...type.small, color: colors.muted, },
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
    color: colors.ink,
  },
  peekedBadge: {
    backgroundColor: colors.soft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  peekedBadgeText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  scriptVisibleBox: { backgroundColor: colors.surface, padding: space.lg, borderRadius: radius.md, marginBottom: space.md, },
  scriptText: {
    fontSize: 16,
    lineHeight: 24,
    color: colors.ink,
  },
  toggleScriptBtn: { ...ui.action, ...ui.secondary, },
  toggleScriptBtnText: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
  },
  recordingSection: {
    marginBottom: 24,
  },
  recordBox: { alignItems: 'center', paddingVertical: space.lg, },
  startBtn: { ...ui.action, flexDirection: 'column', gap: space.lg, },
  startBtnTitle: { ...type.body, color: colors.ink, fontWeight: '600', },
  recordingActive: {
    alignItems: 'center',
  },
  recordingPulse: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.danger,
    marginBottom: 6,
  },
  timerText: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: 16,
  },
  stopBtn: { ...ui.action, backgroundColor: colors.danger, },
  stopBtnText: {
    color: colors.surface,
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
  playbackRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md, },
  playBtn: { ...ui.action, ...ui.secondary, },
  playBtnText: { ...ui.actionText, color: colors.primary, },
  reRecordBtn: { ...ui.action, },
  reRecordBtnText: {
    color: colors.muted,
    fontWeight: '600',
    fontSize: 14,
  },
  saveAttemptBtn: { ...ui.action, backgroundColor: colors.primary, },
  disabledBtn: {
    opacity: 0.6,
  },
  saveAttemptBtnText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: '700',
  },
});
