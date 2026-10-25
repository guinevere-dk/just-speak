import { GooglePlayPublisher, purchaseReference, verifySubscriptionResponse } from '../../src/server/billing/playPublisher';
import { binding, playResponse, policy, token } from '../helpers/billingFixtures';
test.each([
  ['ACTIVE','active',true], ['CANCELED','canceled',true], ['IN_GRACE_PERIOD','grace',true], ['PENDING','pending',false],
  ['ON_HOLD','hold',false], ['PAUSED','paused',false], ['EXPIRED','expired',false], ['PENDING_PURCHASE_CANCELED','revoked',false], ['NEW_STATE','unknown',false],
])('Google %s maps to %s with eligibility=%s', (google, state, eligible) => {
  expect(verifySubscriptionResponse(playResponse('SUBSCRIPTION_STATE_' + google), token, binding, policy, 1000))
    .toMatchObject({ purchaseRef: purchaseReference(token), state, eligible, expiresAtMs: 100_000 });
});
test.each(['SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_CANCELED','SUBSCRIPTION_STATE_IN_GRACE_PERIOD'])('expiry is mandatory despite %s', state => {
  const raw = playResponse(state); raw.lineItems[0].expiryTime = new Date(1000).toISOString();
  expect(verifySubscriptionResponse(raw, token, binding, policy, 1000).eligible).toBe(false);
  delete raw.lineItems[0].expiryTime;
  expect(() => verifySubscriptionResponse(raw, token, binding, policy, 1000)).toThrow('PLAY_RESPONSE_INVALID');
});
test('pending without an expiry is unentitled and never manufactured as active', () => {
  const raw = playResponse('SUBSCRIPTION_STATE_PENDING'); delete raw.lineItems[0].expiryTime;
  expect(verifySubscriptionResponse(raw, token, binding, policy, 1000)).toMatchObject({ state: 'pending', eligible: false, expiresAtMs: 0 });
});
test.each([
  ['account', (r: any) => { r.externalAccountIdentifiers.obfuscatedExternalAccountId = 'another-account'; }, 'PURCHASE_ACCOUNT_MISMATCH'],
  ['missing account', (r: any) => { delete r.externalAccountIdentifiers; }, 'PURCHASE_ACCOUNT_MISMATCH'],
  ['wrong product', (r: any) => { r.lineItems[0].productId = 'other'; }, 'PURCHASE_PRODUCT_MISMATCH'],
  ['wrong base plan', (r: any) => { r.lineItems[0].offerDetails.basePlanId = 'other'; }, 'PURCHASE_PRODUCT_MISMATCH'],
  ['multiple items', (r: any) => { r.lineItems.push(r.lineItems[0]); }, 'UNSUPPORTED_SUBSCRIPTION_PLAN'],
  ['discount offer', (r: any) => { r.lineItems[0].offerDetails.offerId = 'trial'; }, 'UNSUPPORTED_SUBSCRIPTION_PLAN'],
  ['prepaid', (r: any) => { r.lineItems[0].prepaidPlan = {}; }, 'UNSUPPORTED_SUBSCRIPTION_PLAN'],
  ['installment', (r: any) => { r.lineItems[0].autoRenewingPlan.installmentDetails = {}; }, 'UNSUPPORTED_SUBSCRIPTION_PLAN'],
  ['linked', (r: any) => { r.linkedPurchaseToken = 'prior-token'; }, 'LINKED_PURCHASE_REQUIRES_RECONCILIATION'],
  ['out of app association', (r: any) => { r.outOfAppPurchaseContext = {}; }, 'UNSUPPORTED_SUBSCRIPTION_PLAN'],
  ['test', (r: any) => { r.testPurchase = {}; }, 'TEST_PURCHASE_NOT_ALLOWED'],
  ['bad expiry', (r: any) => { r.lineItems[0].expiryTime = 'not-an-expiry'; }, 'PLAY_RESPONSE_INVALID'],
  ['bad acknowledgement', (r: any) => { r.acknowledgementState = 'new-state'; }, 'PLAY_RESPONSE_INVALID'],
])('rejects %s', (_label, mutate, code) => {
  const raw = playResponse(); mutate(raw);
  expect(() => verifySubscriptionResponse(raw, token, binding, policy, 1000)).toThrow(code);
});
test('test purchases require explicit testing policy; provider personal data is not projected', () => {
  const raw = playResponse(); raw.testPurchase = {}; raw.subscribeWithGoogleInfo = { emailAddress: 'private@example.test' }; raw.latestOrderId = 'private-order';
  const view = verifySubscriptionResponse(raw, token, binding, { ...policy, allowTestPurchases: true }, 1000);
  expect(view.eligible).toBe(true); expect(JSON.stringify(view)).not.toMatch(/private|purchase-token|emailAddress|latestOrderId/);
});
test('server policy controls package, products and freshness with no default SKU or price', () => {
  expect(() => verifySubscriptionResponse(playResponse(), token, binding, { ...policy, packageName: 'attacker.package' }, 1000)).toThrow('BILLING_CONFIGURATION_INVALID');
  expect(() => verifySubscriptionResponse(playResponse(), token, binding, { ...policy, products: [] }, 1000)).toThrow('PURCHASE_PRODUCT_MISMATCH');
  expect(() => verifySubscriptionResponse(playResponse(), token, binding, { ...policy, maxVerificationAgeMs: 0 }, 1000)).toThrow('BILLING_CONFIGURATION_INVALID');
});
test('Publisher queries configured package via subscriptionsv2 and acknowledges verified product via legacy endpoint', async () => {
  const request = jest.fn(async (_url: string, init: RequestInit) => new Response(init.method === 'GET' ? JSON.stringify(playResponse()) : null, { status: 200 }));
  const api = new GooglePlayPublisher(async () => 'fixture-access', 'com.justspeak.app', request as any);
  await expect(api.getSubscription('fixture/token')).resolves.toMatchObject({ kind: 'androidpublisher#subscriptionPurchaseV2' });
  await api.acknowledgeSubscription('fixture-subscription', 'fixture/token');
  expect(request.mock.calls[0][0]).toBe('https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/purchases/subscriptionsv2/tokens/fixture%2Ftoken');
  expect(request.mock.calls[1][0]).toContain('/purchases/subscriptions/fixture-subscription/tokens/fixture%2Ftoken:acknowledge');
  expect(request.mock.calls[0][1]).toMatchObject({ method: 'GET', redirect: 'error', headers: { Authorization: 'Bearer fixture-access' } });
  expect(request.mock.calls[1][1]).toMatchObject({ method: 'POST', body: '{}', redirect: 'error' });
});
test.each([401,403,404,500])('HTTP %s errors contain only safe codes', async status => {
  const request = jest.fn(async () => new Response('private-token private-account private-key', { status }));
  const api = new GooglePlayPublisher(async () => 'fixture-access', 'com.justspeak.app', request as any);
  await expect(api.getSubscription(token)).rejects.toThrow(status === 401 || status === 403 ? 'PLAY_AUTH_UNAVAILABLE' : 'PLAY_VERIFICATION_UNAVAILABLE');
});
test('raw token/URL errors, redirects and invalid JSON cannot leak provider details', async () => {
  const api = new GooglePlayPublisher(async () => 'fixture-access', 'com.justspeak.app', (async () => { throw Error('private-token-bearing-url'); }) as any);
  await expect(api.getSubscription(token)).rejects.toThrow('PLAY_VERIFICATION_UNAVAILABLE');
  const invalid = new GooglePlayPublisher(async () => 'fixture-access', 'com.justspeak.app', (async () => new Response('{bad-json')) as any);
  await expect(invalid.getSubscription(token)).rejects.toThrow('PLAY_VERIFICATION_UNAVAILABLE');
  const oversized = new GooglePlayPublisher(async () => 'fixture-access', 'com.justspeak.app', (async () => new Response('x'.repeat(128_001))) as any);
  await expect(oversized.getSubscription(token)).rejects.toThrow('PLAY_RESPONSE_INVALID');
});
test('30-day refund sweep uses provider default start so credential latency cannot make the window invalid',async()=>{
  const end=Date.UTC(2026,9,25),window=30*86400000;let providerNow=end;
  const request=jest.fn(async(url:string)=>{const q=new URL(url).searchParams;
    if(q.has('startTime')&&Number(q.get('startTime'))<providerNow-window)return new Response('{}',{status:400});
    return new Response(JSON.stringify({voidedPurchases:[]}));
  });
  const api=new GooglePlayPublisher(async()=>{providerNow+=500;return 'fixture-access';},'com.justspeak.app',request as any);
  await expect(api.listVoidedPurchases(end-window,end)).resolves.toMatchObject({voidedPurchases:[]});
  const q=new URL(request.mock.calls[0][0]).searchParams;
  expect(q.has('startTime')).toBe(false);expect(q.get('endTime')).toBe(String(end));expect(q.get('type')).toBe('1');
  await api.listVoidedPurchases(end-86400000,end,'fixture-page');
  const short=new URL(request.mock.calls[1][0]).searchParams;
  expect(short.get('startTime')).toBe(String(end-86400000));expect(short.get('token')).toBe('fixture-page');
  await expect(api.listVoidedPurchases(end-window-1,end)).rejects.toThrow('INVALID_VOIDED_WINDOW');
});
test('credential acquisition has a bounded timeout and header injection fails before request', async () => {
  const request = jest.fn();
  const api = new GooglePlayPublisher(() => new Promise(() => {}), 'com.justspeak.app', request as any, 5);
  await expect(api.getSubscription(token)).rejects.toThrow('PLAY_VERIFICATION_UNAVAILABLE'); expect(request).not.toHaveBeenCalled();
  const invalid = new GooglePlayPublisher(async () => 'invalid\naccess', 'com.justspeak.app', request as any);
  await expect(invalid.getSubscription(token)).rejects.toThrow('PLAY_AUTH_UNAVAILABLE'); expect(request).not.toHaveBeenCalled();
});
