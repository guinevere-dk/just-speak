/**
 * modelRegistry.v1.ts
 * P1B 벤치마크 대상 AI 모델 레지스트리 및 단계별 실험 구성 (v1.2 Compliance & Cost Patch)
 * 
 * 제품 불변 규칙:
 * - 제품 연령 요구사항: PRODUCT_SUPPORTS_USERS_UNDER_18 = true (만 19세 미만 청소년 포함 지원).
 * - 모델 및 가격 후보는 2026-09-18 snapshot 기준 공식 provider documentation을 근거로 기록한다.
 * - 공급사 정책상 미성년자 지원 불가(Google) 모델은 상용 프로덕션 후보(production runnable)에서 엄격히 제외하며 RESEARCH_ONLY로만 등록한다.
 * - 퇴역(RETIRED) 모델은 실행 대상(runnable candidate)에 절대 포함될 수 없다.
 * - ASR 후보와 GEN 후보는 독립적으로 등록/선정되며 동일 공급사일 필요가 없다.
 * - 전용 STT(TRANSCRIPTION_DEDICATED)와 일반 오디오 이해(AUDIO_UNDERSTANDING_EXPLORATORY)를 구분한다.
 * - 실제 inference API 호출 전에는 비용이 발생하지 않는다 ($0.00 유지).
 */

/**
 * 제품 정책 하드 제약: 만 19세 미만 청소년 사용자 지원 여부
 */
export const PRODUCT_SUPPORTS_USERS_UNDER_18 = true;

export type ModelProvider = 'google' | 'openai' | 'anthropic' | 'on_device' | 'deepseek' | 'mistral' | 'groq' | 'alibaba';
export type ModelCapability = 
  | 'TRANSCRIPTION_DEDICATED'
  | 'AUDIO_UNDERSTANDING_EXPLORATORY'
  | 'GEN'
  | 'DECISION_MODEL';

export type ModelLifecycleStatus = 'ACTIVE' | 'EXPERIMENTAL' | 'RETIRED';

export type ProductEligibility = 
  | 'ELIGIBLE'
  | 'ELIGIBLE_WITH_REQUIREMENTS'
  | 'RESEARCH_ONLY'
  | 'INELIGIBLE';

export interface ModelPricingSnapshot {
  readonly per_minute_usd?: number;
  readonly input_per_million_tokens_usd?: number;
  readonly output_per_million_tokens_usd?: number;
  readonly free_tier_available: boolean;
  readonly notes: string;
}

export interface ModelReasoningConfig {
  readonly reasoning_mode?: string;
  readonly thinking_level?: string;
  readonly default_or_explicit?: 'default' | 'explicit';
  readonly max_output_tokens?: number;
  readonly structured_output_supported: boolean;
}

export interface CandidateModelInfo {
  readonly provider: ModelProvider;
  readonly model_id: string;
  readonly display_name: string;
  readonly capability: ModelCapability;
  readonly lifecycle_status: ModelLifecycleStatus;
  readonly product_eligibility: ProductEligibility;
  readonly minor_access_policy: string;
  readonly terms_checked_at: string; // ISO Date: '2026-09-18'
  readonly terms_url: string;
  readonly eligibility_notes: string;
  readonly checked_at: string; // ISO Date: '2026-09-18'
  readonly pricing_snapshot_date: string; // '2026-09-18'
  readonly documentation_url: string;
  readonly pricing_url: string;
  readonly pricing_basis: 'per_minute' | 'per_1m_tokens' | 'on_device_free';
  readonly pricing: ModelPricingSnapshot;
  readonly reasoning_config?: ModelReasoningConfig;
  readonly role_in_benchmark: 
    | 'PRIMARY_CANDIDATE' 
    | 'LOW_COST_BASELINE' 
    | 'FRONTIER_BASELINE' 
    | 'OPTIONAL_EXPLORATORY' 
    | 'DEVICE_BASELINE'
    | 'REFERENCE_TIER'
    | 'RETIRED_ARCHIVE';
  readonly notes: string;
}

