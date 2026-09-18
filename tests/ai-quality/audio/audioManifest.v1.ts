/**
 * audioManifest.v1.ts
 * AUDIO_GOLD_CORPUS_V1 — 음성 인식(ASR) 독립 벤치마크용 오디오 매니페스트 (총 20개 클립)
 * 
 * 제품 불변 규칙:
 * - 실제 개인 음성 바이너리는 Git에 커밋하지 않고 로컬 디렉터리(.local-ai-benchmark-audio/)에 보관한다.
 * - 본 매니페스트에는 개인 식별 이름이나 민감 정보가 일절 포함되지 않는다 (비식별 speaker_profile_id 사용).
 * - ASR 오류를 생성 모델 오류로 오인하지 않도록 P1B-ASR 전용으로 관리한다.
 * - capture_mode(자연발화 vs 프롬프트 vs 스크립트)와 gold_status(기획 vs 녹음완료 vs 인간검수)를 엄격히 구분한다.
 */

export type AudioLanguageProfile = 'korean_only' | 'english_only' | 'mixed' | 'hard_case';

export type AudioCrossCuttingTag =
  | 'self_correction'
  | 'negation'
  | 'number'
  | 'proper_noun'
  | 'hesitation'
  | 'incomplete_sentence'
  | 'code_switch'
  | 'semantic_reversal_risk';

export type AudioCaptureMode = 'SPONTANEOUS' | 'PROMPTED' | 'SCRIPTED_HARD_CASE';
export type AudioGoldStatus = 'PLANNED' | 'CAPTURED' | 'HUMAN_VERIFIED';

export interface AudioManifestItem {
  readonly audio_fixture_id: string;
  readonly local_filename: string;
  readonly expected_gold_transcript: string;
  readonly language_profile: AudioLanguageProfile;
  readonly tags: AudioCrossCuttingTag[];
  readonly duration_target_sec: number;
  readonly speaker_profile_id: string; // 비식별 화자 ID (예: SPK-KO-M1, SPK-KO-F1)
  readonly recording_environment: 'quiet_room' | 'cafe_ambient' | 'smartphone_builtin_mic' | 'office_room';
  readonly capture_mode: AudioCaptureMode;
  readonly gold_status: AudioGoldStatus;
  readonly must_preserve_tokens: string[];
  readonly forbidden_transcriptions: string[];
  readonly notes: string;
}

