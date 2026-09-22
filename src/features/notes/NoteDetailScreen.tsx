import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import {
  QuestionFamily,
  UserQuestionNote,
  AnswerVersion,
  InitialStory,
  PracticeAttempt,
  PracticeSession,
  PracticeSummary,
  AudioAsset,
  QuestionLearningRecord,
  PracticeAttemptAnalysis,
} from '../../domain/types';
import {
  getNoteCurrentAnswer,
  getAnswerVersionsByNote,
  getInitialStoryByNote,
  getPracticeSummaryByNote,
  getNotePracticeAttempts,
  createAnswerVersion,
  switchCurrentAnswerVersion,
  getAudioAssetById,
  getLatestLearningRecordByNote,
  getActiveReadingSession,
  getPracticeAttemptAnalysesForNote,
} from '../../data/repository';
import { AudioService } from '../../services/audioService';
import { DEV_SAMPLE_ANSWERS } from '../../data/seedData';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../../ai/contracts';
import { executeRecallAnalysisPipeline } from '../../services/recallAnalysisService';
import { createGatewayAiProviders } from '../../ai/adapters/gatewayAiProvider';

interface NoteDetailScreenProps {
  db: IDatabase;
  userId: string;
  noteId: string;
  onBack: () => void;
  onStartTenRead: (noteId: string, answerVersionId: string) => void;
  onStartRecallSpeaking: (noteId: string, answerVersionId: string) => void;
}

