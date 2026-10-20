import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { collectVocabulary, getAnswerItems, topicLabel, VocabularyItem, VocabularySource } from '../../data/answerLearning';
import { IDatabase } from '../../data/databaseInterface';
import { ActionButton, Icon, Screen, ui } from '../../ui/primitives';
import { ChoiceRow } from '../../ui/ChoiceRow';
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
  const gutter = layoutForWindow(useWindowDimensions().width).gutter;

  const load = async () => {
    setLoading(true);
    try {
      setItems(collectVocabulary(await getAnswerItems(db, userId)));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (active) void load(); }, [db, userId, active, refresh]);

  const query = search.trim().toLocaleLowerCase();
  const filtered = items.filter(item => {
    const sources=item.sources.filter(s=>topic==='all'||s.topic===topic);
    return sources.length>0&&(!query||[item.expression,item.meaning,...sources.flatMap(s=>[s.example,s.question,topicLabel(s.topic)])].some(text=>text.toLocaleLowerCase().includes(query)));
  });

  const availableTopics = [...new Set(items.flatMap(item => item.sources.map(s => s.topic)))];

  return (
    <Screen>
      <FlatList
        data={filtered}
        keyExtractor={item => item.key}
        refreshing={loading}
        onRefresh={() => void load()}
        contentContainerStyle={[styles.listContent, { paddingHorizontal: gutter }]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title}>단어장</Text>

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
              <ChoiceRow
                label="표현 주제"
                value={topic}
                onChange={setTopic}
                options={[
                  { value: 'all', label: '전체' },
                  ...availableTopics.map(id => ({ value: id, label: topicLabel(id) })),
                ]}
              />
            ) : null}

            {sourceError ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" testID="vocabulary-source-error" style={ui.body}>{sourceError}</Text> : null}
            {error ? <ActionButton label="단어장 다시 불러오기" onPress={() => void load()} /> : null}
          </View>
        }
        ListEmptyComponent={
          !loading && !error ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {items.length ? '검색 결과가 없어요.' : '저장된 표현이 아직 없어요.'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {items.length
                  ? '다른 검색어나 주제를 선택해 보세요.'
                  : '답변에 나온 표현이 여기에 모여요.'}
              </Text>
            </View>
          ) : null
        }
        extraData={expandedKey}
        renderItem={({ item }) => <VocabularyRow item={item} topic={topic} expanded={expandedKey === item.key}
          onToggle={() => setExpandedKey(previous => previous === item.key ? null : item.key)} onOpenSource={onOpenSource} />}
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
