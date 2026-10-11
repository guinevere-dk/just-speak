import type { SubscriptionPolicy } from '../../src/commerce/billing/contracts';
import type { BillingPrincipal } from '../../src/server/billing/subscriptionService';
export const policy: SubscriptionPolicy = { packageName: 'com.justspeak.app', products: [{ productId: 'fixture-subscription', basePlanId: 'fixture-monthly' }],
  allowTestPurchases: false, maxVerificationAgeMs: 30_000 };
export const binding = 'fixture_binding_0123456789', token = 'fixture-purchase-token';
export function principal(id = 'fixture-account'): BillingPrincipal {
  return { obfuscatedAccountId: binding, account: { kind: 'signed_in', identity: { accountId: id, provider: 'google', subject: 'fixture-subject' },
    session: { sessionId: 'fixture-session', accountId: id, expiresAtMs: 200_000, revoked: false } } };
}
export function playResponse(state = 'SUBSCRIPTION_STATE_ACTIVE', acknowledged = false): any {
  return { kind: 'androidpublisher#subscriptionPurchaseV2', subscriptionState: state,
    acknowledgementState: acknowledged ? 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' : 'ACKNOWLEDGEMENT_STATE_PENDING',
    externalAccountIdentifiers: { obfuscatedExternalAccountId: binding },
    lineItems: [{ productId: 'fixture-subscription', expiryTime: new Date(100_000).toISOString(),
      autoRenewingPlan: { autoRenewEnabled: true }, offerDetails: { basePlanId: 'fixture-monthly' } }] };
}
export function deferred<T>() { let resolve!: (value: T) => void, reject!: (error:unknown) => void; const promise = new Promise<T>((yes,no) => { resolve = yes; reject=no; }); return { promise, resolve, reject }; }
