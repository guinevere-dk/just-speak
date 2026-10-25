import { CatalogFamily } from '../domain/questionCatalog';
import { getActiveTopicIds } from '../domain/topicPreferences';

/** UI order and labels only. Persist the stable catalog topic ID, never this position or label. */
export const TOPIC_DISPLAY = [
  { id: 'home', labelKo: '집' },
  { id: 'neighborhood', labelKo: '동네' },
  { id: 'park', labelKo: '공원·야외' },
  { id: 'music', labelKo: '음악' },
  { id: 'movies', labelKo: '영화·영상' },
  { id: 'cafes', labelKo: '카페' },
  { id: 'shopping', labelKo: '쇼핑' },
  { id: 'travel', labelKo: '여행' },
  { id: 'transportation', labelKo: '교통·이동' },
  { id: 'exercise', labelKo: '운동' },
  { id: 'technology', labelKo: '앱·기술' },
  { id: 'weather', labelKo: '날씨·계절' },
  { id: 'free_time', labelKo: '여가' },
  { id: 'people', labelKo: '사람·관계' },
  { id: 'work', labelKo: '일·직장' },
  { id: 'study', labelKo: '공부·배움' },
  { id: 'cooking', labelKo: '음식·요리' },
  { id: 'restaurants', labelKo: '식당·외식' },
  { id: 'health', labelKo: '건강·병원' },
  { id: 'public_services', labelKo: '공공시설·생활서비스' },
  { id: 'celebrations', labelKo: '행사·기념일' },
  { id: 'sports', labelKo: '스포츠 관람' },
  { id: 'environment', labelKo: '환경·생활습관' },
  { id: 'clothing', labelKo: '옷·스타일' },
  { id: 'media', labelKo: '방송·뉴스' },
  { id: 'hotels', labelKo: '호텔·숙박' },
  { id: 'banking', labelKo: '은행' },
  { id: 'cycling', labelKo: '자전거' },
  { id: 'household', labelKo: '집안일' },
  { id: 'housing', labelKo: '주거·집 수리' },
  { id: 'art', labelKo: '미술·작품' },
  { id: 'geography', labelKo: '지형·지리' },
  { id: 'industry', labelKo: '산업' },
  { id: 'pets', labelKo: '반려동물' },
  { id: 'furniture', labelKo: '가구' },
  { id: 'reading', labelKo: '독서·책' },
  { id: 'hiking', labelKo: '하이킹·트레킹' },
  { id: 'football', labelKo: '축구' },
  { id: 'swimming', labelKo: '수영' },
  { id: 'beach', labelKo: '해변' },
  { id: 'appointments', labelKo: '약속·예약' },
  { id: 'salon', labelKo: '미용실·헤어컷' },
  { id: 'badminton', labelKo: '배드민턴' },
  { id: 'camping', labelKo: '캠핑' },
  { id: 'table_tennis', labelKo: '탁구' },
  { id: 'gaming', labelKo: '게임' },
  { id: 'yoga', labelKo: '요가' },
  { id: 'photography', labelKo: '사진 촬영' },
  { id: 'driving', labelKo: '자동차·운전' },
  { id: 'instruments', labelKo: '악기 연주' },
] as const;

export function getActiveTopicOptions(families: readonly CatalogFamily[]) {
  const active = new Set(getActiveTopicIds(families));
  const known = TOPIC_DISPLAY.filter(topic => active.has(topic.id));
  const knownIds = new Set<string>(known.map(topic => topic.id));
  // Keep a new active topic selectable without exposing its internal ID if its label is not yet authored.
  const unknown = [...active].filter(id => !knownIds.has(id)).sort()
    .map((id, index) => ({ id, labelKo: `추가 주제 ${index + 1}` }));
  return [...known, ...unknown];
}
