import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {BillingAccountClient,BillingStoreClient,SubscriptionClient,SubscriptionOffer} from '../../src/commerce/billing/subscriptionClient';
import {SubscriptionService,BillingPrincipal} from '../../src/server/billing/subscriptionService';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {policy,playResponse,principal,token,binding} from '../../tests/helpers/billingFixtures';

// This composes production client + server verifier + durable SQLite projection.
// Store callbacks, Publisher and auth are synthetic; no HTTP/provider/device/payment call.
const offer:SubscriptionOffer={...policy.products[0],offerToken:'fixture-offer',formattedPrice:'fixture price',currencyCode:'KRW',billingPeriod:'P1M',priceAmountMicros:'123000000'};
let root:string,now:number,expiry:number,providerState:string,order:string,key:string|null,current:BillingPrincipal;
let subscriptions:SqliteSubscriptionStore,ledger:SqliteAllowanceLedger,server:SubscriptionService,client:SubscriptionClient;
let publisher:{getSubscription:jest.Mock;acknowledgeSubscription:jest.Mock},store:BillingStoreClient,account:BillingAccountClient;
const activePrincipal=(id='fixture-account')=>{const p=principal(id);if(p.account.kind==='signed_in')p.account.session.expiresAtMs=now+3_600_000;return p;};
function open(){
  subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,97));
  ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  server=new SubscriptionService(policy,publisher,subscriptions,async p=>p.account.kind==='signed_in'&&current.account.kind==='signed_in'&&p.account.identity.accountId===current.account.identity.accountId,
    (p,s)=>{if(s.allowancePeriodKey)ledger.reconcilePaid(p,s,s.allowancePeriodKey);else if(s.eligible)throw Error('ALLOWANCE_RENEWAL_EVIDENCE_REQUIRED');return undefined;},()=>now);
}
const spend=(id:string)=>{ledger.reserve(current,id,'a'.repeat(64));ledger.complete(current,id,'res_'+id.charCodeAt(0).toString(16).padStart(32,'0'),'a'.repeat(64));};
beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'verory-composed-subscription-'));now=Date.UTC(2026,0,31,12);expiry=Date.UTC(2026,1,28,12);providerState='SUBSCRIPTION_STATE_ACTIVE';order='fixture-order-1';key='session-A';current=activePrincipal();
  publisher={getSubscription:jest.fn(async()=>{const r=playResponse(providerState);r.lineItems[0].expiryTime=new Date(expiry).toISOString();r.lineItems[0].latestSuccessfulOrderId=order;return r;}),acknowledgeSubscription:jest.fn(async()=>{})};
  open();ledger.enroll(current);
  account={sessionKey:()=>key,request:async<T>(path:'/api/v1/billing/status'|'/api/v1/billing/verify',body?:{purchaseToken:string}):Promise<T>=>{
    if(!key)throw Error('ACCOUNT_REQUIRED');
    // Same fail-closed paid projection boundary as accountBillingRoutes.
    ledger.withholdPaid(current);
    return (path.endsWith('/verify')?await server.verify(current,body!.purchaseToken):await server.status(current)) as T;
  }};
  store={getSubscriptionOffers:jest.fn(async()=>[offer]),querySubscriptions:jest.fn(async()=>[]),purchaseSubscription:jest.fn(async()=>[{purchaseToken:token,productIds:[offer.productId],state:'purchased' as const}]),cancelPendingPurchase:jest.fn(),subscribe:jest.fn(()=>({remove:jest.fn()}))};
  client=new SubscriptionClient(account,store);
});
afterEach(()=>{ledger.close();subscriptions.close();rmSync(root,{recursive:true,force:true});});

