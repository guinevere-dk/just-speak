/**
 * migrations.ts
 * Deterministic SQLite Schema Migration Engine (v1.0)
 * 
 * Invariants:
 * - Deterministic, non-destructive, idempotent.
 * - Preserves all existing user data (profiles, notes, stories, answer versions, practice sessions/attempts).
 * - Upgrades pre-VS01 databases to support 'ai_generated' in answer_versions.
 * - Creates question_learning_records table and index.
 * - Tracks schema version via PRAGMA user_version (Target: Version 2).
 */

import { IDatabase } from './databaseInterface';
import { SCHEMA_SQL } from './schema';
import { RECALL_ANALYSIS_SCHEMA_SQL } from './recallAnalysisSchema';
import { seedDatabase } from './seedData';
import { ANSWER_OWNERSHIP_SCHEMA_SQL, ANSWER_OWNERSHIP_BACKFILL_SQL } from './answerOwnershipSchema';
import { QUALITY_SIGNAL_SCHEMA_SQL } from './qualitySignalSchema';
import { FEEDBACK_REVEAL_SCHEMA_SQL } from './feedbackRevealSchema';
import { ensureMockExamAssessmentColumns } from './mockExams';

export const CURRENT_SCHEMA_VERSION = 8;

export interface MigrationResult {
  previousVersion: number;
  currentVersion: number;
  migrated: boolean;
  actionsApplied: string[];
}

/**
 * Checks the current PRAGMA user_version and inspects schema to apply
 * required non-destructive migrations idempotently.
 */