export const BENCHMARK_MODEL_REGISTRY_V1: CandidateModelInfo[] = [
  // ==========================================
  // 1. ASR Candidates (음성 인식)
  // ==========================================
  {
    provider: 'openai',
    model_id: 'gpt-transcribe',
    display_name: 'OpenAI GPT Transcribe',
    capability: 'TRANSCRIPTION_DEDICATED',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'ELIGIBLE_WITH_REQUIREMENTS',
    minor_access_policy: 'OpenAI terms permit users 13-18 with parental/guardian consent, adhering to Under-18 API safety and child protection guidance.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://openai.com/policies/terms-of-use',
    eligibility_notes: '미성년자 사용 가능하나 보호자 동의 확인 및 Under-18 API 운영 가이드라인 준수가 필요함.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://platform.openai.com/docs/models',
    pricing_url: 'https://openai.com/api/pricing',
    pricing_basis: 'per_minute',
    pricing: {
      per_minute_usd: 0.0045,
      free_tier_available: false,
      notes: 'OpenAI 공식 권장 표준 파일 전사 모델. 분당 $0.0045. API 데이터는 기본적으로 모델 학습에 사용되지 않음 (30일 남용 모니터링 후 삭제).',
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'OpenAI 최신 고정확도 전용 파일 전사 엔드포인트. 상용 프로덕션 ASR 1순위 후보.',
  },
  {
    provider: 'openai',
    model_id: 'gpt-4o-mini-transcribe',
    display_name: 'OpenAI GPT-4o-mini Transcribe',
    capability: 'TRANSCRIPTION_DEDICATED',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'ELIGIBLE_WITH_REQUIREMENTS',
    minor_access_policy: 'OpenAI terms permit users 13-18 with parental/guardian consent, adhering to Under-18 API safety and child protection guidance.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://openai.com/policies/terms-of-use',
    eligibility_notes: '미성년자 지원 가능하나 보호자 동의 확인 및 운영상 안전 장치 준수 필요.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://platform.openai.com/docs/models',
    pricing_url: 'https://openai.com/api/pricing',
    pricing_basis: 'per_minute',
    pricing: {
      per_minute_usd: 0.003,
      free_tier_available: false,
      notes: '초저비용 경량 전사. 분당 $0.0030. API 데이터 모델 학습 제외.',
    },
    role_in_benchmark: 'LOW_COST_BASELINE',
    notes: '비용 최적화 저비용 전용 전사 베이스라인. 상용 프로덕션 ASR 저비용 후보.',
  },
  {
    provider: 'on_device',
    model_id: 'android-speech-recognizer',
    display_name: 'Android On-Device SpeechRecognizer',
    capability: 'TRANSCRIPTION_DEDICATED',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'ELIGIBLE',
    minor_access_policy: 'Local on-device processing only, no cloud network transmission, no age restrictions.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://developer.android.com/reference/android/speech/SpeechRecognizer',
    eligibility_notes: '기기 로컬 처리로 외부 데이터 전송이 없으며 연령 제한 제약 없음. 단, createOnDeviceSpeechRecognizer 계약 준수 필수.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://developer.android.com/reference/android/speech/SpeechRecognizer',
    pricing_url: 'https://developer.android.com/reference/android/speech/SpeechRecognizer',
    pricing_basis: 'on_device_free',
    pricing: {
      per_minute_usd: 0.0,
      free_tier_available: true,
      notes: '온디바이스 로컬 처리 (외부 API 비용 $0).',
    },
    role_in_benchmark: 'DEVICE_BASELINE',
    notes: '로컬 무과금 베이스라인. SpeechRecognizer.isOnDeviceRecognitionAvailable(context) == true 및 SpeechRecognizer.createOnDeviceSpeechRecognizer(context) 계약 필수.',
  },
  {
    provider: 'google',
    model_id: 'gemini-3.5-transcribe',
    display_name: 'Google Gemini 3.5 Transcribe (Research Only)',
    capability: 'TRANSCRIPTION_DEDICATED',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'Google Generative AI standard terms prohibit applications targeted at or likely accessed by users under 18 years of age.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://ai.google.dev/terms',
    eligibility_notes: '제품의 만 19세 미만 지원 요구사항(PRODUCT_SUPPORTS_USERS_UNDER_18 = true)과 충돌하여 상용 프로덕션 후보에서 제외됨. 단순 연구/비교 목적으로만 레지스트리에 보존.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://ai.google.dev/gemini-api/docs/models/gemini-3.5-transcribe',
    pricing_url: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-35-transcribe',
    pricing_basis: 'per_minute',
    pricing: {
      per_minute_usd: 0.005, // Blended rate: $2.00/1M audio input tokens (~$0.003/min) + $12.00/1M text output tokens (~$0.002/min)
      input_per_million_tokens_usd: 2.00,
      output_per_million_tokens_usd: 12.00,
      free_tier_available: true,
      notes: 'Paid tier에서는 prompt/response를 모델 개선 학습에 사용하지 않으나 남용 모니터링을 위해 제한적 로깅 가능 (자동 ZDR 보장과 동일하지 않음). Unpaid tier는 학습/인간검수 가능하므로 개인 음성 전송 절대 금지.',
    },
    role_in_benchmark: 'OPTIONAL_EXPLORATORY',
    notes: 'Google 전용 음성 전사 모델. 정책 제약으로 인해 상용 후보 제외, 연구 전용.',
  },
  {
    provider: 'google',
    model_id: 'gemini-3.8-flash',
    display_name: 'Google Gemini 3.8 Flash (Direct Audio Understanding - Research Only)',
    capability: 'AUDIO_UNDERSTANDING_EXPLORATORY',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'Google Generative AI standard terms prohibit use by users under 18.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://ai.google.dev/terms',
    eligibility_notes: '미성년자 지원 제약 및 탐색적 오디오 이해 모드로 인해 상용 프로덕션 후보에서 제외.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash',
    pricing_url: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-38-flash',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.75, // Standard promotional pricing through Dec 31, 2026
      output_per_million_tokens_usd: 3.75,
      free_tier_available: true,
      notes: '전용 ASR이 아닌 멀티모달 오디오 토큰 직접 입력 (초당 약 25 토큰). Paid Services는 모델 학습에 사용되지 않으나 abuse monitoring 로깅 가능.',
    },
    role_in_benchmark: 'OPTIONAL_EXPLORATORY',
    notes: '탐색적 후보: 일반 멀티모달 오디오 이해 모드. 전용 STT 기능 미지원 및 정책 제약으로 연구용 분류.',
  },

  // ==========================================
  // 2. GEN Candidates (대본 생성 및 코칭 분석)
  // ==========================================
  {
    provider: 'openai',
    model_id: 'gpt-5.6-luna',
    display_name: 'OpenAI GPT-5.6 Luna',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'ELIGIBLE_WITH_REQUIREMENTS',
    minor_access_policy: 'OpenAI terms permit users 13-18 with parental/guardian consent, adhering to Under-18 API safety and child protection guidance.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://openai.com/policies/terms-of-use',
    eligibility_notes: '미성년자 사용 가능하나 보호자 동의 확인 및 Under-18 API 운영 가이드라인 준수 필수.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://platform.openai.com/docs/models',
    pricing_url: 'https://openai.com/api/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.20,
      output_per_million_tokens_usd: 1.20,
      free_tier_available: false,
      notes: 'OpenAI 최신 초경량 고효율 모델: 입력 $0.20/1M, 출력 $1.20/1M. API 데이터 모델 학습 제외.',
    },
    reasoning_config: {
      reasoning_mode: 'minimal',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'OpenAI 진영 최저비용 1순위 상용 프로덕션 후보.',
  },
  {
    provider: 'openai',
    model_id: 'gpt-5.6-sol',
    display_name: 'OpenAI GPT-5.6 Sol',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'ELIGIBLE_WITH_REQUIREMENTS',
    minor_access_policy: 'OpenAI terms permit users 13-18 with parental/guardian consent, adhering to Under-18 API safety and child protection guidance.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://openai.com/policies/terms-of-use',
    eligibility_notes: '미성년자 사용 가능하나 보호자 동의 확인 및 Under-18 API 가이드라인 준수 필수.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://platform.openai.com/docs/models',
    pricing_url: 'https://openai.com/api/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 4.00,
      output_per_million_tokens_usd: 20.00,
      free_tier_available: false,
      notes: 'OpenAI 플래그십 모델: 입력 $4.00/1M, 출력 $20.00/1M (2026년 11월 21일까지 프로모션 요율 확인).',
    },
    reasoning_config: {
      reasoning_mode: 'reasoning',
      thinking_level: 'medium',
      default_or_explicit: 'explicit',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'FRONTIER_BASELINE',
    notes: 'OpenAI 진영 최고 성능 비교용 프론티어 플래그십.',
  },
  {
    provider: 'anthropic',
    model_id: 'claude-haiku-4-5-20251001',
    display_name: 'Anthropic Claude Haiku 4.5',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'ELIGIBLE_WITH_REQUIREMENTS',
    minor_access_policy: 'Anthropic commercial terms require age assurance, parental consent for minors where applicable, safety guardrails, and compliance with child privacy laws.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://www.anthropic.com/legal/commercial-terms',
    eligibility_notes: '미성년자 지원 가능하나 연령 확인(age assurance), 콘텐츠 모니터링, 아동 개인정보 보호 규정 준수 필요.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://docs.anthropic.com/en/docs/models-overview',
    pricing_url: 'https://www.anthropic.com/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 1.00,
      output_per_million_tokens_usd: 5.00,
      free_tier_available: false,
      notes: 'Anthropic 현행 고속 경량 모델: 입력 $1.00/1M, 출력 $5.00/1M. 상용 고객 입력/출력 모델 학습 미사용.',
    },
    reasoning_config: {
      reasoning_mode: 'standard',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'Anthropic 진영 고속/비용효율 상용 프로덕션 후보.',
  },
  {
    provider: 'anthropic',
    model_id: 'claude-sonnet-5',
    display_name: 'Anthropic Claude Sonnet 5',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'ELIGIBLE_WITH_REQUIREMENTS',
    minor_access_policy: 'Anthropic commercial terms require age assurance, parental consent for minors where applicable, safety guardrails, and compliance with child privacy laws.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://www.anthropic.com/legal/commercial-terms',
    eligibility_notes: '미성년자 사용 가능하나 연령 확인 및 아동 보호 요구조건 충족 필요.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://docs.anthropic.com/en/docs/models-overview',
    pricing_url: 'https://www.anthropic.com/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 2.00,
      output_per_million_tokens_usd: 10.00,
      free_tier_available: false,
      notes: 'Anthropic 현행 주력 모델: 2026-08-10 공식 업데이트로 영구 표준 단가 입력 $2.00/1M, 출력 $10.00/1M 확정 적용 ($3/$15 복귀 아님). 상용 API 입력/출력 모델 학습 미사용.',
    },
    reasoning_config: {
      reasoning_mode: 'standard',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'FRONTIER_BASELINE',
    notes: 'Anthropic 주력 모델. 2026-08-10 공식 업데이트 기준 영구 단가 $2.00/$10.00 확정.',
  },
  // ==========================================
  // DeepSeek Candidates (Research Only, 2026-09-19 Snapshot)
  // ==========================================
  {
    provider: 'deepseek',
    model_id: 'deepseek-flash',
    display_name: 'DeepSeek V4.1 Flash',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'DeepSeek terms and data privacy evaluation pending for under 18 users (Under-18 API safety and child protection guidance).',
    terms_checked_at: '2026-09-19',
    terms_url: 'https://www.deepseek.com/terms',
    eligibility_notes: '만 19세 미만 지원 및 상용 라이선스/데이터 처리 검토 전까지 연구/비교 목적으로만 제한 (RESEARCH_ONLY). 비식별 텍스트 전용.',
    checked_at: '2026-09-19',
    pricing_snapshot_date: '2026-09-19',
    documentation_url: 'https://api-docs.deepseek.com',
    pricing_url: 'https://api-docs.deepseek.com/quick_start/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.30,
      output_per_million_tokens_usd: 1.20,
      free_tier_available: false,
      notes: 'DeepSeek V4.1 Flash (2026-09-19 공식 가격 스냅샷): Peak 시간대(Mon-Fri 01:00-04:00, 06:00-10:00 UTC / KST 10:00-13:00, 15:00-19:00) Cache Hit $0.006/1M, Cache Miss $0.30/1M, Output $1.20/1M. Off-Peak(그 외 전체 시간) Cache Hit $0.003/1M, Cache Miss $0.15/1M, Output $0.60/1M. 벤치마크 예약액 산정: Peak Cache Miss 입력 $0.30/1M, Peak 출력 $1.20/1M. Responses API 지원.',
    },
    reasoning_config: {
      reasoning_mode: 'standard',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'LOW_COST_BASELINE',
    notes: 'DeepSeek 초저비용 고속 텍스트 모델. 연구/비교 목적 전용 (RESEARCH_ONLY).',
  },
  {
    provider: 'deepseek',
    model_id: 'deepseek-v4-pro',
    display_name: 'DeepSeek V4 Pro',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'DeepSeek terms and data privacy evaluation pending for under 18 users (Under-18 API safety and child protection guidance).',
    terms_checked_at: '2026-09-19',
    terms_url: 'https://www.deepseek.com/terms',
    eligibility_notes: '만 19세 미만 지원 및 상용 라이선스/데이터 처리 검토 전까지 연구/비교 목적으로만 제한 (RESEARCH_ONLY). 비식별 텍스트 전용.',
    checked_at: '2026-09-19',
    pricing_snapshot_date: '2026-09-19',
    documentation_url: 'https://api-docs.deepseek.com',
    pricing_url: 'https://api-docs.deepseek.com/quick_start/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 1.32,
      output_per_million_tokens_usd: 3.96,
      free_tier_available: false,
      notes: 'DeepSeek V4 Pro (2026-09-19 공식 가격 스냅샷): Peak 시간대(Mon-Fri 01:00-04:00, 06:00-10:00 UTC / KST 10:00-13:00, 15:00-19:00) Cache Hit $0.044/1M, Cache Miss $1.32/1M, Output $3.96/1M. Off-Peak(그 외 전체 시간) Cache Hit $0.022/1M, Cache Miss $0.66/1M, Output $1.98/1M. 벤치마크 예약액 산정: Peak Cache Miss 입력 $1.32/1M, Peak 출력 $3.96/1M. Responses API 지원.',
    },
    reasoning_config: {
      reasoning_mode: 'standard',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'FRONTIER_BASELINE',
    notes: 'DeepSeek 주력 플래그십 모델. 연구/비교 목적 전용 (RESEARCH_ONLY).',
  },
  // ==========================================
  // Cost Challenger Candidates (Research Only, 2026-09-19 Snapshot)
  // ==========================================
  {
    provider: 'mistral',
    model_id: 'mistral-small-2603',
    display_name: 'Mistral Small (mistral-small-2603)',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'Mistral AI commercial terms and data privacy evaluation pending for under 18 users.',
    terms_checked_at: '2026-09-19',
    terms_url: 'https://mistral.ai/terms',
    eligibility_notes: '만 19세 미만 지원 및 상용 데이터 처리 검토 전까지 연구/비교 목적으로만 제한 (RESEARCH_ONLY). 비식별 텍스트 전용.',
    checked_at: '2026-09-19',
    pricing_snapshot_date: '2026-09-19',
    documentation_url: 'https://docs.mistral.ai/models',
    pricing_url: 'https://mistral.ai/technology/#pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.15,
      output_per_million_tokens_usd: 0.60,
      free_tier_available: false,
      notes: 'Mistral Small 2603 공식 단가: 입력 $0.15/1M, 출력 $0.60/1M. reasoning_effort=none 지원.',
    },
    reasoning_config: {
      reasoning_mode: 'none',
      default_or_explicit: 'explicit',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'LOW_COST_BASELINE',
    notes: 'Mistral 경량 모델. 연구/비교 목적 전용 (RESEARCH_ONLY).',
  },
  {
    provider: 'groq',
    model_id: 'openai/gpt-oss-20b',
    display_name: 'Groq GPT-OSS 20B',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'Groq commercial terms and child privacy evaluation pending for under 18 users.',
    terms_checked_at: '2026-09-19',
    terms_url: 'https://groq.com/terms-of-use',
    eligibility_notes: 'Groq 호스팅 오픈소스 모델 (Provider attribution = GROQ, NOT OpenAI). 연구/비교 목적으로만 제한 (RESEARCH_ONLY).',
    checked_at: '2026-09-19',
    pricing_snapshot_date: '2026-09-19',
    documentation_url: 'https://console.groq.com/docs/models',
    pricing_url: 'https://groq.com/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.075,
      output_per_million_tokens_usd: 0.30,
      free_tier_available: false,
      notes: 'Groq GPT-OSS 20B 공식 단가: 입력 $0.075/1M, 출력 $0.30/1M. Groq 공식 structured output strict mode 지원.',
    },
    reasoning_config: {
      reasoning_mode: 'none',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'LOW_COST_BASELINE',
    notes: 'Groq 호스팅 초저비용 모델. 연구/비교 목적 전용 (RESEARCH_ONLY). Provider attribution은 GROQ.',
  },
  {
    provider: 'groq',
    model_id: 'openai/gpt-oss-120b',
    display_name: 'Groq GPT-OSS 120B',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'Groq commercial terms and child privacy evaluation pending for under 18 users.',
    terms_checked_at: '2026-09-19',
    terms_url: 'https://groq.com/terms-of-use',
    eligibility_notes: 'Groq 호스팅 오픈소스 고성능 모델 (Provider attribution = GROQ, NOT OpenAI). 연구/비교 목적으로만 제한 (RESEARCH_ONLY).',
    checked_at: '2026-09-19',
    pricing_snapshot_date: '2026-09-19',
    documentation_url: 'https://console.groq.com/docs/models',
    pricing_url: 'https://groq.com/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.15,
      output_per_million_tokens_usd: 0.60,
      free_tier_available: false,
      notes: 'Groq GPT-OSS 120B 공식 단가: 입력 $0.15/1M, 출력 $0.60/1M. Groq 공식 structured output strict mode 지원.',
    },
    reasoning_config: {
      reasoning_mode: 'none',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'Groq 호스팅 중대형 고성능 모델. 연구/비교 목적 전용 (RESEARCH_ONLY). Provider attribution은 GROQ.',
  },
  {
    provider: 'alibaba',
    model_id: 'qwen3.7-plus',
    display_name: 'Alibaba Qwen 3.7 Plus',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'Alibaba Cloud DashScope international terms and child data privacy review pending for under 18 users.',
    terms_checked_at: '2026-09-19',
    terms_url: 'https://www.alibabacloud.com/help/en/legal/agreements/alibaba-cloud-international-website-terms-of-service',
    eligibility_notes: 'Alibaba Cloud DashScope International Singapore region. 연구/비교 목적으로만 제한 (RESEARCH_ONLY).',
    checked_at: '2026-09-19',
    pricing_snapshot_date: '2026-09-19',
    documentation_url: 'https://www.alibabacloud.com/help/en/model-studio/developer-reference/what-is-qwen',
    pricing_url: 'https://www.alibabacloud.com/help/en/model-studio/getting-started/billing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.40,
      output_per_million_tokens_usd: 1.60,
      free_tier_available: false,
      notes: 'Qwen 3.7 Plus 0-256K 공식 리스트 단가: 입력 $0.40/1M, 출력 $1.60/1M (프로모션 무관 리스트가 기준). DashScope International Singapore endpoint. non-thinking 모드 지원.',
    },
    reasoning_config: {
      reasoning_mode: 'non-thinking',
      default_or_explicit: 'explicit',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'Alibaba Qwen 3.7 Plus 플래그십 플러스 모델. 싱가포르/국제 연구 엔드포인트 전용 (RESEARCH_ONLY).',
  },
  {
    provider: 'google',
    model_id: 'gemini-3.8-flash',
    display_name: 'Google Gemini 3.8 Flash (Research Only)',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'Google Generative AI standard terms prohibit applications targeted at or likely accessed by users under 18 years of age.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://ai.google.dev/terms',
    eligibility_notes: '제품의 만 19세 미만 지원 원칙(PRODUCT_SUPPORTS_USERS_UNDER_18 = true)에 따라 상용 프로덕션 후보에서 제외. 단순 연구/비교 목적으로만 레지스트리에 보존.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash',
    pricing_url: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-38-flash',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.75,
      output_per_million_tokens_usd: 3.75,
      free_tier_available: true,
      notes: '표준 유료 티어: 입력 $0.75/1M, 출력 $3.75/1M (2026년 12월 31일까지 프로모션 적용). Paid Tier는 모델 개선 학습 미사용이나 abuse monitoring 목적 로깅 가능 (자동 ZDR 보장과 동일하지 않음). Unpaid Tier는 모델 학습/인간 검수 가능하므로 개인 데이터 전송 절대 금지.',
    },
    reasoning_config: {
      reasoning_mode: 'thinking',
      thinking_level: 'low_or_default',
      default_or_explicit: 'explicit',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'Google 고지능 Flash 모델. 미성년자 지원 정책 제약으로 상용 후보 제외, 연구 전용.',
  },
  {
    provider: 'google',
    model_id: 'gemini-3.5-flash-lite',
    display_name: 'Google Gemini 3.5 Flash-Lite (Research Only)',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'RESEARCH_ONLY',
    minor_access_policy: 'Google Generative AI standard terms prohibit applications targeted at or likely accessed by users under 18 years of age.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://ai.google.dev/terms',
    eligibility_notes: '제품의 만 19세 미만 지원 원칙에 따라 상용 프로덕션 후보에서 제외 (연구용).',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite',
    pricing_url: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-35-flash-lite',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.30,
      output_per_million_tokens_usd: 2.50,
      free_tier_available: true,
      notes: '표준 유료 티어: 입력 $0.30/1M, 출력 $2.50/1M. Paid Tier는 학습 미사용이나 abuse monitoring 로깅 가능.',
    },
    reasoning_config: {
      reasoning_mode: 'minimal',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'LOW_COST_BASELINE',
    notes: '초저비용/고속 대본 생성 베이스라인. 미성년자 지원 정책 제약으로 연구 전용.',
  },

  // ==========================================
  // 3. Reference Intermediate Tier (참고용 메타데이터, Screening 미포함)
  // ==========================================
  {
    provider: 'openai',
    model_id: 'gpt-5.6-terra',
    display_name: 'OpenAI GPT-5.6 Terra',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    product_eligibility: 'ELIGIBLE_WITH_REQUIREMENTS',
    minor_access_policy: 'OpenAI terms permit users 13-18 with parental/guardian consent.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://openai.com/policies/terms-of-use',
    eligibility_notes: '중간 밸런스 참고용 메타데이터.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://platform.openai.com/docs/models',
    pricing_url: 'https://openai.com/api/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 2.00,
      output_per_million_tokens_usd: 12.00,
      free_tier_available: false,
      notes: '중간 밸런스 티어: 입력 $2.00/1M, 출력 $12.00/1M.',
    },
    role_in_benchmark: 'REFERENCE_TIER',
    notes: 'Luna와 Sol 사이 중간 티어 참고용 메타데이터. Screening candidate 수 증가 방지를 위해 기본 실험군에서는 제외.',
  },

  // ==========================================
  // 4. Retired Archive (퇴역 모델 아카이브 — 실행 대상 절대 제외)
  // ==========================================
  {
    provider: 'anthropic',
    model_id: 'claude-3-7-sonnet-20250219',
    display_name: 'Anthropic Claude 3.7 Sonnet (Retired)',
    capability: 'GEN',
    lifecycle_status: 'RETIRED',
    product_eligibility: 'INELIGIBLE',
    minor_access_policy: 'Model is retired and inactive.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://docs.anthropic.com/en/docs/models-overview',
    eligibility_notes: '2026년 2월 19일부로 공식 퇴역하여 호출 불가.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://docs.anthropic.com/en/docs/models-overview',
    pricing_url: 'https://www.anthropic.com/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      free_tier_available: false,
      notes: '2026년 2월 19일부로 공식 퇴역(RETIRED). API 호출 시 오류 반환.',
    },
    role_in_benchmark: 'RETIRED_ARCHIVE',
    notes: '2026-02-19 퇴역 완료 모델. 활성 벤치마크 후보군 진입 금지.',
  },
  {
    provider: 'anthropic',
    model_id: 'claude-3-5-haiku-20241022',
    display_name: 'Anthropic Claude 3.5 Haiku (Retired)',
    capability: 'GEN',
    lifecycle_status: 'RETIRED',
    product_eligibility: 'INELIGIBLE',
    minor_access_policy: 'Model is retired and inactive.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://docs.anthropic.com/en/docs/models-overview',
    eligibility_notes: '2026년 2월 19일부로 공식 퇴역하여 호출 불가.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://docs.anthropic.com/en/docs/models-overview',
    pricing_url: 'https://www.anthropic.com/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      free_tier_available: false,
      notes: '2026년 2월 19일부로 공식 퇴역(RETIRED). API 호출 시 오류 반환.',
    },
    role_in_benchmark: 'RETIRED_ARCHIVE',
    notes: '2026-02-19 퇴역 완료 모델. 활성 벤치마크 후보군 진입 금지.',
  },
  {
    provider: 'anthropic',
    model_id: 'claude-3-5-sonnet-20241022',
    display_name: 'Anthropic Claude 3.5 Sonnet (Retired)',
    capability: 'GEN',
    lifecycle_status: 'RETIRED',
    product_eligibility: 'INELIGIBLE',
    minor_access_policy: 'Model is retired and inactive.',
    terms_checked_at: '2026-09-18',
    terms_url: 'https://docs.anthropic.com/en/docs/models-overview',
    eligibility_notes: '공식 퇴역 모델로 호출 불가.',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://docs.anthropic.com/en/docs/models-overview',
    pricing_url: 'https://www.anthropic.com/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      free_tier_available: false,
      notes: '공식 퇴역 모델.',
    },
    role_in_benchmark: 'RETIRED_ARCHIVE',
    notes: '퇴역 완료 모델. 활성 벤치마크 후보군 진입 금지.',
  },
];

