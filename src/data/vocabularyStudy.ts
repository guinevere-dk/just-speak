import { getVaultLearning } from '../accounts/learningAccess';
import { IDatabase } from './databaseInterface';
import { collectVocabulary, getAnswerItems, VocabularyItem } from './answerLearning';
import { getSavedGuideVocabularyItems } from './guideVocabulary';

/** Additive local storage; the existing v8 learning/backup contract stays intact. */
export const VOCABULARY_STUDY_SQL = `CREATE TABLE IF NOT EXISTS vocabulary_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
  vocabulary_key TEXT NOT NULL,
  exposure_id TEXT NOT NULL CHECK(length(exposure_id) BETWEEN 1 AND 160),
  rating TEXT NOT NULL CHECK(rating IN ('easy','hard','restart')),
  created_at TEXT NOT NULL,
  UNIQUE(user_id,exposure_id)
);
CREATE INDEX IF NOT EXISTS idx_vocabulary_reviews_owner ON vocabulary_reviews(user_id,vocabulary_key);`;

export type VocabularyRating = 'easy' | 'hard';
export type VocabularyProgress = { easy: number; hard: number; cycleEasy: number; mastered: boolean };
export type VocabularyProgressMap = Record<string, VocabularyProgress>;
export const emptyVocabularyProgress = (): VocabularyProgress => ({ easy: 0, hard: 0, cycleEasy: 0, mastered: false });

export async function getVocabularyProgress(db: IDatabase, userId: string): Promise<VocabularyProgressMap> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.getVocabularyProgress();
  await db.execAsync(VOCABULARY_STUDY_SQL);
  const rows = await db.getAllAsync<{ vocabulary_key: string; easy: number; hard: number; cycleEasy: number }>(`
    SELECT vocabulary_key, SUM(rating='easy') easy, SUM(rating='hard') hard,
      SUM(rating='easy' AND id>COALESCE((SELECT MAX(r.id) FROM vocabulary_reviews r
        WHERE r.user_id=v.user_id AND r.vocabulary_key=v.vocabulary_key AND r.rating='restart'),0)) cycleEasy
    FROM vocabulary_reviews v WHERE user_id=? GROUP BY vocabulary_key`, [userId]);
  return Object.fromEntries(rows.map(row => [row.vocabulary_key,
    { easy: row.easy, hard: row.hard, cycleEasy: row.cycleEasy, mastered: row.cycleEasy >= 3 }]));
}

/** One durable exposure ID, one assessment, including retries after an uncertain save. */
export async function saveVocabularyRating(db: IDatabase, userId: string, key: string,
  exposureId: string, rating: VocabularyRating | 'restart'): Promise<VocabularyProgressMap> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.saveVocabularyRating(key, exposureId, rating);
  if (!key || !exposureId || exposureId.length > 160 || !['easy', 'hard', 'restart'].includes(rating)) throw Error('VOCABULARY_REVIEW_INVALID');
  return db.withExclusiveTransactionAsync(async txn => {
    await txn.execAsync(VOCABULARY_STUDY_SQL);
    const previous = await txn.getFirstAsync<{ vocabulary_key: string; rating: string }>(
      'SELECT vocabulary_key,rating FROM vocabulary_reviews WHERE user_id=? AND exposure_id=?', [userId, exposureId]);
    if (previous) {
      if (previous.vocabulary_key !== key || previous.rating !== rating) throw Error('VOCABULARY_REVIEW_CONFLICT');
      return getVocabularyProgress(txn, userId);
    }
    const owned = [...collectVocabulary(await getAnswerItems(txn, userId)), ...(await getSavedGuideVocabularyItems(txn, userId))];
    if (!owned.some(item => item.key === key)) throw Error('VOCABULARY_NOT_OWNED');
    const progress = (await getVocabularyProgress(txn, userId))[key] ?? emptyVocabularyProgress();
    if (rating !== 'restart' && progress.mastered) throw Error('VOCABULARY_ALREADY_MASTERED');
    await txn.runAsync('INSERT INTO vocabulary_reviews(user_id,vocabulary_key,exposure_id,rating,created_at) VALUES (?,?,?,?,?)',
      [userId, key, exposureId, rating, new Date().toISOString()]);
    return getVocabularyProgress(txn, userId);
  });
}

export function newVocabularyExposureId(): string {
  return `vocab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
}

/** No immediate repeats when another card exists. Hard cards have up to 4x weight. */
export function pickVocabularyCard(items: VocabularyItem[], progress: VocabularyProgressMap,
  previousKey?: string, random: () => number = Math.random): VocabularyItem | null {
  const active = items.filter(item => !progress[item.key]?.mastered);
  const choices = active.length > 1 ? active.filter(item => item.key !== previousKey) : active;
  const weights = choices.map(item => 1 + Math.min(3, progress[item.key]?.hard ?? 0));
  let cursor = random() * weights.reduce((total, value) => total + value, 0);
  for (let i = 0; i < choices.length; i++) { cursor -= weights[i]; if (cursor < 0) return choices[i]; }
  return choices[choices.length - 1] ?? null;
}

export function shuffleVocabulary(items: VocabularyItem[], random: () => number = Math.random): VocabularyItem[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
