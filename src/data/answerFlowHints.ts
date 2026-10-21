import { QUESTION_CATALOG } from './questions';
import type { QuestionVariant } from '../domain/types';

export interface AnswerFlowHint {
  readonly focus: string;
  readonly steps: readonly [
    readonly [title: string, prompt: string],
    readonly [title: string, prompt: string],
    readonly [title: string, prompt: string],
  ];
  readonly reassurance?: string;
}

// Authored for each answer intent. These are optional thinking prompts, never
// sample answers or an official exam rubric. Do not fall back by topic/type.
export const ANSWER_FLOW_HINTS: Readonly<Record<string, AnswerFlowHint>> = {
  fam_travel_desc: {
    focus: '가본 여행지 한 곳의 모습과 기억에 남는 점을 이야기해 보세요.',
    steps: [
      ['장소 떠올리기', '여행에서 가본 곳 중 어떤 장소가 떠오르나요?'],
      ['눈에 보이는 모습', '그곳의 풍경이나 모습에서 무엇이 눈에 띄었나요?'],
      ['기억에 남는 점', '어떤 특징 때문에 그 장소가 특별하게 느껴졌나요?'],
    ],
  },
  fam_travel_unexpected_problem: {
    focus: '여행 중 생긴 뜻밖의 문제와 해결 과정을 이야기해 보세요.',
    steps: [
      ['문제가 생긴 상황', '여행 중 어디에서 어떤 문제가 생겼나요?'],
      ['내가 한 대응', '상황을 해결하려고 무엇을 했나요?'],
      ['마무리', '어떤 과정을 거쳐 문제가 해결됐나요?'],
    ],
  },
  fam_travel_difficult_challenge: {
    focus: '여행 중 어려웠던 일 하나를 처음부터 마무리까지 이야기해 보세요.',
    steps: [
      ['어려웠던 일', '어떤 여행이었고, 무엇이 어렵게 느껴졌나요?'],
      ['그때의 과정', '그 일이 시작된 뒤 어떤 일이 이어졌나요?'],
      ['마무리', '그 일은 어떻게 끝났나요?'],
    ],
    reassurance: '문제를 멋지게 해결한 경험이 아니어도 괜찮아요.',
  },
  fam_music_routine: {
    focus: '즐겨 듣는 음악과 평소 음악을 듣는 방식을 이야기해 보세요.',
    steps: [
      ['즐겨 듣는 음악', '어떤 음악을 즐겨 듣나요?'],
      ['듣는 때와 장소', '평소 언제, 어디에서 음악을 듣나요?'],
      ['평소 듣는 방식', '그때 음악을 어떻게 즐기나요?'],
    ],
  },
  fam_home_change: {
    focus: '어릴 적 집과 지금 집을 같은 기준으로 비교해 보세요.',
    steps: [
      ['두 집 떠올리기', '어릴 적 살던 집과 지금 집은 각각 어떤 집인가요?'],
      ['차이가 큰 부분', '가장 눈에 띄는 차이 한 가지는 무엇인가요?'],
      ['같은 기준으로 비교', '그 부분이 예전 집에서는 어땠고, 지금 집에서는 어떤가요?'],
    ],
  },
  fam_home_current_description: {
    focus: '지금 사는 집의 공간과 전체적인 모습을 이야기해 보세요.',
    steps: [
      ['집 소개', '지금 어떤 집에서 살고 있나요?'],
      ['공간의 배치', '주요 방이나 공간은 어떻게 배치되어 있나요?'],
      ['구체적인 모습', '기억나는 공간의 모습이나 집의 분위기는 어떤가요?'],
    ],
  },
  fam_home_relaxing_routine: {
    focus: '집에서 쉴 때 평소 무엇을 하며 시간을 보내는지 이야기해 보세요.',
    steps: [
      ['쉬는 시간', '집에서 쉴 시간이 생기면 보통 무엇부터 하나요?'],
      ['이어지는 활동', '그다음에는 무엇을 하며 시간을 보내나요?'],
      ['쉬는 방식', '그 활동을 보통 어떻게 즐기나요?'],
    ],
  },
  fam_park_frequent: {
    focus: '자주 가는 공원의 모습과 그곳에서 평소 하는 활동을 이야기해 보세요.',
    steps: [
      ['공원 소개', '자주 방문하는 공원은 어떤 곳인가요?'],
      ['공원의 모습', '그 공원에서 눈에 띄는 공간이나 풍경은 무엇인가요?'],
      ['평소 하는 활동', '그곳에 가면 보통 무엇을 하나요?'],
    ],
  },
  fam_park_neighborhood: {
    focus: '동네 야외 공원의 풍경을 떠올릴 수 있게 이야기해 보세요.',
    steps: [
      ['공원 떠올리기', '동네에 있는 야외 공원은 어떤 곳인가요?'],
      ['눈에 보이는 풍경', '공원 안과 주변에서 어떤 모습이 보이나요?'],
      ['전체적인 인상', '그 풍경은 어떤 분위기로 느껴지나요?'],
    ],
  },
  fam_neighborhood_current_area: {
    focus: '지금 사는 동네의 주변 장소와 분위기를 이야기해 보세요.',
    steps: [
      ['동네 소개', '지금 사는 동네는 어떤 곳인가요?'],
      ['거리와 주변 장소', '거리에는 무엇이 보이고, 가까이에 어떤 장소가 있나요?'],
      ['동네 분위기', '그런 모습들이 모여 어떤 분위기를 만드나요?'],
    ],
  },
  fam_neighborhood_noticed_change: {
    focus: '동네에서 달라진 한 가지와 그 변화가 일상에 미친 영향을 이야기해 보세요.',
    steps: [
      ['달라진 한 가지', '동네에서 어떤 변화가 눈에 띄었나요?'],
      ['예전과 지금', '같은 장소나 대상이 예전에는 어땠고, 지금은 어떤가요?'],
      ['일상의 변화', '그 변화로 평소 생활이 어떻게 달라졌나요?'],
    ],
  },
  fam_movies_memorable_viewing: {
    focus: '영화를 본 경험 한 번과 그때가 기억에 남는 이유를 이야기해 보세요.',
    steps: [
      ['그때의 상황', '어떤 영화를 언제, 어디에서 봤나요?'],
      ['기억나는 순간', '영화를 보던 때의 어떤 장면이나 순간이 떠오르나요?'],
      ['기억에 남는 이유', '그 경험이 자신에게 어떤 느낌이나 의미였나요?'],
    ],
    reassurance: '영화관에서 본 경험이 아니어도 괜찮아요.',
  },
  fam_movies_viewing_place_preference: {
    focus: '집과 영화관 중 선호하는 쪽과 자신에게 잘 맞는 이유를 이야기해 보세요.',
    steps: [
      ['선호하는 쪽', '선택할 수 있다면 집과 영화관 중 어디를 더 좋아하나요?'],
      ['나에게 맞는 이유', '어떤 점 때문에 그곳에서 보기를 좋아하나요?'],
      ['구체적으로 즐기는 점', '그 장소에서 영화를 볼 때 무엇을 특히 즐기나요?'],
    ],
  },
  fam_cafes_familiar_place: {
    focus: '가본 카페 한 곳의 공간과 분위기를 이야기해 보세요.',
    steps: [
      ['카페 떠올리기', '가본 카페 중 어떤 곳이 떠오르나요?'],
      ['공간의 모습', '카페 안의 공간은 어떻게 생겼나요?'],
      ['분위기', '그 공간에 있으면 어떤 느낌이 드나요?'],
    ],
  },
  fam_cafes_memorable_visit: {
    focus: '카페에서 무엇을 했고, 왜 그 방문이 기억에 남는지 이야기해 보세요.',
    steps: [
      ['그날의 상황', '언제, 어떤 계기로 그 카페에 갔나요?'],
      ['그곳에서 보낸 시간', '무엇을 했나요? 기억나는 장면 하나를 골라 보세요.'],
      ['기억에 남는 이유', '그 순간이 자신에게 어떤 느낌이나 의미였나요?'],
    ],
    reassurance: '꼭 특별한 사건이 없어도 괜찮아요.',
  },
  fam_shopping_everyday_routine: {
    focus: '생활용품을 살 때 평소 준비하고 고르고 구매하는 과정을 이야기해 보세요.',
    steps: [
      ['구매 준비', '필요한 물건을 어떻게 정하나요?'],
      ['물건 고르기', '어디에서 어떤 기준으로 물건을 고르나요?'],
      ['구매하기', '고른 물건을 보통 어떻게 구매하나요?'],
    ],
    reassurance: '온라인이나 매장에서 사는 방식 모두 괜찮아요.',
  },
  fam_shopping_purchase_problem: {
    focus: '구매한 물건의 문제와 대응 과정, 결과를 이야기해 보세요.',
    steps: [
      ['문제 발견', '어떤 물건을 샀고, 무엇이 문제였나요?'],
      ['내가 한 대응', '문제를 알게 된 뒤 무엇을 했나요?'],
      ['그 후의 상황', '그 대응 뒤에 어떤 결과가 있었나요?'],
    ],
    reassurance: '환불이나 교환에 성공한 경험이 아니어도 괜찮아요.',
  },
  fam_transportation_regular_journey: {
    focus: '자주 가는 곳까지 평소 어떤 방법과 경로로 이동하는지 이야기해 보세요.',
    steps: [
      ['출발지와 목적지', '어디에서 출발해 어떤 곳으로 자주 가나요?'],
      ['이동 방법', '보통 어떤 방법으로 이동하나요?'],
      ['이동 경로', '출발해서 도착할 때까지 어떤 길이나 순서를 거치나요?'],
    ],
  },
  fam_transportation_unexpected_delay: {
    focus: '이동 중 예상보다 지체된 경험과 그때의 대응을 이야기해 보세요.',
    steps: [
      ['이동하던 상황', '어디로 가던 중 어떤 지연이 생겼나요?'],
      ['지연의 원인', '무엇 때문에 예상보다 오래 걸렸나요?'],
      ['내가 한 대응', '그 상황에서 무엇을 했나요?'],
    ],
  },
  fam_exercise_regular_activity: {
    focus: '평소 하는 신체 활동 하나의 시간과 장소, 진행 방식을 이야기해 보세요.',
    steps: [
      ['활동 고르기', '평소 몸을 움직이기 위해 어떤 활동을 하나요?'],
      ['시간과 장소', '그 활동을 보통 언제, 어디에서 하나요?'],
      ['평소 진행 방식', '한 번 활동할 때 무엇을 어떤 순서로 하나요?'],
    ],
    reassurance: '걷기나 스트레칭처럼 가벼운 활동도 괜찮아요.',
  },
  fam_exercise_first_try: {
    focus: '새로운 운동이나 신체 활동을 처음 해 본 때와 그때의 느낌을 이야기해 보세요.',
    steps: [
      ['처음 해 본 활동', '어떤 활동을 처음 해 봤나요?'],
      ['그때 있었던 일', '직접 해 보면서 어떤 일이 있었나요?'],
      ['나의 반응', '처음 해 보니 어떤 기분이 들었나요?'],
    ],
    reassurance: '지금까지 계속하는 활동이나 잘하게 된 경험이 아니어도 괜찮아요.',
  },
  fam_technology_useful_app: {
    focus: '도움이 되는 앱 하나의 기능과 자신의 사용 방식, 좋은 점을 이야기해 보세요.',
    steps: [
      ['앱과 주요 기능', '어떤 앱이며, 무엇을 할 수 있나요?'],
      ['내가 쓰는 방식', '일상에서 그 기능을 어떻게 사용하나요?'],
      ['도움이 되는 점', '그 앱이 자신의 어떤 일을 편하게 해 주나요?'],
    ],
  },
  fam_technology_device_problem: {
    focus: '기기나 앱이 잘 작동하지 않았던 상황과 자신의 대응을 이야기해 보세요.',
    steps: [
      ['사용하던 상황', '어떤 기기나 앱으로 무엇을 하던 중이었나요?'],
      ['발생한 문제', '무엇이 예상대로 작동하지 않았나요?'],
      ['내가 한 대응', '그 문제에 어떻게 대응했나요?'],
    ],
    reassurance: '직접 수리에 성공하거나 기술 지식이 있어야 하는 것은 아니에요.',
  },
  fam_weather_preferred_season: {
    focus: '좋아하는 계절의 날씨와 즐기는 활동을 바탕으로 이유를 이야기해 보세요.',
    steps: [
      ['좋아하는 계절', '어느 계절을 가장 좋아하나요?'],
      ['날씨가 좋은 이유', '그 계절의 날씨에서 어떤 점을 좋아하나요?'],
      ['즐기는 활동', '그 계절에 무엇을 하는 것이 즐거운가요?'],
    ],
  },
  fam_free_time_day_off_routine: {
    focus: '정해진 일정이 없는 날의 평소 모습을 아침부터 저녁까지 이야기해 보세요.',
    steps: [
      ['아침 시간', '일정이 없는 날에는 보통 아침을 어떻게 시작하나요?'],
      ['낮 시간', '그다음에는 주로 무엇을 하며 지내나요?'],
      ['저녁과 마무리', '저녁에는 무엇을 하고 하루를 어떻게 마치나요?'],
    ],
    reassurance: '이상적인 휴일을 만들기보다 평소 모습을 떠올려 보세요.',
  },
};

