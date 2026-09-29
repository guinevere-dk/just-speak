import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { CURRENT_SCHEMA_VERSION, migrateDatabase } from '../src/data/migrations';
import { completeFeedbackReveal, getFeedbackRevealState, getPendingFeedbackRevealAnswer, saveFeedbackRevealProgress, startFeedbackReveal } from '../src/services/feedbackRevealService';

async function databaseWithAnswer() {
  const raw = new Database(':memory:');
  const db = new NodeDatabaseAdapter(raw);
  await migrateDatabase(db);
  const variant = await db.getFirstAsync<any>('SELECT v.*,f.id family_id FROM question_variants v JOIN question_families f ON f.id=v.family_id LIMIT 1');
  const t = '2026-09-28T10:00:00Z';
  await db.runAsync('INSERT INTO local_profiles VALUES(?,?,?,?)', ['u09d','Tester',t,t]);
  await db.runAsync('INSERT INTO user_question_notes VALUES(?,?,?,?,?)', ['n09d','u09d',variant.family_id,t,t]);
  await db.runAsync('INSERT INTO answer_versions VALUES(?,?,?,?,?,?,?)', ['av09d','n09d','Practice script.',1,'ai_generated','simple',t]);
  await db.runAsync('INSERT INTO question_learning_records VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
    ['r09d','n09d',variant.id,null,'av09d',null,null,'My transcript.',JSON.stringify({schema_version:'1.1',status:'ready'}),'null',t,t]);
  return { raw, db, t };
}

test('v7 to v8 migration is additive and marks historical answers reveal-complete', async () => {
  const { raw, db } = await databaseWithAnswer();
  await db.execAsync('DROP TABLE feedback_reveal_state; PRAGMA user_version=7;');
  const result = await migrateDatabase(db);
  expect(result.currentVersion).toBe(CURRENT_SCHEMA_VERSION);
  expect(result.actionsApplied).toContain('feedback_reveal_state_added_with_legacy_bypass');
  expect(await getFeedbackRevealState(db, 'r09d')).toMatchObject({ submitted_answer_id: 'r09d', progress_index: 0 });
  expect((await getFeedbackRevealState(db, 'r09d'))?.feedback_reveal_completed_at).not.toBeNull();
  expect(await db.getFirstAsync('SELECT content FROM answer_versions WHERE id=?', ['av09d'])).toEqual({ content: 'Practice script.' });
  raw.close();
});

test('new reveal persists started/progress, does not complete on leaving, and completes only on final action', async () => {
  const { raw, db, t } = await databaseWithAnswer();
  await db.runAsync('INSERT INTO feedback_reveal_state VALUES(?,?,NULL,NULL,?,?)', ['r09d',0,t,t]);
  expect((await getFeedbackRevealState(db,'r09d'))?.feedback_reveal_started_at).toBeNull();
  await startFeedbackReveal(db,'r09d');
  await saveFeedbackRevealProgress(db,'r09d',2);
  await saveFeedbackRevealProgress(db,'r09d',1);
  const resumed = await getFeedbackRevealState(db,'r09d');
  expect(resumed).toMatchObject({ progress_index: 1, feedback_reveal_completed_at: null });
  await completeFeedbackReveal(db,'r09d',6);
  expect(await getFeedbackRevealState(db,'r09d')).toMatchObject({ progress_index: 6 });
  expect((await getFeedbackRevealState(db,'r09d'))?.feedback_reveal_completed_at).not.toBeNull();
  raw.close();
});

test('incomplete reveal row restores the exact owned answer after process restart', async () => {
  const { raw, db, t } = await databaseWithAnswer();
  await db.runAsync('INSERT INTO feedback_reveal_state VALUES(?,?,NULL,NULL,?,?)', ['r09d',0,t,t]);
  expect(await getPendingFeedbackRevealAnswer(db, 'u09d')).toEqual({ recordId: 'r09d', noteId: 'n09d' });
  expect(await getPendingFeedbackRevealAnswer(db, 'someone-else')).toBeNull();
  raw.close();
});

test('reveal UI is transcript-first, mandatory, resumable, and has no bypass control', () => {
  const modal = readFileSync('src/features/story/SpeakingFeedbackRevealModal.tsx','utf8');
  const transcriptStage = readFileSync('src/features/notes/TranscriptStage.tsx','utf8');
  const floatingCard = readFileSync('src/features/notes/FloatingCoachingCard.tsx','utf8');
  const source = `${modal}\n${transcriptStage}\n${floatingCard}`;
  for (const contract of ['내가 이렇게 말했어요','speaking-feedback-reveal-modal','feedback-reveal-prev','feedback-reveal-next','saveFeedbackRevealProgress','completeFeedbackReveal']) expect(source).toContain(contract);
  expect(source).not.toMatch(/건너뛰기|모두 보기|view all/i);
  expect(source).not.toContain('label="피드백 보기"');
  expect(modal.indexOf('<TranscriptStage')).toBeLessThan(modal.indexOf('<FloatingCoachingCard'));
  expect(transcriptStage).toContain('transcript-persistent-stage');
  expect(floatingCard).toContain('floating-coaching-card');
});

test('normal answer note places practice script before persistent atomic feedback after reveal', () => {
  const source = readFileSync('src/features/notes/NoteDetailScreen.tsx','utf8');
  expect(source.indexOf('practice-script-section')).toBeLessThan(source.indexOf('<FeedbackCarousel'));
  expect(source).not.toContain('FeedbackRevealGate');
});
