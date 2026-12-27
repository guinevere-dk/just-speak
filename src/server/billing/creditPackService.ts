import {CREDIT_PACKS,CREDIT_PACK_TERMS,CREDIT_PACK_TERMS_VERSION,CreditPackPurchase,CreditPackStatus,PLANNED_STORE_PRODUCTS,storeProduct} from '../../commerce/billing/creditPacks';
import {isAccountBinding,isPurchaseToken} from '../../commerce/billing/contracts';
import {purchaseReference} from './playPublisher';
import {appleAccountTokenFromBinding,AppleAppStoreApiClient,verifyAppleTransactionJws} from './appleAppStore';
import {SqliteCreditPackLedger} from './creditPackLedger';
import type {SqliteStoreEntitlements} from './storeEntitlementsLedger';
import type {AccountRequestAuthority} from '../accounts/accountSessionService';
import type {VoidedPurchaseReader,PlayNotification} from './billingLifecycle';

export interface CreditPackPublisher {
  getProductPurchase(token:string):Promise<unknown>;
  consumeProduct(productId:string,token:string):Promise<void>;
  acknowledgeProduct?(productId:string,token:string):Promise<void>;
}
export interface CreditPackDependencies {
  deferEnrollmentUntilVerified?:boolean;
  ledger:SqliteCreditPackLedger;
  entitlements?:SqliteStoreEntitlements;
  publisher:CreditPackPublisher&VoidedPurchaseReader;
  salesEnabled:boolean;
  allowTestPurchases:boolean;
  now?:()=>number;
  accountForBillingBinding?:(binding:string)=>string|null;
  bindingForAccount?:(accountId:string)=>string|null;
  appleAppStore?:{rootCaPem?:string;apiClient?:AppleAppStoreApiClient};
}

/** Only Google Publisher responses are accepted. Quantity one, ordinary buy
 * options and authenticated obfuscated binding are required. No device grants. */
export function verifyCreditPackResponse(raw:any,token:string,binding:string,allowTest:boolean){
  if(!isPurchaseToken(token)||!isAccountBinding(binding)||!raw||raw.kind!=='androidpublisher#productPurchaseV2')throw Error('PLAY_RESPONSE_INVALID');
  if(raw.obfuscatedExternalAccountId!==binding)throw Error('PURCHASE_ACCOUNT_MISMATCH');
  if(raw.testPurchaseContext!=null&&!allowTest)throw Error('TEST_PURCHASE_NOT_ALLOWED');
  if(!Array.isArray(raw.productLineItem)||raw.productLineItem.length!==1)throw Error('PURCHASE_PRODUCT_MISMATCH');
  const item=raw.productLineItem[0],details=item?.productOfferDetails,pack=storeProduct(item?.productId);
  if(!pack||!details||details.quantity!==1||details.offerId!=null||details.rentOfferDetails!=null||details.preorderOfferDetails!=null||details.purchaseOptionId!=='buy')throw Error('PURCHASE_PRODUCT_MISMATCH');
  const state=raw.purchaseStateContext?.purchaseState;
  if(!['PURCHASED','PENDING','CANCELLED'].includes(state)||!['CONSUMPTION_STATE_YET_TO_BE_CONSUMED','CONSUMPTION_STATE_CONSUMED'].includes(details.consumptionState)||!['ACKNOWLEDGEMENT_STATE_PENDING','ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'].includes(raw.acknowledgementState))throw Error('PLAY_RESPONSE_INVALID');
  if(state==='PURCHASED'&&(typeof raw.orderId!=='string'||!raw.orderId.length||raw.orderId.length>256||/[\x00-\x20\x7f]/.test(raw.orderId)||typeof raw.purchaseCompletionTime!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(raw.purchaseCompletionTime)||!Number.isSafeInteger(Date.parse(raw.purchaseCompletionTime))))throw Error('PLAY_RESPONSE_INVALID');
  return {
    purchaseRef:purchaseReference(token),
    productId:pack.productId,
    state:state==='PURCHASED'?'purchased' as const:state==='PENDING'?'pending' as const:'canceled' as const,
    consumptionPending:pack.consumable?details.consumptionState!=='CONSUMPTION_STATE_CONSUMED':false,
    acknowledgementPending:raw.acknowledgementState!=='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    consumable:pack.consumable,
    orderId:raw.orderId,
    purchaseCompletionTime:raw.purchaseCompletionTime,
    purchaseOrigin:raw.testPurchaseContext==null?'real' as const:'test' as const,
  };
}

