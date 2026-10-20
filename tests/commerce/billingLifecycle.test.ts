import {mkdtempSync,rmSync} from 'fs';import {tmpdir} from 'os';import {join} from 'path';import {createHash} from 'crypto';import type {Server} from 'http';
import {BillingLifecycleProcessor,createBillingNotificationHandler,GooglePubSubPushAuthenticator,parsePlayNotification} from '../../src/server/billing/billingLifecycle';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SubscriptionService} from '../../src/server/billing/subscriptionService';import {purchaseReference} from '../../src/server/billing/playPublisher';
import {BetaStore} from '../../src/server/betaStore';import {mockSafetyConfig} from '../../src/server/betaConfig';import {createGatewayServer} from '../../src/server/gatewayServer';
import {listenLocalHttp} from '../helpers/localHttp';import {policy,playResponse,principal,binding,token} from '../helpers/billingFixtures';
const subscription='projects/verory/subscriptions/fixture-rtdn',audience='https://fixture.invalid/api/v1/billing/rtdn',email='fixture-push@verory.iam.gserviceaccount.com';
let root:string,now:number,subscriptions:SqliteSubscriptionStore,ledger:SqliteAllowanceLedger,beta:BetaStore,server:Server,base:string;
let publisher:{getSubscription:jest.Mock;acknowledgeSubscription:jest.Mock},voided:{listVoidedPurchases:jest.Mock},processor:BillingLifecycleProcessor,service:SubscriptionService;
let state:string,orderId:string,authenticate:{verify:jest.Mock};const p=principal();
const envelope=(part:any,messageId='fixture-message',extra={})=>({subscription,message:{messageId,data:Buffer.from(JSON.stringify({version:'1.0',packageName:'com.justspeak.app',eventTimeMillis:String(now),...part,...extra})).toString('base64')}});
const notification=(type=2)=>envelope({subscriptionNotification:{version:'1.0',notificationType:type,purchaseToken:token}});
const send=(body:any,authorization='Bearer fixture-oidc')=>fetch(base+'/api/v1/billing/rtdn',{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify(body)});
beforeEach(async()=>{
  root=mkdtempSync(join(tmpdir(),'verory-lifecycle-'));now=1000;state='SUBSCRIPTION_STATE_ACTIVE';orderId='fixture-order-1';
  subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,27));ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  beta=new BetaStore(join(root,'gateway.sqlite'));ledger.enroll(p);
  publisher={getSubscription:jest.fn(async()=>{const r=playResponse(state);r.lineItems[0].latestSuccessfulOrderId=orderId;return r;}),acknowledgeSubscription:jest.fn(async()=>{})};
  voided={listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[{purchaseToken:token,orderId,voidedTimeMillis:String(now)}]}))};
  service=new SubscriptionService(policy,publisher,subscriptions,async()=>true,(a,s)=>{if(s.allowancePeriodKey)ledger.reconcilePaid(a,s,s.allowancePeriodKey);return undefined;},()=>now);
  await service.verify(p,token);
  processor=new BillingLifecycleProcessor({policy,publisher,voided,subscriptions,allowances:ledger,bindingForAccount:()=>binding,now:()=>now});
  authenticate={verify:jest.fn(async(h)=>{if(h!=='Bearer fixture-oidc')throw Error('RTDN_AUTH_REQUIRED');})};
  server=createGatewayServer({upstreamMode:'mock',store:beta,safety:mockSafetyConfig(beta.path),onLog:()=>{},billingNotifications:createBillingNotificationHandler({subscription,authenticate,processor,now:()=>now})});base=await listenLocalHttp(server);
});
afterEach(async()=>{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));ledger.close();subscriptions.close();beta.close();rmSync(root,{recursive:true,force:true});});
test('OIDC is validated before notification handling; forged install auth/wrong package/subscription/malformed data never reaches Publisher',async()=>{
  publisher.getSubscription.mockClear();expect((await send(notification(),'Bearer jmb_fixture')).status).toBe(401);
  expect((await send({...notification(),subscription:'projects/attacker/subscriptions/fake'})).status).toBe(400);
  expect((await send(envelope({testNotification:{version:'1.0'}},'fixture-message',{packageName:'attacker.app'}))).status).toBe(400);
  expect((await send({subscription,message:{messageId:'fixture',data:'!!!'}})).status).toBe(400);expect(publisher.getSubscription).not.toHaveBeenCalled();
});
test('duplicate/out-of-order subscription notifications requery current provider state and do not mint; authenticated restore reconciles renewal once',async()=>{
  ledger.reserve(p,'spent','a'.repeat(64));ledger.complete(p,'spent','res_'+'a'.repeat(32),'a'.repeat(64));expect(ledger.status(p).remaining).toBe(32);
  expect((await send(notification())).status).toBe(204);expect((await send(notification())).status).toBe(204);expect(()=>ledger.status(p)).toThrow('ALLOWANCE_REVERIFY_REQUIRED');
  await service.status(p);expect(ledger.status(p).remaining).toBe(32);
  state='SUBSCRIPTION_STATE_ON_HOLD';expect((await send(notification(4))).status).toBe(204);expect(()=>ledger.status(p)).toThrow();
  state='SUBSCRIPTION_STATE_ACTIVE';orderId='fixture-order-2';expect((await send(notification(5))).status).toBe(204);expect(()=>ledger.status(p)).toThrow();
  await service.status(p);expect(ledger.status(p).remaining).toBe(33);await service.status(p);expect(ledger.status(p).remaining).toBe(33);
});
test.each(['CANCELED','IN_GRACE_PERIOD','ON_HOLD','PAUSED','EXPIRED','PENDING','PENDING_PURCHASE_CANCELED'])('provider %s wins over the notification type',async(s)=>{
  state='SUBSCRIPTION_STATE_'+s;expect((await send(notification(2))).status).toBe(204);
  if(['CANCELED','IN_GRACE_PERIOD'].includes(s)){await service.status(p);expect(ledger.status(p).remaining).toBe(33);}
  else expect(()=>ledger.status(p)).toThrow();
});
test('provider outage returns retry and keeps allowance withheld; unknown token/test notification creates no account or ack',async()=>{
  publisher.getSubscription.mockRejectedValueOnce(Error('fixture-offline'));expect((await send(notification())).status).toBe(503);expect(()=>ledger.status(p)).toThrow();
  const before=publisher.acknowledgeSubscription.mock.calls.length;
  expect((await send(envelope({subscriptionNotification:{version:'1.0',notificationType:4,purchaseToken:'unbound-fixture-token'}}))).status).toBe(204);
  expect((await send(envelope({testNotification:{version:'1.0'}}))).status).toBe(204);expect(publisher.acknowledgeSubscription).toHaveBeenCalledTimes(before);
});
test('full voided order is confirmed through paginated read-only API; duplicate refunds cannot revive that period',async()=>{
  const ref=purchaseReference(token),key=createHash('sha256').update(JSON.stringify([ref,orderId])).digest('hex');
  voided.listVoidedPurchases.mockResolvedValueOnce({voidedPurchases:[],tokenPagination:{nextPageToken:'fixture-page'}});
  const message=envelope({voidedPurchaseNotification:{purchaseToken:token,orderId,productType:1,refundType:1}});
  expect((await send(message)).status).toBe(204);expect(voided.listVoidedPurchases).toHaveBeenCalledTimes(2);expect(ledger.purchaseBlocked(ref,'paid:'+key)).toBe(true);
  expect((await send(message)).status).toBe(204);await expect(service.status(p)).rejects.toThrow('PURCHASE_REVOKED');
});
test('historical refund revokes the matching order, not a newer paid renewal; unconfirmed/partial/wrong orders do not fabricate revocation',async()=>{
  orderId='fixture-order-2';await service.status(p);const ref=purchaseReference(token),current=createHash('sha256').update(JSON.stringify([ref,orderId])).digest('hex');
  voided.listVoidedPurchases.mockResolvedValue({voidedPurchases:[{purchaseToken:token,orderId:'fixture-order-1',voidedTimeMillis:String(now)}]});
  expect((await send(envelope({voidedPurchaseNotification:{purchaseToken:token,orderId:'fixture-order-1',productType:1,refundType:1}}))).status).toBe(204);
  expect(ledger.purchaseBlocked(ref,'paid:'+current)).toBe(false);await service.status(p);expect(ledger.status(p).remaining).toBe(33);
  expect((await send(envelope({voidedPurchaseNotification:{purchaseToken:token,orderId:'missing',productType:1,refundType:1}}))).status).toBe(503);
  expect((await send(envelope({voidedPurchaseNotification:{purchaseToken:token,orderId,productType:1,refundType:2}}))).status).toBe(503);
});
test('cancelled processing cannot publish late provider metadata; unsupported pending refund review never approves a payment action',async()=>{
  const c=new AbortController();publisher.getSubscription.mockImplementationOnce(async()=>{c.abort();return playResponse();});
  await expect(processor.process({kind:'subscription',token},c.signal)).rejects.toThrow('RTDN_RETRY');expect(()=>ledger.status(p)).toThrow();
  expect((await send(envelope({pendingRefundReviewNotification:{version:'1.0',pendingRefundToken:'fixture',orderId,refundReason:7}}))).status).toBe(503);
});
test.each(['email','audience','verified','expiry','signature'])('official OIDC adapter fails closed for %s',async(mode)=>{
  const claims:any={aud:audience,email,email_verified:true,iss:'https://accounts.google.com',exp:10000};
  if(mode==='email')claims.email='attacker@verory.iam.gserviceaccount.com';if(mode==='audience')claims.aud='https://attacker.invalid';if(mode==='verified')claims.email_verified=false;if(mode==='expiry')claims.exp=0;
  const verifyIdToken=jest.fn(async()=>{if(mode==='signature')throw Error('fixture-invalid-signature');return {getPayload:()=>claims};});
  const auth=new GooglePubSubPushAuthenticator(audience,email,{verifyIdToken} as any,()=>now);await expect(auth.verify('Bearer fixture-token')).rejects.toThrow('RTDN_AUTH_REQUIRED');
  expect(verifyIdToken).toHaveBeenCalledWith({idToken:'fixture-token',audience});
});
test('official OIDC adapter requires exact signed Google audience/email/expiry; raw JWT decoding is never authorization',async()=>{
  const verifyIdToken=jest.fn(async()=>({getPayload:()=>({aud:audience,email,email_verified:true,iss:'https://accounts.google.com',exp:10000})}));
  await expect(new GooglePubSubPushAuthenticator(audience,email,{verifyIdToken} as any,()=>now).verify('Bearer fixture-token')).resolves.toBeUndefined();
  expect(()=>parsePlayNotification(envelope({testNotification:{version:'1.0'}},'fixture',{eventTimeMillis:'99999999'}),subscription,now)).toThrow();
});


