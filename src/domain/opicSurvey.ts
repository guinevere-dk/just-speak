import { BACKGROUND_GROUPS, InterestGroup, SURVEY_GROUPS, SURVEY_INVENTORY_VERSION } from '../data/opicSurveyOptions';
import type { TopicPreferences } from './topicPreferences';
import { reportedSurveyFamilyIds } from '../data/reportedSurveyQuestions';
export type BackgroundKey = typeof BACKGROUND_GROUPS[number]['id'];
export type SurveyAnswers = Record<BackgroundKey, string | null> & Record<InterestGroup, string[]>;
export interface SurveyState {
  version: typeof SURVEY_INVENTORY_VERSION;
  revision: number;
  draft: SurveyAnswers | null;
  draftStep: number;
  applied: SurveyAnswers | null;
  prompt: 'unseen' | 'available' | 'dismissed';
  promptRecordId: string | null;
}
export const emptySurveyAnswers = (): SurveyAnswers => ({ work: null, student: null, course: null, home: null, leisure: [], hobbies: [], exercise: [], vacation: [] });
export const emptySurveyState = (): SurveyState => ({ version: SURVEY_INVENTORY_VERSION, revision: 0, draft: null, draftStep: 0, applied: null, prompt: 'unseen', promptRecordId: null });
export function surveyInterestCount(answers: SurveyAnswers): number { return SURVEY_GROUPS.reduce((n, g) => n + answers[g.id].length, 0); }
export function surveyErrors(answers: SurveyAnswers): string[] {
  const errors: string[] = [];
  for (const group of BACKGROUND_GROUPS) if (!group.options.some(o => o.id === answers[group.id])) errors.push(`${group.title}를 선택해 주세요.`);
  for (const group of SURVEY_GROUPS) if (answers[group.id].length < group.minimum) errors.push(`${group.title}에서 ${group.minimum}개 이상 선택해 주세요.`);
  if (surveyInterestCount(answers) < 12) errors.push('관심 활동을 합계 12개 이상 선택해 주세요.');
  return errors;
}
/** Strict persisted/imported shape: reject damage instead of silently widening discovery. */
export function assertSurveyAnswers(raw: unknown): asserts raw is SurveyAnswers {
  const value = raw as SurveyAnswers;
  const keys = [...BACKGROUND_GROUPS, ...SURVEY_GROUPS].map(g => g.id).sort();
  if (!value || typeof value !== 'object' || JSON.stringify(Object.keys(value).sort()) !== JSON.stringify(keys)) throw Error('SURVEY_INVALID');
  for (const group of BACKGROUND_GROUPS) if (value[group.id] !== null && !group.options.some(o => o.id === value[group.id])) throw Error('SURVEY_INVALID');
  for (const group of SURVEY_GROUPS) {
    const selected = value[group.id];
    if (!Array.isArray(selected) || selected.length > group.options.length || new Set(selected).size !== selected.length || selected.some(id => !group.options.some(o => o.id === id))) throw Error('SURVEY_INVALID');
  }
}
export function assertSurveyState(raw: unknown): asserts raw is SurveyState {
  const state = raw as SurveyState;
  if (!state || Object.keys(state).sort().join(',') !== Object.keys(emptySurveyState()).sort().join(',') || state.version !== SURVEY_INVENTORY_VERSION || !Number.isSafeInteger(state.revision) || state.revision < 0 || !Number.isInteger(state.draftStep) || state.draftStep < 0 || state.draftStep > 5 || !['unseen', 'available', 'dismissed'].includes(state.prompt) || !(state.promptRecordId === null || typeof state.promptRecordId === 'string' && state.promptRecordId.length > 0 && state.promptRecordId.length <= 160)) throw Error('SURVEY_INVALID');
  if (state.draft !== null) assertSurveyAnswers(state.draft);
  if (state.applied !== null) { assertSurveyAnswers(state.applied); if (surveyErrors(state.applied).length) throw Error('SURVEY_INVALID'); }
  if (state.prompt === 'available' && !state.promptRecordId) throw Error('SURVEY_INVALID');
}
export function surveyFamilyIds(answers: SurveyAnswers): string[] {
  const ids = SURVEY_GROUPS.flatMap(g => answers[g.id].map(id => `fam_survey_${g.id}_${id}`));
  // Current-home layout and a normal workday already have canonical notebooks.
  // A changed living arrangement/job choice must not mint another identical intent.
  if (answers.home) ids.push('fam_home_current_description');
  if (answers.work && answers.work !== 'none') ids.push('fam_work_workday_routine');
  if (answers.student === 'yes') ids.push('fam_survey_student_yes');
  if (answers.course && answers.course !== 'long_ago') ids.push(`fam_survey_course_${answers.course}`);
  return [...new Set([...ids, ...reportedSurveyFamilyIds(answers)])];
}
export function surveyPreferences(answers: SurveyAnswers): TopicPreferences {
  assertSurveyAnswers(answers);
  if (surveyErrors(answers).length) throw Error('SURVEY_INCOMPLETE');
  return { mode: 'ALL_TOPICS', selectedTopicIds: [], surveyFamilyIds: surveyFamilyIds(answers) };
}
export function surveySummary(state: SurveyState): { text: string; button: string } {
  if (state.draft) return { text: state.applied ? '수정 중인 서베이가 있어요. 적용 전까지 이전 서베이를 사용해요.' : '작성 중인 서베이가 있어요.', button: '이어서 작성' };
  if (state.applied) return { text: `관심 활동 ${surveyInterestCount(state.applied)}개 선택`, button: '서베이 수정' };
  return { text: '시험에서 선택할 항목을 미리 정해보세요.', button: '서베이 시작하기' };
}
