import { getVaultLearning } from '../accounts/learningAccess';
import type { IDatabase } from './databaseInterface';

/** Additive local table for unread AI coaching indicators ("new coached answer" green dot). */
export const NOTE_SEEN_STATE_SQL = `CREATE TABLE IF NOT EXISTS note_seen_state (
  user_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
  record_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('unread', 'seen')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, record_id)
);`;

function hasQueryMethods(db: IDatabase): boolean {
  return typeof (db as any)?.getFirstAsync === 'function' && typeof (db as any)?.getAllAsync === 'function';
}

export async function getUnreadCoachedRecordIds(db: IDatabase, userId: string): Promise<string[]> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.getUnreadCoachedRecordIds();
  if (!hasQueryMethods(db)) return [];
  const exists = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name='note_seen_state'");
  if (!exists) return [];
  const rows = await db.getAllAsync<{ record_id: string }>(
    "SELECT record_id FROM note_seen_state WHERE user_id=? AND state='unread'",
    [userId],
  );
  return rows.map(row => row.record_id);
}

export async function markAnswerUnread(db: IDatabase, userId: string, recordId: string): Promise<void> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.markAnswerUnread(recordId);
  if (!recordId) return;
  await db.withExclusiveTransactionAsync(async txn => {
    await txn.execAsync(NOTE_SEEN_STATE_SQL);
    await txn.runAsync(
      `INSERT INTO note_seen_state (user_id, record_id, state, updated_at) VALUES (?, ?, 'unread', ?)
       ON CONFLICT(user_id, record_id) DO UPDATE SET state = 'unread', updated_at = excluded.updated_at`,
      [userId, recordId, new Date().toISOString()],
    );
  });
}

export async function markAnswerSeen(db: IDatabase, userId: string, recordId: string): Promise<boolean> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.markAnswerSeen(recordId);
  if (!recordId || !hasQueryMethods(db)) return false;
  return db.withExclusiveTransactionAsync(async txn => {
    const exists = await txn.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name='note_seen_state'");
    if (!exists) return false;
    const current = await txn.getFirstAsync<{ state: string }>(
      'SELECT state FROM note_seen_state WHERE user_id=? AND record_id=?',
      [userId, recordId],
    );
    if (!current || current.state !== 'unread') return false;
    await txn.runAsync(
      "UPDATE note_seen_state SET state='seen', updated_at=? WHERE user_id=? AND record_id=? AND state='unread'",
      [new Date().toISOString(), userId, recordId],
    );
    return true;
  });
}