// =========================================================================
// 5. Android On-Device SpeechRecognizer Strict Contract
// =========================================================================
export type LocalAsrStatus = 'AVAILABLE' | 'NOT_AVAILABLE' | 'NOT_TESTED';

export interface OnDeviceSpeechRecognizerContract {
  readonly availability_check_method: 'isOnDeviceRecognitionAvailable';
  readonly required_factory_method: 'createOnDeviceSpeechRecognizer';
  readonly forbidden_fallback_method: 'createSpeechRecognizer';
  readonly status_when_unavailable: 'NOT_AVAILABLE';
  readonly disallow_network_fallback_as_local: true;
}

export const ANDROID_ON_DEVICE_ASR_CONTRACT: OnDeviceSpeechRecognizerContract = {
  availability_check_method: 'isOnDeviceRecognitionAvailable',
  required_factory_method: 'createOnDeviceSpeechRecognizer',
  forbidden_fallback_method: 'createSpeechRecognizer',
  status_when_unavailable: 'NOT_AVAILABLE',
  disallow_network_fallback_as_local: true,
};

/**
 * Android On-Device SpeechRecognizer 계약 준수 검증 헬퍼
 */
export function verifyOnDeviceSpeechRecognizerContract(options: {
  isOnDeviceRecognitionAvailable: boolean;
  usedFactoryMethod: string;
}): {
  status: LocalAsrStatus;
  valid_local_run: boolean;
  rejection_reason?: string;
} {
  if (options.usedFactoryMethod !== 'createOnDeviceSpeechRecognizer') {
    return {
      status: 'NOT_AVAILABLE',
      valid_local_run: false,
      rejection_reason: `Generic recognizer factory '${options.usedFactoryMethod}' cannot be counted as a local baseline. Must use 'createOnDeviceSpeechRecognizer'.`,
    };
  }
  if (!options.isOnDeviceRecognitionAvailable) {
    return {
      status: 'NOT_AVAILABLE',
      valid_local_run: false,
      rejection_reason: 'SpeechRecognizer.isOnDeviceRecognitionAvailable returned false. On-device recognition is unavailable on this device.',
    };
  }
  return {
    status: 'AVAILABLE',
    valid_local_run: true,
  };
}

