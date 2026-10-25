import Database from 'better-sqlite3';
import previous from './fixtures/preQuestionBatchFive20261025.json';
import originalCatalog from './fixtures/preQuestionGrowth20261025.json';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from '../src/data/questions';
import { REPORTED_BATCH_FIVE } from '../src/data/questions/reportedBatchFive';
import { getAnswerFlowHint } from '../src/data/answerFlowHints';
import { getQuestionPresentation } from '../src/data/questionPresentation';
import { QUESTION_SOURCES } from '../src/data/questionSources';
import { QuestionCatalog } from '../src/domain/questionCatalog';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { SCHEMA_SQL } from '../src/data/schema';
import { syncQuestionCatalog } from '../src/data/syncQuestionCatalog';
import { getOrCreateLocalProfile, saveInitialStoryAndNote } from '../src/data/repository';

test('all previous 413 questions keep exact identities, versions, text, hints and source attribution', () => {
  expect(previous).toHaveLength(413);
  for (const row of previous) {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === row.family.id)!;
    const variant = ACTIVE_QUESTION_VARIANTS.find(item => item.id === row.variant.id)!;
    expect(family).toEqual(row.family);
    expect(variant).toEqual(row.variant);
    expect(getAnswerFlowHint(family.id, variant)).toEqual(row.hint);
    expect(getQuestionPresentation(family, variant).source).toEqual(row.source);
  }
});

test('new questions have independent situations, matching action counts and no duplicate normalized prompts', () => {
  expect(REPORTED_BATCH_FIVE).toHaveLength(90);
  const oldIds = new Set(previous.map(row => row.family.id));
  const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const prompts = ACTIVE_QUESTION_VARIANTS.map(row => normalize(row.prompt_en));
  expect(new Set(prompts).size).toBe(prompts.length);
  for (const entry of REPORTED_BATCH_FIVE) {
    const family = ACTIVE_QUESTION_FAMILIES.find(row => row.id === `fam_${entry.key}`)!;
    expect(oldIds.has(family.id)).toBe(false);
    const variants = ACTIVE_QUESTION_VARIANTS.filter(row => row.family_id === family.id);
    expect(variants).toHaveLength(1);
    expect(entry.evidence.length).toBeGreaterThan(10);
    expect(getQuestionPresentation(family, variants[0]).source).toEqual(QUESTION_SOURCES[entry.source]);
    const hint = getAnswerFlowHint(family.id, variants[0]);
    expect(hint?.steps).toHaveLength(3);
    for (const [english, korean] of [['three', '세 가지'], ['two', '두 가지']]) {
      if (entry.type === 'roleplay' && new RegExp(`\\b${english}\\b`).test(entry.prompt)) {
        expect(entry.meaning).toContain(korean);
        expect(hint?.steps.flat().join(' ')).toContain(korean);
      }
    }
    expect(entry.prompt).not.toMatch(/previous question|above situation|as mentioned earlier/i);
  }
});

test('a question note from the previous expansion survives repeated catalog growth', async () => {
  const db = new NodeDatabaseAdapter(new Database(':memory:'));
  try {
    await db.execAsync(SCHEMA_SQL);
    const baseline: QuestionCatalog = {
      families: [...new Map([...originalCatalog.families, ...previous.map(row => row.family)]
        .map(row => [row.id, row])).values()] as QuestionCatalog['families'],
      variants: [...new Map([...originalCatalog.variants, ...previous.map(row => row.variant)]
        .map(row => [row.id, row])).values()] as QuestionCatalog['variants'],
    };
    await syncQuestionCatalog(db, baseline);
    const user = await getOrCreateLocalProfile(db);
    const variant = baseline.variants.find(row => row.id === 'var_photography_first_camera_1')!;
    const saved = await saveInitialStoryAndNote(db, { userId: user.id, familyId: variant.family_id,
      questionVariantId: variant.id, promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version,
      inputType: 'text', storyText: 'My camera story before the next expansion.', initialScriptContent: 'Keep my selected camera answer.' });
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
