import { IDatabase } from '../../src/data/databaseInterface';
import { getOrCreateLocalProfile, getQuestionVariantsByFamily, saveInitialStoryAndNote, completeSpeakingAttempt, saveQuestionLearningRecord } from '../../src/data/repository';
import { AudioAsset } from '../../src/domain/types';

export async function recallFixture(db: IDatabase, baseline = true, assisted = false) {
  const profile = await getOrCreateLocalProfile(db);
  const variant = (await getQuestionVariantsByFamily(db, 'fam_home_change'))[0];
  const { note, answerVersion } = await saveInitialStoryAndNote(db, {
    userId: profile.id, familyId: variant.family_id, questionVariantId: variant.id,
    promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version,
    inputType: 'text', storyText: 'Original typed story is not a transcript.',
    initialScriptContent: 'My current home is close to work. For example, I walk to my office.',
  });
  const audio: AudioAsset = { id: 'recall_audio', file_uri: 'file:///documents/recall.m4a', relative_path: 'recall.m4a',
    duration_ms: 5000, file_size_bytes: 4321, mime_type: 'audio/m4a', category: 'practice_speaking', state: 'verified', created_at: new Date().toISOString() };
  const { attempt } = await completeSpeakingAttempt(db, { noteId: note.id, answerVersionId: answerVersion!.id,
    questionVariantId: variant.id, promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version,
    audioAsset: audio, clientActionId: 'recall-action', scriptOpened: assisted });
  if (baseline) await saveQuestionLearningRecord(db, { id: 'baseline', note_id: note.id, question_variant_id: variant.id,
    audio_asset_id: null, answer_version_id: answerVersion!.id, practice_session_id: null, practice_attempt_id: null,
    transcript_raw: 'My home now near office. Old home far.',
    answer_generation_json: JSON.stringify({ schema_version: '1.0', expressions: [{ english_expression: 'close to work' }] }),
    practice_analysis_json: JSON.stringify({ schema_version: '1.0', status: 'ready', question_fit: 'well_matched' }),
    created_at: new Date().toISOString(), completed_at: new Date().toISOString() });
  return { note, answer: answerVersion!, attempt, audio, variant };
}

export async function historySnapshot(db: IDatabase) {
  const tables = ['initial_stories','question_learning_records','answer_versions','practice_sessions','practice_attempts','audio_assets','note_current_answers'];
  return Promise.all(tables.map(table => db.getAllAsync(`SELECT * FROM ${table} ORDER BY id;`.replace('note_current_answers ORDER BY id', 'note_current_answers ORDER BY note_id'))));
}
