import { ANSWER_FLOW_HINTS, getAnswerFlowHint } from '../src/data/answerFlowHints';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from '../src/data/questions';

const variant = (id: string) => QUESTION_CATALOG.variants.find(item => item.id === id)!;

test('every selectable question has a complete Korean guide for its own answer intent', () => {
  expect(Object.keys(ANSWER_FLOW_HINTS).sort()).toEqual(ACTIVE_QUESTION_FAMILIES.map(item => item.id).sort());
  for (const question of ACTIVE_QUESTION_VARIANTS) {
    const hint = getAnswerFlowHint(question.family_id, question);
    expect(hint).not.toBeNull();
    expect(hint!.focus).toMatch(/[가-힣]/);
    expect(hint!.steps).toHaveLength(3);
    for (const [title, prompt] of hint!.steps) {
      expect(title).toMatch(/[가-힣]/);
      expect(prompt).toMatch(/[가-힣]/);
      expect(prompt.length).toBeLessThanOrEqual(70);
    }
  }
});

test('equivalent wording shares its intent while a different task on the same topic gets a different guide', () => {
  const first = variant('var_cafes_memorable_visit_1'), second = variant('var_cafes_memorable_visit_2');
  expect(getAnswerFlowHint(first.family_id, first)).toEqual(getAnswerFlowHint(second.family_id, second));
  const description = variant('var_cafes_familiar_place_1');
  expect(getAnswerFlowHint(description.family_id, description)!.focus).toContain('공간과 분위기');
  expect(getAnswerFlowHint(first.family_id, first)!.focus).toContain('왜 그 방문이 기억에 남는지');
});

test('specific wording retains required surroundings, artists, and outcomes', () => {
  for (const [id, required] of [
    ['var_cafes_familiar_place_2', '주변'], ['var_music_2', '아티스트'],
    ['var_transportation_unexpected_delay_2', '결과'], ['var_technology_device_problem_2', '그 후'],
  ]) {
    const question = variant(id);
    expect(JSON.stringify(getAnswerFlowHint(question.family_id, question))).toContain(required);
  }
});

test('retired, unknown, mismatched and stale questions never receive an unrelated generic guide', () => {
  const current = variant('var_cafes_memorable_visit_1');
  expect(getAnswerFlowHint('fam_cafes_familiar_place', current)).toBeNull();
  expect(getAnswerFlowHint(current.family_id, { ...current, family_id: 'different' })).toBeNull();
  expect(getAnswerFlowHint(current.family_id, { ...current, id: 'unknown' })).toBeNull();
  expect(getAnswerFlowHint(current.family_id, { ...current, variant_version: 99 })).toBeNull();
  expect(getAnswerFlowHint(current.family_id, { ...current, prompt_en: 'A different task.' })).toBeNull();
  for (const retired of QUESTION_CATALOG.variants.filter(item => item.selection_status === 'retired')) {
    expect(getAnswerFlowHint(retired.family_id, retired)).toBeNull();
  }
});

test('prompts respect scope without assuming a theater, companion, successful repair or a continuing activity', () => {
  expect(ANSWER_FLOW_HINTS.fam_movies_memorable_viewing.reassurance).toContain('영화관에서 본 경험이 아니어도');
  expect(JSON.stringify(ANSWER_FLOW_HINTS.fam_cafes_memorable_visit)).not.toMatch(/친구|함께|해결|갈등/);
  expect(ANSWER_FLOW_HINTS.fam_exercise_first_try.reassurance).toContain('계속하는 활동');
  expect(ANSWER_FLOW_HINTS.fam_technology_device_problem.reassurance).toContain('성공');
  expect(ANSWER_FLOW_HINTS.fam_free_time_day_off_routine.steps.map(step => step[0])).toEqual(['아침 시간', '낮 시간', '저녁과 마무리']);
});
