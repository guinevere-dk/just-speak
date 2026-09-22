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
