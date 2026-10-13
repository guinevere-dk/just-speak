import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { migrateDatabase } from '../src/data/migrations';
import {
  completeFeedbackReveal,
  getFeedbackRevealAnswerData,
  getPendingFeedbackRevealAnswer,
} from '../src/services/feedbackRevealService';

const app = readFileSync('AppMain.tsx', 'utf8');
const speaking = readFileSync('src/features/story/InitialStoryScreen.tsx', 'utf8');
const modal = readFileSync('src/features/story/SpeakingFeedbackRevealModal.tsx', 'utf8');
const card = readFileSync('src/features/notes/FloatingCoachingCard.tsx', 'utf8');
const note = readFileSync('src/features/notes/NoteDetailScreen.tsx', 'utf8');

async function pendingDatabase() {
  const raw = new Database(':memory:');
  const db = new NodeDatabaseAdapter(raw);
  await migrateDatabase(db);
  const variant = await db.getFirstAsync<any>('SELECT v.*,f.id family_id FROM question_variants v JOIN question_families f ON f.id=v.family_id LIMIT 1');
  const t = '2026-09-29T12:00:00Z';
  await db.runAsync('INSERT INTO local_profiles VALUES(?,?,?,?)', ['u09g','Tester',t,t]);
  await db.runAsync('INSERT INTO user_question_notes VALUES(?,?,?,?,?)', ['n09g','u09g',variant.family_id,t,t]);
  await db.runAsync('INSERT INTO answer_versions VALUES(?,?,?,?,?,?,?)', ['av09g','n09g','Practice script.',1,'ai_generated','simple',t]);
  await db.runAsync('INSERT INTO question_learning_records VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', [
    'r09g','n09g',variant.id,null,'av09g',null,null,'A persisted transcript.',
    JSON.stringify({ schema_version:'1.1',status:'ready',feedback_cards:[] }), 'null',t,t,
  ]);
  await db.runAsync('INSERT INTO feedback_reveal_state VALUES(?,?,NULL,NULL,?,?)', ['r09g',0,t,t]);
  return { raw, db };
}

test('submit completion stays in Speaking and retains the exact submitted answer id', () => {
  expect(app).toContain('setPendingFeedbackReveal({ noteId, recordId })');
  const savedHandler = app.slice(app.indexOf('onStorySaved='), app.indexOf('</View>', app.indexOf('onStorySaved=')));
  expect(savedHandler).not.toContain('openAnswer(');
  expect(savedHandler).not.toContain("setTab('notes')");
  expect(app).toContain('<SpeakingFeedbackRevealModal');
  expect(app).toContain('openAnswerDirect(noteId, recordId)');
});

test('mandatory reveal is a Speaking-hosted blocking modal and Answer Note is reference-only', () => {
  expect(modal).toContain('<Modal');
  expect(modal).toContain('transparent');
  expect(modal).toContain('onRequestClose={handleBack}');
  expect(modal).toContain('speaking-transcript-popup');
  expect(modal).toContain('<TranscriptStage');
  expect(modal).toContain('<FloatingCoachingCard');
  expect(note).not.toMatch(/FeedbackRevealGate|SpeakingFeedbackRevealModal/);
  expect(app.indexOf('<SpeakingFeedbackRevealModal')).toBeGreaterThan(app.indexOf('primary-navigation'));
});

test('transcript preview opens automatically and coaching starts only from the explicit CTA', () => {
  expect(modal).toContain("setPhase(restoredPhase === 'COACHING' ? 'coaching' : 'preview')");
  expect(modal).toContain("phase === 'preview'");
  expect(modal).toContain('label="피드백 시작"');
  expect(modal).toMatch(/const beginCoaching[\s\S]*await startFeedbackReveal[\s\S]*setPhase\('coaching'\)/);
  expect(modal).not.toContain('피드백 보기');
  expect(speaking).not.toContain('SpeakingFeedbackRevealModal');
});

test('card itself advances, final tap persists completion, and previous remains secondary', () => {
  expect(card).toContain('onPress={onAdvance}');
  expect(card.indexOf('<ScrollView')).toBeLessThan(card.indexOf('<Pressable'));
  expect(card).toContain("accessibilityHint={index < total - 1 ? '다음 피드백 보기' : '답변노트로 이동'}");
  expect(card).not.toMatch(/label="다음"/);
  expect(card).toContain('label="이전"');
  expect(modal).toMatch(/const finish[\s\S]*completeFeedbackReveal[\s\S]*onCompletedRef.current\(data.noteId, data.recordId\)/);
  expect(modal).toContain('await saveFeedbackRevealProgress(db, data.recordId, nextIndex)');
});

test('empty feedback has one deterministic completion card and never dispatches AI', () => {
  expect(modal).toContain('EMPTY_FEEDBACK_FALLBACK');
  expect(modal).toContain('답변을 확인했어요');
  expect(modal).toContain('연습 대본에서 더 자연스럽게 다듬어 볼게요.');
  expect(modal).not.toMatch(/createGatewayAiProviders|executeLearningPipeline|fetch\(/);
});

test('process restart resolves the explicit incomplete row and completion removes it from pending routing', async () => {
  const { raw, db } = await pendingDatabase();
  expect(await getPendingFeedbackRevealAnswer(db, 'u09g')).toEqual({ recordId: 'r09g', noteId: 'n09g' });
  expect(await getFeedbackRevealAnswerData(db, 'u09g', 'r09g')).toMatchObject({
    recordId: 'r09g', noteId: 'n09g', transcript: 'A persisted transcript.',
  });
  expect(await getFeedbackRevealAnswerData(db, 'another-user', 'r09g')).toBeNull();
  await completeFeedbackReveal(db, 'r09g', 0);
  expect(await getPendingFeedbackRevealAnswer(db, 'u09g')).toBeNull();
  raw.close();
});

test('opening an incomplete note routes back to Speaking reveal instead of bypassing it', () => {
  expect(app).toMatch(/getFeedbackRevealState\(db, recordId\)[\s\S]*!reveal.feedback_reveal_completed_at/);
  expect(app).toMatch(/!reveal.feedback_reveal_completed_at[\s\S]*setTab\('speaking'\)[\s\S]*setPendingFeedbackReveal/);
  expect(app).toContain('if (pendingFeedbackReveal) return;');
  expect(app).toMatch(/hardwareBackPress[\s\S]*if \(pendingFeedbackReveal\) return true/);
});
