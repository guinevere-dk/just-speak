import {captureSubscriptionReceipts} from '../config/subscriptionReceipts';
import {ADMIN_MONITOR_ACCESS,ADMIN_MONITOR_STATUS,ADMIN_MONITOR_STATUS_V2,ADMIN_BUDGET_POLICY,ADMIN_AI_CONTROL,ADMIN_BUDGET_TRIAL,captureAdminMonitor,captureAdminMonitorV2,captureAdminBudgetChange,AdminBudgetPolicyChange,AdminAiControlChange,AdminBudgetTrialChange,AdminOperationsError} from '../config/adminMonitor';
import {AI_REPORT_PATH,AiReportRequest,AiReportReceipt,captureAiReport,validAiReportReceipt} from '../config/aiSafety';
import {eligibleAgeDeclaration,validAgeReceipt,AccountAgeDeclaration} from '../config/accountAge';
import type { VaultSession } from './localVaultCoordinator';
import type { AuthenticatedAccount } from './authProvider';
import { ServerAccountClient, ServerAccountClientDependencies } from './serverAccountClient';
import type { BillingAccountClient } from '../commerce/billing/subscriptionClient';
import type { AllowanceView } from '../commerce/billing/allowancePolicy';
import {ACCOUNT_SERVICE_VERSION,AccountServiceView} from '../config/accountService';
import type {AccountDeletionReceipt} from '../config/accountDeletion';
import {GatewayError,isGatewayErrorCode} from '../ai/contracts/gatewayError';
/** Account and install credentials remain in memory and are captured to one vault epoch.
 * A client response displays status only; the server owns all grants/AI admission. */
