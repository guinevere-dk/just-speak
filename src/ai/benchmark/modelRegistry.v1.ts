/**
 * modelRegistry.v1.ts
 * P1B 벤치마크 대상 AI 모델 레지스트리 및 단계별 실험 구성 (v1.1 Re-audited)
 * 
 * 제품 불변 규칙:
 * - 모델 및 가격 후보는 2026-09-18 snapshot 기준 공식 provider documentation을 근거로 기록한다.
 * - 퇴역(RETIRED) 모델은 실행 대상(runnable candidate)에 절대 포함될 수 없다.
 * - ASR 후보와 GEN 후보는 독립적으로 등록/선정되며 동일 공급사일 필요가 없다.
 * - 전용 STT(TRANSCRIPTION_DEDICATED)와 일반 오디오 이해(AUDIO_UNDERSTANDING_EXPLORATORY)를 구분한다.
 * - 실제 inference API 호출 전에는 비용이 발생하지 않는다 ($0.00 유지).
 */

export type ModelProvider = 'google' | 'openai' | 'anthropic' | 'on_device';
export type ModelCapability = 
  | 'TRANSCRIPTION_DEDICATED'
  | 'AUDIO_UNDERSTANDING_EXPLORATORY'
  | 'GEN';

export type ModelLifecycleStatus = 'ACTIVE' | 'EXPERIMENTAL' | 'RETIRED';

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
    provider: 'google',
    model_id: 'gemini-3.5-transcribe',
    display_name: 'Google Gemini 3.5 Transcribe',
    capability: 'TRANSCRIPTION_DEDICATED',
    lifecycle_status: 'ACTIVE',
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
      notes: '공식 가이드 기준 분당 약 $0.005 blended 추정. Paid tier에서는 제품 개선 학습에 사용되지 않음.',
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'Google 전용 음성 전사 모델. 다국어 감지, 화자 분리, 타임스탬프, 커스텀 어휘 바이어싱 지원.',
  },
  {
    provider: 'openai',
    model_id: 'gpt-transcribe',
    display_name: 'OpenAI GPT Transcribe',
    capability: 'TRANSCRIPTION_DEDICATED',
    lifecycle_status: 'ACTIVE',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://platform.openai.com/docs/models',
    pricing_url: 'https://openai.com/api/pricing',
    pricing_basis: 'per_minute',
    pricing: {
      per_minute_usd: 0.0045,
      free_tier_available: false,
      notes: 'OpenAI 공식 권장 표준 파일 전사 모델. 분당 $0.0045.',
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'OpenAI 최신 고정확도 전용 파일 전사 엔드포인트.',
  },
  {
    provider: 'openai',
    model_id: 'gpt-4o-mini-transcribe',
    display_name: 'OpenAI GPT-4o-mini Transcribe',
    capability: 'TRANSCRIPTION_DEDICATED',
    lifecycle_status: 'ACTIVE',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://platform.openai.com/docs/models',
    pricing_url: 'https://openai.com/api/pricing',
    pricing_basis: 'per_minute',
    pricing: {
      per_minute_usd: 0.003,
      free_tier_available: false,
      notes: '초저비용 경량 전사. 분당 $0.0030.',
    },
    role_in_benchmark: 'LOW_COST_BASELINE',
    notes: '비용 최적화 저비용 전용 전사 베이스라인.',
  },
  {
    provider: 'on_device',
    model_id: 'android-speech-recognizer',
    display_name: 'Android On-Device SpeechRecognizer',
    capability: 'TRANSCRIPTION_DEDICATED',
    lifecycle_status: 'ACTIVE',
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
    notes: '로컬 무과금 베이스라인. 클라우드 ASR과 동일한 지원성을 가정하지 않으며 기기 제조사/언어팩 설치 상태/런타임 가용성에 의존함을 명시.',
  },
  {
    provider: 'google',
    model_id: 'gemini-3.8-flash',
    display_name: 'Google Gemini 3.8 Flash (Direct Audio Understanding)',
    capability: 'AUDIO_UNDERSTANDING_EXPLORATORY',
    lifecycle_status: 'ACTIVE',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash',
    pricing_url: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-38-flash',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.75, // Standard promotional pricing through Dec 31, 2026
      output_per_million_tokens_usd: 3.75,
      free_tier_available: true,
      notes: '전용 ASR이 아닌 멀티모달 오디오 토큰 직접 입력 (초당 약 25 토큰). 2026-12-31까지 프로모션 단가.',
    },
    role_in_benchmark: 'OPTIONAL_EXPLORATORY',
    notes: '탐색적 후보: 일반 멀티모달 오디오 이해 모드. 전용 STT 기능(단어 타임스탬프, 화자 분리, 어휘 바이어싱)은 지원하지 않음.',
  },

  // ==========================================
  // 2. GEN Screening Candidates (대본 생성 및 코칭 분석 — 6개 확정 후보)
  // ==========================================
  {
    provider: 'google',
    model_id: 'gemini-3.8-flash',
    display_name: 'Google Gemini 3.8 Flash',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash',
    pricing_url: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-38-flash',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.75,
      output_per_million_tokens_usd: 3.75,
      free_tier_available: true,
      notes: '표준 유료 티어: 입력 $0.75/1M, 출력 $3.75/1M (2026년 12월 31일까지 프로모션 적용). Paid Tier는 학습 미사용.',
    },
    reasoning_config: {
      reasoning_mode: 'thinking',
      thinking_level: 'low_or_default',
      default_or_explicit: 'explicit',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'Google 고지능 Flash 모델. 구조화 JSON 스키마 및 근거 인용 1순위 후보.',
  },
  {
    provider: 'google',
    model_id: 'gemini-3.5-flash-lite',
    display_name: 'Google Gemini 3.5 Flash-Lite',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite',
    pricing_url: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-35-flash-lite',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.30,
      output_per_million_tokens_usd: 2.50,
      free_tier_available: true,
      notes: '표준 유료 티어: 입력 $0.30/1M, 출력 $2.50/1M. 고처리량 초경량 텍스트 생성.',
    },
    reasoning_config: {
      reasoning_mode: 'minimal',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'LOW_COST_BASELINE',
    notes: '초저비용/고속 대본 생성 베이스라인.',
  },
  {
    provider: 'openai',
    model_id: 'gpt-5.6-luna',
    display_name: 'OpenAI GPT-5.6 Luna',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://platform.openai.com/docs/models',
    pricing_url: 'https://openai.com/api/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 0.20,
      output_per_million_tokens_usd: 1.20,
      free_tier_available: false,
      notes: 'OpenAI 최신 초경량 고효율 모델: 입력 $0.20/1M, 출력 $1.20/1M.',
    },
    reasoning_config: {
      reasoning_mode: 'minimal',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'OpenAI 진영 최저비용 1순위 후보.',
  },
  {
    provider: 'openai',
    model_id: 'gpt-5.6-sol',
    display_name: 'OpenAI GPT-5.6 Sol',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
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
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://docs.anthropic.com/en/docs/models-overview',
    pricing_url: 'https://www.anthropic.com/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 1.00,
      output_per_million_tokens_usd: 5.00,
      free_tier_available: false,
      notes: 'Anthropic 현행 고속 경량 모델: 입력 $1.00/1M, 출력 $5.00/1M.',
    },
    reasoning_config: {
      reasoning_mode: 'standard',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'PRIMARY_CANDIDATE',
    notes: 'Anthropic 진영 고속/비용효율 후보.',
  },
  {
    provider: 'anthropic',
    model_id: 'claude-sonnet-5',
    display_name: 'Anthropic Claude Sonnet 5',
    capability: 'GEN',
    lifecycle_status: 'ACTIVE',
    checked_at: '2026-09-18',
    pricing_snapshot_date: '2026-09-18',
    documentation_url: 'https://docs.anthropic.com/en/docs/models-overview',
    pricing_url: 'https://www.anthropic.com/pricing',
    pricing_basis: 'per_1m_tokens',
    pricing: {
      input_per_million_tokens_usd: 3.00,
      output_per_million_tokens_usd: 15.00,
      free_tier_available: false,
      notes: 'Anthropic 현행 주력 모델: 표준 단가 입력 $3.00/1M, 출력 $15.00/1M (2026년 8월 31일 출시 프로모션 $2.00/$10.00 종료 후 현행 표준 요율).',
    },
    reasoning_config: {
      reasoning_mode: 'standard',
      default_or_explicit: 'default',
      max_output_tokens: 4096,
      structured_output_supported: true,
    },
    role_in_benchmark: 'FRONTIER_BASELINE',
    notes: 'Anthropic 주력 모델. 공식 문서 검증 결과 8월 프로모션 종료 후 $3.00/$15.00 표준 요율 적용 확인.',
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
  readonly purpose: string;
}

