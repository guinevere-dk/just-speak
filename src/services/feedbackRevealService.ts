import { getVaultLearning, getScopedRecording } from '../accounts/learningAccess';
import { IDatabase } from '../data/databaseInterface';
import { getAudioPracticeGoal } from '../data/practiceGoals';

export interface FeedbackRevealState {
  submitted_answer_id: string;
  progress_index: number;
  feedback_reveal_started_at: string | null;
  feedback_reveal_completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type FeedbackRevealPhase = 'PREVIEW' | 'COACHING' | 'COMPLETE';

/**
 * The existing nullable timestamps are the durable phase boundary. Keeping the
 * phase derived here lets preview survive process death without a schema 9
 * migration or a second source of truth.
 */
export function resolveFeedbackRevealPhase(
  state: Pick<FeedbackRevealState, 'feedback_reveal_started_at' | 'feedback_reveal_completed_at'>,
): FeedbackRevealPhase {
  if (state.feedback_reveal_completed_at) return 'COMPLETE';
  if (state.feedback_reveal_started_at) return 'COACHING';
  return 'PREVIEW';
}

export interface PendingFeedbackRevealAnswer {
  recordId: string;
  noteId: string;
}

export interface FeedbackRevealAnswerData extends PendingFeedbackRevealAnswer {
  durationMs?: number | null;
  practiceGoal?: import('../domain/practiceGoal').PracticeGoal | null;
  transcript: string;
  answerGenerationJson: string;
}

export async function startFeedbackReveal(db: IDatabase, recordId: string):Promise<FeedbackRevealState|null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.startFeedbackReveal(recordId);

  const timestamp = new Date().toISOString();
  await db.runAsync(`UPDATE feedback_reveal_state SET feedback_reveal_started_at=COALESCE(feedback_reveal_started_at,?),updated_at=?
    WHERE submitted_answer_id=? AND feedback_reveal_completed_at IS NULL`, [timestamp, timestamp, recordId]);
  return getFeedbackRevealState(db, recordId);
}

export async function getFeedbackRevealState(db: IDatabase, recordId: string):Promise<FeedbackRevealState|null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getFeedbackRevealState(recordId);

  return db.getFirstAsync<FeedbackRevealState>('SELECT * FROM feedback_reveal_state WHERE submitted_answer_id=?', [recordId]);
}

/**
 * The incomplete reveal row is the durable pending-route marker. New submits
 * keep their exact id in memory; this query is only the process-restart path.
 * Oldest-first is deterministic if an older v18 install left more than one
 * incomplete row, and never infers ownership from the latest note timestamp.
 */
export async function getPendingFeedbackRevealAnswer(db: IDatabase, userId: string):Promise<PendingFeedbackRevealAnswer|null> {
  const scoped=getVaultLearning(db,userId);if(scoped)return scoped.getPendingFeedbackRevealAnswer();

  const row = await db.getFirstAsync<{ submitted_answer_id: string; note_id: string }>(`SELECT s.submitted_answer_id,r.note_id
    FROM feedback_reveal_state s
    JOIN question_learning_records r ON r.id=s.submitted_answer_id
    JOIN user_question_notes n ON n.id=r.note_id
    WHERE n.user_id=? AND s.feedback_reveal_completed_at IS NULL
    ORDER BY s.created_at ASC,s.submitted_answer_id ASC LIMIT 1`, [userId]);
  return row ? { recordId: row.submitted_answer_id, noteId: row.note_id } : null;
}

export async function getFeedbackRevealAnswerData(db: IDatabase, userId: string, recordId: string):Promise<FeedbackRevealAnswerData|null> {
  const scoped=getVaultLearning(db,userId);if(scoped)return scoped.getFeedbackRevealAnswerData(recordId);

  const row = await db.getFirstAsync<{
    id: string; note_id: string; transcript_raw: string; answer_generation_json: string;audio_asset_id:string|null;duration_ms:number|null;
  }>(`SELECT r.id,r.note_id,r.transcript_raw,r.answer_generation_json,r.audio_asset_id,a.duration_ms
    FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id LEFT JOIN audio_assets a ON a.id=r.audio_asset_id
    WHERE r.id=? AND n.user_id=?`, [recordId, userId]);
  return row ? {
    recordId: row.id,
    noteId: row.note_id,
    transcript: row.transcript_raw,
    answerGenerationJson: row.answer_generation_json,
    durationMs: row.duration_ms,
    practiceGoal: row.audio_asset_id?await getAudioPracticeGoal(db,row.audio_asset_id):null,
  } : null;
}

export async function saveFeedbackRevealProgress(db: IDatabase, recordId: string, progressIndex: number):Promise<FeedbackRevealState|null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.saveFeedbackRevealProgress(recordId,progressIndex);

  if (!Number.isSafeInteger(progressIndex) || progressIndex < 0) throw new Error('INVALID_FEEDBACK_REVEAL_PROGRESS');
  const timestamp = new Date().toISOString();
  await db.runAsync(`UPDATE feedback_reveal_state SET progress_index=?,updated_at=?
    WHERE submitted_answer_id=? AND feedback_reveal_completed_at IS NULL`, [progressIndex, timestamp, recordId]);
  return getFeedbackRevealState(db, recordId);
}

export async function completeFeedbackReveal(db: IDatabase, recordId: string, finalIndex: number):Promise<FeedbackRevealState|null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.completeFeedbackReveal(recordId,finalIndex);

  if (!Number.isSafeInteger(finalIndex) || finalIndex < 0) throw new Error('INVALID_FEEDBACK_REVEAL_PROGRESS');
  const timestamp = new Date().toISOString();
  await db.runAsync(`UPDATE feedback_reveal_state SET progress_index=MAX(progress_index,?),
    feedback_reveal_completed_at=COALESCE(feedback_reveal_completed_at,?),updated_at=? WHERE submitted_answer_id=?`,
    [finalIndex, timestamp, timestamp, recordId]);
  return getFeedbackRevealState(db, recordId);
}
