import { IDatabase } from '../data/databaseInterface';

export interface FeedbackRevealState {
  submitted_answer_id: string;
  progress_index: number;
  feedback_reveal_started_at: string | null;
  feedback_reveal_completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function startFeedbackReveal(db: IDatabase, recordId: string) {
  const timestamp = new Date().toISOString();
  await db.runAsync(`UPDATE feedback_reveal_state SET feedback_reveal_started_at=COALESCE(feedback_reveal_started_at,?),updated_at=?
    WHERE submitted_answer_id=? AND feedback_reveal_completed_at IS NULL`, [timestamp, timestamp, recordId]);
  return getFeedbackRevealState(db, recordId);
}

export async function getFeedbackRevealState(db: IDatabase, recordId: string) {
  return db.getFirstAsync<FeedbackRevealState>('SELECT * FROM feedback_reveal_state WHERE submitted_answer_id=?', [recordId]);
}

export async function saveFeedbackRevealProgress(db: IDatabase, recordId: string, progressIndex: number) {
  if (!Number.isSafeInteger(progressIndex) || progressIndex < 0) throw new Error('INVALID_FEEDBACK_REVEAL_PROGRESS');
  const timestamp = new Date().toISOString();
  await db.runAsync(`UPDATE feedback_reveal_state SET progress_index=MAX(progress_index,?),updated_at=?
    WHERE submitted_answer_id=? AND feedback_reveal_completed_at IS NULL`, [progressIndex, timestamp, recordId]);
  return getFeedbackRevealState(db, recordId);
}

export async function completeFeedbackReveal(db: IDatabase, recordId: string, finalIndex: number) {
  if (!Number.isSafeInteger(finalIndex) || finalIndex < 0) throw new Error('INVALID_FEEDBACK_REVEAL_PROGRESS');
  const timestamp = new Date().toISOString();
  await db.runAsync(`UPDATE feedback_reveal_state SET progress_index=MAX(progress_index,?),
    feedback_reveal_completed_at=COALESCE(feedback_reveal_completed_at,?),updated_at=? WHERE submitted_answer_id=?`,
    [finalIndex, timestamp, timestamp, recordId]);
  return getFeedbackRevealState(db, recordId);
}
