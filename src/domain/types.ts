export interface LocalProfile {
  id: string;
  display_name: string;
  created_at: string;
  last_active_at: string;
}

/** Internal authoring archetypes, not an official OPIc taxonomy. Existing values stay stable. */
export const TASK_TYPES = ['description', 'routine', 'experience', 'comparison', 'problem_solution',
  'change_over_time', 'preference_reason', 'roleplay', 'opinion'] as const;
export type TaskType = typeof TASK_TYPES[number];

/** Reusable answer intent. `topic` is a broad label, never a reuse key. */
export interface QuestionFamily {
  id: string;
  title_ko: string;
  topic: string;
  task_type: TaskType;
  version: number;
}

/** Alternate wording of its Family's answer intent; preserve historical IDs. */
export interface QuestionVariant {
  id: string;
  family_id: string;
  prompt_en: string;
  meaning_ko: string;
  variant_version: number;
  source_type: 'original_development_fixture' | 'original_app_authored';
  /** Pilot editorial review is not official certification or independent human review. */
  review_status: 'development_only' | 'pilot_reviewed';
  production_eligible: number; // 0 | 1
}

export interface UserQuestionNote {
  id: string;
  user_id: string;
  family_id: string;
  created_at: string;
  updated_at: string;
}

export type StoryInputType = 'text' | 'audio' | 'both';

export interface InitialStory {
  id: string;
  note_id: string;
  question_variant_id: string;
  prompt_snapshot: string;
  variant_version: number;
  input_type: StoryInputType;
  story_text: string | null;
  audio_asset_id: string | null;
  created_at: string;
}

export type AnswerSourceType = 'user_written' | 'development_fixture' | 'ai_generated';
export type AnswerStyle = 'simple' | 'rich';

export interface AnswerVersion {
  practice_goal?: import('./practiceGoal').PracticeGoal | null;
  id: string;
  note_id: string;
  content: string;
  version_number: number;
  source_type: AnswerSourceType;
  style: AnswerStyle;
  created_at: string;
}

export interface NoteCurrentAnswer {
  note_id: string;
  answer_version_id: string;
  updated_at: string;
}

export type SessionType = 'reading' | 'speaking';
export type SessionStatus = 'in_progress' | 'paused' | 'completed';

export interface PracticeSession {
  id: string;
  note_id: string;
  answer_version_id: string;
  type: SessionType;
  target_count: number;
  status: SessionStatus;
  created_at: string;
  updated_at: string;
}

export type HelpLevel = 'full' | 'keywords' | 'hidden';

export interface PracticeAttempt {
  id: string;
  session_id: string;
  round_number: number;
  completion_id: string;
  idempotency_key: string;
  question_variant_id: string;
  prompt_snapshot: string;
  variant_version: number;
  answer_version_id: string;
  audio_asset_id: string | null;
  help_level: HelpLevel;
  script_opened: number; // 0 | 1
  self_confirmed: number; // 0 | 1
  completed_at: string;
}

export type AudioCategory = 'initial_story' | 'practice_speaking';
export type AudioState = 'recorded' | 'verified' | 'missing';

export interface AudioAsset {
  id: string;
  file_uri: string;
  relative_path: string;
  duration_ms: number | null;
  file_size_bytes: number;
  mime_type: string;
  category: AudioCategory;
  state: AudioState;
  created_at: string;
}

export interface PracticeSummary {
  total_practice_count: number;
  reading_count: number;
  speaking_count: number;
  last_practice_date: string | null;
}

export interface QuestionLearningRecord {
  id: string;
  note_id: string;
  question_variant_id: string;
  audio_asset_id: string | null;
  answer_version_id: string | null;
  practice_session_id: string | null;
  practice_attempt_id: string | null;
  transcript_raw: string;
  answer_generation_json: string;
  practice_analysis_json: string;
  created_at: string;
  completed_at: string;
}

export interface VersionedJsonBlob {
  schema_version?: string;
  [key: string]: any;
}

export type AttemptAnalysisStatus =
  | 'not_started'
  | 'transcribing'
  | 'transcribed'
  | 'analyzing'
  | 'completed'
  | 'failed';

export interface PracticeAttemptAnalysis {
  id: string;
  practice_attempt_id: string;
  answer_version_id: string;
  recall_transcript_raw: string | null;
  transcription_schema_version: string;
  practice_analysis_json: string | null;
  analysis_schema_version: string;
  status: AttemptAnalysisStatus;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
  updated_at: string;
  error_stage: 'transcription' | 'analysis' | null;
  run_owner: string | null;
}

export function parseVersionedJson<T extends VersionedJsonBlob = VersionedJsonBlob>(
  rawJson: string | null | undefined
): { version: string; data: T | null } {
  if (!rawJson) return { version: 'unknown', data: null };
  try {
    const parsed = JSON.parse(rawJson);
    const version = typeof parsed?.schema_version === 'string' ? parsed.schema_version : '1.0';
    return { version, data: parsed as T };
  } catch {
    return { version: 'invalid', data: null };
  }
}
