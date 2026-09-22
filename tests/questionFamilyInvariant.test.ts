import Database from 'better-sqlite3';
import originalCatalog from './fixtures/p4OriginalCatalog.json';
import { NodeDatabaseAdapter, createNodeTestDatabase } from '../src/data/nodeDatabase';
import { SCHEMA_SQL } from '../src/data/schema';
import { CURRENT_SCHEMA_VERSION, migrateDatabase } from '../src/data/migrations';
import { QUESTION_CATALOG } from '../src/data/seedData';
import { syncQuestionCatalog } from '../src/data/syncQuestionCatalog';
import { CatalogFamily, CatalogVariant, QuestionCatalog, getActiveCatalogQuestion } from '../src/domain/questionCatalog';
import { AudioAsset, QuestionVariant } from '../src/domain/types';
import { completeReadingRound, completeSpeakingAttempt, createAnswerVersion, getNoteCurrentAnswer, getOrCreateLocalProfile,
  getOrCreateReadingSession, saveInitialStoryAndNote, savePracticeAttemptAnalysis, saveQuestionLearningRecord, switchCurrentAnswerVersion } from '../src/data/repository';
import { resolveSpeakingEntry } from '../src/features/home/resolveSpeakingEntry';
import { loadRecallQuestionContext } from '../src/features/practice/recallQuestion';
import { getRecallAnalysisContext } from '../src/services/recallAnalysisService';
import { executeLearningPipeline } from '../src/services/learningPipelineService';
import { FakeAiQualityProvider } from '../src/ai/adapters/fakeAiQualityProvider';

let db: NodeDatabaseAdapter;
beforeEach(async () => { db = await createNodeTestDatabase() as NodeDatabaseAdapter; });
afterEach(() => { db.db.close(); });

function audio(id: string): AudioAsset {
  return { id, file_uri: `file:///documents/${id}.m4a`, relative_path: `${id}.m4a`, duration_ms: 2000,
    file_size_bytes: 1234, mime_type: 'audio/m4a', category: 'practice_speaking', state: 'verified', created_at: '2026-09-22' };
}

async function createNote(variant: QuestionVariant) {
  const user = await getOrCreateLocalProfile(db);
  const saved = await saveInitialStoryAndNote(db, { userId: user.id, familyId: variant.family_id,
    questionVariantId: variant.id, promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version,
    inputType: 'text', storyText: 'Preserved original story', initialScriptContent: `Answer for ${variant.family_id}` });
  return { ...saved, user };
}

async function speak(noteId: string, answerVersionId: string, variant: QuestionVariant, action: string) {
  return completeSpeakingAttempt(db, { noteId, answerVersionId, questionVariantId: variant.id,
    promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version, audioAsset: audio(action),
    clientActionId: action, scriptOpened: false });
}

async function history() {
  const tables = ['user_question_notes', 'initial_stories', 'answer_versions', 'practice_sessions', 'practice_attempts',
    'question_learning_records', 'practice_attempt_analyses', 'audio_assets'];
  return Promise.all([...tables.map(table => db.getAllAsync(`SELECT * FROM ${table} ORDER BY id;`)),
    db.getAllAsync('SELECT * FROM note_current_answers ORDER BY note_id;')]);
}

// Test-only HOME description question; this does not expand the product catalog.
const homeComparison = getActiveCatalogQuestion(QUESTION_CATALOG, 'var_home_comp_1');
const homeDescriptionFamily: CatalogFamily = { ...homeComparison.family, id: 'test_home_description', task_type: 'description',
  title_ko: '현재 집 묘사', answer_intent: 'Describe the current home without comparing other homes.' };
const homeDescriptionVariant: CatalogVariant = { ...homeComparison.variant, id: 'test_home_description_1', family_id: homeDescriptionFamily.id,
  prompt_en: 'Describe the home you live in now.', meaning_ko: '지금 사는 집을 묘사해 주세요.', answer_task: 'Current home description.' };
const homeCatalog: QuestionCatalog = { families: [homeDescriptionFamily, homeComparison.family], variants: [homeDescriptionVariant, homeComparison.variant] };

