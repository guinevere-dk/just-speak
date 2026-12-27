import type { AllowanceView } from '../commerce/billing/allowancePolicy';
import type { StoreEntitlements } from '../commerce/billing/creditPacks';
import { normalizeCramScopeKey, setCachedCramUnlocked } from './cramEntitlementCache';

export const ACCOUNT_STATUS_CACHE_PREFIX = 'maeil-opic:account-status:v1:';

export interface CachedAccountStatus {
  allowance: AllowanceView | null;
  entitlements: StoreEntitlements | null;
}

export interface AccountStatusStorage {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
}

const memoryCache = new Map<string, CachedAccountStatus>();
const versionMap = new Map<string, number>();
const listeners = new Set<() => void>();

function defaultStorage(): AccountStatusStorage | null {
  try {
    const kv = require('expo-sqlite/kv-store')?.default as AccountStatusStorage | undefined;
    if (kv && typeof kv.getItemAsync === 'function' && typeof kv.setItemAsync === 'function') {
      return kv;
    }
  } catch {
    // Non-native test/Node environment falls back to in-memory cache.
  }
  return null;
}

function notifyListeners(): void {
  listeners.forEach(listener => listener());
}

function cloneStatus(entry: CachedAccountStatus | undefined): CachedAccountStatus | null {
  if (!entry) return null;
  return {
    allowance: entry.allowance ? { ...entry.allowance } : null,
    entitlements: entry.entitlements ? { ...entry.entitlements } : null,
  };
}

function isValidAllowance(raw: unknown): raw is AllowanceView {
  if (!raw || typeof raw !== 'object') return false;
  const v = raw as AllowanceView;
  if (!['free', 'paid'].includes(v.plan)) return false;
  if (!Number.isSafeInteger(v.total) || !Number.isSafeInteger(v.remaining) || v.remaining < 0) return false;
  if (!Number.isSafeInteger(v.renewsAtMs) || typeof v.exhausted !== 'boolean') return false;
  if (v.model === 'credit-packs') {
    return (
      Number.isSafeInteger(v.freeRemaining) &&
      (v.freeRemaining as number) >= 0 &&
      Number.isSafeInteger(v.purchasedRemaining) &&
      (v.purchasedRemaining as number) >= 0
    );
  }
  return true;
}

function isValidEntitlements(raw: unknown): raw is StoreEntitlements {
  if (!raw || typeof raw !== 'object') return false;
  const e = raw as StoreEntitlements;
  return (
    typeof e.cramBoostUnlocked === 'boolean' &&
    Number.isSafeInteger(e.halfExamCredits) &&
    e.halfExamCredits >= 0 &&
    Number.isSafeInteger(e.fullExamCredits) &&
    e.fullExamCredits >= 0
  );
}

function persist(scopeKey: string, entry: CachedAccountStatus, storage?: AccountStatusStorage | null): void {
  const resolved = storage === undefined ? defaultStorage() : storage;
  if (!resolved) return;
  void resolved
    .setItemAsync(`${ACCOUNT_STATUS_CACHE_PREFIX}${scopeKey}`, JSON.stringify(entry))
    .catch(() => {});
}

export function getCachedAccountStatus(scopeKey: string | null | undefined): CachedAccountStatus | null {
  const normalized = normalizeCramScopeKey(scopeKey);
  if (!normalized) return null;
  return cloneStatus(memoryCache.get(normalized));
}

export function subscribeAccountStatusCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setCachedAccountAllowance(
  scopeKey: string | null | undefined,
  allowance: AllowanceView,
  storage?: AccountStatusStorage | null,
): void {
  const normalized = normalizeCramScopeKey(scopeKey);
  if (!normalized || !isValidAllowance(allowance)) return;

  const existing = memoryCache.get(normalized) ?? { allowance: null, entitlements: null };
  const next: CachedAccountStatus = {
    allowance: { ...allowance },
    entitlements: existing.entitlements ? { ...existing.entitlements } : null,
  };
  versionMap.set(normalized, (versionMap.get(normalized) ?? 0) + 1);
  memoryCache.set(normalized, next);
  notifyListeners();
  persist(normalized, next, storage);
}

export function setCachedAccountEntitlements(
  scopeKey: string | null | undefined,
  entitlements: StoreEntitlements,
  storage?: AccountStatusStorage | null,
): void {
  const normalized = normalizeCramScopeKey(scopeKey);
  if (!normalized || !isValidEntitlements(entitlements)) return;

  const existing = memoryCache.get(normalized) ?? { allowance: null, entitlements: null };
  const next: CachedAccountStatus = {
    allowance: existing.allowance ? { ...existing.allowance } : null,
    entitlements: { ...entitlements },
  };
  versionMap.set(normalized, (versionMap.get(normalized) ?? 0) + 1);
  memoryCache.set(normalized, next);
  setCachedCramUnlocked(normalized, entitlements.cramBoostUnlocked);
  notifyListeners();
  persist(normalized, next, storage);
}

export async function hydrateCachedAccountStatus(
  scopeKey: string | null | undefined,
  storage?: AccountStatusStorage | null,
): Promise<CachedAccountStatus | null> {
  const normalized = normalizeCramScopeKey(scopeKey);
  if (!normalized) return null;

  const capturedVersion = versionMap.get(normalized) ?? 0;
  const resolved = storage === undefined ? defaultStorage() : storage;
  if (!resolved) return cloneStatus(memoryCache.get(normalized));

  try {
    const raw = await resolved.getItemAsync(`${ACCOUNT_STATUS_CACHE_PREFIX}${normalized}`);
    if ((versionMap.get(normalized) ?? 0) !== capturedVersion) {
      return cloneStatus(memoryCache.get(normalized));
    }
    if (typeof raw === 'string' && raw.length > 0 && raw.length <= 16384) {
      const parsed = JSON.parse(raw) as { allowance?: unknown; entitlements?: unknown };
      const existing = memoryCache.get(normalized);
      const allowance = isValidAllowance(parsed?.allowance)
        ? { ...parsed.allowance }
        : existing?.allowance ?? null;
      const entitlements = isValidEntitlements(parsed?.entitlements)
        ? { ...parsed.entitlements }
        : existing?.entitlements ?? null;
      if (allowance || entitlements) {
        const next: CachedAccountStatus = { allowance, entitlements };
        memoryCache.set(normalized, next);
        if (entitlements) {
          setCachedCramUnlocked(normalized, entitlements.cramBoostUnlocked);
        }
        notifyListeners();
        return cloneStatus(next);
      }
    }
  } catch {
    // Keep in-memory state if kv-store read fails.
  }
  return cloneStatus(memoryCache.get(normalized));
}

export function resetAccountStatusCacheForTest(): void {
  memoryCache.clear();
  versionMap.clear();
  listeners.clear();
}
