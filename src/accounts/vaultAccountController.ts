import type { AuthProvider, AuthenticatedAccount } from './authProvider';
import {AccountAuthError} from './authProvider';
import type { LocalVaultRegistry } from './localVaultRegistry';
import { LocalVaultCoordinator, VaultSession } from './localVaultCoordinator';
import { activateGatewaySession } from './gatewaySession';
import {AccountAgeDeclaration,eligibleAgeDeclaration} from '../config/accountAge';
import type {AccountOnboardingStore} from './accountOnboarding';
import type {AccountServiceView} from '../config/accountService';
export type AccountViewState = {
  phase:'loading'|'ready'|'verification'|'error'; session:VaultSession|null;
  account:AuthenticatedAccount|null; configured:boolean; generation:number;
  authError?:string;verificationMailStatus?:'sent'|'failed';
};
/** One owner of provider identity and local sessions. Learning screens unmount
 * BEFORE sign-out/token refresh/claim awaits; no subscription or data deletion.
 */
export class VaultAccountController {
  #registry:LocalVaultRegistry;
  #coordinator:LocalVaultCoordinator;
  #auth:AuthProvider;
  #cleanup:()=>Promise<void>;
  #state:AccountViewState={phase:'loading',session:null,account:null,configured:false,generation:0};
  #listeners=new Set<()=>void>();
  #tail:Promise<void>=Promise.resolve();
  #busy=0;
  #authMutation:'signIn'|'signOut'|null=null;
  #pendingIdentity:AuthenticatedAccount|null=null;
  #disposed=false;
  #removeAuth:()=>void;
  constructor(registry:LocalVaultRegistry,coordinator:LocalVaultCoordinator,auth:AuthProvider,cleanup:()=>Promise<void>=async()=>{},private readonly options:{separateNewAccounts?:boolean;authorizedGoogleOnly?:boolean;onboarding?:AccountOnboardingStore}={}) {
    this.#registry=registry;this.#coordinator=coordinator;this.#auth=auth;this.#cleanup=cleanup;
    this.#removeAuth=auth.onAuthChanged(account=>{
      if(this.#disposed)return;
      if(this.#authMutation==='signOut'&&account===null)return;
      if(this.#authMutation==='signIn'&&this.#state.session===null&&account!==null&&
        (!this.#pendingIdentity||(account.issuer===this.#pendingIdentity.issuer&&account.subject===this.#pendingIdentity.subject)))return;
      const current=this.#state.account;
      if(account?.issuer===current?.issuer&&account?.subject===current?.subject&&
        (this.#authMutation!=='signIn'||!this.#pendingIdentity))return;
      // Unsolicited identity changes invalidate immediately, including during
      // registry awaits. Expected mutation results are revalidated before publish.
      void this.restore().catch(()=>{});
    });
  }
  snapshot=()=>this.#state;
  subscribe=(listener:()=>void)=>{this.#listeners.add(listener);return()=>{this.#listeners.delete(listener);};};
  #publish(state:AccountViewState) {if(this.#disposed)return;this.#state=state;for(const listener of this.#listeners)listener();}
  #invalidate() {
    this.#state.session?.invalidate();activateGatewaySession(null);
    const generation=this.#state.generation+1;
    this.#publish({...this.#state,phase:'loading',session:null,generation,authError:undefined});return generation;
  }
  #operate(action:(generation:number)=>Promise<void>,recoverAuth=true) {
    if(this.#disposed)return Promise.reject(Error('VAULT_CONTROLLER_DISPOSED'));
    const generation=this.#invalidate();this.#busy++;
    const pending=this.#tail.then(async()=>{
      try {await this.#cleanup();this.#assert(generation);await action(generation);}
      catch(error){
        try{this.#coordinator.current.invalidate();}catch{/* No session was minted. */}
        if(generation===this.#state.generation&&!this.#disposed){
          this.#publish({...this.#state,phase:'error',session:null,authError:error instanceof AccountAuthError?error.code:undefined});
          if(recoverAuth&&error instanceof AccountAuthError&&error.code!=='AUTH_SESSION_STALE'&&error.code!=='AUTH_NETWORK_ERROR'){
            try{const configured=await this.#auth.configured();const current=configured?await this.#auth.current():null;await this.#resolve(generation,current,configured,false);this.#publish({...this.#state,authError:error.code});}catch{/* Failed recovery exposes no vault. */}
          }
        }
        throw error;
      }
      finally {this.#busy--;}
    });
    this.#tail=pending.catch(()=>{});return pending;
  }
  #assert(generation:number) {if(this.#disposed||generation!==this.#state.generation)throw Error('VAULT_SESSION_STALE');}
  #ready(generation:number,session:VaultSession,account:AuthenticatedAccount|null,configured:boolean) {
    try{this.#assert(generation);}catch(error){session.invalidate();throw error;}activateGatewaySession(session);
    this.#publish({phase:'ready',session,account,configured,generation});
  }
  async #verify(generation:number,account:AuthenticatedAccount,identityOnly=false) {
    const current=await (identityOnly&&this.#auth.currentIdentity?this.#auth.currentIdentity():this.#auth.current());this.#assert(generation);
    if(current?.issuer!==account.issuer||current?.subject!==account.subject||(account.emailVerified===true&&current.emailVerified!==true))throw Error('AUTH_SESSION_STALE');
  }
  async #resolve(generation:number,account:AuthenticatedAccount|null,configured:boolean,allowEstablish=true,alreadyVerified=false) {
    this.#assert(generation);
    if(!account){const guest=await this.#coordinator.guest();this.#ready(generation,guest,null,configured);return;}
    if(account.emailVerified!==true){this.#publish({phase:'verification',session:null,account,configured,generation});return;}
    if(!allowEstablish&&!await this.#registry.account(account))throw Error('AUTH_SESSION_STALE');
    // One fresh provider verification precedes local ownership work. Across
    // storage awaits, SDK identity + generation fence the same account; do not
    // force another network token refresh for each local identity check.
    await this.#verify(generation,account,alreadyVerified);
    let session:VaultSession;
    if(this.options.separateNewAccounts){
      const existing=await this.#registry.account(account);this.#assert(generation);
      const guest=!existing?await this.#registry.guest():null;this.#assert(generation);
      const count=guest?await this.#registry.guestRecordCount():0;this.#assert(generation);
      session=await this.#coordinator.login(account,guest?{kind:'separate',expectedGuestProfileId:guest.profileId,expectedRevision:guest.revision,expectedRecordCount:count}:undefined,()=>this.#assert(generation));
    }else session=await this.#coordinator.loginAutomatically(account,()=>this.#assert(generation));
    await this.#verify(generation,account,true);this.#ready(generation,session,account,configured);

  }
  restore() {return this.#operate(async generation=>{
    const configured=await this.#auth.configured();this.#assert(generation);
    let account:AuthenticatedAccount|null=null;
    if(configured)try{account=await this.#auth.current();}catch(error){
      // Cached identity is display-only on the retry page. It never opens a vault.
      const cached=await this.#auth.currentIdentity?.().catch(()=>null)??null;
      this.#assert(generation);this.#publish({...this.#state,account:cached,configured});throw error;
    }
    this.#assert(generation);this.#publish({...this.#state,account,configured});
    await this.#resolve(generation,account,configured,true,true);
  },false);}
  signInEmail(email:string,password:string) {return this.#operate(async generation=>{
    if(!await this.#auth.configured())throw Error('AUTH_NOT_CONFIGURED');
    this.#authMutation='signIn';this.#pendingIdentity=null;try{const account=await this.#auth.signInEmail(email,password);this.#pendingIdentity=account;this.#assert(generation);await this.#resolve(generation,account,true);}finally{this.#authMutation=null;this.#pendingIdentity=null;}
  });}
  signInGoogle() {return this.#operate(async generation=>{
    if(!await this.#auth.configured())throw Error('AUTH_NOT_CONFIGURED');
    this.#authMutation='signIn';this.#pendingIdentity=null;try{if(this.options.authorizedGoogleOnly&&!this.#auth.signInGoogleAuthorized)throw new AccountAuthError('AUTH_GOOGLE_NOT_CONFIGURED');const account=await (this.options.authorizedGoogleOnly?this.#auth.signInGoogleAuthorized!():this.#auth.signInGoogle());this.#pendingIdentity=account;this.#assert(generation);await this.#resolve(generation,account,true);}finally{this.#authMutation=null;this.#pendingIdentity=null;}
  });}
  signInApple() {return this.#operate(async generation=>{
    if(!await this.#auth.configured())throw Error('AUTH_NOT_CONFIGURED');
    if(!this.#auth.signInApple)throw new AccountAuthError('AUTH_APPLE_NOT_CONFIGURED');
    this.#authMutation='signIn';this.#pendingIdentity=null;try{const account=await this.#auth.signInApple();this.#pendingIdentity=account;this.#assert(generation);await this.#resolve(generation,account,true);}finally{this.#authMutation=null;this.#pendingIdentity=null;}
  });}
  async reauthenticateApple():Promise<string> {
    if(!await this.#auth.configured())throw Error('AUTH_NOT_CONFIGURED');
    if(!this.#auth.reauthenticateApple)throw new AccountAuthError('AUTH_APPLE_NOT_CONFIGURED');
    const before=this.#state.account;
    if(!before)throw new AccountAuthError('AUTH_REQUIRED');
    const result=await this.#auth.reauthenticateApple();
    if(result.account.issuer!==before.issuer||result.account.subject!==before.subject)throw new AccountAuthError('AUTH_SESSION_STALE');
    return result.authorizationCode;
  }
  signUpEmail(email:string,password:string,sendVerification=false,age?:AccountAgeDeclaration){
    if((this.options.onboarding||age!==undefined)&&!eligibleAgeDeclaration(age))return Promise.reject(Error('ACCOUNT_AGE_REQUIRED'));
    const captured=age?{...age}:undefined;
    return this.#operate(async generation=>{
    this.#authMutation='signIn';this.#pendingIdentity=null;try{
      const account=await this.#auth.signUpEmail(email,password);this.#pendingIdentity=account;this.#assert(generation);
      if(captured&&this.options.onboarding){await this.#verify(generation,account);await this.options.onboarding.stage(account,captured);this.#assert(generation);}
      let verificationMailStatus:'sent'|'failed'|undefined;
      if(sendVerification&&account.emailVerified!==true){
        await this.#verify(generation,account);
        try{await this.#auth.sendEmailVerification();verificationMailStatus='sent';}catch{verificationMailStatus='failed';}
        await this.#verify(generation,account);
      }
      await this.#resolve(generation,account,true);this.#assert(generation);
      if(verificationMailStatus)this.#publish({...this.#state,verificationMailStatus});
    }finally{this.#authMutation=null;this.#pendingIdentity=null;}
  });}
  async onboardingRecord(){const state=this.#state;if(!state.account)return {draft:null,confirmed:null};const record=await this.options.onboarding?.load(state.account)??{draft:null,confirmed:null};this.#assert(state.generation);return record;}
  async beginOnboarding(id:string){const state=this.#state;if(!state.account||!this.options.onboarding)throw Error('AUTH_REQUIRED');await this.#verify(state.generation,state.account);const draft=await this.options.onboarding.begin(state.account,id);this.#assert(state.generation);return draft;}
  async rememberOnboarding(service:AccountServiceView){const state=this.#state;if(!state.account||!this.options.onboarding)return;await this.#verify(state.generation,state.account);await this.options.onboarding.remember(state.account,service);this.#assert(state.generation);}
  async sendEmailVerification(){await this.#authAction(()=>this.#auth.sendEmailVerification());if(this.#state.phase==='verification')this.#publish({...this.#state,verificationMailStatus:'sent'});}
  sendPasswordResetEmail(email:string){return this.#auth.sendPasswordResetEmail(email);}
  reloadVerification(){return this.#operate(async generation=>{
    const account=await this.#auth.reloadCurrent();this.#assert(generation);await this.#resolve(generation,account,await this.#auth.configured());
  });}
  reauthenticateEmail(password:string){return this.#operate(async generation=>{
    const account=await this.#auth.reauthenticateEmail(password);this.#assert(generation);await this.#resolve(generation,account,true);
  });}
  linkGoogle(){return this.#operate(async generation=>{
    const before=this.#state.account;if(!before||!before.emailVerified)throw new AccountAuthError('AUTH_EMAIL_UNVERIFIED');
    this.#authMutation='signIn';this.#pendingIdentity=before;try{const account=await this.#auth.linkGoogle();this.#pendingIdentity=account;this.#assert(generation);if(account.issuer!==before.issuer||account.subject!==before.subject){await this.#auth.signOut();throw new AccountAuthError('AUTH_ACCOUNT_CONFLICT');}await this.#resolve(generation,account,true);}finally{this.#authMutation=null;this.#pendingIdentity=null;}
  });}
  async #authAction(action:()=>Promise<void>){const state=this.#state;if(!state.account)throw Error('AUTH_REQUIRED');await this.#verify(state.generation,state.account);await action();await this.#verify(state.generation,state.account);}
  logout() {return this.#operate(async generation=>{
    // SDK sign-out failures cannot retain A's UI or cause fallback to A data.
    // A failure remains an explicit retry gate; it is never reported as logout success.
    let failure:unknown;this.#authMutation='signOut';try{if(await this.#auth.configured())await this.#auth.signOut();}catch(error){failure=error;}finally{this.#authMutation=null;}
    this.#assert(generation);const session=await this.#coordinator.logout();
    this.#ready(generation,session,null,await this.#auth.configured());if(failure)throw failure;
  });}
  async getIdToken(forceRefresh=false):Promise<string> {
    const state=this.#state,session=state.session;session?.assertActive();
    if(state.phase!=='ready'||!session||!state.account)throw Error('AUTH_REQUIRED');
    if(state.account.emailVerified!==true)throw Error('AUTH_EMAIL_UNVERIFIED');
    return session.request(async()=>{
      const identity=()=>this.#auth.currentIdentity?this.#auth.currentIdentity():this.#auth.current();
      const current=await identity();session.assertActive();
      if(current?.issuer!==state.account!.issuer||current?.subject!==state.account!.subject)throw Error('AUTH_SESSION_STALE');
      const token=await this.#auth.getIdToken(forceRefresh);session.assertActive();const after=await identity();session.assertActive();if(after?.issuer!==state.account!.issuer||after?.subject!==state.account!.subject)throw Error('AUTH_SESSION_STALE');return token;
    });
  }
  dispose() {this.#disposed=true;this.#state.session?.invalidate();activateGatewaySession(null);this.#removeAuth();this.#listeners.clear();void this.#cleanup().catch(()=>{});}
}
