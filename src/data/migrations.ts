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
import { seedDatabase } from './seedData';

export const CURRENT_SCHEMA_VERSION = 2;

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

  // 4. Update PRAGMA user_version to current version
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
