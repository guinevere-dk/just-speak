import Database from 'better-sqlite3';
import before from './fixtures/preExpansion20261021Catalog.json';
import { QUESTION_CATALOG, ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS } from '../src/data/questions';
import { getAnswerFlowHint, HINT_REVIEWED_VARIANT_VERSIONS } from '../src/data/answerFlowHints';
import { TASK_TYPES } from '../src/domain/types';
import { QuestionCatalog, CatalogVariant } from '../src/domain/questionCatalog';
import { buildDiscoveryPool } from '../src/domain/questionDiscovery';
import { ALL_TOPIC_PREFERENCES } from '../src/domain/topicPreferences';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { SCHEMA_SQL } from '../src/data/schema';
import { syncQuestionCatalog } from '../src/data/syncQuestionCatalog';
import { getOrCreateLocalProfile, saveInitialStoryAndNote } from '../src/data/repository';

const old = before.catalog as QuestionCatalog;
const oldFamilyIds = new Set(old.families.map(family => family.id));
const oldVariantIds = new Set(old.variants.map(variant => variant.id));
const additions = ACTIVE_QUESTION_FAMILIES.filter(family => !oldFamilyIds.has(family.id));
const question = (id: string) => ACTIVE_QUESTION_VARIANTS.find(variant => variant.id === id)!;

test('expansion includes every internal task type, 100+ questions and a reviewed guide for every selectable wording', () => {
  expect(new Set(ACTIVE_QUESTION_FAMILIES.map(family => family.task_type))).toEqual(new Set(TASK_TYPES));
  expect(ACTIVE_QUESTION_VARIANTS.length).toBeGreaterThanOrEqual(100);
  expect(additions.length).toBeGreaterThanOrEqual(26);
  expect(ACTIVE_QUESTION_FAMILIES.filter(family => family.task_type === 'roleplay').length).toBeGreaterThanOrEqual(11);
  expect(ACTIVE_QUESTION_FAMILIES.filter(family => family.task_type === 'opinion').length).toBeGreaterThanOrEqual(4);
  expect(Object.keys(HINT_REVIEWED_VARIANT_VERSIONS).sort()).toEqual(ACTIVE_QUESTION_VARIANTS.map(variant => variant.id).sort());
  for (const variant of ACTIVE_QUESTION_VARIANTS) {
    expect(HINT_REVIEWED_VARIANT_VERSIONS[variant.id]).toBe(variant.variant_version);
    expect(getAnswerFlowHint(variant.family_id, variant)).not.toBeNull();
  }
});

test('all previous active and retired question identities, wording, review flags and hints remain exact', () => {
  for (const family of old.families) expect(QUESTION_CATALOG.families.find(item => item.id === family.id)).toEqual(family);
  for (const variant of old.variants) expect(QUESTION_CATALOG.variants.find(item => item.id === variant.id)).toEqual(variant);
  for (const [id, hint] of Object.entries(before.hints)) {
    const variant = question(id);
    expect(getAnswerFlowHint(variant.family_id, variant)).toEqual(hint);
  }
});

test('adding a wording under an existing intent still requires explicit guide review', () => {
  const original = question('var_cafes_memorable_visit_1');
  const unreviewed: CatalogVariant = { ...original, id: 'var_cafes_memorable_visit_unreviewed',
    prompt_en: 'Describe this cafe visit with an extra, newly requested detail.' };
  const variants = QUESTION_CATALOG.variants as CatalogVariant[];
  variants.push(unreviewed);
  try {
    expect(getAnswerFlowHint(unreviewed.family_id, unreviewed)).toBeNull();
  } finally { variants.pop(); }
});

