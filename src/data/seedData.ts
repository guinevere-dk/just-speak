import { IDatabase } from './databaseInterface';
import { CatalogFamily, CatalogVariant, QuestionCatalog, assertQuestionCatalog } from '../domain/questionCatalog';
import { syncQuestionCatalog } from './syncQuestionCatalog';

// Family = reusable answer intent; Variant = alternate prompt for that intent.
// Topic is classification only. Retired rows are historical evidence, not aliases.
// Review every active prompt against answer_intent before adding it to a Family.
export const SEED_FAMILIES: CatalogFamily[] = [
  {
    id: 'fam_travel_desc',
    answer_intent: 'Describe one memorable visited travel destination and its distinctive features.',
    selection_status: 'active',
    title_ko: '기억에 남는 여행 장소 묘사',
    topic: 'travel',
    task_type: 'description',
    version: 1,
  },
  {
    id: 'fam_travel_exp',
    answer_intent: 'Narrate one problem or difficult challenge during travel, its events and outcome.',
    selection_status: 'active',
    title_ko: '여행 중 겪은 뜻밖의 문제와 해결',
    topic: 'travel',
    task_type: 'experience',
    version: 1,
  },
  {
    id: 'fam_music_routine',
    answer_intent: 'Describe habitual music listening and preferred genres or artists.',
    selection_status: 'active',
    title_ko: '음악 감상 습관과 좋아하는 장르',
    topic: 'music',
    task_type: 'description',
    version: 1,
  },
  {
    id: 'fam_park_routine',
    answer_intent: 'Legacy mixed park scope; preserve original notes without automatic cross-prompt reuse.',
    selection_status: 'retired',
    title_ko: '자주 가는 공원과 그곳에서 하는 활동',
    topic: 'park',
    task_type: 'description',
    version: 1,
  },
  {
    id: 'fam_home_change',
    answer_intent: 'Compare the childhood home with the current home using their key differences.',
    selection_status: 'active',
    title_ko: '현재 집과 어릴 적 살던 집의 비교',
    topic: 'home',
    task_type: 'comparison',
    version: 1,
  },
  {
    id: 'fam_park_frequent',
    title_ko: '자주 방문하는 공원과 평소 활동',
    topic: 'park',
    task_type: 'description',
    version: 1,
    answer_intent: 'Describe the park the learner frequently visits and their usual activities there; it need not be local.',
    selection_status: 'active',
  },
  {
    id: 'fam_park_neighborhood',
    title_ko: '동네 야외 공원의 풍경',
    topic: 'park',
    task_type: 'description',
    version: 1,
    answer_intent: 'Describe the scenery of an outdoor park in the learner\'s neighborhood; frequent visits are not assumed.',
    selection_status: 'active',
  },
];

