import { BillingAccountClient, BillingStoreClient, SubscriptionClient, SubscriptionOffer } from '../../src/commerce/billing/subscriptionClient';
import { BillingStatus, SubscriptionView, subscriptionPolicyFromEnv } from '../../src/commerce/billing/contracts';
import { binding, deferred, policy, token } from '../helpers/billingFixtures';
import { purchaseReference } from '../../src/server/billing/playPublisher';

const offer: SubscriptionOffer = { ...policy.products[0], offerToken: 'fixture-offer-token', formattedPrice: 'fixture price', currencyCode: 'KRW',
  billingPeriod: 'P1M', priceAmountMicros: '123000000' };
const verified = (state: SubscriptionView['state'] = 'active', eligible = true): SubscriptionView => ({ ...policy.products[0], purchaseRef: purchaseReference(token),
  state, eligible, expiresAtMs: 100_000, verifiedAtMs: 1000, acknowledgementPending: false });
const status = (subscriptions: SubscriptionView[] = []): BillingStatus => ({ available: true, obfuscatedAccountId: binding, products: [...policy.products], subscriptions });
function setup() {
  let key: string | null = 'fixture-session', snapshot = status();
  const request = jest.fn(async (path: string, body?: { purchaseToken: string }): Promise<any> => {
    if (path.endsWith('/verify')) { expect(body).toEqual({ purchaseToken: token }); snapshot = status([verified()]); return verified(); }
    return snapshot;
  });
  const account: BillingAccountClient = { sessionKey: () => key, request };
  const store: BillingStoreClient = { getSubscriptionOffers: jest.fn(async () => [offer]), querySubscriptions: jest.fn(async () => []),
    purchaseSubscription: jest.fn(async () => [{ purchaseToken: token, productIds: [offer.productId], state: 'purchased' as const }]),
    cancelPendingPurchase: jest.fn(), subscribe: jest.fn(() => ({ remove: jest.fn() })) };
  return { client: new SubscriptionClient(account, store), account, store, request, setSession: (value: string | null) => { key = value; },
    setStatus: (value: BillingStatus) => { snapshot = value; } };
}
test('purchase uses refreshed store price/offer and server account binding; token alone crosses verification API', async () => {
  const { client, store, request } = setup(); await client.load();
  expect((await client.purchase(offer)).status?.subscriptions[0].eligible).toBe(true);
  expect(store.purchaseSubscription).toHaveBeenCalledWith(offer.productId, offer.basePlanId, offer.offerToken, binding, { priceAmountMicros: offer.priceAmountMicros, currencyCode: offer.currencyCode, billingPeriod: offer.billingPeriod });
  expect(request).toHaveBeenCalledWith('/api/v1/billing/verify', { purchaseToken: token });
});
test('pending callback never becomes local eligibility before server verification; pending is shown honestly', async () => {
  const { client, store, request } = setup();
  (store.purchaseSubscription as jest.Mock).mockResolvedValue([{ purchaseToken: token, productIds: [offer.productId], state: 'pending' }]);
  request.mockImplementation(async (path: string): Promise<any> => path.endsWith('/verify') ? verified('pending', false) : status([verified('pending', false)]));
  // An already pending server purchase is protected from a second checkout; restore still sends the pending token.
  (store.querySubscriptions as jest.Mock).mockResolvedValue([{ purchaseToken: token, productIds: [offer.productId], state: 'pending' }]);
  expect((await client.restore()).pending).toBe(true); expect(client.view().status?.subscriptions[0].eligible).toBe(false);
  await expect(client.purchase(offer)).rejects.toThrow('BILLING_UNAVAILABLE'); expect(store.purchaseSubscription).not.toHaveBeenCalled();
});
test('checkout that transitions to pending keeps the server-denied pending state without any local credit grant', async () => {
  const { client, store, request } = setup(); let pending = false;
  (store.purchaseSubscription as jest.Mock).mockResolvedValue([{ purchaseToken: token, productIds: [offer.productId], state: 'pending' }]);
  request.mockImplementation(async path => {
    if (path.endsWith('/verify')) { pending = true; return verified('pending', false); }
    return status(pending ? [verified('pending', false)] : []);
  });
  const result = await client.purchase(offer);
  expect(result.pending).toBe(true); expect(result.status?.subscriptions[0]).toMatchObject({ state: 'pending', eligible: false });
  expect(result).not.toHaveProperty('credits'); expect(result.status).not.toHaveProperty('credits');
});
test('device purchased state plus failed server verification leaves no cached eligibility', async () => {
  const { client, request } = setup(); request.mockImplementation(async path => { if (path.endsWith('/verify')) throw Error('PLAY_VERIFICATION_UNAVAILABLE'); return status(); });
  await expect(client.purchase(offer)).rejects.toThrow('PLAY_VERIFICATION_UNAVAILABLE'); expect(client.view()).toEqual({ status: null, offers: [], pending: false });
});
test('restore handles duplicate callbacks once and gets status from the server', async () => {
  const { client, store, request } = setup();
  const purchase = { purchaseToken: token, productIds: [offer.productId], state: 'purchased' };
  (store.querySubscriptions as jest.Mock).mockResolvedValue([purchase, purchase]);
  const result = await client.restore(); expect(result.status?.subscriptions).toHaveLength(1);
  expect(request.mock.calls.filter(([path]) => path.endsWith('/verify'))).toHaveLength(1);
});
test('empty configured inventory displays unavailable and never queries/launches Play', async () => {
  const { client, setStatus, store } = setup(); setStatus({ available: false, obfuscatedAccountId: null, products: [], subscriptions: [] });
  expect((await client.restore()).status?.available).toBe(false);
  expect(store.getSubscriptionOffers).not.toHaveBeenCalled(); expect(store.querySubscriptions).not.toHaveBeenCalled();
  await expect(client.purchase(offer)).rejects.toThrow('BILLING_UNAVAILABLE'); expect(store.purchaseSubscription).not.toHaveBeenCalled();
  expect(subscriptionPolicyFromEnv({}).products).toEqual([]);
});
test('price or offer changes require redisplay instead of substituting checkout', async () => {
  const { client, store } = setup(); await client.load();
  (store.getSubscriptionOffers as jest.Mock).mockResolvedValue([{ ...offer, priceAmountMicros: '456000000', formattedPrice: 'different price' }]);
  await expect(client.purchase(offer)).rejects.toThrow('OFFER_UNAVAILABLE'); expect(store.purchaseSubscription).not.toHaveBeenCalled();
});
test('logout while checkout is pending prevents verification under the next account and clears the cache', async () => {
  const { client, store, setSession, request } = setup(), purchase = deferred<any>();
  (store.purchaseSubscription as jest.Mock).mockImplementation(async () => purchase.promise);
  const purchasing = client.purchase(offer); await new Promise(resolve => setImmediate(resolve)); setSession('other-session'); client.clearAccount();
  expect(store.cancelPendingPurchase).toHaveBeenCalled();
  purchase.resolve([{ purchaseToken: token, productIds: [offer.productId], state: 'purchased' }]);
  await expect(purchasing).rejects.toThrow('ACCOUNT_CHANGED'); expect(request.mock.calls.some(([path]) => path.endsWith('/verify'))).toBe(false);
  expect(client.view().status).toBeNull();
});
test('logout while status is pending does not publish prior account metadata', async () => {
  const { client, request, setSession } = setup(), response = deferred<any>(); request.mockImplementation(async () => response.promise);
  const loading = client.load(); setSession(null); response.resolve(status());
  await expect(loading).rejects.toThrow('ACCOUNT_CHANGED'); expect(client.view().status).toBeNull();
});
test('simultaneous actions are serialized and malformed server data cannot launch checkout', async () => {
  const { client, request, store } = setup(), response = deferred<any>(); request.mockImplementation(async () => response.promise);
  const loading = client.load(); await expect(client.restore()).rejects.toThrow('PURCHASE_IN_PROGRESS');
  response.resolve({ ...status(), obfuscatedAccountId: 'email@example.test' });
  await expect(loading).rejects.toThrow('BILLING_UNAVAILABLE'); expect(store.purchaseSubscription).not.toHaveBeenCalled();
});
test('already active server subscription blocks another purchase and unrelated device product is ignored', async () => {
  const { client, setStatus, store, request } = setup(); setStatus(status([verified()]));
  await expect(client.purchase(offer)).rejects.toThrow('BILLING_UNAVAILABLE'); expect(store.purchaseSubscription).not.toHaveBeenCalled();
  setStatus(status()); (store.querySubscriptions as jest.Mock).mockResolvedValue([{ purchaseToken: 'other-token', productIds: ['other-product'], state: 'purchased' }]);
  await client.restore(); expect(request.mock.calls.some(([path]) => path.endsWith('/verify'))).toBe(false);
});
test('store event received during checkout is queued and reverified after checkout, then listener is removed', async () => {
  jest.useFakeTimers();
  try {
    const { client, store } = setup(), purchase = deferred<any>(); let callback!: () => void;
    const remove = jest.fn(); (store.subscribe as jest.Mock).mockImplementation((listener: () => void) => { callback = listener; return { remove }; });
    (store.purchaseSubscription as jest.Mock).mockImplementation(async () => purchase.promise);
    const listener = client.subscribe(jest.fn(), jest.fn()), purchasing = client.purchase(offer);
    for (let i = 0; i < 8; i++) await Promise.resolve(); callback();callback();callback();
    purchase.resolve([{ purchaseToken: token, productIds: [offer.productId], state: 'purchased' }]); await purchasing;
    await jest.advanceTimersByTimeAsync(1000); expect(store.querySubscriptions).toHaveBeenCalledTimes(1);
    listener.remove(); expect(remove).toHaveBeenCalledTimes(1); expect(client.view().status).toBeNull();
  } finally { jest.useRealTimers(); }
});

