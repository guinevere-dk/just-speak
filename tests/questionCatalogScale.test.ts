import Database from 'better-sqlite3';
import baseline from './fixtures/p402Catalog.json';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG, QUESTION_PACKS } from '../src/data/questions';
import { CatalogFamily, CatalogVariant, QuestionCatalog, getActiveCatalogQuestion, validateQuestionCatalog } from '../src/domain/questionCatalog';
import { QuestionVariant } from '../src/domain/types';
import { NodeDatabaseAdapter, createNodeTestDatabase } from '../src/data/nodeDatabase';
import { SCHEMA_SQL } from '../src/data/schema';
import { migrateDatabase } from '../src/data/migrations';
import { syncQuestionCatalog } from '../src/data/syncQuestionCatalog';
import { getNextQuestionId, getSelectedQuestion } from '../src/features/home/homeQuestionFlow';
import { resolveSpeakingEntry } from '../src/features/home/resolveSpeakingEntry';
import { loadRecallQuestionContext } from '../src/features/practice/recallQuestion';
import { completeSpeakingAttempt, getOrCreateLocalProfile, saveInitialStoryAndNote } from '../src/data/repository';

const priorCatalog: QuestionCatalog = { families: baseline.families as CatalogFamily[], variants: baseline.variants as CatalogVariant[] };
const identity = ({ review_status, production_eligible, ...immutable }: QuestionVariant) => immutable;
const familyIdentity = ({ selection_status, ...immutable }: CatalogFamily) => immutable;
const variantIdentity = ({ selection_status, review_status, production_eligible, ...immutable }: CatalogVariant) => immutable;

test('pilot contains 24+ answer intents, 48–60 active prompts and 10+ topics with bounded families', () => {
  expect(validateQuestionCatalog(QUESTION_CATALOG)).toEqual([]);
  expect(ACTIVE_QUESTION_FAMILIES.length).toBeGreaterThanOrEqual(24);
  expect(ACTIVE_QUESTION_VARIANTS.length).toBeGreaterThanOrEqual(48);
  expect(ACTIVE_QUESTION_VARIANTS.length).toBeLessThanOrEqual(60);
  expect(new Set(ACTIVE_QUESTION_FAMILIES.map(family => family.topic)).size).toBeGreaterThanOrEqual(10);
  for (const family of ACTIVE_QUESTION_FAMILIES) {
    const variants = ACTIVE_QUESTION_VARIANTS.filter(variant => variant.family_id === family.id);
    expect(variants.length).toBeGreaterThanOrEqual(1);
    expect(variants.length).toBeLessThanOrEqual(3);
  }
  for (const variant of ACTIVE_QUESTION_VARIANTS) {
    expect(variant.review_status).toBe('pilot_reviewed');
    expect(variant.production_eligible).toBe(1);
    expect(variant.meaning_ko).toMatch(/[가-힣]/);
    expect(variant.prompt_en).toMatch(/[a-z]/i);
  }
});

test('P4-02 identities and source labels survive; retired park and travel evidence retain old parentage', () => {
  for (const family of priorCatalog.families) {
    const current = QUESTION_CATALOG.families.find(item => item.id === family.id)!;
    expect(familyIdentity(current)).toEqual(familyIdentity(family));
    if (family.selection_status === 'retired') expect(current).toEqual(family);
  }
  for (const variant of priorCatalog.variants) {
    const current = QUESTION_CATALOG.variants.find(item => item.id === variant.id)!;
    expect(variantIdentity(current)).toEqual(variantIdentity(variant));
    if (variant.selection_status === 'retired') expect(current).toEqual(variant);
  }
  expect(QUESTION_CATALOG.families.find(item => item.id === 'fam_travel_exp')?.selection_status).toBe('retired');
  for (const id of ['var_travel_exp_1', 'var_travel_exp_2']) {
    const current = QUESTION_CATALOG.variants.find(item => item.id === id)!;
    expect(current.family_id).toBe('fam_travel_exp');
    expect(current.selection_status).toBe('retired');
    expect(current.review_status).toBe('development_only');
    expect(current.production_eligible).toBe(0);
    expect(() => getActiveCatalogQuestion(QUESTION_CATALOG, id)).toThrow();
  }
  const priorFamilyIds = new Set(priorCatalog.families.map(family => family.id));
  for (const family of QUESTION_CATALOG.families.filter(item => !priorFamilyIds.has(item.id))) {
    expect(family.id.startsWith(`fam_${family.topic}_`)).toBe(true);
    expect(family.id).toMatch(/^fam_[a-z][a-z_]*[a-z]$/);
  }
  const priorIds = new Set(priorCatalog.variants.map(variant => variant.id));
  for (const variant of QUESTION_CATALOG.variants.filter(item => !priorIds.has(item.id))) {
    expect(variant.id).toMatch(new RegExp(`^var_${variant.family_id.slice(4)}_[1-9][0-9]*$`));
    if (variant.replaces_variant_id) {
      const original = priorCatalog.variants.find(item => item.id === variant.replaces_variant_id)!;
      expect(variant.source_type).toBe(original.source_type);
      expect(variant.prompt_en).toBe(original.prompt_en);
      expect(variant.meaning_ko).toBe(original.meaning_ko);
      expect(variant.family_id).not.toBe(original.family_id);
    } else expect(variant.source_type).toBe('original_app_authored');
  }
});

