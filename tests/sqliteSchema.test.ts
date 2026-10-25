import { IDatabase } from '../src/data/databaseInterface';
import { createNodeTestDatabase } from '../src/data/nodeDatabase';
import {
  completeReadingRound,
  completeSpeakingAttempt,
  createAnswerVersion,
  getAllUserNotesWithSummary,
  getNoteCurrentAnswer,
  getNotePracticeAttempts,
  getOrCreateLocalProfile,
  getOrCreateReadingSession,
  getPracticeSummaryByNote,
  getQuestionFamilies,
  getQuestionVariantsByFamily,
  saveInitialStoryAndNote,
  switchCurrentAnswerVersion,
} from '../src/data/repository';

describe('SQLite Schema & Repository Integration Tests (Node / better-sqlite3)', () => {
  let db: IDatabase;

  beforeEach(async () => {
    db = await createNodeTestDatabase(true);
  });

  test('T01: Initial story saving creates 0 practice attempts', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);
    const variants = await getQuestionVariantsByFamily(db, families[0].id);

    const result = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      inputType: 'text',
      storyText: 'First story text',
      initialScriptContent: 'My script for practice',
    });

    expect(result.note).toBeDefined();
    expect(result.story).toBeDefined();
    expect(result.story.story_text).toBe('First story text');

    const summary = await getPracticeSummaryByNote(db, result.note.id);
    expect(summary.total_practice_count).toBe(0);
    expect(summary.reading_count).toBe(0);
    expect(summary.speaking_count).toBe(0);

    const attempts = await getNotePracticeAttempts(db, result.note.id);
    expect(attempts.length).toBe(0);
  });

  test('T02: 4 reading rounds -> process restart simulation -> restore session -> 6 additional rounds = 10', async () => {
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
    expect(session.status).toBe('in_progress');

    // Do 4 reading rounds
    for (let r = 1; r <= 4; r++) {
      await completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: r,
        completionId: `cmp_r${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      });
    }

    let summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.total_practice_count).toBe(4);
    expect(summary.reading_count).toBe(4);

    // Simulate app restart: re-fetch active session
    const resumedSession = await getOrCreateReadingSession(db, note.id, answerVersion!.id);
    expect(resumedSession.id).toBe(session.id);
    expect(resumedSession.status).toBe('in_progress');

    // Complete rounds 5 to 10
    for (let r = 5; r <= 10; r++) {
      await completeReadingRound(db, {
        sessionId: resumedSession.id,
        roundNumber: r,
        completionId: `cmp_r${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      });
    }

    summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.total_practice_count).toBe(10);
    expect(summary.reading_count).toBe(10);

    const finishedSession = await db.getFirstAsync<{ status: string }>(
      'SELECT status FROM practice_sessions WHERE id = ?;',
      [session.id]
    );
    expect(finishedSession?.status).toBe('completed');
  });

  test('T03: In the same note, 10 reading rounds + 1 speaking round = 11 total practice count', async () => {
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
    for (let r = 1; r <= 10; r++) {
      await completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: r,
        completionId: `cmp_read_${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      });
    }

    // Speaking attempt with audio asset
    await completeSpeakingAttempt(db, {
      noteId: note.id,
      answerVersionId: answerVersion!.id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      clientActionId: 'act_speak_1',
      scriptOpened: false,
      audioAsset: {
        id: 'aud_spk_1',
        file_uri: 'file:///data/aud_spk_1.m4a',
        relative_path: 'aud_spk_1.m4a',
        duration_ms: 12000,
        file_size_bytes: 48000,
        mime_type: 'audio/m4a',
        category: 'practice_speaking',
        state: 'verified',
        created_at: new Date().toISOString(),
      },
    });

    const summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.total_practice_count).toBe(11);
    expect(summary.reading_count).toBe(10);
    expect(summary.speaking_count).toBe(1);

    const attempts = await getNotePracticeAttempts(db, note.id);
    expect(attempts.length).toBe(11);
  });

  test('T04: Deduplication cases (same completion_id, different completion_id same round, same idempotency key, rapid 5 concurrent calls)', async () => {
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

    // 1. Initial attempt
    const att1 = await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 1,
      completionId: 'cmp_unique_1',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: answerVersion!.id,
    });
    expect(att1.id).toBeDefined();

    // Case (a): Same completion_id retransmitted
    const att1Retry = await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 1,
      completionId: 'cmp_unique_1',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: answerVersion!.id,
    });
    expect(att1Retry.id).toBe(att1.id);

    // Case (b): Different completion_id trying to save the same roundNumber in the same session
    const att1DiffCmp = await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 1,
      completionId: 'cmp_different_id',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: answerVersion!.id,
    });
    expect(att1DiffCmp.id).toBe(att1.id);

    // Case (c): Same idempotency_key retransmitted
    const att1SameKey = await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 1,
      completionId: 'cmp_another_id',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: answerVersion!.id,
    });
    expect(att1SameKey.id).toBe(att1.id);

    // Case (d): Rapid 5 concurrent calls for round 2
    const promises = Array.from({ length: 5 }, (_, idx) =>
      completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: 2,
        completionId: `cmp_rapid_${idx}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      })
    );
    const results = await Promise.all(promises);
    const firstResultId = results[0].id;
    for (const res of results) {
      expect(res.id).toBe(firstResultId);
    }

    const summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.total_practice_count).toBe(2);
    expect(summary.reading_count).toBe(2);
  });

  test('T05: Same family different variant is accumulated in 1 note; different family creates separate note', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const allFamilies = await getQuestionFamilies(db);
    // This scenario requires two wordings, rather than whichever Family sorts first.
    const firstFamily = allFamilies.find(family => family.id === 'fam_travel_desc')!;
    const families = [firstFamily, allFamilies.find(family => family.id !== firstFamily.id)!];
    const variantsFam0 = await getQuestionVariantsByFamily(db, families[0].id);
    const variantsFam1 = await getQuestionVariantsByFamily(db, families[1].id);

    // 1. First variant of Family 0
    const { note: noteFam0, answerVersion } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variantsFam0[0].id,
      promptSnapshot: variantsFam0[0].prompt_en,
      variantVersion: variantsFam0[0].variant_version,
      inputType: 'text',
      storyText: 'Story on variant 1',
      initialScriptContent: 'Script 1',
    });

    const session = await getOrCreateReadingSession(db, noteFam0.id, answerVersion!.id);
    await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 1,
      completionId: 'cmp_v1',
      questionVariantId: variantsFam0[0].id,
      promptSnapshot: variantsFam0[0].prompt_en,
      variantVersion: variantsFam0[0].variant_version,
      answerVersionId: answerVersion!.id,
    });

    // Practice round 2 using Variant 2 of Family 0
    await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 2,
      completionId: 'cmp_v2',
      questionVariantId: variantsFam0[1].id,
      promptSnapshot: variantsFam0[1].prompt_en,
      variantVersion: variantsFam0[1].variant_version,
      answerVersionId: answerVersion!.id,
    });

    // Both attempts belong to noteFam0
    const attemptsFam0 = await getNotePracticeAttempts(db, noteFam0.id);
    expect(attemptsFam0.length).toBe(2);
    const snapshots = attemptsFam0.map((a) => a.prompt_snapshot);
    expect(snapshots).toContain(variantsFam0[0].prompt_en);
    expect(snapshots).toContain(variantsFam0[1].prompt_en);

    // 2. Family 1 (different family) creates a distinct note
    const { note: noteFam1 } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[1].id,
      questionVariantId: variantsFam1[0].id,
      promptSnapshot: variantsFam1[0].prompt_en,
      variantVersion: variantsFam1[0].variant_version,
      inputType: 'text',
      storyText: 'Story on family 1',
      initialScriptContent: 'Script 2',
    });

    expect(noteFam1.id).not.toBe(noteFam0.id);

    const allNotes = await getAllUserNotesWithSummary(db, profile.id);
    expect(allNotes.length).toBe(2);
  });

  test('T06: Creating a new AnswerVersion does not change current answer until switched; past attempts stay linked to original version', async () => {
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
      initialScriptContent: 'Original Script V1',
    });

    // Complete round 1 on V1
    const sessionV1 = await getOrCreateReadingSession(db, note.id, v1!.id);
    await completeReadingRound(db, {
      sessionId: sessionV1.id,
      roundNumber: 1,
      completionId: 'cmp_v1_r1',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: v1!.id,
    });

    // Create V2 without setting as current
    const v2 = await createAnswerVersion(db, note.id, 'New Script V2', 'user_written', 'simple', false);
    expect(v2.version_number).toBe(2);

    // Current answer must still be V1
    let currentAnswer = await getNoteCurrentAnswer(db, note.id);
    expect(currentAnswer?.id).toBe(v1!.id);

    // Now explicitly switch to V2
    await switchCurrentAnswerVersion(db, note.id, v2.id);
    currentAnswer = await getNoteCurrentAnswer(db, note.id);
    expect(currentAnswer?.id).toBe(v2.id);

    // Start a new session on V2 - starts from 0 rounds
    const sessionV2 = await getOrCreateReadingSession(db, note.id, v2.id);
    expect(sessionV2.id).not.toBe(sessionV1.id);

    const attemptsV2 = await db.getAllAsync(
      'SELECT * FROM practice_attempts WHERE session_id = ?;',
      [sessionV2.id]
    );
    expect(attemptsV2.length).toBe(0);

    // Past attempt on V1 is still linked to V1
    const pastAttempt = await db.getFirstAsync<{ answer_version_id: string }>(
      'SELECT answer_version_id FROM practice_attempts WHERE session_id = ?;',
      [sessionV1.id]
    );
    expect(pastAttempt?.answer_version_id).toBe(v1!.id);
  });

  test('T07: Repeated schema migration and seeding is idempotent; Foreign key violation rolls back', async () => {
    const { SCHEMA_SQL } = require('../src/data/schema');
    const { seedDatabase, SEED_FAMILIES } = require('../src/data/seedData');
    await db.execAsync(SCHEMA_SQL);
    await seedDatabase(db);

    const families = await getQuestionFamilies(db);
    expect(families.length).toBe(SEED_FAMILIES.length);

    // 2. Foreign key violation test
    let threw = false;
    try {
      await db.runAsync(
        `INSERT INTO user_question_notes (id, user_id, family_id, created_at, updated_at)
         VALUES ('note_bad', 'non_existent_user', 'fam_travel_desc', '2026-01-01', '2026-01-01');`
      );
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);

    const badNote = await db.getFirstAsync(`SELECT * FROM user_question_notes WHERE id = 'note_bad';`);
    expect(badNote).toBeNull();
  });

  test('InitialStory uniqueness: only 1 initial story allowed per note', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);
    const variants = await getQuestionVariantsByFamily(db, families[0].id);

    const { note } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      inputType: 'text',
      storyText: 'Initial Story 1',
    });

    let secondStoryFailed = false;
    try {
      await saveInitialStoryAndNote(db, {
        userId: profile.id,
        familyId: families[0].id,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        inputType: 'text',
        storyText: 'Second Story',
      });
    } catch {
      secondStoryFailed = true;
    }
    expect(secondStoryFailed).toBe(true);
  });

  test('Current answer pointer integrity: cannot point to another note answer version', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);
    const variants = await getQuestionVariantsByFamily(db, families[0].id);

    const { note: note1, answerVersion: av1 } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      inputType: 'text',
      storyText: 'Story 1',
      initialScriptContent: 'Script 1',
    });

    const secondVariant = (await getQuestionVariantsByFamily(db, families[1].id))[0];
    const { note: note2 } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[1].id,
      questionVariantId: secondVariant.id,
      promptSnapshot: secondVariant.prompt_en,
      variantVersion: secondVariant.variant_version,
      inputType: 'text',
      storyText: 'Story 2',
      initialScriptContent: 'Script 2',
    });

    let switchCrossNoteFailed = false;
    try {
      await switchCurrentAnswerVersion(db, note2.id, av1!.id);
    } catch {
      switchCrossNoteFailed = true;
    }
    expect(switchCrossNoteFailed).toBe(true);
  });

  test('Sequential reading round enforcement: enforces round 1..10 in order, prevents skips, rejects completed session additions, duplicate is idempotent', async () => {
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

    // 1. Try round 10 first -> MUST FAIL
    await expect(
      completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: 10,
        completionId: 'cmp_r10_early',
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      })
    ).rejects.toThrow(/Sequential round violation/);

    // 2. Round 1 -> SUCCEEDS
    const att1 = await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 1,
      completionId: 'cmp_r1',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: answerVersion!.id,
    });
    expect(att1.round_number).toBe(1);

    // 3. Round 3 (skipping round 2) -> MUST FAIL
    await expect(
      completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: 3,
        completionId: 'cmp_r3_skip',
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      })
    ).rejects.toThrow(/Sequential round violation/);

    // 4. Duplicate round 1 -> Idempotent success (returns existing att1)
    const att1Dup = await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 1,
      completionId: 'cmp_r1',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: answerVersion!.id,
    });
    expect(att1Dup.id).toBe(att1.id);

    // 5. Complete rounds 2 to 10 in sequential order -> ALL SUCCEED
    for (let r = 2; r <= 10; r++) {
      await completeReadingRound(db, {
        sessionId: session.id,
        roundNumber: r,
        completionId: `cmp_r${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      });
    }

    const completedSession = await db.getFirstAsync<{ status: string }>(
      'SELECT status FROM practice_sessions WHERE id = ?;',
      [session.id]
    );
    expect(completedSession?.status).toBe('completed');

    // 6. Attempting to add a new round into an already completed session -> MUST FAIL
    const secondVariant = (await getQuestionVariantsByFamily(db, families[1].id))[0];
    const { note: noteShort, answerVersion: avShort } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[1].id,
      questionVariantId: secondVariant.id,
      promptSnapshot: secondVariant.prompt_en,
      variantVersion: secondVariant.variant_version,
      inputType: 'text',
      storyText: 'Story short',
      initialScriptContent: 'Script short',
    });
    const sessionShort = await getOrCreateReadingSession(db, noteShort.id, avShort!.id);
    await completeReadingRound(db, {
      sessionId: sessionShort.id,
      roundNumber: 1,
      completionId: 'cmp_short_1',
      questionVariantId: secondVariant.id,
      promptSnapshot: secondVariant.prompt_en,
      variantVersion: secondVariant.variant_version,
      answerVersionId: avShort!.id,
    });
    await db.runAsync(`UPDATE practice_sessions SET status = 'completed' WHERE id = ?;`, [sessionShort.id]);

    await expect(
      completeReadingRound(db, {
        sessionId: sessionShort.id,
        roundNumber: 2,
        completionId: 'cmp_short_2',
        questionVariantId: secondVariant.id,
        promptSnapshot: secondVariant.prompt_en,
        variantVersion: secondVariant.variant_version,
        answerVersionId: avShort!.id,
      })
    ).rejects.toThrow(/already completed/);
  });

  test('Non-existent question_variant_id violates FK constraint; valid seeded variant succeeds', async () => {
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

    // Inserting non-existent variant ID 'var_reading_fixed' directly must fail FK
    let fkFailed = false;
    try {
      await db.runAsync(
        `INSERT INTO practice_attempts (
          id, session_id, round_number, completion_id, idempotency_key,
          question_variant_id, prompt_snapshot, variant_version, answer_version_id,
          audio_asset_id, help_level, script_opened, self_confirmed, completed_at
        ) VALUES ('att_bad_fk', ?, 1, 'cmp_bad', 'read_bad', 'var_reading_fixed', 'snap', 1, ?, NULL, 'full', 1, 1, '2026-01-01');`,
        [session.id, answerVersion!.id]
      );
    } catch (err: any) {
      fkFailed = true;
    }
    expect(fkFailed).toBe(true);

    // Inserting with valid variant ID succeeds
    const validAttempt = await completeReadingRound(db, {
      sessionId: session.id,
      roundNumber: 1,
      completionId: 'cmp_good_fk',
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      answerVersionId: answerVersion!.id,
    });
    expect(validAttempt.question_variant_id).toBe(variants[0].id);
  });

  test('Composite Foreign Key constraints strictly enforce note and session boundaries', async () => {
    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);
    const variants0 = await getQuestionVariantsByFamily(db, families[0].id);
    const variants1 = await getQuestionVariantsByFamily(db, families[1].id);

    const { note: note1, answerVersion: av1 } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[0].id,
      questionVariantId: variants0[0].id,
      promptSnapshot: variants0[0].prompt_en,
      variantVersion: variants0[0].variant_version,
      inputType: 'text',
      storyText: 'Story 1',
      initialScriptContent: 'Script 1',
    });

    const { note: note2, answerVersion: av2 } = await saveInitialStoryAndNote(db, {
      userId: profile.id,
      familyId: families[1].id,
      questionVariantId: variants1[0].id,
      promptSnapshot: variants1[0].prompt_en,
      variantVersion: variants1[0].variant_version,
      inputType: 'text',
      storyText: 'Story 2',
      initialScriptContent: 'Script 2',
    });

    // 1. Practice session composite FK: practice_sessions(answer_version_id, note_id) REFERENCES answer_versions(id, note_id)
    // Try to create session with note1.id and av2.id (which belongs to note2) -> MUST FAIL
    let sessionFkFailed = false;
    try {
      await db.runAsync(
        `INSERT INTO practice_sessions (id, note_id, answer_version_id, type, target_count, status, created_at, updated_at)
         VALUES ('sess_cross', ?, ?, 'reading', 10, 'in_progress', '2026-01-01', '2026-01-01');`,
        [note1.id, av2!.id]
      );
    } catch {
      sessionFkFailed = true;
    }
    expect(sessionFkFailed).toBe(true);

    // 2. Valid session on note1 with av1
    const validSession = await getOrCreateReadingSession(db, note1.id, av1!.id);
    expect(validSession.id).toBeDefined();

    // 3. Practice attempt composite FK: practice_attempts(session_id, answer_version_id) REFERENCES practice_sessions(id, answer_version_id)
    // Try to create attempt with validSession.id but av2.id -> MUST FAIL
    let attemptFkFailed = false;
    try {
      await db.runAsync(
        `INSERT INTO practice_attempts (
          id, session_id, round_number, completion_id, idempotency_key,
          question_variant_id, prompt_snapshot, variant_version, answer_version_id,
          audio_asset_id, help_level, script_opened, self_confirmed, completed_at
        ) VALUES ('att_cross', ?, 1, 'cmp_cross', 'read_cross', ?, 'snap', 1, ?, NULL, 'full', 1, 1, '2026-01-01');`,
        [validSession.id, variants0[0].id, av2!.id]
      );
    } catch {
      attemptFkFailed = true;
    }
    expect(attemptFkFailed).toBe(true);
  });
});
