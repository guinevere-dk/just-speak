import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppButton, MetaDotLine, MetaTag, NavTrigger } from '../../components/ui';
import type { IDatabase } from '../../data/databaseInterface';
import { getRecentClassPerformance } from '../../data/practiceGoals';
import {
  ClassLevelUpRecommendation,
  estimateSpokenSentences,
  goalClass,
  PracticeGoal,
  recordingDuration,
  shouldRecommendLevelUp,
} from '../../domain/practiceGoal';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { usePracticeGoal } from './PracticeGoalContext';

export function PracticeGoalLabel({
  goal,
  hint = false,
  target = false,
  compact = false,
  divider = false,
  onPressClass,
}: {
  goal?: PracticeGoal | null;
  hint?: boolean;
  target?: boolean;
  compact?: boolean;
  divider?: boolean;
  onPressClass?: () => void;
}) {
  if (!goal) return null;
  const item = goalClass(goal);
  const splitBar = divider || compact;
  return (
    <View testID="practice-goal-label" style={[styles.wrap, splitBar && styles.dividerTop]}>
      <View style={[styles.row, splitBar && styles.splitRow]}>
        {onPressClass ? (
          <NavTrigger
            kind="push"
            label={item.name}
            testID="practice-goal-class-trigger"
            accessibilityLabel={`${item.name}, 반 변경`}
            onPress={onPressClass}
            style={styles.classTrigger}
            textStyle={styles.classTriggerText}
          />
        ) : (
          <MetaTag label={item.name} />
        )}
        <MetaDotLine
          items={[`${target ? '목표 ' : ''}1분 30초`, `${goal.sentences}문장`]}
          style={styles.metaLine}
        />
      </View>
      {hint && !compact ? <Text style={styles.hintText}>{item.hint}</Text> : null}
    </View>
  );
}

export function RecordingFacts({
  durationMs,
  transcript,
  goal,
}: {
  durationMs?: number | null;
  transcript?: string;
  goal?: PracticeGoal | null;
}) {
  const duration = recordingDuration(durationMs);
  const count = estimateSpokenSentences(transcript ?? '');
  if (!duration && !count && !goal) return null;
  return (
    <View testID="recording-facts" style={styles.factsRow}>
      {goal ? <MetaTag label={goalClass(goal).name} /> : null}
      {duration || count ? (
        <MetaDotLine items={[duration ? `녹음 ${duration}` : '', count ? `약 ${count}문장` : '']} />
      ) : null}
    </View>
  );
}

export function LevelUpSuggestionBanner({
  db,
  userId,
  refreshKey = 0,
  compact = false,
}: {
  db: IDatabase;
  userId: string;
  refreshKey?: number | string;
  compact?: boolean;
}) {
  const context = usePracticeGoal();
  const [rec, setRec] = useState<ClassLevelUpRecommendation | null>(null);
  const [busy, setBusy] = useState(false);
  const [doneName, setDoneName] = useState<string | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let alive = true;
    setDoneName(null);
    setErr(false);
    if (!context.available || !context.ready || !context.goal || context.goal.classId >= 4) {
      setRec(null);
      return;
    }
    const currentGoal = context.goal;
    void getRecentClassPerformance(db, userId, currentGoal.classId, 3)
      .then(rows => {
        if (alive) setRec(shouldRecommendLevelUp(currentGoal, rows));
      })
      .catch(() => {
        if (alive) setRec(null);
      });
    return () => {
      alive = false;
    };
  }, [db, userId, context.available, context.ready, context.goal, refreshKey]);

  if (doneName) {
    return (
      <View testID="practice-level-up-done" style={[styles.banner, compact && styles.bannerCompact]}>
        <Text style={styles.bannerText}>
          {doneName}으로 목표 반을 올렸어요. 다음 답변부터 새 기준으로 코칭해 드릴게요.
        </Text>
      </View>
    );
  }
  if (!rec || !context.goal) return null;
  const currentName = goalClass(context.goal).name;
  const accept = async () => {
    if (busy) return;
    setBusy(true);
    setErr(false);
    try {
      await context.save(rec.nextClassId);
      setDoneName(rec.nextClassName);
      setRec(null);
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View testID="practice-level-up-banner" style={[styles.banner, compact && styles.bannerCompact]}>
      <Text style={styles.bannerText}>
        최근 3회 모두 {currentName} 목표({context.goal.sentences}문장)를 넘겼어요. {rec.nextClassName}({rec.nextSentences}문장)으로 올려볼까요?
      </Text>
      {err ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          반을 변경하지 못했어요. 다시 눌러 주세요.
        </Text>
      ) : null}
      <AppButton
        testID="practice-level-up-accept"
        label={`${rec.nextClassName}으로 올리기`}
        variant="secondary"
        size="sm"
        busy={busy}
        disabled={busy}
        onPress={() => void accept()}
        style={styles.acceptBtn}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xs,
  },
  dividerTop: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  splitRow: {
    justifyContent: 'space-between',
  },
  classTrigger: {
    minHeight: 36,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  classTriggerText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  metaLine: {
    ...typography.caption,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  hintText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  factsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  banner: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 0,
    backgroundColor: colors.brandPrimarySoft,
    gap: spacing.sm,
  },
  bannerCompact: {
    padding: spacing.sm,
  },
  bannerText: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  errorText: {
    ...typography.micro,
    color: colors.danger,
  },
  acceptBtn: {
    alignSelf: 'flex-start',
  },
});
