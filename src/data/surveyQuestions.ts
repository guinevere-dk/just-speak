import type { QuestionCatalog, CatalogFamily, CatalogVariant } from '../domain/questionCatalog';
import type { QuestionVariant } from '../domain/types';
import type { AnswerFlowHint } from './answerFlowHints';
import { SURVEY_GROUPS } from './opicSurveyOptions';

/** App-authored practice prompts, not copied exam questions. Each selected
 * activity has its own answer intent and stable notebook identity. */
const families: CatalogFamily[] = [], variants: CatalogVariant[] = [];
const hints: Record<string, AnswerFlowHint> = {};
function add(id: string, title: string, topic: string, task: 'routine' | 'experience' | 'description',
  prompts: readonly [string, string], meaning: string, focus: string,
  steps: AnswerFlowHint['steps']) {
  const familyId = `fam_survey_${id}`;
  families.push({ id: familyId, title_ko: title, topic, task_type: task, version: 1,
    selection_status: 'active', survey_only: true, answer_intent: `${id}: ${prompts[0]}` });
  for (const [index, prompt] of prompts.entries()) variants.push({ id: `var_survey_${id}_${index + 1}`, family_id: familyId,
    prompt_en: prompt, meaning_ko: meaning, answer_task: `${id}: ${meaning}`, variant_version: 1,
    source_type: 'original_app_authored', review_status: 'pilot_reviewed', production_eligible: 1, selection_status: 'active' });
  hints[familyId] = { focus, steps };
}
for (const group of SURVEY_GROUPS) for (const option of group.options) {
  const id = `${group.id}_${option.id}`;
  if (group.id === 'vacation') {
    add(id, `${option.label} 중 기억에 남는 하루`, option.topic, 'experience', [
      `Tell me about one memorable day during ${option.activity}. Where were you, what did you do, and how did you feel?`,
      `Think of ${option.activity} that you experienced. Describe one memorable day, including the setting, your activities, and your feelings.`,
    ], `${option.label} 중 기억에 남는 하루를 이야기해 주세요. 어디에서 무엇을 했고 기분은 어땠나요?`,
    `${option.label} 중 실제로 경험한 하루를 떠올려 보세요.`, [
      ['하루의 배경', '언제 어디에서 보낸 하루인가요?'], ['그날 한 일', '어떤 일을 어떤 순서로 했나요?'], ['느낀 점', '무엇이 기억에 남고 어떤 기분이었나요?'],
    ]);
  } else if (option.id === 'no_exercise') {
    add(id, '운동을 하지 않는 날의 여가', option.topic, 'routine', [
      'On a day when you do not exercise, how do you usually spend your free time? Tell me when and where you relax and what you do.',
      'Describe your usual free-time routine on a day without exercise. Explain where and when you relax and the activities you choose.',
    ], '운동을 하지 않는 날에는 여가 시간을 보통 어떻게 보내나요? 언제 어디서 쉬며 무엇을 하는지 이야기해 주세요.',
    '운동 경험을 만들 필요 없이 쉬는 날의 모습을 이야기해 보세요.', [
      ['쉬는 시간', '하루 중 언제 여유가 생기나요?'], ['장소와 활동', '어디에서 무엇을 하며 시간을 보내나요?'], ['평소 순서', '그 시간을 보통 어떤 순서로 보내나요?'],
    ]);
  } else {
    add(id, `${option.label}의 평소 방식`, option.topic, 'routine', [
      `Tell me about your usual routine for ${option.activity}. When and where do you do this, and what do you usually do from beginning to end?`,
      `Describe how you normally spend time ${option.activity}. Explain the usual time and place and the steps of your activity.`,
    ], `평소 '${option.label}' 활동을 어떻게 하는지 이야기해 주세요. 언제 어디서 하며, 시작부터 마칠 때까지 보통 무엇을 하나요?`,
    `'${option.label}'의 평소 활동 모습을 순서대로 떠올려 보세요.`, [
      ['시간과 장소', '언제 어디에서 이 활동을 하나요?'], ['시작과 진행', '무엇부터 시작해서 어떻게 이어가나요?'], ['마무리', '활동을 어떻게 마치나요?'],
    ]);
  }
}
const backgrounds: readonly (readonly [string, string, string, string])[] = [
  ['student_yes', '학생으로 보내는 하루', 'a typical day as a student', 'study'],
  ['course_degree', '학위 과정 수업의 하루', 'a typical day attending a degree course', 'study'],
  ['course_language', '어학 수업의 하루', 'a typical day attending a language class', 'study'],
  ['course_professional', '전문 기술 학습의 하루', 'a typical day taking a professional skills course', 'study'],
];
for (const [id, label, context, topic] of backgrounds) add(id, label, topic, 'routine', [
  `Describe ${context}. When and where do you begin, and what do you usually do throughout that day?`,
  `Tell me about ${context}, including the usual starting time and place and the activities from beginning to end.`,
], `${label}를 이야기해 주세요. 언제 어디서 시작하며, 하루 동안 보통 무엇을 하나요?`,
`${label}의 실제 일과를 순서대로 떠올려 보세요.`, [
  ['시작', '하루를 언제 어디서 시작하나요?'], ['주요 활동', '어떤 활동이 어떤 순서로 이어지나요?'], ['마무리', '하루를 어떻게 마무리하나요?'],
]);
export const SURVEY_QUESTION_CATALOG: QuestionCatalog = { families, variants };
export const SURVEY_FAMILY_IDS: ReadonlySet<string> = new Set(families.map(f => f.id));
export const SURVEY_HINT_REVIEWED_VARIANT_VERSIONS: Readonly<Record<string, number>> = Object.fromEntries(variants.map(v => [v.id, 1]));
export function getSurveyAnswerFlowHint(familyId: string, variant: QuestionVariant): AnswerFlowHint | null {
  const reviewed = variants.find(v => v.id === variant.id);
  if (!reviewed || reviewed.family_id !== familyId || variant.family_id !== familyId ||
    reviewed.prompt_en !== variant.prompt_en || reviewed.variant_version !== variant.variant_version ||
    SURVEY_HINT_REVIEWED_VARIANT_VERSIONS[variant.id] !== variant.variant_version) return null;
  return hints[familyId] ?? null;
}
