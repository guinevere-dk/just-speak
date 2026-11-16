import type { AuthProvider, AuthenticatedAccount } from './authProvider';
import type { GuestConnectionDecision } from './contracts';
import type { LocalVaultRegistry } from './localVaultRegistry';
import { LocalVaultCoordinator, VaultSession } from './localVaultCoordinator';
import { activateGatewaySession } from './gatewaySession';
export type AccountViewState = {
  phase:'loading'|'ready'|'connection'|'error'; session:VaultSession|null;
  account:AuthenticatedAccount|null; configured:boolean; generation:number;
  connection:Omit<GuestConnectionDecision,'kind'>|null;
};
/** One owner of provider identity and local sessions. Learning screens unmount
 * BEFORE sign-out/token refresh/claim awaits; no subscription or data deletion.
 */
export class VaultAccountController {
  #registry:LocalVaultRegistry;
  #coordinator:LocalVaultCoordinator;
  #auth:AuthProvider;
  #cleanup:()=>Promise<void>;
  #state:AccountViewState={phase:'loading',session:null,account:null,configured:false,generation:0,connection:null};
  #listeners=new Set<()=>void>();
  #tail:Promise<void>=Promise.resolve();
  #busy=0;
  #authMutation:'signIn'|'signOut'|null=null;
  #disposed=false;
  #removeAuth:()=>void;
  constructor(registry:LocalVaultRegistry,coordinator:LocalVaultCoordinator,auth:AuthProvider,cleanup:()=>Promise<void>=async()=>{}) {
    this.#registry=registry;this.#coordinator=coordinator;this.#auth=auth;this.#cleanup=cleanup;
    this.#removeAuth=auth.onAuthChanged(account=>{
      if(this.#disposed)return;
      if(this.#authMutation==='signOut'&&account===null)return;
      if(this.#authMutation==='signIn'&&this.#state.session===null&&account!==null)return;
      const current=this.#state.account;
      if(account?.issuer===current?.issuer&&account?.subject===current?.subject)return;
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
    this.#publish({...this.#state,phase:'loading',session:null,generation,connection:null});return generation;
  }
  #operate(action:(generation:number)=>Promise<void>) {
    if(this.#disposed)return Promise.reject(Error('VAULT_CONTROLLER_DISPOSED'));
    const generation=this.#invalidate();this.#busy++;
    const pending=this.#tail.then(async()=>{
      try {await this.#cleanup();this.#assert(generation);await action(generation);}
      catch(error){try{this.#coordinator.current.invalidate();}catch{/* No session was minted. */}if(generation===this.#state.generation&&!this.#disposed)this.#publish({...this.#state,phase:'error',session:null});throw error;}
      finally {this.#busy--;}
    });
    this.#tail=pending.catch(()=>{});return pending;
  }
  #assert(generation:number) {if(this.#disposed||generation!==this.#state.generation)throw Error('VAULT_SESSION_STALE');}
  #ready(generation:number,session:VaultSession,account:AuthenticatedAccount|null,configured:boolean) {
    try{this.#assert(generation);}catch(error){session.invalidate();throw error;}activateGatewaySession(session);
    this.#publish({phase:'ready',session,account,configured,generation,connection:null});
  }
  async #verify(generation:number,account:AuthenticatedAccount) {
    const current=await this.#auth.current();this.#assert(generation);
    if(current?.issuer!==account.issuer||current?.subject!==account.subject)throw Error('AUTH_SESSION_STALE');
  }
  async #resolve(generation:number,account:AuthenticatedAccount|null,configured:boolean) {
    this.#assert(generation);
    if(!account){const guest=await this.#coordinator.guest();this.#ready(generation,guest,null,configured);return;}
    if(await this.#registry.account(account)){await this.#verify(generation,account);const session=await this.#coordinator.login(account);await this.#verify(generation,account);this.#ready(generation,session,account,configured);return;}
    const guest=await this.#registry.guest(),count=await this.#registry.guestRecordCount();await this.#verify(generation,account);
    const connection={expectedGuestProfileId:guest.profileId,expectedRevision:guest.revision,expectedRecordCount:count};
    if(count===0){const session=await this.#coordinator.login(account,{...connection,kind:'separate'});await this.#verify(generation,account);this.#ready(generation,session,account,configured);return;}
    this.#publish({phase:'connection',session:null,account,configured,generation,connection});
  }
  restore() {return this.#operate(async generation=>{
    const configured=await this.#auth.configured();this.#assert(generation);
    let account:AuthenticatedAccount|null=null;
    if(configured)try{account=await this.#auth.current();}catch{/* Unrestored identity cannot expose a claimed vault. */}
    await this.#resolve(generation,account,configured);
  });}
  signInEmail(email:string,password:string) {return this.#operate(async generation=>{
    if(!await this.#auth.configured())throw Error('AUTH_NOT_CONFIGURED');
    this.#authMutation='signIn';try{const account=await this.#auth.signInEmail(email,password);this.#assert(generation);await this.#resolve(generation,account,true);}finally{this.#authMutation=null;}
  });}
  signInGoogle() {return this.#operate(async generation=>{
    if(!await this.#auth.configured())throw Error('AUTH_NOT_CONFIGURED');
    this.#authMutation='signIn';try{const account=await this.#auth.signInGoogle();this.#assert(generation);await this.#resolve(generation,account,true);}finally{this.#authMutation=null;}
  });}
  connect(kind:GuestConnectionDecision['kind']) {
    const account=this.#state.account,connection=this.#state.connection;
    if(this.#state.phase!=='connection'||!account||!connection)return Promise.reject(Error('VAULT_EXPLICIT_DECISION_REQUIRED'));
    return this.#operate(async generation=>{
      const current=await this.#auth.current();this.#assert(generation);
      if(current?.issuer!==account.issuer||current?.subject!==account.subject)throw Error('VAULT_SESSION_STALE');
      const session=await this.#coordinator.login(account,{...connection,kind});await this.#verify(generation,account);this.#ready(generation,session,account,true);
    });
  }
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
    return session.request(async()=>{
      const current=await this.#auth.current();session.assertActive();
      if(current?.issuer!==state.account!.issuer||current?.subject!==state.account!.subject)throw Error('AUTH_SESSION_STALE');
      const token=await this.#auth.getIdToken(forceRefresh);session.assertActive();const after=await this.#auth.current();session.assertActive();if(after?.issuer!==state.account!.issuer||after?.subject!==state.account!.subject)throw Error('AUTH_SESSION_STALE');return token;
    });
  }
  dispose() {this.#disposed=true;this.#state.session?.invalidate();activateGatewaySession(null);this.#removeAuth();this.#listeners.clear();void this.#cleanup().catch(()=>{});}
}