function purchaseContract(s:ReturnType<typeof verifyCreditPackResponse>,now:number){
  const pack=storeProduct(s.productId)!;
  return JSON.stringify({
    version:CREDIT_PACK_TERMS_VERSION,
    terms:CREDIT_PACK_TERMS,
    productId:pack.productId,
    credits:pack.grants.aiCredits,
    catalogPriceKrw:pack.priceKrw,
    orderId:s.orderId,
    purchaseCompletionTime:s.purchaseCompletionTime,
    recordedAtMs:now,
    purchaseOrigin:s.purchaseOrigin,
  });
}

export class CreditPackService {
  constructor(private readonly deps:CreditPackDependencies){}
  status(authority:AccountRequestAuthority,options?:{ios?:boolean}):CreditPackStatus{
    authority.assertCurrent();
    this.deps.ledger.enroll(authority.principal);
    const allCreditPurchases=this.deps.ledger.purchases(authority.principal);
    const legacyPurchases=allCreditPurchases.filter(p=>CREDIT_PACKS.some(c=>c.productId===p.productId));
    const entitlements=this.deps.entitlements;
    const accountId=authority.principal.account.kind==='signed_in'?authority.principal.account.identity.accountId:'';
    const includeAppleToken=options?.ios===true&&this.deps.salesEnabled;
    return {
      model:'credit-packs',
      available:this.deps.salesEnabled,
      obfuscatedAccountId:this.deps.salesEnabled?authority.principal.obfuscatedAccountId:null,
      ...(includeAppleToken?{appleAccountToken:appleAccountTokenFromBinding(authority.principal.obfuscatedAccountId)}:{}),
      products:this.deps.salesEnabled?CREDIT_PACKS.map(p=>({productId:p.productId})):[],
      purchases:legacyPurchases,
      ...(entitlements?{
        storeProducts:this.deps.salesEnabled?PLANNED_STORE_PRODUCTS.map(p=>({productId:p.productId})):[],
        storePurchases:entitlements.purchases(accountId),
        entitlements:entitlements.entitlements(accountId),
      }:{}),
    };
  }
  async verifyApple(authority:AccountRequestAuthority,jws:string):Promise<CreditPackPurchase>{
    authority.assertCurrent();const p=authority.principal;
    if(!this.deps.deferEnrollmentUntilVerified)this.deps.ledger.enroll(p);
    const accountId=p.account.kind==='signed_in'?p.account.identity.accountId:'';
    const expectedToken=appleAccountTokenFromBinding(p.obfuscatedAccountId);
    const opts={allowTestPurchases:this.deps.allowTestPurchases,rootCaPem:this.deps.appleAppStore?.rootCaPem,now:this.deps.now};
    let s=verifyAppleTransactionJws(jws,expectedToken,opts);
    if(this.deps.appleAppStore?.apiClient){
      const remote=await this.deps.appleAppStore.apiClient.getTransactionInfo(s.transactionId,s.environment);
      if(!await authority.revalidate())throw Error('ACCOUNT_REQUIRED');authority.assertCurrent();
      const confirmed=verifyAppleTransactionJws(remote.signedTransactionInfo,expectedToken,opts);
      if(confirmed.transactionId!==s.transactionId||confirmed.productId!==s.productId)throw Error('APPLE_RESPONSE_INVALID');
      s=confirmed;
    }else{
      if(!await authority.revalidate())throw Error('ACCOUNT_REQUIRED');authority.assertCurrent();
    }
    const owner=this.deps.ledger.boundOwnerByRef(s.purchaseRef)??this.deps.entitlements?.boundOwnerByRef(s.purchaseRef)??null;
    if(owner&&accountId&&owner!==accountId)throw Error('PURCHASE_ACCOUNT_MISMATCH');
    if(this.deps.ledger.purchaseBlocked(s.purchaseRef)||this.deps.entitlements?.purchaseBlocked(s.purchaseRef))throw Error('PURCHASE_REVOKED');
    const pack=storeProduct(s.productId)!;
    const entitlements=this.deps.entitlements;
    if(!pack.isLegacyCreditPack&&!entitlements)throw Error('PURCHASE_PRODUCT_MISMATCH');
    const alreadyRecorded=pack.isLegacyCreditPack?this.deps.ledger.hasPurchase(s.purchaseRef):entitlements!.hasPurchase(s.purchaseRef);
    if(!alreadyRecorded&&!this.deps.salesEnabled)throw Error('PURCHASE_RESTORE_REVIEW_REQUIRED');
    const contract=JSON.stringify({
      version:CREDIT_PACK_TERMS_VERSION,
      terms:CREDIT_PACK_TERMS,
      productId:pack.productId,
      credits:pack.grants.aiCredits,
      catalogPriceKrw:pack.priceKrw,
      orderId:'APPLE.'+s.transactionId,
      purchaseCompletionTime:new Date(s.purchaseDate).toISOString(),
      recordedAtMs:Math.max((this.deps.now??Date.now)(),s.purchaseDate),
      purchaseOrigin:s.purchaseOrigin,
    });
    this.deps.ledger.enroll(p);
    if(!pack.isLegacyCreditPack&&entitlements){
      entitlements.grantAppleForAccount(accountId,s.purchaseRef,s.transactionId,s.productId,contract);
    }
    if(pack.grants.aiCredits>0){
      this.deps.ledger.grantAppleForAccount(accountId,s.purchaseRef,s.transactionId,s.productId,contract);
    }
    if(this.deps.ledger.purchaseBlocked(s.purchaseRef)||entitlements?.purchaseBlocked(s.purchaseRef))throw Error('PURCHASE_REVOKED');
    return {purchaseRef:s.purchaseRef,productId:s.productId,state:'purchased',consumptionPending:false};
  }
  async verify(authority:AccountRequestAuthority,token:string):Promise<CreditPackPurchase>{
    if(!isPurchaseToken(token))throw Error('INVALID_PURCHASE_TOKEN');
    authority.assertCurrent();const p=authority.principal;
    if(!this.deps.deferEnrollmentUntilVerified)this.deps.ledger.enroll(p);
    const accountId=p.account.kind==='signed_in'?p.account.identity.accountId:'';
    const owner=this.deps.ledger.boundOwner(token)??this.deps.entitlements?.boundOwner(token)??null;
    if(owner&&accountId&&owner!==accountId)throw Error('PURCHASE_ACCOUNT_MISMATCH');
    const raw=await this.deps.publisher.getProductPurchase(token);
    if(!await authority.revalidate())throw Error('ACCOUNT_REQUIRED');authority.assertCurrent();
    const s=verifyCreditPackResponse(raw,token,p.obfuscatedAccountId,this.deps.allowTestPurchases);
    const pack=storeProduct(s.productId)!;
    if(s.state==='canceled'){
      this.deps.ledger.revokePurchase(s.purchaseRef);
      this.deps.entitlements?.revokePurchase(s.purchaseRef);
      return {purchaseRef:s.purchaseRef,productId:s.productId,state:s.state,consumptionPending:false};
    }
    if(s.state==='pending')return {purchaseRef:s.purchaseRef,productId:s.productId,state:s.state,consumptionPending:false};
    if(this.deps.ledger.purchaseBlocked(s.purchaseRef)||this.deps.entitlements?.purchaseBlocked(s.purchaseRef))throw Error('PURCHASE_REVOKED');

    const entitlements=this.deps.entitlements;
    if(!pack.isLegacyCreditPack&&!entitlements)throw Error('PURCHASE_PRODUCT_MISMATCH');

    const alreadyRecorded=pack.isLegacyCreditPack?this.deps.ledger.hasPurchase(s.purchaseRef):entitlements!.hasPurchase(s.purchaseRef);
    // Never reconstruct a consumed purchase from a client replay or empty DB.
    if(!alreadyRecorded){
      if(!this.deps.salesEnabled||(s.consumable&&!s.consumptionPending))throw Error('PURCHASE_RESTORE_REVIEW_REQUIRED');
    }

    const contract=purchaseContract(s,(this.deps.now??Date.now)());
    this.deps.ledger.enroll(p);
    if(!pack.isLegacyCreditPack&&entitlements){
      entitlements.grantForAccount(accountId,token,s.productId,contract);
    }
    if(pack.grants.aiCredits>0){
      this.deps.ledger.grant(p,token,s.productId,contract);
    }

    let pendingAfter=false;
    if(s.consumable){
      const doneInLedger=pack.grants.aiCredits>0&&this.deps.ledger.isConsumed(s.purchaseRef);
      const doneInEnt=entitlements?entitlements.isFinalized(s.purchaseRef):true;
      const alreadyConsumed=!s.consumptionPending||(doneInLedger&&(pack.isLegacyCreditPack||doneInEnt));
      if(alreadyConsumed){
        if(pack.grants.aiCredits>0)this.deps.ledger.consumed(s.purchaseRef);
        if(!pack.isLegacyCreditPack&&entitlements)entitlements.markFinalized(s.purchaseRef);
      }else{
        try{
          await this.deps.publisher.consumeProduct(s.productId,token);
          if(pack.grants.aiCredits>0)this.deps.ledger.consumed(s.purchaseRef);
          if(!pack.isLegacyCreditPack&&entitlements)entitlements.markFinalized(s.purchaseRef);
        }catch{
          pendingAfter=true;
        }
        if(!await authority.revalidate())throw Error('ACCOUNT_REQUIRED');authority.assertCurrent();
      }
    }else if(entitlements){
      if(!s.acknowledgementPending||entitlements.isFinalized(s.purchaseRef)){
        entitlements.markFinalized(s.purchaseRef);
      }else if(this.deps.publisher.acknowledgeProduct){
        try{
          await this.deps.publisher.acknowledgeProduct(s.productId,token);
          entitlements.markFinalized(s.purchaseRef);
        }catch{/* Retry via lifecycle or next verify */}
        if(!await authority.revalidate())throw Error('ACCOUNT_REQUIRED');authority.assertCurrent();
      }
    }

    if(this.deps.ledger.purchaseBlocked(s.purchaseRef)||entitlements?.purchaseBlocked(s.purchaseRef))throw Error('PURCHASE_REVOKED');
    return {purchaseRef:s.purchaseRef,productId:s.productId,state:s.state,consumptionPending:pendingAfter};
  }
}

