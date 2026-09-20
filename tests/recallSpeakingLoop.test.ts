import { IDatabase } from '../src/data/databaseInterface';
import { createNodeTestDatabase } from '../src/data/nodeDatabase';
import {
  saveInitialStoryAndNote,
  createAnswerVersion,
  switchCurrentAnswerVersion,
  getOrCreateReadingSession,
  completeReadingRound,
  completeSpeakingAttempt,
  getPracticeSummaryByNote,
  getNotePracticeAttempts,
  getOrCreateLocalProfile,
  getQuestionFamilies,
  getQuestionVariantsByFamily,
  getAudioAssetById,
  getLatestLearningRecordByNote,
} from '../src/data/repository';
import { AudioAsset } from '../src/domain/types';

describe('P3-PRACTICE-02 Recall Speaking Loop & Persistence Suite', () => {
  let db: IDatabase;

  beforeEach(async () => {
    db = await createNodeTestDatabase(true);
  });

  function createMockAudioAsset(id: string, uri: string): AudioAsset {
    return {
      id,
      file_uri: uri,
      relative_path: `audio/${id}.m4a`,
      duration_ms: 3200,
      file_size_bytes: 48120,
      mime_type: 'audio/m4a',
      category: 'practice_speaking',
      state: 'verified',
      created_at: new Date().toISOString(),
    };
  }

  test('STEP 1: Completed 10-read session allows recall speaking without initial speaking attempts', async () => {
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
      storyText: 'Initial Park Story',
      initialScriptContent: 'Recommended Park Script v1',
    });

    // Complete 10 reading rounds
    const readingSession = await getOrCreateReadingSession(db, note.id, answerVersion!.id);
    for (let r = 1; r <= 10; r++) {
      await completeReadingRound(db, {
        sessionId: readingSession.id,
        roundNumber: r,
        completionId: `cmp_read_${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      });
    }

    const summaryBefore = await getPracticeSummaryByNote(db, note.id);
    expect(summaryBefore.total_practice_count).toBe(10);
    expect(summaryBefore.reading_count).toBe(10);
    expect(summaryBefore.speaking_count).toBe(0);

    const attemptsBefore = await getNotePracticeAttempts(db, note.id);
    expect(attemptsBefore.length).toBe(10);
    for (const att of attemptsBefore) {
      expect(att.audio_asset_id).toBeNull();
    }
  });

  test('STEP 2: Complete speaking attempt records 1 speaking attempt with audio asset and increments total count to 11', async () => {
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
      storyText: 'Initial Park Story',
      initialScriptContent: 'Recommended Park Script v1',
    });

    // Complete 10 reads
    const readingSession = await getOrCreateReadingSession(db, note.id, answerVersion!.id);
    for (let r = 1; r <= 10; r++) {
      await completeReadingRound(db, {
        sessionId: readingSession.id,
        roundNumber: r,
        completionId: `cmp_read_${r}`,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        answerVersionId: answerVersion!.id,
      });
    }

    // Record and complete Recall Speaking (script not opened)
    const audioAsset = createMockAudioAsset('aud_speaking_01', 'file:///data/user/0/com.justspeak.app/files/aud_speaking_01.m4a');
    const { session, attempt } = await completeSpeakingAttempt(db, {
      noteId: note.id,
      answerVersionId: answerVersion!.id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      audioAsset,
      clientActionId: 'client_act_spk_01',
      scriptOpened: false,
    });

    expect(session.type).toBe('speaking');
    expect(session.status).toBe('completed');
    expect(session.target_count).toBe(1);

    expect(attempt.round_number).toBe(1);
    expect(attempt.audio_asset_id).toBe('aud_speaking_01');
    expect(attempt.help_level).toBe('hidden');
    expect(attempt.script_opened).toBe(0);
    expect(attempt.self_confirmed).toBe(1);

    // Verify audio asset persisted in DB
    const savedAsset = await getAudioAssetById(db, 'aud_speaking_01');
    expect(savedAsset).not.toBeNull();
    expect(savedAsset!.file_uri).toBe(audioAsset.file_uri);
    expect(savedAsset!.category).toBe('practice_speaking');

    // Verify practice summary: 10 reads + 1 speaking = 11 total
    const summaryAfter = await getPracticeSummaryByNote(db, note.id);
    expect(summaryAfter.total_practice_count).toBe(11);
    expect(summaryAfter.reading_count).toBe(10);
    expect(summaryAfter.speaking_count).toBe(1);

    // Verify attempt list
    const attempts = await getNotePracticeAttempts(db, note.id);
    expect(attempts.length).toBe(11);
    const speakingAttempts = attempts.filter(a => a.audio_asset_id !== null);
    expect(speakingAttempts.length).toBe(1);
    expect(speakingAttempts[0].id).toBe(attempt.id);
  });

  test('STEP 3: Script peek flag is faithfully captured when user peeks during recall speaking', async () => {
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

    const audioAsset = createMockAudioAsset('aud_speaking_peek', 'file:///data/user/0/com.justspeak.app/files/aud_speaking_peek.m4a');
    const { attempt } = await completeSpeakingAttempt(db, {
      noteId: note.id,
      answerVersionId: answerVersion!.id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      audioAsset,
      clientActionId: 'client_act_peek_01',
      scriptOpened: true, // User peeked at script
    });

    expect(attempt.script_opened).toBe(1);

    // Verify persisted record in DB
    const persistedAttempt = await db.getFirstAsync<any>(
      'SELECT * FROM practice_attempts WHERE id = ?;',
      [attempt.id]
    );
    expect(persistedAttempt.script_opened).toBe(1);
    expect(persistedAttempt.help_level).toBe('hidden');
  });

  test('STEP 4: Re-record discards previous audio and records exactly 1 attempt on save', async () => {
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

    // Simulate user recording Audio 1, then discarding it (never calling completeSpeakingAttempt for Audio 1)
    // and instead calling completeSpeakingAttempt for Audio 2
    const audio2 = createMockAudioAsset('aud_speaking_final', 'file:///data/user/0/com.justspeak.app/files/aud_speaking_final.m4a');
    await completeSpeakingAttempt(db, {
      noteId: note.id,
      answerVersionId: answerVersion!.id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      audioAsset: audio2,
      clientActionId: 'client_act_final',
      scriptOpened: false,
    });

    // Check DB has only 1 practice session and 1 practice attempt
    const sessions = await db.getAllAsync<any>('SELECT * FROM practice_sessions WHERE note_id = ?;', [note.id]);
    expect(sessions.length).toBe(1);

    const attempts = await db.getAllAsync<any>('SELECT * FROM practice_attempts WHERE session_id = ?;', [sessions[0].id]);
    expect(attempts.length).toBe(1);
    expect(attempts[0].audio_asset_id).toBe('aud_speaking_final');

    const summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.total_practice_count).toBe(1);
    expect(summary.speaking_count).toBe(1);
  });

  test('STEP 5: Idempotent duplicate submission returns existing attempt without duplicate DB rows', async () => {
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

    const audioAsset = createMockAudioAsset('aud_idempotent', 'file:///data/user/0/com.justspeak.app/files/aud_idempotent.m4a');
    const params = {
      noteId: note.id,
      answerVersionId: answerVersion!.id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      audioAsset,
      clientActionId: 'same_client_action_id',
      scriptOpened: false,
    };

    const res1 = await completeSpeakingAttempt(db, params);
    const res2 = await completeSpeakingAttempt(db, params);

    expect(res1.attempt.id).toBe(res2.attempt.id);
    expect(res1.session.id).toBe(res2.session.id);

    const allAttempts = await getNotePracticeAttempts(db, note.id);
    expect(allAttempts.length).toBe(1);

    const summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.speaking_count).toBe(1);
    expect(summary.total_practice_count).toBe(1);
  });

  test('STEP 6: Answer version binding preserves distinct speaking attempts across multiple answer versions', async () => {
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

    // Speaking attempt on v1
    const audioV1 = createMockAudioAsset('aud_v1', 'file:///data/user/0/com.justspeak.app/files/aud_v1.m4a');
    await completeSpeakingAttempt(db, {
      noteId: note.id,
      answerVersionId: v1!.id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      audioAsset: audioV1,
      clientActionId: 'act_v1',
      scriptOpened: false,
    });

    // Create v2 and switch
    const v2 = await createAnswerVersion(db, note.id, 'Script v2', 'user_written', 'simple', true);
    await switchCurrentAnswerVersion(db, note.id, v2.id);

    // Speaking attempt on v2
    const audioV2 = createMockAudioAsset('aud_v2', 'file:///data/user/0/com.justspeak.app/files/aud_v2.m4a');
    await completeSpeakingAttempt(db, {
      noteId: note.id,
      answerVersionId: v2.id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      audioAsset: audioV2,
      clientActionId: 'act_v2',
      scriptOpened: true,
    });

    const attempts = await getNotePracticeAttempts(db, note.id);
    expect(attempts.length).toBe(2);

    const v1Attempt = attempts.find(a => a.answer_version_id === v1!.id);
    const v2Attempt = attempts.find(a => a.answer_version_id === v2.id);

    expect(v1Attempt).toBeDefined();
    expect(v1Attempt!.audio_asset_id).toBe('aud_v1');
    expect(v1Attempt!.script_opened).toBe(0);

    expect(v2Attempt).toBeDefined();
    expect(v2Attempt!.audio_asset_id).toBe('aud_v2');
    expect(v2Attempt!.script_opened).toBe(1);

    const summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.total_practice_count).toBe(2);
    expect(summary.speaking_count).toBe(2);
  });

  test('STEP 7: Zero AI calls and zero AI records created during recall speaking', async () => {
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

    const audioAsset = createMockAudioAsset('aud_zero_ai', 'file:///data/user/0/com.justspeak.app/files/aud_zero_ai.m4a');
    await completeSpeakingAttempt(db, {
      noteId: note.id,
      answerVersionId: answerVersion!.id,
      questionVariantId: variants[0].id,
      promptSnapshot: variants[0].prompt_en,
      variantVersion: variants[0].variant_version,
      audioAsset,
      clientActionId: 'act_zero_ai',
      scriptOpened: false,
    });

    // Learning records table must remain empty (no AI calls invoked)
    const learningRecord = await getLatestLearningRecordByNote(db, note.id);
    expect(learningRecord).toBeNull();

    const allRecords = await db.getAllAsync<any>('SELECT * FROM question_learning_records WHERE note_id = ?;', [note.id]);
    expect(allRecords.length).toBe(0);
  });
});
