/** Additive P3 migration. No existing learning history is rewritten. */
export const RECALL_ANALYSIS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS practice_attempt_analyses (
  id TEXT PRIMARY KEY,
  practice_attempt_id TEXT NOT NULL REFERENCES practice_attempts(id) ON DELETE RESTRICT,
  answer_version_id TEXT NOT NULL REFERENCES answer_versions(id) ON DELETE RESTRICT,
  recall_transcript_raw TEXT,
  transcription_schema_version TEXT NOT NULL DEFAULT '1.0',
  practice_analysis_json TEXT,
  analysis_schema_version TEXT NOT NULL DEFAULT '1.1',
  status TEXT NOT NULL CHECK (status IN ('not_started','transcribing','transcribed','analyzing','completed','failed')),
  error_message TEXT,
  error_stage TEXT CHECK (error_stage IN ('transcription','analysis')),
  run_owner TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  UNIQUE(practice_attempt_id, analysis_schema_version),
  CHECK (status NOT IN ('transcribed','analyzing','completed') OR (recall_transcript_raw IS NOT NULL AND length(trim(recall_transcript_raw)) > 0)),
  CHECK (status != 'completed' OR (practice_analysis_json IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE TRIGGER IF NOT EXISTS recall_analysis_provenance_insert
BEFORE INSERT ON practice_attempt_analyses
WHEN NOT EXISTS (
  SELECT 1 FROM practice_attempts a JOIN practice_sessions s ON s.id = a.session_id
  WHERE a.id = NEW.practice_attempt_id AND a.answer_version_id = NEW.answer_version_id
    AND s.type = 'speaking' AND s.status = 'completed' AND a.audio_asset_id IS NOT NULL
)
BEGIN SELECT RAISE(ABORT, 'Recall analysis requires its accepted speaking attempt and original answer'); END;
CREATE TRIGGER IF NOT EXISTS recall_analysis_immutable_evidence
BEFORE UPDATE ON practice_attempt_analyses
WHEN NEW.practice_attempt_id != OLD.practice_attempt_id
  OR NEW.answer_version_id != OLD.answer_version_id
  OR NEW.analysis_schema_version != OLD.analysis_schema_version
  OR (OLD.recall_transcript_raw IS NOT NULL AND NEW.recall_transcript_raw IS NOT OLD.recall_transcript_raw)
  OR (OLD.status = 'completed' AND (NEW.status != 'completed' OR NEW.practice_analysis_json IS NOT OLD.practice_analysis_json))
BEGIN SELECT RAISE(ABORT, 'Recall analysis evidence is immutable'); END;
`;
