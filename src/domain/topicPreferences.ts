import { CatalogFamily, QuestionCatalog } from './questionCatalog';

export type TopicPreferences = (
  | { mode: 'ALL_TOPICS'; selectedTopicIds: [] }
  | { mode: 'CUSTOM'; selectedTopicIds: string[] }) & { surveyFamilyIds?: string[] };

export const ALL_TOPIC_PREFERENCES: TopicPreferences = { mode: 'ALL_TOPICS', selectedTopicIds: [] };

export function getActiveTopicIds(families: readonly CatalogFamily[]): string[] {
  return [...new Set(families.filter(family => family.selection_status === 'active').map(family => family.topic))];
}

/** Unknown and retired IDs are removed. An empty CUSTOM pool deterministically becomes ALL_TOPICS. */
export function normalizeTopicPreferences(
  preference: { mode: string; selectedTopicIds: readonly string[]; surveyFamilyIds?: readonly string[] },
  families: readonly CatalogFamily[],
): TopicPreferences {
  if (preference.surveyFamilyIds !== undefined) {
    const active = new Set(families.filter(f => f.selection_status === 'active').map(f => f.id));
    return { mode: 'ALL_TOPICS', selectedTopicIds: [], surveyFamilyIds: [...new Set(preference.surveyFamilyIds.filter(id => active.has(id)))].sort() };
  }
  if (preference.mode !== 'CUSTOM') return ALL_TOPIC_PREFERENCES;
  const active = new Set(getActiveTopicIds(families));
  const selectedTopicIds = [...new Set(preference.selectedTopicIds.filter(id => active.has(id)))].sort();
  return selectedTopicIds.length ? { mode: 'CUSTOM', selectedTopicIds } : ALL_TOPIC_PREFERENCES;
}

/** The sole Home discovery filter. Historical notes never pass through this function. */
export function getEligibleQuestionCatalog(catalog: QuestionCatalog, preference: TopicPreferences): QuestionCatalog {
  const normalized = normalizeTopicPreferences(preference, catalog.families);
  const enabled = normalized.mode === 'ALL_TOPICS'
    ? new Set(getActiveTopicIds(catalog.families)) : new Set(normalized.selectedTopicIds);
  const families = catalog.families.filter(family => family.selection_status === 'active' &&
    (normalized.surveyFamilyIds !== undefined ? normalized.surveyFamilyIds.includes(family.id) : !family.survey_only && enabled.has(family.topic)));
  const familyIds = new Set(families.map(family => family.id));
  const variants = catalog.variants.filter(variant => variant.selection_status === 'active' && familyIds.has(variant.family_id));
  if (!variants.length) throw new Error('No active questions available');
  return { families, variants };
}

export function retainEligibleQuestionId(selectedId: string, variants: QuestionCatalog['variants']): string {
  return variants.some(variant => variant.id === selectedId) ? selectedId : variants[0]?.id ?? '';
}

/** A tap in ALL_TOPICS starts a one-topic CUSTOM choice; subsequent taps toggle membership. */
export function toggleTopicPreference(
  preference: TopicPreferences,
  topicId: string,
  families: readonly CatalogFamily[],
): TopicPreferences {
  const active = new Set(getActiveTopicIds(families));
  if (!active.has(topicId)) return normalizeTopicPreferences(preference, families);
  const current = normalizeTopicPreferences(preference, families);
  if (current.mode === 'ALL_TOPICS') return { mode: 'CUSTOM', selectedTopicIds: [topicId] };
  if (!current.selectedTopicIds.includes(topicId)) {
    return { mode: 'CUSTOM', selectedTopicIds: [...current.selectedTopicIds, topicId].sort() };
  }
  if (current.selectedTopicIds.length === 1) return preference;
  return { mode: 'CUSTOM', selectedTopicIds: current.selectedTopicIds.filter(id => id !== topicId) };
}
