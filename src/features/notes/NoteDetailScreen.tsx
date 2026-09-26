import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, PanResponder, Text, TextInput, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerItem, addAnswerScript, getAnswerItems, getSelectedAnswerScript, selectAnswerScript, topicLabel } from '../../data/answerLearning';
import { AnswerVersion, AudioAsset } from '../../domain/types';
import { AnswerGenerationOutput } from '../../ai/contracts';
import { AudioService } from '../../services/audioService';
import { LeaveGuard, RegisterLeaveGuard } from '../../services/recordingDraft';
import { ActionButton, PageScroll, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { AudioPlayback } from '../../ui/AudioPlayback';
import { ChoiceRow } from '../../ui/ChoiceRow';
import { colors } from '../../ui/theme';
import { AnalysisContent, parseStored, RecommendedContent } from './FeedbackContent';
import { PracticeHistory } from './PracticeHistory';
import { AnswerPractice } from '../practice/AnswerPractice';

export function NoteDetailScreen({ db, userId, noteId, learningRecordId, contextIds, active, registerLeaveGuard, onBack, onAnswerChange, onDataChange }: {
  db: IDatabase; userId: string; noteId: string; learningRecordId?: string | null; contextIds?: string[];
  active: boolean; registerLeaveGuard: RegisterLeaveGuard; onBack: () => void;
  onAnswerChange: (noteId: string, recordId: string) => void; onDataChange: () => void;
}) {
  const [items, setItems] = useState<AnswerItem[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false);
  const [area, setArea] = useState<'feedback' | 'practice'>('feedback');
  const [script, setScript] = useState<AnswerVersion | null>(null), [versions, setVersions] = useState<AnswerVersion[]>([]);
  const [audio, setAudio] = useState<AudioAsset | null>(null), [refresh, setRefresh] = useState(0), [legacy, setLegacy] = useState(false);
  const [editing, setEditing] = useState(false), [text, setText] = useState(''), [saving, setSaving] = useState(false);
  const localGuard = useRef<LeaveGuard | null>(null), moving = useRef(false), savingRef = useRef(false);
  const registerPractice = useCallback<RegisterLeaveGuard>(guard => { localGuard.current = guard; }, []);
  const current = items.find(item => item.id === learningRecordId) || (!learningRecordId ? items.find(item => item.note_id === noteId) : null);
  const load = async () => {
    const rows = await getAnswerItems(db, userId); setItems(rows);
    const row = rows.find(item => item.id === learningRecordId) || (!learningRecordId ? rows.find(item => item.note_id === noteId) : null);
    setScript(row ? await getSelectedAnswerScript(db, row.id) : null);
    setAudio(row?.audio_asset_id ? await db.getFirstAsync<AudioAsset>('SELECT * FROM audio_assets WHERE id=?', [row.audio_asset_id]) : null);
    setVersions(row ? await db.getAllAsync<AnswerVersion>('SELECT v.* FROM submitted_answer_scripts s JOIN answer_versions v ON v.id=s.answer_version_id WHERE s.learning_record_id=? ORDER BY v.version_number', [row.id]) : []);
    setError(false);
  };
  useEffect(() => {
    setLoading(true); setLegacy(false); setEditing(false); setArea('feedback');
    void load().catch(() => setError(true)).finally(() => setLoading(false));
    return () => AudioService.stopPlayback();
  }, [db, noteId, learningRecordId]);
  useEffect(() => {
    if (!active) return;
    registerLeaveGuard(async () => !savingRef.current && (!localGuard.current || await localGuard.current()));
    return () => registerLeaveGuard(null);
  }, [active, registerLeaveGuard]);
  const move = async (action: () => void) => {
    if (moving.current || savingRef.current) return;
    moving.current = true;
    try { if (localGuard.current && !await localGuard.current()) return; AudioService.stopPlayback(); action(); }
    finally { moving.current = false; }
  };
  const context = contextIds?.length ? contextIds.map(id => items.find(item => item.id === id)).filter((item): item is AnswerItem => Boolean(item))
    : items.filter(item => item.topic === current?.topic);
  const position = context.findIndex(item => item.id === current?.id);
  const switchAnswer = (offset: number) => {
    const next = context[position + offset];
    if (next) void move(() => { setArea('feedback'); onAnswerChange(next.note_id, next.id); });
  };
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 28 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2,
    onPanResponderRelease: (_, gesture) => { if (Math.abs(gesture.dx) > 70) switchAnswer(gesture.dx < 0 ? 1 : -1); },
  });
  const select = async (id: string) => {
    if (!current || savingRef.current) return;
    savingRef.current = true; setSaving(true);
    try { await selectAnswerScript(db, current.id, id); await load(); setArea('practice'); }
    catch { Alert.alert('대본을 선택하지 못했어요', '다시 시도해 주세요.'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  const saveScript = async () => {
    if (!current || !text.trim() || savingRef.current) return;
    savingRef.current = true; setSaving(true);
    try { await addAnswerScript(db, current, text.trim()); setEditing(false); setText(''); await load(); }
    catch { Alert.alert('대본을 저장하지 못했어요', '다시 시도해 주세요.'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  if (loading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  if (error) return <Screen><ScreenHeader title="답변노트" onBack={onBack} /><Text style={ui.body}>답변을 불러오지 못했어요. 목록에서 다시 열어 주세요.</Text></Screen>;
  if (!current) return <Screen><ScreenHeader title="이전 질문노트" onBack={onBack} /><PageScroll><PracticeHistory db={db} noteId={noteId} active={active} legacy /></PageScroll></Screen>;
  const answer = parseStored<AnswerGenerationOutput>(current.answer_generation_json);
  return <Screen>
    <ScreenHeader title={topicLabel(current.topic)} onBack={onBack} disabled={saving} backLabel="답변노트 목록으로 돌아가기" />
    <View {...swipe.panHandlers} testID="answer-carousel" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
      <ActionButton label="이전" icon="chevron-left" variant="quiet" disabled={position <= 0 || saving} onPress={() => switchAnswer(-1)} />
      <Text style={ui.muted}>{position + 1} / {context.length}</Text>
      <ActionButton label="다음" icon="chevron-right" variant="quiet" disabled={position >= context.length - 1 || saving} onPress={() => switchAnswer(1)} />
    </View>
    <View style={{ paddingHorizontal: 16 }}><ChoiceRow label="학습 영역" value={area} options={[{ value: 'feedback', label: '피드백' }, { value: 'practice', label: '연습' }]}
      onChange={next => { if (next !== area) void move(() => setArea(next)); }} /></View>
    <PageScroll key={current.id + area}>
      <Text style={ui.heading}>{current.prompt_en}</Text>
      <Text style={[ui.muted, { marginVertical: 12 }]}>{current.created_at.slice(0, 10)} · 읽기 {current.reading_count}회 · 말하기 {current.speaking_count}회</Text>
      {area === 'feedback' ? <>
        <View style={ui.section}><Text style={ui.heading}>내가 말한 내용</Text><Text style={ui.body}>{current.transcript_raw}</Text>
          {audio ? <AudioPlayback asset={audio} active={active} /> : null}</View>
        <View style={ui.section}><Text style={ui.heading}>AI 피드백</Text><AnalysisContent analysis={parseStored(current.practice_analysis_json)} /></View>
        <View style={ui.section}><RecommendedContent answer={answer} /></View>
        {current.answer_version_id && versions.some(v => v.id === current.answer_version_id) ? <ActionButton label="이 답변으로 연습" icon="mic" busy={saving} onPress={() => void select(current.answer_version_id!)} /> : null}
        {script ? <Text style={ui.muted}>이 답변에 선택한 연습 대본이 있어요.</Text> : null}
        <View style={ui.section}><Text style={ui.heading}>연습 대본 선택</Text>
          {versions.map(v => <ActionButton key={v.id} label={v.version_number + '번째 대본' + (v.id === script?.id ? ' · 선택됨' : '')} variant="secondary" disabled={saving} onPress={() => void select(v.id)} />)}
          <ActionButton label={editing ? '작성 취소' : '내 대본 추가'} variant="quiet" onPress={() => setEditing(!editing)} disabled={saving} />
          {editing ? <><TextInput multiline value={text} onChangeText={setText} accessibilityLabel="새 연습 대본 내용" placeholder="연습할 영어 대본" placeholderTextColor={colors.muted}
            style={{ minHeight: 160, borderWidth: 1, borderColor: colors.line, padding: 16, borderRadius: 12, color: colors.ink, fontSize: 16, textAlignVertical: 'top' }} />
            <ActionButton label="대본 저장" onPress={() => void saveScript()} busy={saving} disabled={!text.trim()} /></> : null}
        </View>
      </> : <>
        {script ? <AnswerPractice key={current.id + ':' + script.id} db={db} recordId={current.id} script={script} active={active}
          registerLeaveGuard={registerPractice} onSaved={async () => { await load(); setRefresh(n => n + 1); onDataChange(); }} /> :
          <View style={ui.section}><Text style={ui.body}>피드백에서 연습할 답변을 선택해 주세요.</Text><ActionButton label="피드백 보기" onPress={() => setArea('feedback')} /></View>}
        <View style={ui.section}><PracticeHistory db={db} noteId={current.note_id} recordId={current.id} active={active} refresh={refresh} /></View>
        <ActionButton label={legacy ? '이전 질문노트 기록 접기' : '이전 질문노트 기록 보기'} variant="quiet" onPress={() => setLegacy(!legacy)} />
        {legacy ? <PracticeHistory db={db} noteId={current.note_id} active={active} legacy /> : null}
      </>}
    </PageScroll>
  </Screen>;
}
