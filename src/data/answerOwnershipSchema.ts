/** Additive ownership layer. Legacy tables and their original rows are never rewritten. */
export const ANSWER_OWNERSHIP_SCHEMA_SQL = `
CREATE UNIQUE INDEX IF NOT EXISTS idx_learning_id_note ON question_learning_records(id,note_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_attempt_id_session ON practice_attempts(id,session_id);
CREATE TABLE IF NOT EXISTS submitted_answer_scripts (
  answer_version_id TEXT PRIMARY KEY,
  learning_record_id TEXT NOT NULL,
  note_id TEXT NOT NULL,
  UNIQUE(answer_version_id,learning_record_id),
  FOREIGN KEY(answer_version_id,note_id) REFERENCES answer_versions(id,note_id) ON DELETE RESTRICT,
  FOREIGN KEY(learning_record_id,note_id) REFERENCES question_learning_records(id,note_id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS submitted_answer_selections (
  learning_record_id TEXT PRIMARY KEY REFERENCES question_learning_records(id) ON DELETE RESTRICT,
  answer_version_id TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(answer_version_id,learning_record_id) REFERENCES submitted_answer_scripts(answer_version_id,learning_record_id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS answer_practice_sessions (
  session_id TEXT PRIMARY KEY,
  learning_record_id TEXT NOT NULL,
  answer_version_id TEXT NOT NULL,
  UNIQUE(session_id,learning_record_id),
  FOREIGN KEY(session_id,answer_version_id) REFERENCES practice_sessions(id,answer_version_id) ON DELETE RESTRICT,
  FOREIGN KEY(answer_version_id,learning_record_id) REFERENCES submitted_answer_scripts(answer_version_id,learning_record_id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS answer_practice_attempts (
  attempt_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  learning_record_id TEXT NOT NULL,
  FOREIGN KEY(attempt_id,session_id) REFERENCES practice_attempts(id,session_id) ON DELETE RESTRICT,
  FOREIGN KEY(session_id,learning_record_id) REFERENCES answer_practice_sessions(session_id,learning_record_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_answer_practice_record ON answer_practice_attempts(learning_record_id);
`;

// Exact generated-version identity is evidence. A version referenced by multiple answers is ambiguous.
export const ANSWER_OWNERSHIP_BACKFILL_SQL = `
INSERT OR IGNORE INTO submitted_answer_scripts
SELECT r.answer_version_id,r.id,r.note_id FROM question_learning_records r
JOIN answer_versions v ON v.id=r.answer_version_id AND v.note_id=r.note_id
WHERE (SELECT COUNT(*) FROM question_learning_records x WHERE x.answer_version_id=r.answer_version_id)=1;
INSERT OR IGNORE INTO submitted_answer_selections
SELECT s.learning_record_id,c.answer_version_id,c.updated_at FROM note_current_answers c
JOIN submitted_answer_scripts s ON s.answer_version_id=c.answer_version_id AND s.note_id=c.note_id;
INSERT OR IGNORE INTO answer_practice_sessions
SELECT p.id,s.learning_record_id,p.answer_version_id FROM practice_sessions p
JOIN submitted_answer_scripts s ON s.answer_version_id=p.answer_version_id AND s.note_id=p.note_id;
INSERT OR IGNORE INTO answer_practice_attempts
SELECT a.id,a.session_id,s.learning_record_id FROM practice_attempts a
JOIN answer_practice_sessions s ON s.session_id=a.session_id AND s.answer_version_id=a.answer_version_id;
`;
