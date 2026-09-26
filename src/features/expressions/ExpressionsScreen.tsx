import React, { useEffect, useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import { collectVocabulary, getAnswerItems, topicLabel, VocabularyItem } from '../../data/answerLearning';
import { IDatabase } from '../../data/databaseInterface';
import { ActionButton, Screen, ui } from '../../ui/primitives';
import { ChoiceRow } from '../../ui/ChoiceRow';
import { colors } from '../../ui/theme';

export function ExpressionsScreen({ db, userId, active, refresh, onSource }: {
  db: IDatabase; userId: string; active: boolean; refresh: number; onSource: (noteId: string, recordId: string) => void;
}) {
  const [items, setItems] = useState<VocabularyItem[]>([]), [search, setSearch] = useState(''), [topic, setTopic] = useState('all');
  const [error, setError] = useState(false), [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try { setItems(collectVocabulary(await getAnswerItems(db, userId))); setError(false); }
    catch { setError(true); } finally { setLoading(false); }
  };
  useEffect(() => { if (active) void load(); }, [db, userId, active, refresh]);
  const query = search.trim().toLocaleLowerCase();
  const filtered = items.filter(item => (topic === 'all' || item.sources.some(s => s.topic === topic))
    && (!query || [item.expression, item.meaning, ...item.sources.flatMap(s => [s.example, s.question, topicLabel(s.topic)])].some(text => text.toLocaleLowerCase().includes(query))));
  return <Screen><FlatList data={filtered} keyExtractor={item => item.key} refreshing={loading} onRefresh={() => void load()}
    contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled"
    ListHeaderComponent={<View style={{ gap: 12 }}>
      <Text style={[ui.heading, { fontSize: 24 }]}>단어장</Text><Text style={ui.muted}>내 답변에서 만난 표현을 모았어요.</Text>
      <TextInput value={search} onChangeText={setSearch} accessibilityLabel="단어장 검색" placeholder="표현, 뜻, 예문 검색" placeholderTextColor={colors.muted}
        style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, minHeight: 52, color: colors.ink, fontSize: 16 }} />
      <ChoiceRow label="표현 주제" value={topic} onChange={setTopic} options={[{ value: 'all', label: '전체' }, ...[...new Set(items.flatMap(item => item.sources.map(s => s.topic)))].map(id => ({ value: id, label: topicLabel(id) }))]} />
      {error ? <ActionButton label="단어장 다시 불러오기" onPress={() => void load()} /> : null}
    </View>}
    ListEmptyComponent={!loading && !error ? <Text style={ui.muted}>{items.length ? '검색 결과가 없어요.' : '답변에 저장된 유용한 표현이 여기에 쌓여요.'}</Text> : null}
    renderItem={({ item }) => <View style={[ui.section, { backgroundColor: colors.surface, padding: 16, borderRadius: 12, marginVertical: 8 }]}>
      <Text style={ui.heading}>{item.expression}</Text><Text style={ui.body}>{item.meaning}</Text>
      {item.sources.filter(s => topic === 'all' || s.topic === topic).map((source, i) => <View key={source.recordId + ':' + i} style={{ gap: 8, marginTop: 8 }}>
        {source.example ? <Text style={ui.body}>{source.example}</Text> : null}
        <Text style={ui.muted}>{topicLabel(source.topic)} · {source.date.slice(0, 10)}{source.mock ? ' · 예시 응답' : ''}</Text>
        <Text style={ui.muted}>{source.question}</Text>
        <ActionButton label="출처 답변 보기" variant="quiet" icon="arrow-up-right" onPress={() => onSource(source.noteId, source.recordId)} />
      </View>)}
    </View>} /></Screen>;
}
