import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';
import { unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from '../src/data/questions';
import { getActiveTopicOptions, TOPIC_DISPLAY } from '../src/data/topics';
import { loadTopicPreferences, saveTopicPreferences } from '../src/data/topicPreferences';
import { NodeDatabaseAdapter, createNodeTestDatabase } from '../src/data/nodeDatabase';
import { migrateDatabase } from '../src/data/migrations';
import { getEligibleQuestionCatalog, normalizeTopicPreferences, retainEligibleQuestionId,
  toggleTopicPreference, TopicPreferences } from '../src/domain/topicPreferences';
import { getNextQuestionId, getSelectedQuestion } from '../src/features/home/homeQuestionFlow';
import { completeSpeakingAttempt, getAllUserNotesWithSummary, getNotePracticeAttempts,
  getOrCreateLocalProfile, saveInitialStoryAndNote } from '../src/data/repository';
import { resolveSpeakingEntry } from '../src/features/home/resolveSpeakingEntry';

const custom = (...selectedTopicIds: string[]): TopicPreferences => ({ mode: 'CUSTOM', selectedTopicIds });

test('fresh user defaults to ALL_TOPICS without freezing the current topic IDs in storage', async () => {
  const db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  try {
    const user = await getOrCreateLocalProfile(db);
    const preference = await loadTopicPreferences(db, user.id);
    expect(preference).toEqual({ mode: 'ALL_TOPICS', selectedTopicIds: [] });
    expect(await db.getFirstAsync('SELECT * FROM topic_preferences WHERE user_id = ?;', [user.id])).toBeNull();
    const eligible = getEligibleQuestionCatalog(QUESTION_CATALOG, preference);
    expect(eligible.families).toHaveLength(ACTIVE_QUESTION_FAMILIES.length);
    expect(eligible.variants).toHaveLength(ACTIVE_QUESTION_VARIANTS.length);
    expect(new Set(eligible.families.map(family => family.topic)).size).toBe(TOPIC_DISPLAY.length);
    expect(getActiveTopicOptions(eligible.families).map(topic => topic.id)).toEqual(TOPIC_DISPLAY.map(topic => topic.id));
    expect(getActiveTopicOptions(eligible.families).every(topic => topic.labelKo !== topic.id)).toBe(true);
  } finally { db.db.close(); }
});

test('CUSTOM includes only active variants in selected topics, cycles without repeat and retains an eligible current ID', () => {
  const preference = custom('music', 'home');
  const eligible = getEligibleQuestionCatalog(QUESTION_CATALOG, preference);
  expect(eligible.variants.map(v => v.id).sort()).toEqual(ACTIVE_QUESTION_VARIANTS.filter(v =>
    ACTIVE_QUESTION_FAMILIES.some(f => f.id === v.family_id && ['music', 'home'].includes(f.topic))).map(v => v.id).sort());
  expect(eligible.variants.every(variant => {
    const family = eligible.families.find(item => item.id === variant.family_id)!;
    return ['music', 'home'].includes(family.topic);
  })).toBe(true);
  const first = eligible.variants[0];
  expect(retainEligibleQuestionId(first.id, eligible.variants)).toBe(first.id);
  expect(retainEligibleQuestionId('var_park_frequent_1', eligible.variants)).toBe(first.id);
  let id = first.id;
  for (let index = 0; index < 16; index++) {
    const next = getNextQuestionId(id, eligible.variants);
    expect(next).not.toBe(id);
    expect(getSelectedQuestion(next, eligible.families, eligible.variants).variant.id).toBe(next);
    id = next;
  }
  expect(eligible.variants.some(variant => variant.family_id.startsWith('fam_park'))).toBe(false);
});

test('ALL_TOPICS automatically includes a future active Topic while CUSTOM does not', () => {
  const expanded = {
    families: [...QUESTION_CATALOG.families, { id: 'fam_new_topic_description', title_ko: '새 주제',
      topic: 'new_topic', task_type: 'description' as const, version: 1,
      answer_intent: 'Describe one new-topic place.', selection_status: 'active' as const }],
    variants: [...QUESTION_CATALOG.variants, { id: 'var_new_topic_description_1', family_id: 'fam_new_topic_description',
      prompt_en: 'Describe one place related to the new topic.', meaning_ko: '새 주제의 장소 한 곳을 묘사해 주세요.',
      answer_task: 'Describe one new-topic place.', variant_version: 1,
      source_type: 'original_app_authored' as const, review_status: 'pilot_reviewed' as const,
      production_eligible: 1, selection_status: 'active' as const }],
  };
  const all = getEligibleQuestionCatalog(expanded, { mode: 'ALL_TOPICS', selectedTopicIds: [] });
  expect(all.variants).toHaveLength(ACTIVE_QUESTION_VARIANTS.length + 1);
  expect(all.variants.some(variant => variant.id === 'var_new_topic_description_1')).toBe(true);
  expect(getActiveTopicOptions(all.families).at(-1)).toEqual({ id: 'new_topic', labelKo: '추가 주제 1' });
  const selected = getEligibleQuestionCatalog(expanded, custom('home', 'music'));
  expect(selected.variants.some(variant => variant.id === 'var_new_topic_description_1')).toBe(false);
  expect(selected.variants).toEqual(getEligibleQuestionCatalog(QUESTION_CATALOG, custom('home', 'music')).variants);
});

test('last selected Topic cannot be toggled off; stale-only CUSTOM safely becomes ALL_TOPICS', () => {
  const one = custom('park');
  expect(toggleTopicPreference(one, 'park', ACTIVE_QUESTION_FAMILIES)).toBe(one);
  expect(toggleTopicPreference({ mode: 'ALL_TOPICS', selectedTopicIds: [] }, 'park', ACTIVE_QUESTION_FAMILIES))
    .toEqual(one);
  expect(toggleTopicPreference(one, 'music', ACTIVE_QUESTION_FAMILIES)).toEqual(custom('music', 'park'));
  expect(normalizeTopicPreferences(custom('retired_topic'), QUESTION_CATALOG.families))
    .toEqual({ mode: 'ALL_TOPICS', selectedTopicIds: [] });
  expect(normalizeTopicPreferences(custom('music', 'retired_topic'), QUESTION_CATALOG.families)).toEqual(custom('music'));
  expect(getEligibleQuestionCatalog(QUESTION_CATALOG, custom('retired_topic')).variants)
    .toHaveLength(ACTIVE_QUESTION_VARIANTS.length);
});

test('CUSTOM stable Topic IDs survive DB close/reopen; stale-only row is normalized and persisted', async () => {
  const file = join(tmpdir(), `just-speak-topic-preferences-${randomUUID()}.db`);
  let native: Database.Database | null = null;
  try {
    native = new Database(file);
    const first = new NodeDatabaseAdapter(native);
    await migrateDatabase(first);
    const user = await getOrCreateLocalProfile(first);
    await saveTopicPreferences(first, user.id, custom('travel', 'home', 'music'));
    native.close(); native = null;

    native = new Database(file);
    const reopened = new NodeDatabaseAdapter(native);
    await migrateDatabase(reopened);
    expect(await loadTopicPreferences(reopened, user.id)).toEqual(custom('home', 'music', 'travel'));
    expect(await reopened.getFirstAsync('SELECT mode, selected_topic_ids_json FROM topic_preferences WHERE user_id = ?;', [user.id]))
      .toEqual({ mode: 'CUSTOM', selected_topic_ids_json: '["home","music","travel"]' });
    await reopened.runAsync('UPDATE topic_preferences SET selected_topic_ids_json = ? WHERE user_id = ?;',
      ['["retired_topic"]', user.id]);
    expect(await loadTopicPreferences(reopened, user.id)).toEqual({ mode: 'ALL_TOPICS', selectedTopicIds: [] });
    expect(await reopened.getFirstAsync('SELECT mode, selected_topic_ids_json FROM topic_preferences WHERE user_id = ?;', [user.id]))
      .toEqual({ mode: 'ALL_TOPICS', selected_topic_ids_json: '[]' });
  } finally {
    native?.close();
    unlinkSync(file);
  }
});

test('a pre-preference v4 database gains only the settings table and retains its profile', async () => {
  const db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  try {
    const user = await getOrCreateLocalProfile(db);
    await db.execAsync('DROP TABLE topic_preferences; PRAGMA user_version = 4;');
    expect((await migrateDatabase(db)).actionsApplied).toEqual(['topic_preferences_created', 'answer_ownership_added_without_rewriting_legacy', 'quality_signal_foundation_added', 'feedback_reveal_state_added_with_legacy_bypass', 'user_version_updated_to_8']);
    expect(await db.getFirstAsync('SELECT * FROM local_profiles WHERE id = ?;', [user.id])).toEqual(user);
    expect(await loadTopicPreferences(db, user.id)).toEqual({ mode: 'ALL_TOPICS', selectedTopicIds: [] });
    expect((await migrateDatabase(db)).actionsApplied).toEqual([]);
  } finally { db.db.close(); }
});

test('disabling PARK changes Home discovery only; note, answer and speaking history remain exact with no provider call', async () => {
  const db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  const fetchSpy = jest.spyOn(global, 'fetch');
  try {
    const user = await getOrCreateLocalProfile(db);
    const park = ACTIVE_QUESTION_VARIANTS.find(variant => variant.id === 'var_park_frequent_1')!;
    const note = await saveInitialStoryAndNote(db, { userId: user.id, familyId: park.family_id,
      questionVariantId: park.id, promptSnapshot: park.prompt_en, variantVersion: park.variant_version,
      inputType: 'text', storyText: 'Park story', initialScriptContent: 'I often walk in the park.' });
    const attempt = await completeSpeakingAttempt(db, { noteId: note.note.id, answerVersionId: note.answerVersion!.id,
      questionVariantId: park.id, promptSnapshot: park.prompt_en, variantVersion: park.variant_version,
      audioAsset: { id: 'topic-test-audio', file_uri: 'file:///documents/topic-test.m4a', relative_path: 'topic-test.m4a',
        duration_ms: 1000, file_size_bytes: 2000, mime_type: 'audio/m4a', category: 'practice_speaking',
        state: 'verified', created_at: '2026-09-22' }, clientActionId: 'topic-test-attempt', scriptOpened: false });
    const history = await getNotePracticeAttempts(db, note.note.id);
    const snapshot = await Promise.all(['user_question_notes', 'initial_stories', 'answer_versions', 'practice_attempts',
      'audio_assets', 'question_families', 'question_variants'].map(table => db.getAllAsync(`SELECT * FROM ${table} ORDER BY id;`)));
    const preference = await saveTopicPreferences(db, user.id, custom('home', 'music'));
    const eligible = getEligibleQuestionCatalog(QUESTION_CATALOG, preference);
    expect(eligible.variants.some(variant => variant.family_id === park.family_id)).toBe(false);
    expect((await getAllUserNotesWithSummary(db, user.id)).map(item => item.note.id)).toContain(note.note.id);
    expect(await getNotePracticeAttempts(db, note.note.id)).toEqual(history);
    expect(history.some(item => item.id === attempt.attempt.id)).toBe(true);
    expect(await Promise.all(['user_question_notes', 'initial_stories', 'answer_versions', 'practice_attempts',
      'audio_assets', 'question_families', 'question_variants'].map(table => db.getAllAsync(`SELECT * FROM ${table} ORDER BY id;`))))
      .toEqual(snapshot);
    const homeVariant = eligible.variants.find(variant => variant.id === 'var_home_comp_1')!;
    const homeFamily = eligible.families.find(family => family.id === homeVariant.family_id)!;
    expect(await resolveSpeakingEntry(db, user.id, homeFamily, homeVariant)).toMatchObject({ kind: 'new_answer' });
    expect(fetchSpy).not.toHaveBeenCalled();
  } finally { fetchSpy.mockRestore(); db.db.close(); }
});