test('account B can refresh while A is stalled, and late A completion cannot unlock or erase B',async()=>{
  const {client,request,store,setSession}=setup(),old=deferred<any>(),offersB=deferred<SubscriptionOffer[]>();
  request.mockImplementationOnce(async()=>old.promise).mockImplementation(async()=>({...status(),obfuscatedAccountId:'b'.repeat(64)}));
  const loadingA=client.load(),rejectedA=expect(loadingA).rejects.toThrow('ACCOUNT_CHANGED');
  setSession('session-B');client.clearAccount();(store.getSubscriptionOffers as jest.Mock).mockImplementation(async()=>offersB.promise);
  const loadingB=client.load();await Promise.resolve();old.resolve(status());await rejectedA;
  await expect(client.restore()).rejects.toThrow('PURCHASE_IN_PROGRESS');
  offersB.resolve([offer]);expect((await loadingB).status?.obfuscatedAccountId).toBe('b'.repeat(64));expect(client.view().offers).toEqual([offer]);
});

test('an old offline rejection cannot erase the newly loaded account after an account switch',async()=>{
  const {client,request,setSession}=setup(),old=deferred<any>();
  request.mockImplementationOnce(async()=>old.promise).mockImplementation(async()=>({...status(),obfuscatedAccountId:'b'.repeat(64)}));
  const loadingA=client.load(),rejectedA=expect(loadingA).rejects.toThrow('synthetic-offline');
  setSession('session-B');client.clearAccount();await client.load();old.reject(Error('synthetic-offline'));await rejectedA;
  expect(client.view().status?.obfuscatedAccountId).toBe('b'.repeat(64));expect(client.view().offers).toEqual([offer]);
});