test('ACK retry survives app closure/store reopen and only acknowledges an already delivered exact period without another grant',async()=>{
 publisher.acknowledgeSubscription.mockRejectedValueOnce(Error('synthetic-ack-offline'));await service.status(p);
 expect(subscriptions.pendingAcknowledgements(now)).toHaveLength(1);subscriptions.close();subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,27));
 processor=new BillingLifecycleProcessor({policy,publisher,voided,subscriptions,allowances:ledger,bindingForAccount:()=>binding,now:()=>now});
 publisher.acknowledgeSubscription.mockClear();await processor.retryAcknowledgements();expect(publisher.acknowledgeSubscription).toHaveBeenCalledTimes(1);expect(subscriptions.pendingAcknowledgements(now)).toEqual([]);
 const queried=publisher.getSubscription.mock.calls.length;await processor.retryAcknowledgements();expect(publisher.getSubscription).toHaveBeenCalledTimes(queried);
 service=new SubscriptionService(policy,publisher,subscriptions,async()=>true,(a,s)=>{if(s.allowancePeriodKey)ledger.reconcilePaid(a,s,s.allowancePeriodKey);return undefined;},()=>now);
 await service.status(p);expect(ledger.status(p).remaining).toBe(33);
});

test('background ACK failure remains durable for retry; hold or an undelivered new period never acknowledges or creates credits',async()=>{
 publisher.acknowledgeSubscription.mockRejectedValueOnce(Error('synthetic-ack-offline'));await service.status(p);
 publisher.acknowledgeSubscription.mockRejectedValueOnce(Error('synthetic-still-offline'));await expect(processor.retryAcknowledgements()).rejects.toThrow('RTDN_RETRY');expect(subscriptions.pendingAcknowledgements(now)).toHaveLength(1);
 publisher.acknowledgeSubscription.mockClear();state='SUBSCRIPTION_STATE_ON_HOLD';await processor.retryAcknowledgements();expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();expect(subscriptions.pendingAcknowledgements(now)).toEqual([]);
 state='SUBSCRIPTION_STATE_ACTIVE';orderId='synthetic-not-yet-delivered-order';await processor.process({kind:'subscription',token});expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
 const before=publisher.getSubscription.mock.calls.length;await processor.retryAcknowledgements();expect(publisher.getSubscription).toHaveBeenCalledTimes(before);expect(()=>ledger.status(p)).toThrow();
});
