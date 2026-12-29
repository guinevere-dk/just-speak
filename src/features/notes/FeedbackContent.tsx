import React, { useState } from 'react';
import { PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react-native';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../../ai/contracts';
import { MetaTag, SurfaceCard } from '../../components/ui';
import { colors, iconSpec, radius, spacing, typography } from '../../theme/tokens';
import { getQuestionFitCopy } from '../ux/learnerCopy';
import { AtomicFeedbackItem, normalizeFeedbackToAtomicItems } from './atomicFeedback';

export function parseStored<T>(json: string | null | undefined): T | null {
  try { return json ? JSON.parse(json) : null; } catch { return null; }
}

export function AnalysisContent({ analysis: a }: { analysis: PracticeAnalysisOutput | null }) {
  if (!a) return <Text style={styles.emptyText}>저장된 코칭이 없어요.</Text>;

  return (
    <View style={styles.container}>
      {a.provider_metadata?.provider === 'gateway_mock' ? (
        <Text style={styles.mockBadge}>예시 코칭이며 실제 음성 분석 결과가 아닙니다.</Text>
      ) : null}

      {a.question_fit ? (
        <View style={styles.fitRow}>
          <MetaTag label={getQuestionFitCopy(a.question_fit)} tone="sage" />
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
            <SurfaceCard key={i} compact style={styles.itemCard}>
              <Text style={styles.originalQuote}>"{c.original_quote}"</Text>
              <Text style={styles.suggestedCorrection}>→ {c.suggested_correction}</Text>
              <Text style={styles.correctionReason}>{c.reason_ko}</Text>
            </SurfaceCard>
          ))}
        </View>
      ) : null}

      {a.better_expressions && a.better_expressions.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>추천 표현</Text>
          {a.better_expressions.map((e, i) => (
            <SurfaceCard key={'expression' + i} compact style={styles.itemCard}>
              <Text style={styles.expressionTitle}>{e.english_expression}</Text>
              <Text style={styles.expressionMeaning}>{e.meaning_ko}</Text>
              {e.usage_example ? (
                <Text style={styles.expressionExample}>{e.usage_example}</Text>
              ) : null}
            </SurfaceCard>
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
      <SurfaceCard>
        <Text style={styles.scriptText}>{answer?.answer || '저장된 추천 답변이 없어요.'}</Text>
      </SurfaceCard>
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
            <SurfaceCard key={i} compact style={styles.itemCard}>
              <Text style={styles.expressionTitle}>{e.english_expression}</Text>
              <Text style={styles.expressionMeaning}>{e.meaning_ko}</Text>
              {e.usage_example ? (
                <Text style={styles.expressionExample}>{e.usage_example}</Text>
              ) : null}
            </SurfaceCard>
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

export function FeedbackCarousel({
  analysis,
  answer,
}: {
  analysis: PracticeAnalysisOutput | null;
  answer: AnswerGenerationOutput | null;
}) {
  const [index, setIndex] = useState(0);

  const items: Array<{ id: string; category: string; title?: string; content: React.ReactNode }> = [];

  if (answer?.schema_version === '1.1') {
    for (const item of normalizeFeedbackToAtomicItems(answer)) {
      items.push({ id: item.key, category: item.title, content: AtomicFeedbackBody({ item }) });
    }
  } else {
    if (analysis?.attempt_summary && !analysis.question_fit) {
      items.push({ id: 'summary', category: '답변 요약', content: <Text style={styles.cardBody}>{analysis.attempt_summary}</Text> });
    }

    if (analysis?.question_fit) {
      items.push({
        id: 'fit',
        category: '질문 적합도',
        title: getQuestionFitCopy(analysis.question_fit),
        content: analysis.attempt_summary ? (
          <Text style={styles.cardBody}>{analysis.attempt_summary}</Text>
        ) : null,
      });
    }

    if (analysis?.maintained_strengths && analysis.maintained_strengths.length > 0) {
      items.push({
        id: 'strengths',
        category: '잘한 점',
        content: (
          <View style={styles.bulletList}>
            {analysis.maintained_strengths.map((s, i) => (
              <Text key={i} style={styles.bulletItem}>• {s}</Text>
            ))}
          </View>
        ),
      });
    }

    if (analysis?.assistance_note) {
      items.push({ id: 'assistance', category: '연습 도움', content: <Text style={styles.cardBody}>{analysis.assistance_note}</Text> });
    }

    if (analysis?.improvements_from_baseline && analysis.improvements_from_baseline.length > 0) {
      items.push({
        id: 'improvements',
        category: '나아진 점',
        content: (
          <View style={styles.bulletList}>
            {analysis.improvements_from_baseline.map((s, i) => (
              <Text key={i} style={styles.bulletItem}>• {s}</Text>
            ))}
          </View>
        ),
      });
    }

    if (analysis?.evidence_backed_corrections && analysis.evidence_backed_corrections.length > 0) {
      items.push({
        id: 'corrections',
        category: '표현 교정',
        content: (
          <View style={styles.correctionsList}>
            {analysis.evidence_backed_corrections.map((c, i) => (
              <View key={i} style={styles.correctionItem}>
                <Text style={styles.originalQuote}>"{c.original_quote}"</Text>
                <Text style={styles.suggestedCorrection}>→ {c.suggested_correction}</Text>
                <Text style={styles.correctionReason}>{c.reason_ko}</Text>
              </View>
            ))}
          </View>
        ),
      });
    }

    if (answer?.coach_notes && answer.coach_notes.length > 0) {
      items.push({
        id: 'coach_notes',
        category: '코칭 노트',
        content: (
          <View style={styles.coachList}>
            {answer.coach_notes.map((n, i) => (
              <View key={i} style={styles.coachItem}>
                <Text style={styles.coachMessage}>{n.message_ko}</Text>
                {n.evidence_quote ? <Text style={styles.coachEvidence}>"{n.evidence_quote}"</Text> : null}
              </View>
            ))}
          </View>
        ),
      });
    }

    if (analysis?.next_focus_point || analysis?.next_practice_suggestion) {
      items.push({
        id: 'next_focus',
        category: '다음 연습 팁',
        content: (
          <Text style={styles.cardBody}>
            {[analysis.next_focus_point, analysis.next_practice_suggestion].filter(Boolean).join('\n')}
          </Text>
        ),
      });
    }

    if (analysis?.used_learned_expressions?.length) {
      items.push({ id: 'used_expressions', category: '사용한 학습 표현', content: <Text style={styles.cardBody}>{analysis.used_learned_expressions.join(' · ')}</Text> });
    }

    if (analysis?.comparison_evidence?.length) {
      items.push({
        id: 'comparison',
        category: '답변 비교',
        content: (
          <View style={styles.bulletList}>
            {analysis.comparison_evidence.map((e, i) => (
              <Text key={i} style={styles.bulletItem}>처음: {e.before_quote}{'\n'}연습 후: {e.after_quote}</Text>
            ))}
          </View>
        ),
      });
    }

    if (answer?.follow_up_question) {
      items.push({
        id: 'follow_up',
        category: '이어지는 질문',
        content: <Text style={styles.cardBody}>{answer.follow_up_question}</Text>,
      });
    }
  }

  if (items.length === 0) {
    return (
      <View style={styles.feedbackContainer}>
        <View style={styles.carouselHeader}>
          <Text style={styles.sectionHeaderTitle}>AI 코칭</Text>
        </View>
        <SurfaceCard style={styles.carouselCard}>
          <Text style={styles.emptyText}>저장된 코칭이 없어요.</Text>
        </SurfaceCard>
      </View>
    );
  }

  const safeIndex = Math.min(Math.max(0, index), items.length - 1);
  const currentItem = items[safeIndex];

  const goPrev = () => { if (safeIndex > 0) setIndex(safeIndex - 1); };
  const goNext = () => { if (safeIndex < items.length - 1) setIndex(safeIndex + 1); };

  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) =>
      Math.abs(gesture.dx) > 15 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx < -35) goNext();
      else if (gesture.dx > 35) goPrev();
    },
  });

  return (
    <View style={styles.feedbackContainer} testID="feedback-carousel">
      {analysis?.provider_metadata?.provider === 'gateway_mock' || answer?.provider_metadata?.provider === 'gateway_mock' ? (
        <Text style={styles.mockBadge}>예시 코칭이며 실제 음성 분석 결과가 아닙니다.</Text>
      ) : null}
      <View style={styles.carouselHeader}>
        <Text style={styles.sectionHeaderTitle}>AI 코칭</Text>
        <View style={styles.carouselNavRow}>
          <TouchableOpacity
            onPress={goPrev}
            disabled={safeIndex <= 0}
            accessibilityLabel="이전 코칭"
            accessibilityRole="button"
            testID="feedback-prev-btn"
            style={[styles.carouselArrowBtn, safeIndex <= 0 && styles.carouselArrowDisabled]}
          >
            <ChevronLeft
              size={iconSpec.size.md}
              strokeWidth={iconSpec.strokeWidth}
              color={safeIndex <= 0 ? colors.disabledText : colors.textPrimary}
            />
          </TouchableOpacity>
          <Text style={styles.carouselIndicator} testID="feedback-indicator">
            {safeIndex + 1} / {items.length}
          </Text>
          <TouchableOpacity
            onPress={goNext}
            disabled={safeIndex >= items.length - 1}
            accessibilityLabel="다음 코칭"
            accessibilityRole="button"
            testID="feedback-next-btn"
            style={[styles.carouselArrowBtn, safeIndex >= items.length - 1 && styles.carouselArrowDisabled]}
          >
            <ChevronRight
              size={iconSpec.size.md}
              strokeWidth={iconSpec.strokeWidth}
              color={safeIndex >= items.length - 1 ? colors.disabledText : colors.textPrimary}
            />
          </TouchableOpacity>
        </View>
      </View>

      <SurfaceCard {...panResponder.panHandlers} style={styles.carouselCard} testID="feedback-current-card">
        <View testID="feedback-card-body" style={styles.carouselBody}>
          <View style={styles.cardHeader}>
            <MetaTag label={currentItem.category} tone="neutral" />
          </View>
          {currentItem.title ? (
            <Text style={styles.cardTitle}>{currentItem.title}</Text>
          ) : null}
          {currentItem.content}
        </View>
        {items.length > 1 ? (
          <View testID="feedback-page-dots" style={styles.pageDots}>
            {items.map((entry, dotIdx) => (
              <View
                key={entry.id}
                style={[styles.pageDot, dotIdx === safeIndex && styles.pageDotActive]}
              />
            ))}
          </View>
        ) : null}
      </SurfaceCard>
    </View>
  );
}