export const SEED_VARIANTS: CatalogVariant[] = [
  {
    id: 'var_travel_desc_1',
    answer_task: 'Memorable visited place: appearance and personal significance.',
    selection_status: 'active',
    family_id: 'fam_travel_desc',
    prompt_en: 'Tell me about a memorable place you visited on a trip. What does it look like and why is it special?',
    meaning_ko: '여행에서 가본 곳 중 기억에 남는 장소를 묘사해 주세요. 어떤 모습이고 왜 특별한가요?',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
  {
    id: 'var_travel_desc_2',
    answer_task: 'Impressive travel destination: description and memorable features.',
    selection_status: 'active',
    family_id: 'fam_travel_desc',
    prompt_en: 'Describe a travel destination that left a deep impression on you. What stands out in your memory?',
    meaning_ko: '깊은 인상을 남긴 여행지를 묘사해 주세요. 기억에 가장 남는 것은 무엇인가요?',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
  {
    id: 'var_travel_exp_1',
    answer_task: 'Unexpected travel problem and how it was resolved.',
    selection_status: 'active',
    family_id: 'fam_travel_exp',
    prompt_en: 'Talk about an unexpected problem you experienced while traveling. How did you resolve the situation?',
    meaning_ko: '여행 중 겪었던 뜻밖의 문제에 대해 이야기해 주세요. 그 상황을 어떻게 해결했나요?',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
  {
    id: 'var_travel_exp_2',
    answer_task: 'Difficult travel challenge: events from beginning to outcome.',
    selection_status: 'active',
    family_id: 'fam_travel_exp',
    prompt_en: 'Have you ever faced a difficult challenge during a trip? Tell me what happened from start to finish.',
    meaning_ko: '여행 중에 어려운 일을 겪은 적이 있나요? 처음부터 끝까지 어떤 일이 있었는지 말씀해 주세요.',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
  {
    id: 'var_music_1',
    answer_task: 'Preferred music and usual listening time/place.',
    selection_status: 'active',
    family_id: 'fam_music_routine',
    prompt_en: 'What kind of music do you like listening to? When and where do you usually listen to music?',
    meaning_ko: '어떤 종류의 음악을 즐겨 듣나요? 주로 언제 어디서 음악을 듣나요?',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
  {
    id: 'var_music_2',
    answer_task: 'Listening routine with preferred artists or genres.',
    selection_status: 'active',
    family_id: 'fam_music_routine',
    prompt_en: 'Tell me about your music listening routine. Do you have any favorite artists or specific genres?',
    meaning_ko: '음악 감상 일과에 대해 이야기해 주세요. 특별히 좋아하는 아티스트나 장르가 있나요?',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
  {
    id: 'var_park_1',
    answer_task: 'Frequently visited park and usual activities, not necessarily in the neighborhood.',
    selection_status: 'retired',
    family_id: 'fam_park_routine',
    prompt_en: 'Describe a park you frequently visit. What activities do you typically do when you go there?',
    meaning_ko: '자주 방문하는 공원을 묘사해 주세요. 그곳에 가면 주로 어떤 활동을 하나요?',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
  {
    id: 'var_park_2',
    answer_task: 'Neighborhood outdoor park and scenery, not necessarily a frequently visited park.',
    selection_status: 'retired',
    family_id: 'fam_park_routine',
    prompt_en: 'Tell me about the outdoor park in your neighborhood. What does the scenery look like?',
    meaning_ko: '동네에 있는 야외 공원에 대해 말씀해 주세요. 주변 풍경은 어떤 모습인가요?',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
  {
    id: 'var_home_comp_1',
    answer_task: 'Compare childhood and current homes through key differences.',
    selection_status: 'active',
    family_id: 'fam_home_change',
    prompt_en: 'Compare the home you lived in as a child to the home you live in now. What are the key differences?',
    meaning_ko: '어릴 적 살던 집과 현재 살고 있는 집을 비교해 주세요. 가장 큰 차이점은 무엇인가요?',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
  {
    id: 'var_home_comp_2',
    answer_task: 'Describe differences between childhood and current homes.',
    selection_status: 'active',
    family_id: 'fam_home_change',
    prompt_en: 'What noticeable changes exist between your childhood house and your current living space?',
    meaning_ko: '어릴 적 살던 가옥과 현재의 주거 공간 사이에 어떤 눈에 띄는 변화가 있나요?',
    variant_version: 1,
    source_type: 'original_development_fixture',
    review_status: 'development_only',
    production_eligible: 0,
  },
];

// Preserve the exact old prompts under NEW IDs in the corrected Families.
// The replacement link documents catalog review only; historical lookup never follows it.
for (const [oldId, newId, familyId] of [
  ['var_park_1', 'var_park_frequent_1', 'fam_park_frequent'],
  ['var_park_2', 'var_park_neighborhood_1', 'fam_park_neighborhood'],
]) {
  const previous = SEED_VARIANTS.find(variant => variant.id === oldId)!;
  SEED_VARIANTS.push({ ...previous, id: newId, family_id: familyId, selection_status: 'active', replaces_variant_id: oldId });
}

export const QUESTION_CATALOG: QuestionCatalog = { families: SEED_FAMILIES, variants: SEED_VARIANTS };
assertQuestionCatalog(QUESTION_CATALOG);
export const ACTIVE_QUESTION_FAMILIES = SEED_FAMILIES.filter(family => family.selection_status === 'active');
export const ACTIVE_QUESTION_VARIANTS = SEED_VARIANTS.filter(variant => variant.selection_status === 'active');

export const DEV_SAMPLE_ANSWERS: Record<string, { story: string; script: string }> = {
  fam_travel_desc: {
    story: '작년 가을에 제주도 우도에 다녀왔는데, 바다가 에메랄드빛이고 바람이 시원해서 산책하기 정말 좋았습니다.',
    script: 'I visited Udo Island in Jeju last autumn. The ocean was a brilliant emerald green, and the ocean breeze was incredibly refreshing. Walking along the coastline made me feel completely relaxed and happy.',
  },
  fam_travel_exp: {
    story: '기차역에서 가방을 두고 내렸다가 역무원과 경찰의 도움으로 분실물 보관소에서 30분 만에 안전하게 찾았던 경험이 있습니다.',
    script: 'Once during a trip, I accidentally left my backpack on the train. I was in a state of panic at first, but station staff guided me to the lost and found center. Luckily, a passenger had turned it in, and I retrieved it safely within thirty minutes.',
  },
  fam_music_routine: {
    story: '출퇴근길에 어쿠스틱 인디 팝 음악을 주로 듣습니다. 가사가 편안하고 멜로디가 차분해서 스트레스가 풀려요.',
    script: 'I usually listen to acoustic and indie pop music during my daily commute. The calm melodies and relatable lyrics really help me unwind after a long day.',
  },
  fam_park_routine: {
    story: '집 근처 호수공원에 주말마다 가는데, 둘레길이 잘 되어 있어서 조깅을 하거나 벤치에서 커피를 마십니다.',
    script: 'Every weekend, I visit the lakeside park near my apartment. The walking trails are well maintained, so I enjoy light jogging or just sitting on a bench sipping warm coffee.',
  },
  fam_home_change: {
    story: '어릴 적에는 마당이 있는 붉은 벽돌 주택에 살았는데 지금은 고층 아파트에 살고 있어서 엘리베이터가 있어 편리하지만 마당이 그립기도 합니다.',
    script: 'When I was young, my family lived in a brick house with a small outdoor garden. Today, I live in a modern high-rise apartment. It is much more convenient with elevators, but I sometimes miss having an open yard.',
  },
};

export async function seedDatabase(db: IDatabase): Promise<void> {
  await syncQuestionCatalog(db, QUESTION_CATALOG);
}
