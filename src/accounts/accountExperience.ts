import {captureSubscriptionSaleReadiness,PurchaseReviewTicket,SubscriptionSaleReadiness,SubscriptionSeller,sameReviewedOffer,SUBSCRIPTION_TERMS_VERSION} from '../config/subscriptionTerms';
import {AccountAgeDeclaration} from '../config/accountAge';
import {getConnectionCanaryBuild} from '../config/accountDevelopment';
import {ACCOUNT_VERIFICATION_ORIGIN,getAccountVerificationClientEnabled,getAccountAiVerificationEnabled,getAccountBillingEnabled} from '../config/accountVerificationClient';
import {isIosPlatform} from '../config/storePlatformCopy';
import {isApprovedMonthlyOffer} from '../commerce/billing/approvedProduct';
import {AccountServerConnection,AccountServerState} from './accountServerConnection';
import type {AuthenticatedAccount} from './authProvider';
import type {VaultSession} from './localVaultCoordinator';
import type {ServerAccountClientDependencies} from './serverAccountClient';
import {SubscriptionClient,BillingStoreClient,SubscriptionClientState,SubscriptionOffer} from '../commerce/billing/subscriptionClient';
import {GatewayError} from '../ai/contracts/gatewayError';
import {CreditPackClient,CreditPackClientState,CreditPackStoreClient,parseStoreEntitlements} from '../commerce/billing/creditPackClient';
import {CreditPackOffer,StoreEntitlements,approvedCreditOffer,sameCreditOffer,CREDIT_PACK_TERMS_VERSION} from '../commerce/billing/creditPacks';
import type {AdminBudgetPolicyChange,AdminAiControlChange,AdminBudgetTrialChange} from '../config/adminMonitor';
export interface CreditPurchaseReview {readonly kind:'credit_pack_purchase_review';}

class PurchasePreflightError extends Error {}
export type AccountExperienceEndpoint=Omit<ServerAccountClientDependencies,'getIdToken'>&{readonly mode?:'connection-canary'};
export type AccountExperienceConfiguration={billingModel?:'credit-packs';createCreditStore?:()=>CreditPackStoreClient;endpoint:AccountExperienceEndpoint;aiEnabled?:boolean;billingEnabled?:boolean;deletionRequestsEnabled?:boolean;allowCanaryDeletionRequests?:boolean;aiReportsEnabled?:boolean;deferBillingUntilRequested?:boolean;saleReadiness?:SubscriptionSaleReadiness;createStore?:()=>BillingStoreClient};
const SAFE_BILLING_CODE=/^[A-Z][A-Z0-9_]{2,63}$/;
function sanitizeBillingDiagnostic(error:unknown):string{
  const rawCode=error&&typeof error==='object'&&'code' in error?(error as {code?:unknown}).code:undefined;
  const rawMsg=error instanceof Error?error.message:undefined;
  if(typeof rawCode==='string'&&SAFE_BILLING_CODE.test(rawCode))return rawCode;
  if(typeof rawMsg==='string'&&SAFE_BILLING_CODE.test(rawMsg))return rawMsg;
  return 'ERR_OTHER';
}
export type AccountExperienceState=AccountServerState&{billingModel?:'credit-packs';creditBilling?:CreditPackClientState|null;entitlements?:StoreEntitlements|null;busy:boolean;operation?:string|null;error:boolean;message:string|null;billing:SubscriptionClientState|null;aiReady:boolean;billingError?:boolean;billingDiagnostic?:string|null;billingReady:boolean;purchaseReady:boolean;seller:Readonly<SubscriptionSeller>|null;connectionOnly:boolean};
export type AccountExperienceHandle={controller:AccountExperience;state:AccountExperienceState};

/** One account-scoped coordinator shared by the compact profile and speaking.
 * Construction is inert; the signed-in profile starts status connection.
 * Consent, AI and purchases remain explicit. Local balances and Play callbacks
 * never grant server AI authority. */
