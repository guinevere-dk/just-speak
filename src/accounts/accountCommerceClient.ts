import type { VaultSession } from './localVaultCoordinator';
import type { AuthenticatedAccount } from './authProvider';
import { ServerAccountClient, ServerAccountClientDependencies } from './serverAccountClient';
import type { BillingAccountClient } from '../commerce/billing/subscriptionClient';
import type { AllowanceView } from '../commerce/billing/allowancePolicy';
import {ACCOUNT_SERVICE_VERSION,AccountServiceView} from '../config/accountService';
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
  constructor(private readonly vault:VaultSession,identity:AuthenticatedAccount,private readonly deps:ServerAccountClientDependencies){
    this.auth=new ServerAccountClient(vault,identity,deps);this.fetcher=deps.fetch??fetch;this.origin=new URL(deps.baseUrl).origin;
    this.removeInvalidation=vault.onInvalidate(()=>{this.ready=false;this.sessionId=null;});
  }
  async connect(){this.ready=false;this.sessionId=null;const p=await this.auth.exchange();this.vault.assertActive();this.sessionId=p.account.session.sessionId;this.expiresAtMs=p.account.session.expiresAtMs;this.ready=true;}
  sessionKey(){try{this.vault.assertActive();return this.ready&&this.expiresAtMs>(this.deps.now??Date.now)()?this.sessionId:null;}catch{return null;}}
  gatewayOrigin(){return this.origin;}
  async gatewayHeaders(){if(!this.sessionKey())throw Error('ACCOUNT_REQUIRED');return this.auth.headers();}
  async request<T>(path:'/api/v1/billing/status'|'/api/v1/billing/verify',body?:{purchaseToken:string}):Promise<T>{return this.json(path,body);}
  private serviceView(raw:AccountServiceView):AccountServiceView{
    if(!raw||raw.version!==ACCOUNT_SERVICE_VERSION||typeof raw.accepted!=='boolean'||raw.researchRequired!==false
      ||(raw.accepted?(!Number.isSafeInteger(raw.acceptedAtMs)||raw.acceptedAtMs!<0||raw.acceptedAtMs!>(this.deps.now??Date.now)()):raw.acceptedAtMs!==null))throw Error('BILLING_UNAVAILABLE');
    return {version:raw.version,accepted:raw.accepted,acceptedAtMs:raw.acceptedAtMs,researchRequired:false};
  }
  async serviceStatus(){return this.serviceView(await this.json<AccountServiceView>('/api/v1/account/service/status'));}
  async acceptService(version:number){if(version!==ACCOUNT_SERVICE_VERSION)throw Error('ACCOUNT_SERVICE_VERSION_CHANGED');return this.serviceView(await this.json<AccountServiceView>('/api/v1/account/service/consent',{terms_version:version,accepted:true}));}
  async allowance():Promise<AllowanceView>{
    const raw=await this.json<AllowanceView>('/api/v1/billing/allowance');
    if(!raw||!['free','paid'].includes(raw.plan)||raw.total!==(raw.plan==='free'?3:33)||!Number.isSafeInteger(raw.remaining)||raw.remaining<0||raw.remaining>raw.total
      ||!Number.isSafeInteger(raw.renewsAtMs)||raw.renewsAtMs<=(this.deps.now??Date.now)()||raw.exhausted!==(raw.remaining===0))throw Error('BILLING_UNAVAILABLE');
    return {plan:raw.plan,total:raw.total,remaining:raw.remaining,renewsAtMs:raw.renewsAtMs,exhausted:raw.exhausted};
  }
  private async json<T>(path:string,body?:unknown):Promise<T>{
    const session=this.sessionKey();if(!session)throw Error('ACCOUNT_REQUIRED');
    return this.vault.request(async signal=>{
      const controller=new AbortController(),cancel=()=>controller.abort();signal.addEventListener('abort',cancel,{once:true});
      const stopped=new Promise<never>((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('BILLING_UNAVAILABLE')),{once:true}));
      const timer=setTimeout(cancel,this.deps.requestTimeoutMs??15000);
      try {return await Promise.race([stopped,(async()=>{
        const headers=await this.auth.headers();this.vault.assertActive();if(session!==this.sessionKey())throw Error('ACCOUNT_CHANGED');
        if(controller.signal.aborted)throw Error('BILLING_UNAVAILABLE');
        const response=await this.fetcher(this.origin+path,{method:body?'POST':'GET',signal:controller.signal,redirect:'error',
          headers:{...headers,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
        const text=await response.text();this.vault.assertActive();if(session!==this.sessionKey()||text.length>16384||!response.ok)throw Error('BILLING_UNAVAILABLE');
        try{return JSON.parse(text);}catch{throw Error('BILLING_UNAVAILABLE');}
      })()]);}finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
    });
  }
  dispose(){this.ready=false;this.sessionId=null;this.removeInvalidation();this.auth.dispose();}
}
