import { getVaultLearning, getScopedRecording } from '../accounts/learningAccess';
import { getAnswerPracticeGoal } from './practiceGoals';
import { IDatabase } from './databaseInterface';
import { assertQuestionForNote, assertStoredVariantFamily } from './questionProvenance';
import {
  AnswerSourceType,
  AnswerStyle,
  AnswerVersion,
  AudioAsset,
  HelpLevel,
  InitialStory,
  LocalProfile,
  PracticeAttempt,
  PracticeSession,
  PracticeSummary,
  QuestionFamily,
  QuestionVariant,
  SessionType,
  StoryInputType,
  UserQuestionNote,
  QuestionLearningRecord,
  AttemptAnalysisStatus,
  PracticeAttemptAnalysis,
} from '../domain/types';
import {
  computePracticeSummary,
  makeReadingIdempotencyKey,
  makeSpeakingIdempotencyKey,
  validateRoundNumber,
  validateSessionTarget,
  validateStoryPayload,
} from '../domain/practiceRules';

function generateId(prefix: string): string {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 9);
}

export async function getOrCreateLocalProfile(db: IDatabase): Promise<LocalProfile> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getLocalProfile().then(profile=>{if(!profile)throw Error("VAULT_PROFILE_REFERENCE_MISSING");return profile;});

  const existing = await db.getFirstAsync<LocalProfile>('SELECT * FROM local_profiles LIMIT 1;');
  if (existing) {
    const now = new Date().toISOString();
    await db.runAsync('UPDATE local_profiles SET last_active_at = ? WHERE id = ?;', [now, existing.id]);
    return { ...existing, last_active_at: now };
  }

  const id = generateId('prof');
  const now = new Date().toISOString();
  await db.runAsync(
    'INSERT INTO local_profiles (id, display_name, created_at, last_active_at) VALUES (?, ?, ?, ?);',
    [id, 'OPIc Learner', now, now]
  );
  return { id, display_name: 'OPIc Learner', created_at: now, last_active_at: now };
}

export async function getQuestionFamilies(db: IDatabase): Promise<QuestionFamily[]> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getQuestionFamilies();

  return await db.getAllAsync<QuestionFamily>('SELECT * FROM question_families ORDER BY id ASC;');
}

export async function getQuestionVariantsByFamily(db: IDatabase, familyId: string): Promise<QuestionVariant[]> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getQuestionVariantsByFamily(familyId);

  return await db.getAllAsync<QuestionVariant>(
    'SELECT * FROM question_variants WHERE family_id = ? ORDER BY id ASC;',
    [familyId]
  );
}

export async function getUserNoteByFamily(
  db: IDatabase,
  userId: string,
  familyId: string
): Promise<UserQuestionNote | null> {
  const scoped=getVaultLearning(db,userId);if(scoped)return scoped.getUserNoteByFamily(familyId);

  return await db.getFirstAsync<UserQuestionNote>(
    'SELECT * FROM user_question_notes WHERE user_id = ? AND family_id = ?;',
    [userId, familyId]
  );
}

export async function getNoteCurrentAnswer(
  db: IDatabase,
  noteId: string
): Promise<AnswerVersion | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getNoteCurrentAnswer(noteId);

  const version=await db.getFirstAsync<AnswerVersion>(
    `SELECT av.* FROM note_current_answers nca
     JOIN answer_versions av ON av.id = nca.answer_version_id AND av.note_id = nca.note_id
     WHERE nca.note_id = ?;`,
    [noteId]
  );
  if(!version)return null;
  const goal=await getAnswerPracticeGoal(db,version.id);
  return goal?{...version,practice_goal:goal}:version;
}

export async function getAnswerVersionsByNote(
  db: IDatabase,
  noteId: string
): Promise<AnswerVersion[]> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getAnswerVersionsByNote(noteId);

  const versions=await db.getAllAsync<AnswerVersion>(
    'SELECT * FROM answer_versions WHERE note_id = ? ORDER BY version_number ASC;',
    [noteId]
  );
  return Promise.all(versions.map(async version=>{const goal=await getAnswerPracticeGoal(db,version.id);return goal?{...version,practice_goal:goal}:version;}));
}

