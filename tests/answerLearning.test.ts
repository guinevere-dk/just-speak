import { createNodeTestDatabase } from '../src/data/nodeDatabase';
import { IDatabase } from '../src/data/databaseInterface';
import { recallFixture, historySnapshot } from './helpers/recallFixture';
import { createAnswerVersion, getNoteCurrentAnswer, saveQuestionLearningRecord } from '../src/data/repository';
import { migrateDatabase } from '../src/data/migrations';
import { AnswerItem, addAnswerScript, collectVocabulary, filterAnswers, getAnswerItems, getAnswerAttempts, getDefaultPracticeScript, getLearningExpressions, getSelectedAnswerScript, registerAnswerScript, saveAnswerPractice, selectAnswerScript } from '../src/data/answerLearning';
import { AudioAsset, QuestionLearningRecord } from '../src/domain/types';

let db: IDatabase;
let first: QuestionLearningRecord, second: QuestionLearningRecord, audio: AudioAsset, userId: string;
beforeEach(async () => {
  db = await createNodeTestDatabase();
  const f = await recallFixture(db); audio = f.audio;
  userId = (await db.getFirstAsync<{ user_id: string }>('SELECT user_id FROM user_question_notes WHERE id=?', [f.note.id]))!.user_id;
  first = (await db.getFirstAsync<QuestionLearningRecord>('SELECT * FROM question_learning_records WHERE id=?', ['baseline']))!;
  await registerAnswerScript(db, first); await selectAnswerScript(db, first.id, first.answer_version_id!);
  const version = await createAnswerVersion(db, f.note.id, 'Second independent script.', 'ai_generated');
  second = { ...first, id: 'second', answer_version_id: version.id, transcript_raw: 'Second transcript.', created_at: '2026-09-27T00:00:00Z' };
  await saveQuestionLearningRecord(db, second); await registerAnswerScript(db, second); await selectAnswerScript(db, second.id, version.id);
});
afterEach(() => (db as any).db.close());
const recording = (id: string) => ({ ...audio, id, file_uri: 'file:///documents/' + id + '.m4a' });
test('recommendation is immediately usable without selecting a script or rewriting selection data', async () => {
  await db.runAsync('DELETE FROM submitted_answer_selections WHERE learning_record_id=?', [second.id]);
  expect((await getDefaultPracticeScript(db, second))?.id).toBe(second.answer_version_id);
  expect(await getSelectedAnswerScript(db, second.id)).toBeNull();
  await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('direct'), false);
  expect(await getSelectedAnswerScript(db, second.id)).toBeNull();
  expect((await getAnswerAttempts(db, second.id))[0]).toMatchObject({ answer_version_id: second.answer_version_id, help_level: 'hidden' });
});
test('legacy custom selection and its practice ownership survive recommendation-first practice', async () => {
  const custom = await addAnswerScript(db, second, 'A historical custom script.');
  await selectAnswerScript(db, second.id, custom.id);
  await saveAnswerPractice(db, second.id, custom.id, recording('legacy'), true);
  expect((await getDefaultPracticeScript(db, second))?.id).toBe(second.answer_version_id);
  await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('recommended'), false);
  expect((await getSelectedAnswerScript(db, second.id))?.id).toBe(custom.id);
  const attempts = await getAnswerAttempts(db, second.id);
  expect(attempts.map(a => [a.answer_version_id, a.type]).sort()).toEqual([[custom.id, 'reading'], [second.answer_version_id, 'speaking']].sort());
  expect(await db.getFirstAsync('SELECT id FROM answer_versions WHERE id=?', [custom.id])).not.toBeNull();
});
test.each([true, false])('one completed recording has one answer-specific count; visible=%s', async visible => {
  const attempt = await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('practice'), visible);
  await Promise.all(Array.from({ length: 3 }, () => saveAnswerPractice(db, second.id, second.answer_version_id!, recording('practice'), visible)));
  const answers = await getAnswerItems(db, userId);
  expect(answers.find(a => a.id === 'baseline')).toMatchObject({ reading_count: 0, speaking_count: 0 });
  expect(answers.find(a => a.id === 'second')).toMatchObject({ reading_count: visible ? 1 : 0, speaking_count: visible ? 0 : 1 });
  expect(await getAnswerAttempts(db, second.id)).toHaveLength(1);
  expect(attempt.audio_asset_id).toBe('practice');
  expect((await getSelectedAnswerScript(db, first.id))?.id).toBe(first.answer_version_id);
});

