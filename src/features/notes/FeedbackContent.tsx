import React from 'react';
import { Text, View } from 'react-native';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../../ai/contracts';
import { ui } from '../../ui/primitives';
import { getQuestionFitCopy } from '../ux/learnerCopy';

export function parseStored<T>(json: string | null | undefined): T | null {
  try { return json ? JSON.parse(json) : null; } catch { return null; }
}
export function AnalysisContent({ analysis: a }: { analysis: PracticeAnalysisOutput | null }) {
  if (!a) return <Text style={ui.muted}>저장된 피드백이 없어요.</Text>;
  return <View style={{ gap: 12 }}>
    <Text style={ui.muted}>말한 내용을 글로 옮긴 뒤 만든 피드백입니다. 발음과 억양은 평가하지 않습니다.</Text>
    {a.provider_metadata?.provider === 'gateway_mock' ? <Text style={ui.muted}>예시 피드백이며 실제 음성 분석 결과가 아닙니다.</Text> : null}
    {a.question_fit ? <Text style={ui.heading}>{getQuestionFitCopy(a.question_fit)}</Text> : null}
    {a.attempt_summary ? <Text style={ui.body}>{a.attempt_summary}</Text> : null}
    {a.assistance_note ? <Text style={ui.muted}>{a.assistance_note}</Text> : null}
    {a.maintained_strengths?.map((s, i) => <Text key={'strength' + i} style={ui.body}>{s}</Text>)}
    {a.improvements_from_baseline?.map((s, i) => <Text key={'improvement' + i} style={ui.body}>{s}</Text>)}
    {a.evidence_backed_corrections?.map((c, i) => <View key={i} style={ui.section}>
      <Text style={ui.muted}>{c.original_quote}</Text><Text style={ui.heading}>{c.suggested_correction}</Text><Text style={ui.body}>{c.reason_ko}</Text>
    </View>)}
    {a.better_expressions?.map((e, i) => <View key={'expression' + i}><Text style={ui.heading}>{e.english_expression}</Text><Text style={ui.body}>{e.meaning_ko}</Text><Text style={ui.muted}>{e.usage_example}</Text></View>)}
    {a.used_learned_expressions?.length ? <Text style={ui.body}>{a.used_learned_expressions.join(' · ')}</Text> : null}
    {a.comparison_evidence?.map((e, i) => <View key={'evidence' + i}><Text style={ui.muted}>처음 답변: {e.before_quote}</Text><Text style={ui.body}>연습 후 답변: {e.after_quote}</Text></View>)}
    {a.next_focus_point || a.next_practice_suggestion ? <Text style={ui.body}>{a.next_focus_point || a.next_practice_suggestion}</Text> : null}
  </View>;
}
export function RecommendedContent({ answer }: { answer: AnswerGenerationOutput | null }) {
  return <View style={{ gap: 16 }}>
    <Text style={ui.heading}>추천 답변</Text><Text style={ui.body}>{answer?.answer || '저장된 추천 답변이 없어요.'}</Text>
    {answer?.provider_metadata?.provider === 'gateway_mock' ? <Text style={ui.muted}>예시 응답이며 실제 음성 분석 결과가 아닙니다.</Text> : null}
    {answer?.coach_notes?.map((note, i) => <View key={'coach' + i}><Text style={ui.body}>{note.message_ko}</Text>{note.evidence_quote ? <Text style={ui.muted}>{note.evidence_quote}</Text> : null}</View>)}
    {answer?.expressions?.map((e, i) => <View key={i} style={ui.section}><Text style={ui.heading}>{e.english_expression}</Text><Text style={ui.body}>{e.meaning_ko}</Text>{e.usage_example ? <Text style={ui.muted}>{e.usage_example}</Text> : null}</View>)}
    {answer?.follow_up_question ? <Text style={ui.body}>{answer.follow_up_question}</Text> : null}
  </View>;
}
