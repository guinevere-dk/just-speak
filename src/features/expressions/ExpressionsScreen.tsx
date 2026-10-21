import React, { useEffect, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { collectVocabulary, getAnswerItems, topicLabel, VocabularyItem, VocabularySource } from '../../data/answerLearning';
import { IDatabase } from '../../data/databaseInterface';
import { ActionButton, Icon, Screen, ui } from '../../ui/primitives';
import { getVocabularyProgress, newVocabularyExposureId, pickVocabularyCard, saveVocabularyRating, shuffleVocabulary, VocabularyProgressMap, VocabularyRating } from '../../data/vocabularyStudy';
import { VocabularyCard, VocabularyCounts, VocabularyDirection } from './VocabularyCard';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';

export function VocabularyRow({ item, topic, expanded = false, onToggle, onOpenSource }: {
  item: VocabularyItem; topic: string; expanded?: boolean; onToggle?: () => void;
  onOpenSource?: (source: VocabularySource) => void;
}) {
  const sources = item.sources.filter(s => topic === 'all' || s.topic === topic);
  const example = sources.find(s => s.example)?.example;
  return <View style={styles.itemRow}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={item.expression + (expanded ? ' 접기' : ' 자세히 보기')}
      accessibilityState={{ expanded }} onPress={onToggle} testID="vocabulary-expand" style={styles.itemToggle}>
      <View style={{flex:1,minWidth:0}}>
      <Text style={styles.expressionLine} numberOfLines={expanded ? undefined : 1}>
        <Text style={styles.expressionTitle}>{item.expression}</Text> — {item.meaning}
      </Text>
      {!expanded && example ? <Text style={styles.exampleText} numberOfLines={1}>"{example}"</Text> : null}
      </View>
      <Icon name={expanded?'chevron-up':'chevron-down'} size={18} color={colors.muted}/>
    </TouchableOpacity>
    {expanded ? sources.map((source, index) => <View key={source.recordId + ':' + source.source_group + ':' + index} style={ui.section}>
      {source.example ? <Text style={styles.exampleText}>"{source.example}"</Text> : <Text style={styles.exampleText}>저장된 예문이 없어요.</Text>}
      <Text style={styles.exampleText}>{topicLabel(source.topic)} · {source.date.slice(0, 10)}{source.mock ? ' · 예시 데이터' : ''}</Text>
      <Text style={styles.exampleText}>{source.question}</Text>
      {onOpenSource ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="출처 답변 보기" style={styles.sourceLink} testID={'vocabulary-source-' + index} onPress={() => onOpenSource(source)}><Text style={[ui.muted,{color:colors.ink}]}>출처 답변</Text><Icon name="arrow-up-right" size={18}/></TouchableOpacity> : null}
    </View>) : null}
  </View>;
}

export function ExpressionsScreen({ db, userId, active, refresh, onOpenSource, sourceError }: {
  db: IDatabase; userId: string; active: boolean; refresh: number;
  onOpenSource?: (source: VocabularySource) => void; sourceError?: string | null;
}) {
  const [items, setItems] = useState<VocabularyItem[]>([]), [search, setSearch] = useState(''), [topic, setTopic] = useState('all');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [error, setError] = useState(false), [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<VocabularyProgressMap>({});
  const [mode, setMode] = useState<'list' | 'cards'>('list');
  const [direction, setDirection] = useState<VocabularyDirection>('english');
  const [mastered, setMastered] = useState(false), [cardKey, setCardKey] = useState<string | null>(null), [deal, setDeal] = useState(0);
  const [restoring, setRestoring] = useState<string | null>(null);
  const requests = useRef(0), scope = useRef({ db, userId, active });
  const owner = useRef<{ db: IDatabase; userId: string } | null>({ db, userId });
  const exposure = useRef({ signature: '', id: '' });
  const pendingRestore = useRef<{ key: string; id: string } | null>(null);
  scope.current = { db, userId, active };
  const gutter = layoutForWindow(useWindowDimensions().width).gutter;

  const load = async () => {
    const request = ++requests.current;
    setLoading(true);
    try {
      const [answers, savedProgress] = await Promise.all([getAnswerItems(db, userId), getVocabularyProgress(db, userId)]);
      if (request !== requests.current || scope.current.db !== db || scope.current.userId !== userId) return;
      owner.current = { db, userId };
      setItems(shuffleVocabulary(collectVocabulary(answers)));
      setProgress(savedProgress);
      setError(false);
    } catch {
      if (request === requests.current) setError(true);
    } finally {
      if (request === requests.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (active) void load();
    return () => { requests.current++; };
  }, [db, userId, active, refresh]);
  useEffect(() => {
    setSearch(''); setTopic('all'); setExpandedKey(null); setMastered(false); setCardKey(null);
    setRestoring(null); pendingRestore.current = null;
  }, [db, userId]);
  useEffect(() => { if (!active) setCardKey(null); }, [active]);

  const query = search.trim().toLocaleLowerCase();
  const ownedItems = owner.current?.db === db && owner.current.userId === userId ? items : [];
  const matching = ownedItems.filter(item => {
    const sources=item.sources.filter(s=>topic==='all'||s.topic===topic);
    return sources.length>0&&(!query||[item.expression,item.meaning,...sources.flatMap(s=>[s.example,s.exampleKo??'',s.question,topicLabel(s.topic)])].some(text=>text.toLocaleLowerCase().includes(query)));
  });
  const learning = matching.filter(item => !progress[item.key]?.mastered);
  const filtered = mastered ? matching.filter(item => progress[item.key]?.mastered) : learning;
  const current = matching.find(item => item.key === cardKey) ?? learning[0] ?? null;
  const signature = JSON.stringify([userId, topic, query, direction, mode, current?.key, deal, active]);
  if (exposure.current.signature !== signature) exposure.current = { signature, id: newVocabularyExposureId() };
  const exposureId = exposure.current.id;
  const rate = async (rating: VocabularyRating) => {
    if (!current) return;
    const saved = await saveVocabularyRating(db, userId, current.key, exposureId, rating);
    if (scope.current.db !== db || scope.current.userId !== userId) throw Error('VOCABULARY_SCOPE_CHANGED');
    if (scope.current.active && exposure.current.id === exposureId) setCardKey(current.key);
    setProgress(saved);
    // Keep the assessed card until the page turn chooses its successor.
    ratedProgress.current = saved;
  };
  const ratedProgress = useRef(progress);
  const next = () => {
    setCardKey(pickVocabularyCard(matching, ratedProgress.current, current?.key)?.key ?? null);
    setDeal(value => value + 1);
  };
  const showMastered = () => { setMastered(true); setMode('list'); };
  const restore = async (item: VocabularyItem) => {
    if (restoring) return;
    if (!pendingRestore.current || pendingRestore.current.key !== item.key) pendingRestore.current = { key: item.key, id: newVocabularyExposureId() };
    const pending = pendingRestore.current;
    setRestoring(item.key);
    try {
      const saved = await saveVocabularyRating(db, userId, item.key, pending.id, 'restart');
      if (scope.current.db === db && scope.current.userId === userId) { setProgress(saved); setError(false); pendingRestore.current = null; }
    } catch { if (scope.current.db === db && scope.current.userId === userId) setError(true); }
    finally { if (scope.current.db === db && scope.current.userId === userId) setRestoring(null); }
  };

  const availableTopics = [...new Set(ownedItems.flatMap(item => item.sources.map(s => s.topic)))];
  const masteredCount = ownedItems.filter(item => progress[item.key]?.mastered).length;

  return (
    <Screen>
      <FlatList
        data={mode === 'list' ? filtered : []}
        keyExtractor={item => item.key}
        refreshing={loading}
        onRefresh={() => void load()}
        contentContainerStyle={[styles.listContent, { paddingHorizontal: gutter }]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>단어장</Text>
              <View style={styles.segment}>
                {(['list','cards'] as const).map(value => <TouchableOpacity key={value} accessibilityRole="tab"
                  accessibilityState={{ selected: mode === value }} accessibilityLabel={value === 'list' ? '목록' : '단어카드'}
                  testID={'vocabulary-mode-' + value} onPress={() => { setMode(value); if (value === 'cards') { setMastered(false); setCardKey(null); } }}
                  style={[styles.segmentButton, mode === value && styles.segmentSelected]}>
                  <Icon name={value === 'list' ? 'list' : 'layers'} size={16} color={mode === value ? colors.ink : colors.muted} />
                  <Text style={[styles.segmentText, mode === value && styles.selectedText]}>{value === 'list' ? '목록' : '카드'}</Text>
                </TouchableOpacity>)}
              </View>
            </View>

            <View style={styles.searchBox}>
              <Icon name="search" size={18} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                accessibilityLabel="단어장 검색"
                placeholder="표현, 뜻, 예문 검색"
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
              />
              {search ? (
                <TouchableOpacity onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel="검색어 지우기" style={ui.iconButton}>
                  <Icon name="x" size={18} color={colors.muted} />
                </TouchableOpacity>
              ) : null}
            </View>

            {availableTopics.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="표현 주제" testID="vocabulary-topic-scroll"
                contentContainerStyle={styles.topics} keyboardShouldPersistTaps="handled">
                {[
                  { value: 'all', label: '전체' },
                  ...availableTopics.map(id => ({ value: id, label: topicLabel(id) })),
                ].map(option => <TouchableOpacity key={option.value} accessibilityRole="tab" accessibilityLabel={option.label}
                  accessibilityState={{ selected: topic === option.value }} onPress={() => { setTopic(option.value); setCardKey(null); }}
                  style={[styles.topicButton, topic === option.value && styles.topicSelected]}>
                  <Text style={[styles.topicText, topic === option.value && styles.topicSelectedText]}>{option.label}</Text>
                </TouchableOpacity>)}
              </ScrollView>
            ) : null}

            <View style={styles.libraryRow}>
              <Text style={styles.libraryText}>{mastered ? `외운 표현 ${filtered.length}개` : `공부할 표현 ${learning.length}개`}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={mastered ? '공부할 표현 보기' : '외운 표현 보기'}
                onPress={() => { setMastered(value => !value); setMode('list'); }} style={styles.libraryLink} testID="vocabulary-mastered-toggle">
                <Text style={styles.libraryLinkText}>{mastered ? '공부할 표현' : `외운 표현 ${masteredCount}`}</Text>
                <Icon name="chevron-right" size={14} />
              </TouchableOpacity>
            </View>
            {mode === 'cards' && active && ownedItems.length > 0 && (matching.length > 0 || (!query && topic === 'all')) ? <>
              <View style={styles.directionRow}>
                {(['english','korean'] as const).map(value => <TouchableOpacity key={value} accessibilityRole="tab"
                  accessibilityLabel={value === 'english' ? '영어 먼저' : '한글 먼저'} accessibilityState={{ selected: direction === value }}
                  testID={'vocabulary-direction-' + value} style={[styles.directionButton, direction === value && styles.segmentSelected]}
                  onPress={() => setDirection(value)}><Text style={[styles.segmentText, direction === value && styles.selectedText]}>
                    {value === 'english' ? '영어 먼저' : '한글 먼저'}</Text></TouchableOpacity>)}
              </View>
              <VocabularyCard key={JSON.stringify([userId,topic,query,direction,active])} item={current} progress={current ? progress[current.key] : undefined}
                topic={topic} direction={direction} exposureId={exposureId} onRate={rate} onNext={next} onShowMastered={showMastered} />
            </> : null}

            {sourceError ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" testID="vocabulary-source-error" style={ui.body}>{sourceError}</Text> : null}
            {error ? <ActionButton label="단어장 다시 불러오기" onPress={() => void load()} /> : null}
          </View>
        }
        ListEmptyComponent={
          !loading && !error && (mode === 'list' || matching.length === 0) ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {mastered ? '외운 표현이 아직 없어요.' : !ownedItems.length ? '저장된 표현이 아직 없어요.' : matching.length && !learning.length ? '모두 외웠어요.' : '검색 결과가 없어요.'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {ownedItems.length
                  ? '다른 검색어나 주제를 선택해 보세요.'
                  : '답변에 나온 표현이 여기에 모여요.'}
              </Text>
            </View>
          ) : null
        }
        extraData={[expandedKey, progress, mastered]}
        renderItem={({ item }) => <View>
          <VocabularyRow item={item} topic={topic} expanded={expandedKey === item.key}
            onToggle={() => setExpandedKey(previous => previous === item.key ? null : item.key)} onOpenSource={onOpenSource} />
          {progress[item.key] ? <View style={styles.rowProgress}><VocabularyCounts progress={progress[item.key]} /></View> : null}
          {mastered ? <ActionButton label="다시 공부하기" testID="vocabulary-restart" variant="quiet" busy={restoring === item.key}
            disabled={restoring !== null} onPress={() => void restore(item)} /> : null}
        </View>}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  segment: { flexDirection: 'row', backgroundColor: colors.soft, padding: 3, borderRadius: radius.md },
  segmentButton: { minHeight: 40, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.sm },
  segmentSelected: { backgroundColor: colors.surface },
  segmentText: { ...type.small, color: colors.muted }, selectedText: { color: colors.ink, fontWeight: '600' },
  topics: { flexDirection: 'row', gap: space.sm, paddingVertical: space.sm, paddingRight: space.xl },
  topicButton: { minHeight: 44, paddingHorizontal: space.lg, paddingVertical: 9, justifyContent: 'center', borderRadius: radius.full,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  topicSelected: { backgroundColor: '#E8F3EE', borderColor: '#197354' },
  topicText: { ...type.small, color: colors.muted }, topicSelectedText: { color: '#17674D', fontWeight: '700' },
  libraryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  libraryText: { ...type.caption }, libraryLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2 },
  libraryLinkText: { ...type.caption, color: colors.inkSubtle },
  directionRow: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: colors.soft, borderRadius: radius.md, padding: 3 },
  directionButton: { minHeight: 44, paddingHorizontal: space.lg, justifyContent: 'center', borderRadius: radius.sm },
  rowProgress: { paddingVertical: space.sm },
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
  },
  subtitle: {
    ...type.small,
    color: colors.muted,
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
  itemRow: {
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    gap: 2,
  },
  itemToggle: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  sourceLink: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start' },
  expressionLine: {
    ...type.body,
    color: colors.ink,
  },
  expressionTitle: {
    fontWeight: '700',
  },
  exampleText: {
    ...type.small,
    color: colors.muted,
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
});
