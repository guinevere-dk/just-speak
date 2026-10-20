import {AccountAgeDeclaration,eligibleAgeDeclaration} from '../config/accountAge';
import {AccountCommerceClient} from './accountCommerceClient';
import {bindAccountGateway} from './gatewaySession';
import type {VaultSession} from './localVaultCoordinator';
import type {AuthenticatedAccount} from './authProvider';
import type {ServerAccountClientDependencies} from './serverAccountClient';
import type {AccountServiceView} from '../config/accountService';
import type {AllowanceView} from '../commerce/billing/allowancePolicy';
export type AccountServerState={phase:'idle'|'connecting'|'consent'|'ready'|'error'|'closed';service:AccountServiceView|null;allowance:AllowanceView|null};
/** Server connection is independent of store checkout. The caller must supply
 * an approved origin and THAT origin's install-proof provider. No fallback to
 * the production gateway or its persistent installation credential exists.
 */
export class AccountServerConnection {
  readonly client:AccountCommerceClient;
  #state:AccountServerState={phase:'idle',service:null,allowance:null};
  #listeners=new Set<()=>void>();#closed=false;#pending:Promise<void>|null=null;#unbind:(()=>void)|undefined;#remove:()=>void;
  readonly #connectionOnly:boolean;
  constructor(private readonly vault:VaultSession,identity:AuthenticatedAccount,deps:ServerAccountClientDependencies&{readonly connectionOnly?:boolean}){
    if(identity.emailVerified!==true)throw Error('AUTH_EMAIL_UNVERIFIED');
    this.#connectionOnly=deps.connectionOnly===true;
    this.client=new AccountCommerceClient(vault,identity,deps);this.#remove=vault.onInvalidate(()=>this.dispose());
  }
  snapshot=()=>this.#state;
  subscribe=(listener:()=>void)=>{this.#listeners.add(listener);return()=>{this.#listeners.delete(listener);};};
  #assert(){this.vault.assertActive();if(this.#closed)throw Error('ACCOUNT_CONNECTION_CLOSED');}
  #publish(state:AccountServerState){this.#assert();this.#state=state;this.#listeners.forEach(listener=>listener());}
  #operate(action:()=>Promise<void>,preserveReady=false){
    this.#assert();if(this.#pending)return this.#pending;
    if(!preserveReady||this.#state.phase!=='ready')this.#publish({phase:'connecting',service:null,allowance:null});
    const pending=action().catch(error=>{if(!this.#closed){this.#unbind?.();this.#unbind=undefined;this.#publish({phase:'error',service:null,allowance:null});}throw error;}).finally(()=>{if(this.#pending===pending)this.#pending=null;});
    this.#pending=pending;return pending;
  }
  async #load(verifiedService?:AccountServiceView){
    if(!this.client.sessionKey())await this.client.connect();this.#assert();
    const service=verifiedService??await this.client.serviceStatus();this.#assert();
    if(!service.accepted){this.#unbind?.();this.#unbind=undefined;this.#publish({phase:'consent',service,allowance:null});return;}
    const allowance=await this.client.allowance();this.#assert();
    // Free connection canary may inspect consent/allowance but must never
    // authorize an AI transport or audio upload from the learning UI.
    const previous=this.#unbind;this.#unbind=this.#connectionOnly?undefined:bindAccountGateway(this.vault,this.client);previous?.();this.#publish({phase:'ready',service,allowance});
  }
  // An explicit retry after a failed read must replace the rejected session.
  // Reusing a locally unexpired bearer repeats a revoked/stale server session.
  // No automatic retry, consent replay or allowance grant occurs here.
  connect(){return this.#state.phase==='error'?this.retry():this.#operate(()=>this.#load());}
  /** Preserve the last verified display while reading; a failure still revokes the binding. */
  refresh(){return this.#state.phase==='error'?this.retry():this.#operate(()=>this.#load(),true);}
  retry(){return this.#operate(async()=>{this.#unbind?.();this.#unbind=undefined;await this.client.connect();this.#assert();await this.#load();});}
  accept(version:number,age?:AccountAgeDeclaration){
    if(this.#state.phase!=='consent'||this.#state.service?.version!==version)return Promise.reject(Error('ACCOUNT_SERVICE_VERSION_CHANGED'));
    if(!eligibleAgeDeclaration(age))return Promise.reject(Error('ACCOUNT_AGE_REQUIRED'));
    const declaration={...age};
    return this.#operate(async()=>{
      try{await this.client.acceptService(version,declaration);this.#assert();await this.#load();}
      catch(error){
        this.#assert();
        // The POST may have committed before its response (or the next read)
        // failed. Read once through the same authenticated client; never replay
        // consent or infer acceptance from a local flag.
        const service=await this.client.serviceStatus();this.#assert();
        if(!service.accepted||service.version!==version||service.ageDeclaration?.band!==declaration.band||service.ageDeclaration?.guardianPermission!==declaration.guardianPermission)throw error;
        await this.#load(service);
      }
    });
  }
  updateAge(age:AccountAgeDeclaration){
    const previous=this.#state.service;if(this.#state.phase!=='ready'||!previous?.accepted||!previous.ageDeclaration||!eligibleAgeDeclaration(age))return Promise.reject(Error('ACCOUNT_AGE_REQUIRED'));
    const captured={...age};return this.#operate(async()=>{
      let service:AccountServiceView;
      try{service=await this.client.updateAge(previous.version,previous.ageDeclaration!.recordedAtMs,captured);}
      catch(error){this.#assert();const status=await this.client.serviceStatus();if(!status.accepted||status.ageDeclaration?.band!==captured.band||status.ageDeclaration.guardianPermission!==captured.guardianPermission)throw error;service=status;}
      this.#assert();await this.#load(service);
    });
  }
  dispose(){if(this.#closed)return;this.#closed=true;this.#unbind?.();this.#unbind=undefined;this.client.dispose();this.#remove?.();
    this.#state={phase:'closed',service:null,allowance:null};this.#listeners.forEach(listener=>listener());this.#listeners.clear();}
}
