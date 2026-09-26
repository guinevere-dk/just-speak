import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerItem, AnswerSort, filterAnswers, getAnswerItems, topicLabel } from '../../data/answerLearning';
import { ActionButton, Icon, Screen, ui } from '../../ui/primitives';
import { ChoiceRow } from '../../ui/ChoiceRow';
import { colors, layoutForWindow } from '../../ui/theme';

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
  return <Screen>
    <FlatList data={grouping ? [] : filtered} keyExtractor={item => item.id}
      contentContainerStyle={{ padding: gutter, paddingBottom: 32 }} keyboardShouldPersistTaps="handled"
      onRefresh={() => void load()} refreshing={loading}
      ListHeaderComponent={<View style={{ gap: 12 }}>
        <Text style={[ui.heading, { fontSize: 24 }]}>답변노트</Text>
        <TextInput value={search} onChangeText={setSearch} accessibilityLabel="답변노트 검색" placeholder="질문, 주제, 말한 내용 검색"
          placeholderTextColor={colors.muted} style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, minHeight: 52, color: colors.ink, fontSize: 16 }} />
        <ChoiceRow label="답변 보기" value={mode} options={[{ value: 'recent', label: '최근' }, { value: 'topic', label: '주제별' }]}
          onChange={value => { setMode(value); setTopic(null); }} />
        <ChoiceRow label="답변 정렬" value={sort} options={[{ value: 'recent', label: '최근 답변순' }, { value: 'least', label: '연습 적은 순' }, { value: 'most', label: '연습 많은 순' }]} onChange={setSort} />
        {topic && mode === 'topic' ? <ActionButton label={topicLabel(topic) + ' · 전체 주제 보기'} variant="quiet" icon="arrow-left" onPress={() => setTopic(null)} /> : null}
        {error ? <ActionButton label="답변노트 다시 불러오기" onPress={() => void load()} /> : null}
        {loading && !items.length ? <ActivityIndicator color={colors.primary} /> : null}
        {grouping ? groups.map(id => {
          const answers = filtered.filter(item => item.topic === id);
          const count = answers.reduce((total, item) => total + item.reading_count + item.speaking_count, 0);
          return <TouchableOpacity key={id} style={ui.section} onPress={() => setTopic(id)} accessibilityRole="button" accessibilityLabel={topicLabel(id) + ' 답변 보기'}>
            <Icon name="folder" color={colors.primary} /><Text style={ui.heading}>{topicLabel(id)}</Text><Text style={ui.muted}>답변 {answers.length}개 · 연습 {count}회</Text>
          </TouchableOpacity>;
        }) : null}
      </View>}
      renderItem={({ item }) => <TouchableOpacity style={ui.section} accessibilityRole="button" accessibilityLabel={item.title_ko + ' 답변 보기'}
        onPress={() => onSelectNote(item.note_id, item.id, filtered.map(answer => answer.id))}>
        <Text style={ui.muted}>{topicLabel(item.topic)} · {item.created_at.slice(0, 10)}</Text><Text style={ui.heading}>{item.prompt_en}</Text>
        <Text style={ui.body} numberOfLines={2}>{item.transcript_raw}</Text>
        <Text style={ui.muted}>읽기 {item.reading_count}회 · 말하기 {item.speaking_count}회</Text>
      </TouchableOpacity>}
      ListEmptyComponent={!grouping && !loading && !error ? <View style={ui.section}><Text style={ui.body}>{items.length ? '검색 결과가 없어요.' : '첫 답변을 남겨 보세요.'}</Text><ActionButton label="말하기로 이동" onPress={onGoHome} /></View> : null}
      ListFooterComponent={<>{legacy.filter(n => !search || n.title_ko.includes(search)).map(n => <TouchableOpacity key={n.id} style={ui.section} accessibilityRole="button"
        onPress={() => onSelectNote(n.id, null)}><Text style={ui.heading}>{n.title_ko}</Text><Text style={ui.muted}>이전 질문노트 · 대본과 기록 보기</Text></TouchableOpacity>)}</>}
    />
  </Screen>;
}