export async function migrateDatabase(db: IDatabase): Promise<MigrationResult> {
  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  const previousVersion = versionRow?.user_version ?? 0;
  const actionsApplied: string[] = [];

  // 1. Check if database is completely empty (clean install)
  const answerVersionsTable = await db.getFirstAsync<{ name: string; sql: string }>(
    "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name = 'answer_versions';"
  );

  if (!answerVersionsTable) {
    // Fresh DB: Initialize with full schema and seed
    await db.execAsync(SCHEMA_SQL);
    await seedDatabase(db);
    await db.execAsync(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
    actionsApplied.push('clean_install_schema_v2_applied');
    actionsApplied.push('seed_data_applied');

    return {
      previousVersion: 0,
      currentVersion: CURRENT_SCHEMA_VERSION,
      migrated: true,
      actionsApplied,
    };
  }

  // 2. Database exists: check if answer_versions CHECK constraint needs upgrade
  // SQLite does not support ALTER TABLE MODIFY CHECK, so we follow the standard SQLite 12-step table migration
  const hasAiGenerated = answerVersionsTable.sql.includes('ai_generated');

  if (!hasAiGenerated) {
    // Migration: Update answer_versions CHECK constraint while preserving all existing data
    await db.execAsync('PRAGMA foreign_keys = OFF;');

    await db.execAsync(`
      BEGIN TRANSACTION;

      -- 1. Create new table with updated CHECK constraint
      CREATE TABLE answer_versions_v2 (
          id TEXT PRIMARY KEY,
          note_id TEXT NOT NULL REFERENCES user_question_notes(id) ON DELETE RESTRICT,
          content TEXT NOT NULL,
          version_number INTEGER NOT NULL,
          source_type TEXT NOT NULL CHECK (source_type IN ('user_written', 'development_fixture', 'ai_generated')),
          style TEXT NOT NULL DEFAULT 'simple' CHECK (style IN ('simple', 'rich')),
          created_at TEXT NOT NULL,
          UNIQUE(id, note_id),
          UNIQUE(note_id, version_number)
      );

      -- 2. Copy all data from existing table
      INSERT INTO answer_versions_v2 (id, note_id, content, version_number, source_type, style, created_at)
      SELECT id, note_id, content, version_number, source_type, style, created_at
      FROM answer_versions;

      -- 3. Drop old table
      DROP TABLE answer_versions;

      -- 4. Rename new table to original name
      ALTER TABLE answer_versions_v2 RENAME TO answer_versions;

      COMMIT;
    `);

    await db.execAsync('PRAGMA foreign_keys = ON;');
    actionsApplied.push('answer_versions_migrated_to_support_ai_generated');
  }

  // 3. Ensure question_learning_records table exists
  const learningRecordsTable = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'question_learning_records';"
  );

  if (!learningRecordsTable) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS question_learning_records (
          id TEXT PRIMARY KEY,
          note_id TEXT NOT NULL REFERENCES user_question_notes(id) ON DELETE RESTRICT,
          question_variant_id TEXT NOT NULL REFERENCES question_variants(id) ON DELETE RESTRICT,
          audio_asset_id TEXT REFERENCES audio_assets(id) ON DELETE SET NULL,
          answer_version_id TEXT REFERENCES answer_versions(id) ON DELETE SET NULL,
          practice_session_id TEXT REFERENCES practice_sessions(id) ON DELETE SET NULL,
          practice_attempt_id TEXT REFERENCES practice_attempts(id) ON DELETE SET NULL,
          transcript_raw TEXT NOT NULL,
          answer_generation_json TEXT NOT NULL,
          practice_analysis_json TEXT NOT NULL,
          created_at TEXT NOT NULL,
          completed_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_learning_records_note_id ON question_learning_records(note_id);
    `);
    actionsApplied.push('question_learning_records_created');
  } else {
    // Ensure index exists
    await db.execAsync('CREATE INDEX IF NOT EXISTS idx_learning_records_note_id ON question_learning_records(note_id);');
  }

  // 4. Ensure practice_attempt_analyses table exists
  const attemptAnalysesTable = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'practice_attempt_analyses';"
  );

  // A locally installed P3 draft used v3 with a single row per attempt.
  // Preserve those rows verbatim under their original contract version while
  // adding version-scoped uniqueness and durable resume ownership.
  const columns = attemptAnalysesTable
    ? await db.getAllAsync<{ name: string }>('PRAGMA table_info(practice_attempt_analyses);') : [];
  if (attemptAnalysesTable && !columns.some(c => c.name === 'updated_at')) {
    await db.withExclusiveTransactionAsync(async txn => {
      await txn.execAsync('ALTER TABLE practice_attempt_analyses RENAME TO practice_attempt_analyses_legacy;');
      await txn.execAsync(RECALL_ANALYSIS_SCHEMA_SQL);
      await txn.execAsync(`INSERT INTO practice_attempt_analyses
        (id,practice_attempt_id,answer_version_id,recall_transcript_raw,transcription_schema_version,
         practice_analysis_json,analysis_schema_version,status,error_message,created_at,updated_at,completed_at)
        SELECT id,practice_attempt_id,answer_version_id,recall_transcript_raw,COALESCE(transcription_schema_version,'1.0'),
         practice_analysis_json,COALESCE(analysis_schema_version,'1.0'),status,error_message,created_at,
         COALESCE(completed_at,created_at),completed_at FROM practice_attempt_analyses_legacy;
        DROP TABLE practice_attempt_analyses_legacy;`);
    });
    actionsApplied.push('draft_recall_analyses_preserved');
  } else {
    await db.execAsync(RECALL_ANALYSIS_SCHEMA_SQL);
  }
  if (!attemptAnalysesTable) actionsApplied.push('practice_attempt_analyses_created');

  // Topic discovery preferences are separate from historical notes and question identity.
  const topicPreferencesTable = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'topic_preferences';");
  if (!topicPreferencesTable) {
    await db.execAsync(`CREATE TABLE topic_preferences (
      user_id TEXT PRIMARY KEY REFERENCES local_profiles(id) ON DELETE RESTRICT,
      mode TEXT NOT NULL CHECK (mode IN ('ALL_TOPICS', 'CUSTOM')),
      selected_topic_ids_json TEXT NOT NULL DEFAULT '[]'
    );`);
    actionsApplied.push('topic_preferences_created');
  }

  // Content additions do not need a schema-version bump. Preserve existing rows.
  if (previousVersion < 6) {
    await db.withExclusiveTransactionAsync(async txn => {
      await txn.execAsync(ANSWER_OWNERSHIP_SCHEMA_SQL);
      await txn.execAsync(ANSWER_OWNERSHIP_BACKFILL_SQL);
      await txn.execAsync('PRAGMA user_version = 6;');
    });
    actionsApplied.push('answer_ownership_added_without_rewriting_legacy');
  }
  if (previousVersion < 7) {
    await db.withExclusiveTransactionAsync(async txn => {
      await txn.execAsync(QUALITY_SIGNAL_SCHEMA_SQL);
      await txn.execAsync('PRAGMA user_version = 7;');
    });
    actionsApplied.push('quality_signal_foundation_added');
  }
  if (previousVersion < 8) {
    const migratedAt = new Date().toISOString();
    await db.withExclusiveTransactionAsync(async txn => {
      await txn.execAsync(FEEDBACK_REVEAL_SCHEMA_SQL);
      // Every answer that predates this migration is legacy and must open directly.
      await txn.runAsync(`INSERT OR IGNORE INTO feedback_reveal_state
        (submitted_answer_id,progress_index,feedback_reveal_started_at,feedback_reveal_completed_at,created_at,updated_at)
        SELECT id,0,?,?,created_at,? FROM question_learning_records`, [migratedAt, migratedAt, migratedAt]);
      await txn.execAsync('PRAGMA user_version = 8;');
    });
    actionsApplied.push('feedback_reveal_state_added_with_legacy_bypass');
  }
  await seedDatabase(db);
  await ensureMockExamAssessmentColumns(db);

  // 5. Update PRAGMA user_version to current version
  if (previousVersion < CURRENT_SCHEMA_VERSION) {
    await db.execAsync(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
    actionsApplied.push(`user_version_updated_to_${CURRENT_SCHEMA_VERSION}`);
  }

  return {
    previousVersion,
    currentVersion: CURRENT_SCHEMA_VERSION,
    migrated: actionsApplied.length > 0,
    actionsApplied,
  };
}
