"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAppleAccountToken = exports.isAppleJwsToken = exports.isPurchaseToken = exports.isAccountBinding = exports.isProductId = void 0;
exports.captureSubscriptionPolicy = captureSubscriptionPolicy;
exports.subscriptionPolicyFromEnv = subscriptionPolicyFromEnv;
const isProductId = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,149}$/.test(value);
exports.isProductId = isProductId;
const isAccountBinding = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(value);
exports.isAccountBinding = isAccountBinding;
const isPurchaseToken = (value) => typeof value === 'string' && value.length >= 1 && value.length <= 4096 && !/[\s\x00-\x1f\x7f]/.test(value);
exports.isPurchaseToken = isPurchaseToken;
const isAppleJwsToken = (value) => typeof value === 'string' && value.length >= 32 && value.length <= 16384 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
exports.isAppleJwsToken = isAppleJwsToken;
const isAppleAccountToken = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
exports.isAppleAccountToken = isAppleAccountToken;
function captureSubscriptionPolicy(raw) {
    const value = { packageName: raw.packageName, products: raw.products.map(p => ({ productId: p.productId, basePlanId: p.basePlanId })),
        allowTestPurchases: raw.allowTestPurchases, maxVerificationAgeMs: raw.maxVerificationAgeMs };
    if (value.packageName !== 'com.justspeak.app' || value.products.length > 8 || !value.products.every(p => (0, exports.isProductId)(p.productId) && (0, exports.isProductId)(p.basePlanId))
        || new Set(value.products.map(p => p.productId)).size !== value.products.length || typeof value.allowTestPurchases !== 'boolean'
        || !Number.isSafeInteger(value.maxVerificationAgeMs) || value.maxVerificationAgeMs < 1 || value.maxVerificationAgeMs > 300_000)
        throw Error('BILLING_CONFIGURATION_INVALID');
    return value;
}
/** Reads only non-secret policy. Missing product config leaves billing unavailable. No price/allowance default. */
function subscriptionPolicyFromEnv(env) {
    let products;
    try {
        products = env.VERORY_PLAY_SUBSCRIPTION_PRODUCTS_JSON ? JSON.parse(env.VERORY_PLAY_SUBSCRIPTION_PRODUCTS_JSON) : [];
    }
    catch {
        throw Error('BILLING_CONFIGURATION_INVALID');
    }
    if (!Array.isArray(products))
        throw Error('BILLING_CONFIGURATION_INVALID');
    if (env.VERORY_PLAY_ALLOW_TEST_PURCHASES !== undefined && !['0', '1'].includes(env.VERORY_PLAY_ALLOW_TEST_PURCHASES))
        throw Error('BILLING_CONFIGURATION_INVALID');
    return captureSubscriptionPolicy({ packageName: 'com.justspeak.app', products, allowTestPurchases: env.VERORY_PLAY_ALLOW_TEST_PURCHASES === '1', maxVerificationAgeMs: 30_000 });
}
