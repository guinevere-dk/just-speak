import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createNodeTestDatabase, NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { collectVocabulary, getAnswerItems, structuredExpressions } from '../src/data/answerLearning';
import { getVocabularyProgress, saveVocabularyRating, pickVocabularyCard, shuffleVocabulary, VOCABULARY_STUDY_SQL } from '../src/data/vocabularyStudy';
import { recallFixture } from './helpers/recallFixture';
import { vaultFixture, accountA, accountB } from './accounts/fixture';
import { createVaultDatabase } from '../src/accounts/learningAccess';

const expressions = [
  { english_expression: 'close to work', meaning_ko: '직장에서 가까운', usage_example: 'My home is close to work.', usage_example_ko: '우리 집은 직장에서 가깝다.' },
  { english_expression: 'back then', meaning_ko: '그때는', usage_example: 'Back then, we called our friends.' },
];
async function teach(db: NodeDatabaseAdapter) {
  await db.runAsync('UPDATE question_learning_records SET answer_generation_json=? WHERE id=?',
    [JSON.stringify({ schema_version: '1.1', status: 'ready', expressions }), 'baseline']);
  const owner = (await db.getFirstAsync<{ user_id: string }>('SELECT user_id FROM user_question_notes LIMIT 1'))!.user_id;
  return { owner, items: collectVocabulary(await getAnswerItems(db, owner)) };
}

test('cumulative easy/hard assessments, three easy completions and restart preserve all totals and practice records', async () => {
  const db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  try {
    await recallFixture(db); const { owner, items } = await teach(db); const key = items[0].key;
    const before = await db.getAllAsync('SELECT * FROM practice_attempts');
    expect(await getVocabularyProgress(db, owner)).toEqual({});
    await saveVocabularyRating(db, owner, key, 'one', 'easy');
    await saveVocabularyRating(db, owner, key, 'two', 'hard');
    const twice = await saveVocabularyRating(db, owner, key, 'three', 'easy');
    expect(twice[key]).toEqual({ easy: 2, hard: 1, cycleEasy: 2, mastered: false });
    const done = await saveVocabularyRating(db, owner, key, 'four', 'easy');
    expect(done[key]).toEqual({ easy: 3, hard: 1, cycleEasy: 3, mastered: true });
    await expect(saveVocabularyRating(db, owner, key, 'extra', 'easy')).rejects.toThrow('VOCABULARY_ALREADY_MASTERED');
    const restarted = await saveVocabularyRating(db, owner, key, 'restart', 'restart');
    expect(restarted[key]).toEqual({ easy: 3, hard: 1, cycleEasy: 0, mastered: false });
    expect((await saveVocabularyRating(db, owner, key, 'again', 'easy'))[key]).toEqual({ easy: 4, hard: 1, cycleEasy: 1, mastered: false });
    expect(await db.getAllAsync('SELECT * FROM practice_attempts')).toEqual(before);
    expect((await getAnswerItems(db, owner)).length).toBe(1);
  } finally { db.db.close(); }
});

test('concurrent duplicate submissions and uncertain-save retries have one durable vote; conflicting payloads and foreign keys fail', async () => {
  const db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  try {
    await recallFixture(db); const { owner, items } = await teach(db); const key = items[0].key;
    await Promise.all(Array.from({ length: 5 }, () => saveVocabularyRating(db, owner, key, 'same-exposure', 'hard')));
    expect((await getVocabularyProgress(db, owner))[key].hard).toBe(1);
    await expect(saveVocabularyRating(db, owner, key, 'same-exposure', 'easy')).rejects.toThrow('VOCABULARY_REVIEW_CONFLICT');
    await expect(saveVocabularyRating(db, owner, items[1].key, 'same-exposure', 'hard')).rejects.toThrow('VOCABULARY_REVIEW_CONFLICT');
    await expect(saveVocabularyRating(db, owner, 'not-in-wordbook', 'foreign', 'hard')).rejects.toThrow('VOCABULARY_NOT_OWNED');
    await expect(db.runAsync('INSERT INTO vocabulary_reviews(user_id,vocabulary_key,exposure_id,rating,created_at) VALUES(?,?,?,?,?)',
      [owner, key, 'same-exposure', 'easy', 'now'])).rejects.toThrow(/UNIQUE/);
  } finally { db.db.close(); }
});

