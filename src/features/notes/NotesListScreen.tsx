import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerItem, AnswerSort, filterAnswers, getAnswerItems, topicLabel } from '../../data/answerLearning';
import { ActionButton, Icon, Screen } from '../../ui/primitives';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';

const SORT_OPTIONS: { id: AnswerSort; label: string; short: string }[] = [
  { id: 'recent', label: '최근 답변순', short: '최근순' },
  { id: 'least', label: '연습 적은 순', short: '연습 적은순' },
  { id: 'most', label: '연습 많은 순', short: '연습 많은순' },
];

export function NotesListScreen({ db, userId, active, refresh, onSelectNote, onGoHome }: {
  db: IDatabase; userId: string; active: boolean; refresh: number;
  onSelectNote: (noteId: string, recordId: string | null, contextIds?: string[]) => void; onGoHome: () => void;
}) {
  const [items, setItems] = useState<AnswerItem[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false);
  const [search, setSearch] = useState(''), [searchOpen, setSearchOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [mode, setMode] = useState<'recent' | 'topic'>('recent');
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

  const currentSortConfig = SORT_OPTIONS.find(o => o.id === sort) || SORT_OPTIONS[0];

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
            <View style={styles.topRow}>
              <Text style={styles.title}>답변노트</Text>
              <View style={styles.headerRightControls}>
                {!grouping && (
                  <TouchableOpacity
                    style={styles.sortToggle}
                    onPress={() => setSortOpen(open => !open)}
                    accessibilityRole="button"
                    accessibilityLabel={`정렬 방식: ${currentSortConfig.label}. 정렬 메뉴 ${sortOpen ? '닫기' : '열기'}`}
                    testID="notes-sort-toggle"
                  >
                    <Icon name="sliders" size={13} color={colors.ink} />
                    <Text style={styles.sortToggleText}>{currentSortConfig.short}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.searchIconBtn, (searchOpen || search.length > 0) && styles.searchIconBtnActive]}
                  onPress={() => setSearchOpen(prev => !prev)}
                  accessibilityRole="button"
                  accessibilityLabel="검색창 열기/닫기"
                  testID="notes-search-toggle"
                >
                  <Icon name="search" size={16} color={(searchOpen || search.length > 0) ? colors.ink : colors.muted} />
                </TouchableOpacity>
              </View>
            </View>

            {sortOpen && !grouping ? (
              <View style={styles.sortMenu} testID="notes-sort-menu">
                {SORT_OPTIONS.map(option => (
                  <TouchableOpacity
                    key={option.id}
                    onPress={() => { setSort(option.id); setSortOpen(false); }}
                    accessibilityRole="button"
                    accessibilityLabel={option.label}
                    accessibilityState={{ selected: sort === option.id }}
                    style={[styles.sortOption, sort === option.id && styles.sortOptionSelected]}
                  >
                    <Text style={[styles.sortOptionText, sort === option.id && styles.sortOptionTextSelected]}>{option.label}</Text>
                    {sort === option.id ? <Icon name="check" size={14} color={colors.ink} /> : null}
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {/* Compact Mode Switch Bar */}
            <View style={styles.toolbarRow}>
              <View style={styles.modeSegment}>
                <TouchableOpacity
                  style={[styles.modeBtn, mode === 'recent' && styles.modeBtnActive]}
                  onPress={() => { setMode('recent'); setTopic(null); }}
                  accessibilityRole="button"
                  accessibilityLabel="최근순 답변 보기"
                  testID="notes-mode-recent"
                >
                  <Text style={[styles.modeBtnText, mode === 'recent' && styles.modeBtnTextActive]}>최근</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeBtn, mode === 'topic' && styles.modeBtnActive]}
                  onPress={() => { setMode('topic'); setTopic(null); }}
                  accessibilityRole="button"
                  accessibilityLabel="주제별 답변 보기"
                  testID="notes-mode-topic"
                >
                  <Text style={[styles.modeBtnText, mode === 'topic' && styles.modeBtnTextActive]}>주제별</Text>
                </TouchableOpacity>
              </View>

              {topic && mode === 'topic' ? (
                <TouchableOpacity
                  style={styles.topicBreadcrumb}
                  onPress={() => setTopic(null)}
                  accessibilityRole="button"
                  accessibilityLabel="전체 주제로 돌아가기"
                >
                  <Icon name="arrow-left" size={14} color={colors.ink} />
                  <Text style={styles.topicBreadcrumbText} numberOfLines={1}>{topicLabel(topic)}</Text>
                  <Icon name="x" size={12} color={colors.muted} />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Expandable Search Input */}
            {(searchOpen || search.length > 0) ? (
              <View style={styles.searchBox}>
                <Icon name="search" size={16} color={colors.muted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  accessibilityLabel="답변노트 검색"
                  placeholder="질문, 주제, 말한 내용 검색"
                  placeholderTextColor={colors.muted}
                  style={styles.searchInput}
                  autoFocus={searchOpen && search.length === 0}
                />
                {search ? (
                  <TouchableOpacity onPress={() => setSearch('')} accessibilityLabel="검색어 지우기" style={styles.clearSearchBtn}>
                    <Icon name="x" size={14} color={colors.muted} />
                  </TouchableOpacity>
                ) : null}
              </View>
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
                        <Icon name="folder" color={colors.ink} size={18} />
                      </View>
                      <View style={styles.folderTextWrap}>
                        <Text style={styles.folderTitle}>{topicLabel(id)}</Text>
                        <Text style={styles.folderMeta}>답변 {answers.length}개 · 연습 {count}회</Text>
                      </View>
                      <Icon name="chevron-right" size={18} color={colors.muted} />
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
            accessibilityLabel={`${topicLabel(item.topic)}: ${item.prompt_en}`}
            onPress={() => onSelectNote(item.note_id, item.id, filtered.map(answer => answer.id))}
          >
            <View style={styles.cardMetaRow}>
              <View style={styles.topicBadge}>
                <Text style={styles.topicBadgeText}>{topicLabel(item.topic)}</Text>
              </View>
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.dateText}>{item.created_at.slice(0, 10)}</Text>
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.practiceCountText}>연습 {item.reading_count + item.speaking_count}회</Text>
            </View>
            <Text style={styles.promptText} numberOfLines={2}>{item.prompt_en}</Text>
            {item.transcript_raw ? (
              <Text style={styles.transcriptPreview} numberOfLines={1}>{item.transcript_raw}</Text>
            ) : null}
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
    paddingTop: space.sm,
    paddingBottom: space.xxxl,
  },
  header: {
    gap: space.xs,
    marginBottom: space.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.xs,
  },
  title: {
    ...type.title,
    fontSize: 22,
    color: colors.ink,
  },
  headerRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  sortToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  sortToggleText: {
    ...type.caption,
    fontWeight: '600',
    color: colors.ink,
  },
  sortMenu: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.xs,
  },
  sortOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    borderRadius: radius.sm,
  },
  sortOptionSelected: {
    backgroundColor: colors.soft,
  },
  sortOptionText: {
    ...type.small,
    color: colors.ink,
  },
  sortOptionTextSelected: {
    fontWeight: '700',
  },
  searchIconBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  searchIconBtnActive: {
    backgroundColor: colors.surface,
    borderColor: colors.ink,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginVertical: 2,
  },
  modeSegment: {
    flexDirection: 'row',
    backgroundColor: colors.soft,
    borderRadius: radius.full,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.line,
  },
  modeBtn: {
    paddingHorizontal: space.md,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  modeBtnActive: {
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  modeBtnText: {
    ...type.caption,
    fontWeight: '500',
    color: colors.muted,
  },
  modeBtnTextActive: {
    fontWeight: '700',
    color: colors.ink,
  },
  topicBreadcrumb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.soft,
    borderRadius: radius.full,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.line,
    maxWidth: 160,
  },
  topicBreadcrumbText: {
    ...type.caption,
    fontWeight: '600',
    color: colors.ink,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.sm + 4,
    minHeight: 40,
    gap: space.xs,
    marginTop: space.xs,
  },
  searchInput: {
    flex: 1,
    color: colors.ink,
    fontSize: 14,
    paddingVertical: space.xs,
  },
  clearSearchBtn: {
    padding: space.xs,
  },
  loadingContainer: {
    paddingVertical: space.xl,
    alignItems: 'center',
  },
  folderList: {
    gap: space.xs,
    marginVertical: space.xs,
  },
  folderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: space.sm + 2,
    gap: space.sm,
  },
  folderIconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderTextWrap: {
    flex: 1,
  },
  folderTitle: {
    ...type.heading,
    fontSize: 15,
    color: colors.ink,
  },
  folderMeta: {
    ...type.small,
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  noteCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.sm + 4,
    marginVertical: 3,
    gap: 4,
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  topicBadge: {
    backgroundColor: colors.soft,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.sm,
  },
  topicBadgeText: {
    ...type.caption,
    fontSize: 11,
    color: colors.ink,
    fontWeight: '700',
  },
  metaDot: {
    fontSize: 11,
    color: colors.muted,
  },
  dateText: {
    ...type.caption,
    fontSize: 11,
    color: colors.muted,
  },
  practiceCountText: {
    ...type.caption,
    fontSize: 11,
    color: colors.muted,
    fontWeight: '600',
  },
  promptText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.ink,
  },
  transcriptPreview: {
    ...type.caption,
    fontSize: 12,
    color: colors.muted,
    lineHeight: 16,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.xl,
    alignItems: 'center',
    gap: space.xs,
    marginVertical: space.lg,
  },
  emptyTitle: {
    ...type.heading,
    fontSize: 16,
    color: colors.ink,
    textAlign: 'center',
  },
  emptySubtitle: {
    ...type.body,
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
  },
  legacySection: {
    marginTop: space.lg,
    gap: space.xs,
  },
  legacyCard: {
    backgroundColor: colors.soft,
    borderRadius: radius.sm,
    padding: space.sm,
    gap: 2,
  },
  legacyTitle: {
    ...type.subheading,
    fontSize: 13,
    color: colors.ink,
  },
  legacyMeta: {
    ...type.small,
    fontSize: 11,
    color: colors.muted,
  },
});
