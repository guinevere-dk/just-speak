import { ActionButton, Icon, PageScroll, SafeWindow, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { getAllUserNotesWithSummary } from '../../data/repository';
import { QuestionFamily, UserQuestionNote, AnswerVersion, PracticeSummary } from '../../domain/types';

interface NoteItemData {
  note: UserQuestionNote;
  family: QuestionFamily;
  currentAnswer: AnswerVersion | null;
  summary: PracticeSummary;
}

interface NotesListScreenProps {
  db: IDatabase;
  userId: string;
  onSelectNote: (noteId: string) => void;
  onGoHome: () => void;
}

export const NotesListScreen: React.FC<NotesListScreenProps> = ({
  db,
  userId,
  onSelectNote,
  onGoHome,
}) => {
  const [notes, setNotes] = useState<NoteItemData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadNotes = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const data = await getAllUserNotesWithSummary(db, userId);
      setNotes(data);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotes();
  }, []);

  const renderItem = ({ item }: { item: NoteItemData }) => {
    const { note, family, summary } = item;
    const hasPracticed = summary.total_practice_count > 0;
    const dateStr = hasPracticed && summary.last_practice_date
      ? summary.last_practice_date.substring(0, 10)
      : note.created_at.substring(0, 10);

    return (
      <TouchableOpacity
        style={styles.noteItem}
        onPress={() => onSelectNote(note.id)}
        accessibilityRole="button"
        accessibilityLabel={`질문노트: ${family.title_ko}`}
      >
        <View style={styles.itemHeader}>
          <Text style={styles.noteTitle} numberOfLines={2}>
            {family.title_ko}
          </Text>
          <Icon name="chevron-right" size={20} />
        </View>

        <Text style={styles.noteSubtitle}>
          {hasPracticed
            ? `${dateStr} · 연습 ${summary.total_practice_count}회 (읽기 ${summary.reading_count} · 말하기 ${summary.speaking_count})`
            : `작성일 ${dateStr} · 연습 0회`}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <Screen style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>답변노트</Text>
        <Text style={styles.subtitle}>말한 답변을 모으고, 내 표현으로 연습해요.</Text>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : loadError ? (
        <PageScroll contentContainerStyle={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>답변노트를 불러오지 못했어요</Text>
          <Text style={styles.emptyDesc}>잠시 후 다시 시도해 주세요.</Text>
          <TouchableOpacity style={styles.homeButton} onPress={loadNotes} accessibilityRole="button" accessibilityLabel="답변노트 다시 불러오기">
            <Text style={styles.homeButtonText}>다시 시도하기</Text>
          </TouchableOpacity>
        </PageScroll>
      ) : notes.length === 0 ? (
        <PageScroll contentContainerStyle={styles.emptyContainer}>
          <Icon name="book-open" size={40} color={colors.primary} />
          <Text style={styles.emptyTitle}>첫 답변을 남겨 보세요</Text>
          <Text style={styles.emptyDesc}>
            질문에 답하면 이곳에 답변과 연습 기록이 쌓여요.
          </Text>
          <TouchableOpacity
            style={styles.homeButton}
            onPress={onGoHome}
            accessibilityRole="button"
            accessibilityLabel="홈으로 이동하여 질문 선택하기"
          >
            <Text style={styles.homeButtonText}>질문 선택하러 가기</Text>
          </TouchableOpacity>
        </PageScroll>
      ) : (
        <FlatList
          data={notes}
          keyExtractor={(item) => item.note.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          onRefresh={loadNotes}
          refreshing={loading}
        />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: { padding: space.xl, gap: space.sm, },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.ink,
  },
  subtitle: {
    fontSize: 14,
    color: colors.muted,
    marginTop: 2,
  },
  listContent: { paddingHorizontal: space.xl, paddingBottom: space.xxl, },
  noteItem: { paddingVertical: space.xl, borderBottomWidth: 1, borderBottomColor: colors.line, },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  noteTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
    flex: 1,
  },
  noteSubtitle: {
    fontSize: 14,
    color: colors.muted,
    lineHeight: 22,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: space.xl, gap: space.md, },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: 8,
  },
  emptyDesc: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  homeButton: { ...ui.action, ...ui.primary, },
  homeButtonText: {
    color: colors.surface,
    fontWeight: '700',
    fontSize: 14,
  },
});
