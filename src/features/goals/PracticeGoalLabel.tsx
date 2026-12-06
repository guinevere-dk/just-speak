import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { IDatabase } from '../../data/databaseInterface';
import { getRecentClassPerformance } from '../../data/practiceGoals';
import { ClassLevelUpRecommendation, goalClass, PracticeGoal, recordingDuration, estimateSpokenSentences, shouldRecommendLevelUp } from '../../domain/practiceGoal';
import { ActionButton } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { usePracticeGoal } from './PracticeGoalContext';

export function PracticeGoalLabel({ goal, hint = false, target = false, compact = false }: { goal?: PracticeGoal | null; hint?: boolean; target?: boolean; compact?: boolean }) {
  if (!goal) return null;
  const item = goalClass(goal);
  return <View testID="practice-goal-label" style={{ gap: space.xs }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: compact ? space.xs : space.sm }}>
      <Text style={{ ...type.caption, color: colors.ink, fontWeight: '600', paddingHorizontal: compact ? 6 : 10, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.soft }}>{item.name}</Text>
      <Text style={compact ? type.caption : type.small}>{target ? '목표 ' : ''}1분 30초 · {goal.sentences}문장</Text>
    </View>
    {hint && !compact ? <Text style={type.small}>{item.hint}</Text> : null}
  </View>;
}
export function RecordingFacts({ durationMs, transcript, goal }: { durationMs?: number | null; transcript?: string; goal?: PracticeGoal | null }) {
  const duration = recordingDuration(durationMs), count = estimateSpokenSentences(transcript ?? '');
  if (!duration && !count && !goal) return null;
  return <View testID="recording-facts" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingVertical: space.sm }}>
    {goal ? <Text style={{ ...type.caption, color: colors.ink, backgroundColor: colors.soft, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 4 }}>{goalClass(goal).name}</Text> : null}
    {duration || count ? <Text style={type.small}>{[duration ? `녹음 ${duration}` : '', count ? `약 ${count}문장` : ''].filter(Boolean).join(' · ')}</Text> : null}
  </View>;
}
export function LevelUpSuggestionBanner({ db, userId, refreshKey = 0, compact = false }: { db: IDatabase; userId: string; refreshKey?: number | string; compact?: boolean }) {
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
      .then(rows => { if (alive) setRec(shouldRecommendLevelUp(currentGoal, rows)); })
      .catch(() => { if (alive) setRec(null); });
    return () => { alive = false; };
  }, [db, userId, context.available, context.ready, context.goal, refreshKey]);

  if (doneName) {
    return <View testID="practice-level-up-done" style={{ padding: compact ? space.sm : space.md, borderRadius: radius.md, backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.line }}>
      <Text style={type.small}>{doneName}으로 목표 반을 올렸어요. 다음 답변부터 새 기준으로 코칭해 드릴게요.</Text>
    </View>;
  }
  if (!rec || !context.goal) return null;
  const currentName = goalClass(context.goal).name;
  const accept = async () => {
    if (busy) return;
    setBusy(true); setErr(false);
    try { await context.save(rec.nextClassId); setDoneName(rec.nextClassName); setRec(null); }
    catch { setErr(true); }
    finally { setBusy(false); }
  };
  return <View testID="practice-level-up-banner" style={{ padding: compact ? space.sm : space.md, borderRadius: radius.md, backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.line, gap: space.sm }}>
    <Text style={type.small}>최근 3회 모두 {currentName} 목표({context.goal.sentences}문장)를 넘겼어요. {rec.nextClassName}({rec.nextSentences}문장)으로 올려볼까요?</Text>
    {err ? <Text accessibilityRole="alert" style={{ ...type.caption, color: colors.danger }}>반을 변경하지 못했어요. 다시 눌러 주세요.</Text> : null}
    <ActionButton testID="practice-level-up-accept" label={`${rec.nextClassName}으로 올리기`} variant="secondary" busy={busy} disabled={busy} onPress={() => void accept()} style={{ alignSelf: 'flex-start', minHeight: 40, paddingVertical: 6, paddingHorizontal: 12 }} />
  </View>;
}
