import { CatalogFamily, CatalogVariant, QuestionCatalog } from './questionCatalog';
import { TopicPreferences } from './topicPreferences';

export const DISCOVERY_HISTORY_LIMIT = 5;
export const STARTER_VARIANT_ID = 'var_travel_desc_1';
export interface SubmittedQuestion { familyId: string; variantId: string }
export interface DiscoveryVisit { familyId: string; variantId: string; skipped: boolean }
export interface DiscoveryState {
  schemaVersion: 1; starterConsumed: boolean; currentVariantId: string | null; recentVisits: DiscoveryVisit[];
}
export interface DiscoveryPool { family: CatalogFamily; variants: CatalogVariant[] }
export type DiscoverySelection =
  | { kind: 'selected'; family: CatalogFamily; variant: CatalogVariant; hasAlternative: boolean }
  | { kind: 'exhausted' };
const byId = <T extends { id: string }>(a: T, b: T) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** Review membership is canonical submission ownership. Holdback never adds membership. */
export function getReviewFamilyIds(submitted: readonly SubmittedQuestion[]): Set<string> {
  return new Set(submitted.map(item => item.familyId));
}
export function buildDiscoveryPool(catalog: QuestionCatalog, preferences: TopicPreferences,
  submitted: readonly SubmittedQuestion[]): DiscoveryPool[] {
  const answered = getReviewFamilyIds(submitted);
  const submittedVariants = new Set(submitted.map(item => item.variantId));
  const retiredPrompts = new Set(catalog.variants.filter(v => v.selection_status === 'retired' && submittedVariants.has(v.id))
    .map(v => v.prompt_en));
  // Exact retired wording only; do not infer compatibility from replacement metadata or topic.
  const holdback = new Set(catalog.variants.filter(v => v.selection_status === 'active' && retiredPrompts.has(v.prompt_en))
    .map(v => v.family_id));
  return catalog.families.filter(f => f.selection_status === 'active' && !answered.has(f.id) && !holdback.has(f.id) &&
    (preferences.surveyFamilyIds !== undefined ? preferences.surveyFamilyIds.includes(f.id) :
      !f.survey_only && (preferences.mode === 'ALL_TOPICS' || preferences.selectedTopicIds.includes(f.topic))))
    .sort(byId).map(family => ({ family, variants: catalog.variants.filter(v => v.family_id === family.id &&
      v.selection_status === 'active' && v.production_eligible === 1 && v.review_status === 'pilot_reviewed').sort(byId) }))
    .filter(item => item.variants.length > 0);
}
export function currentDiscoverySelection(pool: readonly DiscoveryPool[], id: string | null): DiscoverySelection {
  const item = pool.find(p => p.variants.some(v => v.id === id));
  if (!item) return { kind: 'exhausted' };
  return { kind: 'selected', family: item.family, variant: item.variants.find(v => v.id === id)!, hasAlternative: pool.length > 1 };
}
function pick<T>(items: readonly T[], rng: () => number): T {
  const value = rng();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error('INVALID_DISCOVERY_RANDOMNESS');
  return items[Math.floor(value * items.length)];
}
export function selectDiscoveryQuestion(pool: readonly DiscoveryPool[], state: DiscoveryState,
  rng: () => number = Math.random, previousTopic?: string, topicByFamilyId?: ReadonlyMap<string, string>): DiscoverySelection {
  if (!pool.length) return { kind: 'exhausted' };
  const current = currentDiscoverySelection(pool, state.currentVariantId);
  // A lone Family remains usable, but alternate wording is never presented as another discovery.
  if (pool.length === 1 && current.kind === 'selected') return current;
  let candidates = pool.filter(p => current.kind !== 'selected' || p.family.id !== current.family.id);
  let history = state.recentVisits.slice(-DISCOVERY_HISTORY_LIMIT);
  while (history.length) {
    const fresh = candidates.filter(p => !history.some(h => h.familyId === p.family.id));
    if (fresh.length) { candidates = fresh; break; }
    history = history.slice(1); // Relax oldest visits first, after topic preference has yielded.
  }
  let recentTopics: string[] = [];
  for (const visit of state.recentVisits.slice(-DISCOVERY_HISTORY_LIMIT)) {
    const visitTopic = topicByFamilyId?.get(visit.familyId) ?? pool.find(p => p.family.id === visit.familyId)?.family.topic;
    if (visitTopic) recentTopics.push(visitTopic);
  }
  const currentTopic = current.kind === 'selected' ? current.family.topic : previousTopic;
  if (currentTopic && recentTopics[recentTopics.length - 1] !== currentTopic) recentTopics.push(currentTopic);
  while (recentTopics.length) {
    const freshTopic = candidates.filter(p => !recentTopics.includes(p.family.topic));
    if (freshTopic.length) { candidates = freshTopic; break; }
    recentTopics = recentTopics.slice(1);
  }
  const item = pick(candidates, rng);
  return { kind: 'selected', family: item.family, variant: pick(item.variants, rng), hasAlternative: pool.length > 1 };
}
export function visitDiscoveryQuestion(state: DiscoveryState, selection: DiscoverySelection, skipped: boolean): DiscoveryState {
  const id = selection.kind === 'selected' ? selection.variant.id : null;
  if (id === state.currentVariantId) return state;
  const visits = state.recentVisits.map(v => ({ ...v }));
  if (skipped && visits.length && visits[visits.length - 1].variantId === state.currentVariantId) visits[visits.length - 1].skipped = true;
  if (selection.kind === 'selected') visits.push({ familyId: selection.family.id, variantId: id!, skipped: false });
  return { schemaVersion: 1, starterConsumed: true, currentVariantId: id, recentVisits: visits.slice(-DISCOVERY_HISTORY_LIMIT) };
}