export async function getInitialStoryByNote(
  db: IDatabase,
  noteId: string
): Promise<InitialStory | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getInitialStoryByNote(noteId);

  return await db.getFirstAsync<InitialStory>(
    'SELECT * FROM initial_stories WHERE note_id = ?;',
    [noteId]
  );
}

export async function getPracticeSummaryByNote(
  db: IDatabase,
  noteId: string
): Promise<PracticeSummary> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getPracticeSummaryByNote(noteId);

  const attempts = await db.getAllAsync<{ round_number: number; completed_at: string; session_type: SessionType }>(
    `SELECT pa.round_number, pa.completed_at, ps.type as session_type
     FROM practice_attempts pa
     JOIN practice_sessions ps ON ps.id = pa.session_id
     WHERE ps.note_id = ?
     ORDER BY pa.completed_at ASC;`,
    [noteId]
  );
  return computePracticeSummary(attempts);
}

export async function getNotePracticeAttempts(
  db: IDatabase,
  noteId: string
): Promise<PracticeAttempt[]> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getNotePracticeAttempts(noteId);

  return await db.getAllAsync<PracticeAttempt>(
    `SELECT pa.* FROM practice_attempts pa
     JOIN practice_sessions ps ON ps.id = pa.session_id
     WHERE ps.note_id = ?
     ORDER BY pa.completed_at DESC;`,
    [noteId]
  );
}

export async function getAllUserNotesWithSummary(
  db: IDatabase,
  userId: string
): Promise<Array<{
  note: UserQuestionNote;
  family: QuestionFamily;
  currentAnswer: AnswerVersion | null;
  summary: PracticeSummary;
}>> {
  const scoped=getVaultLearning(db,userId);if(scoped)return scoped.getAllUserNotesWithSummary();

  const notes = await db.getAllAsync<UserQuestionNote>(
    'SELECT * FROM user_question_notes WHERE user_id = ? ORDER BY updated_at DESC;',
    [userId]
  );

  const results = [];
  for (const note of notes) {
    const family = (await db.getFirstAsync<QuestionFamily>(
      'SELECT * FROM question_families WHERE id = ?;',
      [note.family_id]
    ))!;
    const currentAnswer = await getNoteCurrentAnswer(db, note.id);
    const summary = await getPracticeSummaryByNote(db, note.id);
    results.push({ note, family, currentAnswer, summary });
  }
  return results;
}