test('checkout cancellation does not verify/grant, and a later explicit refresh recovers offers',async()=>{
  const {client,store,request}=setup();(store.purchaseSubscription as jest.Mock).mockRejectedValue({code:'PURCHASE_CANCELED'});
  await expect(client.purchase(offer)).rejects.toMatchObject({code:'PURCHASE_CANCELED'});
  expect(request.mock.calls.some(([path])=>path.endsWith('/verify'))).toBe(false);expect(client.view()).toEqual({status:null,offers:[],pending:false});
  expect((await client.load()).offers).toEqual([offer]);expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);
});

test('offline refresh withdraws previously verified display rather than exposing cached eligibility',async()=>{
  const {client,request,setStatus,store}=setup();setStatus(status([verified()]));await client.load();
  request.mockRejectedValue(Error('synthetic-offline'));await expect(client.restore()).rejects.toThrow('synthetic-offline');
  expect(client.view()).toEqual({status:null,offers:[],pending:false});expect(store.querySubscriptions).not.toHaveBeenCalled();
});

test('old account store-listener failure is suppressed after B becomes current',async()=>{
  const {client,store,request,setSession}=setup(),old=deferred<any>();let callback!:()=>void;
  (store.subscribe as jest.Mock).mockImplementation((fn:()=>void)=>{callback=fn;return {remove:jest.fn()};});
  request.mockImplementationOnce(async()=>old.promise).mockImplementation(async()=>({...status(),obfuscatedAccountId:'b'.repeat(64)}));
  const change=jest.fn(),error=jest.fn(),listener=client.subscribe(change,error);callback();
  setSession('session-B');client.clearAccount();await client.load();old.reject(Error('synthetic-offline'));
  for(let i=0;i<10;i++)await Promise.resolve();expect(error).not.toHaveBeenCalled();expect(change).not.toHaveBeenCalled();expect(client.view().status?.obfuscatedAccountId).toBe('b'.repeat(64));listener.remove();
});

test('a recreated client restores server-known subscription even when device purchase inventory is empty',async()=>{
  const {account,store,setStatus}=setup();setStatus(status([verified('canceled',true)]));
  const recreated=new SubscriptionClient(account,store);expect(recreated.view().status).toBeNull();
  const value=await recreated.restore();expect(value.status?.subscriptions[0]).toMatchObject({state:'canceled',eligible:true});expect(store.querySubscriptions).toHaveBeenCalledTimes(1);
  expect(store.purchaseSubscription).not.toHaveBeenCalled();expect(value).not.toHaveProperty('credits');
});