test('client checkout, duplicate restore, cancellation/grace and a new successful renewal share one non-stacking ledger',async()=>{
  spend('f');expect(ledger.status(current)).toMatchObject({plan:'free',total:3,remaining:2});
  await client.load();expect((await client.purchase(offer)).status?.subscriptions[0]).toMatchObject({state:'active',eligible:true});
  expect(store.purchaseSubscription).toHaveBeenCalledWith(offer.productId,offer.basePlanId,offer.offerToken,binding,{priceAmountMicros:offer.priceAmountMicros,currencyCode:offer.currencyCode,billingPeriod:offer.billingPeriod});
  expect(ledger.status(current)).toMatchObject({plan:'paid',total:33,remaining:32});spend('p');
  (store.querySubscriptions as jest.Mock).mockResolvedValue([{purchaseToken:token,productIds:[offer.productId],state:'purchased'},{purchaseToken:token,productIds:[offer.productId],state:'pending'}]);
  await client.restore();await client.restore();expect(ledger.status(current).remaining).toBe(31);
  providerState='SUBSCRIPTION_STATE_CANCELED';expect((await client.restore()).status?.subscriptions[0]).toMatchObject({state:'canceled',eligible:true});expect(ledger.status(current).remaining).toBe(31);
  providerState='SUBSCRIPTION_STATE_IN_GRACE_PERIOD';expiry+=86400000;await client.restore();expect(ledger.status(current).remaining).toBe(31);
  providerState='SUBSCRIPTION_STATE_ACTIVE';order='fixture-order-2';expiry=Date.UTC(2026,2,31,12);now+=1000;
  await client.restore();await client.restore();expect(ledger.status(current)).toMatchObject({plan:'paid',total:33,remaining:33});expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);
});

test('pending checkout, provider outage, hold and exact expiry never authorize from the purchased device callback',async()=>{
  providerState='SUBSCRIPTION_STATE_PENDING';expect((await client.purchase(offer)).pending).toBe(true);expect(ledger.status(current)).toMatchObject({plan:'free',remaining:3});expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
  providerState='SUBSCRIPTION_STATE_ACTIVE';await client.restore();expect(ledger.status(current).total).toBe(33);
  publisher.getSubscription.mockRejectedValueOnce(Error('fixture-offline'));await expect(client.restore()).rejects.toThrow('fixture-offline');expect(client.view().status).toBeNull();expect(()=>ledger.reserve(current,'offline','a'.repeat(64))).toThrow('ALLOWANCE_REVERIFY_REQUIRED');
  providerState='SUBSCRIPTION_STATE_ON_HOLD';expect((await client.restore()).status?.subscriptions[0].eligible).toBe(false);expect(()=>ledger.reserve(current,'hold','a'.repeat(64))).toThrow('ALLOWANCE_REVERIFY_REQUIRED');
  now=expiry-1;current=activePrincipal();providerState='SUBSCRIPTION_STATE_CANCELED';await client.restore();expect(ledger.status(current).plan).toBe('paid');
  now=expiry;current=activePrincipal();providerState='SUBSCRIPTION_STATE_EXPIRED';expect((await client.restore()).status?.subscriptions[0].eligible).toBe(false);expect(ledger.status(current)).toMatchObject({plan:'free',total:3,remaining:3});await client.restore();expect(ledger.status(current).remaining).toBe(3);
  expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);
});

test('durable restart restores a server-known canceled purchase with empty inventory; a switched account cannot steal it',async()=>{
  await client.purchase(offer);spend('p');providerState='SUBSCRIPTION_STATE_CANCELED';await client.restore();
  client.clearAccount();ledger.close();subscriptions.close();open();client=new SubscriptionClient(account,store);
  expect((await client.restore()).status?.subscriptions[0]).toMatchObject({state:'canceled',eligible:true});expect(ledger.status(current).remaining).toBe(32);expect(store.querySubscriptions).toHaveBeenCalled();
  key=null;client.clearAccount();await expect(client.restore()).rejects.toThrow('ACCOUNT_REQUIRED');expect(client.view().status).toBeNull();
  key='session-B';current=activePrincipal('fixture-account-b');ledger.enroll(current);(store.querySubscriptions as jest.Mock).mockResolvedValue([{purchaseToken:token,productIds:[offer.productId],state:'purchased'}]);
  await expect(client.restore()).rejects.toThrow('PURCHASE_ACCOUNT_MISMATCH');expect(client.view().status).toBeNull();expect(ledger.status(current)).toMatchObject({plan:'free',remaining:3});
  key='session-A-2';current=activePrincipal();client.clearAccount();(store.querySubscriptions as jest.Mock).mockResolvedValue([]);await client.restore();expect(ledger.status(current).remaining).toBe(32);expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);
});