// =========================================================================
// 6. Staged Benchmark Run Matrix Breakdown
// =========================================================================
export interface BenchmarkStageRunMatrix {
  readonly stage_name: string;
  readonly stage_number: 1 | 2 | 3;
  readonly asr_clip_count: number;
  readonly gen_fixture_count: number;
  readonly billable_cloud_asr_calls: number;
  readonly local_asr_runs: number;
  readonly optional_exploratory_asr_calls: number;
  readonly billable_gen_generate_answer_calls: number;
  readonly billable_gen_analyze_practice_calls: number;
  readonly total_billable_external_calls: number;
  readonly total_local_runs: number;
  readonly estimated_envelope_cost_usd: number;
  readonly purpose: string;
}

/**
 * 단계별 실행 매트릭스 정의 (v1.2 Production Eligible Candidates Only)
 * 
 * 산출 근거 (Google Research-Only 모델 기본 매트릭스 제외):
 * - Stage 1 (Smoke):
 *   - ASR: 5 클립
 *     - Cloud ASR 2개 프로덕션 후보 (GPT Transcribe, GPT-4o-mini Transcribe) = 10 calls
 *     - Local ASR 1개 모델 (Android SpeechRecognizer) = max 5 runs (비용 $0, 가용성 검증 필수)
 *   - GEN: 8 픽스처
 *     - 4개 활성 상용 프로덕션 GEN 모델 × 8 픽스처 = 32 calls (Generate Answer)
 *     - 4개 활성 상용 프로덕션 GEN 모델 × 4 연습 시나리오 = 16 calls (Analyze Practice 계약 검증)
 *     - 계: 48 billable GEN calls
 *   - Total Billable: 10 (ASR) + 48 (GEN) = 58 calls
 *   - Total Local Runs: max 5 (가용성 실패 시 0/NOT_AVAILABLE)
 * 
 * - Stage 2 (Screening):
 *   - ASR: 20 클립 (AUDIO_GOLD_CORPUS_V1 전수)
 *     - Cloud ASR 2개 프로덕션 후보 = 40 calls
 *     - Local ASR 1개 모델 = max 20 runs (비용 $0)
 *   - GEN: 32 픽스처 (TEXT_GOLD_CORPUS_V1 전수)
 *     - 4개 활성 상용 프로덕션 GEN 모델 × 32 픽스처 = 128 calls (Generate Answer)
 *     - 4개 활성 상용 프로덕션 GEN 모델 × 8 대표 연습 픽스처 = 32 calls (Analyze Practice)
 *     - 계: 160 billable GEN calls
 *   - Total Billable: 40 (ASR) + 160 (GEN) = 200 calls
 *   - Total Local Runs: max 20
 */