test('same Family reuses one note and v1 across A1/A2; switching explicitly to v2 never rewrites earlier attempts', async () => {
  const a1 = getActiveCatalogQuestion(QUESTION_CATALOG, 'var_travel_desc_1');
  const a2 = getActiveCatalogQuestion(QUESTION_CATALOG, 'var_travel_desc_2');
  const { note, answerVersion: v1, user } = await createNote(a1.variant);
  const first = await speak(note.id, v1!.id, a1.variant, 'first');
  const entry = await resolveSpeakingEntry(db, user.id, a2.family, a2.variant);
  expect(entry).toMatchObject({ kind: 'recall', noteId: note.id, answerVersionId: v1!.id, variant: a2.variant });
  const screen = await loadRecallQuestionContext(db, note.id, v1!.id, a2.variant);
  expect(screen.question).toEqual({ questionVariantId: a2.variant.id, promptSnapshot: a2.variant.prompt_en, variantVersion: 1 });
  const second = await speak(note.id, v1!.id, a2.variant, 'second');
  expect(second.attempt).toMatchObject({ question_variant_id: a2.variant.id, prompt_snapshot: a2.variant.prompt_en, answer_version_id: v1!.id });
  const before = await db.getAllAsync('SELECT * FROM practice_attempts ORDER BY id;');
  const v2 = await createAnswerVersion(db, note.id, 'A revised scaffold for the same destination.', 'user_written');
  expect((await getNoteCurrentAnswer(db, note.id))?.id).toBe(v1!.id);
  await switchCurrentAnswerVersion(db, note.id, v2.id);
  expect(await resolveSpeakingEntry(db, user.id, a2.family, a2.variant)).toMatchObject({ answerVersionId: v2.id });
  const third = await speak(note.id, v2.id, a2.variant, 'third');
  expect(third.attempt.answer_version_id).toBe(v2.id);
  expect(await db.getAllAsync('SELECT * FROM practice_attempts WHERE id != ? ORDER BY id;', [third.attempt.id])).toEqual(before);
  const historical = await getRecallAnalysisContext(db, first.attempt.id);
  expect(historical.answer.id).toBe(v1!.id);
  expect(historical.attempt.prompt_snapshot).toBe(a1.variant.prompt_en);
  expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM user_question_notes;')).toEqual({ count: 1 });
});

test('same HOME topic with a different intent starts its own note flow and rejects a forged Family/Variant pair', async () => {
  await syncQuestionCatalog(db, homeCatalog);
  const { user } = await createNote(homeDescriptionVariant);
  const before = await history();
  expect(await resolveSpeakingEntry(db, user.id, homeComparison.family, homeComparison.variant, homeCatalog)).toMatchObject({ kind: 'initial' });
  await expect(resolveSpeakingEntry(db, user.id, homeDescriptionFamily, homeComparison.variant, homeCatalog)).rejects.toThrow(/Family/);
  expect(await history()).toEqual(before);
});

test('recording load, speaking save and reading save reject cross-Family questions before any accepted record', async () => {
  await syncQuestionCatalog(db, homeCatalog);
  const { note, answerVersion: answer } = await createNote(homeDescriptionVariant);
  const reading = await getOrCreateReadingSession(db, note.id, answer!.id);
  const before = await history();
  await expect(loadRecallQuestionContext(db, note.id, answer!.id, homeComparison.variant)).rejects.toThrow(/Family/);
  await expect(speak(note.id, answer!.id, homeComparison.variant, 'wrong-family')).rejects.toThrow(/Family/);
  await expect(completeReadingRound(db, { sessionId: reading.id, roundNumber: 1, completionId: 'wrong-read',
    questionVariantId: homeComparison.variant.id, promptSnapshot: homeComparison.variant.prompt_en,
    variantVersion: 1, answerVersionId: answer!.id })).rejects.toThrow(/Family/);
  expect(await history()).toEqual(before);
});

test('InitialStory and learning-record writes cannot attach a Variant to another Family', async () => {
  await syncQuestionCatalog(db, homeCatalog);
  const { note, answerVersion: answer, user } = await createNote(homeDescriptionVariant);
  const before = await history();
  await expect(saveInitialStoryAndNote(db, { userId: user.id, familyId: homeComparison.family.id,
    questionVariantId: homeDescriptionVariant.id, promptSnapshot: homeDescriptionVariant.prompt_en, variantVersion: 1,
    inputType: 'text', storyText: 'Wrong association' })).rejects.toThrow(/Family/);
  await expect(saveQuestionLearningRecord(db, { id: 'wrong-record', note_id: note.id, question_variant_id: homeComparison.variant.id,
    answer_version_id: answer!.id, audio_asset_id: null, practice_session_id: null, practice_attempt_id: null,
    transcript_raw: 'test', answer_generation_json: '{}', practice_analysis_json: '{}', created_at: '2026-09-22', completed_at: '2026-09-22' })).rejects.toThrow(/Family/);
  expect(await history()).toEqual(before);
});

test('another note answer cannot be loaded or saved even with a compatible-looking selected prompt', async () => {
  await syncQuestionCatalog(db, homeCatalog);
  const description = await createNote(homeDescriptionVariant);
  const comparison = await createNote(homeComparison.variant);
  const before = await history();
  await expect(loadRecallQuestionContext(db, comparison.note.id, description.answerVersion!.id, homeComparison.variant)).rejects.toThrow();
  await expect(speak(comparison.note.id, description.answerVersion!.id, homeComparison.variant, 'wrong-answer')).rejects.toThrow(/AnswerVersion/);
  expect(await history()).toEqual(before);
});

