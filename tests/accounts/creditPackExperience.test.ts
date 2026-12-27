import {randomUUID} from 'crypto';
import {vaultFixture,accountA} from './fixture';
import {AccountExperience} from '../../src/accounts/accountExperience';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {ACCOUNT_AGE_POLICY_VERSION} from '../../src/config/accountAge';
import {syntheticSubscriptionSale} from '../helpers/subscriptionLegalFixture';
import {activateGatewaySession} from '../../src/accounts/gatewaySession';
let f:Awaited<ReturnType<typeof vaultFixture>>,experience:AccountExperience,store:any,fetcher:jest.Mock;
let free:number,paid:number,failed:boolean,now:number;
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status});
beforeEach(async()=>{
  f=await vaultFixture();const guest=await f.storage.registry.guest(),vault=await f.coordinator.login(accountA,{kind:'separate',expectedGuestProfileId:guest.profileId,expectedRevision:guest.revision,expectedRecordCount:await f.storage.registry.guestRecordCount()});
  now=Date.now();free=1;paid=0;failed=false;
  const principal={account:{kind:'signed_in',identity:{...accountA,provider:'firebase',accountId:'synthetic-credit-account'},session:{accountId:'synthetic-credit-account',sessionId:'synthetic-credit-session',expiresAtMs:now+900000,revoked:false}},obfuscatedAccountId:'b'.repeat(64)};
  fetcher=jest.fn(async(url:string,opts:RequestInit)=>{
    const body=opts.body?JSON.parse(opts.body as string):null;
    if(url.endsWith('/challenge'))return json({requestId:body.request_id,revision:0,installSessionId:'synthetic-install'});
    if(url.endsWith('/session'))return json({requestId:body.request_id,sessionToken:'vas_'+'b'.repeat(43),principal});
    if(url.endsWith('/service/status'))return json({version:ACCOUNT_SERVICE_VERSION,accepted:true,acceptedAtMs:now-1000,researchRequired:false,ageDeclaration:{band:'19_plus',guardianPermission:false,assurance:'self_declared',policyVersion:ACCOUNT_AGE_POLICY_VERSION,recordedAtMs:now-1000}});
    if(url.endsWith('/billing/allowance'))return failed?json({error_code:'BILLING_UNAVAILABLE'},503):json({model:'credit-packs',plan:paid?'paid':'free',total:3+paid,remaining:free+paid,freeRemaining:free,purchasedRemaining:paid,reserved:0,available:free+paid,refundDebt:0,exhausted:free+paid===0,renewsAtMs:now+86400000});
    if(url.endsWith('/billing/status'))return json({model:'credit-packs',available:true,obfuscatedAccountId:'b'.repeat(64),products:CREDIT_PACKS.map(p=>({productId:p.productId})),purchases:[]});
    if(url.endsWith('/logout'))return json({status:'signed_out'});
    throw Error('UNEXPECTED_SYNTHETIC_REQUEST');
  });
  store={getCreditPackOffers:jest.fn(async()=>CREDIT_PACKS.map(p=>({...p,purchaseOptionId:'buy',offerToken:'synthetic-'+p.credits,formattedPrice:p.priceKrw.toLocaleString('ko-KR')+'원'}))),queryCreditPacks:jest.fn(async()=>[]),purchaseCreditPack:jest.fn(async()=>{throw Error('PURCHASE_CANCELED');}),cancelPendingPurchase:jest.fn(),subscribe:jest.fn(()=>({remove:jest.fn()}))};
  experience=new AccountExperience(vault,{...accountA,email:null,emailVerified:true,providers:['google.com']},async()=>'synthetic-id-token',{endpoint:{baseUrl:'https://fixture.invalid/',getInstallToken:async()=>'jmb_'+'a'.repeat(43),newRequestId:()=>'areq_'+randomUUID(),fetch:fetcher,now:()=>now},billingModel:'credit-packs',billingEnabled:true,aiEnabled:true,deferBillingUntilRequested:true,saleReadiness:syntheticSubscriptionSale,createCreditStore:()=>store});
});
afterEach(()=>{experience.dispose();activateGatewaySession(null);f.close();});
test('startup and refresh display current durable free and purchased balances without involving Play catalog or restore',async()=>{
  await experience.connect();expect(experience.snapshot()).toMatchObject({phase:'ready',allowance:{model:'credit-packs',remaining:1},creditBilling:null});
  free=2;paid=5;await experience.refresh();expect(experience.snapshot()).toMatchObject({phase:'ready',allowance:{remaining:7,freeRemaining:2,purchasedRemaining:5}});
  expect(store.getCreditPackOffers).not.toHaveBeenCalled();expect(store.queryCreditPacks).not.toHaveBeenCalled();expect(store.purchaseCreditPack).not.toHaveBeenCalled();
});
test('a store outage after opening checkout cannot block a fresh balance read or turn it into an unverified value',async()=>{
  await experience.connect();await experience.loadBilling();expect(experience.snapshot().purchaseReady).toBe(true);
  store.getCreditPackOffers.mockRejectedValue(Error('SYNTHETIC_STORE_OFFLINE'));store.queryCreditPacks.mockRejectedValue(Error('SYNTHETIC_STORE_OFFLINE'));
  const calls=store.getCreditPackOffers.mock.calls.length;free=0;paid=15;await experience.refresh();
  expect(experience.snapshot()).toMatchObject({phase:'ready',error:false,allowance:{remaining:15,purchasedRemaining:15}});expect(store.getCreditPackOffers).toHaveBeenCalledTimes(calls);
});
test('failed balance reads remain explicit and a manual refresh recovers the account without inventing a zero balance',async()=>{
  await experience.connect();failed=true;await expect(experience.refresh()).rejects.toThrow();expect(experience.snapshot()).toMatchObject({phase:'error',allowance:null});
  failed=false;free=0;paid=30;await experience.refresh();expect(experience.snapshot()).toMatchObject({phase:'ready',error:false,allowance:{remaining:30}});
  expect(fetcher.mock.calls.filter(([u])=>u.endsWith('/account/session'))).toHaveLength(2);
});
test('canceling Google checkout preserves the separately verified balance and does not mark account connection failed',async()=>{
  await experience.connect();await experience.loadBilling();const offer=experience.snapshot().creditBilling!.offers[0],ticket=experience.reviewCreditPurchase(offer);
  await expect(experience.purchaseCreditPack(offer,ticket)).rejects.toThrow('PURCHASE_CANCELED');
  expect(experience.snapshot()).toMatchObject({phase:'ready',error:false,message:'결제를 취소했어요.',allowance:{remaining:1}});expect(store.purchaseCreditPack).toHaveBeenCalledTimes(1);
});
test('completing purchase refreshes allowance cleanly without wiping ready state or repeating session exchange',async()=>{
  await experience.connect();await experience.loadBilling();
  const offer=experience.snapshot().creditBilling!.offers[0],ticket=experience.reviewCreditPurchase(offer);
  store.purchaseCreditPack.mockResolvedValueOnce([{purchaseToken:'a'.repeat(40),productIds:[offer.productId],state:'purchased'}]);
  paid=5;
  fetcher.mockImplementation(async(url:string,opts:RequestInit)=>{
    const body=opts.body?JSON.parse(opts.body as string):null;
    if(url.endsWith('/billing/verify'))return json({purchaseRef:'play_'+'c'.repeat(64),productId:offer.productId,state:'purchased',consumptionPending:false});
    if(url.endsWith('/billing/status'))return json({model:'credit-packs',available:true,obfuscatedAccountId:'b'.repeat(64),products:CREDIT_PACKS.map(p=>({productId:p.productId})),purchases:[]});
    if(url.endsWith('/service/status'))return json({version:ACCOUNT_SERVICE_VERSION,accepted:true,acceptedAtMs:now-1000,researchRequired:false,ageDeclaration:{band:'19_plus',guardianPermission:false,assurance:'self_declared',policyVersion:ACCOUNT_AGE_POLICY_VERSION,recordedAtMs:now-1000}});
    if(url.endsWith('/billing/allowance'))return json({model:'credit-packs',plan:'paid',total:8,remaining:free+paid,freeRemaining:free,purchasedRemaining:paid,reserved:0,available:free+paid,refundDebt:0,exhausted:false,renewsAtMs:now+86400000});
    if(url.endsWith('/logout'))return json({status:'signed_out'});
    throw Error('UNEXPECTED_SYNTHETIC_REQUEST:'+url+':'+Boolean(body));
  });
  const phases:string[]=[];const unsub=experience.subscribe(()=>phases.push(experience.snapshot().phase));
  await experience.purchaseCreditPack(offer,ticket);unsub();
  expect(phases).not.toContain('connecting');
  expect(experience.snapshot()).toMatchObject({phase:'ready',error:false,allowance:{remaining:6,purchasedRemaining:5}});
  expect(fetcher.mock.calls.filter(([u])=>u.endsWith('/billing/status'))).toHaveLength(3);
});
test('deferBillingUntilRequested allows loadEntitlements without Play store queries and reflects cramBoostUnlocked',async()=>{
  await experience.connect();
  expect(experience.snapshot().entitlements).toBeNull();
  expect(fetcher.mock.calls.filter(([u])=>u.endsWith('/billing/status'))).toHaveLength(0);
  expect(store.getCreditPackOffers).not.toHaveBeenCalled();

  fetcher.mockImplementation(async(url:string,opts:RequestInit)=>{
    const body=opts.body?JSON.parse(opts.body as string):null;
    if(url.endsWith('/billing/status'))return json({model:'credit-packs',available:true,obfuscatedAccountId:'b'.repeat(64),products:CREDIT_PACKS.map(p=>({productId:p.productId})),purchases:[],entitlements:{cramBoostUnlocked:true,halfExamCredits:0,fullExamCredits:0}});
    if(url.endsWith('/service/status'))return json({version:ACCOUNT_SERVICE_VERSION,accepted:true,acceptedAtMs:now-1000,researchRequired:false,ageDeclaration:{band:'19_plus',guardianPermission:false,assurance:'self_declared',policyVersion:ACCOUNT_AGE_POLICY_VERSION,recordedAtMs:now-1000}});
    if(url.endsWith('/billing/allowance'))return json({model:'credit-packs',plan:'free',total:3,remaining:free,freeRemaining:free,purchasedRemaining:paid,reserved:0,available:free,refundDebt:0,exhausted:false,renewsAtMs:now+86400000});
    if(url.endsWith('/logout'))return json({status:'signed_out'});
    throw Error('UNEXPECTED_SYNTHETIC_REQUEST:'+url+':'+Boolean(body));
  });
  const ent=await experience.loadEntitlements();
  expect(ent).toEqual({cramBoostUnlocked:true,halfExamCredits:0,fullExamCredits:0});
  expect(experience.snapshot().entitlements).toEqual({cramBoostUnlocked:true,halfExamCredits:0,fullExamCredits:0});
  expect(store.getCreditPackOffers).not.toHaveBeenCalled();
  expect(store.queryCreditPacks).not.toHaveBeenCalled();

  fetcher.mockImplementation(async(url:string,opts:RequestInit)=>{
    const body=opts.body?JSON.parse(opts.body as string):null;
    if(url.endsWith('/billing/status'))return json({model:'credit-packs',available:true,obfuscatedAccountId:'b'.repeat(64),products:CREDIT_PACKS.map(p=>({productId:p.productId})),purchases:[],entitlements:{cramBoostUnlocked:false,halfExamCredits:0,fullExamCredits:0}});
    if(url.endsWith('/logout'))return json({status:'signed_out'});
    throw Error('UNEXPECTED_SYNTHETIC_REQUEST:'+url+':'+Boolean(body));
  });
  const entNonOwner=await experience.loadEntitlements();
  expect(entNonOwner).toEqual({cramBoostUnlocked:false,halfExamCredits:0,fullExamCredits:0});
  expect(experience.snapshot().entitlements).toEqual({cramBoostUnlocked:false,halfExamCredits:0,fullExamCredits:0});
});
test('loadBilling defaults to restore=false, warmBillingCatalog caches 13 SKU offers, and restore skips confirmed non-consumables',async()=>{
  await experience.connect();
  await experience.warmBillingCatalog();
  expect(store.queryCreditPacks).not.toHaveBeenCalled();
  expect(store.getCreditPackOffers).toHaveBeenCalledTimes(1);
  expect(experience.snapshot().creditBilling?.offers).toHaveLength(CREDIT_PACKS.length);

  // Subsequent loadBilling reuses cached offers without re-querying Play Billing offers or queryCreditPacks.
  await experience.loadBilling();
  expect(store.getCreditPackOffers).toHaveBeenCalledTimes(1);
  expect(store.queryCreditPacks).not.toHaveBeenCalled();

  // Explicit restore with already-confirmed non-consumable (verory_cram_boost_pack) skips /billing/verify and 2nd refresh.
  const confirmedToken='t'.repeat(40);
  const newToken='u'.repeat(40);
  store.queryCreditPacks.mockResolvedValueOnce([
    {purchaseToken:confirmedToken,productIds:['verory_cram_boost_pack'],state:'purchased'},
  ]);
  fetcher.mockImplementation(async(url:string)=>{
    if(url.endsWith('/billing/status'))return json({model:'credit-packs',available:true,obfuscatedAccountId:'b'.repeat(64),products:CREDIT_PACKS.map(p=>({productId:p.productId})),purchases:[],storeProducts:[{productId:'verory_cram_boost_pack'}],storePurchases:[{purchaseRef:'play_'+'d'.repeat(64),productId:'verory_cram_boost_pack',state:'purchased',consumptionPending:false}],entitlements:{cramBoostUnlocked:true,halfExamCredits:0,fullExamCredits:0}});
    if(url.endsWith('/challenge'))return json({requestId:'areq_00000000-0000-0000-0000-000000000001',revision:0,installSessionId:'synthetic-install'});
    if(url.endsWith('/session'))return json({requestId:'areq_00000000-0000-0000-0000-000000000001',sessionToken:'vas_'+'b'.repeat(43),principal:{account:{kind:'signed_in',identity:{...accountA,provider:'firebase',accountId:'synthetic-credit-account'},session:{accountId:'synthetic-credit-account',sessionId:'synthetic-credit-session',expiresAtMs:now+900000,revoked:false}},obfuscatedAccountId:'b'.repeat(64)}});
    if(url.endsWith('/service/status'))return json({version:ACCOUNT_SERVICE_VERSION,accepted:true,acceptedAtMs:now-1000,researchRequired:false,ageDeclaration:{band:'19_plus',guardianPermission:false,assurance:'self_declared',policyVersion:ACCOUNT_AGE_POLICY_VERSION,recordedAtMs:now-1000}});
    if(url.endsWith('/billing/allowance'))return json({model:'credit-packs',plan:'free',total:3,remaining:free,freeRemaining:free,purchasedRemaining:paid,reserved:0,available:free,refundDebt:0,exhausted:false,renewsAtMs:now+86400000});
    if(url.endsWith('/logout'))return json({status:'signed_out'});
    throw Error('UNEXPECTED_SYNTHETIC_REQUEST:'+url);
  });
  await experience.restore();
  expect(store.queryCreditPacks).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls.filter(([u])=>u.endsWith('/billing/verify'))).toHaveLength(0);
  // status called only once for restore (not twice, since verified === 0)
  const statusCallsAfterFirstRestore=fetcher.mock.calls.filter(([u])=>u.endsWith('/billing/status')).length;

  // Unconfirmed new token still calls /billing/verify
  store.queryCreditPacks.mockResolvedValueOnce([
    {purchaseToken:confirmedToken,productIds:['verory_cram_boost_pack'],state:'purchased'},
    {purchaseToken:newToken,productIds:[CREDIT_PACKS[0].productId],state:'purchased'},
  ]);
  const verifyCalls:string[]=[];
  const prevImpl=fetcher.getMockImplementation()!;
  fetcher.mockImplementation(async(url:string,opts:RequestInit)=>{
    if(url.endsWith('/billing/verify')){
      verifyCalls.push(JSON.parse(opts.body as string).purchaseToken);
      return json({purchaseRef:'play_'+'e'.repeat(64),productId:CREDIT_PACKS[0].productId,state:'purchased',consumptionPending:false});
    }
    return prevImpl(url,opts);
  });
  await experience.restore();
  expect(verifyCalls).toEqual([newToken]);
  expect(fetcher.mock.calls.filter(([u])=>u.endsWith('/billing/status')).length).toBe(statusCallsAfterFirstRestore+2);
});
