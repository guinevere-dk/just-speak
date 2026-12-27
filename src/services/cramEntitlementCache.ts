import type { AccountExperienceHandle } from '../accounts/accountExperience';

export const CRAM_ENTITLEMENT_STORAGE_PREFIX = 'maeil-opic:cram-unlocked:v1:';

export interface CramEntitlementStorage {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
}

const memoryCache = new Map<string, boolean>();
const versionMap = new Map<string, number>();
const listeners = new Set<() => void>();

function defaultStorage(): CramEntitlementStorage | null {
  try {
    const kv = require('expo-sqlite/kv-store')?.default as CramEntitlementStorage | undefined;
    if (kv && typeof kv.getItemAsync === 'function' && typeof kv.setItemAsync === 'function') {
      return kv;
    }
  } catch {
    // Non-native test/Node environment falls back to in-memory cache.
  }
  return null;
}

export function normalizeCramScopeKey(scopeKey: string | null | undefined): string | null {
  if (typeof scopeKey !== 'string') return null;
  const trimmed = scopeKey.trim();
  if (!trimmed || trimmed.toLowerCase() === 'guest') return null;
  return trimmed;
}

export function resolveCramAccountScopeKey(
  accountExperience?: AccountExperienceHandle | null,
  fallbackOwnerKey?: string | null,
): string | null {
  const vaultOwnerKey = accountExperience?.controller?.vault?.snapshot?.ownerKey;
  return normalizeCramScopeKey(vaultOwnerKey) ?? normalizeCramScopeKey(fallbackOwnerKey);
}

export function getCachedCramUnlocked(scopeKey: string | null | undefined): boolean | undefined {
  const normalized = normalizeCramScopeKey(scopeKey);
  if (!normalized) return undefined;
  return memoryCache.get(normalized);
}

function notifyListeners(): void {
  listeners.forEach(listener => listener());
}

export function subscribeCramEntitlementCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setCachedCramUnlocked(
  scopeKey: string | null | undefined,
  unlocked: boolean,
  storage?: CramEntitlementStorage | null,
): void {
  const normalized = normalizeCramScopeKey(scopeKey);
  if (!normalized) return;

  const prev = memoryCache.get(normalized);
  versionMap.set(normalized, (versionMap.get(normalized) ?? 0) + 1);
  memoryCache.set(normalized, unlocked);
  if (prev !== unlocked) {
    notifyListeners();
  }

  const resolved = storage === undefined ? defaultStorage() : storage;
  if (resolved) {
    void resolved
      .setItemAsync(`${CRAM_ENTITLEMENT_STORAGE_PREFIX}${normalized}`, unlocked ? '1' : '0')
      .catch(() => {});
  }
}

export async function hydrateCachedCramUnlocked(
  scopeKey: string | null | undefined,
  storage?: CramEntitlementStorage | null,
): Promise<boolean | undefined> {
  const normalized = normalizeCramScopeKey(scopeKey);
  if (!normalized) return undefined;

  const capturedVersion = versionMap.get(normalized) ?? 0;
  const resolved = storage === undefined ? defaultStorage() : storage;
  if (!resolved) return memoryCache.get(normalized);

  try {
    const raw = await resolved.getItemAsync(`${CRAM_ENTITLEMENT_STORAGE_PREFIX}${normalized}`);
    if ((versionMap.get(normalized) ?? 0) !== capturedVersion) {
      return memoryCache.get(normalized);
    }
    if (raw === '1' || raw === '0') {
      const value = raw === '1';
      const prev = memoryCache.get(normalized);
      memoryCache.set(normalized, value);
      if (prev !== value) {
        notifyListeners();
      }
      return value;
    }
  } catch {
    // Keep in-memory state if kv-store read fails.
  }
  return memoryCache.get(normalized);
}

export function resetCramEntitlementCacheForTest(): void {
  memoryCache.clear();
  versionMap.clear();
  listeners.clear();
}