/** Only authenticated RTDN enters here. Publisher data is revalidated and the
 * binding is resolved against server-owned identities; an app session is never fabricated. */
export class CreditPackLifecycleProcessor {
  private lastSweep=0;
  constructor(private readonly deps:CreditPackDependencies){}
  private active(signal?:AbortSignal){if(signal?.aborted)throw Error('RTDN_RETRY');}
  async process(n:PlayNotification,signal?:AbortSignal){this.active(signal);if(n.kind==='test')return;
    if(n.kind==='subscription'||n.kind==='voided'&&n.productType!==2)return;
    if(n.kind==='voided'){await this.sweepRefunds(signal,true);if(!this.deps.ledger.purchaseBlocked(purchaseReference(n.token)))throw Error('RTDN_RETRY');return;}
    await this.recover(n.token,signal);
  }
  private async recover(token:string,signal?:AbortSignal){
    this.active(signal);const ledger=this.deps.ledger,entitlements=this.deps.entitlements,ref=purchaseReference(token);
    if(ledger.purchaseBlocked(ref)||entitlements?.purchaseBlocked(ref))return;
    ledger.discoverPurchase(token);
    try{
      const raw:any=await this.deps.publisher.getProductPurchase(token);this.active(signal);
      const s=verifyCreditPackResponse(raw,token,raw?.obfuscatedExternalAccountId,this.deps.allowTestPurchases);
      const pack=storeProduct(s.productId)!;
      if(s.state==='canceled'){ledger.revokePurchase(ref);entitlements?.revokePurchase(ref);ledger.recordRecovery(ref,'canceled','PURCHASE_REVOKED');return;}
      if(ledger.purchaseBlocked(ref)||entitlements?.purchaseBlocked(ref)){ledger.recordRecovery(ref,'canceled','PURCHASE_REVOKED');return;}
      if(s.state==='pending'){ledger.recordRecovery(ref,'pending','PAYMENT_PENDING');return;}
      const binding=raw.obfuscatedExternalAccountId,account=this.deps.accountForBillingBinding?.(binding);
      if(!account||this.deps.bindingForAccount?.(account)!==binding)throw Error('PURCHASE_OWNER_UNRESOLVED');
      if(!ledger.isEnrolled(account))throw Error('PURCHASE_ACCOUNT_NOT_ENROLLED');
      const owner=ledger.boundOwner(token)??entitlements?.boundOwner(token)??null;if(owner&&owner!==account)throw Error('PURCHASE_ACCOUNT_MISMATCH');
      if(!pack.isLegacyCreditPack&&!entitlements)throw Error('PURCHASE_PRODUCT_MISMATCH');
      const alreadyRecorded=pack.isLegacyCreditPack?ledger.hasPurchase(ref):entitlements!.hasPurchase(ref);
      if(!alreadyRecorded&&(!this.deps.salesEnabled||(s.consumable&&!s.consumptionPending)))throw Error('PURCHASE_RESTORE_REVIEW_REQUIRED');
      const contract=purchaseContract(s,(this.deps.now??Date.now)());
      if(!pack.isLegacyCreditPack&&entitlements)entitlements.grantForAccount(account,token,s.productId,contract);
      if(pack.grants.aiCredits>0)ledger.grantForAccount(account,token,s.productId,contract);
      if(s.consumable){
        const done=pack.isLegacyCreditPack?ledger.isConsumed(ref):entitlements!.isFinalized(ref);
        if(!done&&s.consumptionPending){await this.deps.publisher.consumeProduct(s.productId,token);this.active(signal);}
        if(pack.grants.aiCredits>0)ledger.consumed(ref);
        if(!pack.isLegacyCreditPack&&entitlements)entitlements.markFinalized(ref);
      }else if(entitlements){
        if(!entitlements.isFinalized(ref)&&s.acknowledgementPending&&this.deps.publisher.acknowledgeProduct){
          await this.deps.publisher.acknowledgeProduct(s.productId,token);this.active(signal);
        }
        entitlements.markFinalized(ref);
      }
      const blocked=ledger.purchaseBlocked(ref)||!!entitlements?.purchaseBlocked(ref);
      ledger.recordRecovery(ref,blocked?'canceled':'purchased',blocked?'PURCHASE_REVOKED':'PURCHASE_DELIVERED');
    }catch(error){
      const reason=error instanceof Error?error.message:'';
      const blocked=['PURCHASE_OWNER_UNRESOLVED','PURCHASE_ACCOUNT_NOT_ENROLLED','PURCHASE_ACCOUNT_MISMATCH','PURCHASE_PRODUCT_MISMATCH','PURCHASE_RESTORE_REVIEW_REQUIRED','PLAY_RESPONSE_INVALID','TEST_PURCHASE_NOT_ALLOWED'];
      ledger.recordRecovery(ref,blocked.includes(reason)?'blocked':'retry',blocked.includes(reason)?reason:'RECOVERY_RETRY');
      throw Error('RTDN_RETRY');
    }
  }
  private async sweepRefunds(signal?:AbortSignal,force=false){const now=(this.deps.now??Date.now)();if(!force&&this.lastSweep&&now-this.lastSweep<15*60000)return;
    let page:string|undefined;const seen=new Set<string>();
    for(let i=0;i<100;i++){const raw:any=await this.deps.publisher.listVoidedPurchases(Math.max(0,now-30*86400000),now,page);this.active(signal);
      if(!raw||!Array.isArray(raw.voidedPurchases??[])||(raw.voidedPurchases??[]).length>1000)throw Error('RTDN_RETRY');
      for(const p of raw.voidedPurchases??[]){if(!isPurchaseToken(p.purchaseToken)||!/^\d{1,16}$/.test(p.voidedTimeMillis)||!Number.isSafeInteger(Number(p.voidedTimeMillis)))throw Error('RTDN_RETRY');const ref=purchaseReference(p.purchaseToken);this.deps.ledger.revokePurchase(ref);this.deps.entitlements?.revokePurchase(ref);}
      page=raw.tokenPagination?.nextPageToken;if(!page){this.lastSweep=now;return;}if(typeof page!=='string'||page.length>4096||seen.has(page))throw Error('RTDN_RETRY');seen.add(page);
    }throw Error('RTDN_RETRY');
  }
  async retryAcknowledgements(signal?:AbortSignal){let failed=false;try{await this.sweepRefunds(signal);}catch{failed=true;}this.active(signal);
    for(const row of this.deps.ledger.pendingConsumptions(true))this.deps.ledger.discoverPurchase(row.token);
    for(const row of this.deps.entitlements?.pendingFinalizations()??[])this.deps.ledger.discoverPurchase(row.token);
    for(const row of this.deps.ledger.pendingRecoveries()){this.active(signal);try{await this.recover(row.token,signal);}catch{failed=true;}}
    if(failed)throw Error('RTDN_RETRY');
  }
}