test('roleplays are self-contained direct speaking tasks and hints retain numerical requirements', () => {
  const roleplayIds = new Set(additions.filter(family => family.task_type === 'roleplay').map(family => family.id));
  for (const variant of ACTIVE_QUESTION_VARIANTS.filter(variant => roleplayIds.has(variant.family_id))) {
    expect(variant.prompt_en).not.toMatch(/previous question|previous situation|question above|as mentioned earlier/i);
    expect(variant.prompt_en).toMatch(/\b(speak|ask|tell|offer|phone|call|contact|talk|explain)\b|give directions|leave.*message/i);
    expect(variant.prompt_en.length).toBeLessThanOrEqual(600);
    expect(variant.meaning_ko).toMatch(/[가-힣]/);
  }
  for (const familyId of ['fam_travel_hotel_inquiry', 'fam_exercise_class_inquiry', 'fam_technology_app_inquiry']) {
    for (const variant of ACTIVE_QUESTION_VARIANTS.filter(item => item.family_id === familyId)) {
      expect(getAnswerFlowHint(familyId, variant)!.focus).toMatch(/세 가지|하나씩/);
    }
  }
  for (const familyId of ['fam_travel_booking_change', 'fam_movies_sold_out_alternatives',
    'fam_shopping_damaged_item_request', 'fam_transportation_delay_message']) {
    for (const variant of ACTIVE_QUESTION_VARIANTS.filter(item => item.family_id === familyId)) {
      expect(variant.prompt_en).toMatch(/two/);
      expect(getAnswerFlowHint(familyId, variant)!.focus).toContain('두 가지');
    }
  }
  const directions = question('var_neighborhood_visitor_directions_1');
  expect(getAnswerFlowHint(directions.family_id, directions)!.focus).toContain('장소 두 곳');
});

test('comparison, personal preference, retrospective problem and direct roleplay remain separate answer intents', () => {
  const ids = ['var_movies_two_settings_comparison_1', 'var_movies_viewing_place_preference_1', 'var_movies_sold_out_alternatives_1'];
  const families = ids.map(id => ACTIVE_QUESTION_FAMILIES.find(family => family.id === question(id).family_id)!);
  expect(new Set(families.map(family => family.id)).size).toBe(3);
  expect(families.map(family => family.task_type)).toEqual(['comparison', 'preference_reason', 'roleplay']);
  const priorProblem = question('var_transportation_unexpected_delay_1');
  const roleplay = question('var_transportation_delay_message_1');
  expect(priorProblem.family_id).not.toBe(roleplay.family_id);
  expect(getAnswerFlowHint(priorProblem.family_id, roleplay)).toBeNull();
});

test('discovery exposes all new tasks through existing subject preferences without a special roleplay path', () => {
  const all = buildDiscoveryPool(QUESTION_CATALOG, ALL_TOPIC_PREFERENCES, []);
  for (const family of additions) expect(all.some(item => item.family.id === family.id)).toBe(true);
  const neighborhood = buildDiscoveryPool(QUESTION_CATALOG, { mode: 'CUSTOM', selectedTopicIds: ['neighborhood'] }, []);
  expect(neighborhood.every(item => item.family.topic === 'neighborhood')).toBe(true);
  expect(neighborhood.some(item => item.family.task_type === 'roleplay')).toBe(true);
  expect(neighborhood.some(item => item.family.task_type === 'opinion')).toBe(true);
});

test('repeated sync from the previous 48-question catalog only adds questions and preserves user learning rows', async () => {
  const db = new NodeDatabaseAdapter(new Database(':memory:'));
  try {
    await db.execAsync(SCHEMA_SQL);
    await syncQuestionCatalog(db, old);
    const user = await getOrCreateLocalProfile(db);
    const original = old.variants.find(variant => variant.id === 'var_cafes_memorable_visit_1')!;
    await saveInitialStoryAndNote(db, { userId: user.id, familyId: original.family_id, questionVariantId: original.id,
      promptSnapshot: original.prompt_en, variantVersion: original.variant_version, inputType: 'text',
      storyText: 'Synthetic preserved story.', initialScriptContent: 'Synthetic preserved chosen script.' });
    const snapshot = () => Promise.all([
      db.getAllAsync('SELECT * FROM user_question_notes ORDER BY id'), db.getAllAsync('SELECT * FROM initial_stories ORDER BY id'),
      db.getAllAsync('SELECT * FROM answer_versions ORDER BY id'), db.getAllAsync('SELECT * FROM note_current_answers ORDER BY note_id'),
      db.getAllAsync('SELECT * FROM practice_attempts ORDER BY id'), db.getAllAsync('SELECT * FROM audio_assets ORDER BY id'),
    ]);
    const stored = await snapshot();
    for (let restart = 0; restart < 2; restart++) {
      await syncQuestionCatalog(db, QUESTION_CATALOG);
      expect(await snapshot()).toEqual(stored);
      expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM question_variants'))
        .toEqual({ count: QUESTION_CATALOG.variants.length });
    }
    expect(await db.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
    expect(ACTIVE_QUESTION_VARIANTS.filter(variant => !oldVariantIds.has(variant.id)).length).toBeGreaterThanOrEqual(52);
  } finally { db.db.close(); }
});
