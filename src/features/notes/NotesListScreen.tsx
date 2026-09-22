import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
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
          <Text style={styles.arrowIcon}>›</Text>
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
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>답변노트</Text>
        <Text style={styles.subtitle}>나의 질문별 연습 기록과 대본</Text>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#4F46E5" />
        </View>
      ) : loadError ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>답변노트를 불러오지 못했어요</Text>
          <Text style={styles.emptyDesc}>잠시 후 다시 시도해 주세요.</Text>
          <TouchableOpacity style={styles.homeButton} onPress={loadNotes} accessibilityRole="button" accessibilityLabel="답변노트 다시 불러오기">
            <Text style={styles.homeButtonText}>다시 시도하기</Text>
          </TouchableOpacity>
        </View>
      ) : notes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>📝</Text>
          <Text style={styles.emptyTitle}>아직 작성한 질문노트가 없습니다</Text>
          <Text style={styles.emptyDesc}>
            홈 화면에서 질문을 선택하고 처음 이야기를 남겨보세요.
          </Text>
          <TouchableOpacity
            style={styles.homeButton}
            onPress={onGoHome}
            accessibilityRole="button"
            accessibilityLabel="홈으로 이동하여 질문 선택하기"
          >
            <Text style={styles.homeButtonText}>질문 선택하러 가기</Text>
          </TouchableOpacity>
        </View>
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
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#111827',
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  noteItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  noteTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2937',
    flex: 1,
  },
  arrowIcon: {
    fontSize: 20,
    color: '#9CA3AF',
    marginLeft: 8,
  },
  noteSubtitle: {
    fontSize: 13,
    color: '#4B5563',
    lineHeight: 18,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 8,
  },
  emptyDesc: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  homeButton: {
    backgroundColor: '#4F46E5',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  homeButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
