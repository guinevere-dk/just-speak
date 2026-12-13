import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { BACKGROUND_GROUPS, SURVEY_GROUPS } from '../../data/opicSurveyOptions';
import { loadSurvey, mutateSurvey, SurveyMutation } from '../../data/opicSurvey';
import { BackgroundKey, emptySurveyAnswers, SurveyAnswers, surveyErrors, surveyInterestCount, SurveyState } from '../../domain/opicSurvey';
import { isVaultDatabaseActive } from '../../accounts/learningAccess';
import { ActionButton, Icon, PageScroll, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { colors, radius, space } from '../../ui/theme';

export function SurveyScreen({ db, userId, initial, onChanged, onApplied, onClose }: {
  db: IDatabase; userId: string; initial: SurveyState; onChanged: (state: SurveyState) => void;
  onApplied: (state: SurveyState) => Promise<void>; onClose: () => void;
}) {
  const [state, setState] = useState(initial);
  const [answers, setAnswers] = useState<SurveyAnswers>(() => initial.draft ?? initial.applied ?? emptySurveyAnswers());
  const [step, setStep] = useState(initial.draft ? initial.draftStep : initial.applied ? 5 : 0);
  const [query, setQuery] = useState('');
  const [keyboardOpen, setKeyboardOpen] = useState(() => Keyboard.isVisible());
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [needsRetry, setNeedsRetry] = useState(false);
  const [contentWidth, setContentWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const lock = useRef(false), alive = useRef(true), close = useRef(() => {});
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const persist = async (change: SurveyMutation): Promise<SurveyState | null> => {
    if (lock.current) return null;
    lock.current = true; setBusy(true); setError(null);
    try {
      const saved = await mutateSurvey(db, userId, state.revision, change);
      if (!alive.current || !isVaultDatabaseActive(db)) return null;
      setState(saved); onChanged(saved); setNeedsRetry(false); return saved;
    } catch (failure) {
      if (!alive.current || !isVaultDatabaseActive(db)) return null;
      Keyboard.dismiss();
      if (failure instanceof Error && failure.message === 'SURVEY_CONFLICT') {
        try {
          const latest = await loadSurvey(db, userId);
          if (!alive.current || !isVaultDatabaseActive(db)) return null;
          setState(latest); onChanged(latest); setAnswers(latest.draft ?? latest.applied ?? emptySurveyAnswers());
          setStep(latest.draft ? latest.draftStep : latest.applied ? 5 : 0); setNeedsRetry(false);
          setError('다른 화면에서 변경된 최신 서베이를 불러왔어요. 내용을 확인해 주세요.');
        } catch { setError('서베이를 불러오지 못했어요. 다시 시도해 주세요.'); setNeedsRetry(true); }
      } else { setError('저장하지 못했어요. 다시 저장해 주세요.'); setNeedsRetry(true); }
      return null;
    } finally { lock.current = false; if (alive.current) setBusy(false); }
  };
  const update = (next: SurveyAnswers) => {
    if (lock.current) return;
    setAnswers(next); void persist({ kind: 'draft', answers: next, step });
  };
  const go = async (next: number) => {
    const saved = await persist({ kind: 'draft', answers, step: next });
    if (saved && alive.current) { Keyboard.dismiss(); setQuery(''); setStep(next); }
  };
  close.current = () => { if (!lock.current && !needsRetry) onClose(); };
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close.current(); return true; });
    return () => back.remove();
  }, []);
  const group = step > 0 && step < 5 ? SURVEY_GROUPS[step - 1] : null;
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filtered = group?.options.filter(option => option.label.toLocaleLowerCase().includes(normalizedQuery)) ?? [];
  const errors = surveyErrors(answers);
  const totalInterests = surveyInterestCount(answers);
  const stepTabs = [
    { key: 'bg', label: '배경', done: BACKGROUND_GROUPS.every(section => section.options.some(o => o.id === answers[section.id])) },
    ...SURVEY_GROUPS.map((g, idx) => ({
      key: g.id,
      label: `${idx === 0 ? '여가' : idx === 1 ? '취미' : idx === 2 ? '운동' : '휴가'} ${answers[g.id].length}/${g.minimum}+`,
      done: answers[g.id].length >= g.minimum,
    })),
    { key: 'confirm', label: '확인', done: errors.length === 0 },
  ];
  const title = step === 0 ? '기본 배경' : step === 5 ? '선택 내용 확인' : group!.title;
  const apply = async () => {
    const saved = await persist({ kind: 'apply', answers });
    if (!saved || !alive.current) return;
    lock.current = true; setBusy(true);
    try { await onApplied(saved); }
    catch { if (alive.current) setError('서베이는 저장됐지만 연습 범위를 불러오지 못했어요. 다시 적용해 주세요.'); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  };
  return <Screen testID="survey-screen">
    <ScreenHeader title="내 오픽 서베이" onBack={() => close.current()} disabled={busy || needsRetry} backLabel="서베이 닫기" />
    {!keyboardOpen ? <View style={styles.progress}>
      <View style={styles.progressTop}><Text style={ui.muted}>{step + 1}/6 · {title}</Text><Text style={ui.muted}>작성은 선택 사항이에요</Text></View>
      <View style={styles.stepRow}>
        {stepTabs.map((item, idx) => {
          const current = step === idx;
          return <TouchableOpacity key={item.key} testID={`survey-step-${idx}`} disabled={busy || needsRetry}
            accessibilityRole="button" accessibilityState={{ selected: current, disabled: busy || needsRetry }}
            onPress={() => void go(idx)}
            style={[styles.stepChip, current ? styles.stepChipActive : item.done ? styles.stepChipDone : null]}>
            <Text style={[styles.stepChipText, current ? styles.stepChipTextActive : item.done ? styles.stepChipTextDone : null]}>{item.label}</Text>
          </TouchableOpacity>;
        })}
      </View>
    </View> : null}
    <PageScroll key={step} contentContainerStyle={{ paddingBottom: space.lg, gap: space.md }} testID="survey-scroll">
      {step === 0 ? <>
        <Text style={ui.body}>시험에서 선택할 배경을 골라 주세요. 실제 이름이나 주소는 입력하지 않아요.</Text>
        {BACKGROUND_GROUPS.map(section => <View key={section.id} style={styles.section}>
          <Text style={ui.heading}>{section.title}</Text>
          {section.options.map(option => {
            const selected = answers[section.id] === option.id;
            return <TouchableOpacity key={option.id} accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: busy }}
              accessibilityLabel={`${section.title}: ${option.label}`} disabled={busy} onPress={() => update({ ...answers, [section.id]: option.id })}
              style={[styles.radio, selected && styles.selected]} testID={`survey-${section.id}-${option.id}`}>
              <Icon name={selected ? 'check-circle' : 'circle'} size={20} color={selected ? colors.primary : colors.muted} />
              <Text style={styles.choiceText}>{option.label}</Text>
            </TouchableOpacity>;
          })}
        </View>)}
      </> : group ? <>
        <Text style={ui.heading}>{group.title}</Text>
        <Text style={ui.muted}>{group.minimum}개 이상 선택 · 현재 {answers[group.id].length}개</Text>
        <Text style={ui.muted}>4개 분야(여가 2+ · 취미 1+ · 운동 1+ · 휴가 1+) 합계 12개 이상 선택 · 출제 범위를 줄이려면 12개 추천</Text>
        {group.options.length > 12 ? <TextInput style={styles.search} placeholder={`${group.title} 검색`} value={query} onChangeText={setQuery}
          accessibilityLabel={`${group.title} 선택지 검색`} autoCorrect={false} returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} testID="survey-search" /> : null}
        <View style={styles.choices} onLayout={event => setContentWidth(event.nativeEvent.layout.width)}>
          {filtered.map(option => {
            const selected = answers[group.id].includes(option.id);
            return <TouchableOpacity key={option.id} disabled={busy} accessibilityRole="checkbox" accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, disabled: busy }} testID={`survey-${group.id}-${option.id}`}
              onPress={() => update({ ...answers, [group.id]: selected ? answers[group.id].filter(id => id !== option.id) : [...answers[group.id], option.id] })}
              style={[styles.chip, { minWidth: contentWidth ? Math.min(contentWidth, 96 * Math.max(1, fontScale)) : 96, maxWidth: '100%' }, selected && styles.selected]}>
              <Icon name={selected ? 'check-square' : 'square'} size={18} color={selected ? colors.primary : colors.muted} />
              <Text textBreakStrategy="balanced" style={[styles.choiceText, selected && { color: colors.primary }]}>{option.label}</Text>
            </TouchableOpacity>;
          })}
        </View>
        {!filtered.length ? <Text style={ui.muted}>검색 결과가 없어요. 검색어를 바꿔 주세요.</Text> : null}
        {group.id === 'exercise' ? <Text style={ui.muted}>참고 목록에 따라 ‘운동을 전혀 하지 않음’도 다른 항목과 함께 선택할 수 있어요.</Text> : null}
      </> : <>
        <Text style={ui.heading}>내가 고른 서베이를 확인해 주세요</Text>
        <Text style={ui.muted}>적용하면 다음 새 질문부터 반영돼요. 이전 질문노트와 녹음은 그대로 남아요.</Text>
        <View style={ui.card}>
          <Text style={ui.heading}>기본 배경</Text>
          {BACKGROUND_GROUPS.map(section => <Text style={ui.body} key={section.id}>{section.title} · {section.options.find(o => o.id === answers[section.id as BackgroundKey])?.label ?? '선택 안 함'}</Text>)}
          <ActionButton label="기본 배경 수정" variant="quiet" onPress={() => void go(0)} disabled={busy} />
        </View>
        {SURVEY_GROUPS.map((section, index) => <View style={ui.card} key={section.id}>
          <Text style={ui.heading}>{section.title} · {answers[section.id].length}개</Text>
          <Text style={ui.body}>{section.options.filter(o => answers[section.id].includes(o.id)).map(o => o.label).join(' · ') || '선택 안 함'}</Text>
          <ActionButton label={`${section.title} 수정`} variant="quiet" onPress={() => void go(index + 1)} disabled={busy} />
        </View>)}
        {totalInterests > 12 ? <Text style={styles.tipText}>현재 관심 활동 {totalInterests}개 선택됨 · 실제 오픽은 12개 이상 저장할 수 있지만, 출제 주제를 좁히려면 12개에 맞추는 것을 추천해요.</Text> : null}
        {errors.map(message => <Text style={ui.muted} key={message}>{message}</Text>)}
        <Text style={ui.muted}>인터넷에 공개된 서베이 정리 항목을 참고했어요. 실제 시험의 항목과 다를 수 있어요.</Text>
        {state.applied ? <ActionButton label="전체 주제로 연습하기" variant="quiet" disabled={busy} onPress={() => void (async () => {
          const saved = await persist({ kind: 'deactivate' }); if (saved) { try { await onApplied(saved); } catch { if (alive.current) setError('연습 범위를 다시 불러와 주세요.'); } }
        })()} /> : null}
      </>}
    </PageScroll>
    {!keyboardOpen ? <View style={styles.footer} testID="survey-footer">
      <Text
        style={totalInterests === 12 ? styles.footerGood : totalInterests > 12 ? styles.footerWarn : ui.muted}
        accessibilityLiveRegion="polite"
      >
        {totalInterests < 12
          ? `관심 활동 ${totalInterests}/12개 선택 · 최소 ${12 - totalInterests}개 더 필요`
          : totalInterests === 12
            ? '관심 활동 12/12개 · 딱 맞게 선택했어요 (12개 추천)'
            : `관심 활동 ${totalInterests}개 선택 · 12개 이상 가능하지만 출제 범위를 줄이려면 12개 추천`}
        {state.applied && state.draft ? ' · 이전 서베이 적용 중' : ''}
      </Text>
      {error ? <Text style={ui.muted} accessibilityRole="alert">{error}</Text> : null}
      {needsRetry ? <View style={styles.actions}>
        <ActionButton label="저장하지 않고 닫기" variant="secondary" onPress={onClose} disabled={busy} style={{ flex: 1 }} />
        <ActionButton label="다시 저장" onPress={() => void persist({ kind: 'draft', answers, step })} busy={busy} style={{ flex: 1 }} />
      </View> : <View style={styles.actions}>
        {step > 0 ? <ActionButton label="이전" variant="secondary" onPress={() => void go(step - 1)} disabled={busy} style={{ flex: 1 }} /> : null}
        <ActionButton label={step === 5 ? '이 서베이 적용하기' : '다음'} onPress={() => step === 5 ? void apply() : void go(step + 1)}
          busy={busy} disabled={needsRetry || step === 5 && errors.length > 0} style={{ flex: 2 }} testID="survey-next" />
      </View>}
    </View> : null}
  </Screen>;
}
const styles = StyleSheet.create({
  progress: { paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.xs },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  stepRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stepChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  stepChipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  stepChipDone: { borderColor: colors.primary, backgroundColor: colors.soft },
  stepChipText: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.muted },
  stepChipTextActive: { color: colors.surface },
  stepChipTextDone: { color: colors.primary },
  tipText: { fontSize: 13, lineHeight: 19, fontWeight: '600', color: colors.warning },
  footerGood: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.primary },
  footerWarn: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.warning },
  section: { gap: space.sm, paddingVertical: space.sm },
  radio: { flexDirection: 'row', alignItems: 'center', minHeight: 48, padding: space.md, gap: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  choices: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 48, paddingHorizontal: space.md, paddingVertical: space.sm, gap: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  choiceText: { fontSize: 15, lineHeight: 23, color: colors.ink, flexShrink: 1 },
  selected: { borderColor: colors.primary, backgroundColor: colors.soft },
  search: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm, fontSize: 16, color: colors.ink, backgroundColor: colors.surface },
  footer: { padding: space.md, gap: space.sm, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
  actions: { flexDirection: 'row', gap: space.sm },
});