export const BENCHMARK_STAGES_V1: Record<string, BenchmarkStageRunMatrix> = {
  STAGE_1_SMOKE: {
    stage_name: 'Stage 1 — Smoke',
    stage_number: 1,
    asr_clip_count: 5,
    gen_fixture_count: 8,
    billable_cloud_asr_calls: 10,
    local_asr_runs: 5,
    optional_exploratory_asr_calls: 0,
    billable_gen_generate_answer_calls: 32,
    billable_gen_analyze_practice_calls: 16,
    total_billable_external_calls: 58, // 10 cloud ASR + 32 gen answer + 16 analyze practice
    total_local_runs: 5,
    estimated_envelope_cost_usd: 0.59,
    purpose: 'SDK/API 연결, JSON 스키마 유효성, 미성년자 지원 적격 모델 계약 준수 사전 점검 (최소 비용 검증)',
  },
  STAGE_2_SCREENING: {
    stage_name: 'Stage 2 — Screening',
    stage_number: 2,
    asr_clip_count: 20,
    gen_fixture_count: 32,
    billable_cloud_asr_calls: 40,
    local_asr_runs: 20,
    optional_exploratory_asr_calls: 0,
    billable_gen_generate_answer_calls: 128,
    billable_gen_analyze_practice_calls: 32,
    total_billable_external_calls: 200, // 40 cloud ASR + 128 gen answer + 32 analyze practice
    total_local_runs: 20,
    estimated_envelope_cost_usd: 2.01,
    purpose: 'AUDIO_GOLD_CORPUS_V1 20개 및 TEXT_GOLD_CORPUS_V1 32개 전수 평가로 적격 후보 Shortlist 압축',
  },
  STAGE_3_CONFIRMATION: {
    stage_name: 'Stage 3 — Confirmation',
    stage_number: 3,
    asr_clip_count: 20,
    gen_fixture_count: 60,
    billable_cloud_asr_calls: 40, // 최종 2개 shortlisted ASR 모델
    local_asr_runs: 20,
    optional_exploratory_asr_calls: 0,
    billable_gen_generate_answer_calls: 240, // 최종 2개 shortlisted GEN 모델 × 60 케이스 × 2개 스타일(simple/rich)
    billable_gen_analyze_practice_calls: 60,
    total_billable_external_calls: 340,
    total_local_runs: 20,
    estimated_envelope_cost_usd: 2.50,
    purpose: 'Screening 통과 최종 shortlist 대상 확장 60건 평가 및 simple/rich 스타일 최종 실증 및 E2E 결합 검증',
  },
};