export function AtomicFeedbackBody({
  item,
  showSourceQuote = true,
}: {
  item: AtomicFeedbackItem;
  /** Mandatory reveal uses the highlighted transcript as its canonical source. */
  showSourceQuote?: boolean;
}) {
  return item.sourceQuote || item.improvedExpression ? (
    <View style={styles.atomicBody}>
      {showSourceQuote && item.sourceQuote ? (
        <View style={styles.atomicPair} testID="atomic-source-fallback">
          <Text style={styles.atomicLabel}>원문</Text>
          <Text style={styles.originalQuote}>"{item.sourceQuote}"</Text>
        </View>
      ) : null}
      {item.improvedExpression ? (
        <View style={styles.atomicPair}>
          <Text style={styles.atomicLabel}>추천</Text>
          <Text style={styles.suggestedCorrection}>{item.improvedExpression}</Text>
        </View>
      ) : null}
      <Text style={styles.cardBody}>{item.explanation}</Text>
    </View>
  ) : (
    <Text style={styles.cardBody}>{item.explanation}</Text>
  );
}

export function CompactExpressionsList({
  expressions,
}: {
  expressions: Array<{
    english_expression: string;
    meaning_ko: string;
    usage_example?: string;
    source_type?: string;
    source_group?: 'answer' | 'analysis';
  }>;
}) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  if (!expressions || expressions.length === 0) {
    return (
      <View style={styles.expressionsContainer}>
        <Text style={styles.sectionHeaderTitle}>익힐 표현</Text>
        <SurfaceCard style={styles.emptyCard}>
          <Text style={styles.emptyText}>저장된 표현이 없어요.</Text>
        </SurfaceCard>
      </View>
    );
  }

  return (
    <View style={styles.expressionsContainer} testID="compact-expressions-list">
      <Text style={styles.sectionHeaderTitle}>익힐 표현</Text>
      <SurfaceCard padded={false} style={styles.expressionsCard}>
        {expressions.map((exp, idx) => {
          const isExpanded = expandedIndex === idx;
          const isLast = idx === expressions.length - 1;
          return (
            <View key={idx} style={[styles.expressionRowWrap, !isLast && styles.expressionRowBorder]}>
              <TouchableOpacity
                onPress={() => setExpandedIndex(isExpanded ? null : idx)}
                accessibilityRole="button"
                accessibilityLabel={`${exp.english_expression}, 뜻: ${exp.meaning_ko}`}
                accessibilityState={{ expanded: isExpanded }}
                style={[styles.compactRow, isExpanded && { flexDirection: 'column', alignItems: 'stretch', gap: spacing.sm }]}
                testID={`expression-row-${idx}`}
              >
                <Text style={[styles.expressionEnglish, isExpanded && { flex: 0 }]} numberOfLines={isExpanded ? undefined : 1}>
                  {exp.english_expression}
                </Text>
                <View style={[styles.expressionRightCol, isExpanded && { maxWidth: '100%' }]}>
                  <Text style={[styles.expressionMeaning, { flexShrink: 1 }, isExpanded && { flex: 1 }]} numberOfLines={isExpanded ? undefined : 1}>
                    {exp.meaning_ko}
                  </Text>
                  {isExpanded ? (
                    <ChevronUp size={iconSpec.size.xs} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
                  ) : (
                    <ChevronDown size={iconSpec.size.xs} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
                  )}
                </View>
              </TouchableOpacity>
              {isExpanded ? (
                <View style={styles.expressionExpanded}>
                  {exp.usage_example ? (
                    <Text style={styles.expressionExample}>예문: {exp.usage_example}</Text>
                  ) : null}
                  {exp.source_type ? (
                    <Text style={styles.expressionExample}>
                      출처: {exp.source_type === 'user_actual_expression' ? '내 표현' : 'AI 추천'} · {exp.source_group === 'analysis' ? '코칭' : '답변 추천'}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </SurfaceCard>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  emptyText: {
    ...typography.body,
    color: colors.textMuted,
  },
  mockBadge: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  fitRow: {
    flexDirection: 'row',
  },
  summaryCard: {
    backgroundColor: colors.bgSurfaceSubtle,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  summaryText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  assistanceText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  sectionBlock: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  bulletItem: {
    ...typography.body,
    color: colors.textPrimary,
  },
  itemCard: {
    gap: spacing.xs,
  },
  originalQuote: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  suggestedCorrection: {
    ...typography.bodyStrong,
    fontSize: 16,
    lineHeight: 24,
    color: colors.brandPrimary,
  },
  correctionReason: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  expressionTitle: {
    ...typography.cardTitle,
    color: colors.brandPrimary,
  },
  expressionMeaning: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  expressionExample: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  usedExpressions: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  comparisonCard: {
    backgroundColor: colors.bgSurfaceSubtle,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  compareBefore: {
    ...typography.caption,
    color: colors.textMuted,
  },
  compareAfter: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  focusCard: {
    backgroundColor: colors.brandPrimarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  focusTitle: {
    ...typography.caption,
    color: colors.brandPrimary,
    fontWeight: '700',
  },
  focusText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  scriptText: {
    fontSize: 17,
    lineHeight: 28,
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  coachCard: {
    backgroundColor: colors.bgSurfaceSubtle,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  coachMessage: {
    ...typography.body,
    color: colors.textPrimary,
  },
  coachEvidence: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  followUpCard: {
    backgroundColor: colors.bgSurfaceSubtle,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  followUpTitle: {
    ...typography.caption,
    color: colors.brandPrimary,
    fontWeight: '700',
  },
  followUpText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  feedbackContainer: {
    gap: spacing.sm,
  },
  sectionHeaderTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  carouselHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  carouselNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  carouselArrowBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgSurfaceSubtle,
  },
  carouselArrowDisabled: {
    opacity: 0.4,
  },
  carouselIndicator: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    paddingHorizontal: spacing.xs,
  },
  carouselCard: {
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  carouselBody: {
    minHeight: 200,
    gap: spacing.sm,
    justifyContent: 'flex-start',
  },
  pageDots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: spacing.xs,
  },
  pageDot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  pageDotActive: {
    width: 16,
    backgroundColor: colors.brandPrimary,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  cardBody: {
    ...typography.body,
    color: colors.textPrimary,
  },
  bulletList: {
    gap: spacing.xs,
  },
  correctionsList: {
    gap: spacing.sm,
  },
  correctionItem: {
    backgroundColor: colors.bgSurfaceSubtle,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 2,
  },
  atomicBody: {
    gap: spacing.sm,
  },
  atomicPair: {
    gap: 2,
  },
  atomicLabel: {
    ...typography.micro,
    color: colors.textMuted,
    fontWeight: '700',
  },
  coachList: {
    gap: spacing.xs,
  },
  coachItem: {
    gap: 2,
  },
  expressionsContainer: {
    gap: spacing.sm,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  expressionsCard: {
    overflow: 'hidden',
  },
  expressionRowWrap: {
    backgroundColor: colors.bgSurface,
  },
  expressionRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 50,
  },
  expressionEnglish: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    flex: 1,
    paddingRight: spacing.sm,
  },
  expressionRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '50%',
  },
  expressionExpanded: {
    backgroundColor: colors.bgSurfaceSubtle,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
});
