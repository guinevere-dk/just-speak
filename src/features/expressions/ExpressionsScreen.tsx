import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { collectVocabulary, getAnswerItems, topicLabel, VocabularyItem } from '../../data/answerLearning';
import { IDatabase } from '../../data/databaseInterface';
import { ActionButton, Icon, Screen, ui } from '../../ui/primitives';
import { ChoiceRow } from '../../ui/ChoiceRow';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';

export function ExpressionsScreen({ db, userId, active, refresh, onSource }: {
  db: IDatabase; userId: string; active: boolean; refresh: number; onSource: (noteId: string, recordId: string) => void;
}) {
  const [items, setItems] = useState<VocabularyItem[]>([]), [search, setSearch] = useState(''), [topic, setTopic] = useState('all');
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
  const filtered = items.filter(item => (topic === 'all' || item.sources.some(s => s.topic === topic))
    && (!query || [item.expression, item.meaning, ...item.sources.flatMap(s => [s.example, s.question, topicLabel(s.topic)])].some(text => text.toLocaleLowerCase().includes(query))));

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
            <Text style={styles.subtitle}>내 답변에서 만난 표현을 모았어요.</Text>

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
                <TouchableOpacity onPress={() => setSearch('')} accessibilityLabel="검색어 지우기">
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
                  : '답변 피드백에서 추천된 유용한 표현이 여기에 차곡차곡 쌓여요.'}
              </Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <View style={styles.itemCard}>
            <View style={styles.itemMain}>
              <Text style={styles.expressionTitle}>{item.expression}</Text>
              <Text style={styles.expressionMeaning}>{item.meaning}</Text>
            </View>

            {item.sources.filter(s => topic === 'all' || s.topic === topic).map((source, i) => (
              <View key={source.recordId + ':' + i} style={styles.sourceBox}>
                {source.example ? (
                  <View style={styles.exampleCallout}>
                    <Text style={styles.exampleText}>"{source.example}"</Text>
                  </View>
                ) : null}
                <View style={styles.sourceMeta}>
                  <View style={styles.topicPill}>
                    <Text style={styles.topicPillText}>{topicLabel(source.topic)}</Text>
                  </View>
                  <Text style={styles.dateText}>
                    {source.date.slice(0, 10)}{source.mock ? ' · 예시 응답' : ''}
                  </Text>
                </View>
                <Text style={styles.questionPrompt} numberOfLines={2}>{source.question}</Text>
                <ActionButton
                  label="출처 답변 보기"
                  variant="quiet"
                  icon="arrow-up-right"
                  onPress={() => onSource(source.noteId, source.recordId)}
                  style={styles.sourceButton}
                />
              </View>
            ))}
          </View>
        )}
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
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    marginVertical: space.xs,
    gap: space.md,
  },
  itemMain: {
    gap: 4,
  },
  expressionTitle: {
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '700',
    color: colors.primary,
  },
  expressionMeaning: {
    ...type.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  sourceBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
  },
  exampleCallout: {
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
    paddingLeft: space.sm,
  },
  exampleText: {
    ...type.body,
    fontSize: 14,
    lineHeight: 22,
    fontStyle: 'italic',
    color: colors.ink,
  },
  sourceMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  topicPill: {
    backgroundColor: colors.soft,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  topicPillText: {
    ...type.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  dateText: {
    ...type.caption,
    color: colors.muted,
  },
  questionPrompt: {
    ...type.caption,
    color: colors.inkSubtle,
  },
  sourceButton: {
    alignSelf: 'flex-start',
    minHeight: 36,
    paddingHorizontal: 0,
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