export async function saveInitialStoryAndNote(
  db: IDatabase,
  params: {
    userId: string;
    familyId: string;
    questionVariantId: string;
    promptSnapshot: string;
    variantVersion: number;
    inputType: StoryInputType;
    storyText?: string | null;
    audioAssetId?: string | null;
    audioAsset?: AudioAsset | null;
    initialScriptContent?: string | null;
    scriptSourceType?: AnswerSourceType;
  },
  onCleanupAudio?: (uri: string) => Promise<void>
): Promise<{ note: UserQuestionNote; story: InitialStory; answerVersion?: AnswerVersion }> {
  const scoped=getVaultLearning(db,params.userId);if(scoped)return scoped.saveInitialStoryAndNote((({userId,audioAsset,audioAssetId,...rest})=>({...rest,recording:audioAsset?getScopedRecording(db,audioAsset):undefined}))(params));

  const effectiveAudioId = params.audioAsset?.id || params.audioAssetId || null;
  const validation = validateStoryPayload(params.inputType, params.storyText, effectiveAudioId);
  if (!validation.valid) {
    if (params.audioAsset?.file_uri && onCleanupAudio) {
      await onCleanupAudio(params.audioAsset.file_uri);
    }
    throw new Error(`Invalid initial story payload: ${validation.reason}`);
  }

  try {
    return await db.withExclusiveTransactionAsync(async (txn) => {
      await assertStoredVariantFamily(txn, params.familyId, params.questionVariantId);
      const now = new Date().toISOString();

      if (params.audioAsset) {
        const existingAsset = await txn.getFirstAsync<AudioAsset>(
          'SELECT * FROM audio_assets WHERE id = ?;',
          [params.audioAsset.id]
        );
        if (!existingAsset) {
          await txn.runAsync(
            `INSERT INTO audio_assets (
              id, file_uri, relative_path, duration_ms, file_size_bytes, mime_type, category, state, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
            [
              params.audioAsset.id,
              params.audioAsset.file_uri,
              params.audioAsset.relative_path,
              params.audioAsset.duration_ms || null,
              params.audioAsset.file_size_bytes,
              params.audioAsset.mime_type,
              params.audioAsset.category,
              params.audioAsset.state,
              params.audioAsset.created_at,
            ]
          );
        }
      }

      let note = await txn.getFirstAsync<UserQuestionNote>(
        'SELECT * FROM user_question_notes WHERE user_id = ? AND family_id = ?;',
        [params.userId, params.familyId]
      );

      if (!note) {
        const noteId = generateId('note');
        await txn.runAsync(
          'INSERT INTO user_question_notes (id, user_id, family_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?);',
          [noteId, params.userId, params.familyId, now, now]
        );
        note = { id: noteId, user_id: params.userId, family_id: params.familyId, created_at: now, updated_at: now };
      }

      // Check if initial story already exists (strictly 1 per note)
      const existingStory = await txn.getFirstAsync<InitialStory>(
        'SELECT * FROM initial_stories WHERE note_id = ?;',
        [note.id]
      );
      if (existingStory) {
        throw new Error(`InitialStory already exists for note ${note.id}`);
      }

      const storyId = generateId('story');
      await txn.runAsync(
        `INSERT INTO initial_stories (
          id, note_id, question_variant_id, prompt_snapshot, variant_version,
          input_type, story_text, audio_asset_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          storyId,
          note.id,
          params.questionVariantId,
          params.promptSnapshot,
          params.variantVersion,
          params.inputType,
          params.storyText || null,
          effectiveAudioId,
          now,
        ]
      );

      const story: InitialStory = {
        id: storyId,
        note_id: note.id,
        question_variant_id: params.questionVariantId,
        prompt_snapshot: params.promptSnapshot,
        variant_version: params.variantVersion,
        input_type: params.inputType,
        story_text: params.storyText || null,
        audio_asset_id: effectiveAudioId,
        created_at: now,
      };

      let answerVersion: AnswerVersion | undefined;
      if (params.initialScriptContent && params.initialScriptContent.trim().length > 0) {
        const avId = generateId('av');
        await txn.runAsync(
          `INSERT INTO answer_versions (id, note_id, content, version_number, source_type, style, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          [avId, note.id, params.initialScriptContent.trim(), 1, params.scriptSourceType || 'user_written', 'simple', now]
        );

        await txn.runAsync(
          `INSERT OR REPLACE INTO note_current_answers (note_id, answer_version_id, updated_at)
           VALUES (?, ?, ?);`,
          [note.id, avId, now]
        );

        answerVersion = {
          id: avId,
          note_id: note.id,
          content: params.initialScriptContent.trim(),
          version_number: 1,
          source_type: params.scriptSourceType || 'user_written',
          style: 'simple',
          created_at: now,
        };
      }

      return { note, story, answerVersion };
    });
  } catch (err) {
    if (params.audioAsset?.file_uri && onCleanupAudio) {
      await onCleanupAudio(params.audioAsset.file_uri);
    }
    throw err;
  }
}

export async function createAnswerVersion(
  db: IDatabase,
  noteId: string,
  content: string,
  sourceType: AnswerSourceType,
  style: AnswerStyle = 'simple',
  setAsCurrent = false
): Promise<AnswerVersion> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.createAnswerVersion(noteId,content,sourceType,style,setAsCurrent);

  return await db.withExclusiveTransactionAsync(async (txn) => {
    const maxRow = await txn.getFirstAsync<{ max_ver: number }>(
      'SELECT COALESCE(MAX(version_number), 0) as max_ver FROM answer_versions WHERE note_id = ?;',
      [noteId]
    );
    const nextVersion = (maxRow?.max_ver || 0) + 1;
    const avId = generateId('av');
    const now = new Date().toISOString();

    await txn.runAsync(
      `INSERT INTO answer_versions (id, note_id, content, version_number, source_type, style, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [avId, noteId, content.trim(), nextVersion, sourceType, style, now]
    );

    if (setAsCurrent) {
      await txn.runAsync(
        `INSERT OR REPLACE INTO note_current_answers (note_id, answer_version_id, updated_at)
         VALUES (?, ?, ?);`,
        [noteId, avId, now]
      );
    }

    return {
      id: avId,
      note_id: noteId,
      content: content.trim(),
      version_number: nextVersion,
      source_type: sourceType,
      style,
      created_at: now,
    };
  });
}

export async function switchCurrentAnswerVersion(
  db: IDatabase,
  noteId: string,
  answerVersionId: string
): Promise<void> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.switchCurrentAnswerVersion(noteId,answerVersionId);

  await db.withExclusiveTransactionAsync(async (txn) => {
    const av = await txn.getFirstAsync<AnswerVersion>(
      'SELECT * FROM answer_versions WHERE id = ? AND note_id = ?;',
      [answerVersionId, noteId]
    );
    if (!av) {
      throw new Error(`AnswerVersion ${answerVersionId} does not belong to note ${noteId}`);
    }

    const now = new Date().toISOString();
    await txn.runAsync(
      `INSERT OR REPLACE INTO note_current_answers (note_id, answer_version_id, updated_at)
       VALUES (?, ?, ?);`,
      [noteId, answerVersionId, now]
    );
  });
}

export async function getOrCreateReadingSession(
  db: IDatabase,
  noteId: string,
  answerVersionId: string
): Promise<PracticeSession> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getOrCreateReadingSession(noteId,answerVersionId);

  return await db.withExclusiveTransactionAsync(async (txn) => {
    const active = await txn.getFirstAsync<PracticeSession>(
      `SELECT * FROM practice_sessions
       WHERE note_id = ? AND answer_version_id = ? AND type = 'reading' AND status IN ('in_progress', 'paused');`,
      [noteId, answerVersionId]
    );
    if (active) return active;

    const id = generateId('sess');
    const now = new Date().toISOString();
    await txn.runAsync(
      `INSERT INTO practice_sessions (id, note_id, answer_version_id, type, target_count, status, created_at, updated_at)
       VALUES (?, ?, ?, 'reading', 10, 'in_progress', ?, ?);`,
      [id, noteId, answerVersionId, now, now]
    );

    return {
      id,
      note_id: noteId,
      answer_version_id: answerVersionId,
      type: 'reading',
      target_count: 10,
      status: 'in_progress',
      created_at: now,
      updated_at: now,
    };
  });
}

export async function getSessionAttempts(
  db: IDatabase,
  sessionId: string
): Promise<PracticeAttempt[]> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getSessionAttempts(sessionId);

  return await db.getAllAsync<PracticeAttempt>(
    'SELECT * FROM practice_attempts WHERE session_id = ? ORDER BY round_number ASC;',
    [sessionId]
  );
}

export async function getActiveReadingSession(
  db: IDatabase,
  noteId: string,
  answerVersionId: string
): Promise<{ session: PracticeSession; completedCount: number } | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getActiveReadingSession(noteId,answerVersionId);

  const active = await db.getFirstAsync<PracticeSession>(
    `SELECT * FROM practice_sessions
     WHERE note_id = ? AND answer_version_id = ? AND type = 'reading' AND status IN ('in_progress', 'paused');`,
    [noteId, answerVersionId]
  );
  if (!active) return null;

  const stats = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM practice_attempts WHERE session_id = ?;',
    [active.id]
  );
  return { session: active, completedCount: stats?.count || 0 };
}

