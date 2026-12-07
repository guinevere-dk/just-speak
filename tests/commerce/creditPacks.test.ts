import {mkdtempSync,rmSync,readFileSync,existsSync} from 'fs';
import {join} from 'path';
import {tmpdir} from 'os';
import Database from 'better-sqlite3';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {CreditPackService,CreditPackLifecycleProcessor,verifyCreditPackResponse} from '../../src/server/billing/creditPackService';
import {CreditPackClient,CreditPackStoreClient} from '../../src/commerce/billing/creditPackClient';
import {CREDIT_PACKS,CreditPackOffer} from '../../src/commerce/billing/creditPacks';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {principal,binding,deferred} from '../helpers/billingFixtures';
import type {AccountRequestAuthority} from '../../src/server/accounts/accountSessionService';
import type {BillingAccountClient} from '../../src/commerce/billing/subscriptionClient';
let root:string,now:number,ledger:SqliteCreditPackLedger,opened:{close():void}[],publisher:any,server:CreditPackService,auth:AccountRequestAuthority,session:string|null;
const key=Buffer.alloc(32,91),hash='a'.repeat(64),token='synthetic-credit-token';
const p=(id='fixture-account')=>{const r=principal(id);if(r.account.kind==='signed_in')r.account.session.expiresAtMs=now+3600000;return r;};
const receipt=(i:number)=>'res_'+i.toString(16).padStart(32,'0');
const response=(state='PURCHASED',consumed=false)=>({kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:binding,purchaseStateContext:{purchaseState:state},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.synthetic-order',purchaseCompletionTime:new Date(now).toISOString(),productLineItem:[{productId:CREDIT_PACKS[0].productId,productOfferDetails:{purchaseOptionId:'buy',quantity:1,consumptionState:consumed?'CONSUMPTION_STATE_CONSUMED':'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]});
const open=(legacy?:SqliteAllowanceLedger)=>{const s=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key,()=>now,legacy);opened.push(s);return s;};
const authority=()=>({principal:p(),assertCurrent:jest.fn(),revalidate:jest.fn(async()=>true),dispose:jest.fn()}) as unknown as AccountRequestAuthority;
const spend=(i:number)=>{ledger.reserve(p(),'job-'+i,hash);ledger.complete(p(),'job-'+i,receipt(i),hash);};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-credit-'));now=Date.UTC(2026,0,31,12);opened=[];session='session-A';ledger=open();ledger.enroll(p());auth=authority();publisher={getProductPurchase:jest.fn(async()=>response()),consumeProduct:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]}))};server=new CreditPackService({ledger,publisher,salesEnabled:true,allowTestPurchases:false,now:()=>now});});
afterEach(()=>{opened.reverse().forEach(s=>s.close());rmSync(root,{recursive:true,force:true});});
test.each(CREDIT_PACKS)('$name catalog maps only the approved price to $credits credits',pack=>{ledger.grant(p(),token,pack.productId,'{}');expect(ledger.status(p()).purchasedRemaining).toBe(pack.credits);expect(pack.priceAmountMicros).toBe(String(pack.priceKrw*1000000));});
test('reserve is a visible hold; only durable successful result deducts once; errors release without charge',()=>{
  ledger.reserve(p(),'held',hash);expect(ledger.status(p())).toMatchObject({remaining:3,available:2,reserved:1});ledger.releaseUndispatched('fixture-account','held');expect(ledger.status(p())).toMatchObject({remaining:3,available:3,reserved:0});
  ledger.reserve(p(),'success',hash);ledger.complete(p(),'success',receipt(1),hash);ledger.complete(p(),'success',receipt(1),hash);expect(ledger.status(p()).remaining).toBe(2);expect(()=>ledger.reserve(p(),'success','b'.repeat(64))).toThrow('IDEMPOTENCY_CONFLICT');
});
test('free first, monthly free never accumulates, purchased credits survive years and sessions',()=>{
  ledger.grant(p(),token,CREDIT_PACKS[0].productId,'{}');spend(1);spend(2);spend(3);expect(ledger.status(p())).toMatchObject({freeRemaining:0,purchasedRemaining:5});spend(4);expect(ledger.jobInfo(p(),'job-4')?.purchaseRef).toBe(purchaseReference(token));
  now=Date.UTC(2026,1,28,12);expect(ledger.status(p())).toMatchObject({freeRemaining:3,purchasedRemaining:4,remaining:7});now=Date.UTC(2029,2,31,12);const second=open();const changed=p();if(changed.account.kind==='signed_in')changed.account.session.sessionId='new-device';second.enroll(changed);expect(second.status(changed)).toMatchObject({freeRemaining:3,purchasedRemaining:4,remaining:7});
});
test('month boundary cannot invalidate a successful request reserved in the previous window or refill old free holds',()=>{
  ledger.reserve(p(),'old-window',hash);now=Date.UTC(2026,1,28,12);ledger.complete(p(),'old-window',receipt(1),hash);expect(ledger.status(p())).toMatchObject({freeRemaining:3,reserved:0});ledger.releaseUndispatched('fixture-account','old-window');expect(ledger.status(p()).remaining).toBe(3);
});
test('two SQLite connections cannot reserve or commit the final available credit twice',()=>{spend(1);spend(2);const other=open();ledger.reserve(p(),'last',hash);expect(()=>other.reserve(p(),'different',hash)).toThrow('ALLOWANCE_EXHAUSTED');expect(other.reserve(p(),'last',hash)).toMatchObject({kind:'replay',state:'reserved'});other.complete(p(),'last',receipt(3),hash);expect(ledger.status(p())).toMatchObject({remaining:0,available:0});});
test('exhausted purchased balance returns to free capacity after monthly renewal without keeping a stale paid plan',()=>{ledger.grant(p(),token,CREDIT_PACKS[0].productId,'{}');expect(ledger.activePaidAccountCount()).toBe(1);for(let i=1;i<=8;i++)spend(i);expect(ledger.activePaidAccountCount()).toBe(0);now=Date.UTC(2026,1,28,12);expect(ledger.status(p())).toMatchObject({plan:'free',freeRemaining:3,purchasedRemaining:0,exhausted:false});});
test('server verifies before durable grant and consumes only once despite replay and restart',async()=>{
  await server.verify(auth,token);await server.verify(auth,token);expect(ledger.status(p()).purchasedRemaining).toBe(5);const second=open();expect(second.status(p()).purchasedRemaining).toBe(5);expect(second.pendingConsumptions()).toHaveLength(0);
  const bytes=Buffer.concat(['','-wal'].filter(s=>existsSync(join(root,'credit-packs.sqlite'+s))).map(s=>readFileSync(join(root,'credit-packs.sqlite'+s))));expect(bytes.includes(Buffer.from(token))).toBe(false);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
});
test('account/session revocation while Publisher is pending prevents any grant or consume',async()=>{
  const wait=deferred<unknown>();publisher.getProductPurchase.mockReturnValueOnce(wait.promise);const work=server.verify(auth,token);(auth.revalidate as jest.Mock).mockResolvedValue(false);wait.resolve(response());await expect(work).rejects.toThrow('ACCOUNT_REQUIRED');expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();
});
test.each(['PENDING','CANCELLED'])('%s never grants or consumes',async state=>{publisher.getProductPurchase.mockResolvedValue(response(state));await server.verify(auth,token);expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();});
test('consumed purchase missing from durable ledger requires review rather than minting a duplicate',async()=>{publisher.getProductPurchase.mockResolvedValue(response('PURCHASED',true));await expect(server.verify(auth,token)).rejects.toThrow('PURCHASE_RESTORE_REVIEW_REQUIRED');expect(ledger.status(p()).purchasedRemaining).toBe(0);});
test.each(['binding','product','quantity','rental','test','state','plan','completion'])('rejects invalid %s authority',async field=>{
  const r:any=response();if(field==='binding')r.obfuscatedExternalAccountId='different';if(field==='product')r.productLineItem[0].productId='verory_monthly_33';if(field==='quantity')r.productLineItem[0].productOfferDetails.quantity=2;if(field==='rental')r.productLineItem[0].productOfferDetails.rentOfferDetails={};if(field==='test')r.testPurchaseContext={fopType:'TEST'};if(field==='state')r.purchaseStateContext.purchaseState='UNKNOWN';if(field==='plan')r.productLineItem[0].productOfferDetails.purchaseOptionId='other';if(field==='completion')r.purchaseCompletionTime='not-a-date';
  expect(()=>verifyCreditPackResponse(r,token,binding,false)).toThrow();publisher.getProductPurchase.mockResolvedValue(r);await expect(server.verify(auth,token)).rejects.toThrow();expect(ledger.status(p()).purchasedRemaining).toBe(0);
});
test('failed consume is durably retried after restart without a second grant',async()=>{
  publisher.consumeProduct.mockRejectedValueOnce(Error('offline'));expect(await server.verify(auth,token)).toMatchObject({consumptionPending:true});const second=open();expect(second.pendingConsumptions()[0].token).toBe(token);const lifecycle=new CreditPackLifecycleProcessor({ledger:second,publisher,salesEnabled:true,allowTestPurchases:false,now:()=>now,accountForBillingBinding:value=>value===binding?'fixture-account':null,bindingForAccount:id=>id==='fixture-account'?binding:null});await lifecycle.retryAcknowledgements();expect(second.pendingConsumptions()).toHaveLength(0);expect(second.status(p()).purchasedRemaining).toBe(5);
});
test('another account cannot reclaim a delivered purchase',async()=>{await server.verify(auth,token);const b=authority();(b as any).principal=p('fixture-b');ledger.enroll(b.principal);await expect(server.verify(b,token)).rejects.toThrow('PURCHASE_ACCOUNT_MISMATCH');expect(ledger.status(b.principal).remaining).toBe(3);});
test('refund is idempotent, revokes unused credits, fences replay and retains successful result receipts',async()=>{
  await server.verify(auth,token);for(let i=1;i<=4;i++)spend(i);ledger.revokePurchase(purchaseReference(token));ledger.revokePurchase(purchaseReference(token));expect(ledger.status(p())).toMatchObject({purchasedRemaining:0,refundDebt:1});expect(ledger.jobInfo(p(),'job-4')).toMatchObject({state:'committed',result_id:receipt(4)});await expect(server.verify(auth,token)).rejects.toThrow('PURCHASE_REVOKED');
  ledger.grant(p(),'new-purchase',CREDIT_PACKS[0].productId,'{}');expect(ledger.status(p()).purchasedRemaining).toBe(4);
});
test('refund before verification leaves a durable tombstone; out of order callbacks cannot grant',async()=>{ledger.revokePurchase(purchaseReference(token));await expect(server.verify(auth,token)).rejects.toThrow('PURCHASE_REVOKED');expect(open().purchaseBlocked(purchaseReference(token))).toBe(true);});
test('refund worker confirms Voided API data, including consumed purchases missing from device inventory',async()=>{
  await server.verify(auth,token);publisher.listVoidedPurchases.mockResolvedValue({voidedPurchases:[{purchaseToken:token,voidedTimeMillis:String(now)}]});const worker=new CreditPackLifecycleProcessor({ledger,publisher,salesEnabled:false,allowTestPurchases:false,now:()=>now});await worker.process({kind:'voided',token,orderId:'GPA.synthetic-order',productType:2});expect(ledger.status(p()).purchasedRemaining).toBe(0);
});
test('reviewed expired legacy migration preserves jobs without granting expired credits and fences unresolved paid work',()=>{
  const legacy=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);opened.push(legacy);
  const setup=(id:string,ref:string)=>{const owner=p(id);legacy.enroll(owner);legacy.reconcilePaid(owner,{purchaseRef:'play_'+ref.repeat(64),productId:'legacy',basePlanId:'monthly',state:'active',expiresAtMs:now+1000,verifiedAtMs:now,eligible:true,acknowledgementPending:false},'renewal');return owner;};
  const finished=setup('expired-finished','b'),pending=setup('expired-pending','c');
  legacy.reserve(finished,'paid-result',hash);legacy.complete(finished,'paid-result',receipt(91),hash);legacy.reserve(pending,'paid-uncertain',hash);
  const reviewed=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key,()=>now,legacy,true);opened.push(reviewed);
  expect(()=>reviewed.enroll(finished)).toThrow('BILLING_MIGRATION_REVIEW_REQUIRED');
  now+=1001;expect(()=>open(legacy).enroll(p('expired-finished'))).toThrow('BILLING_MIGRATION_REVIEW_REQUIRED');
  reviewed.enroll(p('expired-finished'));reviewed.enroll(p('expired-finished'));
  expect(reviewed.status(p('expired-finished'))).toMatchObject({freeRemaining:3,purchasedRemaining:0,refundDebt:0});
  expect(reviewed.reserve(p('expired-finished'),'paid-result',hash)).toMatchObject({kind:'replay',state:'committed',resultId:receipt(91)});
  expect(()=>reviewed.enroll(p('expired-pending'))).toThrow('BILLING_MIGRATION_REVIEW_REQUIRED');
  expect(legacy.jobInfo(p('expired-pending'),'paid-uncertain')?.state).toBe('reserved');
});
test('free history migrates once preserving anchor and existing jobs, while paid migration requires explicit review',()=>{
  const legacy=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);opened.push(legacy);const migrated=p('legacy-free');legacy.enroll(migrated);legacy.reserve(migrated,'old',hash);legacy.complete(migrated,'old',receipt(80),hash);
  const destination=open(legacy);destination.enroll(migrated);destination.enroll(migrated);expect(destination.status(migrated).freeRemaining).toBe(2);expect(destination.reserve(migrated,'old',hash)).toMatchObject({kind:'replay',state:'committed'});
  const paid=p('legacy-paid');legacy.enroll(paid);legacy.reconcilePaid(paid,{purchaseRef:'play_'+'b'.repeat(64),productId:'legacy',basePlanId:'monthly',state:'active',expiresAtMs:now+100000,verifiedAtMs:now,eligible:true,acknowledgementPending:false},'renewal');expect(()=>destination.enroll(paid)).toThrow('BILLING_MIGRATION_REVIEW_REQUIRED');
});
test('foreign schema is rejected without mutating it and paid account deletion remains blocked',async()=>{await server.verify(auth,token);expect(()=>ledger.deleteFreeAccount('fixture-account')).toThrow('ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED');const other=mkdtempSync(join(tmpdir(),'verory-credit-foreign-'));try{const path=join(other,'credit-packs.sqlite'),db=new Database(path);db.exec('CREATE TABLE private_data(secret TEXT)');db.close();expect(()=>new SqliteCreditPackLedger(path,other,key)).toThrow('NOT_CREDIT_PACK_DATABASE');const check=new Database(path);expect(check.pragma('user_version',{simple:true})).toBe(0);check.close();}finally{rmSync(other,{recursive:true,force:true});}});
function clientFixture(){const offer:CreditPackOffer={...CREDIT_PACKS[0],purchaseOptionId:'buy',offerToken:'fixture-offer',formattedPrice:'2,900원'},store:CreditPackStoreClient={getCreditPackOffers:jest.fn(async()=>[offer]),queryCreditPacks:jest.fn(async()=>[]),purchaseCreditPack:jest.fn(async()=>[{purchaseToken:token,productIds:[offer.productId],state:'purchased' as const}]),cancelPendingPurchase:jest.fn(),subscribe:()=>({remove:jest.fn()})};
  const account:BillingAccountClient={sessionKey:()=>session,request:async<T>(path:'/api/v1/billing/status'|'/api/v1/billing/verify',body?:{purchaseToken:string}):Promise<T>=>(path.endsWith('verify')?await server.verify(auth,body!.purchaseToken):server.status(auth)) as T};return {client:new CreditPackClient(account,store),store,offer};}
