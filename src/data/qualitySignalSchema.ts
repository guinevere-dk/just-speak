export const QUALITY_SIGNAL_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS quality_improvement_consents (
  user_id TEXT PRIMARY KEY REFERENCES local_profiles(id) ON DELETE RESTRICT,
  text_allowed INTEGER NOT NULL DEFAULT 0 CHECK (text_allowed IN (0,1)),
  audio_allowed INTEGER NOT NULL DEFAULT 0 CHECK (audio_allowed IN (0,1)),
  first_prompt_state TEXT NOT NULL DEFAULT 'pending' CHECK (first_prompt_state IN ('pending','dismissed','allowed')),
  updated_at TEXT NOT NULL,
  CHECK (audio_allowed <= text_allowed)
);

CREATE TABLE IF NOT EXISTS quality_signals (
  submitted_answer_id TEXT PRIMARY KEY REFERENCES question_learning_records(id) ON DELETE CASCADE,
  helpful INTEGER NOT NULL CHECK (helpful IN (0,1)),
  reason_code TEXT CHECK (reason_code IS NULL OR reason_code IN (
    'misunderstood','invented_facts','transcription_error','unnatural_expression',
    'too_textbook_or_difficult','missed_issue','disliked_practice_script','other'
  )),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((helpful=1 AND reason_code IS NULL) OR helpful=0)
);

CREATE TABLE IF NOT EXISTS quality_case_metadata (
  submitted_answer_id TEXT PRIMARY KEY REFERENCES question_learning_records(id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL,
  topic_display_name TEXT NOT NULL,
  question_family_id TEXT NOT NULL,
  question_family_display_name TEXT NOT NULL,
  question_variant_id TEXT NOT NULL,
  question_snapshot TEXT NOT NULL,
  question_variant_version INTEGER NOT NULL,
  asr_provider TEXT,
  asr_model TEXT,
  answer_provider TEXT,
  answer_model TEXT,
  prompt_hash TEXT,
  prompt_version TEXT,
  feedback_schema_version TEXT NOT NULL,
  app_version TEXT,
  app_version_code INTEGER,
  asr_latency_ms INTEGER,
  generation_latency_ms INTEGER,
  input_tokens INTEGER,
  output_tokens INTEGER,
  asr_retry_count INTEGER NOT NULL DEFAULT 0,
  generation_retry_count INTEGER NOT NULL DEFAULT 0,
  success_state TEXT NOT NULL DEFAULT 'success' CHECK (success_state IN ('success','failed')),
  created_at TEXT NOT NULL
);
`;
