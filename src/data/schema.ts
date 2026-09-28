import { RECALL_ANALYSIS_SCHEMA_SQL } from './recallAnalysisSchema';
import { ANSWER_OWNERSHIP_SCHEMA_SQL } from './answerOwnershipSchema';
import { QUALITY_SIGNAL_SCHEMA_SQL } from './qualitySignalSchema';
import { FEEDBACK_REVEAL_SCHEMA_SQL } from './feedbackRevealSchema';

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS local_profiles (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS topic_preferences (
    user_id TEXT PRIMARY KEY REFERENCES local_profiles(id) ON DELETE RESTRICT,
    mode TEXT NOT NULL CHECK (mode IN ('ALL_TOPICS', 'CUSTOM')),
    selected_topic_ids_json TEXT NOT NULL DEFAULT '[]'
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
    source_type TEXT NOT NULL CHECK (source_type IN ('user_written', 'development_fixture', 'ai_generated')),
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

CREATE UNIQUE INDEX IF NOT EXISTS idx_active_practice_session
ON practice_sessions(note_id, answer_version_id, type)
WHERE status IN ('in_progress', 'paused');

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

${RECALL_ANALYSIS_SCHEMA_SQL}
${ANSWER_OWNERSHIP_SCHEMA_SQL}
${QUALITY_SIGNAL_SCHEMA_SQL}
${FEEDBACK_REVEAL_SCHEMA_SQL}
`;