test('Home cycles every active pilot prompt exactly once and resolves IDs even if packs are reordered', () => {
  let id = ACTIVE_QUESTION_VARIANTS[0].id;
  const visited = new Set<string>();
  for (let index = 0; index < ACTIVE_QUESTION_VARIANTS.length; index++) {
    visited.add(id);
    const question = getSelectedQuestion(id, ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS);
    expect(question.variant.id).toBe(id);
    expect(question.variant.family_id).toBe(question.family.id);
    id = getNextQuestionId(id, ACTIVE_QUESTION_VARIANTS);
  }
  expect(visited.size).toBe(ACTIVE_QUESTION_VARIANTS.length);
  expect(id).toBe(ACTIVE_QUESTION_VARIANTS[0].id);
  const reordered = [...QUESTION_PACKS].reverse().flatMap(pack => [...pack.variants].reverse()).filter(variant => variant.selection_status === 'active');
  for (const variant of ACTIVE_QUESTION_VARIANTS) {
    expect(getSelectedQuestion(variant.id, [...ACTIVE_QUESTION_FAMILIES].reverse(), reordered).variant).toEqual(variant);
  }
});

test('all pilot Family variants reuse only their own note; same-topic HOME description and comparison stay separate', async () => {
  const db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  try {
    const user = await getOrCreateLocalProfile(db);
    const currentHome = ACTIVE_QUESTION_VARIANTS.find(variant => variant.id === 'var_home_current_description_1')!;
    const comparison = ACTIVE_QUESTION_VARIANTS.find(variant => variant.id === 'var_home_comp_1')!;
    const descriptionNote = await saveInitialStoryAndNote(db, { userId: user.id, familyId: currentHome.family_id,
      questionVariantId: currentHome.id, promptSnapshot: currentHome.prompt_en, variantVersion: 1,
      inputType: 'text', storyText: 'Current-home story', initialScriptContent: 'Current-home answer' });
    const comparisonFamily = ACTIVE_QUESTION_FAMILIES.find(family => family.id === comparison.family_id)!;
    expect(await resolveSpeakingEntry(db, user.id, comparisonFamily, comparison)).toMatchObject({ kind: 'new_answer' });
    for (const family of ACTIVE_QUESTION_FAMILIES) {
      const variants = ACTIVE_QUESTION_VARIANTS.filter(variant => variant.family_id === family.id);
      const first = variants[0];
      const saved = family.id === currentHome.family_id ? descriptionNote : await saveInitialStoryAndNote(db, {
        userId: user.id, familyId: family.id, questionVariantId: first.id, promptSnapshot: first.prompt_en, variantVersion: first.variant_version,
        inputType: 'text', storyText: `Story for ${family.id}`, initialScriptContent: `Scaffold for ${family.id}`,
      });
      for (const variant of variants) {
        expect(await resolveSpeakingEntry(db, user.id, family, variant)).toMatchObject({ kind: 'new_answer', variant });
        const screen = await loadRecallQuestionContext(db, saved.note.id, saved.answerVersion!.id, variant);
        expect(screen.question).toEqual({ questionVariantId: variant.id, promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version });
      }
    }
    expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM user_question_notes;')).toEqual({ count: ACTIVE_QUESTION_FAMILIES.length });
  } finally { db.db.close(); }
});

