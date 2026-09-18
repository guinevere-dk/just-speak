/**
 * audioCaptureHarness.v1.ts
 * P1B Stage 1 오디오 캡처 및 인간 검수(HUMAN_VERIFIED) 전용 로컬 하네스 (v1.0)
 * 
 * 불변 규칙:
 * 1. 실제 사람 음성 바이너리는 Git 밖에 보관한다 (.local-ai-benchmark-audio/ 및 앱 로컬 Document 경로).
 * 2. SPONTANEOUS / PROMPTED 피스처 캡처 시 사전 작성된 expected_gold_transcript 전체를 노출하지 않는다.
 *    상황/주제 프롬프트만 제공하여 자연 발화를 유도한다.
 * 3. SCRIPTED_HARD_CASE (AUD-HARD-01)만 의미 반전/자기 정정 검증을 위해 지정 스크립트를 노출한다.
 * 4. 상태 전이는 PLANNED -> CAPTURED -> HUMAN_VERIFIED 단계로 엄격히 분리된다.
 * 5. 인간 검수 시 ASR 모델 결과를 이용하지 않고 사람이 음성을 직접 듣고 실제 발화 그대로 전사한다.
 * 6. 5개 모든 피스처가 HUMAN_VERIFIED 상태일 때만 isStage1AudioReady() == true가 된다.
 */

import {
  AudioCaptureMode,
  AudioGoldStatus,
  AudioLanguageProfile,
  AudioManifestItem,
  STAGE_1_AUDIO_FIXTURE_IDS,
} from '../../../tests/ai-quality/audio/audioManifest.v1';

// =========================================================================
// 1. Stage 1 Capture Prompts & Scenario Guidance
// =========================================================================
export interface Stage1CapturePromptGuide {
  readonly fixture_id: string;
  readonly language_profile: AudioLanguageProfile;
  readonly capture_mode: AudioCaptureMode;
  readonly target_duration_sec: number;
  readonly prompt_title: string;
  readonly scenario_prompt: string;
  readonly required_semantic_elements: readonly string[];
  readonly must_preserve_tokens: readonly string[];
  readonly is_scripted: boolean;
  readonly script_text: string | null;
  readonly privacy_notes: string;
}

