export const FEEDBACK_REVEAL_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS feedback_reveal_state (
  submitted_answer_id TEXT PRIMARY KEY REFERENCES question_learning_records(id) ON DELETE CASCADE,
  progress_index INTEGER NOT NULL DEFAULT 0 CHECK (progress_index >= 0),
  feedback_reveal_started_at TEXT,
  feedback_reveal_completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;
