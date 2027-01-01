import type {BillingAccountClient,StorePurchase} from './subscriptionClient';
import {CreditPackOffer,CreditPackPurchase,CreditPackStatus,StoreEntitlements,approvedCreditOffer,creditPack,sameCreditOffer,storeProduct} from './creditPacks';
import {isAccountBinding,isAppleAccountToken,isAppleJwsToken,isPurchaseToken} from './contracts';

export interface CreditPackStoreClient {
  readonly platform?: 'android' | 'ios';
  getCreditPackOffers(ids:string[]):Promise<CreditPackOffer[]>;
  queryCreditPacks(sync?:boolean):Promise<StorePurchase[]>;
  purchaseCreditPack(offer:CreditPackOffer,binding:string):Promise<StorePurchase[]>;
  finishPurchase?(purchaseToken:string,transactionId?:string):Promise<void>;
  cancelPendingPurchase():void;subscribe(listener:()=>void):{remove():void};
}
export type CreditPackRestoreOutcome = 'restored' | 'account_mismatch' | 'empty' | 'failed';
export interface CreditPackClientState {status:CreditPackStatus|null;offers:CreditPackOffer[];pending:boolean;lastRestoreOutcome?:CreditPackRestoreOutcome|null;}
const empty=():CreditPackClientState=>({status:null,offers:[],pending:false});
const OFFER_CACHE_TTL_MS=15*60*1000;
function validPurchase(p:any):p is CreditPackPurchase{return !!p&&/^(?:play|apple)_[a-f0-9]{64}$/.test(p.purchaseRef)&&!!storeProduct(p.productId)&&['purchased','pending','canceled'].includes(p.state)&&typeof p.consumptionPending==='boolean';}
function validEntitlements(e:any):StoreEntitlements|undefined{
  if(e===undefined)return undefined;
  if(!e||typeof e.cramBoostUnlocked!=='boolean'||!Number.isSafeInteger(e.halfExamCredits)||e.halfExamCredits<0||!Number.isSafeInteger(e.fullExamCredits)||e.fullExamCredits<0)throw Error('BILLING_UNAVAILABLE');
  return {cramBoostUnlocked:e.cramBoostUnlocked,halfExamCredits:e.halfExamCredits,fullExamCredits:e.fullExamCredits};
}
export function parseStoreEntitlements(raw: unknown): StoreEntitlements | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = (raw as { entitlements?: unknown }).entitlements;
  return validEntitlements(e) ?? null;
}
function status(raw:any):CreditPackStatus{
  if(!raw||raw.model!=='credit-packs'||typeof raw.available!=='boolean'||!Array.isArray(raw.products)||raw.products.length>3||!raw.products.every((p:any)=>!!creditPack(p?.productId))||new Set(raw.products.map((p:any)=>p.productId)).size!==raw.products.length||!Array.isArray(raw.purchases)||raw.purchases.length>100||!raw.purchases.every(validPurchase)||(raw.available?!raw.products.length||!isAccountBinding(raw.obfuscatedAccountId):raw.obfuscatedAccountId!==null||raw.products.length!==0))throw Error('BILLING_UNAVAILABLE');
  let storeProducts:{productId:string}[]|undefined;
  if(raw.storeProducts!==undefined){
    if(!Array.isArray(raw.storeProducts)||raw.storeProducts.length>20||!raw.storeProducts.every((p:any)=>!!storeProduct(p?.productId))||new Set(raw.storeProducts.map((p:any)=>p.productId)).size!==raw.storeProducts.length)throw Error('BILLING_UNAVAILABLE');
    storeProducts=raw.storeProducts.map((p:any)=>({productId:p.productId}));
  }
  let storePurchases:CreditPackPurchase[]|undefined;
  if(raw.storePurchases!==undefined){
    if(!Array.isArray(raw.storePurchases)||raw.storePurchases.length>100||!raw.storePurchases.every(validPurchase))throw Error('BILLING_UNAVAILABLE');
    storePurchases=raw.storePurchases.map((p:CreditPackPurchase)=>({...p}));
  }
  const entitlements=validEntitlements(raw.entitlements);
  const appleAccountToken=raw.appleAccountToken===undefined?undefined:(raw.appleAccountToken===null?null:isAppleAccountToken(raw.appleAccountToken)?raw.appleAccountToken:(()=>{throw Error('BILLING_UNAVAILABLE');})());
  return {
    model:'credit-packs',
    available:raw.available,
    obfuscatedAccountId:raw.obfuscatedAccountId,
    ...(appleAccountToken!==undefined?{appleAccountToken}:{}),
    products:raw.products.map((p:any)=>({productId:p.productId})),
    purchases:raw.purchases.map((p:CreditPackPurchase)=>({...p})),
    ...(storeProducts!==undefined?{storeProducts}:{}),
    ...(storePurchases!==undefined?{storePurchases}:{}),
    ...(entitlements!==undefined?{entitlements}:{}),
  };
}
/** Session fencing covers every await; store callbacks never grant local uses. */
export class CreditPackClient {
  private generation=0;private session:string|null=null;private state=empty();private operation:object|null=null;private queued=false;
  private offerCache:{key:string;fetchedAtMs:number;offers:CreditPackOffer[]}|null=null;
  private verifiedTokens=new Set<string>();
  private lastRestoreOutcome:CreditPackRestoreOutcome|null=null;
  constructor(private readonly account:BillingAccountClient,private readonly store:CreditPackStoreClient){}
  get isMultiCurrency():boolean{return this.store.platform==='ios';}
  clearAccount(){this.generation++;this.session=null;this.state=empty();this.operation=null;this.queued=false;this.offerCache=null;this.verifiedTokens.clear();this.lastRestoreOutcome=null;this.store.cancelPendingPurchase();}
  view(){if(this.session!==this.account.sessionKey())this.clearAccount();return {status:this.state.status&&status(this.state.status),offers:this.state.offers.map(o=>({...o})),pending:this.state.pending,...(this.lastRestoreOutcome!==null?{lastRestoreOutcome:this.lastRestoreOutcome}:{})};}
  private begin(){const session=this.account.sessionKey();if(!session)throw Error('ACCOUNT_REQUIRED');if(session!==this.session)this.clearAccount();if(this.operation)throw Error('PURCHASE_IN_PROGRESS');this.session=session;const t={generation:this.generation,session};this.operation=t;return t;}
  private current(t:{generation:number;session:string}){if(t.generation!==this.generation||t.session!==this.account.sessionKey())throw Error('ACCOUNT_CHANGED');}
  private async refresh(t:{generation:number;session:string},forceOffers=false){
    const rawStatus=this.store.platform==='ios'
      ?await this.account.request('/api/v1/billing/status',undefined,{'X-Verory-Platform':'ios'})
      :await this.account.request('/api/v1/billing/status');
    const s=status(rawStatus);this.current(t);
    const allPurchases=[...s.purchases,...(s.storePurchases??[])];
    this.state={status:s,offers:[],pending:allPurchases.some(p=>p.state==='pending')};if(!s.available)return;
    const allProductIds=[...new Set([...s.products,...(s.storeProducts??[])].map(p=>p.productId))];
    const cacheKey=allProductIds.join(',');
    const nowMs=Date.now();
    if(this.store.platform!=='ios'&&!forceOffers&&this.offerCache&&this.offerCache.key===cacheKey&&nowMs-this.offerCache.fetchedAtMs<OFFER_CACHE_TTL_MS){
      this.state.offers=this.offerCache.offers.map(o=>({...o}));
      return;
    }
    const offers=await this.store.getCreditPackOffers(allProductIds);this.current(t);if(!Array.isArray(offers)||offers.length>64)throw Error('BILLING_UNAVAILABLE');
    const approved=offers.filter(o=>approvedCreditOffer(o,{multiCurrency:this.isMultiCurrency})&&allProductIds.includes(o.productId)).map(o=>({...o}));
    this.offerCache={key:cacheKey,fetchedAtMs:Date.now(),offers:approved.map(o=>({...o}))};
    this.state.offers=approved;
  }
  private async verify(purchases:StorePurchase[],t:{generation:number;session:string},bestEffort=false):Promise<{verified:number;alreadyOwned:number;accountMismatch:boolean;failed:boolean}>{this.current(t);if(!Array.isArray(purchases)||purchases.length>100)throw Error('BILLING_UNAVAILABLE');const seen=new Set<string>();let verified=0,alreadyOwned=0,accountMismatch=false,failed=false;
    const ios=this.store.platform==='ios';
    const confirmedNonConsumableIds=new Set<string>();
    if(bestEffort&&this.state.status){
      for(const existing of [...this.state.status.purchases,...(this.state.status.storePurchases??[])]){
        if(existing.state==='purchased'&&existing.consumptionPending===false&&storeProduct(existing.productId)?.consumable===false){
          confirmedNonConsumableIds.add(existing.productId);
        }
      }
    }
    for(const p of purchases){
      if(!p||!Array.isArray(p.productIds))throw Error('BILLING_UNAVAILABLE');
      // Ask to Buy pending transactions on StoreKit 2 have no JWS representation yet.
      if(ios&&p.state==='pending'){this.state.pending=true;continue;}
      if(!(ios?isAppleJwsToken(p.purchaseToken):isPurchaseToken(p.purchaseToken)))throw Error('BILLING_UNAVAILABLE');
      const matchedIds=p.productIds.filter(id=>!!storeProduct(id));
      if(!matchedIds.length||seen.has(p.purchaseToken))continue;seen.add(p.purchaseToken);
      // Device pending state never causes a grant. It stays in store inventory.
      if(p.state!=='purchased'){this.state.pending=true;continue;}
      if(bestEffort&&(this.verifiedTokens.has(p.purchaseToken)||matchedIds.every(id=>storeProduct(id)?.consumable===false&&confirmedNonConsumableIds.has(id)))){
        this.verifiedTokens.add(p.purchaseToken);
        alreadyOwned++;
        continue;
      }
      try{
        const s=await this.account.request('/api/v1/billing/verify',ios?{platform:'ios',purchaseToken:p.purchaseToken}:{purchaseToken:p.purchaseToken});
        this.current(t);
        if(!validPurchase(s))throw Error('BILLING_UNAVAILABLE');
        if(s.state==='purchased'&&!s.consumptionPending)this.verifiedTokens.add(p.purchaseToken);
        // Finish StoreKit 2 transaction ONLY after server confirms verification (200).
        if(this.store.finishPurchase&&(s.state==='purchased'||s.state==='canceled')){
          await this.store.finishPurchase(p.purchaseToken,p.transactionId).catch(()=>{});
        }
        verified++;
      }catch(e){
        this.current(t);
        if(!bestEffort)throw e;
        const code=(e as {code?:unknown})?.code??(e instanceof Error?e.message:'');
        if(code==='PURCHASE_ACCOUNT_MISMATCH')accountMismatch=true;
        else failed=true;
      }
    }
    return {verified,alreadyOwned,accountMismatch,failed};
  }
  async load(restore=false,syncStore=restore){const t=this.begin();const prevState=restore?{status:this.state.status,offers:this.state.offers.map(o=>({...o})),pending:this.state.pending}:null;try{await this.refresh(t);if(restore){const purchases=await this.store.queryCreditPacks(syncStore);this.current(t);const summary=await this.verify(purchases,t,true);if(summary.verified>0||(this.store.platform==='ios'&&syncStore)){const pending=this.state.pending;await this.refresh(t);this.state.pending=this.state.pending||pending;}if(syncStore){this.lastRestoreOutcome=(summary.verified>0||summary.alreadyOwned>0||Boolean(this.state.status?.entitlements?.cramBoostUnlocked))?'restored':summary.accountMismatch?'account_mismatch':summary.failed?'failed':'empty';}}return this.view();}catch(e){if(this.generation===t.generation){this.state=(restore&&prevState?.status&&prevState.offers.length>0)?prevState:empty();}throw e;}finally{if(this.operation===t)this.operation=null;}}
  async purchase(selected:CreditPackOffer){const copy={...selected},t=this.begin();try{await this.refresh(t);const s=this.state.status,offer=this.state.offers.find(o=>sameCreditOffer(o,copy));
    const ios=this.store.platform==='ios';
    const binding=ios?s?.appleAccountToken:s?.obfuscatedAccountId;
    if(!s?.available||!binding||(ios?!isAppleAccountToken(binding):!isAccountBinding(binding))||!offer||!approvedCreditOffer(copy,{multiCurrency:this.isMultiCurrency})||this.state.pending)throw Error('OFFER_UNAVAILABLE');
    this.current(t);
    const purchases=await this.store.purchaseCreditPack(offer,binding);this.current(t);this.queued=false;await this.verify(purchases,t);const pending=this.state.pending;await this.refresh(t);this.state.pending=this.state.pending||pending;return this.view();
  }catch(e){if(this.generation===t.generation)this.state=empty();throw e;}finally{if(this.operation===t)this.operation=null;}}
  subscribe(onChange:(view:CreditPackClientState)=>void,onError:(e:unknown)=>void){let removed=false;const reconcile=async()=>{if(removed||!this.account.sessionKey())return;if(this.operation){this.queued=true;return;}const session=this.account.sessionKey(),work=this.load(true,false),generation=this.generation;
    try{const view=await work;if(!removed&&session===this.account.sessionKey()&&generation===this.generation)onChange(view);}catch(e){if(!removed&&session===this.account.sessionKey()&&generation===this.generation)onError(e);}};
    const sub=this.store.subscribe(()=>void reconcile()),timer=setInterval(()=>{if(this.queued&&!this.operation){this.queued=false;void reconcile();}},1000);
    return {remove:()=>{removed=true;clearInterval(timer);sub.remove();this.clearAccount();}};
  }
}
export function androidCreditPackStore():CreditPackStoreClient{
  const {NativeModules,NativeEventEmitter,Platform}=require('react-native'),n=NativeModules.PlayBilling;
  if(Platform.OS!=='android'||!n?.getCreditPackOffers||!n?.purchaseCreditPack||!n?.queryCreditPacks)throw Error('BILLING_UNAVAILABLE');
  return {platform:'android',getCreditPackOffers:ids=>n.getCreditPackOffers(ids),queryCreditPacks:()=>n.queryCreditPacks(),purchaseCreditPack:(o,id)=>n.purchaseCreditPack(o.productId,o.purchaseOptionId,o.offerToken,id,o.priceAmountMicros,o.currencyCode),cancelPendingPurchase:()=>n.cancelPendingPurchase(),subscribe:fn=>new NativeEventEmitter(n).addListener('PlayBillingPurchasesChanged',fn)};
}
export function withStoreKitTimeout<T>(work:Promise<T>,ms:number,code:string):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  const timeout=new Promise<never>((_,reject)=>{
    timer=setTimeout(()=>reject(Error(code)),ms);
  });
  return Promise.race([work,timeout]).finally(()=>{if(timer!==undefined)clearTimeout(timer);});
}
export function iosCreditPackStore():CreditPackStoreClient{
  const {getVeroryStoreKit}=require('../../../modules/verory-ios-native/src') as typeof import('../../../modules/verory-ios-native/src');
  const n=getVeroryStoreKit();
  if(!n?.getCreditPackOffers||!n?.purchaseCreditPack||!n?.queryCreditPacks||!n?.finishTransaction)throw Error('BILLING_UNAVAILABLE');
  return {
    platform:'ios',
    getCreditPackOffers:ids=>withStoreKitTimeout(n.getCreditPackOffers(ids),10_000,'STOREKIT_OFFERS_TIMEOUT'),
    queryCreditPacks:(sync=false)=>sync?n.queryCreditPacks(true):withStoreKitTimeout(n.queryCreditPacks(false),10_000,'STOREKIT_QUERY_TIMEOUT'),
    purchaseCreditPack:(o,accountToken)=>n.purchaseCreditPack(o.productId,accountToken),
    finishPurchase:async(_jws,txId)=>{if(txId)await withStoreKitTimeout(n.finishTransaction(txId),8_000,'STOREKIT_FINISH_TIMEOUT');},
    cancelPendingPurchase:()=>{},
    subscribe:fn=>n.addListener('StoreKitTransactionsChanged',()=>fn()),
  };
}