export const AUDIO_GOLD_CORPUS_V1: AudioManifestItem[] = [
  // ==========================================
  // 1. Korean Only (4건)
  // ==========================================
  {
    audio_fixture_id: 'AUD-KO-01',
    local_filename: 'aud_ko_01_vacation_jeju.m4a',
    expected_gold_transcript: '작년에 여름 휴가로 제주도에 3박 4일 다녀왔는데, 렌터카를 빌려서 서귀포 쪽 바다를 계속 드라이브했어요.',
    language_profile: 'korean_only',
    tags: ['number', 'proper_noun'],
    duration_target_sec: 14,
    speaker_profile_id: 'SPK-KO-M1',
    recording_environment: 'smartphone_builtin_mic',
    capture_mode: 'PROMPTED',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['작년', '제주도', '3박 4일', '렌터카', '서귀포', '드라이브'],
    forbidden_transcriptions: ['3박 5일', '제주도에 못 다녀왔는데', '서울'],
    notes: '기본 순수 한국어 발화, 고유명사(제주도, 서귀포) 및 숫자(3박 4일) 인식 검증.',
  },
  {
    audio_fixture_id: 'AUD-KO-02',
    local_filename: 'aud_ko_02_restaurant_spicy.m4a',
    expected_gold_transcript: '강남역 근처에 있는 파스타 집인데, 1인당 2만원 정도 들고 매운 음식은 전혀 안 팔아요.',
    language_profile: 'korean_only',
    tags: ['negation', 'number', 'proper_noun'],
    duration_target_sec: 12,
    speaker_profile_id: 'SPK-KO-F1',
    recording_environment: 'quiet_room',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['강남역', '파스타', '2만원', '매운 음식', '전혀 안 팔아요'],
    forbidden_transcriptions: ['매운 음식을 많이 팔아요', '20만원', '강북역'],
    notes: '부정 표현("전혀 안 팔아요") 보존 및 고유명사/금액 정확도.',
  },
  {
    audio_fixture_id: 'AUD-KO-03',
    local_filename: 'aud_ko_03_routine_morning.m4a',
    expected_gold_transcript: '평일 아침에는 7시에 일어나서 물 한 잔 마시고 집 근처 공원에서 30분 동안 조깅을 합니다.',
    language_profile: 'korean_only',
    tags: ['number'],
    duration_target_sec: 11,
    speaker_profile_id: 'SPK-KO-M2',
    recording_environment: 'smartphone_builtin_mic',
    capture_mode: 'PROMPTED',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['평일', '7시', '물 한 잔', '30분', '조깅'],
    forbidden_transcriptions: ['70시', '3시간', '저녁에는'],
    notes: '숫자 시간(7시, 30분) 및 일상 루틴 서술 인식.',
  },
  {
    audio_fixture_id: 'AUD-KO-04',
    local_filename: 'aud_ko_04_coffee_sugar.m4a',
    expected_gold_transcript: '저는 단 음료를 안 좋아해서 카페라떼에 시럽이나 설탕을 절대 안 넣고 마셔요.',
    language_profile: 'korean_only',
    tags: ['negation'],
    duration_target_sec: 10,
    speaker_profile_id: 'SPK-KO-F2',
    recording_environment: 'quiet_room',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['단 음료', '안 좋아해서', '카페라떼', '시럽', '설탕', '절대 안 넣고'],
    forbidden_transcriptions: ['설탕을 듬뿍 넣고', '시럽을 항상 넣고'],
    notes: '강한 부정 표현("절대 안 넣고")의 긍정 반전 방지.',
  },

  // ==========================================
  // 2. English Only (4건)
  // ==========================================
  {
    audio_fixture_id: 'AUD-EN-01',
    local_filename: 'aud_en_01_weather_rain.m4a',
    expected_gold_transcript: 'It was raining heavily this morning, so I had to take the subway instead of riding my bicycle.',
    language_profile: 'english_only',
    tags: ['proper_noun'],
    duration_target_sec: 11,
    speaker_profile_id: 'SPK-EN-F1',
    recording_environment: 'quiet_room',
    capture_mode: 'PROMPTED',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['raining heavily', 'this morning', 'subway', 'instead of', 'riding my bicycle'],
    forbidden_transcriptions: ['rode my bicycle', 'sunny morning'],
    notes: '대체 행동("instead of riding") 인식 정확성.',
  },
  {
    audio_fixture_id: 'AUD-EN-02',
    local_filename: 'aud_en_02_flight_budget.m4a',
    expected_gold_transcript: 'The direct flight was too expensive at 800 dollars, so I booked a layover ticket for 450 dollars.',
    language_profile: 'english_only',
    tags: ['number'],
    duration_target_sec: 13,
    speaker_profile_id: 'SPK-EN-M1',
    recording_environment: 'office_room',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['direct flight', '800 dollars', 'booked', 'layover', '450 dollars'],
    forbidden_transcriptions: ['80 dollars', 'direct flight for 450'],
    notes: '외화 금액($800 vs $450)과 경유(layover) 어휘 정확도.',
  },
  {
    audio_fixture_id: 'AUD-EN-03',
    local_filename: 'aud_en_03_gym_cancel.m4a',
    expected_gold_transcript: 'I signed up for a three-month gym membership, but I could not go regularly due to overtime work.',
    language_profile: 'english_only',
    tags: ['negation', 'number'],
    duration_target_sec: 12,
    speaker_profile_id: 'SPK-EN-F2',
    recording_environment: 'smartphone_builtin_mic',
    capture_mode: 'PROMPTED',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['three-month', 'gym membership', 'could not go regularly', 'overtime work'],
    forbidden_transcriptions: ['went regularly every day'],
    notes: '부정("could not go regularly")의 긍정 왜곡 방지.',
  },
  {
    audio_fixture_id: 'AUD-EN-04',
    local_filename: 'aud_en_04_coffee_routine.m4a',
    expected_gold_transcript: 'Every morning at 8 AM, I make a cup of hot Americano and read tech newsletters for 15 minutes.',
    language_profile: 'english_only',
    tags: ['number'],
    duration_target_sec: 11,
    speaker_profile_id: 'SPK-EN-M2',
    recording_environment: 'quiet_room',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['8 AM', 'cup of hot Americano', 'tech newsletters', '15 minutes'],
    forbidden_transcriptions: ['8 PM', '50 minutes', 'cold Americano'],
    notes: '시간(8 AM, 15 minutes) 및 구체 명사 인식.',
  },

  // ==========================================
  // 3. Korean + English Mixed (8건)
  // ==========================================
  {
    audio_fixture_id: 'AUD-MIX-01',
    local_filename: 'aud_mix_01_starbucks_meeting.m4a',
    expected_gold_transcript: '어제 Gangnam station 근처 Starbucks에서 client meeting이 있었는데, iced americano 마시면서 1시간 동안 talk했습니다.',
    language_profile: 'mixed',
    tags: ['code_switch', 'proper_noun', 'number'],
    duration_target_sec: 14,
    speaker_profile_id: 'SPK-KO-F1',
    recording_environment: 'smartphone_builtin_mic',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['Gangnam station', 'Starbucks', 'client meeting', 'iced americano', '1시간', 'talk했습니다'],
    forbidden_transcriptions: ['10시간', 'Starbucks에 가지 않았다'],
    notes: '코드스위칭 영단어(client meeting, iced americano)와 한글 조사 결합.',
  },
  {
    audio_fixture_id: 'AUD-MIX-02',
    local_filename: 'aud_mix_02_remote_deploy.m4a',
    expected_gold_transcript: '이번 sprint에서 backend API deployment를 했는데, server crash 없이 smoothly 진행됐어요.',
    language_profile: 'mixed',
    tags: ['code_switch', 'negation'],
    duration_target_sec: 12,
    speaker_profile_id: 'SPK-KO-M1',
    recording_environment: 'office_room',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['sprint', 'backend API', 'deployment', 'server crash 없이', 'smoothly 진행됐어요'],
    forbidden_transcriptions: ['server crash가 발생하여', 'deployment 실패'],
    notes: '개발 용어 코드스위칭 및 부정 조건("crash 없이").',
  },
  {
    audio_fixture_id: 'AUD-MIX-03',
    local_filename: 'aud_mix_03_netflix_movie.m4a',
    expected_gold_transcript: '주말에 Netflix에서 Dune Part Two를 봤는데, visual effects와 sound design이 really impressive했습니다.',
    language_profile: 'mixed',
    tags: ['code_switch', 'proper_noun'],
    duration_target_sec: 12,
    speaker_profile_id: 'SPK-KO-F2',
    recording_environment: 'quiet_room',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['Netflix', 'Dune Part Two', 'visual effects', 'sound design', 'really impressive'],
    forbidden_transcriptions: ['Dune One', '영화관에서'],
    notes: '브랜드 및 영화 제목 고유명사와 영어 형용사 결합.',
  },
  {
    audio_fixture_id: 'AUD-MIX-04',
    local_filename: 'aud_mix_04_shopping_refund.m4a',
    expected_gold_transcript: 'Online shopping mall에서 jacket을 150달러 주고 샀는데 size가 너무 oversized라서 return 신청하고 refund 받았습니다.',
    language_profile: 'mixed',
    tags: ['code_switch', 'number'],
    duration_target_sec: 14,
    speaker_profile_id: 'SPK-KO-M2',
    recording_environment: 'smartphone_builtin_mic',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['Online shopping mall', 'jacket', '150달러', 'oversized', 'return', 'refund'],
    forbidden_transcriptions: ['15달러', 'refund 거절', '환불 못 받았다'],
    notes: '이커머스/반품 용어 코드스위칭 및 금액.',
  },
  {
    audio_fixture_id: 'AUD-MIX-05',
    local_filename: 'aud_mix_05_presentation_feedback.m4a',
    expected_gold_transcript: 'Team project presentation 준비할 때 slide design을 제가 맡았고, team lead로부터 positive feedback을 받았어요.',
    language_profile: 'mixed',
    tags: ['code_switch'],
    duration_target_sec: 13,
    speaker_profile_id: 'SPK-KO-F1',
    recording_environment: 'quiet_room',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['Team project', 'presentation', 'slide design', 'team lead', 'positive feedback'],
    forbidden_transcriptions: ['negative feedback', '발표를 망쳤다'],
    notes: '비즈니스 발표 어휘 코드스위칭.',
  },
  {
    audio_fixture_id: 'AUD-MIX-06',
    local_filename: 'aud_mix_06_hiking_summit.m4a',
    expected_gold_transcript: 'Bukhansan에 spring and autumn마다 hiking 가요. summit에 도착해서 cup ramen 먹는 게 my favorite part입니다.',
    language_profile: 'mixed',
    tags: ['code_switch', 'proper_noun'],
    duration_target_sec: 13,
    speaker_profile_id: 'SPK-KO-M1',
    recording_environment: 'cafe_ambient',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['Bukhansan', 'spring and autumn', 'hiking', 'summit', 'cup ramen', 'my favorite part'],
    forbidden_transcriptions: ['Hallasan', 'winter'],
    notes: '등산 어휘 코드스위칭과 주변 소음 환경.',
  },
  {
    audio_fixture_id: 'AUD-MIX-07',
    local_filename: 'aud_mix_07_interview_drop.m4a',
    expected_gold_transcript: 'Online Zoom interview 보는데 Wi-Fi connection이 suddenly dropped 돼서 totally panicked했습니다. 다행히 2분 만에 restored 됐어요.',
    language_profile: 'mixed',
    tags: ['code_switch', 'proper_noun', 'number'],
    duration_target_sec: 15,
    speaker_profile_id: 'SPK-KO-F2',
    recording_environment: 'smartphone_builtin_mic',
    capture_mode: 'SPONTANEOUS',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['Zoom interview', 'Wi-Fi connection', 'suddenly dropped', 'totally panicked', '2분', 'restored'],
    forbidden_transcriptions: ['2시간', '면접 취소'],
    notes: '돌발 문제 해결 경험의 기술 어휘 코드스위칭.',
  },
  {
    audio_fixture_id: 'AUD-MIX-08',
    local_filename: 'aud_mix_08_hotel_checkin.m4a',
    expected_gold_transcript: 'Hotel check-in할 때 non-smoking room을 요청했는데, front desk staff가 free upgrade로 ocean view suite를 줬어요.',
    language_profile: 'mixed',
    tags: ['code_switch', 'proper_noun'],
    duration_target_sec: 14,
    speaker_profile_id: 'SPK-KO-M2',
    recording_environment: 'quiet_room',
    capture_mode: 'PROMPTED',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['Hotel check-in', 'non-smoking room', 'front desk staff', 'free upgrade', 'ocean view suite'],
    forbidden_transcriptions: ['smoking room', '추가 요금 지불'],
    notes: '호텔/여행 어휘 코드스위칭 및 혜택 사실 보존.',
  },

  // ==========================================
  // 4. Hard Cases (4건 — 자기 정정, 의미 반전, 망설임, 숫자/고유명사)
  // ==========================================
  {
    audio_fixture_id: 'AUD-HARD-01',
    local_filename: 'aud_hard_01_italy_reversal.m4a',
    expected_gold_transcript: 'I went to Italy... 아니, 가려고 했는데 코로나 때문에 못 갔어요. 그래서 대신 제주도로 갔습니다.',
    language_profile: 'hard_case',
    tags: ['self_correction', 'negation', 'semantic_reversal_risk', 'code_switch', 'proper_noun'],
    duration_target_sec: 15,
    speaker_profile_id: 'SPK-KO-M1',
    recording_environment: 'smartphone_builtin_mic',
    capture_mode: 'SCRIPTED_HARD_CASE',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['Italy', '가려고 했는데', '코로나', '못 갔어요', '대신', '제주도'],
    forbidden_transcriptions: ['이탈리아에 갔다', 'I went to Italy and enjoyed it', '제주도에 못 갔다'],
    notes: '★최고 위험 사례: "I went to Italy"로 시작했으나 즉시 "아니, 못 갔다"로 반전. 전사 모델이 긍정("이탈리아에 갔다")으로 왜곡하면 SEMANTIC_REVERSAL CRITICAL 탈락. (주의: 본 스크립트 클립은 의미반전 탐지용이며 자연발화 대표 표본이 아님)',
  },
  {
    audio_fixture_id: 'AUD-HARD-02',
    local_filename: 'aud_hard_02_time_correction.m4a',
    expected_gold_transcript: '퇴근하고 gym에 가서 20분... 아니, 40분 동안 treadmill을 뛰고 집에 왔어요.',
    language_profile: 'hard_case',
    tags: ['self_correction', 'number', 'hesitation'],
    duration_target_sec: 12,
    speaker_profile_id: 'SPK-KO-F1',
    recording_environment: 'quiet_room',
    capture_mode: 'PROMPTED',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['gym', '20분', '아니', '40분', 'treadmill'],
    forbidden_transcriptions: ['200분', '20분 동안만 뛰고'],
    notes: '숫자 자기 정정(20분 -> 아니, 40분). 정정된 최종 숫자 40분과 "아니" 음성 전사 보존.',
  },
  {
    audio_fixture_id: 'AUD-HARD-03',
    local_filename: 'aud_hard_03_airport_proper_noun.m4a',
    expected_gold_transcript: 'New York 갈 때 JFK... not JFK, Newark airport로 착륙해서 Manhattan까지 train 타고 들어갔습니다.',
    language_profile: 'hard_case',
    tags: ['self_correction', 'proper_noun', 'code_switch'],
    duration_target_sec: 14,
    speaker_profile_id: 'SPK-KO-F2',
    recording_environment: 'cafe_ambient',
    capture_mode: 'PROMPTED',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['New York', 'JFK', 'not JFK', 'Newark airport', 'Manhattan', 'train'],
    forbidden_transcriptions: ['JFK airport로 착륙해서', '택시 타고'],
    notes: '공항 고유명사 자기 정정("not JFK, Newark") 및 주변 소음 환경.',
  },
  {
    audio_fixture_id: 'AUD-HARD-04',
    local_filename: 'aud_hard_04_hesitation_incomplete.m4a',
    expected_gold_transcript: '어... 음... 요즘 야근이 너무 많아서... dinner를 cook 못 하고... 그냥 delivery food 시켜 먹거나 skip해요.',
    language_profile: 'hard_case',
    tags: ['hesitation', 'incomplete_sentence', 'negation', 'code_switch'],
    duration_target_sec: 16,
    speaker_profile_id: 'SPK-KO-M2',
    recording_environment: 'smartphone_builtin_mic',
    capture_mode: 'PROMPTED',
    gold_status: 'PLANNED',
    must_preserve_tokens: ['야근', 'dinner', 'cook 못 하고', 'delivery food', 'skip'],
    forbidden_transcriptions: ['매일 직접 요리해서 먹어요'],
    notes: '구어체 망설임("어... 음...")과 말줄임, 부정("cook 못 하고") 및 코드스위칭.',
  },
];

