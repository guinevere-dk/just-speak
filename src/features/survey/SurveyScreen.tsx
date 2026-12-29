import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { CheckCircle2, CheckSquare, Circle, Search, Square } from 'lucide-react-native';
import { IDatabase } from '../../data/databaseInterface';
import { BACKGROUND_GROUPS, SURVEY_GROUPS } from '../../data/opicSurveyOptions';
import { loadSurvey, mutateSurvey, SurveyMutation } from '../../data/opicSurvey';
import { BackgroundKey, emptySurveyAnswers, SurveyAnswers, surveyErrors, surveyInterestCount, SurveyState } from '../../domain/opicSurvey';
import { isVaultDatabaseActive } from '../../accounts/learningAccess';
import { PageScroll, Screen } from '../../ui/primitives';
import { AppButton, DocumentHeader, NavTrigger, SurfaceCard, UnderlineTabs } from '../../components/ui';
import { colors as designColors, iconSpec, radius as designRadius, shadows, spacing, typography } from '../../theme/tokens';

const STEP_ITEMS = [
  { value: '0', label: '배경', testID: 'survey-step-0' },
  { value: '1', label: '여가', testID: 'survey-step-1' },
  { value: '2', label: '취미', testID: 'survey-step-2' },
  { value: '3', label: '운동', testID: 'survey-step-3' },
  { value: '4', label: '휴가', testID: 'survey-step-4' },
  { value: '5', label: '확인', testID: 'survey-step-5' },
] as const;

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
  let bottomInset = 0;
  try {
    const sac = require('react-native-safe-area-context') as { useSafeAreaInsets?: () => { bottom?: number } };
    if (typeof sac?.useSafeAreaInsets === 'function') bottomInset = sac.useSafeAreaInsets()?.bottom ?? 0;
  } catch { /* minimal test mocks */ }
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
  const stepCaption = step === 0
    ? '1/6 · 기본 배경'
    : step === 5
      ? `6/6 · 선택 내용 확인 · 총 ${totalInterests}개 선택`
      : `${step + 1}/6 · ${group!.title} · 최소 ${group!.minimum}개 선택 (현재 ${answers[group!.id].length}개)`;
  const summaryCaption = step === 0
    ? '시험에서 선택할 배경을 골라 주세요. 실제 이름이나 주소는 입력하지 않아요. (선택 사항)'
    : group
      ? '4개 관심 분야 합계 12개 이상 선택해 주세요. 출제 범위를 줄이려면 12개를 추천해요.'
      : '적용하면 다음 새 질문부터 반영돼요. 이전 답변노트와 녹음은 그대로 유지돼요.';
  const progressPct = Math.round(((step + 1) / 6) * 100);
  const singleColumn = fontScale >= 1.5 || (contentWidth > 0 && contentWidth < 240);
  const chipWidth = contentWidth > 0
    ? (singleColumn ? contentWidth : Math.floor((contentWidth - spacing.sm) / 2))
    : undefined;
  const apply = async () => {
    const saved = await persist({ kind: 'apply', answers });
    if (!saved || !alive.current) return;
    lock.current = true; setBusy(true);
    try { await onApplied(saved); }
    catch { if (alive.current) setError('서베이는 저장됐지만 연습 범위를 불러오지 못했어요. 다시 적용해 주세요.'); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  };
  const stepDisabled = busy || needsRetry;
  return <Screen testID="survey-screen">
    <DocumentHeader safeAreaTop={false} title="내 오픽 서베이" onBack={() => close.current()} disabled={stepDisabled} backLabel="서베이 닫기" />
    {!keyboardOpen ? <View style={styles.progress}>
      <Text testID="survey-step-caption" style={styles.stepCaption}>{stepCaption}</Text>
      <View testID="survey-progress-bar" style={styles.progressTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 6, now: step + 1 }}>
        <View testID="survey-progress-fill" style={[styles.progressFill, { width: `${progressPct}%` }]} />
      </View>
      <View pointerEvents={stepDisabled ? 'none' : 'auto'} style={stepDisabled ? styles.tabsDisabled : undefined}>
        <UnderlineTabs
          equalWidth
          tabs={STEP_ITEMS}
          value={String(step)}
          onChange={value => { if (!stepDisabled) void go(Number(value)); }}
        />
      </View>
      <Text testID="survey-summary-caption" style={styles.summaryCaption}>{summaryCaption}</Text>
    </View> : null}
    <PageScroll key={step} contentContainerStyle={{ paddingBottom: 112, gap: spacing.md }} testID="survey-scroll">
      {step === 0 ? <>
        {BACKGROUND_GROUPS.map(section => <View key={section.id} style={styles.section}>
          <Text style={styles.sectionHeading}>{section.title}</Text>
          {section.options.map(option => {
            const selected = answers[section.id] === option.id;
            return <TouchableOpacity key={option.id} accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: busy }}
              accessibilityLabel={`${section.title}: ${option.label}`} disabled={busy} onPress={() => update({ ...answers, [section.id]: option.id })}
              style={[styles.radio, selected && styles.selected]} testID={`survey-${section.id}-${option.id}`}>
              {selected
                ? <CheckCircle2 size={18} strokeWidth={iconSpec.strokeWidth} color={designColors.brandPrimary} accessible={false} />
                : <Circle size={18} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false} />}
              <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{option.label}</Text>
            </TouchableOpacity>;
          })}
        </View>)}
      </> : group ? <>
        {group.options.length > 12 ? <View style={styles.searchWrap}>
          <Search size={16} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false} />
          <TextInput style={styles.searchInput} placeholder={`${group.title} 검색`} placeholderTextColor={designColors.textMuted} value={query} onChangeText={setQuery}
            accessibilityLabel={`${group.title} 선택지 검색`} autoCorrect={false} returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} testID="survey-search" />
        </View> : null}
        <View testID="survey-choice-grid" style={styles.choices} onLayout={event => setContentWidth(event.nativeEvent.layout.width)}>
          {filtered.map(option => {
            const selected = answers[group.id].includes(option.id);
            return <TouchableOpacity key={option.id} disabled={busy} accessibilityRole="checkbox" accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, disabled: busy }} testID={`survey-${group.id}-${option.id}`}
              onPress={() => update({ ...answers, [group.id]: selected ? answers[group.id].filter(id => id !== option.id) : [...answers[group.id], option.id] })}
              style={[
                styles.chip,
                chipWidth !== undefined
                  ? { width: chipWidth, minWidth: chipWidth, maxWidth: '100%' }
                  : { flexBasis: '48%', flexGrow: 1, minWidth: 96, maxWidth: '100%' },
                selected && styles.selected,
              ]}>
              {selected
                ? <CheckSquare size={16} strokeWidth={iconSpec.strokeWidth} color={designColors.brandPrimary} accessible={false} />
                : <Square size={16} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false} />}
              <Text textBreakStrategy="balanced" style={[styles.choiceText, selected && styles.choiceTextSelected]}>{option.label}</Text>
            </TouchableOpacity>;
          })}
        </View>
        {!filtered.length ? <Text style={styles.mutedText}>검색 결과가 없어요. 검색어를 바꿔 주세요.</Text> : null}
        {group.id === 'exercise' ? <Text style={styles.mutedText}>참고 목록에 따라 ‘운동을 전혀 하지 않음’도 다른 항목과 함께 선택할 수 있어요.</Text> : null}
      </> : <>
        <SurfaceCard style={styles.summaryCard}>
          <Text style={styles.sectionHeading}>기본 배경</Text>
          {BACKGROUND_GROUPS.map(section => <Text style={styles.bodyText} key={section.id}>{section.title} · {section.options.find(o => o.id === answers[section.id as BackgroundKey])?.label ?? '선택 안 함'}</Text>)}
          <View style={styles.summaryDivider} />
          <NavTrigger kind="push" label="기본 배경 수정" onPress={() => void go(0)} disabled={busy} style={styles.editTrigger} />
        </SurfaceCard>
        {SURVEY_GROUPS.map((section, index) => <SurfaceCard style={styles.summaryCard} key={section.id}>
          <Text style={styles.sectionHeading}>{section.title} · {answers[section.id].length}개</Text>
          <Text style={styles.bodyText}>{section.options.filter(o => answers[section.id].includes(o.id)).map(o => o.label).join(' · ') || '선택 안 함'}</Text>
          <View style={styles.summaryDivider} />
          <NavTrigger kind="push" label={`${section.title} 수정`} onPress={() => void go(index + 1)} disabled={busy} style={styles.editTrigger} />
        </SurfaceCard>)}
        {totalInterests > 12 ? <Text style={styles.tipText}>현재 관심 활동 {totalInterests}개 선택됨 · 12개에 맞추면 출제 주제를 더 좁힐 수 있어요.</Text> : null}
        {errors.map(message => <Text style={styles.mutedText} key={message}>{message}</Text>)}
        <Text style={styles.mutedText}>인터넷에 공개된 서베이 정리 항목을 참고했어요. 실제 시험의 항목과 다를 수 있어요.</Text>
        {state.applied ? <AppButton label="전체 주제로 연습하기" variant="secondary" size="sm" disabled={busy} onPress={() => void (async () => {
          const saved = await persist({ kind: 'deactivate' }); if (saved) { try { await onApplied(saved); } catch { if (alive.current) setError('연습 범위를 다시 불러와 주세요.'); } }
        })()} /> : null}
      </>}
    </PageScroll>
    {!keyboardOpen ? <View style={[styles.footer, { paddingBottom: Math.max(spacing.md, bottomInset) }]} testID="survey-footer">
      <Text
        style={totalInterests === 12 ? styles.footerGood : totalInterests > 12 ? styles.footerWarn : styles.footerNeutral}
        accessibilityLiveRegion="polite"
      >
        {totalInterests < 12
          ? `관심 활동 ${totalInterests} / 12개 선택 · 최소 ${12 - totalInterests}개 더 필요`
          : totalInterests === 12
            ? '관심 활동 12 / 12개 · 적정 선택 완료'
            : `관심 활동 ${totalInterests}개 선택 (12개 추천)`}
        {state.applied && state.draft ? ' · 이전 서베이 적용 중' : ''}
      </Text>
      {error ? <Text style={styles.mutedText} accessibilityRole="alert">{error}</Text> : null}
      {needsRetry ? <View style={styles.actions}>
        <AppButton label="저장하지 않고 닫기" variant="secondary" onPress={onClose} disabled={busy} style={{ flex: 1 }} />
        <AppButton label="다시 저장" variant="primary" onPress={() => void persist({ kind: 'draft', answers, step })} busy={busy} style={{ flex: 1 }} />
      </View> : <View style={styles.actions}>
        {step > 0 ? <AppButton label="이전" variant="secondary" onPress={() => void go(step - 1)} disabled={busy} style={{ flex: 1 }} /> : null}
        <AppButton label={step === 5 ? '이 서베이 적용하기' : '다음'} variant="primary" onPress={() => step === 5 ? void apply() : void go(step + 1)}
          busy={busy} disabled={needsRetry || step === 5 && errors.length > 0} style={{ flex: 2 }} testID="survey-next" />
      </View>}
    </View> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  progress: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  stepCaption: { ...typography.label, color: designColors.textPrimary },
  progressTrack: {
    height: 4,
    width: '100%',
    borderRadius: designRadius.full,
    backgroundColor: designColors.bgTrack,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: designRadius.full,
    backgroundColor: designColors.brandPrimary,
  },
  tabsDisabled: { opacity: 0.55 },
  summaryCaption: { ...typography.caption, color: designColors.textSecondary, lineHeight: 19 },
  sectionHeading: { ...typography.cardTitle, color: designColors.textPrimary },
  bodyText: { ...typography.body, color: designColors.textPrimary },
  mutedText: { ...typography.caption, color: designColors.textSecondary, lineHeight: 19 },
  tipText: { ...typography.caption, fontWeight: '600', color: designColors.warning },
  footerNeutral: { ...typography.caption, color: designColors.textSecondary },
  footerGood: { ...typography.caption, fontWeight: '600', color: designColors.brandPrimary },
  footerWarn: { ...typography.caption, fontWeight: '600', color: designColors.warning },
  section: { gap: spacing.sm, paddingVertical: spacing.xs },
  radio: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderRadius: designRadius.md,
    borderWidth: 1,
    borderColor: designColors.border,
    backgroundColor: designColors.bgSurface,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderRadius: designRadius.md,
    borderWidth: 1,
    borderColor: designColors.border,
    backgroundColor: designColors.bgSurface,
  },
  choiceText: { fontSize: 14, lineHeight: 20, color: designColors.textPrimary, flexShrink: 1 },
  choiceTextSelected: { color: designColors.brandPrimary, fontWeight: '700' },
  selected: { borderColor: designColors.brandPrimary, backgroundColor: designColors.brandPrimarySoft },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: designColors.border,
    borderRadius: designRadius.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: designColors.bgSurface,
  },
  searchInput: { flex: 1, minHeight: 44, fontSize: 15, color: designColors.textPrimary, paddingVertical: spacing.xs },
  summaryCard: { gap: spacing.sm },
  summaryDivider: { height: 1, backgroundColor: designColors.divider, marginTop: spacing.xs },
  editTrigger: { justifyContent: 'space-between', paddingHorizontal: 0, minHeight: 40 },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: designColors.divider,
    backgroundColor: designColors.bgSurface,
    ...shadows.sheet,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
