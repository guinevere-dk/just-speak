import previousReported from './fixtures/preQuestionBatchTwo20261025.json';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS } from '../src/data/questions';
import { REPORTED_BATCH_TWO } from '../src/data/questions/reportedBatchTwo';
import { getAnswerFlowHint } from '../src/data/answerFlowHints';
import { getQuestionPresentation } from '../src/data/questionPresentation';
import { getActiveTopicOptions } from '../src/data/topics';

test('the first reported cohort keeps every identity, translation, hint and source after the second collection', () => {
  expect(previousReported).toHaveLength(32);
  for (const row of previousReported) {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === row.family.id)!;
    const variant = ACTIVE_QUESTION_VARIANTS.find(item => item.id === row.variant.id)!;
    expect(family).toEqual(row.family);
    expect(variant).toEqual(row.variant);
    expect(getAnswerFlowHint(family.id, variant)).toEqual(row.hint);
    expect(getQuestionPresentation(family, variant).source).toEqual(row.source);
  }
});

test('the second reviewed cohort adds original single-prompt tasks with explicit sources and eight selectable topics', () => {
  expect(REPORTED_BATCH_TWO).toHaveLength(45);
  expect(new Set(REPORTED_BATCH_TWO.map(entry => entry.key)).size).toBe(REPORTED_BATCH_TWO.length);
  const previousIds = new Set(previousReported.map(row => row.family.id));
  for (const entry of REPORTED_BATCH_TWO) {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === `fam_${entry.key}`)!;
    const variants = ACTIVE_QUESTION_VARIANTS.filter(item => item.family_id === family.id);
    expect(previousIds.has(family.id)).toBe(false);
    expect(variants).toHaveLength(1);
    expect(getQuestionPresentation(family, variants[0]).source?.url).toMatch(/^https:\/\//);
    const hint = getAnswerFlowHint(family.id, variants[0]);
    expect(hint?.steps).toHaveLength(3);
    // Keep explicit action quantities aligned across English, Korean and the flow guide.
    if (entry.type === 'roleplay' && /\bthree\b/i.test(entry.prompt)) {
      expect(entry.meaning).toContain('세 가지');
      expect(hint?.steps.flat().join(' ')).toContain('세 가지');
    }
    if (entry.type === 'roleplay' && /\btwo\b/i.test(entry.prompt)) {
      expect(entry.meaning).toContain('두 가지');
      expect(hint?.steps.flat().join(' ')).toContain('두 가지');
    }
  }
  const options = getActiveTopicOptions(ACTIVE_QUESTION_FAMILIES);
  for (const id of ['pets', 'furniture', 'reading', 'hiking', 'football', 'swimming', 'beach', 'appointments']) {
    expect(options.find(option => option.id === id)?.labelKo).toMatch(/[가-힣]/);
    expect(REPORTED_BATCH_TWO.some(entry => entry.topic === id)).toBe(true);
  }
});
