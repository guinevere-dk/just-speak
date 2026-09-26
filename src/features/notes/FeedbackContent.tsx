import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../../ai/contracts';
import { colors, radius, space, type } from '../../ui/theme';
import { getQuestionFitCopy } from '../ux/learnerCopy';

export function parseStored<T>(json: string | null | undefined): T | null {
  try { return json ? JSON.parse(json) : null; } catch { return null; }
}

export function AnalysisContent({ analysis: a }: { analysis: PracticeAnalysisOutput | null }) {
  if (!a) return <Text style={styles.emptyText}>저장된 피드백이 없어요.</Text>;

  return (
    <View style={styles.container}>
      <Text style={styles.disclaimerText}>
        말한 내용을 글로 옮긴 뒤 만든 피드백입니다. 발음과 억양은 평가하지 않습니다.
      </Text>
      {a.provider_metadata?.provider === 'gateway_mock' ? (
        <Text style={styles.mockBadge}>예시 피드백이며 실제 음성 분석 결과가 아닙니다.</Text>
      ) : null}

      {a.question_fit ? (
        <View style={styles.fitRow}>
          <View style={styles.fitBadge}>
            <Text style={styles.fitBadgeText}>{getQuestionFitCopy(a.question_fit)}</Text>
          </View>
        </View>
      ) : null}

      {a.attempt_summary ? (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryText}>{a.attempt_summary}</Text>
        </View>
      ) : null}

      {a.assistance_note ? (
        <Text style={styles.assistanceText}>{a.assistance_note}</Text>
      ) : null}

      {a.maintained_strengths && a.maintained_strengths.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>잘한 점</Text>
          {a.maintained_strengths.map((s, i) => (
            <Text key={'strength' + i} style={styles.bulletItem}>• {s}</Text>
          ))}
        </View>
      ) : null}

      {a.improvements_from_baseline && a.improvements_from_baseline.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>나아진 점</Text>
          {a.improvements_from_baseline.map((s, i) => (
            <Text key={'improvement' + i} style={styles.bulletItem}>• {s}</Text>
          ))}
        </View>
      ) : null}

      {a.evidence_backed_corrections && a.evidence_backed_corrections.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>표현 교정</Text>
          {a.evidence_backed_corrections.map((c, i) => (
            <View key={i} style={styles.correctionCard}>
              <Text style={styles.originalQuote}>"{c.original_quote}"</Text>
              <Text style={styles.suggestedCorrection}>→ {c.suggested_correction}</Text>
              <Text style={styles.correctionReason}>{c.reason_ko}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {a.better_expressions && a.better_expressions.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>추천 표현</Text>
          {a.better_expressions.map((e, i) => (
            <View key={'expression' + i} style={styles.expressionCard}>
              <Text style={styles.expressionTitle}>{e.english_expression}</Text>
              <Text style={styles.expressionMeaning}>{e.meaning_ko}</Text>
              {e.usage_example ? (
                <Text style={styles.expressionExample}>{e.usage_example}</Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {a.used_learned_expressions && a.used_learned_expressions.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>사용한 학습 표현</Text>
          <Text style={styles.usedExpressions}>{a.used_learned_expressions.join(' · ')}</Text>
        </View>
      ) : null}

      {a.comparison_evidence && a.comparison_evidence.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>답변 비교</Text>
          {a.comparison_evidence.map((e, i) => (
            <View key={'evidence' + i} style={styles.comparisonCard}>
              <Text style={styles.compareBefore}>처음: {e.before_quote}</Text>
              <Text style={styles.compareAfter}>연습 후: {e.after_quote}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {a.next_focus_point || a.next_practice_suggestion ? (
        <View style={styles.focusCard}>
          <Text style={styles.focusTitle}>다음 연습 팁</Text>
          <Text style={styles.focusText}>{a.next_focus_point || a.next_practice_suggestion}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function RecommendedContent({ answer }: { answer: AnswerGenerationOutput | null }) {
  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>추천 답변</Text>
      <View style={styles.scriptCard}>
        <Text style={styles.scriptText}>{answer?.answer || '저장된 추천 답변이 없어요.'}</Text>
      </View>
      {answer?.provider_metadata?.provider === 'gateway_mock' ? (
        <Text style={styles.mockBadge}>예시 응답이며 실제 음성 분석 결과가 아닙니다.</Text>
      ) : null}

      {answer?.coach_notes && answer.coach_notes.length > 0 ? (
        <View style={styles.sectionBlock}>
          {answer.coach_notes.map((note, i) => (
            <View key={'coach' + i} style={styles.coachCard}>
              <Text style={styles.coachMessage}>{note.message_ko}</Text>
              {note.evidence_quote ? (
                <Text style={styles.coachEvidence}>"{note.evidence_quote}"</Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {answer?.expressions && answer.expressions.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>주요 표현</Text>
          {answer.expressions.map((e, i) => (
            <View key={i} style={styles.expressionCard}>
              <Text style={styles.expressionTitle}>{e.english_expression}</Text>
              <Text style={styles.expressionMeaning}>{e.meaning_ko}</Text>
              {e.usage_example ? (
                <Text style={styles.expressionExample}>{e.usage_example}</Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {answer?.follow_up_question ? (
        <View style={styles.followUpCard}>
          <Text style={styles.followUpTitle}>이어지는 질문</Text>
          <Text style={styles.followUpText}>{answer.follow_up_question}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
  emptyText: {
    ...type.body,
    color: colors.muted,
  },
  disclaimerText: {
    ...type.caption,
    color: colors.muted,
    lineHeight: 18,
  },
  mockBadge: {
    ...type.caption,
    color: colors.muted,
    fontStyle: 'italic',
  },
  fitRow: {
    flexDirection: 'row',
  },
  fitBadge: {
    backgroundColor: colors.successSoft,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  fitBadgeText: {
    ...type.caption,
    color: colors.success,
    fontWeight: '700',
  },
  summaryCard: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.md,
  },
  summaryText: {
    ...type.body,
    color: colors.ink,
  },
  assistanceText: {
    ...type.small,
    color: colors.muted,
  },
  sectionBlock: {
    gap: space.sm,
    marginTop: space.xs,
  },
  sectionTitle: {
    ...type.heading,
    fontSize: 16,
    color: colors.ink,
  },
  bulletItem: {
    ...type.body,
    color: colors.ink,
    lineHeight: 24,
  },
  correctionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    gap: 4,
  },
  originalQuote: {
    ...type.small,
    color: colors.muted,
    textDecorationLine: 'line-through',
  },
  suggestedCorrection: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.primary,
  },
  correctionReason: {
    ...type.small,
    color: colors.inkSubtle,
  },
  expressionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    gap: 4,
  },
  expressionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary,
  },
  expressionMeaning: {
    ...type.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.ink,
  },
  expressionExample: {
    ...type.small,
    color: colors.muted,
    fontStyle: 'italic',
  },
  usedExpressions: {
    ...type.body,
    color: colors.ink,
    fontWeight: '600',
  },
  comparisonCard: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.md,
    gap: 4,
  },
  compareBefore: {
    ...type.small,
    color: colors.muted,
  },
  compareAfter: {
    ...type.body,
    color: colors.ink,
    fontWeight: '600',
  },
  focusCard: {
    backgroundColor: colors.soft,
    borderRadius: radius.md,
    padding: space.md,
    gap: 4,
  },
  focusTitle: {
    ...type.small,
    color: colors.primary,
    fontWeight: '700',
  },
  focusText: {
    ...type.body,
    color: colors.ink,
  },
  scriptCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
  },
  scriptText: {
    fontSize: 17,
    lineHeight: 28,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  coachCard: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.md,
    gap: 4,
  },
  coachMessage: {
    ...type.body,
    color: colors.ink,
  },
  coachEvidence: {
    ...type.small,
    color: colors.muted,
    fontStyle: 'italic',
  },
  followUpCard: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.md,
    gap: 4,
  },
  followUpTitle: {
    ...type.small,
    color: colors.primary,
    fontWeight: '700',
  },
  followUpText: {
    ...type.body,
    color: colors.ink,
  },
});