export async function completeReadingRound(
  db: IDatabase,
  params: {
    sessionId: string;
    roundNumber: number;
    completionId: string;
    questionVariantId: string;
    promptSnapshot: string;
    variantVersion: number;
    answerVersionId: string;
    helpLevel?: HelpLevel;
    scriptOpened?: boolean;
    selfConfirmed?: boolean;
  }
): Promise<PracticeAttempt> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.completeReadingRound(params);

  if (!validateRoundNumber('reading', params.roundNumber)) {
    throw new Error(`Invalid reading round number: ${params.roundNumber}`);
  }

  const idempotencyKey = makeReadingIdempotencyKey(params.sessionId, params.roundNumber);

  return await db.withExclusiveTransactionAsync(async (txn) => {
    const existing = await txn.getFirstAsync<PracticeAttempt>(
      `SELECT * FROM practice_attempts
       WHERE (session_id = ? AND round_number = ?)
          OR idempotency_key = ?
          OR completion_id = ?;`,
      [params.sessionId, params.roundNumber, idempotencyKey, params.completionId]
    );

    if (existing) {
      return existing;
    }

    const session = await txn.getFirstAsync<PracticeSession>(
      'SELECT * FROM practice_sessions WHERE id = ?;',
      [params.sessionId]
    );
    if (!session) {
      throw new Error(`Session ${params.sessionId} not found.`);
    }
    if (session.type !== 'reading') {
      throw new Error(`Session ${params.sessionId} is not a reading session.`);
    }
    if (session.status === 'completed') {
      throw new Error(`Session ${params.sessionId} is already completed.`);
    }
    if (session.answer_version_id !== params.answerVersionId) {
      throw new Error(
        `Session answer_version_id mismatch: expected ${session.answer_version_id}, got ${params.answerVersionId}`
      );
    }
    await assertQuestionForNote(txn, session.note_id, params.questionVariantId, params.answerVersionId);

    const stats = await txn.getFirstAsync<{ max_round: number | null; count: number }>(
      'SELECT MAX(round_number) as max_round, COUNT(*) as count FROM practice_attempts WHERE session_id = ?;',
      [params.sessionId]
    );
    const maxRound = stats?.max_round || 0;
    if (params.roundNumber !== maxRound + 1) {
      throw new Error(
        `Sequential round violation: next round must be ${maxRound + 1}, but received ${params.roundNumber}.`
      );
    }

    const id = generateId('att');
    const now = new Date().toISOString();

    await txn.runAsync(
      `INSERT INTO practice_attempts (
        id, session_id, round_number, completion_id, idempotency_key,
        question_variant_id, prompt_snapshot, variant_version, answer_version_id,
        audio_asset_id, help_level, script_opened, self_confirmed, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?);`,
      [
        id,
        params.sessionId,
        params.roundNumber,
        params.completionId,
        idempotencyKey,
        params.questionVariantId,
        params.promptSnapshot,
        params.variantVersion,
        params.answerVersionId,
        params.helpLevel || 'full',
        params.scriptOpened ? 1 : 0,
        params.selfConfirmed !== false ? 1 : 0,
        now,
      ]
    );

    const updatedCount = (stats?.count || 0) + 1;
    if (params.roundNumber === 10 && updatedCount === 10) {
      await txn.runAsync(
        `UPDATE practice_sessions SET status = 'completed', updated_at = ? WHERE id = ?;`,
        [now, params.sessionId]
      );
    } else {
      await txn.runAsync(
        `UPDATE practice_sessions SET updated_at = ? WHERE id = ?;`,
        [now, params.sessionId]
      );
    }

    return {
      id,
      session_id: params.sessionId,
      round_number: params.roundNumber,
      completion_id: params.completionId,
      idempotency_key: idempotencyKey,
      question_variant_id: params.questionVariantId,
      prompt_snapshot: params.promptSnapshot,
      variant_version: params.variantVersion,
      answer_version_id: params.answerVersionId,
      audio_asset_id: null,
      help_level: params.helpLevel || 'full',
      script_opened: params.scriptOpened ? 1 : 0,
      self_confirmed: params.selfConfirmed !== false ? 1 : 0,
      completed_at: now,
    };
  });
}

