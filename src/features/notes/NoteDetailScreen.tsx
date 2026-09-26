import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, PanResponder, StyleSheet, Text, TextInput, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerItem, addAnswerScript, getAnswerItems, getSelectedAnswerScript, selectAnswerScript, topicLabel } from '../../data/answerLearning';
import { AnswerVersion, AudioAsset } from '../../domain/types';
import { AnswerGenerationOutput } from '../../ai/contracts';
import { AudioService } from '../../services/audioService';
import { LeaveGuard, RegisterLeaveGuard } from '../../services/recordingDraft';
import { ActionButton, PageScroll, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { AudioPlayback } from '../../ui/AudioPlayback';
import { ChoiceRow } from '../../ui/ChoiceRow';
import { colors, radius, space, type } from '../../ui/theme';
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

  if (loading) return <Screen><View style={styles.centerContainer}><ActivityIndicator color={colors.primary} /></View></Screen>;
  if (error) return <Screen><ScreenHeader title="답변노트" onBack={onBack} /><View style={styles.errorContainer}><Text style={ui.body}>답변을 불러오지 못했어요. 목록에서 다시 열어 주세요.</Text></View></Screen>;
  if (!current) return <Screen><ScreenHeader title="이전 질문노트" onBack={onBack} /><PageScroll><PracticeHistory db={db} noteId={noteId} active={active} legacy /></PageScroll></Screen>;

  const answer = parseStored<AnswerGenerationOutput>(current.answer_generation_json);

  return (
    <Screen>
      <ScreenHeader title={topicLabel(current.topic)} onBack={onBack} disabled={saving} backLabel="답변노트 목록으로 돌아가기" />
      <View {...swipe.panHandlers} testID="answer-carousel" style={styles.carouselBar}>
        <ActionButton label="이전" icon="chevron-left" variant="quiet" disabled={position <= 0 || saving} onPress={() => switchAnswer(-1)} />
        <Text style={styles.carouselPosition}>{position + 1} / {context.length}</Text>
        <ActionButton label="다음" icon="chevron-right" variant="quiet" disabled={position >= context.length - 1 || saving} onPress={() => switchAnswer(1)} />
      </View>
      <View style={styles.tabBar}>
        <ChoiceRow
          label="학습 영역"
          value={area}
          options={[{ value: 'feedback', label: '피드백' }, { value: 'practice', label: '연습' }]}
          onChange={next => { if (next !== area) void move(() => setArea(next)); }}
        />
      </View>
      <PageScroll key={current.id + area}>
        <View style={styles.questionHeader}>
          <Text style={styles.promptText}>{current.prompt_en}</Text>
          <Text style={styles.metaText}>
            {current.created_at.slice(0, 10)} · 읽기 {current.reading_count}회 · 말하기 {current.speaking_count}회
          </Text>
        </View>

        {area === 'feedback' ? (
          <View style={styles.feedbackContainer}>
            <View style={styles.sectionCard}>
              <Text style={styles.cardHeading}>내가 말한 내용</Text>
              <Text style={styles.transcriptBody}>{current.transcript_raw}</Text>
              {audio ? <AudioPlayback asset={audio} active={active} /> : null}
            </View>

            <View style={styles.sectionCard}>
              <Text style={styles.cardHeading}>AI 피드백</Text>
              <AnalysisContent analysis={parseStored(current.practice_analysis_json)} />
            </View>

            <View style={styles.sectionCard}>
              <RecommendedContent answer={answer} />
            </View>

            {current.answer_version_id && versions.some(v => v.id === current.answer_version_id) ? (
              <ActionButton
                label="이 답변으로 연습"
                icon="mic"
                busy={saving}
                onPress={() => void select(current.answer_version_id!)}
                style={styles.primaryAction}
              />
            ) : null}

            {script ? (
              <Text style={styles.scriptHint}>이 답변에 선택한 연습 대본이 있어요.</Text>
            ) : null}

            <View style={styles.sectionCard}>
              <Text style={styles.cardHeading}>연습 대본 선택</Text>
              <View style={styles.scriptVersionsRow}>
                {versions.map(v => (
                  <ActionButton
                    key={v.id}
                    label={v.version_number + '번째 대본' + (v.id === script?.id ? ' · 선택됨' : '')}
                    variant={v.id === script?.id ? 'primary' : 'secondary'}
                    disabled={saving}
                    onPress={() => void select(v.id)}
                  />
                ))}
              </View>
              <ActionButton
                label={editing ? '작성 취소' : '내 대본 추가'}
                variant="quiet"
                icon={editing ? 'x' : 'edit-3'}
                onPress={() => setEditing(!editing)}
                disabled={saving}
              />
              {editing ? (
                <View style={styles.editorBox}>
                  <TextInput
                    multiline
                    value={text}
                    onChangeText={setText}
                    accessibilityLabel="새 연습 대본 내용"
                    placeholder="연습할 영어 대본을 입력하세요"
                    placeholderTextColor={colors.muted}
                    style={styles.editorInput}
                  />
                  <ActionButton
                    label="대본 저장"
                    onPress={() => void saveScript()}
                    busy={saving}
                    disabled={!text.trim()}
                  />
                </View>
              ) : null}
            </View>
          </View>
        ) : (
          <View style={styles.practiceContainer}>
            {script ? (
              <AnswerPractice
                key={current.id + ':' + script.id}
                db={db}
                recordId={current.id}
                script={script}
                active={active}
                registerLeaveGuard={registerPractice}
                onSaved={async () => { await load(); setRefresh(n => n + 1); onDataChange(); }}
              />
            ) : (
              <View style={styles.noScriptCard}>
                <Text style={styles.noScriptText}>피드백에서 연습할 답변을 선택해 주세요.</Text>
                <ActionButton label="피드백 보기" onPress={() => setArea('feedback')} />
              </View>
            )}
            <View style={styles.sectionCard}>
              <PracticeHistory db={db} noteId={current.note_id} recordId={current.id} active={active} refresh={refresh} />
            </View>
            <ActionButton
              label={legacy ? '이전 질문노트 기록 접기' : '이전 질문노트 기록 보기'}
              variant="quiet"
              icon={legacy ? 'chevron-up' : 'chevron-down'}
              onPress={() => setLegacy(!legacy)}
            />
            {legacy ? (
              <View style={styles.sectionCard}>
                <PracticeHistory db={db} noteId={current.note_id} active={active} legacy />
              </View>
            ) : null}
          </View>
        )}
      </PageScroll>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorContainer: {
    padding: space.lg,
  },
  carouselBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSubtle,
  },
  carouselPosition: {
    ...type.small,
    color: colors.muted,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  tabBar: {
    paddingHorizontal: space.lg,
    paddingTop: space.xs,
  },
  questionHeader: {
    marginBottom: space.md,
    gap: space.xs,
  },
  promptText: {
    ...type.title,
    fontSize: 20,
    lineHeight: 28,
    color: colors.ink,
  },
  metaText: {
    ...type.small,
    color: colors.muted,
  },
  feedbackContainer: {
    gap: space.md,
  },
  practiceContainer: {
    gap: space.md,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    gap: space.md,
  },
  cardHeading: {
    ...type.heading,
    fontSize: 17,
    color: colors.ink,
  },
  transcriptBody: {
    ...type.body,
    fontSize: 16,
    lineHeight: 26,
    color: colors.ink,
  },
  primaryAction: {
    marginTop: space.xs,
  },
  scriptHint: {
    ...type.caption,
    color: colors.muted,
    textAlign: 'center',
  },
  scriptVersionsRow: {
    gap: space.sm,
  },
  editorBox: {
    gap: space.sm,
    marginTop: space.xs,
  },
  editorInput: {
    minHeight: 140,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: space.md,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 24,
    textAlignVertical: 'top',
    backgroundColor: colors.surface,
  },
  noScriptCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.xl,
    alignItems: 'center',
    gap: space.md,
  },
  noScriptText: {
    ...type.body,
    color: colors.ink,
    textAlign: 'center',
  },
});
