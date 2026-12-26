import { getVaultLearning } from '../accounts/learningAccess';
import type { IDatabase } from './databaseInterface';
import {
  computeDailyStreak,
  computeExamDDay,
  isValidCalendarDateKey,
  type DailyStudySummary,
} from '../domain/dailyStudy';

/** Additive local table for optional exam D-Day target; PRAGMA user_version = 8 remains unchanged. */
export const USER_EXAM_TARGET_SQL = `CREATE TABLE IF NOT EXISTS user_exam_targets (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
  exam_date TEXT,
  updated_at TEXT NOT NULL
);`;

function hasQueryMethods(db: IDatabase): boolean {
  return typeof (db as any)?.getFirstAsync === 'function' && typeof (db as any)?.getAllAsync === 'function';
}

export async function getExamTargetDate(db: IDatabase, userId: string): Promise<string | null> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.getExamTargetDate();
  if (!hasQueryMethods(db)) return null;
  const exists = await db.getFirstAsync(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='user_exam_targets'",
  );
  if (!exists) return null;
  const row = await db.getFirstAsync<{ exam_date: string | null }>(
    'SELECT exam_date FROM user_exam_targets WHERE user_id = ?',
    [userId],
  );
  return isValidCalendarDateKey(row?.exam_date) ? row!.exam_date : null;
}

export async function setExamTargetDate(
  db: IDatabase,
  userId: string,
  examDate: string | null,
): Promise<string | null> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.setExamTargetDate(examDate);
  if (examDate !== null && !isValidCalendarDateKey(examDate)) {
    throw Error('INVALID_EXAM_DATE');
  }
  await db.withExclusiveTransactionAsync(async txn => {
    await txn.execAsync(USER_EXAM_TARGET_SQL);
    await txn.runAsync(
      `INSERT INTO user_exam_targets (user_id, exam_date, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET exam_date = excluded.exam_date, updated_at = excluded.updated_at`,
      [userId, examDate, new Date().toISOString()],
    );
  });
  return examDate;
}

export async function getDailyStudyActivityTimestamps(
  db: IDatabase,
  userId: string,
): Promise<string[]> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.getDailyStudyActivityTimestamps();
  if (!hasQueryMethods(db)) return [];

  const timestamps: string[] = [];
  const push = (value: string | null | undefined) => {
    if (typeof value === 'string' && value.trim()) timestamps.push(value);
  };

  const recordRows = await db.getAllAsync<{ created_at: string | null; completed_at: string | null }>(
    `SELECT r.created_at, r.completed_at
     FROM question_learning_records r
     JOIN user_question_notes n ON n.id = r.note_id
     WHERE n.user_id = ?`,
    [userId],
  );
  for (const row of recordRows) {
    push(row.created_at);
    push(row.completed_at);
  }

  const storyRows = await db.getAllAsync<{ created_at: string | null }>(
    `SELECT s.created_at
     FROM initial_stories s
     JOIN user_question_notes n ON n.id = s.note_id
     WHERE n.user_id = ?`,
    [userId],
  );
  for (const row of storyRows) push(row.created_at);

  const attemptRows = await db.getAllAsync<{ completed_at: string | null }>(
    `SELECT a.completed_at
     FROM practice_attempts a
     JOIN practice_sessions ps ON ps.id = a.session_id
     JOIN user_question_notes n ON n.id = ps.note_id
     WHERE n.user_id = ?`,
    [userId],
  );
  for (const row of attemptRows) push(row.completed_at);

  const mockExamExists = await db.getFirstAsync(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='mock_exam_sessions'",
  );
  if (mockExamExists) {
    const mockRows = await db.getAllAsync<{ created_at: string | null; completed_at: string | null }>(
      `SELECT created_at, completed_at
       FROM mock_exam_sessions
       WHERE user_id = ? AND status IN ('in_progress', 'completed')`,
      [userId],
    );
    for (const row of mockRows) {
      push(row.created_at);
      push(row.completed_at);
    }
  }

  return timestamps;
}

export async function getDailyStudySummary(
  db: IDatabase,
  userId: string,
  now: Date = new Date(),
  tzOffsetMinutes?: number,
): Promise<DailyStudySummary> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.getDailyStudySummary(now, tzOffsetMinutes);

  const [examDate, timestamps] = await Promise.all([
    getExamTargetDate(db, userId),
    getDailyStudyActivityTimestamps(db, userId),
  ]);
  const dDay = computeExamDDay(examDate, now, tzOffsetMinutes);
  const streak = computeDailyStreak(timestamps, now, tzOffsetMinutes);
  return {
    examDate,
    dDay,
    streakDays: streak.streakDays,
    completedToday: streak.completedToday,
    activeDateKeys: streak.activeDateKeys,
  };
}
