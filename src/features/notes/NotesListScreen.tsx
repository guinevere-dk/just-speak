import type { SubmissionSummary } from '../../services/submissionJournal';
import { getVaultLearning } from '../../accounts/learningAccess';
import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { ArrowLeft, Check, ChevronRight, Folder, Search, X } from 'lucide-react-native';
import type { RegisterLeaveGuard } from '../../services/recordingDraft';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerItem, AnswerSort, getAnswerItems, topicLabel } from '../../data/answerLearning';
import {
  AnswerFamilyGroup,
  LegacyFamilyNote,
  answerFamilySelection,
  browseAnswerFamilies,
  groupAnswerFamilies,
  mergePendingSubmissions,
  topicSummaries,
} from '../../data/answerFamilyGroups';
import { getUnreadCoachedRecordIds } from '../../data/noteIndicators';
import { AppButton, BrandLoader, MetaDotLine, MetaTag, NavTrigger, SegmentedToggle, SurfaceCard } from '../../components/ui';
import { colors, iconSpec, radius, spacing, typography } from '../../theme/tokens';
import { Screen } from '../../ui/primitives';
import { layoutForWindow } from '../../ui/theme';

const SORT_OPTIONS: { id: AnswerSort; label: string; short: string }[] = [
  { id: 'recent', label: '최근 답변순', short: '최신순' },
  { id: 'least', label: '연습 적은 순', short: '연습 적은순' },
  { id: 'most', label: '연습 많은 순', short: '연습 많은순' },
];

