import { IDatabase } from '../src/data/databaseInterface';
import { createNodeTestDatabase } from '../src/data/nodeDatabase';
import {
  saveInitialStoryAndNote,
  createAnswerVersion,
  switchCurrentAnswerVersion,
  getOrCreateReadingSession,
  getActiveReadingSession,
  getSessionAttempts,
  completeReadingRound,
  getPracticeSummaryByNote,
  getNotePracticeAttempts,
  getOrCreateLocalProfile,
  getQuestionFamilies,
  getQuestionVariantsByFamily,
} from '../src/data/repository';

describe('P3-PRACTICE-01 Reading Loop & Persistence Suite', () => {
  let db: IDatabase;

  beforeEach(async () => {
    db = await createNodeTestDatabase(true);
  });

  test('STEP 9-A: New reading session starts with 0 completed attempts in in_progress state', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);
    const variants = await getQuestionVariantsByFamily(db, families[0].id);

    const { note, answerVersion } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      inputType: 'text',
      storyText: 'Initial story',
      initialScriptContent: 'Recommended answer v1',
    });

    // Before starting session: getActiveReadingSession is null
    const beforeActive = await getActiveReadingSession(db, note.id, answerVersion!.id);
    expect(beforeActive).toBeNull();

    // Start session
    const session = await getOrCreateReadingSession(db, note.id, answerVersion!.id);
    expect(session.id).toBeDefined();
    expect(session.type).toBe('reading');
    expect(session.target_count).toBe(10);
    expect(session.status).toBe('in_progress');
    expect(session.answer_version_id).toBe(answerVersion!.id);

    // After starting: 0 attempts
    const attempts = await getSessionAttempts(db, session.id);
    expect(attempts.length).toBe(0);

    const active = await getActiveReadingSession(db, note.id, answerVersion!.id);
    expect(active).not.toBeNull();
    expect(active!.session.id).toBe(session.id);
    expect(active!.completedCount).toBe(0);
  });

  test('STEP 9-B: Incrementing single reading round persists attempt and updates count', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);
    const variants = await getQuestionVariantsByFamily(db, families[0].id);

    const { note, answerVersion } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      inputType: 'text',
      storyText: 'Story',
      initialScriptContent: 'Script',
    });

    const session = await getOrCreateReadingSession(db, note.id, answerVersion!.id);

    // Complete Round 1
    const attempt = await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 1,
      completionId: 'cmp_read_1',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: answerVersion!.id,
    });

    expect(attempt.round_number).toBe(1);
    expect(attempt.session_id).toBe(session.id);
    expect(attempt.answer_version_id).toBe(answerVersion!.id);

    // Verify persisted attempts
    const attempts = await getSessionAttempts(db, session.id);
    expect(attempts.length).toBe(1);
    expect(attempts[0].round_number).toBe(1);

    // Verify active reading session progress
    const active = await getActiveReadingSession(db, note.id, answerVersion!.id);
    expect(active!.completedCount).toBe(1);

    // Verify practice summary
    const summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.total_practice_count).toBe(1);
    expect(summary.reading_count).toBe(1);
  });

  test('STEP 9-C & D: Resume 4/10 after simulated interruption without duplicate session', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);
    const variants = await getQuestionVariantsByFamily(db, families[0].id);

    const { note, answerVersion } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      inputType: 'text',
      storyText: 'Story',
      initialScriptContent: 'Script',
    });

    const session = await getOrCreateReadingSession(db, note.id, answerVersion!.id);

    // Complete 4 rounds
    for (let r = 1; r <= 4; r++) {
      await completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: r,
        completionId: `cmp_resume_${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      });
    }

    // Interruption / Relaunch simulation: re-query session
    const resumedSession = await getOrCreateReadingSession(db, note.id, answerVersion!.id);
    expect(resumedSession.id).toBe(session.id); // Same session ID (no duplicate created)
    expect(resumedSession.status).toBe('in_progress');

    const resumedAttempts = await getSessionAttempts(db, resumedSession.id);
    expect(resumedAttempts.length).toBe(4);
    expect(resumedAttempts.map(a => a.round_number)).toEqual([1, 2, 3, 4]);

    const activeProgress = await getActiveReadingSession(db, note.id, answerVersion!.id);
    expect(activeProgress!.completedCount).toBe(4);

    // Complete round 5 on resumed session
    await completeReadingRound(db, {
      sessionId: resumedSession.id,
      roundNumber: 5,
      completionId: 'cmp_resume_5',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: answerVersion!.id,
    });

    const updatedProgress = await getActiveReadingSession(db, note.id, answerVersion!.id);
    expect(updatedProgress!.completedCount).toBe(5);
  });

  test('STEP 9-E: Completing 10/10 marks session completed and prevents further round additions', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);
    const variants = await getQuestionVariantsByFamily(db, families[0].id);

    const { note, answerVersion } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      inputType: 'text',
      storyText: 'Story',
      initialScriptContent: 'Script',
    });

    const session = await getOrCreateReadingSession(db, note.id, answerVersion!.id);

    // Complete rounds 1 to 10
    for (let r = 1; r <= 10; r++) {
      await completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: r,
        completionId: `cmp_full_${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      });
    }

    // Verify session status is completed
    const finishedSession = await db.getFirstAsync<{ status: string }>(
      'SELECT status FROM practice_sessions WHERE id = ?;',
      [session.id]
    );
    expect(finishedSession?.status).toBe('completed');

    // No active session remains for this answer version
    const active = await getActiveReadingSession(db, note.id, answerVersion!.id);
    expect(active).toBeNull();

    // Verify 10 attempts persisted
    const allAttempts = await getSessionAttempts(db, session.id);
    expect(allAttempts.length).toBe(10);

    // Verify practice summary has 10 completed readings
    const summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.total_practice_count).toBe(10);
    expect(summary.reading_count).toBe(10);
    expect(summary.speaking_count).toBe(0);

    // Attempting round 11 fails
    await expect(
      completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: 11,
        completionId: 'cmp_overflow',
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      })
    ).rejects.toThrow();
  });

  test('STEP 9-F: Answer version integrity preserves separate sessions per answer version', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);
    const variants = await getQuestionVariantsByFamily(db, families[0].id);

    const { note, answerVersion: v1 } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      inputType: 'text',
      storyText: 'Story',
      initialScriptContent: 'Script v1',
    });

    // Start practice on v1 and complete 3 rounds
    const v1Session = await getOrCreateReadingSession(db, note.id, v1!.id);
    for (let r = 1; r <= 3; r++) {
      await completeReadingRound(db, {
        sessionId: v1Session.id,
        roundNumber: r,
        completionId: `cmp_v1_${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: v1!.id,
      });
    }

    // Now create v2
    const v2 = await createAnswerVersion(db, note.id, 'Script v2', 'user_written', 'simple', true);
    expect(v2.version_number).toBe(2);

    // Switch current answer to v2
    await switchCurrentAnswerVersion(db, note.id, v2.id);

    // Check active session for v1: still has 3 rounds
    const v1Active = await getActiveReadingSession(db, note.id, v1!.id);
    expect(v1Active).not.toBeNull();
    expect(v1Active!.session.id).toBe(v1Session.id);
    expect(v1Active!.completedCount).toBe(3);

    // Check active session for v2: not started yet
    const v2ActiveBefore = await getActiveReadingSession(db, note.id, v2.id);
    expect(v2ActiveBefore).toBeNull();

    // Start practice on v2 and complete 2 rounds
    const v2Session = await getOrCreateReadingSession(db, note.id, v2.id);
    expect(v2Session.id).not.toBe(v1Session.id);
    expect(v2Session.answer_version_id).toBe(v2.id);

    for (let r = 1; r <= 2; r++) {
      await completeReadingRound(db, {
        sessionId: v2Session.id,
        roundNumber: r,
        completionId: `cmp_v2_${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: v2.id,
      });
    }

    // Verify v1 historical session remains intact
    const v1Attempts = await getSessionAttempts(db, v1Session.id);
    expect(v1Attempts.length).toBe(3);
    for (const att of v1Attempts) {
      expect(att.answer_version_id).toBe(v1!.id);
    }

    // Verify v2 session is distinct
    const v2Attempts = await getSessionAttempts(db, v2Session.id);
    expect(v2Attempts.length).toBe(2);
    for (const att of v2Attempts) {
      expect(att.answer_version_id).toBe(v2.id);
    }

    // Total attempts for note: 3 + 2 = 5
    const allNoteAttempts = await getNotePracticeAttempts(db, note.id);
    expect(allNoteAttempts.length).toBe(5);

    const summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.total_practice_count).toBe(5);
    expect(summary.reading_count).toBe(5);
  });
});
