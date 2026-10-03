import { AccountState, hasActiveAccountSession } from './identity';

/** No production route imports this foundation. This flag must not be used to enable real AI. */
export const COMMERCE_FOUNDATION_ENABLED = false;
export type SubscriptionState = 'pending' | 'active' | 'canceled' | 'grace' | 'hold' | 'paused' | 'expired' | 'revoked' | 'unknown';
/** Server-verifier output. A future adapter must query the provider, not echo a client receipt. */
export interface VerifiedPurchaseSnapshot {
  purchaseRef: string;
  accountId: string;
  packageName: string;
  productId: string;
  state: SubscriptionState;
  expiresAtMs: number;
  verifiedAtMs: number;
}
export interface PurchaseVerifier {
  query(purchaseRef: string): Promise<VerifiedPurchaseSnapshot>;
}
/** Explicit server configuration; no product IDs, prices or included credit quantities are finalized. */
export interface EntitlementPolicy {
  packageName: string;
  productIds: readonly string[];
  maxVerificationAgeMs: number;
}
export type EntitlementDecision = { eligibleInModel: boolean; reason: 'eligible' | 'account_required' | 'unverified' | 'denied' };
const validId = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
const states: readonly string[] = ['pending','active','canceled','grace','hold','paused','expired','revoked','unknown'];

/** Memory-only verification projection for deterministic tests. NOT a production authorization store.
 * It provides no AI access, acknowledgement, purchase creation, persistence or network adapter. */
export class MemoryEntitlementProjection {
  private snapshots = new Map<string, VerifiedPurchaseSnapshot>();
  private owners = new Map<string, string>();
  private generations = new Map<string, number>();
  private readonly policy: EntitlementPolicy;
  constructor(private verifier: PurchaseVerifier, policy: EntitlementPolicy) {
    const captured = { packageName: policy.packageName, productIds: [...policy.productIds], maxVerificationAgeMs: policy.maxVerificationAgeMs };
    if (!validId(captured.packageName) || !captured.productIds.length || !captured.productIds.every(validId)
      || !Number.isSafeInteger(captured.maxVerificationAgeMs) || captured.maxVerificationAgeMs <= 0) throw new Error('INVALID_POLICY');
    this.policy = captured;
  }
  async refresh(accountId: string, purchaseRef: string): Promise<void> {
    if (!validId(accountId) || !validId(purchaseRef)) throw new Error('INVALID_IDENTITY');
    const owner = this.owners.get(purchaseRef);
    if (owner && owner !== accountId) throw new Error('PURCHASE_OWNER_MISMATCH');
    const generation = (this.generations.get(purchaseRef) ?? 0) + 1;
    this.generations.set(purchaseRef, generation);
    // While verification is outstanding (or fails), cached eligibility is withheld.
    this.snapshots.delete(purchaseRef);
    try {
      const raw = await this.verifier.query(purchaseRef);
      if (this.generations.get(purchaseRef) !== generation) return;
      if (!raw) throw new Error('VERIFICATION_MISMATCH');
      // Read only the contracted primitives once. Getter-backed adapter output cannot
      // change ownership/state between validation and storage or retain extra raw metadata.
      const result: VerifiedPurchaseSnapshot = { purchaseRef: raw.purchaseRef, accountId: raw.accountId,
        packageName: raw.packageName, productId: raw.productId, state: raw.state,
        expiresAtMs: raw.expiresAtMs, verifiedAtMs: raw.verifiedAtMs };
      if (this.generations.get(purchaseRef) !== generation) return;
      if (result.purchaseRef !== purchaseRef || result.accountId !== accountId
        || result.packageName !== this.policy.packageName || !this.policy.productIds.includes(result.productId)
        || !states.includes(result.state) || !Number.isSafeInteger(result.expiresAtMs) || result.expiresAtMs < 0
        || !Number.isSafeInteger(result.verifiedAtMs) || result.verifiedAtMs < 0) throw new Error('VERIFICATION_MISMATCH');
      this.owners.set(purchaseRef, accountId);
      this.snapshots.set(purchaseRef, result);
    } catch (error) {
      if (this.generations.get(purchaseRef) === generation) this.snapshots.delete(purchaseRef);
      throw error;
    }
  }
  decision(account: AccountState, purchaseRef: string, nowMs: number): EntitlementDecision {
    if (!hasActiveAccountSession(account, nowMs)) return { eligibleInModel: false, reason: 'account_required' };
    const snapshot = this.snapshots.get(purchaseRef);
    if (!snapshot || account.kind !== 'signed_in' || snapshot.accountId !== account.identity.accountId)
      return { eligibleInModel: false, reason: 'unverified' };
    const fresh = snapshot.verifiedAtMs <= nowMs && nowMs - snapshot.verifiedAtMs <= this.policy.maxVerificationAgeMs;
    const eligible = fresh && snapshot.expiresAtMs > nowMs && ['active','canceled','grace'].includes(snapshot.state);
    return { eligibleInModel: eligible, reason: eligible ? 'eligible' : 'denied' };
  }
  /** Notification contents never become a snapshot or grant. Auth/dedup/provider requery are integration work. */
  notification(purchaseRef: string): { kind: 'requery_required'; purchaseRef: string } {
    if (!validId(purchaseRef)) throw new Error('INVALID_PURCHASE_REFERENCE');
    return { kind: 'requery_required', purchaseRef };
  }
}
