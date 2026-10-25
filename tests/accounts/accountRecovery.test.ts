import {randomUUID} from 'crypto';
import {CREDIT_PACKS,CreditPackOffer} from '../../src/commerce/billing/creditPacks';
import {CreditPackStoreClient} from '../../src/commerce/billing/creditPackClient';
import {syntheticSubscriptionSale} from '../helpers/subscriptionLegalFixture';
import {vaultFixture,accountA} from './fixture';
import {AccountCommerceClient} from '../../src/accounts/accountCommerceClient';
import {AccountExperience} from '../../src/accounts/accountExperience';
import {ServerAccountClient} from '../../src/accounts/serverAccountClient';
import type {VaultSession} from '../../src/accounts/localVaultCoordinator';
let f:Awaited<ReturnType<typeof vaultFixture>>,vault:VaultSession,client:AccountCommerceClient|ServerAccountClient|undefined,experience:AccountExperience|undefined;
let now:number,fetcher:jest.Mock,exchangeCount:number;
const install='jmb_'+'a'.repeat(43),fresh='jmb_'+'c'.repeat(43);
const reply=(data:unknown,status=200,headers?:HeadersInit)=>new Response(JSON.stringify(data),{status,headers});
const deps=()=>({baseUrl:'https://synthetic.invalid',getInstallToken:async()=>install,getIdToken:async()=>'synthetic-id',newRequestId:()=>'areq_'+randomUUID(),fetch:fetcher,now:()=>now});
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
beforeEach(async()=>{
 f=await vaultFixture();vault=await f.claim(accountA,'separate');now=Date.UTC(2026,9,20);exchangeCount=0;
 fetcher=jest.fn(async(url:string,options:RequestInit)=>{
  const body=options.body?JSON.parse(String(options.body)):null;
  if(url.endsWith('/challenge'))return reply({requestId:body.request_id,revision:0,installSessionId:'install_fixture'});
  if(url.endsWith('/session')){exchangeCount++;return reply({requestId:body.request_id,sessionToken:'vas_'+'b'.repeat(43),principal:{account:{kind:'signed_in',identity:{...accountA,provider:'firebase',accountId:'fixture'},session:{accountId:'fixture',sessionId:'fixture_'+exchangeCount,expiresAtMs:now+900000,revoked:false}},obfuscatedAccountId:'b'.repeat(64)}});}
  if(url.endsWith('/service/status'))return reply({version:2,accepted:true,acceptedAtMs:now-1000,researchRequired:false,ageDeclaration:{band:'19_plus',guardianPermission:false,assurance:'self_declared',policyVersion:2,recordedAtMs:now-1000}});
  if(url.endsWith('/allowance'))return reply({plan:'free',total:3,remaining:3,exhausted:false,renewsAtMs:now+86400000});
  return reply({admin:true});
 });
});
afterEach(()=>{experience?.dispose();experience=undefined;client?.dispose();client=undefined;f.close();});
async function creditExperience(seller=true){
 let purchased=0;const original=fetcher.getMockImplementation()!;
 fetcher.mockImplementation(async(url:string,options:RequestInit)=>{
  if(url.endsWith('/billing/status'))return reply({model:'credit-packs',available:true,obfuscatedAccountId:'b'.repeat(64),products:CREDIT_PACKS.map(p=>({productId:p.productId})),purchases:[]});
  if(url.endsWith('/billing/verify')){purchased=5;return reply({purchaseRef:'play_'+'c'.repeat(64),productId:CREDIT_PACKS[0].productId,state:'purchased',consumptionPending:false});}
  if(url.endsWith('/allowance'))return reply({model:'credit-packs',plan:purchased?'paid':'free',total:3+purchased,remaining:3+purchased,freeRemaining:3,purchasedRemaining:purchased,reserved:0,available:3+purchased,refundDebt:0,exhausted:false,renewsAtMs:now+86400000});
  return original(url,options);
 });
 const offer:CreditPackOffer={...CREDIT_PACKS[0],offerToken:'synthetic-credit-offer',purchaseOptionId:'buy',formattedPrice:'2,900원'};
 const store:CreditPackStoreClient={getCreditPackOffers:jest.fn(async()=>[offer]),queryCreditPacks:jest.fn(async()=>[]),purchaseCreditPack:jest.fn(async()=>[{purchaseToken:'synthetic-credit-token',productIds:[offer.productId],state:'purchased' as const}]),cancelPendingPurchase:jest.fn(),subscribe:()=>({remove:jest.fn()})};
 experience=new AccountExperience(vault,{...accountA,email:null,emailVerified:true},async()=>'synthetic-id',{endpoint:deps(),billingModel:'credit-packs',billingEnabled:true,aiEnabled:true,createCreditStore:()=>store,saleReadiness:seller?syntheticSubscriptionSale:undefined});await experience.connect();return {e:experience,offer,store};
}
test('credit pack account coordinator requires one-use current review and refreshes authoritative free/purchased balances',async()=>{
 const {e,offer,store}=await creditExperience();expect(e.snapshot().allowance).toMatchObject({model:'credit-packs',freeRemaining:3,purchasedRemaining:0});
 await expect(e.purchaseCreditPack(offer,{kind:'credit_pack_purchase_review'})).rejects.toThrow('PURCHASE_TERMS_REQUIRED');expect(store.purchaseCreditPack).not.toHaveBeenCalled();
 const review=e.reviewCreditPurchase(offer);await e.purchaseCreditPack(offer,review);expect(store.purchaseCreditPack).toHaveBeenCalledTimes(1);expect(e.snapshot().allowance).toMatchObject({freeRemaining:3,purchasedRemaining:5,remaining:8});await expect(e.purchaseCreditPack(offer,review)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');
});
test('closing or refreshing a credit purchase review fences checkout; missing sale readiness leaves balance and restore available',async()=>{
 const {e,offer,store}=await creditExperience();let review=e.reviewCreditPurchase(offer);e.cancelPurchaseReview();await expect(e.purchaseCreditPack(offer,review)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');review=e.reviewCreditPurchase(offer);await e.refresh();await expect(e.purchaseCreditPack(offer,review)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');expect(store.purchaseCreditPack).not.toHaveBeenCalled();e.dispose();experience=undefined;
 const next=await creditExperience(false);expect(next.e.snapshot().purchaseReady).toBe(false);expect(()=>next.e.reviewCreditPurchase(next.offer)).toThrow('SUBSCRIPTION_SALE_NOT_READY');await next.e.restore();expect(next.e.snapshot().allowance?.remaining).toBe(3);expect(next.store.purchaseCreditPack).not.toHaveBeenCalled();
});
test('rejected install challenge renews strict proof once and uses it for the subsequent exchange and headers',async()=>{
 const refresh=jest.fn(async()=>fresh),original=fetcher.getMockImplementation()!;
 fetcher.mockImplementation(async(url:string,options:RequestInit)=>url.endsWith('/challenge')&&(options.headers as any).Authorization==='Bearer '+install?reply({error_code:'AUTH_INVALID'},401):original(url,options));
 client=new ServerAccountClient(vault,{...accountA,email:null},{...deps(),refreshInstallToken:refresh} as any);
 await client.exchange();expect(refresh).toHaveBeenCalledTimes(1);expect(refresh).toHaveBeenCalledWith(install);expect(exchangeCount).toBe(1);expect((await client.headers()).Authorization).toBe('Bearer '+fresh);
});
test.each(['revoked','rate','network','session'])('strict proof is not renewed/replayed after %s failure',async kind=>{
 const refresh=jest.fn(async()=>fresh),original=fetcher.getMockImplementation()!;
 fetcher.mockImplementation(async(url:string,options:RequestInit)=>{
  if(url.endsWith(kind==='session'?'/session':'/challenge')){
   if(kind==='network')throw Error('offline');
   return reply({error_code:kind==='revoked'?'AUTH_REVOKED':kind==='rate'?'RATE_LIMITED':'AUTH_INVALID'},kind==='revoked'?403:kind==='rate'?429:401);
  }return original(url,options);
 });
 client=new ServerAccountClient(vault,{...accountA,email:null},{...deps(),refreshInstallToken:refresh} as any);
 await expect(client.exchange()).rejects.toThrow();expect(refresh).not.toHaveBeenCalled();expect(fetcher.mock.calls.filter(([url])=>url.endsWith('/session'))).toHaveLength(kind==='session'?1:0);
});
test('logout during renewed proof prevents account exchange and late authority',async()=>{
 let finish!:(v:string)=>void;const refresh=jest.fn(()=>new Promise<string>(r=>finish=r));fetcher.mockResolvedValueOnce(reply({error_code:'AUTH_INVALID'},401));
 client=new ServerAccountClient(vault,{...accountA,email:null},{...deps(),refreshInstallToken:refresh} as any);
 const pending=client.exchange(),denied=expect(pending).rejects.toThrow();for(let i=0;i<20&&!finish;i++)await tick();expect(refresh).toHaveBeenCalledTimes(1);vault.invalidate();finish(fresh);await denied;expect(exchangeCount).toBe(0);
});
test('simultaneous administrative and allowance reads never occupy the server single slot together',async()=>{
 client=new AccountCommerceClient(vault,{...accountA,email:null},deps());await client.connect();const c=client;
 const original=fetcher.getMockImplementation()!;let active=0,peak=0;let release!:()=>void;
 const held=new Promise<void>(r=>release=r);
 fetcher.mockImplementation(async(url:string,options:RequestInit)=>{active++;peak=Math.max(peak,active);try{if(url.endsWith('/access'))await held;return await original(url,options);}finally{active--;}});
 const first=c.operationsAccess();await tick();const second=c.allowance();await tick();release();await Promise.all([first,second]);expect(peak).toBe(1);
});
test('safe read renews expired session and retries a server-rejected session once',async()=>{
 client=new AccountCommerceClient(vault,{...accountA,email:null},deps());await client.connect();now+=900001;
 expect(await client.operationsAccess()).toBe(true);expect(exchangeCount).toBe(2);
 fetcher.mockResolvedValueOnce(reply({error_code:'AUTH_EXPIRED'},401));expect(await client.operationsAccess()).toBe(true);expect(exchangeCount).toBe(3);
});
test('a failed mutation is never automatically exchanged or submitted twice',async()=>{
 client=new AccountCommerceClient(vault,{...accountA,email:null},deps());await client.connect();fetcher.mockResolvedValueOnce(reply({error_code:'AUTH_EXPIRED'},401));
 await expect(client.acceptService(2,{band:'19_plus',guardianPermission:false})).rejects.toThrow();expect(exchangeCount).toBe(1);expect(fetcher.mock.calls.filter(([url])=>url.endsWith('/consent'))).toHaveLength(1);
});
test('rate-limit retry taps respect server cooldown without another network request',async()=>{
 client=new AccountCommerceClient(vault,{...accountA,email:null},deps());await client.connect();fetcher.mockResolvedValueOnce(reply({error_code:'RATE_LIMITED'},429,{'Retry-After':'10'}));
 await expect(client.operationsAccess()).rejects.toThrow();const count=fetcher.mock.calls.length;
 for(let i=0;i<3;i++)await expect(client.operationsAccess()).rejects.toThrow();expect(fetcher).toHaveBeenCalledTimes(count);
 now+=10001;expect(await client.operationsAccess()).toBe(true);
});
test('queued reads are fenced when account logs out before their dispatch',async()=>{
 client=new AccountCommerceClient(vault,{...accountA,email:null},deps());await client.connect();let release!:(r:Response)=>void;fetcher.mockImplementationOnce(()=>new Promise(r=>release=r));
 const a=client.operationsAccess(),deniedA=expect(a).rejects.toThrow();await tick();const b=client.allowance(),deniedB=expect(b).rejects.toThrow();const count=fetcher.mock.calls.length;vault.invalidate();release(reply({admin:true}));await Promise.all([deniedA,deniedB]);
 expect(fetcher.mock.calls.slice(count).every(([url])=>url.endsWith('/logout'))).toBe(true);
});
test('admin read waits behind foreground status and its failure neither invalidates feedback readiness nor refreshes allowance age',async()=>{
 experience=new AccountExperience(vault,{...accountA,email:null,emailVerified:true},async()=>'synthetic-id',{endpoint:deps()});const e=experience;
 await e.connect();now+=61000;let finish!:()=>void;const held=new Promise<void>(r=>finish=r),original=fetcher.getMockImplementation()!;
 fetcher.mockImplementation(async(url:string,options:RequestInit)=>{if(url.endsWith('/service/status'))await held;return original(url,options);});
 const foreground=e.resume();await tick();const admin=(e as any).operationsAccess();await tick();expect(fetcher.mock.calls.some(([url])=>url.endsWith('/access'))).toBe(false);finish();await foreground;expect(await admin).toBe(true);
 fetcher.mockRejectedValueOnce(Error('synthetic-admin-offline'));await expect((e as any).operationsAccess()).rejects.toThrow();expect(e.snapshot()).toMatchObject({phase:'ready',error:false,allowance:{remaining:3},busy:false});
 now+=61000;await (e as any).operationsAccess();const count=fetcher.mock.calls.length;await e.resume();expect(fetcher.mock.calls.length).toBe(count+2);
});

test('feedback waits for an admin read and a foreground event cannot overlap either request',async()=>{
 experience=new AccountExperience(vault,{...accountA,email:null,emailVerified:true},async()=>'synthetic-id',{endpoint:deps(),aiEnabled:true});const e=experience;await e.connect();expect(e.snapshot().aiReady).toBe(true);
 let release!:(r:Response)=>void;fetcher.mockImplementationOnce(()=>new Promise(r=>release=r));const admin=e.operationsAccess();await tick();const count=fetcher.mock.calls.length;
 const action=jest.fn(async()=>'synthetic-saved-result'),feedback=e.runAnswer(false,action);await tick();await e.resume();expect(action).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(count);
 release(reply({admin:true}));expect(await admin).toBe(true);expect(await feedback).toBe('synthetic-saved-result');expect(action).toHaveBeenCalledTimes(1);expect(e.snapshot()).toMatchObject({phase:'ready',busy:false,aiReady:true});
});

test('admin read defers until held feedback and its final allowance read have completed',async()=>{
 experience=new AccountExperience(vault,{...accountA,email:null,emailVerified:true},async()=>'synthetic-id',{endpoint:deps(),aiEnabled:true});const e=experience;await e.connect();
 let release!:()=>void;const action=jest.fn(()=>new Promise<string>(r=>release=()=>r('saved'))),feedback=e.runAnswer(false,action);await tick();expect(action).toHaveBeenCalledTimes(1);
 const admin=e.operationsAccess();await tick();expect(fetcher.mock.calls.some(([url])=>url.endsWith('/access'))).toBe(false);release();expect(await feedback).toBe('saved');expect(await admin).toBe(true);
 const urls=fetcher.mock.calls.map(([url])=>url);expect(urls.at(-1)).toContain('/operations/access');expect(urls.at(-2)).toContain('/billing/allowance');expect(e.snapshot().allowance?.remaining).toBe(3);
});