test('additive storage survives a database close/reopen without changing the learning schema version', async () => {
  const root = mkdtempSync(join(tmpdir(), 'vocabulary-study-')), file = join(root, 'synthetic.sqlite');
  let db = await createNodeTestDatabase(false, file) as NodeDatabaseAdapter;
  try {
    await recallFixture(db); const { owner, items } = await teach(db);
    await saveVocabularyRating(db, owner, items[0].key, 'persisted', 'hard');
    db.db.close(); db = new NodeDatabaseAdapter(new Database(file));
    expect((await getVocabularyProgress(db, owner))[items[0].key].hard).toBe(1);
    await db.execAsync(VOCABULARY_STUDY_SQL);
    expect((await getVocabularyProgress(db, owner))[items[0].key].hard).toBe(1);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 8 });
  } finally { db.db.close(); rmSync(root, { recursive: true, force: true }); }
});

test('ratings route through real vault sessions, survive relogin, and cannot cross accounts or stale sessions', async () => {
  const f = await vaultFixture();
  try {
    const { items } = await teach(f.db);
    const a = await f.claim(), port = createVaultDatabase(a);
    await saveVocabularyRating(port, a.snapshot.profileId, items[0].key, 'a-exposure', 'easy');
    await f.coordinator.logout(); const b = await f.claim(accountB, 'separate');
    expect(await b.learning.getVocabularyProgress()).toEqual({});
    await expect(b.learning.saveVocabularyRating(items[0].key, 'foreign', 'easy')).rejects.toThrow('VOCABULARY_NOT_OWNED');
    await expect(getVocabularyProgress(port, a.snapshot.profileId)).rejects.toThrow('VAULT_SESSION_STALE');
    const reopened = await f.reopen(), restored = await reopened.login(accountA);
    expect((await restored.learning.getVocabularyProgress())[items[0].key].easy).toBe(1);
    await expect(getVocabularyProgress(createVaultDatabase(restored), 'other-profile')).rejects.toThrow('VAULT_ACCESS_DENIED');
  } finally { f.close(); }
});

test('weighted random draws prefer hard cards, exclude mastered cards and avoid immediate repeats', () => {
  const item = (key: string) => ({ key, expression: key, meaning: key, sources: [] });
  const items = ['normal', 'hard', 'mastered'].map(item);
  const progress = { hard: { easy: 0, hard: 3, cycleEasy: 0, mastered: false }, mastered: { easy: 3, hard: 0, cycleEasy: 3, mastered: true } };
  const draws = Array.from({ length: 1000 }, (_, i) => pickVocabularyCard(items, progress, undefined, () => (i + 0.5) / 1000)!.key);
  expect(draws.filter(key => key === 'hard')).toHaveLength(800);
  expect(draws).not.toContain('mastered');
  expect(pickVocabularyCard(items, progress, 'hard', () => 0.99)?.key).toBe('normal');
  expect(pickVocabularyCard([items[1]], progress, 'hard')?.key).toBe('hard');
  expect(pickVocabularyCard([items[2]], progress)).toBeNull();
  expect(shuffleVocabulary(items, () => 0).map(value => value.key)).toEqual(['hard', 'mastered', 'normal']);
  expect(items[0].key).toBe('normal');
});

test('translated examples stay paired to their exact source; absent translations remain absent', async () => {
  const db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  try {
    await recallFixture(db); const { owner } = await teach(db);
    const record = (await getAnswerItems(db, owner))[0], words = structuredExpressions(record);
    expect(words[0].sources[0].exampleKo).toBe('우리 집은 직장에서 가깝다.');
    expect(words[1].sources[0]).not.toHaveProperty('exampleKo');
  } finally { db.db.close(); }
});