export const NoteDetailScreen: React.FC<NoteDetailScreenProps> = ({
  db,
  userId,
  noteId,
  onBack,
  onStartTenRead,
  onStartRecallSpeaking,
}) => {
  const [activeTab, setActiveTab] = useState<'answer' | 'history'>('answer');
  const [loading, setLoading] = useState(true);

  // Data
  const [family, setFamily] = useState<QuestionFamily | null>(null);
  const [initialStory, setInitialStory] = useState<InitialStory | null>(null);
  const [initialStoryAudio, setInitialStoryAudio] = useState<AudioAsset | null>(null);
  const [currentAnswer, setCurrentAnswer] = useState<AnswerVersion | null>(null);
  const [answerVersions, setAnswerVersions] = useState<AnswerVersion[]>([]);
  const [attempts, setAttempts] = useState<PracticeAttempt[]>([]);
  const [summary, setSummary] = useState<PracticeSummary | null>(null);
  const [activeReadingProgress, setActiveReadingProgress] = useState<{ session: PracticeSession; completedCount: number } | null>(null);

  // New version modal
  const [modalVisible, setModalVisible] = useState(false);
  const [newVersionText, setNewVersionText] = useState('');
  const [isSubmittingVersion, setIsSubmittingVersion] = useState(false);

  // Playback state
  const [playingAssetId, setPlayingAssetId] = useState<string | null>(null);
  const [audioAssetsMap, setAudioAssetsMap] = useState<Record<string, AudioAsset>>({});

  // Restored Learning Record State (P2 Vertical Slice)
  const [learningRecord, setLearningRecord] = useState<QuestionLearningRecord | null>(null);
  const [parsedAnswerGen, setParsedAnswerGen] = useState<AnswerGenerationOutput | null>(null);
  const [parsedPracticeAnalysis, setParsedPracticeAnalysis] = useState<PracticeAnalysisOutput | null>(null);

  // Recall Speaking Analysis State (P3-PRACTICE-03A)
  const [attemptAnalysesMap, setAttemptAnalysesMap] = useState<Record<string, PracticeAttemptAnalysis>>({});
  const [expandedAnalysisId, setExpandedAnalysisId] = useState<string | null>(null);
  const [analyzingAttemptId, setAnalyzingAttemptId] = useState<string | null>(null);
  const [analysisProgressMsg, setAnalysisProgressMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const note = await db.getFirstAsync<UserQuestionNote>(
        'SELECT * FROM user_question_notes WHERE id = ?;',
        [noteId]
      );
      if (note) {
        const fam = await db.getFirstAsync<QuestionFamily>(
          'SELECT * FROM question_families WHERE id = ?;',
          [note.family_id]
        );
        setFamily(fam);
      }

      const curAns = await getNoteCurrentAnswer(db, noteId);
      setCurrentAnswer(curAns);

      if (curAns) {
        const activeSess = await getActiveReadingSession(db, noteId, curAns.id);
        setActiveReadingProgress(activeSess);
      } else {
        setActiveReadingProgress(null);
      }

      const allVersions = await getAnswerVersionsByNote(db, noteId);
      setAnswerVersions(allVersions);

      const story = await getInitialStoryByNote(db, noteId);
      setInitialStory(story);

      if (story?.audio_asset_id) {
        const asset = await getAudioAssetById(db, story.audio_asset_id);
        if (asset) setInitialStoryAudio(asset);
      }

      const sum = await getPracticeSummaryByNote(db, noteId);
      setSummary(sum);

      const allAttempts = await getNotePracticeAttempts(db, noteId);
      setAttempts(allAttempts);

      // Load audio assets for speaking attempts
      const assetsMap: Record<string, AudioAsset> = {};
      for (const att of allAttempts) {
        if (att.audio_asset_id && !assetsMap[att.audio_asset_id]) {
          const asset = await getAudioAssetById(db, att.audio_asset_id);
          if (asset) assetsMap[att.audio_asset_id] = asset;
        }
      }
      setAudioAssetsMap(assetsMap);

      // Restore persisted learning record for this question
      const record = await getLatestLearningRecordByNote(db, noteId);
      setLearningRecord(record);
      if (record) {
        try {
          const ag = JSON.parse(record.answer_generation_json);
          setParsedAnswerGen(ag);
        } catch {
          setParsedAnswerGen(null);
        }
        try {
          const pa = JSON.parse(record.practice_analysis_json);
          setParsedPracticeAnalysis(pa);
        } catch {
          setParsedPracticeAnalysis(null);
        }
      } else {
        setParsedAnswerGen(null);
        setParsedPracticeAnalysis(null);
      }

      // Load persistent attempt analyses for speaking attempts
      const attemptAnalyses = await getPracticeAttemptAnalysesForNote(db, noteId);
      const analysesMap: Record<string, PracticeAttemptAnalysis> = {};
      for (const a of attemptAnalyses) {
        analysesMap[a.practice_attempt_id] = a;
      }
      setAttemptAnalysesMap(analysesMap);
    } catch (err: any) {
      Alert.alert('데이터 로드 실패', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestRecallAnalysis = async (attempt: PracticeAttempt) => {
    if (analyzingAttemptId) return;
    setExpandedAnalysisId(attempt.id);
    setAnalyzingAttemptId(attempt.id);
    setAnalysisProgressMsg('AI 분석 준비 중...');

    try {
      const providers = createGatewayAiProviders();

      await executeRecallAnalysisPipeline({
        db,
        practiceAttemptId: attempt.id,
        providers: {
          transcriptionProvider: providers.transcriptionProvider,
          practiceAnalysisProvider: providers.practiceAnalysisProvider,
        },
        onProgress: (_status, msg) => {
          setAnalysisProgressMsg(msg);
        },
      });

      await loadData();
    } catch (err: any) {
      Alert.alert('분석 실패', err.message || '말하기 분석 중 오류가 발생했습니다.');
      await loadData();
    } finally {
      setAnalyzingAttemptId(null);
      setAnalysisProgressMsg(null);
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      AudioService.stopPlayback();
    };
  }, [noteId]);

  const handleSwitchVersion = async (avId: string) => {
    try {
      await switchCurrentAnswerVersion(db, noteId, avId);
      await loadData();
    } catch (err: any) {
      Alert.alert('버전 전환 오류', err.message);
    }
  };

  const handleCreateNewVersion = async () => {
    if (!newVersionText.trim()) {
      Alert.alert('입력 필요', '대본 내용을 입력해주세요.');
      return;
    }

    setIsSubmittingVersion(true);
    try {
      await createAnswerVersion(db, noteId, newVersionText.trim(), 'user_written', 'simple', false);
      setModalVisible(false);
      setNewVersionText('');
      await loadData();
      Alert.alert('알림', '새 대본이 등록되었습니다.\n학습에 사용할 대본은 목록에서 직접 선택하세요.');
    } catch (err: any) {
      Alert.alert('대본 저장 실패', err.message);
    } finally {
      setIsSubmittingVersion(false);
    }
  };

  const handleAddFixtureVersion = async () => {
    if (!family) return;
    const sample = DEV_SAMPLE_ANSWERS[family.id];
    if (!sample) return;

    try {
      await createAnswerVersion(db, noteId, sample.script, 'development_fixture', 'simple', false);
      await loadData();
      Alert.alert('알림', '개발용 예시 대본이 새 버전으로 등록되었습니다.\n학습에 사용할 대본은 목록에서 직접 선택하세요.');
    } catch (err: any) {
      Alert.alert('예시 추가 실패', err.message);
    }
  };

  const handlePlayAudio = async (asset: AudioAsset) => {
    if (playingAssetId === asset.id) {
      AudioService.stopPlayback();
      setPlayingAssetId(null);
    } else {
      try {
        await AudioService.playAudio(asset.file_uri);
        setPlayingAssetId(asset.id);
      } catch (err: any) {
        Alert.alert('오디오 재생 오류', err.message);
        setPlayingAssetId(null);
      }
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton} accessibilityRole="button" accessibilityLabel="답변노트 목록으로 돌아가기">
          <Text style={styles.backText}>← 목록</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {family?.title_ko || '질문노트'}
        </Text>
        <View style={{ width: 48 }} />
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'answer' && styles.activeTabItem]}
          onPress={() => setActiveTab('answer')}
          accessibilityRole="tab"
          accessibilityLabel="대본 답변 탭"
        >
          <Text style={[styles.tabText, activeTab === 'answer' && styles.activeTabText]}>답변 (대본)</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'history' && styles.activeTabItem]}
          onPress={() => setActiveTab('history')}
          accessibilityRole="tab"
          accessibilityLabel="연습 기록 탭"
        >
          <Text style={[styles.tabText, activeTab === 'history' && styles.activeTabText]}>
            기록 ({summary?.total_practice_count || 0}회)
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {activeTab === 'answer' ? (
          <View>
            {/* Current Answer Script */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>현재 기준 대본</Text>
              {currentAnswer ? (
                <View style={styles.versionBadgeRow}>
                  <View style={styles.versionBadge}>
                    <Text style={styles.versionBadgeText}>v{currentAnswer.version_number}</Text>
                  </View>
                  <View style={[styles.versionBadge, styles.sourceBadge]}>
                    <Text style={styles.sourceBadgeText}>
                      {currentAnswer.source_type === 'user_written'
                        ? '직접 작성'
                        : currentAnswer.source_type === 'ai_generated'
                        ? 'AI 추천'
                        : '개발용 예시'}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>

            {currentAnswer ? (
              <View style={styles.scriptBox}>
                <Text style={styles.scriptText}>{currentAnswer.content}</Text>
              </View>
            ) : (
              <View style={styles.emptyScriptBox}>
                <Text style={styles.emptyScriptText}>아직 등록된 답변 대본이 없습니다.</Text>
              </View>
            )}

            {/* Restored AI Learning Record (TranscriptRaw + Expressions + PracticeAnalysis) */}
            {learningRecord ? (
              <View style={styles.learningRecordCard}>
                <View style={styles.learningRecordHeader}>
                  <Text style={styles.learningRecordTitle}>
                    🤖 로컬 복원된 AI 학습 기록 (P2 Vertical Slice)
                  </Text>
                  <Text style={styles.learningRecordDate}>
                    {learningRecord.completed_at.replace('T', ' ').substring(0, 19)}
                  </Text>
                </View>

                {/* 1. Transcript Raw */}
                <View style={styles.recordSection}>
                  <Text style={styles.recordSectionTitle}>🎙️ 내 발화 전사 (TranscriptRaw)</Text>
                  <Text style={styles.recordTranscriptText}>{learningRecord.transcript_raw}</Text>
                </View>

                {/* 2. Key Expressions */}
                {parsedAnswerGen?.expressions && parsedAnswerGen.expressions.length > 0 ? (
                  <View style={styles.recordSection}>
                    <Text style={styles.recordSectionTitle}>💡 핵심 추천 표현</Text>
                    {parsedAnswerGen.expressions.map((expr, i) => (
                      <View key={i} style={styles.recordExprItem}>
                        <Text style={styles.recordExprEng}>{expr.english_expression}</Text>
                        <Text style={styles.recordExprKo}>{expr.meaning_ko}</Text>
                        <Text style={styles.recordExprUsage}>예: {expr.usage_example}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* 3. Practice Analysis & Feedback */}
                {parsedPracticeAnalysis ? (
                  <View style={styles.recordSection}>
                    <Text style={styles.recordSectionTitle}>🔍 발화 텍스트 분석 & 피드백 (PracticeAnalysis)</Text>
                    <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>
                      ※ 전사 텍스트 기반 피드백입니다. (정밀 발음/음향 분석은 MVP 범위 외)
                    </Text>
                    <View style={styles.recordFitRow}>
                      <Text style={styles.recordFitLabel}>질문 적합도:</Text>
                      <View style={styles.recordFitBadge}>
                        <Text style={styles.recordFitBadgeText}>
                          {parsedPracticeAnalysis.question_fit}
                        </Text>
                      </View>
                    </View>

                    {parsedPracticeAnalysis.evidence_backed_corrections?.map((c, i) => (
                      <View key={i} style={styles.recordCorrectionItem}>
                        <Text style={styles.recordCorrectionQuote}>[{c.kind}] "{c.original_quote}"</Text>
                        <Text style={styles.recordCorrectionSuggested}>→ {c.suggested_correction}</Text>
                        <Text style={styles.recordCorrectionReason}>{c.reason_ko}</Text>
                      </View>
                    ))}

                    {parsedPracticeAnalysis.next_practice_suggestion ? (
                      <Text style={styles.recordNextText}>
                        👉 추천 연습: {parsedPracticeAnalysis.next_practice_suggestion}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Version Switcher (if multiple versions exist) */}
            {answerVersions.length > 1 ? (
              <View style={styles.versionSwitcherSection}>
                <Text style={styles.subSectionTitle}>대본 버전 전환 (과거 버전 보존):</Text>
                <View style={styles.versionChipsRow}>
                  {answerVersions.map((v) => {
                    const isSelected = v.id === currentAnswer?.id;
                    return (
                      <TouchableOpacity
                        key={v.id}
                        style={[styles.versionChip, isSelected && styles.activeVersionChip]}
                        onPress={() => handleSwitchVersion(v.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`대본 v${v.version_number} 선택`}
                      >
                        <Text style={[styles.versionChipText, isSelected && styles.activeVersionChipText]}>
                          v{v.version_number} ({v.source_type === 'user_written' ? '직접' : v.source_type === 'ai_generated' ? 'AI추천' : '예시'})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Version Actions */}
            <View style={styles.versionButtonsRow}>
              <TouchableOpacity
                style={styles.newVersionBtn}
                onPress={() => setModalVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="새 대본 버전 추가하기"
              >
                <Text style={styles.newVersionBtnText}>+ 새 대본 직접 추가</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.fixtureBtn}
                onPress={handleAddFixtureVersion}
                accessibilityRole="button"
                accessibilityLabel="개발용 예시 대본 추가하기"
              >
                <Text style={styles.fixtureBtnText}>📦 개발용 예시 대본 추가</Text>
              </TouchableOpacity>
            </View>

            {/* Practice Action Section */}
            <View style={styles.practiceCard}>
              <Text style={styles.practiceCardTitle}>연습 시작하기</Text>
              <Text style={styles.practiceCardDesc}>
                10회 소리 내어 읽은 뒤, 대본을 숨기고 실제 내 목소리로 다시 말해보세요.
              </Text>

              <TouchableOpacity
                style={[styles.practicePrimaryBtn, !currentAnswer && styles.disabledBtn]}
                disabled={!currentAnswer}
                onPress={() => currentAnswer && onStartTenRead(noteId, currentAnswer.id)}
                accessibilityRole="button"
                accessibilityLabel={
                  activeReadingProgress && activeReadingProgress.completedCount > 0
                    ? `10번 읽기 이어하기 ${activeReadingProgress.completedCount}회 완료`
                    : '10번 읽기 시작'
                }
              >
                <Text style={styles.practiceBtnIcon}>📖</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.practiceBtnTitle}>
                    {activeReadingProgress && activeReadingProgress.completedCount > 0
                      ? `10번 읽기 이어하기 (${activeReadingProgress.completedCount}/10)`
                      : '10번 읽기 시작'}
                  </Text>
                  <Text style={styles.practiceBtnSub}>
                    {activeReadingProgress && activeReadingProgress.completedCount > 0
                      ? `진행 중인 읽기 연습이 있습니다. (현재 ${activeReadingProgress.completedCount}회 완료)`
                      : '현재 대본을 보며 소리 내어 10회 연습합니다'}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.practiceSecondaryBtn, !currentAnswer && styles.disabledBtn]}
                disabled={!currentAnswer}
                onPress={() => currentAnswer && onStartRecallSpeaking(noteId, currentAnswer.id)}
                accessibilityRole="button"
                accessibilityLabel="대본 숨기고 다시 말하기"
              >
                <Text style={styles.practiceBtnIcon}>🎙️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.practiceBtnTitleSecondary}>대본 숨기고 다시 말하기</Text>
                  <Text style={styles.practiceBtnSubSecondary}>기억을 되살려 실제 녹음으로 말해봅니다</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View>
            {/* Initial Story Box */}
            <View style={styles.initialStoryCard}>
              <View style={styles.initialStoryHeader}>
                <Text style={styles.initialStoryTitle}>처음 이야기 (불변 원본)</Text>
                <View style={styles.immutableBadge}>
                  <Text style={styles.immutableBadgeText}>IMMUTABLE</Text>
                </View>
              </View>

              {initialStory?.prompt_snapshot ? (
                <Text style={styles.promptSnapshotText}>
                  질문 스냅샷: {initialStory.prompt_snapshot}
                </Text>
              ) : null}

              {initialStory?.story_text ? (
                <Text style={styles.initialStoryText}>{initialStory.story_text}</Text>
              ) : null}

              {initialStoryAudio ? (
                <View style={styles.audioItemBox}>
                  <Text style={styles.audioLabel}>
                    음성 녹음 원본: {(initialStoryAudio.file_size_bytes / 1024).toFixed(1)} KB ({initialStoryAudio.state})
                  </Text>
                  <TouchableOpacity
                    style={styles.audioPlayBtn}
                    onPress={() => handlePlayAudio(initialStoryAudio)}
                    accessibilityRole="button"
                    accessibilityLabel="처음 이야기 음성 재생 또는 정지"
                  >
                    <Text style={styles.audioPlayBtnText}>
                      {playingAssetId === initialStoryAudio.id ? '정지 ⏹️' : '녹음 듣기 ▶️'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>

            {/* Practice Summary Stat Card */}
            <View style={styles.summaryCard}>
              <Text style={styles.summaryCardTitle}>연습 통계</Text>
              <View style={styles.summaryRow}>
                <View style={styles.summaryBox}>
                  <Text style={styles.summaryValue}>{summary?.total_practice_count || 0}</Text>
                  <Text style={styles.summaryLabel}>총 연습 횟수</Text>
                </View>
                <View style={styles.summaryBox}>
                  <Text style={styles.summaryValue}>{summary?.reading_count || 0}</Text>
                  <Text style={styles.summaryLabel}>10회 읽기 완료</Text>
                </View>
                <View style={styles.summaryBox}>
                  <Text style={styles.summaryValue}>{summary?.speaking_count || 0}</Text>
                  <Text style={styles.summaryLabel}>다시 말하기</Text>
                </View>
              </View>
              <Text style={styles.aiCountNotice}>
                녹음 저장과 피드백 요청은 별개의 동작입니다.
              </Text>
            </View>

            {/* Attempts Timeline */}
            <Text style={styles.sectionTitle}>완료된 연습 내역 ({attempts.length}건)</Text>
            {attempts.length === 0 ? (
              <View style={styles.emptyAttemptsBox}>
                <Text style={styles.emptyAttemptsText}>아직 완료한 연습 기록이 없습니다.</Text>
              </View>
            ) : (
              attempts.map((att) => {
                const isSpeaking = att.audio_asset_id !== null;
                const asset = att.audio_asset_id ? audioAssetsMap[att.audio_asset_id] : null;

                return (
                  <View key={att.id} style={styles.attemptCard}>
                    <View style={styles.attemptHeader}>
                      <View style={[styles.attemptTypeBadge, isSpeaking ? styles.speakingBadge : styles.readingBadge]}>
                        <Text style={isSpeaking ? styles.speakingBadgeText : styles.readingBadgeText}>
                          {isSpeaking ? '🎙️ 다시 말하기' : `📖 읽기 회차 (${att.round_number}/10)`}
                        </Text>
                      </View>
                      <Text style={styles.attemptTime}>
                        {att.completed_at.replace('T', ' ').substring(0, 19)}
                      </Text>
                    </View>

                    <Text style={styles.attemptPrompt} numberOfLines={2}>
                      제시문: {att.prompt_snapshot}
                    </Text>

                    {isSpeaking ? (
                      <View style={styles.speakingDetails}>
                        <Text style={styles.scriptOpenedText}>
                          대본 열람: {att.script_opened ? '대본 봄' : '대본 안 보고 말함'}
                        </Text>
                        {asset ? (
                          <TouchableOpacity
                            style={styles.attemptAudioBtn}
                            onPress={() => handlePlayAudio(asset)}
                            accessibilityRole="button"
                            accessibilityLabel="말하기 녹음 재생 또는 정지"
                          >
                            <Text style={styles.attemptAudioBtnText}>
                              {playingAssetId === asset.id ? '정지 ⏹️' : '말하기 녹음 재생 ▶️'} (
                              {(asset.file_size_bytes / 1024).toFixed(1)} KB)
                            </Text>
                          </TouchableOpacity>
                        ) : null}

                        {/* Recall Speaking Analysis Section (P3-PRACTICE-03A) */}
                        {(() => {
                          const analysis = attemptAnalysesMap[att.id];
                          const isAnalyzing = analyzingAttemptId === att.id;

                          if (isAnalyzing) {
                            return (
                              <View style={styles.analysisProgressBox}>
                                <ActivityIndicator size="small" color="#2563EB" />
                                <Text style={styles.analysisProgressText}>
                                  {analysisProgressMsg || (analysis?.status === 'transcribing' ? '음성을 전사하는 중...' : '답변을 분석하는 중...')}
                                </Text>
                              </View>
                            );
                          }

                          if (analysis && analysis.status !== 'completed') {
                            return (
                              <View style={styles.analysisErrorBox}>
                                <Text style={styles.analysisErrorText}>{analysis.error_message || (analysis.recall_transcript_raw ? '전사가 저장되어 있습니다. 분석을 이어갈 수 있습니다.' : '분석을 다시 시작할 수 있습니다.')}</Text>
                                <TouchableOpacity
                                  style={styles.retryAnalyzeBtn}
                                  onPress={() => handleRequestRecallAnalysis(att)}
                                  accessibilityRole="button"
                                  accessibilityLabel="AI 분석 다시 시도"
                                >
                                  <Text style={styles.retryAnalyzeBtnText}>🔄 다시 분석 시도</Text>
                                </TouchableOpacity>
                              </View>
                            );
                          }

                          if (analysis?.status === 'completed' && analysis.practice_analysis_json) {
                            if (expandedAnalysisId !== att.id) return (
                              <TouchableOpacity style={styles.analyzeBtn} onPress={() => setExpandedAnalysisId(att.id)} accessibilityRole="button" accessibilityLabel="저장된 피드백 보기">
                                <Text style={styles.analyzeBtnText}>저장된 피드백 보기</Text>
                              </TouchableOpacity>
                            );
                            let paData: PracticeAnalysisOutput | null = null;
                            try {
                              paData = JSON.parse(analysis.practice_analysis_json);
                            } catch {
                              paData = null;
                            }

                            return (
                              <View style={styles.recallAnalysisBox}>
                                <TouchableOpacity onPress={() => setExpandedAnalysisId(null)} accessibilityRole="button" accessibilityLabel="피드백 접기"><Text style={styles.recallItemText}>피드백 접기 ▲</Text></TouchableOpacity>
                                <View style={styles.recallAnalysisHeader}>
                                  <Text style={styles.recallAnalysisTitle}>말하기 피드백</Text>
                                  <View style={styles.completedBadge}>
                                    <Text style={styles.completedBadgeText}>저장됨</Text>
                                  </View>
                                </View>

                                <Text style={styles.recallItemText}>전사 텍스트 기반 코칭이며 발음·억양은 평가하지 않습니다.</Text>
                                {paData?.provider_metadata?.provider === 'gateway_mock' ? <Text style={styles.recallItemText}>검증용 예시 피드백 · 실제 음성 분석 결과가 아닙니다.</Text> : null}
                                {paData?.comparison_evidence?.map((e, i) => (
                                  <View key={i} style={styles.recallTranscriptCard}>
                                    <Text style={styles.recallItemTitle}>처음 답변</Text><Text style={styles.recordTranscriptText}>{e.before_quote}</Text>
                                    <Text style={styles.recallItemTitle}>연습 후 답변</Text><Text style={styles.recordTranscriptText}>{e.after_quote}</Text>
                                  </View>
                                ))}
                                {analysis.recall_transcript_raw ? (
                                  <View style={styles.recallTranscriptCard}>
                                    <Text style={styles.recallItemTitle}>🎙️ 내가 말한 내용 (전사본)</Text>
                                    <Text style={styles.recordTranscriptText}>{analysis.recall_transcript_raw}</Text>
                                  </View>
                                ) : null}

                                {paData?.attempt_summary ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>💡 종합 평가</Text>
                                    <Text style={styles.recallItemText}>{paData.attempt_summary}</Text>
                                  </View>
                                ) : null}

                                {paData?.assistance_note ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>ℹ️ 연습 상태</Text>
                                    <Text style={styles.recallItemText}>{paData.assistance_note}</Text>
                                  </View>
                                ) : null}

                                {paData?.improvements_from_baseline && paData.improvements_from_baseline.length > 0 ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>📈 최초 발화 대비 변화</Text>
                                    {paData.improvements_from_baseline.map((imp, idx) => (
                                      <Text key={idx} style={styles.recallItemText}>• {imp}</Text>
                                    ))}
                                  </View>
                                ) : null}

                                {paData?.maintained_strengths && paData.maintained_strengths.length > 0 ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>💪 잘 유지된 강점</Text>
                                    {paData.maintained_strengths.map((str, idx) => (
                                      <Text key={idx} style={styles.recallItemText}>• {str}</Text>
                                    ))}
                                  </View>
                                ) : null}

                                {paData?.used_learned_expressions && paData.used_learned_expressions.length > 0 ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>🎯 활용한 추천 표현</Text>
                                    <View style={styles.recallChipRow}>
                                      {paData.used_learned_expressions.map((exp, idx) => (
                                        <View key={idx} style={styles.recallChip}>
                                          <Text style={styles.recallChipText}>{exp}</Text>
                                        </View>
                                      ))}
                                    </View>
                                  </View>
                                ) : null}

                                {paData?.evidence_backed_corrections && paData.evidence_backed_corrections.length > 0 ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>✏️ 문장 교정 포인트</Text>
                                    {paData.evidence_backed_corrections.map((corr, idx) => (
                                      <View key={idx} style={styles.recordCorrectionItem}>
                                        <Text style={styles.recordCorrectionQuote}>"{corr.original_quote}"</Text>
                                        <Text style={styles.recordCorrectionSuggested}>👉 {corr.suggested_correction}</Text>
                                        <Text style={styles.recordCorrectionReason}>{corr.reason_ko}</Text>
                                      </View>
                                    ))}
                                  </View>
                                ) : null}

                                {(paData?.next_focus_point || paData?.next_practice_suggestion) ? (
                                  <View style={{ marginTop: 4 }}>
                                    <Text style={styles.recallItemTitle}>🚀 다음 연습 추천</Text>
                                    <Text style={styles.recordNextText}>
                                      {paData.next_focus_point || paData.next_practice_suggestion}
                                    </Text>
                                  </View>
                                ) : null}
                              </View>
                            );
                          }

                          return (
                            <TouchableOpacity
                              style={styles.analyzeBtn}
                              onPress={() => handleRequestRecallAnalysis(att)}
                              accessibilityRole="button"
                              accessibilityLabel="AI 말하기 피드백 받기"
                            >
                              <Text style={styles.analyzeBtnText}>🤖 AI 피드백 받기</Text>
                            </TouchableOpacity>
                          );
                        })()}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      {/* New Version Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>새 대본 버전 추가</Text>
            <Text style={styles.modalDesc}>
              새 대본을 추가해도 기존 과거 대본과 연습 세션은 그대로 유지됩니다.
            </Text>

            <TextInput
              style={styles.modalInput}
              multiline
              numberOfLines={5}
              placeholder="새로운 영어 대본을 입력하세요."
              placeholderTextColor="#9CA3AF"
              value={newVersionText}
              onChangeText={setNewVersionText}
            />

            <View style={styles.modalButtonRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="대본 작성 취소"
              >
                <Text style={styles.modalCancelBtnText}>취소</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalSaveBtn, isSubmittingVersion && styles.disabledBtn]}
                disabled={isSubmittingVersion}
                onPress={handleCreateNewVersion}
                accessibilityRole="button"
                accessibilityLabel="새 대본 저장"
              >
                <Text style={styles.modalSaveBtnText}>대본 저장</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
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
  backButton: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  backText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#4F46E5',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    maxWidth: 240,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTabItem: {
    borderBottomColor: '#4F46E5',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  activeTabText: {
    color: '#4F46E5',
    fontWeight: '700',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2937',
  },
  versionBadgeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  versionBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  versionBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
  sourceBadge: {
    backgroundColor: '#F3F4F6',
  },
  sourceBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  scriptBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#4F46E5',
    marginBottom: 16,
  },
  scriptText: {
    fontSize: 16,
    lineHeight: 25,
    color: '#111827',
    fontWeight: '500',
  },
  emptyScriptBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyScriptText: {
    fontSize: 14,
    color: '#9CA3AF',
  },
  versionSwitcherSection: {
    marginBottom: 16,
  },
  subSectionTitle: {
    fontSize: 13,
    color: '#4B5563',
    fontWeight: '600',
    marginBottom: 6,
  },
  versionChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  versionChip: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  activeVersionChip: {
    backgroundColor: '#EEF2FF',
    borderColor: '#4F46E5',
  },
  versionChipText: {
    fontSize: 12,
    color: '#4B5563',
    fontWeight: '600',
  },
  activeVersionChipText: {
    color: '#4F46E5',
    fontWeight: '700',
  },
  versionButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  newVersionBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  newVersionBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  fixtureBtn: {
    flex: 1,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  fixtureBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
  },
  practiceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  practiceCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  practiceCardDesc: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 16,
    lineHeight: 18,
  },
  practicePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4F46E5',
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
  },
  practiceSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  practiceBtnIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  practiceBtnTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  practiceBtnSub: {
    fontSize: 12,
    color: '#E0E7FF',
    marginTop: 2,
  },
  practiceBtnTitleSecondary: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
  },
  practiceBtnSubSecondary: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  disabledBtn: {
    opacity: 0.5,
  },
  initialStoryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 16,
  },
  initialStoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  initialStoryTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
  },
  immutableBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  immutableBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6B7280',
  },
  promptSnapshotText: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 8,
    fontStyle: 'italic',
  },
  initialStoryText: {
    fontSize: 14,
    lineHeight: 21,
    color: '#374151',
    marginBottom: 10,
  },
  audioItemBox: {
    backgroundColor: '#F9FAFB',
    padding: 12,
    borderRadius: 8,
    marginTop: 6,
  },
  audioLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 8,
  },
  audioPlayBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  audioPlayBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 20,
  },
  summaryCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 10,
  },
  summaryBox: {
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#4F46E5',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  aiCountNotice: {
    fontSize: 11,
    color: '#9CA3AF',
    textAlign: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 8,
    marginTop: 6,
  },
  emptyAttemptsBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
  },
  emptyAttemptsText: {
    fontSize: 13,
    color: '#9CA3AF',
  },
  attemptCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginTop: 10,
  },
  attemptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  attemptTypeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  readingBadge: {
    backgroundColor: '#EEF2FF',
  },
  readingBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
  speakingBadge: {
    backgroundColor: '#FDF2F8',
  },
  speakingBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DB2777',
  },
  attemptTime: {
    fontSize: 11,
    color: '#9CA3AF',
  },
  attemptPrompt: {
    fontSize: 13,
    color: '#4B5563',
    lineHeight: 18,
    marginBottom: 6,
  },
  speakingDetails: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  scriptOpenedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
    marginBottom: 6,
  },
  attemptAudioBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  attemptAudioBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 11,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 6,
  },
  modalDesc: {
    fontSize: 13,
    color: '#6B7280',
    lineHeight: 18,
    marginBottom: 14,
  },
  modalInput: {
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    padding: 12,
    fontSize: 14,
    lineHeight: 20,
    textAlignVertical: 'top',
    minHeight: 120,
    marginBottom: 16,
  },
  modalButtonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  modalCancelBtnText: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '600',
  },
  modalSaveBtn: {
    backgroundColor: '#4F46E5',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  modalSaveBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  learningRecordCard: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  learningRecordHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#DCFCE7',
    paddingBottom: 6,
  },
  learningRecordTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#15803D',
  },
  learningRecordDate: {
    fontSize: 11,
    color: '#65A30D',
  },
  recordSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  recordSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
    marginBottom: 6,
  },
  recordTranscriptText: {
    fontSize: 13,
    color: '#1F2937',
    lineHeight: 19,
    fontStyle: 'italic',
  },
  recordExprItem: {
    backgroundColor: '#F8FAFC',
    borderRadius: 6,
    padding: 6,
    marginBottom: 4,
  },
  recordExprEng: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4338CA',
  },
  recordExprKo: {
    fontSize: 12,
    color: '#4B5563',
  },
  recordExprUsage: {
    fontSize: 11,
    color: '#6B7280',
    fontStyle: 'italic',
  },
  recordFitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  recordFitLabel: {
    fontSize: 12,
    color: '#4B5563',
    marginRight: 6,
  },
  recordFitBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  recordFitBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  recordCorrectionItem: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 6,
    padding: 6,
    marginBottom: 4,
  },
  recordCorrectionQuote: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  recordCorrectionSuggested: {
    fontSize: 12,
    fontWeight: '600',
    color: '#15803D',
  },
  recordCorrectionReason: {
    fontSize: 11,
    color: '#4B5563',
  },
  recordNextText: {
    fontSize: 12,
    color: '#1E40AF',
    marginTop: 4,
    fontWeight: '600',
  },
  recallAnalysisBox: {
    marginTop: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 8,
    padding: 10,
  },
  recallAnalysisHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  recallAnalysisTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#166534',
  },
  completedBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  completedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },
  recallTranscriptCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    padding: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  analyzeBtn: {
    marginTop: 8,
    backgroundColor: '#2563EB',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  analyzeBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  analysisProgressBox: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    padding: 8,
    borderRadius: 6,
    gap: 8,
  },
  analysisProgressText: {
    fontSize: 12,
    color: '#1D4ED8',
    flex: 1,
  },
  analysisErrorBox: {
    marginTop: 8,
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    padding: 8,
    borderRadius: 6,
  },
  analysisErrorText: {
    fontSize: 12,
    color: '#B91C1C',
    marginBottom: 6,
  },
  retryAnalyzeBtn: {
    backgroundColor: '#DC2626',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  retryAnalyzeBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  recallItemTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
    marginTop: 4,
    marginBottom: 2,
  },
  recallItemText: {
    fontSize: 12,
    color: '#4B5563',
    lineHeight: 18,
  },
  recallChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  recallChip: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  recallChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#15803D',
  },
});