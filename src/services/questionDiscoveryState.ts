import { getVaultSession } from '../accounts/learningAccess';
import { IDatabase } from '../data/databaseInterface';
import { getSubmittedQuestions } from '../data/questionDiscovery';
import { QuestionCatalog } from '../domain/questionCatalog';
import { TopicPreferences } from '../domain/topicPreferences';
import { buildDiscoveryPool, currentDiscoverySelection, DiscoverySelection, DiscoveryState, DISCOVERY_HISTORY_LIMIT,
  selectDiscoveryQuestion, STARTER_VARIANT_ID, visitDiscoveryQuestion } from '../domain/questionDiscovery';
import { getPendingFeedbackRevealAnswer } from './feedbackRevealService';

export interface DiscoveryStorage {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
}
export const discoveryStorage: DiscoveryStorage = {
  getItemAsync: key => require('expo-sqlite/kv-store').default.getItemAsync(key),
  setItemAsync: (key, value) => require('expo-sqlite/kv-store').default.setItemAsync(key, value),
};
export const discoveryKey = (userId: string) => 'verory.question-discovery.v1:' + userId;
export function readDiscoveryState(raw: string | null, catalog: QuestionCatalog, freshProfile: boolean): DiscoveryState {
  const empty: DiscoveryState = { schemaVersion: 1, starterConsumed: !freshProfile, currentVariantId: null, recentVisits: [] };
  if (raw === null) return empty;
  try {
    const value = JSON.parse(raw);
    if (value?.schemaVersion !== 1 || typeof value.starterConsumed !== 'boolean' ||
      !(value.currentVariantId === null || typeof value.currentVariantId === 'string') || !Array.isArray(value.recentVisits)) return { ...empty, starterConsumed: true };
    const recentVisits = value.recentVisits.filter((v: any) => typeof v?.skipped === 'boolean' &&
      catalog.variants.some(item => item.id === v.variantId && item.family_id === v.familyId && item.selection_status === 'active')).slice(-DISCOVERY_HISTORY_LIMIT);
    return { schemaVersion: 1, starterConsumed: value.starterConsumed, currentVariantId: value.currentVariantId, recentVisits };
  } catch { return { ...empty, starterConsumed: true }; }
}
export type DiscoverySnapshot = { state: DiscoveryState; selection: DiscoverySelection; blockedByReveal: boolean };
/** Single owner per mounted profile. Persist before publishing; overlapping transitions are ignored. */
export class QuestionDiscoverySession {
  private state: DiscoveryState | null = null;
  private busy = false;
  constructor(private db: IDatabase, private userId: string, private catalog: QuestionCatalog,
    private storage: DiscoveryStorage = discoveryStorage, private rng: () => number = Math.random, private freshProfile = false) {}
  async transition(preferences: TopicPreferences, skip = false): Promise<DiscoverySnapshot | null> {
    getVaultSession(this.db)?.assertActive();
    if (this.busy) return null;
    this.busy = true;
    try {
      const state = this.state ?? readDiscoveryState(await this.storage.getItemAsync(discoveryKey(this.userId)), this.catalog, this.freshProfile);
      if (await getPendingFeedbackRevealAnswer(this.db, this.userId)) {
        return { state, selection: { kind: 'exhausted' }, blockedByReveal: true };
      }
      const topicByFamilyId = new Map(this.catalog.families.map(f => [f.id, f.topic]));
      const pool = buildDiscoveryPool(this.catalog, preferences, await getSubmittedQuestions(this.db, this.userId));
      let selection = currentDiscoverySelection(pool, state.currentVariantId);
      if (!state.starterConsumed) selection = currentDiscoverySelection(pool, STARTER_VARIANT_ID);
      if (selection.kind !== 'selected' || skip) selection = selectDiscoveryQuestion(pool, state, this.rng,
        topicByFamilyId.get(this.catalog.variants.find(v => v.id === state.currentVariantId)?.family_id ?? ''), topicByFamilyId);
      const next = { ...visitDiscoveryQuestion(state, selection, skip), starterConsumed: true as const };
      // Also persists sanitized history and the one-time starter allocation as one atomic value.
      getVaultSession(this.db)?.assertActive();
      await this.storage.setItemAsync(discoveryKey(this.userId), JSON.stringify(next));
      getVaultSession(this.db)?.assertActive();
      this.state = next;
      this.freshProfile = false;
      return { state: next, selection, blockedByReveal: false };
    } finally { this.busy = false; }
  }
  async canRecord(preferences: TopicPreferences, variantId: string, options?: { ignorePendingReveal?: boolean }): Promise<boolean> {
    if (this.busy) return false;
    if (options?.ignorePendingReveal !== true && await getPendingFeedbackRevealAnswer(this.db, this.userId)) return false;
    return currentDiscoverySelection(buildDiscoveryPool(this.catalog, preferences,
      await getSubmittedQuestions(this.db, this.userId)), variantId).kind === 'selected';
  }
}
