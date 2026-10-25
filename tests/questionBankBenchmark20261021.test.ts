import Database from 'better-sqlite3';
import before from './fixtures/preBankBenchmark20261021Catalog.json';
import benchmark from './fixtures/preQuestionGrowth20261025.json';
import { QUESTION_CATALOG, ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS } from '../src/data/questions';
import { getAnswerFlowHint, HINT_REVIEWED_VARIANT_VERSIONS } from '../src/data/answerFlowHints';
import { TOPIC_DISPLAY, getActiveTopicOptions } from '../src/data/topics';
import { QuestionCatalog } from '../src/domain/questionCatalog';
import { TASK_TYPES } from '../src/domain/types';
import { buildDiscoveryPool } from '../src/domain/questionDiscovery';
import { ALL_TOPIC_PREFERENCES, TopicPreferences } from '../src/domain/topicPreferences';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { SCHEMA_SQL } from '../src/data/schema';
import { syncQuestionCatalog } from '../src/data/syncQuestionCatalog';
import { getOrCreateLocalProfile, saveInitialStoryAndNote } from '../src/data/repository';
import { loadTopicPreferences, saveTopicPreferences } from '../src/data/topicPreferences';

const previous = before.catalog as QuestionCatalog;
const previousIds = new Set(previous.families.map(family => family.id));
// This historical cohort authored two wordings per task. Later recollections
// intentionally add one wording each and have their own preservation/guide tests.
const benchmarkIds = new Set(benchmark.families.map(family => family.id));
const additions = ACTIVE_QUESTION_FAMILIES.filter(family => benchmarkIds.has(family.id) && !previousIds.has(family.id));
const newTopics = ['people', 'work', 'study', 'cooking', 'restaurants', 'health',
  'public_services', 'celebrations', 'sports', 'environment', 'clothing', 'media'];

test('bank expands by 50 distinct tasks and 100 wordings, covers 25 topics and retains all nine task types', () => {
  expect(ACTIVE_QUESTION_FAMILIES.length).toBeGreaterThanOrEqual(101);
  expect(ACTIVE_QUESTION_VARIANTS.length).toBeGreaterThanOrEqual(200);
  expect(additions).toHaveLength(50);
  expect(new Set(ACTIVE_QUESTION_FAMILIES.map(f => f.topic)).size).toBeGreaterThanOrEqual(25);
  expect(new Set(ACTIVE_QUESTION_FAMILIES.map(f => f.task_type))).toEqual(new Set(TASK_TYPES));
  for (const topic of newTopics) {
    const families = additions.filter(f => f.topic === topic);
    expect(families.length).toBeGreaterThanOrEqual(4);
    expect(new Set(families.map(f => f.task_type)).size).toBeGreaterThanOrEqual(3);
    expect(TOPIC_DISPLAY.find(t => t.id === topic)?.labelKo).toMatch(/[가-힣]/);
  }
  expect(getActiveTopicOptions(ACTIVE_QUESTION_FAMILIES).map(t => t.id)).toEqual(TOPIC_DISPLAY.map(t => t.id));
});

test('all pre-existing active and retired questions and their authored hints are preserved exactly', () => {
  for (const family of previous.families) expect(QUESTION_CATALOG.families.find(f => f.id === family.id)).toEqual(family);
  for (const question of previous.variants) expect(QUESTION_CATALOG.variants.find(q => q.id === question.id)).toEqual(question);
  for (const [id, hint] of Object.entries(before.hints)) {
    const question = ACTIVE_QUESTION_VARIANTS.find(q => q.id === id)!;
    expect(getAnswerFlowHint(question.family_id, question)).toEqual(hint);
  }
});

test('each newly authored wording has explicit version review and an intent-specific three-step guide', () => {
  for (const family of additions) {
    const variants = ACTIVE_QUESTION_VARIANTS.filter(q => q.family_id === family.id);
    expect(variants.length).toBeGreaterThanOrEqual(2);
    const guides = variants.map(q => {
      expect(q.source_type).toBe('original_app_authored');
      expect(HINT_REVIEWED_VARIANT_VERSIONS[q.id]).toBe(q.variant_version);
      const guide = getAnswerFlowHint(family.id, q)!;
      expect(guide).not.toBeNull();
      expect(guide.steps).toHaveLength(3);
      return guide;
    });
    expect(guides[0]).toEqual(guides[1]);
    expect(variants[0].prompt_en).not.toBe(variants[1].prompt_en);
  }
  expect(new Set(ACTIVE_QUESTION_VARIANTS.map(q => q.prompt_en)).size).toBe(ACTIVE_QUESTION_VARIANTS.length);
});

