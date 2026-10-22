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
