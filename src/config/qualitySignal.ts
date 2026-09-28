export const QUALITY_SIGNAL_REASONS = {
  misunderstood: '내 말을 잘못 이해했어요',
  invented_facts: '사실과 다른 내용이 생겼어요',
  transcription_error: '전사가 잘못됐어요',
  unnatural_expression: '표현이 어색해요',
  too_textbook_or_difficult: '너무 교과서적이거나 어려워요',
  missed_issue: '중요한 문제를 못 짚었어요',
  disliked_practice_script: '추천 대본이 마음에 안 들어요',
  other: '기타',
} as const;

export type QualitySignalReason = keyof typeof QUALITY_SIGNAL_REASONS;

export interface QualityConsentState {
  user_id: string;
  text_allowed: number;
  audio_allowed: number;
  first_prompt_state: 'pending' | 'dismissed' | 'allowed';
  updated_at: string;
}

export interface QualitySignalState {
  submitted_answer_id: string;
  helpful: number;
  reason_code: QualitySignalReason | null;
  created_at: string;
  updated_at: string;
}
