import Database from 'better-sqlite3';
import baseline from './fixtures/preQuestionGrowth20261025.json';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from '../src/data/questions';
import { REPORTED_QUESTIONS } from '../src/data/questions/reported';
import { QUESTION_BANK_TARGET, QUESTION_SOURCES } from '../src/data/questionSources';
import { getQuestionPresentation, TASK_TYPE_LABELS } from '../src/data/questionPresentation';
import { getAnswerFlowHint } from '../src/data/answerFlowHints';
import { getActiveTopicOptions } from '../src/data/topics';
import { getEligibleQuestionCatalog } from '../src/domain/topicPreferences';
import { QuestionCatalog, validateQuestionCatalog } from '../src/domain/questionCatalog';
import { TASK_TYPES } from '../src/domain/types';
import { getNextQuestionId, getQuestionRotation } from '../src/features/home/homeQuestionFlow';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { SCHEMA_SQL } from '../src/data/schema';
import { syncQuestionCatalog } from '../src/data/syncQuestionCatalog';
import { loadTopicPreferences, saveTopicPreferences } from '../src/data/topicPreferences';

test('restored 200-question content is exact, and new distinct tasks are added without synonym inflation', () => {
  expect(validateQuestionCatalog(QUESTION_CATALOG)).toEqual([]);
  for (const row of baseline.families) expect(QUESTION_CATALOG.families.find(item => item.id === row.id)).toEqual(row);
  for (const row of baseline.variants) expect(QUESTION_CATALOG.variants.find(item => item.id === row.id)).toEqual(row);
  const added = ACTIVE_QUESTION_FAMILIES.filter(family => !baseline.families.some(item => item.id === family.id));
  expect(added).toHaveLength(REPORTED_QUESTIONS.length);
  for (const family of added) expect(ACTIVE_QUESTION_VARIANTS.filter(variant => variant.family_id === family.id)).toHaveLength(1);
  expect(QUESTION_BANK_TARGET).toBe(1000);
});

test('all active questions have reviewed hints and all topics and internal types have Korean labels', () => {
  expect(Object.keys(TASK_TYPE_LABELS).sort()).toEqual([...TASK_TYPES].sort());
  expect(new Set(ACTIVE_QUESTION_FAMILIES.map(family => family.task_type))).toEqual(new Set(TASK_TYPES));
  const topics = getActiveTopicOptions(ACTIVE_QUESTION_FAMILIES);
  expect(topics.every(topic => !topic.labelKo.startsWith('추가 주제'))).toBe(true);
  for (const variant of ACTIVE_QUESTION_VARIANTS) {
    const hint = getAnswerFlowHint(variant.family_id, variant);
    expect(hint?.steps).toHaveLength(3);
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === variant.family_id)!;
    expect(getQuestionPresentation(family, variant).taskLabel).toMatch(/[가-힣]/);
  }
});

test('reported practice questions link to dated candidate recollections and fail closed for a changed prompt', () => {
  for (const entry of REPORTED_QUESTIONS) {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === `fam_${entry.key}`)!;
    const variant = ACTIVE_QUESTION_VARIANTS.find(item => item.id === `var_${entry.key}_1`)!;
    const source = QUESTION_SOURCES[entry.source];
    expect(source.kind).toBe('candidate_recollection');
    expect(new URL(source.url).protocol).toBe('https:');
    expect(source.published).toMatch(/^20\d{2}/);
    expect(entry.evidence.length).toBeGreaterThan(3);
    expect(getQuestionPresentation(family, variant).source).toEqual(source);
    expect(getQuestionPresentation(family, { ...variant, prompt_en: 'Changed prompt.' }).source).toBeNull();
    expect(getQuestionPresentation(family, { ...variant, variant_version: 2 }).source).toBeNull();
    expect(getQuestionPresentation(family, { ...variant, family_id: 'wrong' }).source).toBeNull();
  }
  const original = ACTIVE_QUESTION_VARIANTS[0];
  const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === original.family_id)!;
  expect(getQuestionPresentation(family, original).source).toBeNull();
});

test('unexpected topic preparation and roleplay problem solving remain independent labels', () => {
  const lookup = (id: string) => {
    const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === id)!;
    return getQuestionPresentation(family, ACTIVE_QUESTION_VARIANTS.find(item => item.family_id === id));
  };
  expect(lookup('fam_weather_country_climate')).toMatchObject({ unexpected: true, taskLabel: '묘사' });
  expect(lookup('fam_banking_card_not_working')).toMatchObject({ unexpected: true, taskLabel: '롤플레이 · 문제 해결' });
  expect(lookup('fam_home_missing_relative_key')).toMatchObject({ unexpected: false, taskLabel: '롤플레이 · 문제 해결' });
  expect(lookup('fam_cycling_first_interest')).toMatchObject({ unexpected: false, taskLabel: '과거 경험 · 처음·계기' });
});

