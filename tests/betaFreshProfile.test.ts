import { createNodeTestDatabase, NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { getAllUserNotesWithSummary, getOrCreateLocalProfile, saveInitialStoryAndNote } from '../src/data/repository';
import { loadTopicPreferences } from '../src/data/topicPreferences';
import { getEligibleQuestionCatalog } from '../src/domain/topicPreferences';
import { QUESTION_CATALOG } from '../src/data/questions';
import { resolveSpeakingEntry } from '../src/features/home/resolveSpeakingEntry';
import { migrateDatabase } from '../src/data/migrations';

// Isolated SQLite only: this does not claim fresh Android permission or installer coverage.
test('empty beta profile can discover a question, save its first offline Note, and retain it after migration', async () => {
  const db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  try {
    const profile = await getOrCreateLocalProfile(db);
    expect(await getAllUserNotesWithSummary(db, profile.id)).toEqual([]);
    const preferences = await loadTopicPreferences(db, profile.id);
    expect(preferences).toEqual({ mode: 'ALL_TOPICS', selectedTopicIds: [] });
    const catalog = getEligibleQuestionCatalog(QUESTION_CATALOG, preferences);
    const variant = catalog.variants[0];
    const family = catalog.families.find(item => item.id === variant.family_id)!;
    expect(variant.prompt_en.trim().length).toBeGreaterThan(0);
    expect(await resolveSpeakingEntry(db, profile.id, family, variant)).toMatchObject({ kind: 'initial', variant });
    const saved = await saveInitialStoryAndNote(db, {
      userId: profile.id, familyId: family.id, questionVariantId: variant.id,
      promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version,
      inputType: 'text', storyText: 'Isolated beta audit test story.', audioAsset: null,
      initialScriptContent: 'This is my practice script.', scriptSourceType: 'user_written',
    });
    const before = await getAllUserNotesWithSummary(db, profile.id);
    expect(before).toHaveLength(1);
    expect(await resolveSpeakingEntry(db, profile.id, family, variant)).toMatchObject({ kind: 'recall', noteId: saved.note.id });
    await migrateDatabase(db);
    expect((await getOrCreateLocalProfile(db)).id).toBe(profile.id);
    expect(await getAllUserNotesWithSummary(db, profile.id)).toEqual(before);
    expect(await db.getAllAsync('PRAGMA foreign_key_check;')).toEqual([]);
  } finally { db.db.close(); }
});
