import { getVaultLearning } from '../accounts/learningAccess';
import { IDatabase } from './databaseInterface';
import { assertSurveyAnswers, assertSurveyState, emptySurveyState, SurveyAnswers, surveyErrors, SurveyState } from '../domain/opicSurvey';

export const SURVEY_SQL = `CREATE TABLE IF NOT EXISTS opic_surveys (
  user_id TEXT PRIMARY KEY REFERENCES local_profiles(id) ON DELETE RESTRICT,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);`;
export async function loadSurvey(db: IDatabase, userId: string): Promise<SurveyState> {
  const scoped = getVaultLearning(db, userId); if (scoped) return scoped.loadSurvey();
  const exists = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name='opic_surveys'");
  if (!exists) return emptySurveyState();
  const row = await db.getFirstAsync<{ state_json: string }>('SELECT state_json FROM opic_surveys WHERE user_id=?', [userId]);
  if (!row) return emptySurveyState();
  const state: unknown = JSON.parse(row.state_json); assertSurveyState(state); return state;
}
/** Shared by scoped mutation and restore, already inside an exclusive transaction. */
export async function writeSurvey(db: IDatabase, userId: string, state: SurveyState): Promise<SurveyState> {
  assertSurveyState(state);
  await db.execAsync(SURVEY_SQL);
  await db.runAsync('INSERT INTO opic_surveys(user_id,state_json,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at',
    [userId, JSON.stringify(state), new Date().toISOString()]);
  return state;
}
export type SurveyMutation =
  | { kind: 'draft'; answers: SurveyAnswers; step: number }
  | { kind: 'apply'; answers: SurveyAnswers }
  | { kind: 'dismiss' }
  | { kind: 'deactivate' };
export async function mutateSurvey(db: IDatabase, userId: string, revision: number, change: SurveyMutation): Promise<SurveyState> {
  const scoped = getVaultLearning(db, userId); if (scoped) return scoped.mutateSurvey(revision, change);
  // Snapshot before crossing an async boundary. Caller-owned arrays cannot alter the committed choice.
  const input: SurveyMutation = JSON.parse(JSON.stringify(change));
  return db.withExclusiveTransactionAsync(async txn => {
    const current = await loadSurvey(txn, userId);
    if (current.revision !== revision) throw Error('SURVEY_CONFLICT');
    const next = { ...current, revision: current.revision + 1 };
    if (input.kind === 'draft' || input.kind === 'apply') {
      assertSurveyAnswers(input.answers);
      if (input.kind === 'apply') {
        if (surveyErrors(input.answers).length) throw Error('SURVEY_INCOMPLETE');
        next.applied = input.answers; next.draft = null; next.draftStep = 5;
      } else {
        if (!Number.isInteger(input.step) || input.step < 0 || input.step > 5) throw Error('SURVEY_INVALID');
        next.draft = input.answers; next.draftStep = input.step;
      }
      next.prompt = 'dismissed';
    } else if (input.kind === 'dismiss') next.prompt = 'dismissed';
    else if (input.kind === 'deactivate') {
      next.draft = current.draft ?? current.applied; next.applied = null; next.prompt = 'dismissed';
      await txn.runAsync("INSERT INTO topic_preferences(user_id,mode,selected_topic_ids_json) VALUES(?,'ALL_TOPICS','[]') ON CONFLICT(user_id) DO UPDATE SET mode='ALL_TOPICS',selected_topic_ids_json='[]'", [userId]);
    } else throw Error('SURVEY_INVALID');
    return writeSurvey(txn, userId, next);
  });
}
/** Called only after feedback reveal actually completes. Historical users with
 * multiple feedbacks never get a new unsolicited first-feedback prompt. */
export async function offerSurveyAfterFeedback(db: IDatabase, userId: string, recordId: string): Promise<SurveyState> {
  const scoped = getVaultLearning(db, userId); if (scoped) return scoped.offerSurveyAfterFeedback(recordId);
  return db.withExclusiveTransactionAsync(async txn => {
    const state = await loadSurvey(txn, userId);
    if (state.prompt !== 'unseen' || state.applied || state.draft) return state;
    const completed = await txn.getAllAsync<{ id: string }>(`SELECT r.id FROM question_learning_records r
      JOIN user_question_notes n ON n.id=r.note_id JOIN feedback_reveal_state f ON f.submitted_answer_id=r.id
      WHERE n.user_id=? AND f.feedback_reveal_completed_at IS NOT NULL AND r.answer_generation_json IS NOT NULL
      AND r.answer_generation_json<>'null' ORDER BY r.created_at,r.id LIMIT 2`, [userId]);
    if (!completed.some(row => row.id === recordId)) return state;
    return writeSurvey(txn, userId, { ...state, revision: state.revision + 1,
      prompt: completed.length === 1 ? 'available' : 'dismissed', promptRecordId: recordId });
  });
}