// =========================================================================
// 7. Deterministic Cost Estimation Helper & Assumptions
// =========================================================================
export const COST_ENVELOPE_ASSUMPTIONS = {
  GENERATE_ANSWER: {
    input_tokens: 1000,
    output_tokens: 1200,
  },
  ANALYZE_PRACTICE: {
    input_tokens: 1200,
    output_tokens: 1000,
  },
  ASR_STAGE_1_TOTAL_MINUTES: 1.1,
  ASR_STAGE_2_TOTAL_MINUTES: 4.4,
};

export interface StageCostCalculationDetail {
  readonly stage_number: 1 | 2;
  readonly total_audio_minutes: number;
  readonly asr_cloud_cost_usd: number;
  readonly gen_answer_cost_usd: number;
  readonly gen_analyze_cost_usd: number;
  readonly total_estimated_envelope_cost_usd: number;
  readonly rounded_display_cost_usd: number;
  readonly breakdown_by_model: Record<string, number>;
}

/**
 * 레지스트리 단가와 실행 매트릭스를 기반으로 deterministic 비용 봉투를 계산하는 헬퍼
 */
export function calculateEstimatedEnvelopeCost(stageNumber: 1 | 2): StageCostCalculationDetail {
  const runnableAsr = getActiveRunnableCandidates('TRANSCRIPTION_DEDICATED').filter(
    m => m.pricing_basis === 'per_minute'
  );
  const runnableGen = getActiveRunnableCandidates('GEN');

  const totalAudioMinutes = stageNumber === 1
    ? COST_ENVELOPE_ASSUMPTIONS.ASR_STAGE_1_TOTAL_MINUTES
    : COST_ENVELOPE_ASSUMPTIONS.ASR_STAGE_2_TOTAL_MINUTES;

  const stage = stageNumber === 1
    ? BENCHMARK_STAGES_V1.STAGE_1_SMOKE
    : BENCHMARK_STAGES_V1.STAGE_2_SCREENING;

  // 1. ASR 계산
  let asrCloudCost = 0;
  const breakdown: Record<string, number> = {};

  for (const model of runnableAsr) {
    const rate = model.pricing.per_minute_usd ?? 0;
    const cost = totalAudioMinutes * rate;
    asrCloudCost += cost;
    breakdown[model.model_id] = (breakdown[model.model_id] ?? 0) + cost;
  }

  // 2. GEN 계산
  let genAnswerCost = 0;
  let genAnalyzeCost = 0;

  const genAnswerCallsPerModel = stage.billable_gen_generate_answer_calls / runnableGen.length;
  const genAnalyzeCallsPerModel = stage.billable_gen_analyze_practice_calls / runnableGen.length;

  for (const model of runnableGen) {
    const inputRate = model.pricing.input_per_million_tokens_usd ?? 0;
    const outputRate = model.pricing.output_per_million_tokens_usd ?? 0;

    // Generate Answer
    const answerInputM = (genAnswerCallsPerModel * COST_ENVELOPE_ASSUMPTIONS.GENERATE_ANSWER.input_tokens) / 1_000_000;
    const answerOutputM = (genAnswerCallsPerModel * COST_ENVELOPE_ASSUMPTIONS.GENERATE_ANSWER.output_tokens) / 1_000_000;
    const answerCost = answerInputM * inputRate + answerOutputM * outputRate;
    genAnswerCost += answerCost;

    // Analyze Practice
    const analyzeInputM = (genAnalyzeCallsPerModel * COST_ENVELOPE_ASSUMPTIONS.ANALYZE_PRACTICE.input_tokens) / 1_000_000;
    const analyzeOutputM = (genAnalyzeCallsPerModel * COST_ENVELOPE_ASSUMPTIONS.ANALYZE_PRACTICE.output_tokens) / 1_000_000;
    const analyzeCost = analyzeInputM * inputRate + analyzeOutputM * outputRate;
    genAnalyzeCost += analyzeCost;

    breakdown[model.model_id] = (breakdown[model.model_id] ?? 0) + answerCost + analyzeCost;
  }

  const totalCost = asrCloudCost + genAnswerCost + genAnalyzeCost;
  const roundedCost = Math.round(totalCost * 100) / 100;

  return {
    stage_number: stageNumber,
    total_audio_minutes: totalAudioMinutes,
    asr_cloud_cost_usd: asrCloudCost,
    gen_answer_cost_usd: genAnswerCost,
    gen_analyze_cost_usd: genAnalyzeCost,
    total_estimated_envelope_cost_usd: totalCost,
    rounded_display_cost_usd: roundedCost,
    breakdown_by_model: breakdown,
  };
}

