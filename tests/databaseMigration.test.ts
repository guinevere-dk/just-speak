/**
 * databaseMigration.test.ts
 * 
 * Verifies SQLite schema migration safety:
 * - Clean install initializes schema v2.
 * - Pre-VS01 database with existing user data upgrades cleanly.
 * - All pre-existing user records are preserved without data loss.
 * - 'ai_generated' can be inserted into answer_versions after migration.
 * - New learning records can be saved and restored from question_learning_records.
 * - Migration is idempotent.
 */

import Database from 'better-sqlite3';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { migrateDatabase, CURRENT_SCHEMA_VERSION } from '../src/data/migrations';
import {
  saveQuestionLearningRecord,
  getLatestLearningRecordByNote,
  createAnswerVersion,
} from '../src/data/repository';
import { QuestionLearningRecord } from '../src/domain/types';

// Pre-VS01 Schema (commit 40b5af9fe06c497c033a2ff7c35e6eec1c9744ba)
// Notice: answer_versions strictly checked: IN ('user_written', 'development_fixture')
// And NO question_learning_records table exists.
const PRE_VS01_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS local_profiles (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS question_families (
    id TEXT PRIMARY KEY,
    title_ko TEXT NOT NULL,
    topic TEXT NOT NULL,
    task_type TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS question_variants (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES question_families(id) ON DELETE RESTRICT,
    prompt_en TEXT NOT NULL,
    meaning_ko TEXT NOT NULL,
    variant_version INTEGER NOT NULL DEFAULT 1,
    source_type TEXT NOT NULL,
    review_status TEXT NOT NULL,
    production_eligible INTEGER NOT NULL DEFAULT 0 CHECK (production_eligible IN (0, 1))
);

CREATE TABLE IF NOT EXISTS audio_assets (
    id TEXT PRIMARY KEY,
    file_uri TEXT NOT NULL,
    relative_path TEXT NOT NULL,
    duration_ms INTEGER,
    file_size_bytes INTEGER NOT NULL,
    mime_type TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('initial_story', 'practice_speaking')),
    state TEXT NOT NULL CHECK (state IN ('recorded', 'verified', 'missing')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_question_notes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
    family_id TEXT NOT NULL REFERENCES question_families(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, family_id)
);

CREATE TABLE IF NOT EXISTS initial_stories (
    id TEXT PRIMARY KEY,
    note_id TEXT NOT NULL UNIQUE REFERENCES user_question_notes(id) ON DELETE RESTRICT,
    question_variant_id TEXT NOT NULL REFERENCES question_variants(id) ON DELETE RESTRICT,
    prompt_snapshot TEXT NOT NULL,
    variant_version INTEGER NOT NULL,
    input_type TEXT NOT NULL CHECK (input_type IN ('text', 'audio', 'both')),
    story_text TEXT,
    audio_asset_id TEXT REFERENCES audio_assets(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    CHECK (
        (input_type = 'text' AND story_text IS NOT NULL AND audio_asset_id IS NULL) OR
        (input_type = 'audio' AND audio_asset_id IS NOT NULL) OR
        (input_type = 'both' AND story_text IS NOT NULL AND audio_asset_id IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS answer_versions (
    id TEXT PRIMARY KEY,
    note_id TEXT NOT NULL REFERENCES user_question_notes(id) ON DELETE RESTRICT,
    content TEXT NOT NULL,
    version_number INTEGER NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('user_written', 'development_fixture')),
    style TEXT NOT NULL DEFAULT 'simple' CHECK (style IN ('simple', 'rich')),
    created_at TEXT NOT NULL,
    UNIQUE(id, note_id),
    UNIQUE(note_id, version_number)
);

CREATE TABLE IF NOT EXISTS note_current_answers (
    note_id TEXT PRIMARY KEY REFERENCES user_question_notes(id) ON DELETE RESTRICT,
    answer_version_id TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (answer_version_id, note_id) REFERENCES answer_versions(id, note_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS practice_sessions (
    id TEXT PRIMARY KEY,
    note_id TEXT NOT NULL REFERENCES user_question_notes(id) ON DELETE RESTRICT,
    answer_version_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('reading', 'speaking')),
    target_count INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('in_progress', 'paused', 'completed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(id, answer_version_id),
    FOREIGN KEY (answer_version_id, note_id) REFERENCES answer_versions(id, note_id) ON DELETE RESTRICT,
    CHECK (
        (type = 'reading' AND target_count = 10) OR
        (type = 'speaking' AND target_count = 1)
    )
);

CREATE TABLE IF NOT EXISTS practice_attempts (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    round_number INTEGER NOT NULL CHECK (round_number >= 1),
    completion_id TEXT NOT NULL UNIQUE,
    idempotency_key TEXT NOT NULL UNIQUE,
    question_variant_id TEXT NOT NULL REFERENCES question_variants(id) ON DELETE RESTRICT,
    prompt_snapshot TEXT NOT NULL,
    variant_version INTEGER NOT NULL,
    answer_version_id TEXT NOT NULL,
    audio_asset_id TEXT REFERENCES audio_assets(id) ON DELETE SET NULL,
    help_level TEXT NOT NULL CHECK (help_level IN ('full', 'keywords', 'hidden')),
    script_opened INTEGER NOT NULL DEFAULT 0 CHECK (script_opened IN (0, 1)),
    self_confirmed INTEGER NOT NULL DEFAULT 1 CHECK (self_confirmed IN (0, 1)),
    completed_at TEXT NOT NULL,
    UNIQUE(session_id, round_number),
    FOREIGN KEY (session_id, answer_version_id) REFERENCES practice_sessions(id, answer_version_id) ON DELETE RESTRICT
);
`;

describe('Database Schema Migration & Upgrade Safety', () => {
  test('1. Clean install initializes full schema and sets user_version to CURRENT_SCHEMA_VERSION', async () => {
    const rawDb = new Database(':memory:');
    const db = new NodeDatabaseAdapter(rawDb);

    const result = await migrateDatabase(db);

    expect(result.migrated).toBe(true);
    expect(result.currentVersion).toBe(CURRENT_SCHEMA_VERSION);

    // Verify user_version pragma
    const verRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
    expect(verRow?.user_version).toBe(CURRENT_SCHEMA_VERSION);

    // Verify question_learning_records table exists
    const qlrTable = await db.getFirstAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'question_learning_records';"
    );
    expect(qlrTable).not.toBeNull();

    // Verify answer_versions has updated check constraint supporting ai_generated
    const avTable = await db.getFirstAsync<{ sql: string }>(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'answer_versions';"
    );
    expect(avTable?.sql).toContain('ai_generated');
  });

  test('2. Pre-VS01 database fails on ai_generated insert before migration, then succeeds after migration', async () => {
    const rawDb = new Database(':memory:');
    rawDb.exec(PRE_VS01_SCHEMA_SQL);
    const db = new NodeDatabaseAdapter(rawDb);

    // Seed minimal baseline data
    const now = new Date().toISOString();
    await db.runAsync("INSERT INTO local_profiles (id, display_name, created_at, last_active_at) VALUES ('usr_1', 'Test', ?, ?);", [now, now]);
    await db.runAsync("INSERT INTO question_families (id, title_ko, topic, task_type) VALUES ('fam_1', '가구', 'furniture', 'description');");
    await db.runAsync("INSERT INTO question_variants (id, family_id, prompt_en, meaning_ko, source_type, review_status) VALUES ('var_1', 'fam_1', 'Describe furniture', '가구 묘사', 'curated', 'approved');");
    await db.runAsync("INSERT INTO user_question_notes (id, user_id, family_id, created_at, updated_at) VALUES ('note_1', 'usr_1', 'fam_1', ?, ?);", [now, now]);

    // Insert pre-existing user-written and development-fixture versions
    await db.runAsync(
      "INSERT INTO answer_versions (id, note_id, content, version_number, source_type, style, created_at) VALUES ('av_user', 'note_1', 'Old user script', 1, 'user_written', 'simple', ?);",
      [now]
    );
    await db.runAsync(
      "INSERT INTO answer_versions (id, note_id, content, version_number, source_type, style, created_at) VALUES ('av_dev', 'note_1', 'Old dev fixture', 2, 'development_fixture', 'simple', ?);",
      [now]
    );
    await db.runAsync("INSERT INTO note_current_answers (note_id, answer_version_id, updated_at) VALUES ('note_1', 'av_user', ?);", [now]);

    // Insert practice session and attempt referencing av_user
    await db.runAsync(
      "INSERT INTO practice_sessions (id, note_id, answer_version_id, type, target_count, status, created_at, updated_at) VALUES ('sess_1', 'note_1', 'av_user', 'reading', 10, 'in_progress', ?, ?);",
      [now, now]
    );
    await db.runAsync(
      "INSERT INTO practice_attempts (id, session_id, round_number, completion_id, idempotency_key, question_variant_id, prompt_snapshot, variant_version, answer_version_id, help_level, completed_at) VALUES ('att_1', 'sess_1', 1, 'cmp_1', 'idem_1', 'var_1', 'Describe', 1, 'av_user', 'full', ?);",
      [now]
    );

    // PRE-MIGRATION CHECK:
    // Inserting 'ai_generated' must FAIL on pre-VS01 database due to CHECK constraint
    await expect(
      db.runAsync(
        "INSERT INTO answer_versions (id, note_id, content, version_number, source_type, style, created_at) VALUES ('av_ai_fail', 'note_1', 'AI script', 3, 'ai_generated', 'simple', ?);",
        [now]
      )
    ).rejects.toThrow();

    // RUN MIGRATION
    const migrationResult = await migrateDatabase(db);
    expect(migrationResult.migrated).toBe(true);
    expect(migrationResult.currentVersion).toBe(CURRENT_SCHEMA_VERSION);

    // Verify practice_attempt_analyses table exists
    const paaTable = await db.getFirstAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'practice_attempt_analyses';"
    );
    expect(paaTable).not.toBeNull();

    // POST-MIGRATION VERIFICATION 1: Existing records are preserved 100%
    const userVersionRow = await db.getFirstAsync<{ content: string; source_type: string }>(
      "SELECT content, source_type FROM answer_versions WHERE id = 'av_user';"
    );
    expect(userVersionRow).toBeDefined();
    expect(userVersionRow?.content).toBe('Old user script');
    expect(userVersionRow?.source_type).toBe('user_written');

    const devVersionRow = await db.getFirstAsync<{ content: string; source_type: string }>(
      "SELECT content, source_type FROM answer_versions WHERE id = 'av_dev';"
    );
    expect(devVersionRow).toBeDefined();
    expect(devVersionRow?.source_type).toBe('development_fixture');

    const curAnswerRow = await db.getFirstAsync<{ answer_version_id: string }>(
      "SELECT answer_version_id FROM note_current_answers WHERE note_id = 'note_1';"
    );
    expect(curAnswerRow?.answer_version_id).toBe('av_user');

    const sessionRow = await db.getFirstAsync<{ id: string; answer_version_id: string }>(
      "SELECT id, answer_version_id FROM practice_sessions WHERE id = 'sess_1';"
    );
    expect(sessionRow?.answer_version_id).toBe('av_user');

    const attemptRow = await db.getFirstAsync<{ id: string; round_number: number }>(
      "SELECT id, round_number FROM practice_attempts WHERE id = 'att_1';"
    );
    expect(attemptRow?.round_number).toBe(1);

    // POST-MIGRATION VERIFICATION 2: Inserting 'ai_generated' now SUCCEEDS!
    const aiVersion = await createAnswerVersion(db, 'note_1', 'New AI generated answer', 'ai_generated', 'simple', true);
    expect(aiVersion).toBeDefined();
    expect(aiVersion.source_type).toBe('ai_generated');
    expect(aiVersion.version_number).toBe(3);

    // POST-MIGRATION VERIFICATION 3: Inserting into question_learning_records and restoring
    const learningRecord: QuestionLearningRecord = {
      id: 'qlr_migrated_test',
      note_id: 'note_1',
      question_variant_id: 'var_1',
      audio_asset_id: null,
      answer_version_id: aiVersion.id,
      practice_session_id: 'sess_1',
      practice_attempt_id: 'att_1',
      transcript_raw: 'I like my comfortable sofa.',
      answer_generation_json: JSON.stringify({ schema_version: '1.0', answer: 'I like my comfortable sofa.' }),
      practice_analysis_json: JSON.stringify({ schema_version: '1.0', question_fit: 'well_matched' }),
      created_at: now,
      completed_at: now,
    };

    await saveQuestionLearningRecord(db, learningRecord);

    const restoredRecord = await getLatestLearningRecordByNote(db, 'note_1');
    expect(restoredRecord).toBeDefined();
    expect(restoredRecord?.id).toBe('qlr_migrated_test');
    expect(restoredRecord?.transcript_raw).toBe('I like my comfortable sofa.');
    expect(restoredRecord?.answer_version_id).toBe(aiVersion.id);

    // POST-MIGRATION VERIFICATION 4: Idempotency (calling migrateDatabase again does not alter or corrupt)
    const secondMigration = await migrateDatabase(db);
    expect(secondMigration.currentVersion).toBe(CURRENT_SCHEMA_VERSION);

    const restoredAgain = await getLatestLearningRecordByNote(db, 'note_1');
    expect(restoredAgain?.id).toBe('qlr_migrated_test');
  });
});
