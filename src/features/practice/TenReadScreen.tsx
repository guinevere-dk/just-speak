import { getVaultLearning } from '../../accounts/learningAccess';
import { ActionButton, Icon, PageScroll, SafeWindow, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { BrandLoader } from '../../components/ui';
import { colors as designColors } from '../../theme/tokens';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Alert,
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

      const av = getVaultLearning(db)?await getVaultLearning(db)!.getAnswerVersionForNote(noteId,answerVersionId):await db.getFirstAsync<AnswerVersion>(
        'SELECT * FROM answer_versions WHERE id = ?;',
        [answerVersionId]
      );
      setAnswerVersion(av);

      const story = await getInitialStoryByNote(db, noteId);
      setInitialStory(story);

      const note = getVaultLearning(db)?await getVaultLearning(db)!.getNoteById(noteId):await db.getFirstAsync<UserQuestionNote>(
        'SELECT * FROM user_question_notes WHERE id = ?;',
        [noteId]
      );
      if (note) {
        const fam = getVaultLearning(db)?await getVaultLearning(db)!.getQuestionFamilyForNote(noteId):await db.getFirstAsync<QuestionFamily>(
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
      <Screen style={styles.centerContainer}>
        <BrandLoader size="large" color={designColors.brandPrimary} />
      </Screen>
    );
  }

  return (
    <Screen style={styles.container}>
      <ScreenHeader title="10번 읽기" onBack={onExit} backLabel="중단하고 나가기" />

      <PageScroll>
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
            <Text style={styles.completeTitle}>이제 기억하며 말해 볼까요?</Text>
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
              <Icon name="mic" color={colors.surface} />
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
                <BrandLoader size="small" color={designColors.textInverse} />
              ) : (
                <>
                  <Icon name="check" color={colors.surface} />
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
              <Text style={styles.pauseBtnText}>나중에 이어하기</Text>
            </TouchableOpacity>
          </View>
        )}
      </PageScroll>
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressCard: { marginBottom: space.xl, gap: space.sm, },
  progressTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.muted,
  },
  progressCounter: {
    fontSize: 16,
    color: colors.muted,
    fontWeight: '600',
  },
  progressHighlight: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primary,
  },
  progressBarTrack: {
    height: 10,
    backgroundColor: colors.line,
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 5,
  },
  progressBarComplete: {
    backgroundColor: colors.success,
  },
  progressSubText: { ...type.small, color: colors.muted, },
  scriptCard: { backgroundColor: colors.surface, borderRadius: radius.md, padding: space.xl, marginBottom: space.xl, },
  scriptHeader: { gap: space.sm, marginBottom: space.lg, },
  scriptBadge: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.soft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  familyTitle: {
    fontSize: 14,
    color: colors.muted,
    fontWeight: '500',
  },
  scriptText: {
    fontSize: 18,
    lineHeight: 28,
    color: colors.ink,
    fontWeight: '600',
  },
  actionSection: {
    gap: 12,
  },
  readBtn: { ...ui.action, ...ui.primary, },
  readBtnText: { ...ui.actionText, color: colors.surface, },
  disabledBtn: {
    opacity: 0.6,
  },
  pauseBtn: { ...ui.action, },
  pauseBtnText: {
    fontSize: 14,
    color: colors.muted,
    fontWeight: '600',
  },
  completeCard: { alignItems: 'center', gap: space.lg, },
  completeTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#065F46',
  },
  completeDesc: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 8,
  },
  speakingBtn: { ...ui.action, ...ui.primary, width: '100%', },
  speakingBtnText: { ...ui.actionText, color: colors.surface, },
  doneBtn: {
    paddingVertical: 12,
  },
  doneBtnText: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '600',
  },
});