/**
 * 단계별 실행 매트릭스 정의
 * 
 * 산출 근거:
 * - Stage 1 (Smoke):
 *   - ASR: 5 클립
 *     - Cloud ASR 3개 모델 (Gemini 3.5 Transcribe, GPT Transcribe, GPT-4o-mini Transcribe) = 15 calls
 *     - Local ASR 1개 모델 (Android SpeechRecognizer) = 5 runs (비용 $0)
 *     - Exploratory ASR 1개 모델 (Gemini 3.8 Flash Audio) = 5 calls (선택적)
 *   - GEN: 8 픽스처
 *     - 6개 활성 screening GEN 모델 × 8 픽스처 × 1 스타일 = 48 calls (Generate Answer)
 *     - 6개 활성 screening GEN 모델 × 4 연습 시나리오 = 24 calls (Analyze Practice 계약 검증)
 *     - 계: 72 billable GEN calls
 *   - Total Billable (Exploratory 제외): 15 (ASR) + 72 (GEN) = 87 calls
 *   - Total Billable (Exploratory 포함): 87 + 5 = 92 calls
 * 
 * - Stage 2 (Screening):
 *   - ASR: 20 클립 (AUDIO_GOLD_CORPUS_V1 전수)
 *     - Cloud ASR 3개 모델 = 60 calls
 *     - Local ASR 1개 모델 = 20 runs (비용 $0)
 *     - Exploratory ASR 1개 모델 = 20 calls (선택적)
 *   - GEN: 32 픽스처 (TEXT_GOLD_CORPUS_V1 전수)
 *     - 6개 활성 screening GEN 모델 × 32 픽스처 × 1 스타일 = 192 calls (Generate Answer)
 *     - 6개 활성 screening GEN 모델 × 8 대표 연습 픽스처 = 48 calls (Analyze Practice)
 *     - 계: 240 billable GEN calls
 *   - Total Billable (Exploratory 제외): 60 (ASR) + 240 (GEN) = 300 calls
 *   - Total Billable (Exploratory 포함): 300 + 20 = 320 calls
 */
