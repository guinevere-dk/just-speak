import Database from 'better-sqlite3';
import previous from './fixtures/preQuestionBatchFour20261025.json';
import originalCatalog from './fixtures/preQuestionGrowth20261025.json';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from '../src/data/questions';
import { REPORTED_BATCH_FOUR } from '../src/data/questions/reportedBatchFour';
import { getAnswerFlowHint } from '../src/data/answerFlowHints';
import { getQuestionPresentation } from '../src/data/questionPresentation';
import { QUESTION_SOURCES } from '../src/data/questionSources';
import { getActiveTopicOptions } from '../src/data/topics';
import { TASK_TYPES } from '../src/domain/types';
import { QuestionCatalog } from '../src/domain/questionCatalog';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { SCHEMA_SQL } from '../src/data/schema';
import { syncQuestionCatalog } from '../src/data/syncQuestionCatalog';
import { getOrCreateLocalProfile, saveInitialStoryAndNote } from '../src/data/repository';

test('the larger collection preserves all previous 300 question identities, content, translations, hints and sources', () => {
  expect(previous).toHaveLength(300);
  for (const row of previous) {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === row.family.id)!;
    const variant = ACTIVE_QUESTION_VARIANTS.find(item => item.id === row.variant.id)!;
    expect(family).toEqual(row.family);
    expect(variant).toEqual(row.variant);
    expect(getAnswerFlowHint(family.id, variant)).toEqual(row.hint);
    expect(getQuestionPresentation(family, variant).source).toEqual(row.source);
  }
});

test('the large batch uses unique single-prompt tasks, specific evidence and matching action counts', () => {
  expect(REPORTED_BATCH_FOUR).toHaveLength(113);
  const previousIds = new Set(previous.map(row => row.family.id));
  const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const prompts = ACTIVE_QUESTION_VARIANTS.map(variant => normalize(variant.prompt_en));
  expect(new Set(prompts).size).toBe(prompts.length);
  expect(new Set(REPORTED_BATCH_FOUR.map(entry => entry.key)).size).toBe(REPORTED_BATCH_FOUR.length);
  for (const entry of REPORTED_BATCH_FOUR) {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === `fam_${entry.key}`)!;
    expect(previousIds.has(family.id)).toBe(false);
    const variants = ACTIVE_QUESTION_VARIANTS.filter(item => item.family_id === family.id);
    expect(variants).toHaveLength(1);
    const presentation = getQuestionPresentation(family, variants[0]);
    expect(presentation.source).toEqual(QUESTION_SOURCES[entry.source]);
    expect(entry.evidence.length).toBeGreaterThan(10);
    expect(variants[0].meaning_ko).toBe(entry.meaning);
    const hint = getAnswerFlowHint(family.id, variants[0]);
    expect(hint?.steps).toHaveLength(3);
    for (const [number, korean] of [['three', '세 가지'], ['two', '두 가지']]) {
      if (entry.type === 'roleplay' && new RegExp(`\\b${number}\\b`).test(entry.prompt)) {
        expect(entry.meaning).toContain(korean);
        expect(hint?.steps.flat().join(' ')).toContain(korean);
      }
    }
    expect(entry.prompt).not.toMatch(/previous question|above situation|as mentioned earlier/i);
  }
});

test('new subject labels and all nine task types are covered while existing topic ordering stays stable', () => {
  expect(new Set(REPORTED_BATCH_FOUR.map(entry => entry.type))).toEqual(new Set(TASK_TYPES));
  const options = getActiveTopicOptions(ACTIVE_QUESTION_FAMILIES);
  const newTopics = ['salon', 'badminton', 'camping', 'table_tennis', 'gaming', 'yoga', 'photography', 'driving', 'instruments'];
  for (const topic of newTopics) {
    expect(options.find(option => option.id === topic)?.labelKo).toMatch(/[가-힣]/);
    expect(REPORTED_BATCH_FOUR.some(entry => entry.topic === topic)).toBe(true);
  }
  // Existing topic ordering remains stable; new areas are appended.
  expect(options.slice(0, 41).map(option => option.id)).not.toEqual(expect.arrayContaining(newTopics));
  expect(options.slice(-newTopics.length).map(option => option.id)).toEqual(newTopics);
  const salon = ACTIVE_QUESTION_FAMILIES.find(item => item.id === 'fam_salon_usual_place')!;
  const badminton = ACTIVE_QUESTION_FAMILIES.find(item => item.id === 'fam_badminton_cancel_alternatives')!;
  expect(getQuestionPresentation(salon).unexpected).toBe(true);
  expect(getQuestionPresentation(badminton)).toMatchObject({ unexpected: false, taskLabel: '롤플레이 · 취소·대안' });
});

test('a note created on a previously reported question survives repeated full-catalog sync', async () => {
  const db = new NodeDatabaseAdapter(new Database(':memory:'));
  try {
    await db.execAsync(SCHEMA_SQL);
    const baseline: QuestionCatalog = {
      // Active snapshots alone omit retired rows still referenced by replacement pointers.
      // Retain the frozen original catalog, then overlay the pre-batch active snapshot.
      families: [...new Map([...originalCatalog.families, ...previous.map(row => row.family)]
        .map(family => [family.id, family])).values()] as QuestionCatalog['families'],
      variants: [...new Map([...originalCatalog.variants, ...previous.map(row => row.variant)]
        .map(variant => [variant.id, variant])).values()] as QuestionCatalog['variants'],
    };
    await syncQuestionCatalog(db, baseline);
    const user = await getOrCreateLocalProfile(db);
    const variant = baseline.variants.find(row => row.id === 'var_beach_favorite_place_1')!;
    const saved = await saveInitialStoryAndNote(db, { userId: user.id, familyId: variant.family_id,
      questionVariantId: variant.id, promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version,
      inputType: 'text', storyText: 'My previous beach story.', initialScriptContent: 'Keep this selected answer.' });
    const tables = ['user_question_notes', 'initial_stories', 'answer_versions', 'note_current_answers'];
    const snapshot = () => Promise.all(tables.map(table => db.getAllAsync(`SELECT * FROM ${table};`)));
    const before = await snapshot();
    await syncQuestionCatalog(db, QUESTION_CATALOG);
    await syncQuestionCatalog(db, QUESTION_CATALOG);
    expect(await snapshot()).toEqual(before);
    expect(await db.getFirstAsync('SELECT family_id FROM user_question_notes WHERE id=?;', [saved.note.id]))
      .toEqual({ family_id: variant.family_id });
    expect(await db.getFirstAsync('SELECT COUNT(*) count FROM question_variants WHERE production_eligible=1;'))
      .toEqual({ count: ACTIVE_QUESTION_VARIANTS.length });
  } finally { db.db.close(); }
});
