import { IDatabase } from '../src/data/databaseInterface';
import { createNodeTestDatabase } from '../src/data/nodeDatabase';
import { reconcileAudioAssets } from '../src/data/repository';
import { AudioAsset } from '../src/domain/types';

describe('File Storage & Audio Reconciliation Tests', () => {
  let db: IDatabase;

  beforeEach(async () => {
    db = await createNodeTestDatabase(true);
  });

  test('T08: Audio assets recorded with state="verified" can be queried and played back', async () => {
    const asset: AudioAsset = {
      id: 'aud_valid_1',
      file_uri: 'file:///document/aud_valid_1.m4a',
      relative_path: 'aud_valid_1.m4a',
      duration_ms: 15000,
      file_size_bytes: 64000,
      mime_type: 'audio/m4a',
      category: 'practice_speaking',
      state: 'verified',
      created_at: new Date().toISOString(),
    };

    await db.runAsync(
      `INSERT INTO audio_assets (id, file_uri, relative_path, duration_ms, file_size_bytes, mime_type, category, state, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        asset.id,
        asset.file_uri,
        asset.relative_path,
        asset.duration_ms,
        asset.file_size_bytes,
        asset.mime_type,
        asset.category,
        asset.state,
        asset.created_at,
      ]
    );

    const retrieved = await db.getFirstAsync<AudioAsset>(
      `SELECT * FROM audio_assets WHERE id = ?;`,
      [asset.id]
    );
    expect(retrieved).toBeDefined();
    expect(retrieved?.state).toBe('verified');
    expect(retrieved?.file_size_bytes).toBe(64000);
  });

  test('T10 & Reconciliation: Missing physical file is detected during reconciliation and marked missing', async () => {
    await db.runAsync(
      `INSERT INTO audio_assets (id, file_uri, relative_path, duration_ms, file_size_bytes, mime_type, category, state, created_at)
       VALUES
       ('aud_exists', 'file:///doc/exists.m4a', 'exists.m4a', 5000, 20000, 'audio/m4a', 'initial_story', 'verified', '2026-01-01'),
       ('aud_missing', 'file:///doc/missing.m4a', 'missing.m4a', 5000, 20000, 'audio/m4a', 'practice_speaking', 'verified', '2026-01-01');`
    );

    const mockFileExistsChecker = async (uri: string) => {
      return uri.includes('exists.m4a');
    };

    const res = await reconcileAudioAssets(db, mockFileExistsChecker);
    expect(res.checkedCount).toBe(2);
    expect(res.missingCount).toBe(1);

    const assetMissing = await db.getFirstAsync<AudioAsset>(
      `SELECT * FROM audio_assets WHERE id = 'aud_missing';`
    );
    expect(assetMissing?.state).toBe('missing');

    const assetExists = await db.getFirstAsync<AudioAsset>(
      `SELECT * FROM audio_assets WHERE id = 'aud_exists';`
    );
    expect(assetExists?.state).toBe('verified');
  });

  test('Speaking attempt 5x concurrent / rapid retransmission is strictly idempotent', async () => {
    const {
      getOrCreateLocalProfile,
      getQuestionFamilies,
      getQuestionVariantsByFamily,
      saveInitialStoryAndNote,
      completeSpeakingAttempt,
      getPracticeSummaryByNote,
    } = require('../src/data/repository');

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
      storyText: 'Idempotency test story',
      initialScriptContent: 'Idempotency test script',
    });

    const audioAsset: AudioAsset = {
      id: 'aud_spk_idem_1',
      file_uri: 'file:///document/aud_spk_idem_1.m4a',
      relative_path: 'aud_spk_idem_1.m4a',
      duration_ms: 12000,
      file_size_bytes: 50000,
      mime_type: 'audio/m4a',
      category: 'practice_speaking',
      state: 'verified',
      created_at: new Date().toISOString(),
    };

    const clientActionId = 'act_fixed_action_id';

    // Rapid 5 concurrent calls with the same clientActionId
    const promises = Array.from({ length: 5 }, () =>
      completeSpeakingAttempt(db, {
        noteId: note.id,
        answerVersionId: answerVersion.id,
        questionVariantId: variants[0].id,
        promptSnapshot: variants[0].prompt_en,
        variantVersion: variants[0].variant_version,
        audioAsset,
        clientActionId,
        scriptOpened: false,
      })
    );

    const results = await Promise.all(promises);
    const firstAttemptId = results[0].attempt.id;
    for (const r of results) {
      expect(r.attempt.id).toBe(firstAttemptId);
    }

    // Verify DB count
    const attempts = await db.getAllAsync('SELECT * FROM practice_attempts WHERE session_id = ?;', [
      results[0].session.id,
    ]);
    expect(attempts.length).toBe(1);

    const sessions = await db.getAllAsync(
      'SELECT * FROM practice_sessions WHERE note_id = ? AND type = ?;',
      [note.id, 'speaking']
    );
    expect(sessions.length).toBe(1);

    const audioRows = await db.getAllAsync('SELECT * FROM audio_assets WHERE id = ?;', [audioAsset.id]);
    expect(audioRows.length).toBe(1);

    const summary = await getPracticeSummaryByNote(db, note.id);
    expect(summary.speaking_count).toBe(1);
  });

  test('Compensating cleanup: deletes newly recorded audio file if DB transaction fails', async () => {
    const {
      getOrCreateLocalProfile,
      getQuestionFamilies,
      saveInitialStoryAndNote,
      completeSpeakingAttempt,
    } = require('../src/data/repository');

    const profile = await getOrCreateLocalProfile(db);
    const families = await getQuestionFamilies(db);

    const cleanedUpUris: string[] = [];
    const spyCleanup = async (uri: string) => {
      cleanedUpUris.push(uri);
    };

    // 1. In completeSpeakingAttempt: invalid questionVariantId throws error -> triggers compensating cleanup
    const testAudioUri = 'file:///document/unsaved_speaking.m4a';
    const fakeAsset: AudioAsset = {
      id: 'aud_fail_1',
      file_uri: testAudioUri,
      relative_path: 'unsaved_speaking.m4a',
      duration_ms: 8000,
      file_size_bytes: 32000,
      mime_type: 'audio/m4a',
      category: 'practice_speaking',
      state: 'verified',
      created_at: new Date().toISOString(),
    };

    let didThrow = false;
    try {
      await completeSpeakingAttempt(
        db,
        {
          noteId: 'note_nonexistent',
          answerVersionId: 'av_nonexistent',
          questionVariantId: 'var_non_existent',
          promptSnapshot: 'snapshot',
          variantVersion: 1,
          audioAsset: fakeAsset,
          clientActionId: 'act_fail',
          scriptOpened: false,
        },
        spyCleanup
      );
    } catch {
      didThrow = true;
    }

    expect(didThrow).toBe(true);
    expect(cleanedUpUris).toContain(testAudioUri);

    // 2. In saveInitialStoryAndNote: invalid payload or DB failure triggers cleanup
    const storyAudioUri = 'file:///document/unsaved_story.m4a';
    const fakeStoryAsset: AudioAsset = {
      id: 'aud_story_fail',
      file_uri: storyAudioUri,
      relative_path: 'unsaved_story.m4a',
      duration_ms: 10000,
      file_size_bytes: 40000,
      mime_type: 'audio/m4a',
      category: 'initial_story',
      state: 'verified',
      created_at: new Date().toISOString(),
    };

    let storyThrew = false;
    try {
      // Invalid input type + payload combination to trigger error
      await saveInitialStoryAndNote(
        db,
        {
          userId: profile.id,
          familyId: families[0].id,
          questionVariantId: 'var_desc_01_original',
          promptSnapshot: 'prompt',
          variantVersion: 1,
          inputType: 'text', // text only, but audioAsset provided -> invalid
          storyText: 'test',
          audioAsset: fakeStoryAsset,
        },
        spyCleanup
      );
    } catch {
      storyThrew = true;
    }

    expect(storyThrew).toBe(true);
    expect(cleanedUpUris).toContain(storyAudioUri);
  });
});