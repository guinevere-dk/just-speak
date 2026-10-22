import { getVaultLearning } from '../accounts/learningAccess';
import type { IDatabase } from './databaseInterface';
import { isPracticeGoal, practiceGoal, PracticeClassId, PracticeGoal } from '../domain/practiceGoal';

/** Additive tables: existing schema, recordings and learning ledgers stay intact. */
export const PRACTICE_GOALS_SQL = `CREATE TABLE IF NOT EXISTS practice_class_preferences (
 user_id TEXT PRIMARY KEY NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
 class_id INTEGER NOT NULL CHECK(class_id IN (1,2,3,4)), updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS practice_goal_snapshots (
 kind TEXT NOT NULL CHECK(kind IN ('audio','version')), entity_id TEXT NOT NULL,
 goal_json TEXT NOT NULL, PRIMARY KEY(kind,entity_id)
);`;
export async function getPracticeGoal(db: IDatabase, userId: string): Promise<PracticeGoal | null> {
  const scoped = getVaultLearning(db, userId); if (scoped) return scoped.getPracticeGoal();
  await db.execAsync(PRACTICE_GOALS_SQL);
  const row = await db.getFirstAsync<{ class_id: PracticeClassId }>('SELECT class_id FROM practice_class_preferences WHERE user_id=?', [userId]);
  return row ? practiceGoal(row.class_id) : null;
}
export async function setPracticeClass(db: IDatabase, userId: string, classId: PracticeClassId): Promise<PracticeGoal> {
  const scoped = getVaultLearning(db, userId); if (scoped) return scoped.setPracticeClass(classId);
  const goal = practiceGoal(classId);
  await db.execAsync(PRACTICE_GOALS_SQL);
  await db.runAsync(`INSERT INTO practice_class_preferences VALUES (?,?,?) ON CONFLICT(user_id)
    DO UPDATE SET class_id=excluded.class_id,updated_at=excluded.updated_at`, [userId, classId, new Date().toISOString()]);
  return goal;
}
export async function getAudioPracticeGoal(db: IDatabase, audioId: string): Promise<PracticeGoal | null> {
  const scoped = getVaultLearning(db); if (scoped) return scoped.getAudioPracticeGoal(audioId);
  return readGoalSnapshot(db, 'audio', audioId);
}
export async function getAnswerPracticeGoal(db: IDatabase, versionId: string): Promise<PracticeGoal | null> {
  const scoped = getVaultLearning(db); if (scoped) return scoped.getAnswerPracticeGoal(versionId);
  return readGoalSnapshot(db, 'version', versionId);
}
/** Internal only: callers must already have proved entity ownership. Null is a frozen unselected goal. */
export async function readGoalSnapshot(db: IDatabase, kind: 'audio' | 'version', entityId: string): Promise<PracticeGoal | null> {
  if (!await db.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name='practice_goal_snapshots'")) return null;
  const row = await db.getFirstAsync<{ goal_json: string }>('SELECT goal_json FROM practice_goal_snapshots WHERE kind=? AND entity_id=?', [kind, entityId]);
  if (!row) return null;
  const value: unknown = JSON.parse(row.goal_json);
  if (value !== null && !isPracticeGoal(value)) throw Error('PRACTICE_GOAL_INVALID');
  return value as PracticeGoal | null;
}
export async function saveGoalSnapshot(db: IDatabase, kind: 'audio' | 'version', entityId: string, goal: PracticeGoal | null): Promise<void> {
  if (!entityId || !['audio', 'version'].includes(kind) || goal !== null && !isPracticeGoal(goal)) throw Error('PRACTICE_GOAL_INVALID');
  await db.execAsync(PRACTICE_GOALS_SQL);
  const canonical = goal ? JSON.stringify(practiceGoal(goal.classId)) : 'null';
  await db.runAsync('INSERT OR IGNORE INTO practice_goal_snapshots VALUES (?,?,?)', [kind, entityId, canonical]);
  const saved = await db.getFirstAsync<{ goal_json: string }>('SELECT goal_json FROM practice_goal_snapshots WHERE kind=? AND entity_id=?', [kind, entityId]);
  if (saved?.goal_json !== canonical) throw Error('PRACTICE_GOAL_CONFLICT');
}