// =========================================================================
// 8. Filter Helpers (Production vs Research Only)
// =========================================================================
/**
 * 실행 가능한 활성 후보 모델 필터링
 * 
 * 엄격한 규칙:
 * 1. lifecycle_status가 반드시 'ACTIVE'여야 함 (RETIRED 배제).
 * 2. role_in_benchmark가 'RETIRED_ARCHIVE' 또는 'REFERENCE_TIER'인 모델 배제.
 * 3. PRODUCT_SUPPORTS_USERS_UNDER_18 == true 일 때, options.includeResearchOnly가 false면
 *    product_eligibility가 'RESEARCH_ONLY' 또는 'INELIGIBLE'인 모델은 프로덕션 실행 대상에서 엄격히 배제된다.
 * 4. capability 필터링 지원.
 */
export function getActiveRunnableCandidates(
  capability?: ModelCapability,
  options?: { includeResearchOnly?: boolean }
): CandidateModelInfo[] {
  const includeResearch = options?.includeResearchOnly ?? false;
  return BENCHMARK_MODEL_REGISTRY_V1.filter(m => {
    if (m.lifecycle_status !== 'ACTIVE') return false;
    if (m.role_in_benchmark === 'RETIRED_ARCHIVE' || m.role_in_benchmark === 'REFERENCE_TIER') {
      return false;
    }
    if (capability && m.capability !== capability) {
      return false;
    }
    if (PRODUCT_SUPPORTS_USERS_UNDER_18 && !includeResearch) {
      if (m.product_eligibility === 'RESEARCH_ONLY' || m.product_eligibility === 'INELIGIBLE') {
        return false;
      }
    }
    return true;
  });
}

/**
 * 단순 연구/비교 전용 후보 모델 필터링
 */
export function getResearchOnlyCandidates(capability?: ModelCapability): CandidateModelInfo[] {
  return BENCHMARK_MODEL_REGISTRY_V1.filter(m => {
    if (m.product_eligibility !== 'RESEARCH_ONLY') return false;
    if (capability && m.capability !== capability) return false;
    return true;
  });
}

/**
 * 하위 호환 별칭
 */
export const getActiveCandidateModels = getActiveRunnableCandidates;
export const BENCHMARK_STAGES = BENCHMARK_STAGES_V1;

// =========================================================================
// 9. Planned Future Canaries (Research Only, Not Run in JM-P1B-DEEPSEEK-PREFLIGHT-FINAL)
// =========================================================================
export interface DeepSeekPricingTimeWindow {
  readonly peak_days: 'Monday-Friday';
  readonly peak_windows_utc: readonly string[]; // ['01:00-04:00', '06:00-10:00']
  readonly peak_windows_kst: readonly string[]; // ['10:00-13:00', '15:00-19:00']
  readonly off_peak_definition: 'All other times';
}

export const DEEPSEEK_TIME_WINDOWS_2026_09_19: DeepSeekPricingTimeWindow = {
  peak_days: 'Monday-Friday',
  peak_windows_utc: ['01:00-04:00', '06:00-10:00'] as const,
  peak_windows_kst: ['10:00-13:00', '15:00-19:00'] as const,
  off_peak_definition: 'All other times',
};

export interface DeepSeekTieredPricing {
  readonly model_id: 'deepseek-flash' | 'deepseek-v4-pro';
  readonly time_windows: DeepSeekPricingTimeWindow;
  readonly cache_hit_off_peak_per_1m_usd: number;
  readonly cache_hit_peak_per_1m_usd: number;
  readonly cache_miss_off_peak_per_1m_usd: number;
  readonly cache_miss_peak_per_1m_usd: number;
  readonly output_off_peak_per_1m_usd: number;
  readonly output_peak_per_1m_usd: number;
  readonly conservative_benchmark_rate: {
    readonly input_per_1m_usd: number; // Peak cache miss
    readonly output_per_1m_usd: number; // Peak output
  };
}

export const DEEPSEEK_PRICING_SNAPSHOT_2026_09_19: Record<'deepseek-flash' | 'deepseek-v4-pro', DeepSeekTieredPricing> = {
  'deepseek-flash': {
    model_id: 'deepseek-flash',
    time_windows: DEEPSEEK_TIME_WINDOWS_2026_09_19,
    cache_hit_off_peak_per_1m_usd: 0.003,
    cache_hit_peak_per_1m_usd: 0.006,
    cache_miss_off_peak_per_1m_usd: 0.15,
    cache_miss_peak_per_1m_usd: 0.30,
    output_off_peak_per_1m_usd: 0.60,
    output_peak_per_1m_usd: 1.20,
    conservative_benchmark_rate: {
      input_per_1m_usd: 0.30,
      output_per_1m_usd: 1.20,
    },
  },
  'deepseek-v4-pro': {
    model_id: 'deepseek-v4-pro',
    time_windows: DEEPSEEK_TIME_WINDOWS_2026_09_19,
    cache_hit_off_peak_per_1m_usd: 0.022,
    cache_hit_peak_per_1m_usd: 0.044,
    cache_miss_off_peak_per_1m_usd: 0.66,
    cache_miss_peak_per_1m_usd: 1.32,
    output_off_peak_per_1m_usd: 1.98,
    output_peak_per_1m_usd: 3.96,
    conservative_benchmark_rate: {
      input_per_1m_usd: 1.32,
      output_per_1m_usd: 3.96,
    },
  },
};

export interface DeepSeekPlannedCanaryCall {
  readonly call_index: number;
  readonly model_id: 'deepseek-flash' | 'deepseek-v4-pro';
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly fixture_id: string;
  readonly notes: string;
}

export const DEEPSEEK_PLANNED_CANARY_MATRIX: DeepSeekPlannedCanaryCall[] = [
  { call_index: 1, model_id: 'deepseek-flash', operation: 'answer_generation', fixture_id: 'FIX-KO-01', notes: 'Flash Answer Gen (non-identifying text fixture)' },
  { call_index: 2, model_id: 'deepseek-flash', operation: 'practice_analysis', fixture_id: 'FIX-KO-02', notes: 'Flash Practice Analyze (non-identifying text fixture)' },
  { call_index: 3, model_id: 'deepseek-v4-pro', operation: 'answer_generation', fixture_id: 'FIX-KO-01', notes: 'V4 Pro Answer Gen (non-identifying text fixture)' },
  { call_index: 4, model_id: 'deepseek-v4-pro', operation: 'practice_analysis', fixture_id: 'FIX-KO-02', notes: 'V4 Pro Practice Analyze (non-identifying text fixture)' },
];

// =========================================================================
// 10. Cost Challenger Candidates (Research Only, Planned 8-Call Matrix)
// =========================================================================
export interface ChallengerPlannedCanaryCall {
  readonly call_index: number;
  readonly provider: 'mistral' | 'groq' | 'alibaba';
  readonly model_id: 'mistral-small-2603' | 'openai/gpt-oss-20b' | 'openai/gpt-oss-120b' | 'qwen3.7-plus';
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly fixture_id: string;
  readonly notes: string;
}