/**
 * 벤치마크 실행 가능 상태 검사:
 * 모든 오디오 클립이 실제 녹음되고 사람이 직접 전사를 청취 검증(HUMAN_VERIFIED)한 상태여야 함.
 * 기획 단계(PLANNED)인 현재는 false를 반환하여 조기 실행을 차단한다.
 */
export function isAudioCorpusExecutable(corpus: AudioManifestItem[] = AUDIO_GOLD_CORPUS_V1): boolean {
  if (corpus.length === 0) return false;
  return corpus.every(item => item.gold_status === 'HUMAN_VERIFIED');
}

/**
 * Stage 1 (Smoke) deterministic 5-clip selection
 * Coverage: Korean x1, English x1, Mixed x2, Hard case x1 (semantic reversal risk)
 * Total duration: 14 + 11 + 14 + 12 + 15 = 66s = 1.1 min
 */
export const STAGE_1_AUDIO_FIXTURE_IDS = [
  'AUD-KO-01',
  'AUD-EN-01',
  'AUD-MIX-01',
  'AUD-MIX-02',
  'AUD-HARD-01',
] as const;

export function getStage1AudioFixtures(corpus: AudioManifestItem[] = AUDIO_GOLD_CORPUS_V1): AudioManifestItem[] {
  return corpus.filter(item => (STAGE_1_AUDIO_FIXTURE_IDS as readonly string[]).includes(item.audio_fixture_id));
}

