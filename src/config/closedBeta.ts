/** Public program terms. This is separate from the service AI-processing disclosure. */
export const BETA_TERMS_VERSION = '1';
export const BETA_FEEDBACK_LIMIT = 50;
export const BETA_PARTICIPATION_NOTICE = [
  '이번 비공개 베타에서는 AI 피드백을 총 50회 무료로 이용할 수 있어요. 매월 초기화되는 한도가 아닙니다.',
  'AI 피드백 제공과 중복 요청 방지, 한도·보안 관리를 위해 제출 식별자와 처리 결과를 제한된 기간 동안 처리합니다.',
  'VERORY 품질 개선을 위한 질문·전사·피드백·평가 보관은 별도 선택 사항이며 설정에서 언제든 변경할 수 있습니다.',
  '품질 개선을 허용하지 않아도 베타 AI 기능을 사용할 수 있습니다. 녹음 원본은 별도 음성 동의 여부와 관계없이 이번 버전에서 중앙 업로드하지 않습니다.',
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
