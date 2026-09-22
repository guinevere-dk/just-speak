import React, { useState, useEffect } from 'react';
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
  PracticeSession,
  PracticeAttempt,
  AnswerVersion,
  QuestionFamily,
  UserQuestionNote,
  InitialStory,
} from '../../domain/types';
import {
  getOrCreateReadingSession,
  getSessionAttempts,
  completeReadingRound,
  getNoteCurrentAnswer,
  getInitialStoryByNote,
} from '../../data/repository';

interface TenReadScreenProps {
  db: IDatabase;
  noteId: string;
  answerVersionId: string;
  onFinishTenReads: (noteId: string) => void;
  onStartRecallSpeaking: (noteId: string, answerVersionId: string) => void;
  onExit: () => void;
}

export const TenReadScreen: React.FC<TenReadScreenProps> = ({
  db,
  noteId,
  answerVersionId,
  onFinishTenReads,
  onStartRecallSpeaking,
  onExit,
}) => {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [attempts, setAttempts] = useState<PracticeAttempt[]>([]);
  const [answerVersion, setAnswerVersion] = useState<AnswerVersion | null>(null);
  const [family, setFamily] = useState<QuestionFamily | null>(null);
  const [initialStory, setInitialStory] = useState<InitialStory | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadSession = async () => {
    setLoading(true);
    try {
      const sess = await getOrCreateReadingSession(db, noteId, answerVersionId);
      setSession(sess);

      const atts = await getSessionAttempts(db, sess.id);
      setAttempts(atts);

      const av = await db.getFirstAsync<AnswerVersion>(
        'SELECT * FROM answer_versions WHERE id = ?;',
        [answerVersionId]
      );
      setAnswerVersion(av);

      const story = await getInitialStoryByNote(db, noteId);
      setInitialStory(story);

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
    } catch {
      Alert.alert('읽기 연습을 불러오지 못했어요', '답변노트로 돌아가 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, [noteId, answerVersionId]);

  const completedCount = attempts.length;
  const isCompleted = completedCount >= 10;
  const currentRound = Math.min(completedCount + 1, 10);

  const handleReadOnce = async () => {
    if (!session || !answerVersion || isCompleted || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const completionId = 'cmp_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
      
      const newAttempt = await completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: currentRound,
        completionId,
        questionVariantId: initialStory?.question_variant_id || 'var_desc_01_original',
        promptSnapshot: initialStory?.prompt_snapshot || family?.title_ko || '10번 읽기',
        variantVersion: initialStory?.variant_version || 1,
        answerVersionId: answerVersion.id,
        helpLevel: 'full',
        scriptOpened: true,
        selfConfirmed: true,
      });

      // Update local state without race condition
      setAttempts((prev) => {
        if (prev.some((a) => a.round_number === newAttempt.round_number)) {
          return prev;
        }
        return [...prev, newAttempt];
      });
    } catch {
      Alert.alert('읽기 횟수를 저장하지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      setIsSubmitting(false);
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
        <TouchableOpacity onPress={onExit} style={styles.exitBtn} accessibilityRole="button" accessibilityLabel="중단하고 나가기">
          <Text style={styles.exitText}>✕ 중단</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>10번 읽기</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Progress Bar & Counter */}
        <View style={styles.progressCard} accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 10, now: completedCount, text: `${completedCount} / 10` }}>
          <View style={styles.progressTextRow}>
            <Text style={styles.progressLabel}>현재 진행</Text>
            <Text style={styles.progressCounter}>
              <Text style={styles.progressHighlight}>{completedCount}</Text> / 10회
            </Text>
          </View>

          <View style={styles.progressBarTrack}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${Math.min((completedCount / 10) * 100, 100)}%` },
                isCompleted && styles.progressBarComplete,
              ]}
            />
          </View>

          <Text style={styles.progressSubText}>
            {isCompleted
              ? '10번 읽기를 모두 마쳤어요.'
              : `지금은 ${currentRound}번째 읽기입니다. 소리 내어 편안하게 읽어 보세요.`}
          </Text>
        </View>

        {/* Script Card */}
        <View style={styles.scriptCard}>
          <View style={styles.scriptHeader}>
            <Text style={styles.scriptBadge}>연습 대본</Text>
            <Text style={styles.familyTitle}>{family?.title_ko}</Text>
          </View>

          <Text style={styles.scriptText}>{answerVersion?.content}</Text>
        </View>

        {/* Action Button Section */}
        {isCompleted ? (
          <View style={styles.completeCard}>
            <Text style={styles.completeTitle}>10번 읽기 완료</Text>
            <Text style={styles.completeDesc}>
              이제 대본 없이 질문에 다시 답해 보세요.
            </Text>

            <TouchableOpacity
              style={styles.speakingBtn}
              onPress={() => onStartRecallSpeaking(noteId, answerVersionId)}
              accessibilityRole="button"
              accessibilityLabel="대본 없이 다시 말하기 시작"
              testID="reading-start-recall"
            >
              <Text style={styles.speakingBtnIcon}>🎙️</Text>
              <Text style={styles.speakingBtnText}>대본 없이 다시 말하기</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.doneBtn}
              onPress={() => onFinishTenReads(noteId)}
              accessibilityRole="button"
              accessibilityLabel="답변노트로 돌아가기"
            >
              <Text style={styles.doneBtnText}>답변노트로 돌아가기</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.actionSection}>
            <TouchableOpacity
              style={[styles.readBtn, isSubmitting && styles.disabledBtn]}
              disabled={isSubmitting}
              onPress={handleReadOnce}
              accessibilityRole="button"
              accessibilityLabel={`한 번 읽었어요 ${currentRound}회차 완료`}
              accessibilityState={{ disabled: isSubmitting, busy: isSubmitting }}
              testID="reading-complete-round"
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.readBtnIcon}>✓</Text>
                  <Text style={styles.readBtnText}>한 번 읽었어요 ({currentRound}회차)</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.pauseBtn}
              onPress={onExit}
              accessibilityRole="button"
              accessibilityLabel="일시정지 후 나가기"
            >
              <Text style={styles.pauseBtnText}>일시정지하고 나가기 (이어하기 가능)</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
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
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  progressCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 16,
  },
  progressTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4B5563',
  },
  progressCounter: {
    fontSize: 16,
    color: '#6B7280',
    fontWeight: '600',
  },
  progressHighlight: {
    fontSize: 22,
    fontWeight: '800',
    color: '#4F46E5',
  },
  progressBarTrack: {
    height: 10,
    backgroundColor: '#E5E7EB',
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#4F46E5',
    borderRadius: 5,
  },
  progressBarComplete: {
    backgroundColor: '#10B981',
  },
  progressSubText: {
    fontSize: 12,
    color: '#6B7280',
  },
  scriptCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1.5,
    borderColor: '#4F46E5',
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  scriptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  scriptBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  familyTitle: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '500',
  },
  scriptText: {
    fontSize: 18,
    lineHeight: 28,
    color: '#111827',
    fontWeight: '600',
  },
  actionSection: {
    gap: 12,
  },
  readBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4F46E5',
    paddingVertical: 18,
    borderRadius: 14,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  readBtnIcon: {
    fontSize: 20,
    color: '#FFFFFF',
    fontWeight: '800',
    marginRight: 8,
  },
  readBtnText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  pauseBtn: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  pauseBtnText: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '600',
  },
  completeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1FAE5',
    gap: 12,
  },
  completeIcon: {
    fontSize: 48,
  },
  completeTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#065F46',
  },
  completeDesc: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
  speakingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#059669',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    width: '100%',
    justifyContent: 'center',
  },
  speakingBtnIcon: {
    fontSize: 20,
    marginRight: 8,
  },
  speakingBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },
  doneBtn: {
    paddingVertical: 12,
  },
  doneBtnText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '600',
  },
});
