import previousCatalog from './fixtures/preQuestionBatchThree20261025.json';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS } from '../src/data/questions';
import { REPORTED_BATCH_THREE } from '../src/data/questions/reportedBatchThree';
import { getAnswerFlowHint } from '../src/data/answerFlowHints';
import { getQuestionPresentation } from '../src/data/questionPresentation';

test('collecting new tasks preserves every previous question, note identity, hint and source', () => {
  expect(previousCatalog).toHaveLength(277);
  for (const row of previousCatalog) {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === row.family.id)!;
    const variant = ACTIVE_QUESTION_VARIANTS.find(item => item.id === row.variant.id)!;
    expect(family).toEqual(row.family);
    expect(variant).toEqual(row.variant);
    expect(getAnswerFlowHint(family.id, variant)).toEqual(row.hint);
    expect(getQuestionPresentation(family, variant).source).toEqual(row.source);
  }
});

test('each new task has one stable prompt, traceable evidence, an aligned translation and three guide steps', () => {
  expect(REPORTED_BATCH_THREE).toHaveLength(23);
  const previousIds = new Set(previousCatalog.map(row => row.family.id));
  expect(new Set(REPORTED_BATCH_THREE.map(entry => entry.key)).size).toBe(23);
  for (const entry of REPORTED_BATCH_THREE) {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === `fam_${entry.key}`)!;
    expect(previousIds.has(family.id)).toBe(false);
    const variants = ACTIVE_QUESTION_VARIANTS.filter(item => item.family_id === family.id);
    expect(variants).toHaveLength(1);
    expect(variants[0].prompt_en).toBe(entry.prompt);
    expect(variants[0].meaning_ko).toBe(entry.meaning);
    expect(entry.evidence).toMatch(/(?:질문|복기|목록|시험).*\d/);
    const presentation = getQuestionPresentation(family, variants[0]);
    expect(presentation.source?.url).toMatch(/^https:\/\//);
    expect(presentation.topicLabel).toMatch(/[가-힣]/);
    const hint = getAnswerFlowHint(family.id, variants[0]);
    expect(hint?.steps).toHaveLength(3);
    for (const quantity of [['three', '세 가지'], ['two ways', '두 가지'], ['two alternatives', '두 가지']]) {
      if (entry.type === 'roleplay' && entry.prompt.includes(quantity[0])) {
        expect(entry.meaning).toContain(quantity[1]);
        expect(hint?.steps.flat().join(' ')).toContain(quantity[1]);
      }
    }
  }
});

test('interviewer questions and unexpected topics keep independent, explicit presentation labels', () => {
  for (const key of ['shopping_interviewer_questions', 'movies_interviewer_questions']) {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === `fam_${key}`)!;
    expect(getQuestionPresentation(family).taskLabel).toBe('롤플레이 · 면접관에게 질문');
  }
  const appointment = ACTIVE_QUESTION_FAMILIES.find(item => item.id === 'fam_appointments_recent_memory')!;
  expect(getQuestionPresentation(appointment)).toMatchObject({ taskLabel: '과거 경험 · 최근 경험', unexpected: true });
});
