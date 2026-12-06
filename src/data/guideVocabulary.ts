import { getVaultLearning } from '../accounts/learningAccess';
import type { IDatabase } from './databaseInterface';
import type { VocabularyItem } from './answerLearning';
import { findGuideExpression, guideExpressionToVocabularyItem } from './cramBoostGuide';

/** Additive local table; the existing v8 learning/backup contract stays intact. */
export const GUIDE_VOCABULARY_SQL = `CREATE TABLE IF NOT EXISTS saved_guide_expressions (
  user_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
  expression_id TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  PRIMARY KEY (user_id, expression_id)
);`;

export async function getSavedGuideExpressionIds(db: IDatabase, userId: string): Promise<string[]> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.getSavedGuideExpressionIds();
  if (typeof (db as any)?.getFirstAsync !== 'function' || typeof (db as any)?.getAllAsync !== 'function') return [];
  const exists = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name='saved_guide_expressions'");
  if (!exists) return [];
  const rows = await db.getAllAsync<{ expression_id: string }>(
    'SELECT expression_id FROM saved_guide_expressions WHERE user_id=? ORDER BY saved_at DESC, expression_id ASC',
    [userId],
  );
  return rows.map(row => row.expression_id);
}

export async function toggleSavedGuideExpression(db: IDatabase, userId: string, expressionId: string): Promise<string[]> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.toggleSavedGuideExpression(expressionId);
  if (!findGuideExpression(expressionId)) throw Error('GUIDE_EXPRESSION_INVALID');
  return db.withExclusiveTransactionAsync(async txn => {
    await txn.execAsync(GUIDE_VOCABULARY_SQL);
    const existing = await txn.getFirstAsync<{ expression_id: string }>(
      'SELECT expression_id FROM saved_guide_expressions WHERE user_id=? AND expression_id=?',
      [userId, expressionId],
    );
    if (existing) {
      await txn.runAsync('DELETE FROM saved_guide_expressions WHERE user_id=? AND expression_id=?', [userId, expressionId]);
    } else {
      await txn.runAsync(
        'INSERT INTO saved_guide_expressions (user_id, expression_id, saved_at) VALUES (?,?,?)',
        [userId, expressionId, new Date().toISOString()],
      );
    }
    const rows = await txn.getAllAsync<{ expression_id: string }>(
      'SELECT expression_id FROM saved_guide_expressions WHERE user_id=? ORDER BY saved_at DESC, expression_id ASC',
      [userId],
    );
    return rows.map(row => row.expression_id);
  });
}

export async function getSavedGuideVocabularyItems(db: IDatabase, userId: string): Promise<VocabularyItem[]> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.getSavedGuideVocabularyItems();
  const ids = await getSavedGuideExpressionIds(db, userId);
  const out: VocabularyItem[] = [];
  for (const id of ids) {
    const found = findGuideExpression(id);
    if (found) out.push(guideExpressionToVocabularyItem(found.guide, found.expr));
  }
  return out;
}
