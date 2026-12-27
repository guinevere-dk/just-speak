import type { SubscriptionState } from '../foundation/entitlements';

/** Configured by the operator only after Play product and pricing approval. No default SKU or price. */
export interface SubscriptionProduct { productId: string; basePlanId: string }
export interface SubscriptionPolicy {
  packageName: string;
  products: readonly SubscriptionProduct[];
  allowTestPurchases: boolean;
  maxVerificationAgeMs: number;
}
export interface SubscriptionView {
  purchaseRef: string;
  productId: string;
  basePlanId: string;
  state: SubscriptionState;
  expiresAtMs: number;
  verifiedAtMs: number;
  eligible: boolean;
  acknowledgementPending: boolean;
  /** Hash of purchase reference + successful renewal order. Not a purchase identity. */
  allowancePeriodKey?: string;
}
export interface BillingStatus {
  available: boolean;
  obfuscatedAccountId: string | null;
  products: SubscriptionProduct[];
  subscriptions: SubscriptionView[];
}
export const isProductId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,149}$/.test(value);
export const isAccountBinding = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(value);
export const isPurchaseToken = (value: unknown): value is string => typeof value === 'string' && value.length >= 1 && value.length <= 4096 && !/[\s\x00-\x1f\x7f]/.test(value);
export const isAppleJwsToken = (value: unknown): value is string => typeof value === 'string' && value.length >= 32 && value.length <= 16384 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
export const isAppleAccountToken = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function captureSubscriptionPolicy(raw: SubscriptionPolicy): SubscriptionPolicy {
  const value = { packageName: raw.packageName, products: raw.products.map(p => ({ productId: p.productId, basePlanId: p.basePlanId })),
    allowTestPurchases: raw.allowTestPurchases, maxVerificationAgeMs: raw.maxVerificationAgeMs };
  if (value.packageName !== 'com.justspeak.app' || value.products.length > 8 || !value.products.every(p => isProductId(p.productId) && isProductId(p.basePlanId))
    || new Set(value.products.map(p => p.productId)).size !== value.products.length || typeof value.allowTestPurchases !== 'boolean'
    || !Number.isSafeInteger(value.maxVerificationAgeMs) || value.maxVerificationAgeMs < 1 || value.maxVerificationAgeMs > 300_000)
    throw Error('BILLING_CONFIGURATION_INVALID');
  return value;
}
/** Reads only non-secret policy. Missing product config leaves billing unavailable. No price/allowance default. */
export function subscriptionPolicyFromEnv(env: Record<string, string | undefined>): SubscriptionPolicy {
  let products: unknown;
  try { products = env.VERORY_PLAY_SUBSCRIPTION_PRODUCTS_JSON ? JSON.parse(env.VERORY_PLAY_SUBSCRIPTION_PRODUCTS_JSON) : []; }
  catch { throw Error('BILLING_CONFIGURATION_INVALID'); }
  if (!Array.isArray(products)) throw Error('BILLING_CONFIGURATION_INVALID');
  if (env.VERORY_PLAY_ALLOW_TEST_PURCHASES !== undefined && !['0','1'].includes(env.VERORY_PLAY_ALLOW_TEST_PURCHASES)) throw Error('BILLING_CONFIGURATION_INVALID');
  return captureSubscriptionPolicy({ packageName: 'com.justspeak.app', products, allowTestPurchases: env.VERORY_PLAY_ALLOW_TEST_PURCHASES === '1', maxVerificationAgeMs: 30_000 });
}