test('learning pipeline rejects incompatible or forged Family identity before invoking any provider', async () => {
  await syncQuestionCatalog(db, homeCatalog);
  const user = await getOrCreateLocalProfile(db);
  const fake = new FakeAiQualityProvider();
  const transcribe = jest.spyOn(fake, 'transcribe');
  const generate = jest.spyOn(fake, 'generateAnswer');
  const analyze = jest.spyOn(fake, 'analyzePractice');
  const before = await history();
  for (const variant of [homeComparison.variant, { ...homeComparison.variant, family_id: homeDescriptionFamily.id }]) {
    await expect(executeLearningPipeline({ db, userId: user.id, family: homeDescriptionFamily, variant,
      audioAsset: audio('rejected-pipeline'), requestedStyle: 'simple', providers: {
        transcriptionProvider: fake, answerGenerationProvider: fake, practiceAnalysisProvider: fake,
      } })).rejects.toThrow(/Family/);
  }
  expect(transcribe).not.toHaveBeenCalled();
  expect(generate).not.toHaveBeenCalled();
  expect(analyze).not.toHaveBeenCalled();
  expect(await history()).toEqual(before);
});

test('old park history, P2 records, read sessions, analyses and audio survive catalog correction without a schema migration', async () => {
  db.db.close();
  db = new NodeDatabaseAdapter(new Database(':memory:'));
  await db.execAsync(SCHEMA_SQL);
  const legacyCatalog: QuestionCatalog = {
    families: originalCatalog.families.map(family => ({ ...family, task_type: family.task_type as CatalogFamily['task_type'], answer_intent: 'Legacy audit fixture', selection_status: 'active' })),
    variants: originalCatalog.variants.map(variant => ({ ...variant, source_type: 'original_development_fixture', review_status: 'development_only', answer_task: 'Legacy audit fixture', selection_status: 'active' })),
  };
  await syncQuestionCatalog(db, legacyCatalog);
  await db.execAsync(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
  const oldVariant = legacyCatalog.variants.find(variant => variant.id === 'var_park_2')!;
  const { note, answerVersion: answer, user } = await createNote(oldVariant);
  const reading = await getOrCreateReadingSession(db, note.id, answer!.id);
  await completeReadingRound(db, { sessionId: reading.id, roundNumber: 1, completionId: 'old-reading',
    questionVariantId: oldVariant.id, promptSnapshot: oldVariant.prompt_en, variantVersion: 1, answerVersionId: answer!.id });
  const oldAttempt = await speak(note.id, answer!.id, oldVariant, 'old-audio');
  await saveQuestionLearningRecord(db, { id: 'old-learning', note_id: note.id, question_variant_id: oldVariant.id,
    answer_version_id: answer!.id, audio_asset_id: oldAttempt.attempt.audio_asset_id, practice_session_id: null, practice_attempt_id: null,
    transcript_raw: 'Original text', answer_generation_json: '{}', practice_analysis_json: '{}', created_at: '2026-09-21', completed_at: '2026-09-21' });
  await savePracticeAttemptAnalysis(db, { id: 'old-analysis', practice_attempt_id: oldAttempt.attempt.id, answer_version_id: answer!.id,
    recall_transcript_raw: 'Historical transcript', transcription_schema_version: '1.0', practice_analysis_json: '{"schema_version":"1.1"}',
    analysis_schema_version: '1.1', status: 'completed', error_message: null, error_stage: null, run_owner: null,
    created_at: '2026-09-21', updated_at: '2026-09-21', completed_at: '2026-09-21' });
  const before = await history();
  const migration = await migrateDatabase(db);
  expect(migration.previousVersion).toBe(CURRENT_SCHEMA_VERSION);
  expect(migration.actionsApplied).toEqual([]);
  expect(await history()).toEqual(before);
  await migrateDatabase(db);
  expect(await history()).toEqual(before);
  const restored = await loadRecallQuestionContext(db, note.id, answer!.id);
  expect(restored.question).toEqual({ questionVariantId: oldVariant.id, promptSnapshot: oldVariant.prompt_en, variantVersion: 1 });
  expect((await getRecallAnalysisContext(db, oldAttempt.attempt.id)).answer.id).toBe(answer!.id);
  const replacement = getActiveCatalogQuestion(QUESTION_CATALOG, 'var_park_neighborhood_1');
  expect(await resolveSpeakingEntry(db, user.id, replacement.family, replacement.variant)).toMatchObject({ kind: 'initial' });
  await expect(loadRecallQuestionContext(db, note.id, answer!.id, replacement.variant)).rejects.toThrow(/Family/);
  const otherLegacy = legacyCatalog.variants.find(variant => variant.id === 'var_park_1')!;
  await expect(speak(note.id, answer!.id, otherLegacy, 'legacy-cross-prompt')).rejects.toThrow(/처음 답한 질문/);
  expect(await history()).toEqual(before);
  expect(await db.getAllAsync('PRAGMA foreign_key_check;')).toEqual([]);
});

test('content sync rejects historical reparenting or prompt rewriting atomically', async () => {
  const before = await db.getAllAsync('SELECT * FROM question_variants ORDER BY id;');
  for (const change of [{ family_id: 'fam_home_change' }, { prompt_en: 'Materially different question' }]) {
    const invalid: QuestionCatalog = { ...QUESTION_CATALOG,
      variants: QUESTION_CATALOG.variants.map((variant, index) => index === 0 ? { ...variant, ...change } : variant) };
    await expect(syncQuestionCatalog(db, invalid)).rejects.toThrow(/Historical Variant identity conflict/);
    expect(await db.getAllAsync('SELECT * FROM question_variants ORDER BY id;')).toEqual(before);
  }
});