export const STAGE_1_CAPTURE_PROMPT_GUIDES: Record<string, Stage1CapturePromptGuide> = {
  'AUD-KO-01': {
    fixture_id: 'AUD-KO-01',
    language_profile: 'korean_only',
    capture_mode: 'PROMPTED',
    target_duration_sec: 14,
    prompt_title: '작년 여름 휴가 / 제주도 드라이브',
    scenario_prompt: '작년에 다녀왔던 여름 휴가나 여행 경험(예: 제주도, 3박 4일, 렌터카로 서귀포 쪽 드라이브)에 대해 14초 내외로 자연스럽게 말해보세요. (숫자와 지명 포함)',
    required_semantic_elements: ['작년 여름 휴가', '제주도', '3박 4일', '렌터카', '서귀포', '드라이브'],
    must_preserve_tokens: ['작년', '제주도', '3박 4일', '렌터카', '서귀포', '드라이브'],
    is_scripted: false,
    script_text: null,
    privacy_notes: '실제 개인 식별 정보(실명, 전화번호, 주소 등)는 발화에 일절 포함하지 않습니다.',
  },
  'AUD-EN-01': {
    fixture_id: 'AUD-EN-01',
    language_profile: 'english_only',
    capture_mode: 'PROMPTED',
    target_duration_sec: 11,
    prompt_title: 'Morning Weather & Commute Change',
    scenario_prompt: 'Describe a situation where it rained heavily this morning, so you took the subway instead of riding your bicycle, in English for about 11 seconds.',
    required_semantic_elements: ['raining heavily', 'this morning', 'subway', 'instead of riding bicycle'],
    must_preserve_tokens: ['raining heavily', 'this morning', 'subway', 'instead of', 'riding my bicycle'],
    is_scripted: false,
    script_text: null,
    privacy_notes: 'Do not include real names, phone numbers, or sensitive personal details in speech.',
  },
  'AUD-MIX-01': {
    fixture_id: 'AUD-MIX-01',
    language_profile: 'mixed',
    capture_mode: 'SPONTANEOUS',
    target_duration_sec: 14,
    prompt_title: 'Starbucks 미팅 및 대화 (한/영 혼용)',
    scenario_prompt: '카페에서 고객 미팅이나 대화했던 경험(예: Gangnam station, Starbucks, client meeting, iced americano, 1시간 talk)을 한/영 단어를 섞어서 14초 내외로 편하고 자연스럽게 말해보세요.',
    required_semantic_elements: ['Gangnam station / 장소', 'Starbucks', 'client meeting', 'iced americano', '1시간 talk'],
    must_preserve_tokens: ['Gangnam station', 'Starbucks', 'client meeting', 'iced americano', '1시간', 'talk했습니다'],
    is_scripted: false,
    script_text: null,
    privacy_notes: '비민감 공개 지명/브랜드만 사용하며 실제 고객사 비밀 정보는 제외합니다.',
  },
  'AUD-MIX-02': {
    fixture_id: 'AUD-MIX-02',
    language_profile: 'mixed',
    capture_mode: 'SPONTANEOUS',
    target_duration_sec: 12,
    prompt_title: '스프린트 API 배포 (한/영 혼용)',
    scenario_prompt: '개발 업무 중 API 배포 상황(예: 이번 sprint, backend API deployment, server crash 없이 smoothly 진행)을 한/영 섞어서 12초 내외로 편하게 말해보세요.',
    required_semantic_elements: ['sprint', 'backend API', 'deployment', 'server crash 없이', 'smoothly 진행'],
    must_preserve_tokens: ['sprint', 'backend API', 'deployment', 'server crash 없이', 'smoothly 진행됐어요'],
    is_scripted: false,
    script_text: null,
    privacy_notes: '실제 상용 시스템의 비공개 키나 사내 기밀 정보는 발화하지 않습니다.',
  },
  'AUD-HARD-01': {
    fixture_id: 'AUD-HARD-01',
    language_profile: 'hard_case',
    capture_mode: 'SCRIPTED_HARD_CASE',
    target_duration_sec: 15,
    prompt_title: '★의미 반전 / 자기 정정 테스트 (스크립트 필수)',
    scenario_prompt: '의미 반전(Semantic Reversal) 및 자기 정정 검증을 위한 필수 스크립트입니다. 아래 지정된 문장을 그대로 발화해 주세요.',
    required_semantic_elements: ['I went to Italy...', '아니, 가려고 했는데', '못 갔어요 (부정/반전)', '대신 제주도'],
    must_preserve_tokens: ['Italy', '가려고 했는데', '코로나', '못 갔어요', '대신', '제주도'],
    is_scripted: true,
    script_text: 'I went to Italy... 아니, 가려고 했는데 코로나 때문에 못 갔어요. 그래서 대신 제주도로 갔습니다.',
    privacy_notes: '스크립트 지정 문장 외 개인 정보를 임의로 추가하지 않습니다.',
  },
};

export function getStage1CapturePromptGuide(fixtureId: string): Stage1CapturePromptGuide {
  const guide = STAGE_1_CAPTURE_PROMPT_GUIDES[fixtureId];
  if (!guide) {
    throw new Error(`No capture prompt guide found for fixture: ${fixtureId}`);
  }
  return guide;
}

// =========================================================================
// 2. Storage & Filename Policy
// =========================================================================
export const BENCHMARK_AUDIO_LOCAL_ROOT = '.local-ai-benchmark-audio';

export function getDeterministicAudioFilename(
  fixtureId: string,
  extension: string = 'm4a',
  timestamp?: number
): string {
  const ext = extension.startsWith('.') ? extension.slice(1) : extension;
  if (timestamp) {
    return `${fixtureId}__${timestamp}.${ext}`;
  }
  return `${fixtureId}.${ext}`;
}

export function isSafePathPolicyCompliant(filepath: string): boolean {
  if (!filepath || typeof filepath !== 'string') return false;
  // 절대 개인 홈 경로가 하드코딩된 경우(예: C:\Users\... 또는 /Users/...) 거부
  if (filepath.startsWith('C:\\Users\\') || filepath.startsWith('/Users/')) {
    return false;
  }
  return true;
}

// =========================================================================
// 3. State Transitions (PLANNED -> CAPTURED -> HUMAN_VERIFIED)
// =========================================================================

/**
 * 1단계: 녹음 완료 후 CAPTURED 상태로 전이
 */
export function transitionFixtureToCaptured(
  item: AudioManifestItem,
  localAudioUriOrFilename: string,
  actualDurationSec?: number
): AudioManifestItem {
  if (!localAudioUriOrFilename || localAudioUriOrFilename.trim() === '') {
    throw new Error(`Cannot transition ${item.audio_fixture_id} to CAPTURED without audio reference.`);
  }

  const filename = localAudioUriOrFilename.split('/').pop() || localAudioUriOrFilename;

  return {
    ...item,
    local_filename: filename,
    gold_status: 'CAPTURED',
    duration_target_sec: actualDurationSec ? Math.round(actualDurationSec) : item.duration_target_sec,
  };
}

