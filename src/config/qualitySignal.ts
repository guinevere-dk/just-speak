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
  remote_status?: 'confirmed'|'unconfirmed'|'local_only';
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

/** Local preference is not proof of a server-side grant or erasure. */
export function qualityConsentStatusCopy(state:QualityConsentState){
 if(state.remote_status==='local_only')return '선택은 이 기기에만 저장돼요. 이 계정의 서버 품질 수집은 제공하지 않아요.';
 if(state.remote_status==='confirmed')return state.text_allowed?'선택을 서버에 반영했어요.':'서버가 철회 요청을 처리했어요.';
 return state.text_allowed?'이 기기에 선택을 저장했어요. 서버 반영은 확인하지 못했어요.':'이 기기의 수집은 허용 안 함 상태예요. 서버 철회·삭제 여부는 아직 미확인이에요.';
}
