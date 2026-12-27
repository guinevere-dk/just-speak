import React, { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { IDatabase } from '../../data/databaseInterface';
import { getDailyStudySummary, setExamTargetDate } from '../../data/dailyStudy';
import {
  isValidCalendarDateKey,
  shiftDateKey,
  toLocalDateKey,
  type DailyStudySummary,
} from '../../domain/dailyStudy';
import { ActionButton, Icon, ModalSafeAreaProvider, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';

const EMPTY_SUMMARY: DailyStudySummary = {
  examDate: null,
  dDay: null,
  streakDays: 0,
  completedToday: false,
  activeDateKeys: [],
};

let cachedStrip: { userId: string; summary: DailyStudySummary } | null = null;

export function resetDailyRetentionCacheForTest(): void {
  cachedStrip = null;
}

export function DailyRetentionStrip({
  db,
  userId,
  active,
  refreshKey,
  onOpenCramGuide,
  cramDisabled = false,
}: {
  db: IDatabase;
  userId: string;
  active: boolean;
  refreshKey: number;
  onOpenCramGuide?: () => void;
  cramDisabled?: boolean;
}) {
  const dims = typeof useWindowDimensions === 'function' ? useWindowDimensions() : { width: 400 };
  const narrow = (dims?.width ?? 400) < 360;
  const [summary, setSummary] = useState<DailyStudySummary>(() =>
    cachedStrip && cachedStrip.userId === userId ? cachedStrip.summary : EMPTY_SUMMARY,
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [draftDate, setDraftDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reload = async () => {
    try {
      const next = await getDailyStudySummary(db, userId);
      cachedStrip = { userId, summary: next };
      if (mounted.current) setSummary(next);
    } catch {
      // Keep previous summary safe without blocking recording UI.
    }
  };

  useEffect(() => {
    if (!cachedStrip || cachedStrip.userId !== userId) {
      setSummary(EMPTY_SUMMARY);
    } else {
      setSummary(cachedStrip.summary);
    }
  }, [userId]);

  useEffect(() => {
    if (!active) return;
    void reload();
  }, [db, userId, active, refreshKey]);

  const todayKey = toLocalDateKey(new Date()) ?? '2026-01-01';

  const openModal = () => {
    setError(null);
    setDraftDate(summary.examDate ?? shiftDateKey(todayKey, 14));
    setModalOpen(true);
  };

  const applyDate = async (value: string | null) => {
    if (saving) return;
    if (value !== null && !isValidCalendarDateKey(value)) {
      setError('YYYY-MM-DD 형식의 올바른 날짜를 입력해 주세요.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await setExamTargetDate(db, userId, value);
      await reload();
      if (mounted.current) setModalOpen(false);
    } catch {
      if (mounted.current) setError('시험일을 저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  const stepDraft = (deltaDays: number) => {
    const base = isValidCalendarDateKey(draftDate) ? draftDate : todayKey;
    setError(null);
    setDraftDate(shiftDateKey(base, deltaDays));
  };

  const streakLabel = summary.streakDays > 0
    ? (narrow ? `🔥 ${summary.streakDays}일` : `🔥 ${summary.streakDays}일 연속`)
    : '🔥 0일';
  const todayLabel = summary.completedToday
    ? (narrow ? '✓ 완료' : '✓ 오늘 완료')
    : (narrow ? '오늘 1문제' : '오늘 1문제 말하기');
  const ddayLabel = summary.dDay
    ? summary.dDay.label
    : (narrow ? '시험일' : '시험일 설정');

  return (
    <>
      <View testID="daily-retention-strip" style={styles.strip}>
        <View style={styles.leftGroup}>
          <Text testID="daily-streak-text" numberOfLines={1} style={styles.streakText}>
            {streakLabel}
          </Text>
          <View
            testID="daily-today-status"
            style={[styles.statusChip, summary.completedToday ? styles.statusChipDone : styles.statusChipTodo]}
          >
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[styles.statusText, summary.completedToday ? styles.statusTextDone : styles.statusTextTodo]}
            >
              {todayLabel}
            </Text>
          </View>
        </View>
        <View style={styles.rightActions}>
          {onOpenCramGuide ? (
            <TouchableOpacity
              testID="home-open-cram-guide"
              accessibilityRole="button"
              accessibilityLabel="벼락치기 가이드 열기"
              disabled={cramDisabled}
              onPress={onOpenCramGuide}
              style={[styles.cramChip, cramDisabled && styles.cramChipDisabled]}
            >
              <Icon name="zap" size={12} color={colors.accentButton} />
              <Text numberOfLines={1} style={styles.cramChipText}>벼락치기</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            testID="daily-dday-chip"
            accessibilityRole="button"
            accessibilityLabel={summary.dDay ? `목표 시험일 ${summary.dDay.label}, 변경하기` : '목표 시험일 설정하기'}
            onPress={openModal}
            style={[styles.ddayChip, summary.dDay ? styles.ddayChipSet : styles.ddayChipUnset]}
          >
            <Text
              numberOfLines={1}
              style={[styles.ddayText, summary.dDay ? styles.ddayTextSet : styles.ddayTextUnset]}
            >
              {ddayLabel}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <Modal
        testID="daily-dday-modal"
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}
      >
        <ModalSafeAreaProvider><View style={styles.scrim}>
          <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
            <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
              <Text accessibilityRole="header" style={styles.sheetTitle}>목표 시험일 설정</Text>
              <Text style={ui.muted}>시험일까지 남은 날짜를 홈 상단에서 바로 확인할 수 있어요.</Text>

              <View style={styles.presetRow}>
                {[7, 14, 30].map(days => {
                  const target = shiftDateKey(todayKey, days);
                  const selected = draftDate === target;
                  return (
                    <TouchableOpacity
                      key={days}
                      testID={`dday-preset-${days}`}
                      accessibilityRole="button"
                      onPress={() => {
                        setError(null);
                        setDraftDate(target);
                      }}
                      style={[styles.presetChip, selected && styles.presetChipSelected]}
                    >
                      <Text style={[styles.presetText, selected && styles.presetTextSelected]}>+{days}일</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.dateRow}>
                <TouchableOpacity
                  testID="dday-step-minus"
                  accessibilityRole="button"
                  accessibilityLabel="하루 앞당기기"
                  onPress={() => stepDraft(-1)}
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>-1일</Text>
                </TouchableOpacity>
                <TextInput
                  testID="dday-date-input"
                  value={draftDate}
                  onChangeText={text => {
                    setError(null);
                    setDraftDate(text.trim());
                  }}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.muted}
                  maxLength={10}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="numbers-and-punctuation"
                  style={styles.dateInput}
                />
                <TouchableOpacity
                  testID="dday-step-plus"
                  accessibilityRole="button"
                  accessibilityLabel="하루 미루기"
                  onPress={() => stepDraft(1)}
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>+1일</Text>
                </TouchableOpacity>
              </View>

              {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}

              <ActionButton
                testID="dday-save-btn"
                label="저장하기"
                busy={saving}
                onPress={() => void applyDate(draftDate.trim())}
              />
              {summary.examDate ? (
                <ActionButton
                  testID="dday-clear-btn"
                  label="시험일 해제"
                  variant="quiet"
                  disabled={saving}
                  onPress={() => void applyDate(null)}
                />
              ) : null}
              <ActionButton
                testID="dday-cancel-btn"
                label="닫기"
                variant="secondary"
                disabled={saving}
                onPress={() => setModalOpen(false)}
              />
            </ScrollView>
          </SafeAreaView>
        </View></ModalSafeAreaProvider>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    marginBottom: 4,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    gap: space.xs,
  },
  leftGroup: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  rightActions: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cramChip: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  cramChipDisabled: {
    opacity: 0.5,
  },
  cramChipText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    color: colors.accentButton,
    includeFontPadding: false,
  },
  streakText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.ink,
    flexShrink: 0,
    includeFontPadding: false,
  },
  statusChip: {
    flexShrink: 1,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusChipDone: { backgroundColor: colors.successSoft },
  statusChipTodo: { backgroundColor: colors.accentSoft },
  statusText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    includeFontPadding: false,
  },
  statusTextDone: { color: colors.success },
  statusTextTodo: { color: colors.accentButton },
  ddayChip: {
    flexShrink: 0,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  ddayChipSet: { backgroundColor: colors.ink, borderColor: colors.ink },
  ddayChipUnset: { backgroundColor: colors.surfaceSubtle, borderColor: colors.line },
  ddayText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  ddayTextSet: { color: colors.surface },
  ddayTextUnset: { color: colors.ink },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  sheetBody: { padding: space.xl, gap: space.md },
  sheetTitle: { ...type.heading, fontSize: 19, color: colors.ink },
  presetRow: { flexDirection: 'row', gap: space.sm },
  presetChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipSelected: { borderColor: colors.ink, backgroundColor: colors.ink },
  presetText: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: colors.ink },
  presetTextSelected: { color: colors.surface },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepBtn: {
    minWidth: 54,
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  stepBtnText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  dateInput: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  errorText: { ...type.caption, color: colors.danger },
});