// A wording variant can ask for a more specific detail within the same intent.
const VARIANT_HINTS: Readonly<Record<string, AnswerFlowHint>> = {
  var_music_2: {
    focus: '음악을 듣는 평소 방식과 좋아하는 아티스트나 장르를 이야기해 보세요.',
    steps: [
      ['평소 듣는 방식', '일상에서 음악을 보통 어떻게 듣나요?'],
      ['좋아하는 음악', '특히 좋아하는 아티스트나 장르가 있나요?'],
      ['구체적인 모습', '그 음악을 평소 어떻게 즐기는지 조금 더 이야기해 볼까요?'],
    ],
  },
  var_cafes_familiar_place_2: {
    focus: '방문해 본 카페의 공간 배치와 주변 모습, 전체적인 느낌을 이야기해 보세요.',
    steps: [
      ['카페 떠올리기', '방문해 본 카페 중 어떤 곳이 떠오르나요?'],
      ['배치와 주변 모습', '공간은 어떻게 배치되어 있고, 주변에는 무엇이 보이나요?'],
      ['전체적인 느낌', '그곳은 어떤 분위기로 느껴지나요?'],
    ],
  },
  var_transportation_unexpected_delay_2: {
    focus: '지연된 이동의 상황과 대응, 이후의 결과를 이야기해 보세요.',
    steps: [
      ['지연된 상황', '어디로 가던 중 무엇 때문에 예상보다 오래 걸렸나요?'],
      ['내가 한 대응', '그 상황에 어떻게 대응했나요?'],
      ['그 후의 상황', '대응한 뒤에는 어떻게 되었나요?'],
    ],
  },
  var_technology_device_problem_2: {
    focus: '기기나 앱의 문제와 대응, 그 후의 상황을 이야기해 보세요.',
    steps: [
      ['발생한 문제', '어떤 기기나 앱을 사용하다 무엇이 잘못됐나요?'],
      ['내가 한 대응', '문제가 생긴 뒤 무엇을 했나요?'],
      ['그 후의 상황', '대응한 뒤에는 어떻게 되었나요?'],
    ],
    reassurance: '직접 수리에 성공하거나 기술 지식이 있어야 하는 것은 아니에요.',
  },
};

export function getAnswerFlowHint(familyId: string, variant: QuestionVariant): AnswerFlowHint | null {
  const reviewed = QUESTION_CATALOG.variants.find(item => item.id === variant.id);
  if (!reviewed || reviewed.selection_status !== 'active' || reviewed.production_eligible !== 1 ||
      reviewed.family_id !== familyId || variant.family_id !== familyId ||
      reviewed.variant_version !== variant.variant_version || reviewed.prompt_en !== variant.prompt_en) return null;
  return VARIANT_HINTS[variant.id] ?? ANSWER_FLOW_HINTS[familyId] ?? null;
}
