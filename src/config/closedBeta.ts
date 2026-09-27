/** Public program terms. This is separate from the service AI-processing disclosure. */
export const BETA_TERMS_VERSION = '1';
export const BETA_FEEDBACK_LIMIT = 50;
export const BETA_PARTICIPATION_NOTICE = [
  '이번 비공개 베타에서는 AI 피드백을 총 50회 무료로 이용할 수 있어요. 매월 초기화되는 한도가 아닙니다.',
  '참여하면 질문, 말한 내용을 글로 옮긴 텍스트, 생성된 대본·피드백·표현, 도움됐어요/아쉬워요 반응과 읽기·말하기 횟수를 향후 모델·프롬프트 비교 평가에 사용합니다.',
  '녹음 원본과 연습 음성은 평가 데이터에 포함하지 않습니다. 텍스트에는 이름이나 개인적인 이야기가 포함될 수 있어요. 완전히 익명인 데이터라고 보장하지 않습니다.',
  '평가 데이터 제공 동의는 이번 무료 베타의 참여 조건입니다. 기본 보관 기간은 180일이며, 설정에서 참여를 철회하면 베타 AI 이용과 수집이 중단되고 관련 평가 데이터가 삭제됩니다. 기기의 노트·녹음·연습 기록은 그대로 남습니다.',
].join('\n\n');
export const NEGATIVE_REASONS = {
  misunderstood: '내 말을 잘못 이해함', unnatural: '영어가 부자연스러움', too_difficult: '너무 어려움',
  missed_issue: '중요한 문제를 안 짚음', invented_facts: '사실을 지어냄', other: '기타',
} as const;
export type NegativeReason = keyof typeof NEGATIVE_REASONS;
export interface BetaParticipationStatus {
  status: 'active' | 'withdrawn' | 'consent_required'; terms_version: string | null;
  current_terms_version: string; accepted_at: string | null; withdrawn_at: string | null;
  quota_limit: number; used: number; remaining: number;
}
