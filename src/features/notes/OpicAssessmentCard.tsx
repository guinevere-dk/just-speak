import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  MockExamAssessmentSummary,
  OPIC_METRIC_LABELS,
  OPIC_METRIC_ORDER,
  OpicAssessment,
  OpicGrade,
  OpicMetricKey,
} from '../../domain/opicAssessment';
import { Icon } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';

function badgeColors(grade: OpicGrade): { bg: string; border: string; text: string } {
  if (grade === 'AL' || grade === 'IH') {
    return { bg: colors.accentSoft, border: colors.accent, text: colors.accentButton };
  }
  if (grade === 'IM1' || grade === 'IM2' || grade === 'IM3') {
    return { bg: colors.soft, border: colors.primary, text: colors.ink };
  }
  return { bg: colors.surfaceSubtle, border: colors.line, text: colors.inkSubtle };
}

function barColor(score: number): string {
  if (score >= 78) return colors.accent;
  if (score >= 55) return colors.ink;
  return colors.muted;
}

export function OpicGradeBadge({
  grade,
  compact = false,
  testID,
}: {
  grade: OpicGrade;
  compact?: boolean;
  testID?: string;
}) {
  const palette = badgeColors(grade);
  return (
    <View
      testID={testID}
      style={[
        styles.gradeBadge,
        compact && styles.gradeBadgeCompact,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.gradeBadgeText, compact && styles.gradeBadgeTextCompact, { color: palette.text }]}>
        {grade}
      </Text>
    </View>
  );
}

function MetricProgressRow({
  metricKey,
  score,
  comment,
}: {
  metricKey: OpicMetricKey;
  score: number;
  comment: string;
}) {
  const label = OPIC_METRIC_LABELS[metricKey];
  const fillWidth = `${Math.max(4, Math.min(100, Math.round(score)))}%` as `${number}%`;
  return (
    <View style={styles.metricRow}>
      <View style={styles.metricHeader}>
        <Text style={styles.metricTitle}>{label.title}</Text>
        <Text style={styles.metricScore}>{score}점</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: fillWidth, backgroundColor: barColor(score) }]} />
      </View>
      <Text style={styles.metricComment}>{comment}</Text>
    </View>
  );
}

export function OpicAssessmentCard({
  assessment,
  defaultExpanded = false,
  testID = 'opic-assessment-card',
}: {
  assessment: OpicAssessment;
  defaultExpanded?: boolean;
  testID?: string;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const isAl = assessment.estimatedGrade === 'AL' || !assessment.nextGradeTarget;
  const tipHeading = isAl
    ? '최고 등급 달성 · AL 유지 팁'
    : `다음 등급(${assessment.nextGradeTarget}) 공략 팁`;

  return (
    <View testID={testID} style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.titleRow}>
          <Text style={styles.eyebrow}>예상 OPIc 등급</Text>
          {assessment.isMixedKorean ? (
            <Text style={styles.mixedTag}>한국어 혼용</Text>
          ) : null}
        </View>
        <OpicGradeBadge grade={assessment.estimatedGrade} testID={`${testID}-grade`} />
      </View>

      <Text style={styles.summaryText}>{assessment.gradeSummary}</Text>

      <TouchableOpacity
        testID={`${testID}-toggle`}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(v => !v)}
        style={styles.toggleRow}
      >
        <Text style={styles.toggleText}>
          {expanded ? '4대 역량 상세 접기' : '4대 역량 상세 보기'}
        </Text>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.ink} />
      </TouchableOpacity>

      {expanded ? (
        <View testID={`${testID}-details`} style={styles.detailsWrap}>
          <View style={styles.metricsList}>
            {OPIC_METRIC_ORDER.map(key => (
              <MetricProgressRow
                key={key}
                metricKey={key}
                score={assessment.metrics[key].score}
                comment={assessment.metrics[key].comment}
              />
            ))}
          </View>
          <View style={styles.tipBox}>
            <Text style={styles.tipTitle}>{tipHeading}</Text>
            <Text style={styles.tipBody}>{assessment.nextStepAction}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function MockExamAssessmentHeroCard({
  summary,
  testID = 'mock-exam-assessment-hero',
}: {
  summary: MockExamAssessmentSummary;
  testID?: string;
}) {
  const isAl = summary.estimatedGrade === 'AL' || !summary.nextGradeTarget;
  const tipHeading = isAl
    ? '최고 등급 달성 · AL 유지 팁'
    : `다음 등급(${summary.nextGradeTarget}) 핵심 개선점`;

  return (
    <View testID={testID} style={styles.heroCard}>
      <View style={styles.heroHeader}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.eyebrow}>모의시험 종합 예상 등급</Text>
          <Text style={styles.heroSubMeta}>
            AI 분석 완료 {summary.assessedCount}문항 기준
            {summary.isMixedKorean ? ' · 한국어 혼용 구간 반영' : ''}
          </Text>
        </View>
        <OpicGradeBadge grade={summary.estimatedGrade} testID={`${testID}-grade`} />
      </View>

      <Text style={styles.summaryText}>{summary.gradeSummary}</Text>

      <View style={styles.sectionDivider} />

      <View style={styles.metricsList}>
        {OPIC_METRIC_ORDER.map(key => (
          <MetricProgressRow
            key={key}
            metricKey={key}
            score={summary.metrics[key].score}
            comment={summary.metrics[key].comment}
          />
        ))}
      </View>

      <View style={styles.tipBox}>
        <Text style={styles.tipTitle}>{tipHeading}</Text>
        <Text style={styles.tipBody}>{summary.nextStepAction}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    gap: space.sm,
    marginBottom: space.md,
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    gap: space.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    flexWrap: 'wrap',
  },
  eyebrow: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  heroSubMeta: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  mixedTag: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    color: colors.warning,
    backgroundColor: colors.soft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  gradeBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeBadgeCompact: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
  },
  gradeBadgeText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  gradeBadgeTextCompact: {
    fontSize: 12,
    lineHeight: 16,
  },
  summaryText: {
    ...type.small,
    color: colors.inkSubtle,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.lineSubtle,
  },
  toggleText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.ink,
  },
  detailsWrap: {
    gap: space.sm,
    paddingTop: space.xs,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: colors.lineSubtle,
  },
  metricsList: {
    gap: space.sm,
  },
  metricRow: {
    gap: 4,
  },
  metricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.ink,
  },
  metricScore: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colors.inkSubtle,
  },
  progressTrack: {
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceSubtle,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.full,
  },
  metricComment: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
  },
  tipBox: {
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.sm,
    gap: 2,
  },
  tipTitle: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    color: colors.accentButton,
  },
  tipBody: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
  },
});
