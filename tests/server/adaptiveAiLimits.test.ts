import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';import {join} from 'path';
import {BetaStore} from '../../src/server/betaStore';
import {mockSafetyConfig} from '../../src/server/betaConfig';
import {accountAttemptBudget} from '../../src/server/adaptiveAiLimits';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {purchaseReference} from '../../src/server/billing/playPublisher';

let root:string,store:BetaStore,now:Date,sequence:number;
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-adaptive-ai-'));now=new Date('2026-10-20T00:00:00Z');sequence=0;store=new BetaStore(join(root,'gateway.sqlite'),()=>now);});
afterEach(()=>{store.close();if(!root.includes('verory-adaptive-ai-'))throw Error('UNSAFE_TEST_PATH');rmSync(root,{recursive:true,force:true});});
const config=()=>({...mockSafetyConfig(store.path),perTokenDailyAsr:66,perTokenDailyLlm:66,globalDailyAttempts:200});
function dispatch(token:string,account:string,plan:'free'|'paid',paid:number,operation:'transcription'|'answer_generation'='answer_generation'){
  now=new Date(now.getTime()+60000);
  store.reserveAccount(token,operation,'fixture-'+(++sequence),config(),()=>{},accountAttemptBudget({accountId:account,plan},paid));
}
test('free exhaustion cannot consume paid capacity; paid cohort grows immediately beyond former 200-call free pool',()=>{
  for(let a=0;a<33;a++){const token=store.create('free-'+a).record.id;for(let i=0;i<6;i++)dispatch(token,'free-'+a,'free',1);}
  const lastFree=store.create('free-33').record.id;for(let i=0;i<2;i++)dispatch(lastFree,'free-33','free',1);
  expect(store.globalUsage()).toBe(200);
  expect(()=>dispatch(store.create('free-extra').record.id,'free-extra','free',1)).toThrow(expect.objectContaining({code:'DAILY_QUOTA_EXCEEDED'}));
  const one=store.create('paid-one').record.id;for(let i=0;i<33;i++){dispatch(one,'paid-one','paid',1,'transcription');dispatch(one,'paid-one','paid',1);}
  expect(store.globalUsage()).toBe(266);
  const two=store.create('paid-two').record.id;for(let i=0;i<33;i++){dispatch(two,'paid-two','paid',2,'transcription');dispatch(two,'paid-two','paid',2);}
  expect(store.globalUsage()).toBe(332);
});
test('all devices of an account share stage ceiling and burst limit; counter rejection is atomic',()=>{
  const first=store.create('first-install').record.id,second=store.create('second-install').record.id;
  const budget=accountAttemptBudget({accountId:'same-owner',plan:'paid'},1);
  for(let i=0;i<12;i++)store.reserveAccount(i%2?first:second,'answer_generation','burst-'+i,config(),()=>{},budget);
  expect(()=>store.reserveAccount(second,'transcription','burst-rejected',config(),()=>{},budget)).toThrow(expect.objectContaining({code:'RATE_LIMITED'}));
  expect(store.globalUsage()).toBe(12);
  for(let i=12;i<66;i++)dispatch(i%2?first:second,'same-owner','paid',1);
  expect(()=>dispatch(second,'same-owner','paid',1)).toThrow(expect.objectContaining({code:'DAILY_QUOTA_EXCEEDED'}));
  expect(store.globalUsage()).toBe(66);
});
test('cohort ceiling and counters survive restart, never shrink mid-day, reset at UTC midnight',()=>{
  const a=store.create('paid-a').record.id,b=store.create('paid-b').record.id,c=store.create('paid-c').record.id;
  for(let i=0;i<66;i++)dispatch(a,'owner-a','paid',2);
  store.close();store=new BetaStore(join(root,'gateway.sqlite'),()=>now);
  for(let i=0;i<66;i++)dispatch(b,'owner-b','paid',1);
  // Existing cohort high-water is 264, not the now-smaller 132.
  expect(()=>dispatch(c,'owner-c','paid',1)).not.toThrow();
  expect(store.globalUsage()).toBe(133);
  now=new Date('2026-10-21T00:00:00Z');expect(store.globalUsage()).toBe(0);
  expect(()=>dispatch(c,'owner-c','paid',1)).not.toThrow();expect(store.globalUsage()).toBe(1);
});
test('tampered policy, invalid count, failed authority and revoked installation cannot spend capacity',()=>{
  const token=store.create('revoked').record.id,budget=accountAttemptBudget({accountId:'owner',plan:'paid'},1);
  expect(()=>store.reserveAccount(token,'transcription','tampered',config(),()=>{},{...budget,paidDailyAttempts:999999})).toThrow(expect.objectContaining({code:'SERVICE_NOT_READY'}));
  expect(()=>store.reserveAccount(token,'transcription','authority',config(),()=>{throw Error('revoked-account');},budget)).toThrow('revoked-account');
  store.revoke(token);expect(()=>dispatch(token,'owner','paid',1)).toThrow(expect.objectContaining({code:'AUTH_REVOKED'}));
  expect(store.globalUsage()).toBe(0);
  for(const n of [-1,NaN,Infinity,0,Number.MAX_SAFE_INTEGER])expect(()=>accountAttemptBudget({accountId:'owner',plan:'paid'},n)).toThrow();
});
test('capacity counts distinct approved paid owners; pending/held/expired/wrong plans never increase it',()=>{
  const subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,91));
  const time=now.getTime(),productId='fixture-product',basePlanId='fixture-monthly';
  const publish=(owner:string,key:string,overrides={})=>{const token='fixture-token-'+key;subscriptions.registerAccount(owner);const ticket=subscriptions.begin(owner,token);
    subscriptions.publish(ticket,token,'fixture_binding_123456789',{purchaseRef:purchaseReference(token),productId,basePlanId,state:'active',eligible:true,acknowledgementPending:false,expiresAtMs:time+86400000,verifiedAtMs:time,...overrides});};
  try{
    publish('owner-a','a1');publish('owner-a','a2');publish('owner-b','b',{state:'canceled'});publish('owner-c','c',{state:'grace'});
    for(const state of ['pending','hold','paused','expired','revoked','unknown'])publish('owner-'+state,state,{state,eligible:false});
    publish('owner-wrong','wrong',{productId:'another'});publish('owner-expired','expiry',{expiresAtMs:time});publish('owner-future','future',{verifiedAtMs:time+1});
    expect(subscriptions.activePaidAccountCount(time,productId,basePlanId)).toBe(3);
    // A status refresh/logout is not a subscription expiration or a credit grant.
    subscriptions.begin('owner-a','fixture-token-a1');subscriptions.invalidateAccount('owner-c');
    expect(subscriptions.activePaidAccountCount(time,productId,basePlanId)).toBe(3);
    publish('owner-b','b',{state:'revoked',eligible:false});expect(subscriptions.activePaidAccountCount(time,productId,basePlanId)).toBe(2);
    expect(subscriptions.activePaidAccountCount(time+86400000,productId,basePlanId)).toBe(0);
  }finally{subscriptions.close();}
});


test('paid total remains a hard breaker and a newly verified subscriber expands it immediately',()=>{
 const a=store.create('paid-pool-a').record.id,b=store.create('paid-pool-b').record.id;
 for(let i=0;i<66;i++){dispatch(a,'pool-owner','paid',1,'transcription');dispatch(a,'pool-owner','paid',1);}
 expect(store.globalUsage()).toBe(132);
 expect(()=>dispatch(b,'new-owner','paid',1)).toThrow(expect.objectContaining({code:'DAILY_QUOTA_EXCEEDED'}));
 expect(store.globalUsage()).toBe(132);
 expect(()=>dispatch(b,'new-owner','paid',2)).not.toThrow();expect(store.globalUsage()).toBe(133);
});