test('P4-02 database gains pilot content and review metadata while user history and all identity fields remain exact', async () => {
  const db = new NodeDatabaseAdapter(new Database(':memory:'));
  try {
    await db.execAsync(SCHEMA_SQL);
    await syncQuestionCatalog(db, priorCatalog);
    await db.execAsync('PRAGMA user_version = 4;');
    const user = await getOrCreateLocalProfile(db);
    const variant = priorCatalog.variants.find(item => item.id === 'var_park_frequent_1')!;
    const saved = await saveInitialStoryAndNote(db, { userId: user.id, familyId: variant.family_id,
      questionVariantId: variant.id, promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version,
      inputType: 'text', storyText: 'Existing park story', initialScriptContent: 'Existing park scaffold' });
    const audio = { id: 'pilot-history-audio', file_uri: 'file:///documents/pilot-history.m4a', relative_path: 'pilot-history.m4a',
      duration_ms: 2000, file_size_bytes: 4000, mime_type: 'audio/m4a', category: 'practice_speaking' as const, state: 'verified' as const, created_at: '2026-09-22' };
    const attempt = await completeSpeakingAttempt(db, { noteId: saved.note.id, answerVersionId: saved.answerVersion!.id,
      questionVariantId: variant.id, promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version,
      audioAsset: audio, clientActionId: 'pilot-history', scriptOpened: false });
    const tables = ['local_profiles', 'user_question_notes', 'initial_stories', 'answer_versions', 'practice_sessions',
      'practice_attempts', 'audio_assets', 'question_learning_records', 'practice_attempt_analyses'];
    const snapshot = () => Promise.all([...tables.map(table => db.getAllAsync(`SELECT * FROM ${table} ORDER BY id;`)),
      db.getAllAsync('SELECT * FROM note_current_answers ORDER BY note_id;')]);
    const before = await snapshot();
    for (let restart = 0; restart < 2; restart++) {
      expect((await migrateDatabase(db)).actionsApplied).toEqual(restart === 0 ? ['answer_ownership_added_without_rewriting_legacy', 'quality_signal_foundation_added', 'feedback_reveal_state_added_with_legacy_bypass', 'user_version_updated_to_8'] : []);
      expect(await snapshot()).toEqual(before);
    }
    for (const old of priorCatalog.variants) {
      const stored = await db.getFirstAsync<QuestionVariant>('SELECT * FROM question_variants WHERE id = ?;', [old.id]);
      const { answer_task, selection_status, replaces_variant_id, ...priorStored } = old;
      expect(identity(stored!)).toEqual(identity(priorStored));
      const current = QUESTION_CATALOG.variants.find(item => item.id === old.id)!;
      expect(stored?.production_eligible).toBe(current.selection_status === 'active' ? 1 : 0);
    }
    expect(await db.getAllAsync('PRAGMA foreign_key_check;')).toEqual([]);
    expect(await db.getFirstAsync('PRAGMA user_version;')).toEqual({ user_version: 8 });
    expect(await db.getFirstAsync('SELECT question_variant_id, prompt_snapshot, answer_version_id FROM practice_attempts WHERE id = ?;', [attempt.attempt.id]))
      .toEqual({ question_variant_id: variant.id, prompt_snapshot: variant.prompt_en, answer_version_id: saved.answerVersion!.id });
    const second = ACTIVE_QUESTION_VARIANTS.find(item => item.id === 'var_park_frequent_2')!;
    expect(await resolveSpeakingEntry(db, user.id, ACTIVE_QUESTION_FAMILIES.find(family => family.id === second.family_id)!, second))
      .toMatchObject({ kind: 'new_answer', variant: second });
  } finally { db.db.close(); }
});

test('retired travel experience history survives sync without reuse by either corrected intent', async () => {
  const db = new NodeDatabaseAdapter(new Database(':memory:'));
  try {
    await db.execAsync(SCHEMA_SQL);
    await syncQuestionCatalog(db, priorCatalog);
    const user = await getOrCreateLocalProfile(db);
    const old = priorCatalog.variants.find(item => item.id === 'var_travel_exp_1')!;
    const saved = await saveInitialStoryAndNote(db, { userId: user.id, familyId: old.family_id,
      questionVariantId: old.id, promptSnapshot: old.prompt_en, variantVersion: old.variant_version,
      inputType: 'text', storyText: 'Lost bag on a trip', initialScriptContent: 'I lost my bag and recovered it.' });
    const before = await db.getAllAsync('SELECT * FROM initial_stories WHERE note_id = ?;', [saved.note.id]);
    await syncQuestionCatalog(db, QUESTION_CATALOG);
    await syncQuestionCatalog(db, QUESTION_CATALOG);
    expect(await db.getAllAsync('SELECT * FROM initial_stories WHERE note_id = ?;', [saved.note.id])).toEqual(before);
    expect(await db.getFirstAsync('SELECT family_id, prompt_en, source_type, production_eligible FROM question_variants WHERE id = ?;', [old.id]))
      .toEqual({ family_id: old.family_id, prompt_en: old.prompt_en, source_type: old.source_type, production_eligible: 0 });
    for (const id of ['var_travel_unexpected_problem_1', 'var_travel_difficult_challenge_1']) {
      const { family, variant } = getActiveCatalogQuestion(QUESTION_CATALOG, id);
      expect(await resolveSpeakingEntry(db, user.id, family, variant)).toMatchObject({ kind: 'new_answer' });
    }
  } finally { db.db.close(); }
});

test.each([{ prompt_en: 'A different question under an old ID.' }, { family_id: 'fam_home_current_description' },
  { source_type: 'original_app_authored' as const }])(
  'content and review updates roll back together when an old identity or source is redefined: %j', async change => {
    const db = new NodeDatabaseAdapter(new Database(':memory:'));
    try {
      await db.execAsync(SCHEMA_SQL);
      await syncQuestionCatalog(db, priorCatalog);
      const snapshot = () => Promise.all([db.getAllAsync('SELECT * FROM question_families ORDER BY id;'),
        db.getAllAsync('SELECT * FROM question_variants ORDER BY id;')]);
      const before = await snapshot();
      const conflict: QuestionCatalog = { ...QUESTION_CATALOG, variants: QUESTION_CATALOG.variants.map(variant =>
        variant.id === 'var_home_comp_2' ? { ...variant, ...change } : variant) };
      await expect(syncQuestionCatalog(db, conflict)).rejects.toThrow(/Historical Variant identity conflict/);
      expect(await snapshot()).toEqual(before);
    } finally { db.db.close(); }
  }
);