test('roleplay prompts stand alone and guides keep the requested three questions or two alternatives', () => {
  for (const family of additions.filter(f => f.task_type === 'roleplay')) {
    for (const q of ACTIVE_QUESTION_VARIANTS.filter(v => v.family_id === family.id)) {
      expect(q.prompt_en).not.toMatch(/previous question|previous situation|question above|as mentioned earlier/i);
      expect(q.prompt_en).toMatch(/speak|ask|tell/i);
      if (/three questions/i.test(q.prompt_en)) {
        expect(q.meaning_ko).toContain('세 가지');
        expect(JSON.stringify(getAnswerFlowHint(family.id, q))).toContain('세 가지');
      }
      if (/two (ways|possible adjustments)/i.test(q.prompt_en)) {
        expect(q.meaning_ko).toContain('두 가지');
        expect(JSON.stringify(getAnswerFlowHint(family.id, q))).toContain('두 가지');
      }
    }
  }
});

test('different learning and service tasks stay separate even when their subject is related', () => {
  for (const [first, second] of [
    ['fam_study_learning_routine', 'fam_study_study_methods_comparison'],
    ['fam_work_work_task_problem', 'fam_work_deadline_negotiation'],
    ['fam_public_services_library_use_routine', 'fam_public_services_library_lost_book_request'],
    ['fam_travel_desc', 'fam_travel_future_trip_plan'],
  ]) {
    const a = ACTIVE_QUESTION_VARIANTS.find(q => q.family_id === first)!;
    const b = ACTIVE_QUESTION_VARIANTS.find(q => q.family_id === second)!;
    expect(a).toBeDefined(); expect(b).toBeDefined();
    expect(a.family_id).not.toBe(b.family_id);
    expect(getAnswerFlowHint(a.family_id, b)).toBeNull();
    expect(getAnswerFlowHint(a.family_id, a)).not.toEqual(getAnswerFlowHint(b.family_id, b));
  }
});

test('new topics enter ALL and explicitly selected pools while existing CUSTOM selections stay narrow', () => {
  const all = buildDiscoveryPool(QUESTION_CATALOG, ALL_TOPIC_PREFERENCES, []);
  for (const family of additions) expect(all.some(p => p.family.id === family.id)).toBe(true);
  for (const topic of newTopics) {
    const pool = buildDiscoveryPool(QUESTION_CATALOG, { mode: 'CUSTOM', selectedTopicIds: [topic] }, []);
    expect(pool.length).toBeGreaterThanOrEqual(4);
    expect(pool.every(p => p.family.topic === topic)).toBe(true);
  }
  const music: TopicPreferences = { mode: 'CUSTOM', selectedTopicIds: ['music'] };
  const saved = JSON.stringify(music);
  const pool = buildDiscoveryPool(QUESTION_CATALOG, music, []);
  expect(pool.every(p => p.family.topic === 'music')).toBe(true);
  expect(JSON.stringify(music)).toBe(saved);
});

test('100-to-200 repeated catalog sync preserves saved stories, chosen scripts and custom topic preferences', async () => {
  const db = new NodeDatabaseAdapter(new Database(':memory:'));
  try {
    await db.execAsync(SCHEMA_SQL);
    await syncQuestionCatalog(db, previous);
    const user = await getOrCreateLocalProfile(db);
    const question = previous.variants.find(q => q.id === 'var_cafes_memorable_visit_1')!;
    await saveInitialStoryAndNote(db, { userId: user.id, familyId: question.family_id,
      questionVariantId: question.id, promptSnapshot: question.prompt_en, variantVersion: question.variant_version,
      inputType: 'text', storyText: 'Synthetic prior story.', initialScriptContent: 'Synthetic chosen answer.' });
    await saveTopicPreferences(db, user.id, { mode: 'CUSTOM', selectedTopicIds: ['music', 'home'] });
    const snapshot = () => Promise.all([
      db.getAllAsync('SELECT * FROM user_question_notes ORDER BY id'), db.getAllAsync('SELECT * FROM initial_stories ORDER BY id'),
      db.getAllAsync('SELECT * FROM answer_versions ORDER BY id'), db.getAllAsync('SELECT * FROM note_current_answers ORDER BY note_id'),
      db.getAllAsync('SELECT * FROM practice_attempts ORDER BY id'), db.getAllAsync('SELECT * FROM audio_assets ORDER BY id'),
      loadTopicPreferences(db, user.id),
    ]);
    const preserved = await snapshot();
    for (let restart = 0; restart < 2; restart++) {
      await syncQuestionCatalog(db, QUESTION_CATALOG);
      expect(await snapshot()).toEqual(preserved);
      expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM question_variants'))
        .toEqual({ count: QUESTION_CATALOG.variants.length });
    }
    expect(await db.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
  } finally { db.db.close(); }
});