export function NotesListScreen({ db, userId, active, refresh, onSelectNote, onGoHome, registerBackHandler, storedSubmissions = [], onOpenSubmission }: {
  db: IDatabase; userId: string; active: boolean; refresh: number;
  storedSubmissions?: SubmissionSummary[]; onOpenSubmission?: (job: string) => void;
  onSelectNote: (noteId: string, recordId: string | null, contextIds?: string[]) => void; onGoHome: () => void; registerBackHandler?: RegisterLeaveGuard;
}) {
  // Preserve exact useState slot order relied upon by existing tests.
  const [items, setItems] = useState<AnswerItem[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [sortOpen, setSortOpen] = useState(false);
  const [mode, setMode] = useState<'recent' | 'topic'>('recent');
  const [sort, setSort] = useState<AnswerSort>('recent');
  const [topic, setTopic] = useState<string | null>(null);
  const [legacy, setLegacy] = useState<LegacyFamilyNote[]>([]);
  const [unreadIds, setUnreadIds] = useState<Set<string>>(() => new Set());
  const { width, fontScale } = useWindowDimensions();
  const layout = layoutForWindow(width, fontScale);
  const gutter = layout.gutter;
  const folderColumns = layout.wide && !layout.stack ? 3 : 2;
  const folderWidth = (Math.min(width, layout.readingMax) - 2 * gutter - spacing.md * (folderColumns - 1)) / folderColumns;

  const load = async () => {
    setLoading(true);
    try {
      setItems(await getAnswerItems(db, userId));
      setLegacy(getVaultLearning(db, userId) ? await getVaultLearning(db, userId)!.getLegacyNotes() : await db.getAllAsync<LegacyFamilyNote>(`SELECT n.id,n.family_id,n.updated_at,f.topic,f.title_ko FROM user_question_notes n JOIN question_families f ON f.id=n.family_id
        WHERE n.user_id=? AND NOT EXISTS(SELECT 1 FROM question_learning_records r WHERE r.note_id=n.id) ORDER BY n.updated_at DESC`, [userId]));
      try { setUnreadIds(new Set(await getUnreadCoachedRecordIds(db, userId))); } catch { setUnreadIds(new Set()); }
      setError(false);
    } catch { setError(true); } finally { setLoading(false); }
  };

  useEffect(() => { if (active) void load(); }, [db, userId, active, refresh]);

  const currentSortConfig = SORT_OPTIONS.find(o => o.id === sort) || SORT_OPTIONS[0];

  const families = mergePendingSubmissions(groupAnswerFamilies(items, legacy), storedSubmissions);
  const visibleFamilies = browseAnswerFamilies(families, search, mode === 'topic' ? topic : null, sort);
  const topics = topicSummaries(families);
  const grouping = mode === 'topic' && !topic && !search.trim();
  useEffect(() => {
    if (!active || !registerBackHandler) return;
    registerBackHandler(async () => {
      if (sortOpen) { setSortOpen(false); return true; }
      if (search.trim()) { setSearch(''); return true; }
      if (mode === 'topic' && topic) { setTopic(null); return true; }
      return false;
    });
    return () => registerBackHandler(null);
  }, [active, registerBackHandler, sortOpen, search, mode, topic]);

  const openFamily = (family: AnswerFamilyGroup) => {
    const selected = answerFamilySelection(family, search);
    onSelectNote(selected.noteId, selected.recordId, selected.contextIds);
  };

  const headerTopRow = (
    <View style={[styles.topRow, layout.stack && { flexWrap: 'wrap', gap: spacing.xs }]}>
      <View style={styles.titleSegmentRow}>
        <Text style={styles.title} accessibilityRole="header">답변노트</Text>
      </View>
      <View
        style={[styles.headerRightControls, grouping && styles.hiddenSortControls]}
        pointerEvents={grouping ? 'none' : 'auto'}
        accessibilityElementsHidden={grouping}
        importantForAccessibility={grouping ? 'no-hide-descendants' : 'auto'}
      >
        <NavTrigger
          kind="sheet"
          testID="notes-sort-toggle"
          label={sort === 'recent' ? '최신순' : currentSortConfig.short}
          active={sortOpen || sort !== 'recent'}
          expanded={sortOpen}
          disabled={grouping}
          accessibilityLabel={`정렬 방식: ${currentSortConfig.label}. 정렬 메뉴 ${sortOpen ? '닫기' : '열기'}`}
          onPress={() => setSortOpen(open => !open)}
        />
      </View>
    </View>
  );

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
            {headerTopRow}

            <View style={[styles.toolbarRow, fontScale >= 1.3 && styles.toolbarStack]}>
              <SegmentedToggle
                testID="notes-mode-toggle"
                value={mode}
                onChange={next => { setMode(next); setTopic(null); setSortOpen(false); }}
                options={[
                  { value: 'recent', label: '최근', testID: 'notes-mode-recent', accessibilityLabel: '최근순 답변 보기' },
                  { value: 'topic', label: '주제별', testID: 'notes-mode-topic', accessibilityLabel: '주제별 답변 보기' },
                ]}
              />
              <View testID="notes-search" style={[styles.searchBox, fontScale >= 1.3 && styles.searchStack]}>
                <Search size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  accessibilityLabel="답변노트 검색"
                  placeholder="답변 검색"
                  placeholderTextColor={colors.textMuted}
                  style={styles.searchInput}
                  hitSlop={{ top: 4, bottom: 4 }}
                />
                {search ? (
                  <TouchableOpacity
                    onPress={() => setSearch('')}
                    accessibilityLabel="검색어 지우기"
                    accessibilityRole="button"
                    testID="notes-search-clear"
                    style={styles.clearSearchBtn}
                    hitSlop={{ top: 4, bottom: 4 }}
                  >
                    <X size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {sortOpen && !grouping ? (
              <SurfaceCard compact padded={false} style={styles.sortMenu} testID="notes-sort-menu">
                {SORT_OPTIONS.map((option, idx) => {
                  const isSelected = sort === option.id;
                  const isLast = idx === SORT_OPTIONS.length - 1;
                  return (
                    <TouchableOpacity
                      key={option.id}
                      onPress={() => { setSort(option.id); setSortOpen(false); }}
                      accessibilityRole="button"
                      accessibilityLabel={option.label}
                      accessibilityState={{ selected: isSelected }}
                      style={[
                        styles.sortOption,
                        !isLast && styles.sortOptionDivider,
                        isSelected && styles.sortOptionSelected,
                      ]}
                    >
                      <Text style={[styles.sortOptionText, isSelected && styles.sortOptionTextSelected]}>
                        {option.label}
                      </Text>
                      {isSelected ? (
                        <Check size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </SurfaceCard>
            ) : null}

            {topic && mode === 'topic' ? (
              <TouchableOpacity
                style={styles.topicBack}
                onPress={() => setTopic(null)}
                accessibilityRole="button"
                accessibilityLabel="전체 주제로 돌아가기"
                testID="notes-topic-back"
              >
                <ArrowLeft size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
                <Text style={styles.topicBackText}>{topicLabel(topic)}</Text>
              </TouchableOpacity>
            ) : null}

            {error ? <AppButton testID="notes-retry" variant="secondary" label="답변노트 다시 불러오기" onPress={() => void load()} /> : null}
            {loading && !items.length ? (
              <View style={styles.loadingContainer}>
                <BrandLoader centered size="small" />
              </View>
            ) : null}

            {grouping ? (
              <View testID="notes-topic-folders" style={styles.folderList}>
                {topics.map(summary => {
                  const id = summary.topic;
                  return (
                    <Pressable
                      key={id}
                      style={({ pressed }) => [styles.folderPressable, { width: folderWidth }, pressed && styles.cardPressed]}
                      onPress={() => setTopic(id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${topicLabel(id)} 폴더, 답변 ${summary.answerCount}개`}
                      testID={'notes-topic-' + id}
                    >
                      <SurfaceCard style={styles.folderCard}>
                        <View style={styles.folderIconWrap}>
                          <Folder size={24} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />
                        </View>
                        <View style={styles.folderTextWrap}>
                          <Text style={styles.folderTitle}>{topicLabel(id)}</Text>
                          <Text style={styles.folderMeta}>답변 {summary.answerCount}</Text>
                        </View>
                      </SurfaceCard>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: family, index }) => {
          const isFirst = index === 0;
          const isLast = index === visibleFamilies.length - 1;
          const pendingCount = family.pendingSubmissions?.length ?? 0;
          const totalAnswers = family.answers.length + pendingCount;
          const hasUncoached = family.answers.some(a => !a.answer_version_id) || pendingCount > 0;
          const hasUnread = !hasUncoached && family.answers.some(a => !!a.answer_version_id && unreadIds.has(a.id));
          const statusSuffix = hasUncoached ? ', 코칭 미완료' : hasUnread ? ', 새 AI 코칭' : '';
          const handlePress = () => {
            if (family.answers.length === 0 && pendingCount > 0 && onOpenSubmission) {
              onOpenSubmission(family.pendingSubmissions![0].jobId);
              return;
            }
            openFamily(family);
          };
          const metaItems: (string | false)[] = [
            `답변 ${totalAnswers}`,
            `최근 ${family.latestAt.slice(5, 10).replace('-', '.')}`,
            family.readingCount + family.speakingCount > 0
              ? `읽기 ${family.readingCount} · 말하기 ${family.speakingCount}`
              : false,
          ];
          return (
            <Pressable
              style={({ pressed }) => [
                styles.noteRow,
                isFirst && styles.noteRowFirst,
                isLast && styles.noteRowLast,
                !isLast && styles.noteRowDivider,
                pressed && styles.cardPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${topicLabel(family.topic)}: ${family.titleKo}, 답변 ${totalAnswers}, 읽기 ${family.readingCount}, 말하기 ${family.speakingCount}${statusSuffix}. 유형 보기`}
              onPress={handlePress}
              testID={'notes-family-' + family.familyId}
            >
              <View style={styles.noteRowBody}>
                <View style={styles.noteTitleRow}>
                  <MetaTag label={topicLabel(family.topic)} tone="neutral" />
                  <Text style={styles.familyTitle} numberOfLines={fontScale >= 1.3 ? undefined : 1} ellipsizeMode="tail">
                    {family.titleKo}
                  </Text>
                  {hasUncoached ? <View testID={'notes-dot-uncoached-' + family.familyId} style={[styles.statusDot, styles.statusDotUncoached]} /> : null}
                  {hasUnread ? <View testID={'notes-dot-unread-' + family.familyId} style={[styles.statusDot, styles.statusDotUnread]} /> : null}
                </View>
                <MetaDotLine items={metaItems} style={styles.rowMeta} />
              </View>
              <ChevronRight size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
            </Pressable>
          );
        }}
        ListEmptyComponent={
          !loading && !error && (grouping ? topics.length === 0 : visibleFamilies.length === 0) ? (
            <SurfaceCard style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {families.length ? '검색 결과가 없어요.' : '첫 답변을 남겨 보세요.'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {families.length ? '다른 단어나 주제로 검색해 보세요.' : '말하기 탭에서 오늘의 질문에 답해보세요.'}
              </Text>
              {!families.length ? (
                <AppButton variant="primary" label="말하기로 이동" onPress={onGoHome} style={{ marginTop: spacing.sm }} />
              ) : null}
            </SurfaceCard>
          ) : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  header: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  titleSegmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...typography.pageTitle,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  headerRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  hiddenSortControls: {
    opacity: 0,
  },
  sortMenu: {
    overflow: 'hidden',
    paddingVertical: spacing.xs,
  },
  sortOption: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  sortOptionDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  sortOptionSelected: {
    backgroundColor: colors.brandPrimarySoft,
  },
  sortOptionText: {
    ...typography.label,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  sortOptionTextSelected: {
    color: colors.brandPrimary,
    fontWeight: '700',
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  toolbarStack: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  topicBack: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  topicBackText: {
    ...typography.label,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  searchBox: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minHeight: 44,
    gap: spacing.xs + 2,
  },
  searchStack: {
    flexGrow: 0,
    flexBasis: 'auto',
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
    minHeight: 40,
    paddingVertical: spacing.xs,
    textAlignVertical: 'center',
  },
  clearSearchBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingContainer: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  folderList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    gap: spacing.md,
    marginVertical: spacing.xs,
  },
  folderPressable: {
    minWidth: 0,
    borderRadius: radius.lg,
  },
  folderCard: {
    minHeight: 128,
    gap: spacing.md,
  },
  folderIconWrap: {
    width: 44,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.brandPrimarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderTextWrap: {
    minWidth: 0,
    gap: spacing.xs,
  },
  folderTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  folderMeta: {
    ...typography.caption,
    color: colors.textMuted,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgSurface,
    borderWidth: 0,
    minHeight: 62,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  noteRowFirst: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  noteRowLast: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  noteRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  cardPressed: {
    backgroundColor: colors.bgSurfaceSubtle,
  },
  noteRowBody: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  noteTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  familyTitle: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    flex: 1,
    minWidth: 0,
  },
  rowMeta: {
    ...typography.micro,
    fontWeight: '500',
    color: colors.textMuted,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    flexShrink: 0,
  },
  statusDotUncoached: {
    backgroundColor: colors.danger,
  },
  statusDotUnread: {
    backgroundColor: colors.success,
  },
  emptyCard: {
    alignItems: 'center',
    gap: spacing.xs,
    marginVertical: spacing.lg,
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptySubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