test('production client/server checkout, duplicate callbacks, reinstall with empty Play inventory retain one grant',async()=>{const {client,store,offer}=clientFixture();await client.load();await client.purchase(offer);await client.load(true);await client.load(true);expect(ledger.status(p()).purchasedRemaining).toBe(5);client.clearAccount();session='new-device-session';const next=clientFixture();await next.client.load(true);expect(next.client.view().status?.purchases).toHaveLength(1);expect(ledger.status(p()).remaining).toBe(8);expect(store.purchaseCreditPack).toHaveBeenCalledTimes(1);});
test('price/offer changes and session switches fence checkout before device launch',async()=>{const {client,store,offer}=clientFixture();await client.load();(store.getCreditPackOffers as jest.Mock).mockResolvedValue([{...offer,priceAmountMicros:'1'}]);await expect(client.purchase(offer)).rejects.toThrow('OFFER_UNAVAILABLE');expect(store.purchaseCreditPack).not.toHaveBeenCalled();const wait=deferred<CreditPackOffer[]>();(store.getCreditPackOffers as jest.Mock).mockReturnValue(wait.promise);const work=client.load();await Promise.resolve();session='different';wait.resolve([offer]);await expect(work).rejects.toThrow('ACCOUNT_CHANGED');expect(client.view().status).toBeNull();});
test('load(true) with empty Play inventory avoids a second billing status call and purchase clears queued store callbacks emitted during checkout',async()=>{
  jest.useFakeTimers();
  try{
    let listener:(()=>void)|undefined,statusCalls=0;
    const offer:CreditPackOffer={...CREDIT_PACKS[0],purchaseOptionId:'buy',offerToken:'fixture-offer',formattedPrice:'2,900원'};
    const store:CreditPackStoreClient={
      getCreditPackOffers:jest.fn(async()=>[offer]),
      queryCreditPacks:jest.fn(async()=>[]),
      purchaseCreditPack:jest.fn(async()=>{listener?.();return [{purchaseToken:token,productIds:[offer.productId],state:'purchased' as const}];}),
      cancelPendingPurchase:jest.fn(),
      subscribe:fn=>{listener=fn;return{remove:jest.fn()};},
    };
    const account:BillingAccountClient={sessionKey:()=>session,request:async<T>(path:'/api/v1/billing/status'|'/api/v1/billing/verify',body?:{purchaseToken:string}):Promise<T>=>{if(path==='/api/v1/billing/status')statusCalls++;return(path.endsWith('verify')?await server.verify(auth,body!.purchaseToken):server.status(auth)) as T;}};
    const client=new CreditPackClient(account,store);
    const sub=client.subscribe(jest.fn(),jest.fn());
    await client.load(true);
    expect(statusCalls).toBe(1);
    await client.purchase(offer);
    expect(statusCalls).toBe(3);
    jest.advanceTimersByTime(1500);
    await Promise.resolve();
    expect(statusCalls).toBe(3);
    expect(store.queryCreditPacks).toHaveBeenCalledTimes(1);
    sub.remove();
  }finally{jest.useRealTimers();}
});
test('load(true) keeps store offers when device Play inventory holds another account purchase that fails verification',async()=>{
  const foreignToken='foreign_token_long_enough_for_play_validation_123456';
  const offer:CreditPackOffer={...CREDIT_PACKS[0],purchaseOptionId:'buy',offerToken:'fixture-offer',formattedPrice:'2,900원'};
  const store:CreditPackStoreClient={
    getCreditPackOffers:jest.fn(async()=>[offer]),
    queryCreditPacks:jest.fn(async()=>[{purchaseToken:foreignToken,productIds:[offer.productId],state:'purchased' as const}]),
    purchaseCreditPack:jest.fn(async()=>[{purchaseToken:foreignToken,productIds:[offer.productId],state:'purchased' as const}]),
    cancelPendingPurchase:jest.fn(),
    subscribe:()=>({remove:jest.fn()}),
  };
  const account:BillingAccountClient={
    sessionKey:()=>session,
    request:async<T>(path:'/api/v1/billing/status'|'/api/v1/billing/verify',body?:{purchaseToken:string}):Promise<T>=>{
      if(path==='/api/v1/billing/verify'&&body?.purchaseToken===foreignToken)throw Error('BILLING_UNAVAILABLE');
      return server.status(auth) as T;
    },
  };
  const client=new CreditPackClient(account,store);
  const view=await client.load(true);
  expect(view.status?.available).toBe(true);
  expect(view.offers).toHaveLength(1);
  expect(view.status?.purchases).toHaveLength(0);
  await expect(client.purchase(offer)).rejects.toThrow('BILLING_UNAVAILABLE');
});
