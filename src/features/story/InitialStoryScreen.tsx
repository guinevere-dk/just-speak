import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ScrollView,
  SafeAreaView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { QuestionFamily, QuestionVariant, AudioAsset, AnswerSourceType } from '../../domain/types';
import {
  getUserNoteByFamily,
  getInitialStoryByNote,
  saveInitialStoryAndNote,
} from '../../data/repository';
import { AudioService } from '../../services/audioService';
import { FileStorageService } from '../../services/fileStorage';
import { resolveScriptSourceType } from '../../domain/practiceRules';
import { DisconnectedAnalysisProvider } from '../../services/aiContract';
import { DEV_SAMPLE_ANSWERS } from '../../data/seedData';
import {
  executeLearningPipeline,
  LearningPipelineResult,
  PipelineError,
} from '../../services/learningPipelineService';
import { createGatewayAiProviders } from '../../ai/adapters/gatewayAiProvider';

interface InitialStoryScreenProps {
  db: IDatabase;
  userId: string;
  family: QuestionFamily;
  variant: QuestionVariant;
  initialMode: 'audio' | 'text';
  onStorySaved: (noteId: string) => void;
  onCancel: () => void;
}

export const InitialStoryScreen: React.FC<InitialStoryScreenProps> = ({
  db,
  userId,
  family,
  variant,
  initialMode,
  onStorySaved,
  onCancel,
}) => {
  const [mode, setMode] = useState<'audio' | 'text'>(initialMode);
  const [storyText, setStoryText] = useState('');
  const [scriptText, setScriptText] = useState('');
  const [scriptSourceType, setScriptSourceType] = useState<AnswerSourceType>('user_written');
  const [isFixtureLoaded, setIsFixtureLoaded] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const originalFixtureScriptRef = useRef<string | null>(null);
  const persistedRef = useRef<boolean>(false);
  const currentAudioUriRef = useRef<string | null>(null);

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAsset, setRecordedAsset] = useState<AudioAsset | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  // Vertical Slice Pipeline state
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [pipelineProgress, setPipelineProgress] = useState<string | null>(null);
  const [pipelineError, setPipelineError] = useState<PipelineError | null>(null);
  const [pipelineResult, setPipelineResult] = useState<LearningPipelineResult | null>(null);

  // Loading / saving
  const [isSaving, setIsSaving] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Check if initial story already exists for this note
    async function checkExisting() {
      const existingNote = await getUserNoteByFamily(db, userId, family.id);
      if (existingNote) {
        const existingStory = await getInitialStoryByNote(db, existingNote.id);
        if (existingStory) {
          Alert.alert(
            '알림',
            '이 질문노트에는 이미 처음 이야기가 보존되어 있습니다 (불변 규칙).\n기존 노트 상세로 이동합니다.',
            [{ text: '확인', onPress: () => onStorySaved(existingNote.id) }]
          );
        }
      }
    }
    checkExisting();

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      AudioService.stopPlayback();
      if (!persistedRef.current && currentAudioUriRef.current) {
        FileStorageService.deleteFileSafe(currentAudioUriRef.current);
      }
    };
  }, []);

  const handleStartRecording = async () => {
    try {
      setAiNotice(null);
      await AudioService.startRecording();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((sec) => sec + 1);
      }, 1000);
    } catch (err: any) {
      if (err.message === 'PERMISSION_DENIED') {
        Alert.alert(
          '마이크 권한 필요',
          '녹음을 진행하려면 마이크 권한이 필요합니다. 설정에서 권한을 허용하거나 글로 답하기를 이용하세요.'
        );
      } else {
        Alert.alert('녹음 시작 실패', err.message || '마이크를 초기화할 수 없습니다.');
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
      const asset = await AudioService.stopRecordingAndVerify('initial_story');
      if (currentAudioUriRef.current && currentAudioUriRef.current !== asset.file_uri) {
        await FileStorageService.deleteFileSafe(currentAudioUriRef.current);
      }
      currentAudioUriRef.current = asset.file_uri;
      setRecordedAsset(asset);
    } catch (err: any) {
      Alert.alert('녹음 저장 실패', '녹음 파일 검증에 실패했습니다: ' + err.message);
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
        Alert.alert('재생 오류', '오디오 파일을 재생할 수 없습니다: ' + err.message);
      }
    }
  };

  const handleLoadDevFixture = () => {
    const sample = DEV_SAMPLE_ANSWERS[family.id];
    if (sample) {
      // ONLY populate scriptText! Never touch storyText or audio!
      setScriptText(sample.script);
      originalFixtureScriptRef.current = sample.script;
      setScriptSourceType('development_fixture');
      setIsFixtureLoaded(true);
      setAiNotice('개발용 예시 대본이 불러와졌습니다 (source: development_fixture, AI 생성 아님).');
    }
  };

  const handleScriptChange = (txt: string) => {
    setScriptText(txt);
    const resolved = resolveScriptSourceType(isFixtureLoaded, originalFixtureScriptRef.current, txt);
    setScriptSourceType(resolved);
  };

  const handleStoryChange = (txt: string) => {
    // Editing storyText does NOT affect scriptSourceType
    setStoryText(txt);
  };

  const handleRequestAi = async () => {
    const provider = new DisconnectedAnalysisProvider();
    const result = await provider.analyzeStory({
      promptEn: variant.prompt_en,
      taskType: family.task_type,
      storyText: storyText || null,
      audioAssetUri: recordedAsset?.file_uri || null,
      requestedStyle: 'simple',
    });
    setAiNotice(`[${result.status}] ${result.error_message}`);
  };

  const handleExecutePipeline = async () => {
    if (!recordedAsset) {
      Alert.alert('녹음 필요', '먼저 마이크로 처음 이야기를 녹음해주세요.');
      return;
    }

    setPipelineError(null);
    setPipelineProgress('학습 파이프라인 초기화 중...');
    setIsPipelineRunning(true);

    try {
      const result = await executeLearningPipeline({
        db,
        userId,
        family,
        variant,
        audioAsset: recordedAsset,
        requestedStyle: 'simple',
        providers: createGatewayAiProviders('http://127.0.0.1:3000'),
        onProgress: (_stage, message) => {
          setPipelineProgress(message);
        },
      });

      persistedRef.current = true;
      setPipelineResult(result);
      if (result.answerGeneration.answer) {
        setScriptText(result.answerGeneration.answer);
        setScriptSourceType('ai_generated');
      }
      if (result.transcriptRaw.text) {
        setStoryText(result.transcriptRaw.text);
      }
      setAiNotice('AI 분석 및 추천 대본이 성공적으로 생성되어 로컬에 저장되었습니다.');
    } catch (err: any) {
      if (err instanceof PipelineError) {
        setPipelineError(err);
      } else {
        setPipelineError(new PipelineError('recording_error', err.message || String(err)));
      }
    } finally {
      setIsPipelineRunning(false);
      setPipelineProgress(null);
    }
  };

  const handleSaveAndProceed = async () => {
    if (mode === 'text' && !storyText.trim()) {
      Alert.alert('입력 필요', '처음 떠오르는 이야기를 글(한국어, 영어 등)로 작성해주세요.');
      return;
    }
    if (mode === 'audio' && !recordedAsset) {
      Alert.alert('녹음 필요', '먼저 마이크로 처음 이야기를 녹음해주세요.');
      return;
    }

    setIsSaving(true);
    try {
      const inputType = mode === 'audio' ? 'audio' : 'text';

      const result = await saveInitialStoryAndNote(db, {
        userId,
        familyId: family.id,
        questionVariantId: variant.id,
        promptSnapshot: variant.prompt_en,
        variantVersion: variant.variant_version,
        inputType,
        storyText: storyText.trim() ? storyText.trim() : null,
        audioAsset: recordedAsset,
        initialScriptContent: scriptText.trim() ? scriptText.trim() : null,
        scriptSourceType: scriptText.trim() ? scriptSourceType : undefined,
      }, async (uri) => {
        await FileStorageService.deleteFileSafe(uri);
      });

      persistedRef.current = true;
      onStorySaved(result.note.id);
    } catch (err: any) {
      Alert.alert('저장 실패', '처음 이야기를 저장하지 못했습니다: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Navigation Bar */}
        <View style={styles.navBar}>
          <TouchableOpacity onPress={onCancel} style={styles.cancelButton} accessibilityRole="button" accessibilityLabel="취소하고 돌아가기">
            <Text style={styles.cancelText}>← 뒤로</Text>
          </TouchableOpacity>
          <Text style={styles.navTitle}>처음 이야기 남기기</Text>
          <View style={{ width: 48 }} />
        </View>

        {/* Question Banner */}
        <View style={styles.questionCard}>
          <Text style={styles.questionTitle}>{family.title_ko}</Text>
          <Text style={styles.promptEn}>{variant.prompt_en}</Text>
        </View>

        {/* Input Mode Selector */}
        <View style={styles.modeTabs}>
          <TouchableOpacity
            style={[styles.modeTab, mode === 'audio' && styles.activeModeTab]}
            onPress={() => setMode('audio')}
            accessibilityRole="tab"
            accessibilityLabel="음성으로 녹음 모드"
          >
            <Text style={[styles.modeTabText, mode === 'audio' && styles.activeModeTabText]}>🎙️ 음성 녹음</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modeTab, mode === 'text' && styles.activeModeTab]}
            onPress={() => setMode('text')}
            accessibilityRole="tab"
            accessibilityLabel="글로 작성 모드"
          >
            <Text style={[styles.modeTabText, mode === 'text' && styles.activeModeTabText]}>✍️ 글로 작성</Text>
          </TouchableOpacity>
        </View>

        {/* Dev Sample Loader */}
        <TouchableOpacity
          style={styles.fixtureButton}
          onPress={handleLoadDevFixture}
          accessibilityRole="button"
          accessibilityLabel="개발용 예시 대본 불러오기"
        >
          <Text style={styles.fixtureButtonText}>📦 개발용 예시 대본 불러오기 (샘플 데이터)</Text>
        </TouchableOpacity>

        {/* Mode Specific Input */}
        {mode === 'audio' ? (
          <View style={styles.recordingSection}>
            <Text style={styles.sectionLabel}>처음 이야기 녹음</Text>
            <Text style={styles.sectionSubLabel}>
              생각나는 내용을 자유롭게 말해보세요. 마이크 녹음 버튼을 누르면 권한을 확인하고 녹음을 시작합니다.
            </Text>

            <View style={styles.micCard}>
              {isRecording ? (
                <View style={styles.recordingActiveBox}>
                  <Text style={styles.recordingPulse}>🔴 녹음 중...</Text>
                  <Text style={styles.timerText}>{formatSeconds(recordSeconds)}</Text>
                  <TouchableOpacity
                    style={styles.stopButton}
                    onPress={handleStopRecording}
                    accessibilityRole="button"
                    accessibilityLabel="녹음 완료하기"
                  >
                    <Text style={styles.stopButtonText}>녹음 완료 ⏹️</Text>
                  </TouchableOpacity>
                </View>
              ) : recordedAsset ? (
                <View style={styles.recordedBox}>
                  <Text style={styles.recordedTitle}>✅ 녹음 완료</Text>
                  <Text style={styles.recordedInfo}>
                    크기: {(recordedAsset.file_size_bytes / 1024).toFixed(1)} KB (Document 영구 저장)
                  </Text>
                  <View style={styles.playbackRow}>
                    <TouchableOpacity
                      style={styles.playButton}
                      onPress={handleTogglePlayback}
                      accessibilityRole="button"
                      accessibilityLabel="녹음된 오디오 재생 또는 정지"
                    >
                      <Text style={styles.playButtonText}>{isPlayingAudio ? '정지 ⏹️' : '재생 듣기 ▶️'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.reRecordButton}
                      onPress={handleStartRecording}
                      accessibilityRole="button"
                      accessibilityLabel="다시 녹음하기"
                    >
                      <Text style={styles.reRecordText}>다시 녹음</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Vertical Slice Pipeline Trigger */}
                  <TouchableOpacity
                    style={[styles.pipelineButton, isPipelineRunning && styles.disabledButton]}
                    onPress={handleExecutePipeline}
                    disabled={isPipelineRunning}
                    accessibilityRole="button"
                    accessibilityLabel="AI 학습 파이프라인 실행"
                  >
                    {isPipelineRunning ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.pipelineButtonText}>
                        ⚡ AI 분석 및 추천 대본 생성 (전사+대본+분석)
                      </Text>
                    )}
                  </TouchableOpacity>

                  {/* Progress Indicator */}
                  {isPipelineRunning && pipelineProgress ? (
                    <View style={styles.pipelineLoadingBox}>
                      <ActivityIndicator size="small" color="#4F46E5" />
                      <Text style={styles.pipelineProgressText}>{pipelineProgress}</Text>
                    </View>
                  ) : null}

                  {/* Error Box */}
                  {pipelineError ? (
                    <View style={styles.pipelineErrorBox}>
                      <Text style={styles.pipelineErrorTitle}>
                        ⚠️ [{pipelineError.stage}] 실패
                      </Text>
                      <Text style={styles.pipelineErrorText}>{pipelineError.message}</Text>
                      <TouchableOpacity
                        style={styles.retryButton}
                        onPress={handleExecutePipeline}
                        accessibilityRole="button"
                        accessibilityLabel="재시도"
                      >
                        <Text style={styles.retryButtonText}>🔄 다시 시도하기 (최대 1회 자동 재시도 정책)</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  {/* Completed Slice Result Card */}
                  {pipelineResult ? (
                    <View style={styles.pipelineResultCard}>
                      <Text style={styles.pipelineResultHeader}>
                        🎉 AI 학습 파이프라인 완료 (로컬 DB 영구 저장됨)
                      </Text>

                      {/* 1. Transcript */}
                      <View style={styles.sliceSection}>
                        <Text style={styles.sliceSectionLabel}>🎙️ 전사된 내 발화 (TranscriptRaw)</Text>
                        <Text style={styles.sliceTranscriptText}>
                          {pipelineResult.transcriptRaw.text}
                        </Text>
                      </View>

                      {/* 2. Recommended Answer */}
                      <View style={styles.sliceSection}>
                        <Text style={styles.sliceSectionLabel}>✨ 추천 답변 대본 (gpt-5.6-luna)</Text>
                        <Text style={styles.sliceAnswerText}>
                          {pipelineResult.answerGeneration.answer}
                        </Text>
                      </View>

                      {/* 3. Key Expressions */}
                      {pipelineResult.answerGeneration.expressions &&
                      pipelineResult.answerGeneration.expressions.length > 0 ? (
                        <View style={styles.sliceSection}>
                          <Text style={styles.sliceSectionLabel}>💡 핵심 추천 표현</Text>
                          {pipelineResult.answerGeneration.expressions.map((expr, i) => (
                            <View key={i} style={styles.exprCard}>
                              <Text style={styles.exprEng}>{expr.english_expression}</Text>
                              <Text style={styles.exprKo}>{expr.meaning_ko}</Text>
                              <Text style={styles.exprUsage}>예: {expr.usage_example}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}

                      {/* 4. Practice Analysis Feedback */}
                      <View style={styles.sliceSection}>
                        <Text style={styles.sliceSectionLabel}>
                          🔍 발화 텍스트 분석 & 피드백 (PracticeAnalysis)
                        </Text>
                        <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>
                          ※ 전사 텍스트 기반 피드백입니다. (정밀 발음/음향 분석은 MVP 범위 외)
                        </Text>
                        <View style={styles.fitBadgeRow}>
                          <Text style={styles.fitBadgeLabel}>질문 적합도:</Text>
                          <View style={styles.fitBadge}>
                            <Text style={styles.fitBadgeText}>
                              {pipelineResult.practiceAnalysis.question_fit}
                            </Text>
                          </View>
                        </View>
                        {pipelineResult.practiceAnalysis.evidence_backed_corrections?.map((c, i) => (
                          <View key={i} style={styles.correctionCard}>
                            <Text style={styles.correctionKind}>[{c.kind}] "{c.original_quote}"</Text>
                            <Text style={styles.correctionSuggested}>→ {c.suggested_correction}</Text>
                            <Text style={styles.correctionReason}>{c.reason_ko}</Text>
                          </View>
                        ))}
                        {pipelineResult.practiceAnalysis.next_practice_suggestion ? (
                          <Text style={styles.nextPracticeText}>
                            👉 다음 팁: {pipelineResult.practiceAnalysis.next_practice_suggestion}
                          </Text>
                        ) : null}
                      </View>

                      <TouchableOpacity
                        style={styles.proceedNoteBtn}
                        onPress={() => onStorySaved(pipelineResult.note.id)}
                        accessibilityRole="button"
                        accessibilityLabel="답변노트로 이동"
                      >
                        <Text style={styles.proceedNoteBtnText}>답변노트에서 10회 읽기 시작하기 →</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.recordStartButton}
                  onPress={handleStartRecording}
                  accessibilityRole="button"
                  accessibilityLabel="녹음 시작하기"
                >
                  <Text style={styles.recordIcon}>🎙️</Text>
                  <Text style={styles.recordStartText}>녹음 시작</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.textSection}>
            <Text style={styles.sectionLabel}>처음 이야기 글</Text>
            <TextInput
              style={styles.textInput}
              multiline
              numberOfLines={4}
              placeholder="질문에 대해 떠오르는 이야기를 적어보세요 (한국어/영어/혼합 가능)"
              placeholderTextColor="#9CA3AF"
              value={storyText}
              onChangeText={handleStoryChange}
            />
          </View>
        )}

        {/* Script Selection Section */}
        <View style={styles.scriptSection}>
          <View style={styles.scriptHeaderRow}>
            <Text style={styles.sectionLabel}>10회 읽기용 대본 준비</Text>
            {scriptSourceType === 'development_fixture' ? (
              <View style={styles.fixtureBadge}>
                <Text style={styles.fixtureBadgeText}>개발용 예시 대본</Text>
              </View>
            ) : (
              <View style={styles.userWrittenBadge}>
                <Text style={styles.userWrittenBadgeText}>직접 작성 대본</Text>
              </View>
            )}
          </View>

          <TextInput
            style={[styles.textInput, styles.scriptInput]}
            multiline
            numberOfLines={4}
            placeholder="연습할 영어 대본을 직접 입력하거나 위의 '개발용 예시 대본 불러오기'를 누르세요."
            placeholderTextColor="#9CA3AF"
            value={scriptText}
            onChangeText={handleScriptChange}
          />

          <TouchableOpacity
            style={styles.aiButton}
            onPress={handleRequestAi}
            accessibilityRole="button"
            accessibilityLabel="AI 추천 대본 요청"
          >
            <Text style={styles.aiButtonText}>🤖 AI 대본 추천 요청 (P0 연결 확인)</Text>
          </TouchableOpacity>

          {aiNotice ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>{aiNotice}</Text>
            </View>
          ) : null}
        </View>

        {/* Primary Save Button */}
        <TouchableOpacity
          style={[styles.saveButton, isSaving && styles.disabledButton]}
          onPress={handleSaveAndProceed}
          disabled={isSaving}
          accessibilityRole="button"
          accessibilityLabel="처음 이야기 저장하고 시작하기"
        >
          {isSaving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>처음 이야기 저장하고 시작하기 →</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  cancelButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  cancelText: {
    fontSize: 16,
    color: '#4F46E5',
    fontWeight: '600',
  },
  navTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  questionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  questionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4F46E5',
    marginBottom: 6,
  },
  promptEn: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
    lineHeight: 22,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 10,
    padding: 3,
    marginBottom: 16,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  activeModeTab: {
    backgroundColor: '#FFFFFF',
  },
  modeTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  activeModeTabText: {
    color: '#1F2937',
    fontWeight: '700',
  },
  fixtureButton: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginBottom: 20,
  },
  fixtureButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
  },
  recordingSection: {
    marginBottom: 20,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 6,
  },
  sectionSubLabel: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 12,
    lineHeight: 18,
  },
  micCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    minHeight: 140,
  },
  recordStartButton: {
    alignItems: 'center',
  },
  recordIcon: {
    fontSize: 44,
    marginBottom: 8,
  },
  recordStartText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#DC2626',
  },
  recordingActiveBox: {
    alignItems: 'center',
  },
  recordingPulse: {
    fontSize: 16,
    fontWeight: '700',
    color: '#DC2626',
    marginBottom: 6,
  },
  timerText: {
    fontSize: 28,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 14,
  },
  stopButton: {
    backgroundColor: '#DC2626',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  stopButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  recordedBox: {
    alignItems: 'center',
    width: '100%',
  },
  recordedTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#059669',
    marginBottom: 4,
  },
  recordedInfo: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 12,
  },
  playbackRow: {
    flexDirection: 'row',
    gap: 12,
  },
  playButton: {
    backgroundColor: '#10B981',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  playButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  reRecordButton: {
    backgroundColor: '#F3F4F6',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  reRecordText: {
    color: '#4B5563',
    fontWeight: '600',
    fontSize: 13,
  },
  textSection: {
    marginBottom: 20,
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    lineHeight: 22,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    textAlignVertical: 'top',
    minHeight: 100,
    color: '#111827',
  },
  scriptSection: {
    marginTop: 10,
    marginBottom: 24,
  },
  scriptHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  fixtureBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  fixtureBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  userWrittenBadge: {
    backgroundColor: '#E0E7FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  userWrittenBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4338CA',
  },
  scriptInput: {
    minHeight: 110,
    borderColor: '#4F46E5',
    borderWidth: 1.5,
  },
  aiButton: {
    marginTop: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  aiButtonText: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '600',
  },
  noticeBox: {
    marginTop: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 8,
    padding: 10,
  },
  noticeText: {
    fontSize: 12,
    color: '#1E40AF',
    lineHeight: 17,
  },
  saveButton: {
    backgroundColor: '#4F46E5',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  disabledButton: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  pipelineButton: {
    backgroundColor: '#4F46E5',
    marginTop: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  pipelineButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  pipelineLoadingBox: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    padding: 10,
    borderRadius: 8,
  },
  pipelineProgressText: {
    marginLeft: 8,
    fontSize: 13,
    color: '#4338CA',
    fontWeight: '600',
  },
  pipelineErrorBox: {
    marginTop: 10,
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
  },
  pipelineErrorTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#DC2626',
    marginBottom: 4,
  },
  pipelineErrorText: {
    fontSize: 12,
    color: '#991B1B',
    lineHeight: 18,
    marginBottom: 8,
  },
  retryButton: {
    backgroundColor: '#DC2626',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  pipelineResultCard: {
    marginTop: 14,
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  pipelineResultHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: '#166534',
    marginBottom: 12,
  },
  sliceSection: {
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sliceSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
    marginBottom: 6,
  },
  sliceTranscriptText: {
    fontSize: 14,
    color: '#1F2937',
    lineHeight: 20,
    fontStyle: 'italic',
  },
  sliceAnswerText: {
    fontSize: 14,
    color: '#1E40AF',
    lineHeight: 21,
    fontWeight: '500',
  },
  exprCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 6,
    padding: 8,
    marginBottom: 6,
  },
  exprEng: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4338CA',
  },
  exprKo: {
    fontSize: 12,
    color: '#4B5563',
    marginTop: 2,
  },
  exprUsage: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
    fontStyle: 'italic',
  },
  fitBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  fitBadgeLabel: {
    fontSize: 12,
    color: '#4B5563',
    marginRight: 6,
  },
  fitBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  fitBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  correctionCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 6,
    padding: 8,
    marginBottom: 6,
  },
  correctionKind: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  correctionSuggested: {
    fontSize: 13,
    fontWeight: '600',
    color: '#15803D',
    marginTop: 2,
  },
  correctionReason: {
    fontSize: 11,
    color: '#4B5563',
    marginTop: 2,
  },
  nextPracticeText: {
    fontSize: 12,
    color: '#1E40AF',
    marginTop: 6,
    fontWeight: '600',
  },
  proceedNoteBtn: {
    backgroundColor: '#16A34A',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 6,
  },
  proceedNoteBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});