export const CHALLENGER_PLANNED_CANARY_MATRIX: ChallengerPlannedCanaryCall[] = [
  { call_index: 1, provider: 'mistral', model_id: 'mistral-small-2603', operation: 'answer_generation', fixture_id: 'FIX-KO-01', notes: 'Mistral Small Answer Gen (non-identifying text)' },
  { call_index: 2, provider: 'mistral', model_id: 'mistral-small-2603', operation: 'practice_analysis', fixture_id: 'FIX-KO-02', notes: 'Mistral Small Practice Analyze (non-identifying text)' },
  { call_index: 3, provider: 'groq', model_id: 'openai/gpt-oss-20b', operation: 'answer_generation', fixture_id: 'FIX-KO-01', notes: 'Groq GPT-OSS 20B Answer Gen (non-identifying text)' },
  { call_index: 4, provider: 'groq', model_id: 'openai/gpt-oss-20b', operation: 'practice_analysis', fixture_id: 'FIX-KO-02', notes: 'Groq GPT-OSS 20B Practice Analyze (non-identifying text)' },
  { call_index: 5, provider: 'groq', model_id: 'openai/gpt-oss-120b', operation: 'answer_generation', fixture_id: 'FIX-KO-01', notes: 'Groq GPT-OSS 120B Answer Gen (non-identifying text)' },
  { call_index: 6, provider: 'groq', model_id: 'openai/gpt-oss-120b', operation: 'practice_analysis', fixture_id: 'FIX-KO-02', notes: 'Groq GPT-OSS 120B Practice Analyze (non-identifying text)' },
  { call_index: 7, provider: 'alibaba', model_id: 'qwen3.7-plus', operation: 'answer_generation', fixture_id: 'FIX-KO-01', notes: 'Qwen 3.7 Plus Answer Gen (non-identifying text)' },
  { call_index: 8, provider: 'alibaba', model_id: 'qwen3.7-plus', operation: 'practice_analysis', fixture_id: 'FIX-KO-02', notes: 'Qwen 3.7 Plus Practice Analyze (non-identifying text)' },
];

export interface ChallengerPricingSnapshot {
  readonly model_id: string;
  readonly provider: 'mistral' | 'groq' | 'alibaba';
  readonly input_per_1m_usd: number;
  readonly output_per_1m_usd: number;
  readonly region?: string;
  readonly structured_output_mode: string;
  readonly notes: string;
}

export const CHALLENGER_PRICING_SNAPSHOT_2026_09_19: Record<string, ChallengerPricingSnapshot> = {
  'mistral-small-2603': {
    model_id: 'mistral-small-2603',
    provider: 'mistral',
    input_per_1m_usd: 0.15,
    output_per_1m_usd: 0.60,
    structured_output_mode: 'json_schema / chat completions',
    notes: 'Mistral Small 2603 공식 단가. reasoning_effort=none.',
  },
  'openai/gpt-oss-20b': {
    model_id: 'openai/gpt-oss-20b',
    provider: 'groq',
    input_per_1m_usd: 0.075,
    output_per_1m_usd: 0.30,
    structured_output_mode: 'json_schema (strict: true)',
    notes: 'Groq GPT-OSS 20B 공식 단가. Provider = GROQ.',
  },
  'openai/gpt-oss-120b': {
    model_id: 'openai/gpt-oss-120b',
    provider: 'groq',
    input_per_1m_usd: 0.15,
    output_per_1m_usd: 0.60,
    structured_output_mode: 'json_schema (strict: true)',
    notes: 'Groq GPT-OSS 120B 공식 단가. Provider = GROQ.',
  },
  'qwen3.7-plus': {
    model_id: 'qwen3.7-plus',
    provider: 'alibaba',
    input_per_1m_usd: 0.40,
    output_per_1m_usd: 1.60,
    region: 'Singapore / International (dashscope-intl.aliyuncs.com)',
    structured_output_mode: 'json_schema / non-thinking mode',
    notes: 'Qwen 3.7 Plus 0-256K 공식 리스트 단가.',
  },
};

// =========================================================================
// 11. Jev Future Scope (Decision Model - Not Run in Stage 1 Smoke)
// =========================================================================
export const JEV_FUTURE_BENCHMARK_TARGETS = {
  model_role: 'DECISION_MODEL' as const,
  product_scope: 'P1B / P2 Hybrid Architecture' as const,
  candidate_tasks: [
    'QUESTION_FIT',
    'OFF_TOPIC',
    'SEMANTIC_REVERSAL',
    'COACHING_ESCALATION',
    'MODEL_ROUTING',
  ] as const,
  inference_calls_in_current_task: 0 as const,
};

// =========================================================================
// 12. Targeted 4-Call Retest Matrix (Mistral Pacing & Qwen Workspace)
// =========================================================================
export interface TargetedRetestPlannedCall {
  readonly call_index: number;
  readonly provider: 'mistral' | 'alibaba';
  readonly model_id: 'mistral-small-2603' | 'qwen3.7-plus';
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly fixture_id: string;
  readonly min_pacing_delay_ms?: number;
  readonly notes: string;
}

export const TARGETED_RETEST_PLANNED_MATRIX: readonly TargetedRetestPlannedCall[] = [
  {
    call_index: 1,
    provider: 'mistral',
    model_id: 'mistral-small-2603',
    operation: 'answer_generation',
    fixture_id: 'FIX-KO-01',
    min_pacing_delay_ms: 1500,
    notes: 'Mistral Small Answer Gen (1500ms cooldown after metadata query)',
  },
  {
    call_index: 2,
    provider: 'mistral',
    model_id: 'mistral-small-2603',
    operation: 'practice_analysis',
    fixture_id: 'FIX-KO-02',
    min_pacing_delay_ms: 1500,
    notes: 'Mistral Small Practice Analyze (1500ms inter-call pacing)',
  },
  {
    call_index: 3,
    provider: 'alibaba',
    model_id: 'qwen3.7-plus',
    operation: 'answer_generation',
    fixture_id: 'FIX-KO-01',
    notes: 'Qwen 3.7 Plus Answer Gen (Singapore workspace-specific endpoint, enable_thinking=false)',
  },
  {
    call_index: 4,
    provider: 'alibaba',
    model_id: 'qwen3.7-plus',
    operation: 'practice_analysis',
    fixture_id: 'FIX-KO-02',
    notes: 'Qwen 3.7 Plus Practice Analyze (Singapore workspace-specific endpoint, enable_thinking=false)',
  },
] as const;

// =========================================================================
// 13. Qwen Final Targeted Retest Matrix (2 Calls, Exact Immutable Workspace)
// =========================================================================
export interface QwenPlannedRetestCall {
  readonly call_index: number;
  readonly provider: 'alibaba';
  readonly model_id: 'qwen3.7-plus';
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly fixture_id: string;
  readonly notes: string;
}

export const QWEN_PLANNED_RETEST_MATRIX: readonly QwenPlannedRetestCall[] = [
  {
    call_index: 1,
    provider: 'alibaba',
    model_id: 'qwen3.7-plus',
    operation: 'answer_generation',
    fixture_id: 'FIX-KO-01',
    notes: 'Qwen 3.7 Plus Answer Gen (Immutable Singapore Workspace Endpoint, enable_thinking=false)',
  },
  {
    call_index: 2,
    provider: 'alibaba',
    model_id: 'qwen3.7-plus',
    operation: 'practice_analysis',
    fixture_id: 'FIX-KO-02',
    notes: 'Qwen 3.7 Plus Practice Analyze (Immutable Singapore Workspace Endpoint, enable_thinking=false)',
  },
] as const;