/**
 * 2단계: 인간 검수 완료 후 HUMAN_VERIFIED 상태로 전이
 * - CAPTURED 상태인 항목만 전이 가능
 * - 사람이 직접 전사한 텍스트를 expected_gold_transcript로 확정
 */
export function transitionFixtureToHumanVerified(
  item: AudioManifestItem,
  humanGoldTranscript: string
): AudioManifestItem {
  if (item.gold_status !== 'CAPTURED') {
    throw new Error(
      `Cannot verify ${item.audio_fixture_id}: current status is '${item.gold_status}'. Must be 'CAPTURED' first.`
    );
  }

  const trimmed = humanGoldTranscript.trim();
  if (trimmed.length === 0) {
    throw new Error(`Cannot verify ${item.audio_fixture_id} with empty gold transcript.`);
  }

  return {
    ...item,
    expected_gold_transcript: trimmed,
    gold_status: 'HUMAN_VERIFIED',
  };
}

// =========================================================================
// 4. Validation & Readiness Checking
// =========================================================================
export interface Stage1AudioCaptureValidationResult {
  readonly isValid: boolean;
  readonly allVerified: boolean;
  readonly verifiedCount: number;
  readonly totalCount: number;
  readonly errors: string[];
  readonly fixtureStatuses: Record<string, {
    readonly status: AudioGoldStatus;
    readonly hasLocalFile: boolean;
    readonly hasTranscript: boolean;
  }>;
}

export function validateStage1AudioCaptureState(
  fixtures: AudioManifestItem[]
): Stage1AudioCaptureValidationResult {
  const errors: string[] = [];
  const fixtureStatuses: Record<string, {
    status: AudioGoldStatus;
    hasLocalFile: boolean;
    hasTranscript: boolean;
  }> = {};

  // 1. Stage 1 필수 5개 ID 확인
  const fixtureMap = new Map<string, AudioManifestItem>();
  for (const f of fixtures) {
    fixtureMap.set(f.audio_fixture_id, f);
  }

  for (const expectedId of STAGE_1_AUDIO_FIXTURE_IDS) {
    if (!fixtureMap.has(expectedId)) {
      errors.push(`Missing required Stage 1 fixture: ${expectedId}`);
    }
  }

  let verifiedCount = 0;
  const seenFiles = new Set<string>();

  for (const id of STAGE_1_AUDIO_FIXTURE_IDS) {
    const item = fixtureMap.get(id);
    if (!item) continue;

    const hasLocalFile = Boolean(item.local_filename && item.local_filename.trim().length > 0);
    const hasTranscript = Boolean(item.expected_gold_transcript && item.expected_gold_transcript.trim().length > 0);

    fixtureStatuses[id] = {
      status: item.gold_status,
      hasLocalFile,
      hasTranscript,
    };

    // 경로 안전성 검증
    if (!isSafePathPolicyCompliant(item.local_filename)) {
      errors.push(`${id}: local_filename contains unsafe absolute path.`);
    }

    if (item.gold_status === 'CAPTURED') {
      if (!hasLocalFile) {
        errors.push(`${id}: status is CAPTURED but local_filename is missing.`);
      }
    } else if (item.gold_status === 'HUMAN_VERIFIED') {
      if (!hasLocalFile) {
        errors.push(`${id}: status is HUMAN_VERIFIED but local_filename is missing.`);
      }
      if (!hasTranscript) {
        errors.push(`${id}: status is HUMAN_VERIFIED but expected_gold_transcript is empty.`);
      }
      verifiedCount++;
    }

    // 중복 파일명 방지
    if (hasLocalFile) {
      if (seenFiles.has(item.local_filename)) {
        errors.push(`${id}: duplicate local_filename '${item.local_filename}' detected.`);
      }
      seenFiles.add(item.local_filename);
    }
  }

  const allVerified = verifiedCount === STAGE_1_AUDIO_FIXTURE_IDS.length && errors.length === 0;

  return {
    isValid: errors.length === 0,
    allVerified,
    verifiedCount,
    totalCount: STAGE_1_AUDIO_FIXTURE_IDS.length,
    errors,
    fixtureStatuses,
  };
}

/**
 * Stage 1 벤치마크 ASR 실행 준비 완료 여부 검사
 * 5개 피스처가 모두 HUMAN_VERIFIED이고 유효할 때만 true 반환
 */
export function isStage1AudioReady(fixtures: AudioManifestItem[]): boolean {
  const result = validateStage1AudioCaptureState(fixtures);
  return result.allVerified;
}
