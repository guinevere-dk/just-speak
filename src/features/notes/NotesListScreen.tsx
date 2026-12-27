import type {SubmissionSummary} from '../../services/submissionJournal';
import { getVaultLearning } from '../../accounts/learningAccess';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import type {RegisterLeaveGuard} from '../../services/recordingDraft';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerItem, AnswerSort, getAnswerItems, topicLabel } from '../../data/answerLearning';
import { AnswerFamilyGroup, LegacyFamilyNote, answerFamilySelection, browseAnswerFamilies, groupAnswerFamilies, mergePendingSubmissions, topicSummaries } from '../../data/answerFamilyGroups';
import { getUnreadCoachedRecordIds } from '../../data/noteIndicators';
import type { AccountExperienceHandle } from '../../accounts/accountExperience';
import { ActionButton, Icon, Screen } from '../../ui/primitives';
import { CramBoostGuideScreen } from '../guide/CramBoostGuideScreen';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';

const SORT_OPTIONS: { id: AnswerSort; label: string; short: string }[] = [
  { id: 'recent', label: '최근 답변순', short: '최근순' },
  { id: 'least', label: '연습 적은 순', short: '연습 적은순' },
  { id: 'most', label: '연습 많은 순', short: '연습 많은순' },
];

export function NotesListScreen({ db, userId, active, refresh, onSelectNote, onGoHome, registerBackHandler, storedSubmissions=[], onOpenSubmission, onSavedVocabularyChange, isAdmin = false, accountExperience, accountOwnerKey, onOpenStore, openCramRequest = 0, onPracticeQuestion }: {
  db: IDatabase; userId: string; active: boolean; refresh: number;
  storedSubmissions?:SubmissionSummary[];onOpenSubmission?:(job:string)=>void;
  onSelectNote: (noteId: string, recordId: string | null, contextIds?: string[]) => void; onGoHome: () => void; registerBackHandler?: RegisterLeaveGuard;
  onSavedVocabularyChange?: () => void; isAdmin?: boolean;
  accountExperience?: AccountExperienceHandle; accountOwnerKey?: string | null; onOpenStore?: () => void;
  openCramRequest?: number; onPracticeQuestion?: (familyId: string, variantId: string) => void;
}) {
  const [items, setItems] = useState<AnswerItem[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [sortOpen, setSortOpen] = useState(false);
  const [mode, setMode] = useState<'recent' | 'topic'>('recent');
  const [sort, setSort] = useState<AnswerSort>('recent');
  const [topic, setTopic] = useState<string | null>(null);
  const [legacy, setLegacy] = useState<LegacyFamilyNote[]>([]);
  const [unreadIds, setUnreadIds] = useState<Set<string>>(() => new Set());
  const [section, setSection] = useState<'answers' | 'cram'>(openCramRequest > 0 ? 'cram' : 'answers');
  const lastCramReq = useRef(openCramRequest);
  if (openCramRequest > 0 && openCramRequest !== lastCramReq.current) {
    lastCramReq.current = openCramRequest;
    if (section !== 'cram') setSection('cram');
  }
  const {width,fontScale}=useWindowDimensions();
  const layout=layoutForWindow(width,fontScale);
  const gutter=layout.gutter;
  const folderColumns=layout.wide&&!layout.stack?3:2;
  const folderWidth=(Math.min(width,layout.readingMax)-2*gutter-space.md*(folderColumns-1))/folderColumns;

  const load = async () => {
    setLoading(true);
    try {
      setItems(await getAnswerItems(db, userId));
      setLegacy(getVaultLearning(db,userId)?await getVaultLearning(db,userId)!.getLegacyNotes():await db.getAllAsync<LegacyFamilyNote>(`SELECT n.id,n.family_id,n.updated_at,f.topic,f.title_ko FROM user_question_notes n JOIN question_families f ON f.id=n.family_id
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
  useEffect(()=>{
    if(!active||!registerBackHandler)return;
    registerBackHandler(async()=>{
      if(section==='cram'){setSection('answers');return true;}
      if(sortOpen){setSortOpen(false);return true;}
      if(search.trim()){setSearch('');return true;}
      if(mode==='topic'&&topic){setTopic(null);return true;}
      return false;
    });
    return()=>registerBackHandler(null);
  },[active,registerBackHandler,section,sortOpen,search,mode,topic]);
  const openFamily = (family: AnswerFamilyGroup) => {
    const selected=answerFamilySelection(family,search);
    onSelectNote(selected.noteId,selected.recordId,selected.contextIds);
  };

  const headerTopRow = (
    <View style={[styles.topRow,layout.stack&&{flexWrap:'wrap',gap:space.xs}]}>
      <View style={styles.titleSegmentRow}>
        <Text style={styles.title}>답변노트</Text>
        <View style={styles.sectionPills}>
          <TouchableOpacity
            testID="notes-section-answers"
            accessibilityRole="tab"
            accessibilityState={{ selected: section === 'answers' }}
            onPress={() => setSection('answers')}
            style={[styles.sectionPill, section === 'answers' && styles.sectionPillActive]}
          >
            <Text style={[styles.sectionPillText, section === 'answers' && styles.sectionPillTextActive]}>내 답변</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="notes-section-cram"
            accessibilityRole="tab"
            accessibilityState={{ selected: section === 'cram' }}
            onPress={() => setSection('cram')}
            style={[styles.sectionPill, section === 'cram' && styles.sectionPillActive]}
          >
            <Text style={[styles.sectionPillText, section === 'cram' && styles.sectionPillTextActive]}>벼락치기</Text>
          </TouchableOpacity>
        </View>
      </View>
      <View
        style={[styles.headerRightControls, (grouping || section === 'cram') && styles.hiddenSortControls]}
        pointerEvents={(grouping || section === 'cram') ? 'none' : 'auto'}
        accessibilityElementsHidden={grouping || section === 'cram'}
        importantForAccessibility={(grouping || section === 'cram') ? 'no-hide-descendants' : 'auto'}
      >
        <TouchableOpacity
          style={styles.sortToggle}
          disabled={grouping || section === 'cram'}
          onPress={() => setSortOpen(open => !open)}
          accessibilityRole="button"
          accessibilityLabel={`정렬 방식: ${currentSortConfig.label}. 정렬 메뉴 ${sortOpen ? '닫기' : '열기'}`}
          testID="notes-sort-toggle"
        >
          <Icon name="sliders" size={13} color={colors.ink} />
          <Text style={styles.sortToggleText}>{sort === 'recent' ? '정렬' : currentSortConfig.short}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  if (section === 'cram') {
    return (
      <Screen>
        <View style={{ paddingHorizontal: gutter, paddingTop: space.sm }}>
          {headerTopRow}
        </View>
        <CramBoostGuideScreen db={db} userId={userId} active={active} isAdmin={isAdmin} accountExperience={accountExperience} accountOwnerKey={accountOwnerKey} onOpenStore={onOpenStore} onSavedChange={onSavedVocabularyChange} onPracticeQuestion={onPracticeQuestion} />
      </Screen>
    );
  }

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
              <View style={styles.modeSegment}>
                <View pointerEvents="none" style={[styles.controlBackground, styles.modeBackground]} />
                <TouchableOpacity
                  style={[styles.modeBtn, mode === 'recent' && styles.modeBtnActive]}
                  hitSlop={{top:7,bottom:7}}
                  onPress={() => { setMode('recent'); setTopic(null); setSortOpen(false); }}
                  accessibilityRole="button"
                  accessibilityLabel="최근순 답변 보기"
                  accessibilityState={{selected:mode==='recent'}}
                  testID="notes-mode-recent"
                >
                  <Text style={[styles.modeBtnText, mode === 'recent' && styles.modeBtnTextActive]}>최근</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeBtn, mode === 'topic' && styles.modeBtnActive]}
                  hitSlop={{top:7,bottom:7}}
                  onPress={() => { setMode('topic'); setTopic(null); setSortOpen(false); }}
                  accessibilityRole="button"
                  accessibilityLabel="주제별 답변 보기"
                  accessibilityState={{selected:mode==='topic'}}
                  testID="notes-mode-topic"
                >
                  <Text style={[styles.modeBtnText, mode === 'topic' && styles.modeBtnTextActive]}>주제별</Text>
                </TouchableOpacity>
              </View>
              <View testID="notes-search" style={[styles.searchBox, fontScale >= 1.3 && styles.searchStack]}>
                <View pointerEvents="none" style={[styles.controlBackground, styles.searchBackground]} />
                <Icon name="search" size={16} color={colors.muted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  accessibilityLabel="답변노트 검색"
                  placeholder="답변 검색"
                  placeholderTextColor={colors.muted}
                  style={styles.searchInput}
                  hitSlop={{top:4,bottom:4}}
                />
                {search ? (
                  <TouchableOpacity onPress={() => setSearch('')} accessibilityLabel="검색어 지우기" accessibilityRole="button" testID="notes-search-clear" style={styles.clearSearchBtn} hitSlop={{top:4,bottom:4}}>
                    <Icon name="x" size={14} color={colors.muted} />
                  </TouchableOpacity>
                ) : null}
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

            {topic && mode === 'topic' ? (
              <TouchableOpacity style={styles.topicBack} onPress={() => setTopic(null)}
                accessibilityRole="button" accessibilityLabel="전체 주제로 돌아가기" testID="notes-topic-back">
                <Icon name="arrow-left" size={16} color={colors.ink} />
                <Text style={styles.topicBackText}>{topicLabel(topic)}</Text>
              </TouchableOpacity>
            ) : null}

            {error ? <ActionButton testID="notes-retry" label="답변노트 다시 불러오기" onPress={() => void load()} /> : null}
            {loading && !items.length ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : null}

            {grouping ? (
              <View testID="notes-topic-folders" style={styles.folderList}>
                {topics.map(summary => {
                  const id = summary.topic;
                  return (
                    <Pressable
                      key={id}
                      style={({ pressed }) => [styles.folderCard, { width: folderWidth }, pressed && styles.cardPressed]}
                      onPress={() => setTopic(id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${topicLabel(id)} 폴더, 답변 ${summary.answerCount}개`}
                      testID={'notes-topic-' + id}
                    >
                      <View style={styles.folderIconWrap}><Icon name="folder" color={colors.ink} size={28}/></View>
                      <View style={styles.folderTextWrap}>
                        <Text style={styles.folderTitle}>{topicLabel(id)}</Text>
                        <Text style={styles.folderMeta}>답변 {summary.answerCount}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: family }) => {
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
          return (
            <Pressable
              style={({ pressed }) => [styles.noteCard, pressed && styles.cardPressed]}
              accessibilityRole="button"
              accessibilityLabel={`${topicLabel(family.topic)}: ${family.titleKo}, 답변 ${totalAnswers}, 읽기 ${family.readingCount}, 말하기 ${family.speakingCount}${statusSuffix}. 유형 보기`}
              onPress={handlePress}
              testID={'notes-family-' + family.familyId}
            >
              <View style={styles.noteCardBody}>
                <View style={styles.noteTitleRow}>
                  <View style={styles.topicBadge}><Text style={styles.topicBadgeText}>{topicLabel(family.topic)}</Text></View>
                  <Text style={styles.familyTitle} numberOfLines={fontScale>=1.3?undefined:1} ellipsizeMode="tail">{family.titleKo}</Text>
                  {hasUncoached ? <View testID={'notes-dot-uncoached-' + family.familyId} style={[styles.statusDot, styles.statusDotUncoached]} /> : null}
                  {hasUnread ? <View testID={'notes-dot-unread-' + family.familyId} style={[styles.statusDot, styles.statusDotUnread]} /> : null}
                  <Text style={styles.answerCount}>답변 {totalAnswers}</Text>
                </View>
                <View style={styles.cardMetaRow}>
                  <Text style={styles.dateText}>최근 {family.latestAt.slice(5,10).replace('-','.')}</Text>
                  {family.readingCount + family.speakingCount > 0 ? (
                    <View style={styles.practiceBadge}>
                      <Text style={styles.practiceCountText}>읽기 {family.readingCount} · 말하기 {family.speakingCount}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <Icon name="chevron-right" size={18} color={colors.muted} />
            </Pressable>
          );
        }}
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
  titleSegmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    flex: 1,
    minWidth: 0,
  },
  sectionPills: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.soft,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
  },
  sectionPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  sectionPillActive: {
    backgroundColor: colors.primary,
  },
  sectionPillText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.muted,
  },
  sectionPillTextActive: {
    color: colors.surface,
    fontWeight: '700',
  },
  title: {
    flexShrink:1,
    ...type.title,
    fontSize: 22,
    color: colors.ink,
  },
  headerRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  hiddenSortControls: { opacity: 0 },
  sortToggle: {
    minWidth:48,
    justifyContent:'center',
    minHeight:48,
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
    minHeight: 48,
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
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: space.sm,
    marginVertical: 2,
  },
  toolbarStack: { flexDirection: 'column' },
  topicBack: { minHeight:48, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs },
  topicBackText: { ...type.small, color: colors.ink, fontWeight: '700' },
  modeSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexShrink: 0,
    minHeight: 48,
    paddingHorizontal: space.xs,
    paddingVertical: 7,
  },
  // Inset the visible boxes while their parents retain 48dp touch areas.
  controlBackground: { position:'absolute',left:0,right:0,top:space.xs,bottom:space.xs,borderWidth:1,borderColor:colors.line },
  modeBackground: { backgroundColor:colors.soft,borderRadius:radius.full },
  searchBackground: { backgroundColor:colors.surface,borderRadius:radius.md },
  modeBtn: {
    minWidth: 48,
    minHeight: 34,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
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
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.sm + 1,
    paddingRight: space.xs + 1,
    paddingVertical: space.xs,
    minHeight: 48,
    gap: space.xs,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: colors.ink,
    fontSize: 14,
    lineHeight: 20,
    minHeight: 40,
    paddingVertical: space.xs,
    textAlignVertical: 'center',
  },
  searchStack: { flexGrow: 0, flexBasis: 'auto' },
  clearSearchBtn: {
    minWidth:48,minHeight:40,alignItems:'center',justifyContent:'center',
  },
  loadingContainer: {
    paddingVertical: space.xl,
    alignItems: 'center',
  },
  folderList: {
    flexDirection:'row',
    flexWrap:'wrap',
    alignItems:'stretch',
    gap:space.md,
    marginVertical:space.sm,
  },
  folderCard: {
    minWidth:0,
    minHeight:136,
    backgroundColor:colors.surface,
    borderWidth:1,
    borderColor:colors.line,
    borderRadius:radius.lg,
    padding:space.lg,
    gap:space.md,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  folderIconWrap: {
    width:48,
    height:42,
    borderRadius:radius.sm,
    backgroundColor:colors.soft,
    alignItems:'center',
    justifyContent:'center',
  },
  folderTextWrap: {minWidth:0,gap:space.xs},
  folderTitle: {...type.subheading,color:colors.ink,flexShrink:1},
  folderMeta: {
    ...type.small,
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor:colors.surface,
    borderRadius:radius.md,
    borderWidth:1,
    borderColor:colors.line,
    minHeight:76,
    padding:space.md,
    marginVertical:3,
    gap:space.sm,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardPressed: {
    backgroundColor: colors.surfaceSubtle,
  },
  noteCardBody: {
    flex: 1,
    minWidth: 0,
    gap: space.sm,
  },
  noteTitleRow:{flexDirection:'row',alignItems:'center',gap:space.sm},
  familyTitle:{...type.subheading,color:colors.ink,fontSize:15,flex:1,minWidth:0},
  answerCount:{...type.caption,color:colors.ink,fontWeight:'600',flexShrink:0},
  statusDot:{width:8,height:8,borderRadius:4,flexShrink:0},
  statusDotUncoached:{backgroundColor:colors.danger},
  statusDotUnread:{backgroundColor:colors.success},
  cardMetaRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:space.sm},
  topicBadge:{backgroundColor:colors.soft,paddingHorizontal:6,paddingVertical:2,borderRadius:radius.sm,flexShrink:0},
  topicBadgeText:{...type.caption,color:colors.ink,fontWeight:'600'},
  dateText:{...type.caption,color:colors.muted},
  practiceBadge:{backgroundColor:colors.soft,paddingHorizontal:8,paddingVertical:2,borderRadius:radius.full},
  practiceCountText:{...type.caption,fontSize:12,color:colors.inkSubtle,fontWeight:'600'},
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