export async function completeSpeakingAttempt(
  db: IDatabase,
  params: {
    noteId: string;
    answerVersionId: string;
    questionVariantId: string;
    promptSnapshot: string;
    variantVersion: number;
    audioAsset: AudioAsset;
    clientActionId: string;
    scriptOpened: boolean;
  },
  onCleanupAudio?: (uri: string) => Promise<void>
): Promise<{ session: PracticeSession; attempt: PracticeAttempt }> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.completeSpeakingAttempt((({audioAsset,...rest})=>({...rest,recording:getScopedRecording(db,audioAsset)}))(params));

  const idempotencyKey = makeSpeakingIdempotencyKey(
    params.noteId,
    params.answerVersionId,
    params.clientActionId
  );

  try {
    return await db.withExclusiveTransactionAsync(async (txn) => {
      const existingAttempt = await txn.getFirstAsync<PracticeAttempt>(
        'SELECT * FROM practice_attempts WHERE idempotency_key = ?;',
        [idempotencyKey]
      );
      if (existingAttempt) {
        const existingSession = await txn.getFirstAsync<PracticeSession>(
          'SELECT * FROM practice_sessions WHERE id = ?;',
          [existingAttempt.session_id]
        );
        if (existingSession) {
          return { session: existingSession, attempt: existingAttempt };
        }
      }

      await assertQuestionForNote(txn, params.noteId, params.questionVariantId, params.answerVersionId);

      const existingAsset = await txn.getFirstAsync<AudioAsset>(
        'SELECT * FROM audio_assets WHERE id = ?;',
        [params.audioAsset.id]
      );
      if (!existingAsset) {
        await txn.runAsync(
          `INSERT INTO audio_assets (
            id, file_uri, relative_path, duration_ms, file_size_bytes, mime_type, category, state, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            params.audioAsset.id,
            params.audioAsset.file_uri,
            params.audioAsset.relative_path,
            params.audioAsset.duration_ms || null,
            params.audioAsset.file_size_bytes,
            params.audioAsset.mime_type,
            params.audioAsset.category,
            params.audioAsset.state,
            params.audioAsset.created_at,
          ]
        );
      }

      const now = new Date().toISOString();
      const sessionId = generateId('sess_spk');

      await txn.runAsync(
        `INSERT INTO practice_sessions (id, note_id, answer_version_id, type, target_count, status, created_at, updated_at)
         VALUES (?, ?, ?, 'speaking', 1, 'completed', ?, ?);`,
        [sessionId, params.noteId, params.answerVersionId, now, now]
      );

      const session: PracticeSession = {
        id: sessionId,
        note_id: params.noteId,
        answer_version_id: params.answerVersionId,
        type: 'speaking',
        target_count: 1,
        status: 'completed',
        created_at: now,
        updated_at: now,
      };

      const completionId = generateId('cmp_spk');
      const attemptId = generateId('att_spk');

      await txn.runAsync(
        `INSERT INTO practice_attempts (
          id, session_id, round_number, completion_id, idempotency_key,
          question_variant_id, prompt_snapshot, variant_version, answer_version_id,
          audio_asset_id, help_level, script_opened, self_confirmed, completed_at
        ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, 'hidden', ?, 1, ?);`,
        [
          attemptId,
          sessionId,
          completionId,
          idempotencyKey,
          params.questionVariantId,
          params.promptSnapshot,
          params.variantVersion,
          params.answerVersionId,
          params.audioAsset.id,
          params.scriptOpened ? 1 : 0,
          now,
        ]
      );

      const attempt: PracticeAttempt = {
        id: attemptId,
        session_id: sessionId,
        round_number: 1,
        completion_id: completionId,
        idempotency_key: idempotencyKey,
        question_variant_id: params.questionVariantId,
        prompt_snapshot: params.promptSnapshot,
        variant_version: params.variantVersion,
        answer_version_id: params.answerVersionId,
        audio_asset_id: params.audioAsset.id,
        help_level: 'hidden',
        script_opened: params.scriptOpened ? 1 : 0,
        self_confirmed: 1,
        completed_at: now,
      };

      return { session, attempt };
    });
  } catch (err) {
    if (params.audioAsset?.file_uri && onCleanupAudio) {
      await onCleanupAudio(params.audioAsset.file_uri);
    }
    throw err;
  }
}

export async function reconcileAudioAssets(
  db: IDatabase,
  fileExistsChecker: (uri: string) => Promise<boolean>
): Promise<{ checkedCount: number; missingCount: number }> {
  const scoped=getVaultLearning(db);if(scoped)return Promise.reject(Error("VAULT_GLOBAL_MAINTENANCE_DENIED"));

  const verifiedAssets = await db.getAllAsync<AudioAsset>(
    `SELECT * FROM audio_assets WHERE state = 'verified';`
  );

  let missingCount = 0;
  for (const asset of verifiedAssets) {
    const exists = await fileExistsChecker(asset.file_uri);
    if (!exists) {
      missingCount += 1;
      await db.runAsync(
        `UPDATE audio_assets SET state = 'missing' WHERE id = ?;`,
        [asset.id]
      );
    }
  }

  return { checkedCount: verifiedAssets.length, missingCount };
}

export async function getAudioAssetById(
  db: IDatabase,
  assetId: string
): Promise<AudioAsset | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getAudioAssetById(assetId);

  return await db.getFirstAsync<AudioAsset>(
    'SELECT * FROM audio_assets WHERE id = ?;',
    [assetId]
  );
}

export async function createAudioAsset(
  db: IDatabase,
  asset: AudioAsset
): Promise<AudioAsset> {
  const scoped=getVaultLearning(db);if(scoped)return Promise.reject(Error("VAULT_ORPHAN_AUDIO_DENIED"));

  await db.runAsync(
    `INSERT INTO audio_assets (
      id, file_uri, relative_path, duration_ms, file_size_bytes, mime_type, category, state, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      asset.id,
      asset.file_uri,
      asset.relative_path,
      asset.duration_ms || null,
      asset.file_size_bytes,
      asset.mime_type,
      asset.category,
      asset.state,
      asset.created_at,
    ]
  );
  return asset;
}

export async function saveQuestionLearningRecord(
  db: IDatabase,
  record: QuestionLearningRecord
): Promise<QuestionLearningRecord> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.saveQuestionLearningRecord(record);

  await assertQuestionForNote(db, record.note_id, record.question_variant_id, record.answer_version_id);
  await db.runAsync(
    `INSERT INTO question_learning_records (
      id, note_id, question_variant_id, audio_asset_id, answer_version_id,
      practice_session_id, practice_attempt_id, transcript_raw,
      answer_generation_json, practice_analysis_json, created_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      record.id,
      record.note_id,
      record.question_variant_id,
      record.audio_asset_id,
      record.answer_version_id,
      record.practice_session_id,
      record.practice_attempt_id,
      record.transcript_raw,
      record.answer_generation_json,
      record.practice_analysis_json,
      record.created_at,
      record.completed_at,
    ]
  );
  return record;
}

export async function getLatestLearningRecordByNote(
  db: IDatabase,
  noteId: string
): Promise<QuestionLearningRecord | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getLatestLearningRecordByNote(noteId);

  return await db.getFirstAsync<QuestionLearningRecord>(
    `SELECT * FROM question_learning_records
     WHERE note_id = ?
     ORDER BY completed_at DESC, rowid DESC
     LIMIT 1;`,
    [noteId]
  );
}

export async function getLearningRecordForNote(
  db: IDatabase,
  noteId: string,
  recordId: string
): Promise<QuestionLearningRecord | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getLearningRecordForNote(noteId,recordId);

  return await db.getFirstAsync<QuestionLearningRecord>(
    'SELECT * FROM question_learning_records WHERE id = ? AND note_id = ?;',
    [recordId, noteId]
  );
}

export async function getLearningRecordsByNote(
  db: IDatabase,
  noteId: string
): Promise<QuestionLearningRecord[]> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getLearningRecordsByNote(noteId);

  return await db.getAllAsync<QuestionLearningRecord>(
    `SELECT * FROM question_learning_records
     WHERE note_id = ?
     ORDER BY completed_at DESC;`,
    [noteId]
  );
}

export async function getLearningRecordById(
  db: IDatabase,
  id: string
): Promise<QuestionLearningRecord | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getLearningRecordById(id);

  return await db.getFirstAsync<QuestionLearningRecord>(
    `SELECT * FROM question_learning_records WHERE id = ?;`,
    [id]
  );
}

/** Insert-only: a repeated start must never erase a successful stage. */
export async function savePracticeAttemptAnalysis(db: IDatabase, a: PracticeAttemptAnalysis): Promise<PracticeAttemptAnalysis> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.savePracticeAttemptAnalysis(a);

  await db.runAsync(
    `INSERT INTO practice_attempt_analyses
     (id,practice_attempt_id,answer_version_id,recall_transcript_raw,transcription_schema_version,
      practice_analysis_json,analysis_schema_version,status,error_message,created_at,updated_at,completed_at,error_stage,run_owner)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(practice_attempt_id,analysis_schema_version) DO NOTHING;`,
    [a.id,a.practice_attempt_id,a.answer_version_id,a.recall_transcript_raw,a.transcription_schema_version,
     a.practice_analysis_json,a.analysis_schema_version,a.status,a.error_message,a.created_at,a.updated_at,
     a.completed_at,a.error_stage,a.run_owner]);
  return (await getPracticeAttemptAnalysis(db,a.practice_attempt_id,a.analysis_schema_version))!;
}

export async function getPracticeAttemptAnalysis(db: IDatabase, attemptId: string, version = '1.1'): Promise<PracticeAttemptAnalysis | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getPracticeAttemptAnalysis(attemptId,version);

  return db.getFirstAsync<PracticeAttemptAnalysis>(
    'SELECT * FROM practice_attempt_analyses WHERE practice_attempt_id = ? AND analysis_schema_version = ?;', [attemptId,version]);
}

export async function getPracticeAttemptAnalysesForNote(db: IDatabase, noteId: string): Promise<PracticeAttemptAnalysis[]> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getPracticeAttemptAnalysesForNote(noteId);

  return db.getAllAsync<PracticeAttemptAnalysis>(
    `SELECT pa.* FROM practice_attempt_analyses pa JOIN practice_attempts a ON pa.practice_attempt_id = a.id
     JOIN practice_sessions s ON a.session_id = s.id WHERE s.note_id = ? AND pa.analysis_schema_version = '1.1'
     ORDER BY pa.created_at DESC;`, [noteId]);
}

export async function updatePracticeAttemptAnalysisStatus(
  db: IDatabase, attemptId: string, status: AttemptAnalysisStatus,
  updates: Partial<Pick<PracticeAttemptAnalysis, 'recall_transcript_raw' | 'practice_analysis_json' |
    'error_message' | 'error_stage' | 'completed_at' | 'transcription_schema_version'>> = {}
): Promise<void> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.updatePracticeAttemptAnalysisStatus(attemptId,status,updates);

  const keys = Object.keys(updates) as (keyof typeof updates)[];
  const allowed = ['recall_transcript_raw','practice_analysis_json','error_message','error_stage','completed_at','transcription_schema_version'];
  if (keys.some(k => !allowed.includes(k))) throw new Error('Unsupported analysis update');
  await db.runAsync(
    `UPDATE practice_attempt_analyses SET status = ?, updated_at = ?${status === 'completed' ? ', run_owner = NULL' : ''}${keys.map(k => ', ' + k + ' = ?').join('')}
     WHERE practice_attempt_id = ? AND analysis_schema_version = '1.1' AND status != 'completed';`,
    [status,new Date().toISOString(),...keys.map(k => updates[k]),attemptId]);
}
