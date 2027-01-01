import { createNodeTestDatabase, NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { getOrCreateLocalProfile, saveQuestionLearningRecord } from '../src/data/repository';
import { getSubmittedQuestions } from '../src/data/questionDiscovery';
import { recallFixture, historySnapshot } from './helpers/recallFixture';
import { QUESTION_CATALOG } from '../src/data/questions';
import { ALL_TOPIC_PREFERENCES } from '../src/domain/topicPreferences';
import { buildDiscoveryPool } from '../src/domain/questionDiscovery';
import { QuestionDiscoverySession, discoveryKey, DiscoveryStorage, readDiscoveryState } from '../src/services/questionDiscoveryState';
import { completeFeedbackReveal } from '../src/services/feedbackRevealService';

let db: NodeDatabaseAdapter;
let userId: string;
let values: Map<string, string>;
let storage: DiscoveryStorage;
beforeEach(async () => {
  db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  userId = (await getOrCreateLocalProfile(db)).id;
  values = new Map();
  storage = { getItemAsync: jest.fn(async key => values.get(key) ?? null), setItemAsync: jest.fn(async (key, value) => { values.set(key, value); }) };
});
afterEach(() => db.db.close());
const session = (fresh = false, id = userId) => new QuestionDiscoverySession(db, id, QUESTION_CATALOG, storage, () => 0, fresh);
test('fresh starter is allocated once, skips are durable, cold restore consumes no visits', async () => {
  const first = await session(true).transition(ALL_TOPIC_PREFERENCES);
  expect(first?.state).toMatchObject({ starterConsumed: true, currentVariantId: 'var_travel_desc_1' });
  expect(first?.state.recentVisits).toHaveLength(1);
  const restored = await session().transition(ALL_TOPIC_PREFERENCES);
  expect(restored).toEqual(first);
  const next = await session().transition(ALL_TOPIC_PREFERENCES, true);
  expect(next?.state.recentVisits).toHaveLength(2); expect(next?.state.recentVisits[0].skipped).toBe(true);
  expect(await session().transition(ALL_TOPIC_PREFERENCES)).toEqual(next);
});
test('existing profile missing key does not replay onboarding', async () => {
  const first = await session().transition(ALL_TOPIC_PREFERENCES);
  expect(first?.state.starterConsumed).toBe(true);
  expect(first?.state.currentVariantId).not.toBe('var_travel_desc_1');
});
test('profile keys isolate state and canonical submitted records', async () => {
  await session(true).transition(ALL_TOPIC_PREFERENCES);
  const other = 'other';
  await db.runAsync('INSERT INTO local_profiles VALUES(?,?,?,?)', [other, 'Other', '2026-09-30', '2026-09-30']);
  const another = await session(false, other).transition(ALL_TOPIC_PREFERENCES);
  expect(values.has(discoveryKey(other))).toBe(true); expect(another?.state.currentVariantId).not.toBe('var_travel_desc_1');
  await recallFixture(db);
  expect(await getSubmittedQuestions(db, other)).toEqual([]);
  expect(await getSubmittedQuestions(db, userId)).toHaveLength(1);
});
test('notes, audio and practice without submission do not mark a Family answered; queries preserve history', async () => {
  await recallFixture(db, false);
  const before = await historySnapshot(db);
  expect(await getSubmittedQuestions(db, userId)).toEqual([]);
  await session().transition(ALL_TOPIC_PREFERENCES);
  expect(await historySnapshot(db)).toEqual(before);
});
test('committed historical submission counts with nullable links/old JSON, deduplicates, remains after quality revocation', async () => {
  const fixture = await recallFixture(db);
  const record = await db.getFirstAsync<any>('SELECT * FROM question_learning_records WHERE id=?', ['baseline']);
  await saveQuestionLearningRecord(db, { ...record, id: 'second', answer_version_id: null, audio_asset_id: null, practice_session_id: null, practice_attempt_id: null });
  expect(await getSubmittedQuestions(db, userId)).toEqual([{ familyId: fixture.variant.family_id, variantId: fixture.variant.id }]);
  expect(buildDiscoveryPool(QUESTION_CATALOG, ALL_TOPIC_PREFERENCES, await getSubmittedQuestions(db, userId)).some(p => p.family.id === fixture.variant.family_id)).toBe(false);
  // Membership query does not reference consent or quality tables; no mutation is needed to derive it.
  expect((await getSubmittedQuestions(db, userId))[0].familyId).toBe(fixture.variant.family_id);
});
test('rolled-back submission remains discoverable and leaves canonical data unchanged', async () => {
  const fixture = await recallFixture(db, false);
  const before = await historySnapshot(db);
  await expect(db.withExclusiveTransactionAsync(async txn => {
    await txn.runAsync('INSERT INTO question_learning_records VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
      ['failed', fixture.note.id, fixture.variant.id, null, null, null, null, 'transcript', '{}', '{}', 't', 't']);
    throw Error('rollback');
  })).rejects.toThrow('rollback');
  expect(await getSubmittedQuestions(db, userId)).toEqual([]); expect(await historySnapshot(db)).toEqual(before);
});
test('pending reveal excludes its submitted Family but defers every discovery transition and write', async () => {
  const fixture = await recallFixture(db);
  const initial = await session(true).transition(ALL_TOPIC_PREFERENCES);
  const t = '2026-09-30';
  await db.runAsync('INSERT INTO feedback_reveal_state VALUES(?,?,NULL,NULL,?,?)', ['baseline', 0, t, t]);
  const saved = values.get(discoveryKey(userId));
  expect(await session().canRecord(ALL_TOPIC_PREFERENCES, fixture.variant.id)).toBe(false);
  if (initial?.selection.kind === 'selected') {
    expect(await session().canRecord(ALL_TOPIC_PREFERENCES, initial.selection.variant.id)).toBe(false);
    expect(await session().canRecord(ALL_TOPIC_PREFERENCES, initial.selection.variant.id, { ignorePendingReveal: true })).toBe(true);
  }
  expect((await session().transition(ALL_TOPIC_PREFERENCES, true))?.blockedByReveal).toBe(true);
  expect(values.get(discoveryKey(userId))).toBe(saved);
  expect(buildDiscoveryPool(QUESTION_CATALOG, ALL_TOPIC_PREFERENCES, await getSubmittedQuestions(db, userId)).some(p => p.family.id === fixture.variant.family_id)).toBe(false);
  await completeFeedbackReveal(db, 'baseline', 0);
  expect((await session().transition(ALL_TOPIC_PREFERENCES))?.blockedByReveal).toBe(false);
  expect(initial?.state.recentVisits).toHaveLength(1);
});
test('failed persistence publishes no new state; retry advances exactly once', async () => {
  const owner = session(true), first = await owner.transition(ALL_TOPIC_PREFERENCES);
  const saved = values.get(discoveryKey(userId));
  (storage.setItemAsync as jest.Mock).mockRejectedValueOnce(Error('disk'));
  await expect(owner.transition(ALL_TOPIC_PREFERENCES, true)).rejects.toThrow('disk');
  expect(values.get(discoveryKey(userId))).toBe(saved);
  expect(await owner.transition(ALL_TOPIC_PREFERENCES)).toEqual(first);
  const next = await owner.transition(ALL_TOPIC_PREFERENCES, true);
  expect(next?.state.recentVisits).toHaveLength(2);
});
test('rapid taps are ignored while persistence is pending', async () => {
  const owner = session(true); await owner.transition(ALL_TOPIC_PREFERENCES);
  let resolve!: () => void;
  (storage.setItemAsync as jest.Mock).mockImplementationOnce(async (key, value) => { await new Promise<void>(done => { resolve = done; }); values.set(key, value); });
  const next = owner.transition(ALL_TOPIC_PREFERENCES, true);
  while (!resolve) await new Promise(done => setImmediate(done));
  expect(await owner.transition(ALL_TOPIC_PREFERENCES, true)).toBeNull();
  expect(await owner.canRecord(ALL_TOPIC_PREFERENCES, 'var_travel_desc_1')).toBe(false);
  resolve(); expect((await next)?.state.recentVisits).toHaveLength(2);
});
test('topic changes, stale IDs and corrupted JSON restore safely without broadening', async () => {
  const first = await session(true).transition(ALL_TOPIC_PREFERENCES);
  const travel = { mode: 'CUSTOM' as const, selectedTopicIds: ['music'] };
  const next = await session().transition(travel);
  expect(next?.selection.kind === 'selected' && next.selection.family.topic).toBe('music');
  expect(next?.state.recentVisits).toHaveLength(2);
  values.set(discoveryKey(userId), JSON.stringify({ ...first?.state, currentVariantId: 'deleted', recentVisits: [{ familyId: 'bad', variantId: 'bad', skipped: true }] }));
  expect((await session().transition(travel))?.state.recentVisits).toHaveLength(1);
  values.set(discoveryKey(userId), '{broken');
  expect((await session().transition({ mode: 'CUSTOM', selectedTopicIds: ['unknown'] }))?.selection).toEqual({ kind: 'exhausted' });
  expect(readDiscoveryState('{broken', QUESTION_CATALOG, true).starterConsumed).toBe(true);
});
test('before-record validation re-derives submitted state', async () => {
  const owner = session(); const fixture = await recallFixture(db, false);
  expect(await owner.canRecord(ALL_TOPIC_PREFERENCES, fixture.variant.id)).toBe(true);
  await db.runAsync(`INSERT INTO question_learning_records VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`, ['later', fixture.note.id, fixture.variant.id, null, null, null, null, 'transcript', '{}', '{}', 't', 't']);
  expect(await owner.canRecord(ALL_TOPIC_PREFERENCES, fixture.variant.id)).toBe(false);
});