export class AccountExperience {
  readonly connection:AccountServerConnection;
  #state:AccountExperienceState;#listeners=new Set<()=>void>();#closed=false;
  #pending:{kind:string;work:Promise<void>}|null=null;
  #lastStatusAt:number|null=null;
  #adminLane:Promise<unknown>=Promise.resolve();
  #deletionRequest:Promise<import('../config/accountDeletion').AccountDeletionReceipt>|null=null;
  #billing:SubscriptionClient|undefined;#billingView:SubscriptionClientState|null=null;
  #credit:CreditPackClient|undefined;#creditView:CreditPackClientState|null=null;
  #entitlements:StoreEntitlements|null=null;#entitlementsWork:Promise<StoreEntitlements|null>|null=null;#warmCatalogWork:Promise<void>|null=null;
  #creditReview:{ticket:CreditPurchaseReview;offer:CreditPackOffer;session:string;version:number}|null=null;
  #billingError=false;#billingDiagnostic:string|null=null;#billingRequested=false;
  #removeBilling:(()=>void)|undefined;#removeConnection:()=>void;#removeVault:()=>void;
  #seller:Readonly<SubscriptionSeller>|null;
  #review:{ticket:PurchaseReviewTicket;offer:SubscriptionOffer;session:string;version:number}|null=null;
  readonly #canary:boolean;readonly #ai:boolean;readonly #purchase:boolean;
  constructor(readonly vault:VaultSession,identity:AuthenticatedAccount,getIdToken:()=>Promise<string>,private readonly config:AccountExperienceConfiguration){
    this.#canary=config.endpoint.mode==='connection-canary'||getConnectionCanaryBuild();this.#ai=config.aiEnabled===true&&(!this.#canary||config.endpoint.mode==='connection-canary'&&config.endpoint.baseUrl===ACCOUNT_VERIFICATION_ORIGIN&&getAccountAiVerificationEnabled());
    this.#purchase=config.billingEnabled===true&&(!this.#canary||config.endpoint.mode==='connection-canary'&&config.endpoint.baseUrl===ACCOUNT_VERIFICATION_ORIGIN&&getAccountBillingEnabled());this.#seller=captureSubscriptionSaleReadiness(config.saleReadiness);
    this.connection=new AccountServerConnection(vault,identity,{...config.endpoint,getIdToken,connectionOnly:!this.#ai});
    this.#state={...this.connection.snapshot(),billingModel:config.billingModel,creditBilling:null,entitlements:null,busy:false,error:false,message:null,billing:null,aiReady:false,billingReady:false,purchaseReady:false,seller:this.#seller,connectionOnly:this.#canary&&!this.#ai};
    this.#removeConnection=this.connection.subscribe(()=>this.#update());this.#removeVault=vault.onInvalidate(()=>this.dispose());
  }
  snapshot=()=>this.#state;
  subscribe=(fn:()=>void)=>{this.#listeners.add(fn);return()=>{this.#listeners.delete(fn);};};
  #assert(){this.vault.assertActive();if(this.#closed)throw Error('ACCOUNT_EXPERIENCE_CLOSED');}
  #update(error=false,message:string|null=null){
    if(this.#closed)return;
    const server=this.connection.snapshot(),busy=!!this.#pending;
    const ready=server.phase==='ready'&&!error,reading=this.#pending?.kind==='refresh'||this.#pending?.kind==='resume';
    const available=this.config.billingModel==='credit-packs'?!!this.#creditView?.status?.available:!!this.#billingView?.status?.available;
    this.#state={...server,phase:error?'error':server.phase,allowance:ready?server.allowance:null,busy,operation:this.#pending?.kind??null,error,message,
      billingModel:this.config.billingModel,creditBilling:ready?this.#creditView:null,entitlements:ready?(this.#creditView?.status?.entitlements??this.#entitlements):null,
      billingError:this.#billingError,billingDiagnostic:this.#billingDiagnostic,billing:ready?this.#billingView:null,aiReady:ready&&(!busy||reading)&&this.#ai,
      billingReady:ready&&!busy&&this.#purchase&&available,purchaseReady:ready&&!busy&&this.#purchase&&!!this.#seller&&available,seller:this.#seller,connectionOnly:this.#canary&&!this.#ai};
    this.#listeners.forEach(fn=>fn());
  }
  #run(kind:string,action:()=>Promise<void>):Promise<void>{
    this.#assert();if(this.#pending)return this.#pending.kind===kind?this.#pending.work:Promise.reject(Error('ACCOUNT_OPERATION_BUSY'));
    // Defer the action until the operation ticket is published, fencing double taps.
    let failed=false,message:string|null=null;
    const work=Promise.resolve().then(()=>{this.#assert();return action();}).catch(error=>{
      const code=(error as {code?:string})?.code??(error instanceof Error?error.message:'');
      const canceledCreditCheckout=this.config.billingModel==='credit-packs'&&((kind==='purchase'&&code==='PURCHASE_CANCELED')||(kind==='restore'&&(code==='PURCHASE_CANCELED'||(this.#creditView?.offers?.length??0)>0)))&&this.connection.snapshot().phase==='ready';
      failed=!(error instanceof PurchasePreflightError||canceledCreditCheckout||(code==='ACCOUNT_ALLOWANCE_EXHAUSTED'&&this.connection.snapshot().allowance?.exhausted));message=accountExperienceErrorCopy(error);throw error;
    }).finally(()=>{
      if(this.#pending?.work===work){if(!failed&&kind!=='billing'&&this.connection.snapshot().phase==='ready')this.#lastStatusAt=(this.config.endpoint.now??Date.now)();this.#pending=null;this.#update(failed,message);}
    });
    this.#pending={kind,work};this.#update();return work;
  }
  async #loadBilling(restore=false){
    this.#assert();if(!this.#purchase||this.connection.snapshot().phase!=='ready')return;
    if(this.config.billingModel==='credit-packs'){
      if(!this.#credit){if(!this.config.createCreditStore)throw Error('BILLING_UNAVAILABLE');this.#credit=new CreditPackClient(this.connection.client,this.config.createCreditStore());
        const sub=this.#credit.subscribe(view=>{if(!this.#closed){this.#creditView=view;if(view.status?.entitlements)this.#entitlements=view.status.entitlements;void this.refresh().catch(()=>{});}},()=>{if(!this.#closed){this.#creditView=null;this.#billingError=true;this.#update();}});this.#removeBilling=()=>sub.remove();}
      this.#creditView=await this.#credit.load(restore);this.#assert();if(this.#creditView.status?.entitlements)this.#entitlements=this.#creditView.status.entitlements;return;
    }
    if(this.#canary)await this.connection.client.subscriptionReceipts();
    if(!this.#billing){
      if(!this.config.createStore)throw Error('BILLING_UNAVAILABLE');
      this.#billing=new SubscriptionClient(this.connection.client,this.config.createStore());
      const subscription=this.#billing.subscribe(view=>{
        if(this.#closed)return;this.#billingView=view;void this.refresh().catch(()=>{});
      },()=>{if(!this.#closed){this.#billingView=null;this.#update(true);}});
      this.#removeBilling=()=>subscription.remove();
    }
    this.#billingView=await (restore?this.#billing.restore():this.#billing.load());this.#assert();
  }
  // User-initiated reports have their own capability. The approved dedicated
  // verification build may report without opening AI execution or checkout.
  aiReportsAvailable(){return this.config.aiReportsEnabled===true&&!this.#closed&&(!this.#canary||
    this.config.endpoint.mode==='connection-canary'&&this.config.endpoint.baseUrl===ACCOUNT_VERIFICATION_ORIGIN&&getAccountVerificationClientEnabled());}
  async submitAiReport(request:import('../config/aiSafety').AiReportRequest){
    this.#assert();if(!this.aiReportsAvailable())throw Error('AI_REPORT_UNAVAILABLE');
    if(!this.connection.client.sessionKey())await this.connection.client.connect();
    this.#assert();if(!this.aiReportsAvailable())throw Error('AI_REPORT_UNAVAILABLE');
    const receipt=await this.connection.client.submitAiReport(request);this.#assert();return receipt;
  }
  deletionRequestsAvailable(){return this.config.deletionRequestsEnabled===true&&(!this.#canary||this.config.allowCanaryDeletionRequests===true);}
  requestDeletion(appleAuthorizationCode?:string):Promise<import('../config/accountDeletion').AccountDeletionReceipt>{
    this.#assert();if(this.#deletionRequest)return this.#deletionRequest;
    if(!this.deletionRequestsAvailable())return Promise.reject(Error('ACCOUNT_DELETION_UNAVAILABLE'));
    let receipt:import('../config/accountDeletion').AccountDeletionReceipt|undefined;
    const work=this.#run('deletion-request',async()=>{
      if(!this.connection.client.sessionKey())await this.connection.client.connect();
      this.#assert();receipt=await this.connection.client.requestDeletion(appleAuthorizationCode);this.#assert();
    }).then(()=>{this.#assert();if(!receipt)throw Error('ACCOUNT_DELETION_STATUS_UNCONFIRMED');return receipt;})
      .finally(()=>{if(this.#deletionRequest===work)this.#deletionRequest=null;});
    this.#deletionRequest=work;return work;
  }
  async #tryLoadBilling(){
    if(this.config.deferBillingUntilRequested&&!this.#billingRequested)return;
    try{await this.#loadBilling(false);this.#billingError=false;this.#billingDiagnostic=null;}catch(error){this.#billingView=null;this.#creditView=null;this.#billingError=true;this.#billingDiagnostic=sanitizeBillingDiagnostic(error);}
  }
  /** Non-blocking background prefetch of store status and 13-SKU offers without forced restore. */
  warmBillingCatalog():Promise<void>{
    this.#assert();
    if(!this.#purchase||this.config.billingModel!=='credit-packs'||this.connection.snapshot().phase!=='ready'||this.#creditView?.status?.available){
      return Promise.resolve();
    }
    if(this.#warmCatalogWork)return this.#warmCatalogWork;
    const work=this.#loadBilling(false).then(()=>{
      if(!this.#closed&&this.#creditView){this.#billingError=false;this.#billingDiagnostic=null;this.#update();}
    }).catch(()=>{/* Silent background warm-up; explicit loadBilling owns visible error state. */}).finally(()=>{
      if(this.#warmCatalogWork===work)this.#warmCatalogWork=null;
    });
    this.#warmCatalogWork=work;return work;
  }
  /** Store catalog/receipts are only needed in the subscription sheet. Startup
   * still waits for fresh server consent and allowance, including paid checks. */
  /** Lightweight server-only entitlements read without querying Play Billing SKUs.
   * Does not occupy the account operation slot or weaken purchaseReady verification. */
  loadEntitlements():Promise<StoreEntitlements|null>{
    this.#assert();
    if(!this.#purchase||this.config.billingModel!=='credit-packs'||this.connection.snapshot().phase!=='ready')return Promise.resolve(null);
    if(this.#entitlementsWork)return this.#entitlementsWork;
    const session=this.connection.client.sessionKey();
    const headers=isIosPlatform()?{'X-Verory-Platform':'ios'}:undefined;
    const work=this.connection.client.request('/api/v1/billing/status',undefined,headers).then(raw=>{
      if(this.#closed||session!==this.connection.client.sessionKey())return null;
      const parsed=parseStoreEntitlements(raw);
      if(parsed){this.#entitlements=parsed;this.#update();}
      return parsed;
    }).catch(()=>null).finally(()=>{if(this.#entitlementsWork===work)this.#entitlementsWork=null;});
    this.#entitlementsWork=work;return work;
  }
  loadBilling(){this.cancelPurchaseReview();return this.#run('billing',async()=>{
    if(this.connection.snapshot().phase!=='ready'){this.#billingError=true;this.#billingDiagnostic='ACCOUNT_NOT_READY';throw Error('BILLING_UNAVAILABLE');}
    if(!this.#purchase){this.#billingError=true;this.#billingDiagnostic='BILLING_DISABLED';throw Error('BILLING_UNAVAILABLE');}
    this.#billingRequested=true;await this.#tryLoadBilling();
  });}
  connect(){this.cancelPurchaseReview();return this.#run('connect',async()=>{await this.connection.connect();await this.#tryLoadBilling();});}
  refresh(){this.cancelPurchaseReview();return this.#run('refresh',async()=>{await this.connection.refresh();if(this.config.billingModel!=='credit-packs')await this.#tryLoadBilling();});}
  /** Foreground is a cheap status read, never a Play purchase restore. Recent
   * results and active feedback/checkout are left alone; failures do not loop. */
  resume(){
    this.#assert();if(this.#pending||this.#review||this.#creditReview||this.connection.snapshot().phase!=='ready')return Promise.resolve();
    const now=(this.config.endpoint.now??Date.now)();if(this.#lastStatusAt!==null&&now>=this.#lastStatusAt&&now-this.#lastStatusAt<60000)return Promise.resolve();
    return this.#run('resume',async()=>{await this.connection.refresh();});
  }
  /** Silent foreground reconcile (never triggers AppStore.sync login prompt). */
  syncBillingOnResume(){
    this.#assert();
    if(this.#pending||this.#review||this.#creditReview||this.connection.snapshot().phase!=='ready'||!this.#purchase||this.config.billingModel!=='credit-packs'||!this.#credit)return Promise.resolve();
    return this.#run('resume',async()=>{
      this.#creditView=await this.#credit!.load(true,false);
      this.#assert();
      if(this.#creditView.status?.entitlements)this.#entitlements=this.#creditView.status.entitlements;
      await this.connection.refresh();
    });
  }
  /** Administrative reads share the account operation slot, including any
   * expired-session renewal. Their failure cannot revoke feedback readiness or
   * make an old allowance appear freshly verified. No background polling. */
  #administrativeRead<T>(action:()=>Promise<T>):Promise<T>{
    this.#assert();const work=this.#adminLane.then(async()=>{
      while(this.#pending){try{await this.#pending.work;}catch{/* Re-check authoritative state below. */}this.#assert();}
      this.#assert();if(this.connection.snapshot().phase!=='ready'||this.#review||this.#creditReview)throw Error('ACCOUNT_OPERATION_BUSY');
      let result!:T;
      const ticket=Promise.resolve().then(async()=>{this.#assert();result=await action();this.#assert();}).finally(()=>{
        if(this.#pending?.work===ticket){this.#pending=null;this.#update();}
      });
      this.#pending={kind:'operations',work:ticket};this.#update();await ticket;return result;
    });this.#adminLane=work.catch(()=>{});return work;
  }
  subscriptionReceipts(){return this.#administrativeRead(()=>this.connection.client.subscriptionReceipts());}
  operationsAccess(){return this.#administrativeRead(()=>this.connection.client.operationsAccess());}
  operationsCapabilities(){return this.#administrativeRead(()=>this.connection.client.operationsCapabilities());}
  operationsStatus(){return this.#administrativeRead(()=>this.connection.client.operationsStatus());}
  operationsStatusV2(){return this.#administrativeRead(()=>this.connection.client.operationsStatusV2());}
  operationsUpdatePolicy(change:Omit<AdminBudgetPolicyChange,'changeId'>){return this.#administrativeRead(()=>this.connection.client.operationsUpdatePolicy(change));}
  operationsControl(change:Omit<AdminAiControlChange,'changeId'>){return this.#administrativeRead(()=>this.connection.client.operationsControl(change));}
  operationsTrial(change:Omit<AdminBudgetTrialChange,'changeId'>){return this.#administrativeRead(()=>this.connection.client.operationsTrial(change));}
  accept(version:number,age?:AccountAgeDeclaration){this.cancelPurchaseReview();return this.#run('accept',async()=>{await this.connection.accept(version,age);await this.#tryLoadBilling();});}
  updateAge(age:AccountAgeDeclaration){this.cancelPurchaseReview();return this.#run('age-update',async()=>{await this.connection.updateAge(age);await this.#tryLoadBilling();});}
  restore(){this.cancelPurchaseReview();return this.#run('restore',async()=>{
    if(!this.#purchase)throw Error('BILLING_UNAVAILABLE');
    this.#billingRequested=true;await this.connection.connect();if(this.connection.snapshot().phase!=='ready')return;
    await this.#loadBilling(true);await this.connection.connect();
  });}
  cancelPurchaseReview(){this.#review=null;this.#creditReview=null;}
  reviewCreditPurchase(offer:CreditPackOffer):CreditPurchaseReview{
    this.#assert();this.cancelPurchaseReview();
    if(this.#pending||!this.#purchase||!this.#credit||this.connection.snapshot().phase!=='ready'||!approvedCreditOffer(offer,{multiCurrency:this.#credit.isMultiCurrency})||!this.#creditView?.status?.available)throw Error('BILLING_UNAVAILABLE');
    if(this.connection.snapshot().service?.ageDeclaration?.band!=='19_plus')throw new PurchasePreflightError('GUARDIAN_PURCHASE_APPROVAL_REQUIRED');
    if(!this.#seller)throw new PurchasePreflightError('SUBSCRIPTION_SALE_NOT_READY');
    const session=this.connection.client.sessionKey();if(!session||!this.#creditView.offers.some(o=>sameCreditOffer(o,offer)))throw Error('OFFER_UNAVAILABLE');
    const ticket=Object.freeze({kind:'credit_pack_purchase_review' as const});this.#creditReview={ticket,offer:{...offer},session,version:CREDIT_PACK_TERMS_VERSION};return ticket;
  }
  purchaseCreditPack(offer:CreditPackOffer,ticket:CreditPurchaseReview){const selected={...offer},review=this.#creditReview;if(!this.#pending)this.cancelPurchaseReview();return this.#run('purchase',async()=>{
    if(this.config.billingModel!=='credit-packs'||!this.#purchase||!this.#credit||this.connection.snapshot().phase!=='ready'||!approvedCreditOffer(selected,{multiCurrency:this.#credit.isMultiCurrency}))throw Error('BILLING_UNAVAILABLE');
    if(this.connection.snapshot().service?.ageDeclaration?.band!=='19_plus')throw new PurchasePreflightError('GUARDIAN_PURCHASE_APPROVAL_REQUIRED');
    if(!this.#seller)throw new PurchasePreflightError('SUBSCRIPTION_SALE_NOT_READY');
    if(!review||review.ticket!==ticket||review.session!==this.connection.client.sessionKey()||review.version!==CREDIT_PACK_TERMS_VERSION||!sameCreditOffer(review.offer,selected))throw new PurchasePreflightError('PURCHASE_TERMS_REQUIRED');
    this.#creditView=await this.#credit.purchase(selected);this.#assert();await this.connection.refresh();
  });}
  /** Inert account/session/offer-bound capability. Closing or refreshing invalidates it. */
  reviewPurchase(offer:SubscriptionOffer):PurchaseReviewTicket{
    this.#assert();this.cancelPurchaseReview();
    if(this.#pending||!this.#purchase||!this.#billing||this.connection.snapshot().phase!=='ready'||!isApprovedMonthlyOffer(offer))throw Error('BILLING_UNAVAILABLE');
    if(this.connection.snapshot().service?.ageDeclaration?.band!=='19_plus')throw new PurchasePreflightError('GUARDIAN_PURCHASE_APPROVAL_REQUIRED');
    if(!this.#seller)throw new PurchasePreflightError('SUBSCRIPTION_SALE_NOT_READY');
    const session=this.connection.client.sessionKey();
    if(!session||!this.#billingView?.offers.some(v=>sameReviewedOffer(v,offer)))throw Error('OFFER_UNAVAILABLE');
    const ticket=Object.freeze({kind:'subscription_purchase_review' as const});
    this.#review={ticket,offer:{...offer},session,version:SUBSCRIPTION_TERMS_VERSION};return ticket;
  }
  purchase(offer:SubscriptionOffer,review?:PurchaseReviewTicket){const selected={...offer};
    // Claim the explicit selection before #run publishes busy. That render may
    // retire the UI review; it must not revoke the checkout just requested.
    const acknowledged=this.#review;if(!this.#pending)this.cancelPurchaseReview();
    return this.#run('purchase',async()=>{
    if(!isApprovedMonthlyOffer(selected)||!this.#purchase||!this.#billing||this.connection.snapshot().phase!=='ready')throw Error('BILLING_UNAVAILABLE');
    if(this.connection.snapshot().service?.ageDeclaration?.band!=='19_plus')throw new PurchasePreflightError('GUARDIAN_PURCHASE_APPROVAL_REQUIRED');
    if(!this.#seller)throw new PurchasePreflightError('SUBSCRIPTION_SALE_NOT_READY');
    if(!acknowledged||acknowledged.ticket!==review||acknowledged.version!==SUBSCRIPTION_TERMS_VERSION||acknowledged.session!==this.connection.client.sessionKey()
      ||!sameReviewedOffer(acknowledged.offer,selected))throw new PurchasePreflightError('PURCHASE_TERMS_REQUIRED');
    this.#billingView=await this.#billing.purchase(selected);this.#assert();await this.connection.connect();
  });}
  /** A retry of the SAME durable audio/job may resolve an already charged receipt
   * at zero remaining. The server still rejects a new job or mismatching input. */
  async #waitForStatus(){
    const pending=this.#pending;if(pending&&['connect','refresh','resume','operations'].includes(pending.kind)){try{await pending.work;}catch(error){if(pending.kind!=='operations')throw error;}}
    this.#assert();
  }
  async startMockExamTicket(sessionId:string,mode:'half'|'full'){
    this.#assert();
    if(!this.#purchase||this.connection.snapshot().phase!=='ready')throw Error('BILLING_UNAVAILABLE');
    const res=await this.connection.client.startMockExamTicket(sessionId,mode);
    if(res.entitlements){
      this.#entitlements=res.entitlements;
      if(this.#creditView?.status){
        this.#creditView={...this.#creditView,status:{...this.#creditView.status,entitlements:res.entitlements}};
      }
      this.#update();
    }
    return res;
  }
  async cancelMockExamTicket(sessionId:string){
    this.#assert();
    if(!this.#purchase||this.connection.snapshot().phase!=='ready')throw Error('BILLING_UNAVAILABLE');
    const res=await this.connection.client.cancelMockExamTicket(sessionId);
    if(res.entitlements){
      this.#entitlements=res.entitlements;
      if(this.#creditView?.status){
        this.#creditView={...this.#creditView,status:{...this.#creditView.status,entitlements:res.entitlements}};
      }
      this.#update();
    }
    return res;
  }
  async #answerPreflight(replay:boolean,reuseRecent=false,mockExam=false){
    if(!this.#ai)throw new GatewayError('SERVICE_NOT_READY');
    const cached=this.connection.snapshot(),now=(this.config.endpoint.now??Date.now)();
    // This is only a display/preflight shortcut. Every actual dispatch still
    // validates auth, consent and the durable allowance on the server.
    if(!reuseRecent||this.#lastStatusAt===null||now<this.#lastStatusAt||now-this.#lastStatusAt>=60000||!this.connection.client.sessionKey()
      ||cached.phase!=='ready'||!cached.allowance||(!mockExam&&cached.allowance.exhausted)||cached.allowance.renewsAtMs<=now)await this.connection.refresh();
    this.#assert();
    const view=this.connection.snapshot();if(view.phase!=='ready'||!view.allowance)throw new GatewayError('SERVICE_NOT_READY');
    if(!mockExam&&view.allowance.exhausted&&!replay)throw new GatewayError('ACCOUNT_ALLOWANCE_EXHAUSTED');
  }
  async beforeAnswer(replay=false){await this.#waitForStatus();return this.#run(replay?'answer-replay':'answer-new',()=>this.#answerPreflight(replay));}
  /** Hold the same account operation through dispatch and final balance read.
   * A foreground refresh cannot consume the server's single request slot or
   * replace a session while its feedback is running. Durable job IDs still
   * own charging/replay on the server. Never retry the AI action here. */
  async runAnswer<T>(replay:boolean,action:()=>Promise<T>,mockExam=false):Promise<T>{
    await this.#waitForStatus();this.#assert();if(this.#pending)throw Error('ACCOUNT_OPERATION_BUSY');
    let result!:T,failure:unknown,failed=false;
    await this.#run('feedback',async()=>{
      await this.#answerPreflight(replay,true,mockExam);
      try{result=await action();}catch(error){failed=true;failure=error;}
      finally{try{this.#assert();await this.connection.refresh();}catch{/* A saved result survives an uncertain balance read. */}}
    });
    this.#assert();if(failed)throw failure;return result;
  }
  dispose(){
    if(this.#closed)return;this.cancelPurchaseReview();this.#closed=true;this.#removeBilling?.();this.#billing?.clearAccount();this.#credit?.clearAccount();this.#entitlements=null;this.#entitlementsWork=null;this.#removeConnection?.();this.#removeVault?.();this.connection.dispose();
    this.#state={...this.#state,phase:'closed',service:null,allowance:null,billing:null,creditBilling:null,entitlements:null,busy:false,operation:null,error:false,aiReady:false,billingReady:false,purchaseReady:false,seller:null};
    this.#listeners.forEach(fn=>fn());this.#listeners.clear();
  }
}

/** Only fixed UI copy is exposed. Tokens, provider errors and raw response bodies
 * are never retained in the view state. */
export function accountExperienceErrorCopy(error:unknown){
  const code=(error as {code?:string})?.code??(error instanceof Error?error.message:'');
  if(code==='PURCHASE_TERMS_REQUIRED')return '현재 가격과 구매 조건을 다시 확인해 주세요.';
  if(code==='SUBSCRIPTION_SALE_NOT_READY')return '유료 판매에 필요한 표시와 거래기록 준비를 확인 중이에요.';
  if(code==='GUARDIAN_PURCHASE_APPROVAL_REQUIRED')return '새 결제는 보호자 결제 동의 절차를 준비 중이에요.';
  if(code==='ACCOUNT_AGE_REQUIRED')return '연령대와 필요한 보호자 허락 여부를 확인해 주세요.';
  if(code==='PURCHASE_CANCELED')return '결제를 취소했어요.';
  if(code==='PURCHASE_ACCOUNT_MISMATCH')return '이 횟수권을 구매한 매일 오픽 계정으로 로그인해 주세요.';
  if(code==='OFFER_UNAVAILABLE')return '가격이 변경되었거나 이용할 수 없는 요금제예요. 다시 확인해 주세요.';
  if(code==='PURCHASE_RESTORE_REQUIRED')return '구매 복원으로 결제 상태를 확인해 주세요.';
  if(code==='ACCOUNT_ALLOWANCE_EXHAUSTED')return '이번 AI 이용 횟수를 모두 사용했어요. 내 정보에서 무료 횟수 갱신이나 횟수권을 확인해 주세요.';
  if(code==='RATE_LIMITED')return '잠시 후 다시 확인해 주세요.';
  if(code==='CONCURRENCY_LIMIT')return '진행 중인 요청이 끝나면 다시 확인해 주세요.';
  return '계정 서비스를 확인하지 못했어요. 다시 확인해 주세요.';
}