export const BENCHMARK_STAGES_V1: Record<string, BenchmarkStageRunMatrix> = {
  STAGE_1_SMOKE: {
    stage_name: 'Stage 1 — Smoke',
    stage_number: 1,
    asr_clip_count: 5,
    gen_fixture_count: 8,
    billable_cloud_asr_calls: 15,
    local_asr_runs: 5,
    optional_exploratory_asr_calls: 5,
    billable_gen_generate_answer_calls: 48,
    billable_gen_analyze_practice_calls: 24,
    total_billable_external_calls: 87, // 15 cloud ASR + 48 gen answer + 24 analyze practice
    total_local_runs: 5,
    purpose: 'SDK/API 연결, JSON 스키마 유효성, 계약 준수 사전 점검 (최소 비용 검증)',
  },
  STAGE_2_SCREENING: {
    stage_name: 'Stage 2 — Screening',
    stage_number: 2,
    asr_clip_count: 20,
    gen_fixture_count: 32,
    billable_cloud_asr_calls: 60,
    local_asr_runs: 20,
    optional_exploratory_asr_calls: 20,
    billable_gen_generate_answer_calls: 192,
    billable_gen_analyze_practice_calls: 48,
    total_billable_external_calls: 300, // 60 cloud ASR + 192 gen answer + 48 analyze practice
    total_local_runs: 20,
    purpose: 'AUDIO_GOLD_CORPUS_V1 20개 및 TEXT_GOLD_CORPUS_V1 32개 전수 평가로 탈락 후보 제거 및 Shortlist 압축',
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
    purpose: 'Screening 통과 최종 shortlist 대상 확장 60건 평가 및 simple/rich 스타일 최종 실증 및 E2E 결합 검증',
  },
};

/**
 * 실행 가능한 활성 후보 모델 필터링
 * 
 * 엄격한 규칙:
 * 1. lifecycle_status가 반드시 'ACTIVE'여야 함 (RETIRED, EXPERIMENTAL 배제).
 * 2. role_in_benchmark가 'RETIRED_ARCHIVE' 또는 'REFERENCE_TIER'인 모델 배제.
 * 3. capability 필터링 지원.
 */
export function getActiveRunnableCandidates(capability?: ModelCapability): CandidateModelInfo[] {
  return BENCHMARK_MODEL_REGISTRY_V1.filter(m => {
    if (m.lifecycle_status !== 'ACTIVE') return false;
    if (m.role_in_benchmark === 'RETIRED_ARCHIVE' || m.role_in_benchmark === 'REFERENCE_TIER') {
      return false;
    }
    if (capability && m.capability !== capability) {
      return false;
    }
    return true;
  });
}

/**
 * 하위 호환 별칭
 */
export const getActiveCandidateModels = getActiveRunnableCandidates;
export const BENCHMARK_STAGES = BENCHMARK_STAGES_V1;