test('topic rotation visits every prompt once, spreads topics early, and respects an existing CUSTOM pool', () => {
  const rotation = getQuestionRotation(ACTIVE_QUESTION_VARIANTS, ACTIVE_QUESTION_FAMILIES);
  expect(new Set(rotation.map(item => item.id))).toEqual(new Set(ACTIVE_QUESTION_VARIANTS.map(item => item.id)));
  const familyById = new Map(ACTIVE_QUESTION_FAMILIES.map(item => [item.id, item]));
  const topicCount = new Set(ACTIVE_QUESTION_FAMILIES.map(item => item.topic)).size;
  expect(new Set(rotation.slice(0, topicCount).map(item => familyById.get(item.family_id)!.topic)).size).toBe(topicCount);
  let id = rotation[0].id;
  const visited = new Set<string>();
  for (let index = 0; index < rotation.length; index++) {
    visited.add(id);
    id = getNextQuestionId(id, ACTIVE_QUESTION_VARIANTS, ACTIVE_QUESTION_FAMILIES);
  }
  expect(visited.size).toBe(rotation.length);
  expect(id).toBe(rotation[0].id);
  const custom = getEligibleQuestionCatalog(QUESTION_CATALOG, { mode: 'CUSTOM', selectedTopicIds: ['home', 'music'] });
  const customRotation = getQuestionRotation(custom.variants, custom.families);
  expect(customRotation.every(item => ['home', 'music'].includes(familyById.get(item.family_id)!.topic))).toBe(true);
  expect(getQuestionRotation([custom.variants[0]], custom.families)).toEqual([custom.variants[0]]);
});

test('repeated additive catalog sync preserves existing personal rows and selected topics', async () => {
  const db = new NodeDatabaseAdapter(new Database(':memory:'));
  try {
    await db.execAsync(SCHEMA_SQL);
    await syncQuestionCatalog(db, baseline as QuestionCatalog);
    // Populate personal tables using repository operations after the base schema is ready.
    const { getOrCreateLocalProfile, saveInitialStoryAndNote, completeSpeakingAttempt } = await import('../src/data/repository');
    const user = await getOrCreateLocalProfile(db);
    const custom = { mode: 'CUSTOM' as const, selectedTopicIds: ['home', 'music'] };
    await saveTopicPreferences(db, user.id, custom);
    const old = baseline.variants.find(item => item.id === 'var_travel_desc_1')!;
    const saved = await saveInitialStoryAndNote(db, { userId: user.id, familyId: old.family_id,
      questionVariantId: old.id, promptSnapshot: old.prompt_en, variantVersion: old.variant_version,
      inputType: 'text', storyText: 'Keep my story.', initialScriptContent: 'Keep my selected answer.' });
    await completeSpeakingAttempt(db, { noteId: saved.note.id, answerVersionId: saved.answerVersion!.id,
      questionVariantId: old.id, promptSnapshot: old.prompt_en, variantVersion: old.variant_version,
      clientActionId: 'preserved-growth-attempt', scriptOpened: false,
      audioAsset: { id: 'growth-audio', file_uri: 'file:///documents/growth-audio.m4a', relative_path: 'growth-audio.m4a',
        duration_ms: 1000, file_size_bytes: 1234, mime_type: 'audio/m4a', category: 'practice_speaking', state: 'verified', created_at: '2026-10-25' } });
    const snapshot = () => Promise.all(['user_question_notes', 'initial_stories', 'answer_versions', 'note_current_answers',
      'practice_sessions', 'practice_attempts', 'audio_assets', 'topic_preferences'].map(table => db.getAllAsync(`SELECT * FROM ${table};`)));
    const before = await snapshot();
    await syncQuestionCatalog(db, QUESTION_CATALOG);
    await syncQuestionCatalog(db, QUESTION_CATALOG);
    expect(await snapshot()).toEqual(before);
    expect(await loadTopicPreferences(db, user.id)).toEqual(custom);
    expect(getEligibleQuestionCatalog(QUESTION_CATALOG, custom).families.every(item => custom.selectedTopicIds.includes(item.topic))).toBe(true);
    expect(await db.getFirstAsync('SELECT COUNT(*) count FROM question_variants WHERE production_eligible=1;')).toEqual({ count: ACTIVE_QUESTION_VARIANTS.length });
  } finally { db.db.close(); }
});
