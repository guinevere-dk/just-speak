import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerItem, AnswerSort, filterAnswers, getAnswerItems, topicLabel } from '../../data/answerLearning';
import { ActionButton, Icon, Screen, ui } from '../../ui/primitives';
import { ChoiceRow } from '../../ui/ChoiceRow';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';

export function NotesListScreen({ db, userId, active, refresh, onSelectNote, onGoHome }: {
  db: IDatabase; userId: string; active: boolean; refresh: number;
  onSelectNote: (noteId: string, recordId: string | null, contextIds?: string[]) => void; onGoHome: () => void;
}) {
  const [items, setItems] = useState<AnswerItem[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false);
  const [search, setSearch] = useState(''), [mode, setMode] = useState<'recent' | 'topic'>('recent');
  const [sort, setSort] = useState<AnswerSort>('recent'), [topic, setTopic] = useState<string | null>(null);
  const [legacy, setLegacy] = useState<{ id: string; title_ko: string }[]>([]);
  const gutter = layoutForWindow(useWindowDimensions().width).gutter;

  const load = async () => {
    setLoading(true);
    try {
      setItems(await getAnswerItems(db, userId));
      setLegacy(await db.getAllAsync<{ id: string; title_ko: string }>(`SELECT n.id,f.title_ko FROM user_question_notes n JOIN question_families f ON f.id=n.family_id
        WHERE n.user_id=? AND NOT EXISTS(SELECT 1 FROM question_learning_records r WHERE r.note_id=n.id) ORDER BY n.updated_at DESC`, [userId]));
      setError(false);
    } catch { setError(true); } finally { setLoading(false); }
  };

  useEffect(() => { if (active) void load(); }, [db, userId, active, refresh]);

  const filtered = filterAnswers(items, search, mode === 'topic' ? topic : null, sort);
  const groups = [...new Set(filtered.map(item => item.topic))];
  const grouping = mode === 'topic' && !topic;

  return (
    <Screen>
      <FlatList
        data={grouping ? [] : filtered}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.listContent, { paddingHorizontal: gutter }]}
        keyboardShouldPersistTaps="handled"
        onRefresh={() => void load()}
        refreshing={loading}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title}>답변노트</Text>
            <View style={styles.searchBox}>
              <Icon name="search" size={18} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                accessibilityLabel="답변노트 검색"
                placeholder="질문, 주제, 말한 내용 검색"
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
              />
              {search ? (
                <TouchableOpacity onPress={() => setSearch('')} accessibilityLabel="검색어 지우기">
                  <Icon name="x" size={18} color={colors.muted} />
                </TouchableOpacity>
              ) : null}
            </View>

            <ChoiceRow
              label="답변 보기"
              value={mode}
              options={[{ value: 'recent', label: '최근' }, { value: 'topic', label: '주제별' }]}
              onChange={value => { setMode(value); setTopic(null); }}
            />

            {!grouping ? (
              <ChoiceRow
                label="답변 정렬"
                value={sort}
                options={[
                  { value: 'recent', label: '최근 답변순' },
                  { value: 'least', label: '연습 적은 순' },
                  { value: 'most', label: '연습 많은 순' },
                ]}
                onChange={setSort}
              />
            ) : null}

            {topic && mode === 'topic' ? (
              <ActionButton
                label={topicLabel(topic) + ' · 전체 주제 보기'}
                variant="quiet"
                icon="arrow-left"
                onPress={() => setTopic(null)}
              />
            ) : null}

            {error ? <ActionButton label="답변노트 다시 불러오기" onPress={() => void load()} /> : null}
            {loading && !items.length ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : null}

            {grouping ? (
              <View style={styles.folderList}>
                {groups.map(id => {
                  const answers = filtered.filter(item => item.topic === id);
                  const count = answers.reduce((total, item) => total + item.reading_count + item.speaking_count, 0);
                  return (
                    <TouchableOpacity
                      key={id}
                      style={styles.folderCard}
                      onPress={() => setTopic(id)}
                      accessibilityRole="button"
                      accessibilityLabel={topicLabel(id) + ' 답변 보기'}
                    >
                      <View style={styles.folderIconWrap}>
                        <Icon name="folder" color={colors.primary} size={22} />
                      </View>
                      <View style={styles.folderTextWrap}>
                        <Text style={styles.folderTitle}>{topicLabel(id)}</Text>
                        <Text style={styles.folderMeta}>답변 {answers.length}개 · 연습 {count}회</Text>
                      </View>
                      <Icon name="chevron-right" size={20} color={colors.muted} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.noteCard}
            accessibilityRole="button"
            accessibilityLabel={item.title_ko + ' 답변 보기'}
            onPress={() => onSelectNote(item.note_id, item.id, filtered.map(answer => answer.id))}
          >
            <View style={styles.noteHeader}>
              <View style={styles.topicBadge}>
                <Text style={styles.topicBadgeText}>{topicLabel(item.topic)}</Text>
              </View>
              <Text style={styles.dateText}>{item.created_at.slice(0, 10)}</Text>
            </View>
            <Text style={styles.promptText}>{item.prompt_en}</Text>
            <Text style={styles.transcriptText} numberOfLines={2}>{item.transcript_raw}</Text>
            <View style={styles.noteFooter}>
              <Text style={styles.practiceBadge}>
                읽기 {item.reading_count}회 · 말하기 {item.speaking_count}회
              </Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          !grouping && !loading && !error ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {items.length ? '검색 결과가 없어요.' : '첫 답변을 남겨 보세요.'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {items.length ? '다른 단어나 주제로 검색해 보세요.' : '말하기 탭에서 오늘의 질문에 답해보세요.'}
              </Text>
              {!items.length ? (
                <ActionButton label="말하기로 이동" onPress={onGoHome} style={{ marginTop: space.sm }} />
              ) : null}
            </View>
          ) : null
        }
        ListFooterComponent={
          legacy.length > 0 ? (
            <View style={styles.legacySection}>
              {legacy.filter(n => !search || n.title_ko.includes(search)).map(n => (
                <TouchableOpacity
                  key={n.id}
                  style={styles.legacyCard}
                  accessibilityRole="button"
                  onPress={() => onSelectNote(n.id, null)}
                >
                  <Text style={styles.legacyTitle}>{n.title_ko}</Text>
                  <Text style={styles.legacyMeta}>이전 질문노트 · 대본과 기록 보기</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingTop: space.md,
    paddingBottom: space.xxxl,
  },
  header: {
    gap: space.sm,
    marginBottom: space.sm,
  },
  title: {
    ...type.title,
    color: colors.ink,
    marginBottom: space.xs,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    minHeight: 48,
    gap: space.sm,
  },
  searchInput: {
    flex: 1,
    color: colors.ink,
    fontSize: 15,
    paddingVertical: space.sm,
  },
  loadingContainer: {
    paddingVertical: space.xl,
    alignItems: 'center',
  },
  folderList: {
    gap: space.sm,
    marginVertical: space.xs,
  },
  folderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.md,
  },
  folderIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderTextWrap: {
    flex: 1,
  },
  folderTitle: {
    ...type.heading,
    fontSize: 16,
    color: colors.ink,
  },
  folderMeta: {
    ...type.small,
    color: colors.muted,
    marginTop: 2,
  },
  noteCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    marginVertical: space.xs,
    gap: space.sm,
  },
  noteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topicBadge: {
    backgroundColor: colors.soft,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  topicBadgeText: {
    ...type.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  dateText: {
    ...type.caption,
    color: colors.muted,
  },
  promptText: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.ink,
  },
  transcriptText: {
    ...type.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.inkSubtle,
  },
  noteFooter: {
    marginTop: space.xs,
  },
  practiceBadge: {
    ...type.caption,
    color: colors.muted,
    fontWeight: '600',
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.xl,
    alignItems: 'center',
    gap: space.xs,
    marginVertical: space.lg,
  },
  emptyTitle: {
    ...type.heading,
    color: colors.ink,
    textAlign: 'center',
  },
  emptySubtitle: {
    ...type.body,
    color: colors.muted,
    textAlign: 'center',
  },
  legacySection: {
    marginTop: space.lg,
    gap: space.sm,
  },
  legacyCard: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.md,
    gap: 2,
  },
  legacyTitle: {
    ...type.subheading,
    color: colors.ink,
  },
  legacyMeta: {
    ...type.small,
    color: colors.muted,
  },
});
