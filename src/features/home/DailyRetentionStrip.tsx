import React, { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import type { IDatabase } from '../../data/databaseInterface';
import { getDailyStudySummary, setExamTargetDate } from '../../data/dailyStudy';
import {
  isValidCalendarDateKey,
  shiftDateKey,
  toLocalDateKey,
  type DailyStudySummary,
} from '../../domain/dailyStudy';
import { AppButton, FilterChip, MetaDotLine, NavTrigger } from '../../components/ui';
import { colors, iconSpec, radius, shadows, spacing, typography } from '../../theme/tokens';
import { ModalSafeAreaProvider } from '../../ui/primitives';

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
}: {
  db: IDatabase;
  userId: string;
  active: boolean;
  refreshKey: number;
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
    ? (narrow ? `${summary.streakDays}일` : `${summary.streakDays}일 연속`)
    : '0일';
  const todayLabel = summary.completedToday ? '오늘 완료' : '오늘 1문제';
  const ddayLabel = summary.dDay ? summary.dDay.label : '시험일 설정';

  return (
    <>
      <View testID="daily-retention-strip" style={styles.strip}>
        <MetaDotLine
          testID="daily-streak-text"
          items={[streakLabel, todayLabel]}
          numberOfLines={1}
          style={styles.metaText}
        />
        <NavTrigger
          kind="push"
          testID="daily-dday-chip"
          label={ddayLabel}
          active={Boolean(summary.dDay)}
          accessibilityLabel={summary.dDay ? `목표 시험일 ${summary.dDay.label}, 변경하기` : '목표 시험일 설정하기'}
          onPress={openModal}
          style={styles.ddayTrigger}
          textStyle={[styles.ddayText, summary.dDay && styles.ddayTextSet]}
        />
      </View>

      <Modal
        testID="daily-dday-modal"
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}
      >
        <ModalSafeAreaProvider>
          <View style={styles.scrim}>
            <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
              <View style={styles.sheetHeader}>
                <Text accessibilityRole="header" style={styles.sheetTitle}>목표 시험일 설정</Text>
                <TouchableOpacity
                  testID="dday-close-btn"
                  accessibilityRole="button"
                  accessibilityLabel="닫기"
                  disabled={saving}
                  onPress={() => setModalOpen(false)}
                  style={styles.closeBtn}
                >
                  <X size={20} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} accessible={false} />
                </TouchableOpacity>
              </View>
              <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
                <Text style={styles.sheetHint}>시험일까지 남은 날짜를 말하기 화면 상단에서 바로 확인할 수 있어요.</Text>

                <View style={styles.presetRow}>
                  {[7, 14, 30].map(days => {
                    const target = shiftDateKey(todayKey, days);
                    const selected = draftDate === target;
                    return (
                      <FilterChip
                        key={days}
                        testID={`dday-preset-${days}`}
                        label={`+${days}일`}
                        selected={selected}
                        onPress={() => {
                          setError(null);
                          setDraftDate(target);
                        }}
                        style={styles.presetChip}
                      />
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
                    placeholderTextColor={colors.textMuted}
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

                <AppButton
                  testID="dday-save-btn"
                  label="저장하기"
                  variant="primary"
                  fullWidth
                  busy={saving}
                  onPress={() => void applyDate(draftDate.trim())}
                />
                {summary.examDate ? (
                  <AppButton
                    testID="dday-clear-btn"
                    label="시험일 해제"
                    variant="dangerText"
                    disabled={saving}
                    onPress={() => void applyDate(null)}
                  />
                ) : null}
              </ScrollView>
            </SafeAreaView>
          </View>
        </ModalSafeAreaProvider>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
    paddingVertical: 2,
    marginBottom: spacing.xs,
    backgroundColor: 'transparent',
    borderWidth: 0,
    gap: spacing.sm,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  ddayTrigger: {
    minHeight: 36,
    paddingHorizontal: 0,
    paddingVertical: 0,
    flexShrink: 0,
  },
  ddayText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  ddayTextSet: {
    color: colors.brandPrimary,
    fontWeight: '700',
  },
  scrim: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bgSurface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    ...shadows.sheet,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  sheetTitle: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
    flex: 1,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  sheetHint: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  presetRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  presetChip: {
    flex: 1,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepBtn: {
    minWidth: 54,
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  stepBtnText: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  dateInput: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
});
