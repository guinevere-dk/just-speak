import { getVaultLearning } from '../../accounts/learningAccess';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerItem, AnswerSort, getAnswerItems, topicLabel } from '../../data/answerLearning';
import { AnswerFamilyGroup, LegacyFamilyNote, browseAnswerFamilies, groupAnswerFamilies, topicSummaries } from '../../data/answerFamilyGroups';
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
  const [mode, setMode] = useState<'recent' | 'topic'>('topic');
  const [sort, setSort] = useState<AnswerSort>('recent');
  const [topic, setTopic] = useState<string | null>(null);
  const [legacy, setLegacy] = useState<LegacyFamilyNote[]>([]);
  const gutter = layoutForWindow(useWindowDimensions().width).gutter;

  const load = async () => {
    setLoading(true);
    try {
      setItems(await getAnswerItems(db, userId));
      setLegacy(getVaultLearning(db,userId)?await getVaultLearning(db,userId)!.getLegacyNotes():await db.getAllAsync<LegacyFamilyNote>(`SELECT n.id,n.family_id,n.updated_at,f.topic,f.title_ko FROM user_question_notes n JOIN question_families f ON f.id=n.family_id
        WHERE n.user_id=? AND NOT EXISTS(SELECT 1 FROM question_learning_records r WHERE r.note_id=n.id) ORDER BY n.updated_at DESC`, [userId]));
      setError(false);
    } catch { setError(true); } finally { setLoading(false); }
  };

  useEffect(() => { if (active) void load(); }, [db, userId, active, refresh]);

  const currentSortConfig = SORT_OPTIONS.find(o => o.id === sort) || SORT_OPTIONS[0];

  const families = groupAnswerFamilies(items, legacy);
  const visibleFamilies = browseAnswerFamilies(families, search, mode === 'topic' ? topic : null, sort);
  const topics = topicSummaries(families);
  const grouping = mode === 'topic' && !topic && !search.trim();
  const openFamily = (family: AnswerFamilyGroup) => onSelectNote(family.noteId,
    family.answers[0]?.id || null, family.answers.map(answer => answer.id));

  return (
    <Screen>
      <FlatList
        data={grouping ? [] : visibleFamilies}
        keyExtractor={family => family.familyId}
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
                <TouchableOpacity style={styles.topicBack} onPress={() => setTopic(null)}
                  accessibilityRole="button" accessibilityLabel="전체 주제로 돌아가기" testID="notes-topic-back">
                  <Icon name="arrow-left" size={16} color={colors.ink} />
                  <Text style={styles.topicBackText}>{topicLabel(topic)}</Text>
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
                  placeholder="유형, 주제, 말한 내용 검색"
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
                {topics.map(summary => {
                  const id = summary.topic;
                  return (
                    <TouchableOpacity
                      key={id}
                      style={styles.folderCard}
                      onPress={() => setTopic(id)}
                      accessibilityRole="button"
                      accessibilityLabel={topicLabel(id) + ' 답변 보기'}
                      testID={'notes-topic-' + id}
                    >
                      <View style={styles.folderIconWrap}>
                        <Icon name="folder" color={colors.ink} size={18} />
                      </View>
                      <View style={styles.folderTextWrap}>
                        <View style={styles.folderTopRow}>
                          <Text style={styles.folderTitle}>{topicLabel(id)}</Text>
                          <Text style={styles.folderMeta}>답변 {summary.answerCount}개</Text>
                        </View>
                        <Text style={styles.folderMeta}>읽기 {summary.readingCount}회 · 말하기 {summary.speakingCount}회</Text>
                      </View>
                      <Icon name="chevron-right" size={18} color={colors.muted} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: family }) => (
          <TouchableOpacity
            style={styles.noteCard}
            accessibilityRole="button"
            accessibilityLabel={`${topicLabel(family.topic)}: ${family.titleKo} 유형 보기`}
            onPress={() => openFamily(family)}
            testID={'notes-family-' + family.familyId}
          >
            <Text style={styles.familyTitle}>{family.titleKo}</Text>
            <View style={styles.cardMetaRow}>
              <View style={styles.topicBadge}>
                <Text style={styles.topicBadgeText}>{topicLabel(family.topic)}</Text>
              </View>
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.dateText}>최근 답변 {family.latestAt.slice(0, 10)}</Text>
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.practiceCountText}>답변 {family.answers.length}개</Text>
            </View>
            <Text style={styles.folderMeta}>읽기 {family.readingCount}회 · 말하기 {family.speakingCount}회</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          !loading && !error && (grouping ? topics.length === 0 : visibleFamilies.length === 0) ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {families.length ? '검색 결과가 없어요.' : '첫 답변을 남겨 보세요.'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {families.length ? '다른 단어나 주제로 검색해 보세요.' : '말하기 탭에서 오늘의 질문에 답해보세요.'}
              </Text>
              {!families.length ? (
                <ActionButton label="말하기로 이동" onPress={onGoHome} style={{ marginTop: space.sm }} />
              ) : null}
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
  topicBack: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs },
  topicBackText: { ...type.small, color: colors.ink, fontWeight: '700' },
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
  folderTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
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
  familyTitle: { ...type.subheading, color: colors.ink, fontSize: 15 },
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
});