test('repeat speaking saves once under the same answer and script without replacing prior audio', async () => {
  const prior = await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('prior-speaking'), false);
  expect((await getAnswerItems(db, userId)).find(a => a.id === second.id)?.speaking_count).toBe(1);
  // Ready, recording, cancellation and playback do not write to the practice ledger.
  expect(await getAnswerAttempts(db, second.id)).toHaveLength(1);
  const next = await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('repeat-speaking'), false);
  await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('repeat-speaking'), false);
  const attempts = await getAnswerAttempts(db, second.id);
  expect(attempts).toHaveLength(2);
  expect(attempts.map(a => a.audio_asset_id).sort()).toEqual(['prior-speaking', 'repeat-speaking']);
  expect(attempts.map(a => a.answer_version_id)).toEqual([second.answer_version_id, second.answer_version_id]);
  expect(next.session_id).not.toBe(prior.session_id);
  expect((await getAnswerItems(db, userId)).find(a => a.id === second.id)).toMatchObject({ speaking_count: 2, reading_count: 0 });
  expect(await db.getFirstAsync('SELECT file_uri FROM audio_assets WHERE id=?', ['prior-speaking']))
    .toMatchObject({ file_uri: 'file:///documents/prior-speaking.m4a' });
});

test('repeat with revealed script increments reading only and keeps the earlier attempt', async () => {
  await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('prior-reading'), true);
  const before = await getAnswerAttempts(db, second.id);
  expect(before).toHaveLength(1);
  await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('repeat-reading'), true);
  expect((await getAnswerItems(db, userId)).find(a => a.id === second.id)).toMatchObject({ reading_count: 2, speaking_count: 0 });
  expect((await getAnswerAttempts(db, second.id)).map(a => a.audio_asset_id).sort()).toEqual(['prior-reading', 'repeat-reading']);
});
test('ten individual reading recordings complete a session and next reading starts a new one', async () => {
  const attempts = [];
  for (let n = 0; n < 11; n++) attempts.push(await saveAnswerPractice(db, first.id, first.answer_version_id!, recording('read' + n), true));
  expect(attempts.slice(0, 10).map(a => a.round_number)).toEqual([1,2,3,4,5,6,7,8,9,10]);
  expect(attempts[10].round_number).toBe(1); expect(attempts[10].session_id).not.toBe(attempts[0].session_id);
});
test('other answer cannot select, save under, or replay an idempotency key owned by the first answer', async () => {
  await expect(selectAnswerScript(db, second.id, first.answer_version_id!)).rejects.toThrow();
  await expect(saveAnswerPractice(db, second.id, first.answer_version_id!, recording('cross'), false)).rejects.toThrow('PRACTICE_OWNER_MISMATCH');
  await saveAnswerPractice(db, first.id, first.answer_version_id!, recording('same'), false);
  await expect(saveAnswerPractice(db, second.id, second.answer_version_id!, recording('same'), false)).rejects.toThrow('PRACTICE_OWNER_MISMATCH');
});
test('failed audio and transaction leave no attempt, asset, or count', async () => {
  await expect(saveAnswerPractice(db, first.id, first.answer_version_id!, { ...recording('empty'), file_size_bytes: 0 }, false)).rejects.toThrow();
  await db.execAsync("CREATE TRIGGER fail_test BEFORE INSERT ON answer_practice_attempts BEGIN SELECT RAISE(ABORT,'synthetic write failure'); END;");
  await expect(saveAnswerPractice(db, first.id, first.answer_version_id!, recording('failed'), false)).rejects.toThrow('synthetic write failure');
  expect(await db.getFirstAsync('SELECT * FROM audio_assets WHERE id=?', ['failed'])).toBeNull();
  expect(await getAnswerAttempts(db, first.id)).toHaveLength(0);
});
test('practice persistence never dispatches network and leaves legacy selected script untouched', async () => {
  const selected = await getNoteCurrentAnswer(db, first.note_id), fetch = jest.spyOn(global, 'fetch');
  try { await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('offline'), true);
    expect(fetch).not.toHaveBeenCalled(); expect(await getNoteCurrentAnswer(db, first.note_id)).toEqual(selected);
  } finally { fetch.mockRestore(); }
});
test('v5 migration preserves every legacy row and assigns only unique version ownership', async () => {
  await db.execAsync('DROP TABLE answer_practice_attempts; DROP TABLE answer_practice_sessions; DROP TABLE submitted_answer_selections; DROP TABLE submitted_answer_scripts; PRAGMA user_version=5;');
  const before = await historySnapshot(db);
  await migrateDatabase(db); expect(await historySnapshot(db)).toEqual(before);
  expect(await getAnswerAttempts(db, first.id)).toHaveLength(1);
  expect(await getAnswerAttempts(db, second.id)).toHaveLength(0);
  await migrateDatabase(db); expect(await historySnapshot(db)).toEqual(before);
  expect(await db.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
});
test('ambiguous legacy version remains unassigned instead of becoming latest-answer practice', async () => {
  await saveQuestionLearningRecord(db, { ...first, id: 'ambiguous' });
  await db.execAsync('DROP TABLE answer_practice_attempts; DROP TABLE answer_practice_sessions; DROP TABLE submitted_answer_selections; DROP TABLE submitted_answer_scripts; PRAGMA user_version=5;');
  const before = await historySnapshot(db); await migrateDatabase(db);
  expect(await historySnapshot(db)).toEqual(before);
  expect(await getAnswerAttempts(db, first.id)).toHaveLength(0);
  expect(await db.getAllAsync('SELECT * FROM practice_attempts')).toHaveLength(1);
});
test('search/sort operate on submissions and do not consult topic preferences', async () => {
  await saveAnswerPractice(db, second.id, second.answer_version_id!, recording('sorted'), true);
  const items = await getAnswerItems(db, userId);
  expect(filterAnswers(items, '', null, 'least')[0].id).toBe(first.id);
  expect(filterAnswers(items, '', null, 'most')[0].id).toBe(second.id);
  expect(filterAnswers(items, 'Second transcript', null, 'recent').map(a => a.id)).toEqual([second.id]);
  await db.runAsync("INSERT INTO topic_preferences VALUES (?,'CUSTOM','[\"travel\"]')", [userId]);
  expect(await getAnswerItems(db, userId)).toHaveLength(2);
});
test('vocabulary only uses structured expressions, retains meanings, examples, and exact sources', async () => {
  const items = await getAnswerItems(db, userId);
  const expression = (english: string, meaning = '가까운 곳') => ({ english_expression: english, meaning_ko: meaning, usage_example: 'My home is close to work.', source_type: 'ai_suggested_expression' });
  const withExpressions = (item: AnswerItem, expressions: unknown[]) => ({ ...item, answer_generation_json: JSON.stringify({ schema_version: '1.0', status: 'ready', expressions }) });
  const entries = collectVocabulary([withExpressions(items[0], [expression(' Close to work ')]), withExpressions(items[1], [expression('close to work'), expression('close to work', '직장과 가까움')])]);
  expect(entries).toHaveLength(2); expect(entries[0].sources).toHaveLength(2);
  expect(entries[0].sources.map(s => s.recordId).sort()).toEqual(['baseline', 'second']);
  expect(entries[0].sources[0].example).toBe('My home is close to work.');
  expect(collectVocabulary([{ ...items[0], answer_generation_json: JSON.stringify({ feedback: 'invent an example' }) }])).toEqual([]);
  const noExample = expression('a phrase'); delete (noExample as any).usage_example;
  expect(collectVocabulary([withExpressions(items[0], [noExample])])[0].sources[0].example).toBe('');
});

test('new coaching output keeps takeaway expression provenance tied to the submitted answer', async () => {
  const item = (await getAnswerItems(db, userId)).find(answer => answer.id === second.id)!;
  const coached = { ...item, answer_generation_json: JSON.stringify({ schema_version: '1.1', status: 'ready',
    answer: 'That was normal back then.', expressions: [{ english_expression: 'back then', meaning_ko: '그때는',
      usage_example: 'That was normal back then.', source_type: 'ai_suggested_expression' }] }) };
  expect(collectVocabulary([coached])).toMatchObject([{ expression: 'back then', sources: [{ recordId: second.id,
    example: 'That was normal back then.' }] }]);
});

test('historical detail and vocabulary include the same answer and analysis expressions', async () => {
  const item = (await getAnswerItems(db, userId)).find(answer => answer.id === second.id)!;
  const expression = (english_expression: string, usage_example: string) => ({
    english_expression, meaning_ko: '여행을 미루다', usage_example, source_type: 'ai_suggested_expression',
  });
  const historical = { ...item,
    answer_generation_json: JSON.stringify({ schema_version: '1.0', status: 'ready', expressions: [
      expression('plan to go', 'We planned to go to Italy.'), expression('delay the trip', 'We delayed the trip.'),
    ] }),
    practice_analysis_json: JSON.stringify({ schema_version: '1.0', status: 'ready', better_expressions: [
      expression('postpone the trip', 'We had to postpone the trip.'),
    ] }),
  };
  expect(getLearningExpressions(historical).map(e => e.english_expression))
    .toEqual(['plan to go', 'delay the trip', 'postpone the trip']);
  const vocabulary = collectVocabulary([historical]);
  expect(vocabulary.map(e => e.expression)).toEqual(['plan to go', 'delay the trip', 'postpone the trip']);
  expect(vocabulary[2].sources).toMatchObject([{ recordId: second.id, source_group: 'analysis',
    example: 'We had to postpone the trip.' }]);
  expect(collectVocabulary([{ ...historical, answer_generation_json: '{}' }]).map(e => e.expression))
    .toEqual(['postpone the trip']);
  const modern = { ...historical, answer_generation_json: JSON.stringify({ schema_version: '1.1', status: 'ready',
    expressions: [expression('plan to go', 'We planned to go to Italy.')] }) };
  expect(collectVocabulary([modern]).map(e => e.expression)).toEqual(['plan to go']);
});
