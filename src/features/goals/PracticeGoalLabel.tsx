import React from 'react';
import { Text, View } from 'react-native';
import { goalClass, PracticeGoal, recordingDuration, estimateSpokenSentences } from '../../domain/practiceGoal';
import { colors, radius, space, type } from '../../ui/theme';
const compactHints = ['짧은 사실 한 문장씩', '일상과 간단한 이유', '상황·사건·결과·느낌', '반복 없이 자연스럽게'];

export function PracticeGoalLabel({ goal, hint = false, target = false, compact = false }: { goal?: PracticeGoal | null; hint?: boolean; target?: boolean; compact?: boolean }) {
  if (!goal) return null;
  const item = goalClass(goal);
  return <View testID="practice-goal-label" style={{ gap: space.xs }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: compact ? space.xs : space.sm }}>
      <Text style={{ ...type.caption, color: colors.ink, fontWeight: '600', paddingHorizontal: compact ? 6 : 10, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.soft }}>{item.name}</Text>
      <Text style={compact ? type.caption : type.small}>{target ? '목표 ' : ''}1분 30초 · {goal.sentences}문장</Text>
      {hint && compact ? <Text style={type.caption} accessibilityLabel={item.hint}>· {compactHints[goal.classId - 1]}</Text> : null}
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
