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
  QuestionVariant,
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
  getLearningRecordForNote,
  getActiveReadingSession,
  getPracticeAttemptAnalysesForNote,
} from '../../data/repository';
import { AudioService } from '../../services/audioService';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../../ai/contracts';
import { executeRecallAnalysisPipeline } from '../../services/recallAnalysisService';
import { createGatewayAiProviders } from '../../ai/adapters/gatewayAiProvider';
import { useAiDisclosure } from '../settings/AiDataDisclosure';
import { findGatewayError } from '../../ai/contracts/gatewayError';
import { getQuestionFitCopy, getRecallHelpCopy, getRecallProgressCopy } from '../ux/learnerCopy';

interface NoteDetailScreenProps {
  db: IDatabase;
  userId: string;
  noteId: string;
  learningRecordId?: string | null;
  onBack: () => void;
  onStartTenRead: (noteId: string, answerVersionId: string) => void;
  onStartRecallSpeaking: (noteId: string, answerVersionId: string) => void;
}

export const NoteDetailScreen: React.FC<NoteDetailScreenProps> = ({
  db,
  userId,
  noteId,
  learningRecordId,
  onBack,
  onStartTenRead,
  onStartRecallSpeaking,
}) => {
  const [activeTab, setActiveTab] = useState<'answer' | 'history'>('answer');
  const disclosure = useAiDisclosure();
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

  // Persisted initial feedback state
  const [learningRecord, setLearningRecord] = useState<QuestionLearningRecord | null>(null);
  const [learningAudio, setLearningAudio] = useState<AudioAsset | null>(null);
  const [submittedPrompt, setSubmittedPrompt] = useState<string | null>(null);
  const [parsedAnswerGen, setParsedAnswerGen] = useState<AnswerGenerationOutput | null>(null);
  const [parsedPracticeAnalysis, setParsedPracticeAnalysis] = useState<PracticeAnalysisOutput | null>(null);

  // Recall feedback state
  const [attemptAnalysesMap, setAttemptAnalysesMap] = useState<Record<string, PracticeAttemptAnalysis>>({});
  const [expandedAnalysisId, setExpandedAnalysisId] = useState<string | null>(null);
  const [analyzingAttemptId, setAnalyzingAttemptId] = useState<string | null>(null);
  const [analysisProgressMsg, setAnalysisProgressMsg] = useState<string | null>(null);
  const [showInitialFeedback, setShowInitialFeedback] = useState(Boolean(learningRecordId));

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
      const record = learningRecordId
        ? await getLearningRecordForNote(db, noteId, learningRecordId)
        : await getLatestLearningRecordByNote(db, noteId);
      setLearningRecord(record);
      setLearningAudio(record?.audio_asset_id ? await getAudioAssetById(db, record.audio_asset_id) : null);
      if (record) {
        const question = await db.getFirstAsync<QuestionVariant>('SELECT * FROM question_variants WHERE id = ?;', [record.question_variant_id]);
        setSubmittedPrompt(question?.prompt_en || null);
      } else {
        setSubmittedPrompt(null);
      }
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
    } catch {
      Alert.alert('답변노트를 불러오지 못했어요', '목록으로 돌아가 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestRecallAnalysis = (attempt: PracticeAttempt) => disclosure.run(() => requestRecallAnalysis(attempt));
  const requestRecallAnalysis = async (attempt: PracticeAttempt) => {
    if (analyzingAttemptId) return;
    setExpandedAnalysisId(attempt.id);
    setAnalyzingAttemptId(attempt.id);
    setAnalysisProgressMsg('AI 피드백을 준비하고 있어요...');

    try {
      const providers = createGatewayAiProviders();

      await executeRecallAnalysisPipeline({
        db,
        practiceAttemptId: attempt.id,
        providers: {
          transcriptionProvider: providers.transcriptionProvider,
          practiceAnalysisProvider: providers.practiceAnalysisProvider,
        },
        onProgress: (status) => {
          setAnalysisProgressMsg(getRecallProgressCopy(status));
        },
      });

      await loadData();
    } catch (error) {
      Alert.alert('AI 피드백을 만들지 못했어요', findGatewayError(error)?.message || '잠시 후 다시 시도해 주세요.');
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
  }, [noteId, learningRecordId]);

  const handleSwitchVersion = async (avId: string) => {
    try {
      await switchCurrentAnswerVersion(db, noteId, avId);
      await loadData();
    } catch {
      Alert.alert('연습 대본을 바꾸지 못했어요', '잠시 후 다시 시도해 주세요.');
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
      Alert.alert('연습 대본을 추가했어요', '사용할 대본을 목록에서 선택해 주세요.');
    } catch {
      Alert.alert('연습 대본을 저장하지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      setIsSubmittingVersion(false);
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
      } catch {
        Alert.alert('녹음을 재생하지 못했어요', '잠시 후 다시 시도해 주세요.');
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
      {disclosure.notice}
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
          accessibilityLabel="연습 대본 탭"
          accessibilityState={{ selected: activeTab === 'answer' }}
        >
          <Text style={[styles.tabText, activeTab === 'answer' && styles.activeTabText]}>연습 대본</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'history' && styles.activeTabItem]}
          onPress={() => setActiveTab('history')}
          accessibilityRole="tab"
          accessibilityLabel="연습 기록 탭"
          accessibilityState={{ selected: activeTab === 'history' }}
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
              <Text style={styles.sectionTitle}>연습 대본</Text>
              {currentAnswer ? (
                <View style={styles.versionBadgeRow}>
                  <View style={[styles.versionBadge, styles.sourceBadge]}>
                    <Text style={styles.sourceBadgeText}>
                      {currentAnswer.source_type === 'user_written'
                        ? '직접 작성'
                        : currentAnswer.source_type === 'ai_generated'
                        ? '추천 답변'
                        : '예시'}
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
                <Text style={styles.emptyScriptText}>아직 연습 대본이 없어요.</Text>
              </View>
            )}

            {/* Initial response and feedback */}
            {learningRecord ? (
              <View style={styles.learningRecordCard}>
                <TouchableOpacity style={styles.learningRecordHeader} onPress={() => setShowInitialFeedback(value => !value)}
                  accessibilityRole="button" accessibilityLabel={showInitialFeedback ? '답변과 AI 피드백 접기' : '답변과 AI 피드백 보기'}
                  accessibilityState={{ expanded: showInitialFeedback }}>
                  <Text style={styles.learningRecordTitle}>
                    답변과 AI 피드백
                  </Text>
                  <Text style={styles.learningRecordDate}>
                    {showInitialFeedback ? '접기' : '보기'}
                  </Text>
                </TouchableOpacity>

                {showInitialFeedback ? <>
                  {parsedAnswerGen?.provider_metadata?.provider === 'gateway_mock' ? <Text style={styles.recordTranscriptText}>예시 응답이며 실제 음성 분석 결과가 아닙니다.</Text> : null}
                {submittedPrompt ? <View style={styles.recordSection}>
                  <Text style={styles.recordSectionTitle}>질문</Text>
                  <Text style={styles.recordTranscriptText}>{submittedPrompt}</Text>
                </View> : null}
                <View style={styles.recordSection}>
                  <Text style={styles.recordSectionTitle}>내가 말한 내용</Text>
                  <Text style={styles.recordTranscriptText}>{learningRecord.transcript_raw}</Text>
                  {learningAudio ? <TouchableOpacity onPress={() => handlePlayAudio(learningAudio)}
                    accessibilityRole="button" accessibilityLabel="제출한 답변 녹음 재생 또는 정지">
                    <Text style={styles.audioPlayBtnText}>{playingAssetId === learningAudio.id ? '듣기 중지' : '녹음 듣기'}</Text>
                  </TouchableOpacity> : null}
                </View>

                {parsedAnswerGen?.answer ? <View style={styles.recordSection}>
                  <Text style={styles.recordSectionTitle}>추천 답변</Text>
                  <Text style={styles.recordTranscriptText}>{parsedAnswerGen.answer}</Text>
                </View> : null}

                {/* 2. Key Expressions */}
                {parsedAnswerGen?.expressions && parsedAnswerGen.expressions.length > 0 ? (
                  <View style={styles.recordSection}>
                    <Text style={styles.recordSectionTitle}>유용한 표현</Text>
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
                    <Text style={styles.recordSectionTitle}>AI 피드백</Text>
                    <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>
                      말한 내용을 글로 옮긴 뒤 만든 피드백입니다. 발음과 억양은 평가하지 않습니다.
                    </Text>
                    <View style={styles.recordFitRow}>
                      <Text style={styles.recordFitLabel}>질문 적합도:</Text>
                      <View style={styles.recordFitBadge}>
                        <Text style={styles.recordFitBadgeText}>
                          {getQuestionFitCopy(parsedPracticeAnalysis.question_fit)}
                        </Text>
                      </View>
                    </View>

                    {parsedPracticeAnalysis.evidence_backed_corrections?.map((c, i) => (
                      <View key={i} style={styles.recordCorrectionItem}>
                        <Text style={styles.recordCorrectionQuote}>"{c.original_quote}"</Text>
                        <Text style={styles.recordCorrectionSuggested}>→ {c.suggested_correction}</Text>
                        <Text style={styles.recordCorrectionReason}>{c.reason_ko}</Text>
                      </View>
                    ))}

                    {parsedPracticeAnalysis.next_practice_suggestion ? (
                      <Text style={styles.recordNextText}>
                        다음 연습 포인트: {parsedPracticeAnalysis.next_practice_suggestion}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                </> : null}
              </View>
            ) : null}

            {/* Version Switcher (if multiple versions exist) */}
            {answerVersions.length > 1 ? (
              <View style={styles.versionSwitcherSection}>
                <Text style={styles.subSectionTitle}>다른 연습 대본</Text>
                <View style={styles.versionChipsRow}>
                  {answerVersions.map((v) => {
                    const isSelected = v.id === currentAnswer?.id;
                    return (
                      <TouchableOpacity
                        key={v.id}
                        style={[styles.versionChip, isSelected && styles.activeVersionChip]}
                        onPress={() => handleSwitchVersion(v.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`연습 대본 ${v.version_number} 선택`}
                        accessibilityState={{ selected: isSelected }}
                      >
                        <Text style={[styles.versionChipText, isSelected && styles.activeVersionChipText]}>
                          대본 {v.version_number} ({v.source_type === 'user_written' ? '직접 작성' : v.source_type === 'ai_generated' ? '추천 답변' : '예시'})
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
                accessibilityLabel="새 연습 대본 추가하기"
              >
                <Text style={styles.newVersionBtnText}>+ 새 연습 대본 추가</Text>
              </TouchableOpacity>
            </View>

            {/* Practice Action Section */}
            <View style={styles.practiceCard}>
              <Text style={styles.practiceCardTitle}>연습 시작하기</Text>
              <Text style={styles.practiceCardDesc}>
                10번 소리 내어 읽은 뒤, 대본 없이 다시 말해 보세요.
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
                accessibilityState={{ disabled: !currentAnswer }}
                testID="note-start-ten-reads"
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
                : '연습 대본을 보며 소리 내어 10번 연습합니다'}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.practiceSecondaryBtn, !currentAnswer && styles.disabledBtn]}
                disabled={!currentAnswer}
                onPress={() => currentAnswer && onStartRecallSpeaking(noteId, currentAnswer.id)}
                accessibilityRole="button"
                accessibilityLabel="대본 없이 다시 말하기"
                accessibilityState={{ disabled: !currentAnswer }}
                testID="note-start-recall-speaking"
              >
                <Text style={styles.practiceBtnIcon}>🎙️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.practiceBtnTitleSecondary}>대본 없이 다시 말하기</Text>
              <Text style={styles.practiceBtnSubSecondary}>기억나는 내용으로 질문에 답해 봅니다</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View>
            {/* Initial Story Box */}
            <View style={styles.initialStoryCard}>
              <View style={styles.initialStoryHeader}>
                <Text style={styles.initialStoryTitle}>처음 답변</Text>
              </View>

              {initialStory?.prompt_snapshot ? (
                <Text style={styles.promptSnapshotText}>
                  처음 받은 질문: {initialStory.prompt_snapshot}
                </Text>
              ) : null}

              {initialStory?.story_text ? (
                <Text style={styles.initialStoryText}>{initialStory.story_text}</Text>
              ) : null}

              {initialStoryAudio ? (
                <View style={styles.audioItemBox}>
                  <Text style={styles.audioLabel}>
                    처음 녹음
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
              <Text style={styles.summaryCardTitle}>연습 기록</Text>
              <View style={styles.summaryRow}>
                <View style={styles.summaryBox}>
                  <Text style={styles.summaryValue}>{summary?.total_practice_count || 0}</Text>
                  <Text style={styles.summaryLabel}>총 연습 횟수</Text>
                </View>
                <View style={styles.summaryBox}>
                  <Text style={styles.summaryValue}>{summary?.reading_count || 0}</Text>
                  <Text style={styles.summaryLabel}>읽기 횟수</Text>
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
                      질문: {att.prompt_snapshot}
                    </Text>

                    {isSpeaking ? (
                      <View style={styles.speakingDetails}>
                        <Text style={styles.scriptOpenedText}>
                          {getRecallHelpCopy(Boolean(att.script_opened))}
                        </Text>
                        {asset ? (
                          <TouchableOpacity
                            style={styles.attemptAudioBtn}
                            onPress={() => handlePlayAudio(asset)}
                            accessibilityRole="button"
                            accessibilityLabel="말하기 녹음 재생 또는 정지"
                          >
                            <Text style={styles.attemptAudioBtnText}>
                              {playingAssetId === asset.id ? '듣기 중지' : '녹음 듣기'}
                            </Text>
                          </TouchableOpacity>
                        ) : null}

                        {/* Recall speaking feedback */}
                        {(() => {
                          const analysis = attemptAnalysesMap[att.id];
                          const isAnalyzing = analyzingAttemptId === att.id;

                          if (isAnalyzing) {
                            return (
                              <View style={styles.analysisProgressBox}>
                                <ActivityIndicator size="small" color="#2563EB" />
                                <Text style={styles.analysisProgressText}>
                                  {analysisProgressMsg || getRecallProgressCopy(analysis?.status)}
                                </Text>
                              </View>
                            );
                          }

                          if (analysis && analysis.status !== 'completed') {
                            return (
                              <View style={styles.analysisErrorBox}>
                                <Text style={styles.analysisErrorText}>{analysis.recall_transcript_raw
                                  ? '녹음 확인은 끝났어요. AI 피드백 만들기를 다시 시도해 주세요.'
                                  : 'AI 피드백을 만들지 못했어요. 다시 시도해 주세요.'}</Text>
                                <TouchableOpacity
                                  style={styles.retryAnalyzeBtn}
                                  onPress={() => handleRequestRecallAnalysis(att)}
                                  accessibilityRole="button"
                                  accessibilityLabel="AI 피드백 다시 받기"
                                >
                                  <Text style={styles.retryAnalyzeBtnText}>다시 시도하기</Text>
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
                                  <Text style={styles.recallAnalysisTitle}>AI 피드백</Text>
                                  <View style={styles.completedBadge}>
                                    <Text style={styles.completedBadgeText}>저장됨</Text>
                                  </View>
                                </View>

                                <Text style={styles.recallItemText}>말한 내용을 글로 옮긴 뒤 만든 피드백입니다. 발음과 억양은 평가하지 않습니다.</Text>
                                {paData?.provider_metadata?.provider === 'gateway_mock' ? <Text style={styles.recallItemText}>예시 피드백이며 실제 음성 분석 결과가 아닙니다.</Text> : null}
                                {analysis.recall_transcript_raw ? (
                                  <View style={styles.recallTranscriptCard}>
                                    <Text style={styles.recallItemTitle}>연습 후 답변</Text>
                                    <Text style={styles.recordTranscriptText}>{analysis.recall_transcript_raw}</Text>
                                  </View>
                                ) : null}

                                {paData?.attempt_summary ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>이번 연습 요약</Text>
                                    <Text style={styles.recallItemText}>{paData.attempt_summary}</Text>
                                  </View>
                                ) : null}

                                <View style={{ marginBottom: 6 }}>
                                  <Text style={styles.recallItemTitle}>연습 상태</Text>
                                  <Text style={styles.recallItemText}>{getRecallHelpCopy(Boolean(att.script_opened))}</Text>
                                </View>

                                {paData?.improvements_from_baseline && paData.improvements_from_baseline.length > 0 ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>좋아진 점</Text>
                                    {paData.improvements_from_baseline.map((imp, idx) => (
                                      <Text key={idx} style={styles.recallItemText}>• {imp}</Text>
                                    ))}
                                  </View>
                                ) : null}

                                {paData?.maintained_strengths && paData.maintained_strengths.length > 0 ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>유지하면 좋은 점</Text>
                                    {paData.maintained_strengths.map((str, idx) => (
                                      <Text key={idx} style={styles.recallItemText}>• {str}</Text>
                                    ))}
                                  </View>
                                ) : null}

                                {paData?.used_learned_expressions && paData.used_learned_expressions.length > 0 ? (
                                  <View style={{ marginBottom: 6 }}>
                                    <Text style={styles.recallItemTitle}>활용한 추천 표현</Text>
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
                                    <Text style={styles.recallItemTitle}>고칠 점</Text>
                                    {paData.evidence_backed_corrections.map((corr, idx) => (
                                      <View key={idx} style={styles.recordCorrectionItem}>
                                        <Text style={styles.recordCorrectionQuote}>"{corr.original_quote}"</Text>
                                        <Text style={styles.recordCorrectionSuggested}>→ {corr.suggested_correction}</Text>
                                        <Text style={styles.recordCorrectionReason}>{corr.reason_ko}</Text>
                                      </View>
                                    ))}
                                  </View>
                                ) : null}

                                {(paData?.next_focus_point || paData?.next_practice_suggestion) ? (
                                  <View style={{ marginTop: 4 }}>
                                    <Text style={styles.recallItemTitle}>다음 연습 포인트</Text>
                                    <Text style={styles.recordNextText}>
                                      {paData.next_focus_point || paData.next_practice_suggestion}
                                    </Text>
                                  </View>
                                ) : null}

                                {paData?.comparison_evidence?.map((e, i) => (
                                  <View key={i} style={styles.recallTranscriptCard}>
                                    <Text style={styles.recallItemTitle}>변화 예시 · 처음 답변</Text><Text style={styles.recordTranscriptText}>{e.before_quote}</Text>
                                    <Text style={styles.recallItemTitle}>변화 예시 · 연습 후 답변</Text><Text style={styles.recordTranscriptText}>{e.after_quote}</Text>
                                  </View>
                                ))}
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
            <Text style={styles.modalTitle}>새 연습 대본 추가</Text>
            <Text style={styles.modalDesc}>
              새 대본을 추가해도 이전 대본과 연습 기록은 그대로 남아 있어요.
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
              accessibilityLabel="연습 대본 작성 취소"
              >
                <Text style={styles.modalCancelBtnText}>취소</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalSaveBtn, isSubmittingVersion && styles.disabledBtn]}
                disabled={isSubmittingVersion}
                onPress={handleCreateNewVersion}
                accessibilityRole="button"
                accessibilityLabel="새 연습 대본 저장"
                accessibilityState={{ disabled: isSubmittingVersion, busy: isSubmittingVersion }}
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
    minHeight: 48,
    justifyContent: 'center',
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
    minHeight: 48,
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