export class AccountCommerceClient implements BillingAccountClient {
  private readonly auth:ServerAccountClient;
  private ready=false;
  private sessionId:string|null=null;
  private expiresAtMs=0;
  private readonly fetcher:typeof fetch;
  private readonly removeInvalidation:()=>void;
  private readonly origin:string;
  private lane:Promise<unknown>=Promise.resolve();private closed=false;
  private cooldownUntil=0;private cooldownCode:'RATE_LIMITED'|'CONCURRENCY_LIMIT'='RATE_LIMITED';
  constructor(private readonly vault:VaultSession,identity:AuthenticatedAccount,private readonly deps:ServerAccountClientDependencies){
    this.auth=new ServerAccountClient(vault,identity,deps);this.fetcher=deps.fetch??fetch;this.origin=new URL(deps.baseUrl).origin;
    this.removeInvalidation=vault.onInvalidate(()=>{this.ready=false;this.sessionId=null;});
  }
  private assert(){this.vault.assertActive();if(this.closed)throw Error('ACCOUNT_CHANGED');}
  private serial<T>(work:()=>Promise<T>):Promise<T>{
    this.assert();const result=this.lane.then(()=>{this.assert();if((this.deps.now??Date.now)()<this.cooldownUntil)throw new GatewayError(this.cooldownCode);return work();});
    this.lane=result.catch(()=>{});return result;
  }
  private cool(error:unknown,seconds?:number){
    if(error instanceof GatewayError&&(error.code==='RATE_LIMITED'||error.code==='CONCURRENCY_LIMIT')){
      this.cooldownCode=error.code;this.cooldownUntil=(this.deps.now??Date.now)()+1000*(seconds??(error.code==='RATE_LIMITED'?60:1));
    }
  }
  private async connectNow(){this.assert();this.ready=false;this.sessionId=null;try{const p=await this.auth.exchange();this.assert();this.sessionId=p.account.session.sessionId;this.expiresAtMs=p.account.session.expiresAtMs;this.ready=true;}catch(error){this.cool(error);throw error;}}
  connect(){return this.serial(()=>this.connectNow());}
  sessionKey(){try{this.vault.assertActive();return this.ready&&this.expiresAtMs>(this.deps.now??Date.now)()?this.sessionId:null;}catch{return null;}}
  gatewayOrigin(){return this.origin;}
  async gatewayHeaders(){if(!this.sessionKey())throw Error('ACCOUNT_REQUIRED');return this.auth.headers();}
  async request<T>(path:'/api/v1/billing/status'|'/api/v1/billing/verify',body?:{purchaseToken:string;platform?:'ios'},extraHeaders?:Record<string,string>):Promise<T>{return this.json(path,body,undefined,extraHeaders);}
  async startMockExamTicket(sessionId:string,mode:'half'|'full'){return this.json<{ok:boolean;reason?:string;sessionId?:string;mode?:'half'|'full';entitlements?:import('../commerce/billing/creditPacks').StoreEntitlements}>('/api/v1/mock-exam/ticket/start',{sessionId,mode});}
  async cancelMockExamTicket(sessionId:string){return this.json<{ok:boolean;refunded:boolean;entitlements?:import('../commerce/billing/creditPacks').StoreEntitlements}>('/api/v1/mock-exam/ticket/cancel',{sessionId});}
  private serviceView(raw:AccountServiceView):AccountServiceView{
    if(!raw||raw.version!==ACCOUNT_SERVICE_VERSION||typeof raw.accepted!=='boolean'||raw.researchRequired!==false
      ||(raw.accepted?(!Number.isSafeInteger(raw.acceptedAtMs)||raw.acceptedAtMs!<0||raw.acceptedAtMs!>(this.deps.now??Date.now)()):raw.acceptedAtMs!==null))throw Error('BILLING_UNAVAILABLE');
    if(raw.accepted&&!validAgeReceipt(raw.ageDeclaration,(this.deps.now??Date.now)()))throw Error('ACCOUNT_AGE_REQUIRED');
    return {version:raw.version,accepted:raw.accepted,acceptedAtMs:raw.acceptedAtMs,researchRequired:false,ageDeclaration:raw.accepted?{...raw.ageDeclaration!}:null};
  }
  async requestDeletion(appleAuthorizationCode?:string):Promise<AccountDeletionReceipt>{
    const body:{confirmed:true;appleAuthorizationCode?:string}=appleAuthorizationCode?{confirmed:true,appleAuthorizationCode}:{confirmed:true};
    const raw=await this.json<{request:AccountDeletionReceipt}>('/api/v1/account/deletion/request',body),r=raw?.request;
    if(!r||!/^adr_[a-f0-9-]{36}$/.test(r.requestId)||!['requested','processing','completed'].includes(r.status)||!Number.isSafeInteger(r.requestedAtMs)||r.requestedAtMs<0||r.requestedAtMs>(this.deps.now??Date.now)())throw Error('ACCOUNT_DELETION_STATUS_UNCONFIRMED');
    return {requestId:r.requestId,status:r.status,requestedAtMs:r.requestedAtMs};
  }
  async submitAiReport(request:AiReportRequest):Promise<AiReportReceipt>{const body=captureAiReport(request),r=await this.json<AiReportReceipt>(AI_REPORT_PATH,body);if(!validAiReportReceipt(r,body.requestId,(this.deps.now??Date.now)()))throw Error('AI_REPORT_UNCONFIRMED');return {requestId:r.requestId,receiptId:r.receiptId,status:r.status,receivedAtMs:r.receivedAtMs};}
  async subscriptionReceipts(){return captureSubscriptionReceipts(await this.json('/api/v1/billing/receipts'));}
  async operationsAccess(){const value=await this.json<{admin:boolean}>(ADMIN_MONITOR_ACCESS);if(typeof value?.admin!=='boolean')throw Error('OPERATIONS_RESPONSE_INVALID');return value.admin;}
  async operationsCapabilities(){const value=await this.json<{admin:boolean;budgetAdmin?:boolean}>(ADMIN_MONITOR_ACCESS);if(typeof value?.admin!=='boolean'||value.budgetAdmin!==undefined&&typeof value.budgetAdmin!=='boolean'||value.budgetAdmin===true&&!value.admin)throw Error('OPERATIONS_RESPONSE_INVALID');return {admin:value.admin,budgetAdmin:value.budgetAdmin===true};}
  async operationsStatus(){return captureAdminMonitor(await this.json(ADMIN_MONITOR_STATUS));}
  async operationsStatusV2(){return captureAdminMonitorV2(await this.json(ADMIN_MONITOR_STATUS_V2));}
  async operationsUpdatePolicy(change:Omit<AdminBudgetPolicyChange,'changeId'>){const requested={...change};return this.operationsChange(id=>captureAdminBudgetChange({...requested,changeId:id},'policy'),ADMIN_BUDGET_POLICY,'PATCH');}
  async operationsControl(change:Omit<AdminAiControlChange,'changeId'>){const requested={...change};return this.operationsChange(id=>captureAdminBudgetChange({...requested,changeId:id},'control'),ADMIN_AI_CONTROL,'POST');}
  async operationsTrial(change:Omit<AdminBudgetTrialChange,'changeId'>){const requested={...change};return this.operationsChange(id=>captureAdminBudgetChange({...requested,changeId:id},'trial'),ADMIN_BUDGET_TRIAL,'POST');}
  private operationsChange(build:(id:string)=>AdminBudgetPolicyChange|AdminAiControlChange|AdminBudgetTrialChange,path:string,method:'PATCH'|'POST'){
    this.assert();const session=this.sessionKey();if(!session)throw Error('ACCOUNT_REQUIRED');
    return this.serial(async()=>{
      // Android returns a Promise. Keep ID allocation in the same command lane,
      // and never transfer a delayed confirmation into a renewed session.
      if(session!==this.sessionKey())throw Error('ACCOUNT_CHANGED');
      const id=await this.deps.newRequestId();this.assert();
      if(session!==this.sessionKey())throw Error('ACCOUNT_CHANGED');
      return captureAdminMonitorV2(await this.jsonNow(path,build(id),method));
    });
  }
  async serviceStatus(){return this.serviceView(await this.json<AccountServiceView>('/api/v1/account/service/status'));}
  async updateAge(version:number,expectedRecordedAtMs:number,age:AccountAgeDeclaration){if(version!==ACCOUNT_SERVICE_VERSION||!Number.isSafeInteger(expectedRecordedAtMs)||expectedRecordedAtMs<0||!eligibleAgeDeclaration(age))throw Error('ACCOUNT_AGE_REQUIRED');return this.serviceView(await this.json<AccountServiceView>('/api/v1/account/service/age',{terms_version:version,expected_recorded_at_ms:expectedRecordedAtMs,confirmed:true,age_declaration:{...age}}));}
  async acceptService(version:number,age?:AccountAgeDeclaration){if(!eligibleAgeDeclaration(age))throw Error('ACCOUNT_AGE_REQUIRED');if(version!==ACCOUNT_SERVICE_VERSION)throw Error('ACCOUNT_SERVICE_VERSION_CHANGED');return this.serviceView(await this.json<AccountServiceView>('/api/v1/account/service/consent',{terms_version:version,accepted:true,age_declaration:{...age}}));}
  async allowance():Promise<AllowanceView>{
    const raw=await this.json<AllowanceView>('/api/v1/billing/allowance');
    if(raw?.model==='credit-packs'){
      const counts=[raw.total,raw.remaining,raw.freeRemaining,raw.purchasedRemaining,raw.reserved,raw.available,raw.refundDebt];
      if(!['free','paid'].includes(raw.plan)||!counts.every(n=>Number.isSafeInteger(n)&&n!>=0)||raw.total<3||raw.freeRemaining!>6||raw.remaining!==raw.freeRemaining!+raw.purchasedRemaining!||raw.remaining>raw.total||raw.available!>raw.remaining||raw.exhausted!==(raw.available===0)||!Number.isSafeInteger(raw.renewsAtMs)||raw.renewsAtMs<=(this.deps.now??Date.now)())throw Error('BILLING_UNAVAILABLE');
      return {model:'credit-packs',plan:raw.plan,total:raw.total,remaining:raw.remaining,renewsAtMs:raw.renewsAtMs,exhausted:raw.exhausted,freeRemaining:raw.freeRemaining,purchasedRemaining:raw.purchasedRemaining,reserved:raw.reserved,available:raw.available,refundDebt:raw.refundDebt};
    }
    if(!raw||!['free','paid'].includes(raw.plan)||raw.total!==(raw.plan==='free'?3:33)||!Number.isSafeInteger(raw.remaining)||raw.remaining<0||raw.remaining>raw.total
      ||!Number.isSafeInteger(raw.renewsAtMs)||raw.renewsAtMs<=(this.deps.now??Date.now)()||raw.exhausted!==(raw.remaining===0))throw Error('BILLING_UNAVAILABLE');
    return {plan:raw.plan,total:raw.total,remaining:raw.remaining,renewsAtMs:raw.renewsAtMs,exhausted:raw.exhausted};
  }
  private json<T>(path:string,body?:unknown,method?:'PATCH'|'POST',extraHeaders?:Record<string,string>):Promise<T>{
    return this.serial(async()=>{
      // Only a read can renew/retry automatically. Mutations retain their
      // original explicit admission and are never silently replayed.
      if(body===undefined&&!this.sessionKey())await this.connectNow();
      try{return await this.jsonNow<T>(path,body,method,extraHeaders);}catch(error){
        if(body!==undefined||!(error instanceof GatewayError)||!['AUTH_INVALID','AUTH_EXPIRED'].includes(error.code))throw error;
        await this.connectNow();return this.jsonNow<T>(path,undefined,undefined,extraHeaders);
      }
    });
  }
  private async jsonNow<T>(path:string,body?:unknown,method?:'PATCH'|'POST',extraHeaders?:Record<string,string>):Promise<T>{
    const session=this.sessionKey();if(!session)throw Error('ACCOUNT_REQUIRED');
    return this.vault.request(async signal=>{
      const controller=new AbortController(),cancel=()=>controller.abort();signal.addEventListener('abort',cancel,{once:true});
      const stopped=new Promise<never>((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('BILLING_UNAVAILABLE')),{once:true}));
      const timer=setTimeout(cancel,this.deps.requestTimeoutMs??15000);
      try {return await Promise.race([stopped,(async()=>{
        const headers=await this.auth.headers();this.vault.assertActive();if(session!==this.sessionKey())throw Error('ACCOUNT_CHANGED');
        if(controller.signal.aborted)throw Error('BILLING_UNAVAILABLE');
        const response=await this.fetcher(this.origin+path,{method:method??(body?'POST':'GET'),signal:controller.signal,redirect:'error',
          headers:{...headers,...extraHeaders,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
        const text=await response.text();this.assert();if(session!==this.sessionKey()||text.length>(path==='/api/v1/billing/receipts'?131072:path==='/api/v1/billing/status'?65536:16384))throw Error('BILLING_UNAVAILABLE');
        let data:any;try{data=JSON.parse(text);}catch{throw Error('BILLING_UNAVAILABLE');}
        if(!response.ok){
          if(path.startsWith('/api/v1/account/operations/')&&((data?.error_code==='OPERATIONS_REAUTH_REQUIRED'&&response.status===403)||(data?.error_code==='OPERATIONS_CONFLICT'&&response.status===409)||(data?.error_code==='OPERATIONS_UNAVAILABLE'&&response.status===503)))throw new AdminOperationsError(data.error_code);
          if(isGatewayErrorCode(data?.error_code)&&new GatewayError(data.error_code).status===response.status){
            const error=new GatewayError(data.error_code),retry=Number(response.headers.get('retry-after'));
            error.message='BILLING_UNAVAILABLE';this.cool(error,Number.isFinite(retry)&&retry>=1&&retry<=120?retry:undefined);throw error;
          }
          throw Error('BILLING_UNAVAILABLE');
        }
        return data;
      })()]);}finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
    });
  }
  dispose(){this.closed=true;this.ready=false;this.sessionId=null;this.removeInvalidation();this.auth.dispose();}
}
