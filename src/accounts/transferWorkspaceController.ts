import type {AuthProvider,AuthenticatedAccount} from './authProvider';
import type {LocalVaultRegistry} from './localVaultRegistry';
import type {VaultSnapshot} from './contracts';
import {LocalVaultCoordinator,VaultSession} from './localVaultCoordinator';
import type {AccountViewState} from './vaultAccountController';
export type TransferMode='backup'|'restore';
export type TransferStorage={registry:LocalVaultRegistry;coordinator:LocalVaultCoordinator;close:()=>Promise<void>};
export type TransferDependencies={auth:()=>AuthProvider;storage:()=>Promise<TransferStorage>;observe:(changed:()=>void)=>Promise<()=>void>};
export type TransferWorkspaceState={step:'idle'|'authenticated'|'choice'|'ready'|'error';mode:TransferMode;account:AuthenticatedAccount|null;generation:number;busy:boolean;existing:boolean;guestCount:number;notes:number;references:number;error?:string};
/** Inert until explicit user actions. No restoration, gateway, billing, profile
 * auto-claim, timer, foreground refresh or plaintext/secret logging. */
export class TransferWorkspaceController {
  #state:TransferWorkspaceState;#listeners=new Set<()=>void>();#auth?:AuthProvider;#storage?:TransferStorage;#session:VaultSession|null=null;
  #guest?:VaultSnapshot;#stop?:()=>void;#closed=false;#locked=false;
  constructor(private readonly deps:TransferDependencies,mode:TransferMode){this.#state={step:'idle',mode,account:null,generation:0,busy:false,existing:false,guestCount:0,notes:0,references:0};}
  view=()=>this.#state;
  subscribe=(fn:()=>void)=>{this.#listeners.add(fn);return()=>{this.#listeners.delete(fn);};};
  snapshot=():AccountViewState=>({phase:this.#state.step==='ready'?'ready':'error',account:this.#state.account,session:this.#session,configured:!!this.#auth,generation:this.#state.generation});
  #publish(change:Partial<TransferWorkspaceState>){if(this.#closed)return;this.#state={...this.#state,...change};this.#listeners.forEach(fn=>fn());}
  #assert(g:number){if(this.#closed||g!==this.#state.generation)throw Error('VAULT_SESSION_STALE');}
  #revoke(){this.#session?.invalidate();this.#session=null;this.#guest=undefined;}
  #changed=()=>{this.#revoke();this.#publish({generation:this.#state.generation+1,step:'error',account:null,error:'AUTH_SESSION_STALE',notes:0,references:0});};
  async #work(action:(generation:number)=>Promise<void>){
    if(this.#closed||this.#locked)throw Error('TRANSFER_BUSY');this.#locked=true;const g=this.#state.generation+1;this.#publish({generation:g,busy:true,error:undefined});
    try{await action(g);this.#assert(g);}catch{this.#revoke();this.#stop?.();this.#stop=undefined;if(g===this.#state.generation)this.#publish({step:'error',error:'TRANSFER_PREPARATION_FAILED',notes:0,references:0});throw Error('TRANSFER_PREPARATION_FAILED');}
    finally{this.#locked=false;this.#publish({busy:false});}
  }
  async #verify(g:number){
    const selected=this.#state.account;if(!selected?.emailVerified||!this.#auth)throw Error('AUTH_REQUIRED');
    const current=await (this.#auth.currentIdentity?this.#auth.currentIdentity():this.#auth.current());this.#assert(g);
    if(!current?.emailVerified||current.issuer!==selected.issuer||current.subject!==selected.subject)throw Error('AUTH_SESSION_STALE');
  }
  authenticate(method:'email'|'current'|'google',consent:boolean,email='',password='',googleConsent=false){
    if(!consent) return Promise.reject(Error('TRANSFER_AUTH_CONSENT_REQUIRED'));
    if(method==='google'&&!googleConsent)return Promise.reject(Error('TRANSFER_GOOGLE_CONSENT_REQUIRED'));
    return this.#work(async g=>{
      this.#revoke();this.#publish({step:'idle',account:null,existing:false,guestCount:0,notes:0,references:0});
      this.#stop?.();this.#stop=undefined;this.#auth??=this.deps.auth();
      if(!await this.#auth.configured())throw Error('AUTH_NOT_CONFIGURED');this.#assert(g);
      if(method==='google'&&!this.#auth.signInGoogleAuthorized)throw Error('AUTH_GOOGLE_NOT_CONFIGURED');
      const account=await (method==='email'?this.#auth.signInEmail(email,password):method==='google'?this.#auth.signInGoogleAuthorized!():this.#auth.current());this.#assert(g);
      if(!account?.emailVerified)throw Error('AUTH_EMAIL_UNVERIFIED');
      if(method==='google'&&!account.providers?.includes('google.com'))throw Error('AUTH_FAILED');
      this.#publish({step:'authenticated',account});await this.#verify(g);
      const stop=await this.deps.observe(this.#changed);if(this.#closed||g!==this.#state.generation){stop();throw Error('VAULT_SESSION_STALE');}this.#stop=stop;
    });
  }
  prepareLocal(consent:boolean,expectedGeneration=this.#state.generation){
    if(!consent)return Promise.reject(Error('TRANSFER_LOCAL_CONSENT_REQUIRED'));
    if(expectedGeneration!==this.#state.generation||this.#state.step!=='authenticated')return Promise.reject(Error('TRANSFER_PREPARATION_STALE'));
    return this.#work(async g=>{
      await this.#verify(g);
      if(!this.#storage){const storage=await this.deps.storage();try{this.#assert(g);}catch{await storage.close();throw Error('VAULT_SESSION_STALE');}this.#storage=storage;}
      this.#assert(g);
      const account=this.#state.account!;const binding=await this.#storage.registry.account(account);this.#assert(g);
      this.#guest=await this.#storage.registry.guest();this.#assert(g);const count=await this.#storage.registry.guestRecordCount();this.#assert(g);
      await this.#verify(g);this.#publish({step:'choice',existing:!!binding,guestCount:count});
    });
  }
  async #counts(g:number){
    if(!this.#storage||!this.#session)throw Error('TRANSFER_PREPARATION_REQUIRED');
    const session=this.#session;
    const numbers=await this.#storage.registry.withBinding(session.snapshot,async db=>({
        notes:(await db.getFirstAsync<{n:number}>('SELECT COUNT(*) n FROM user_question_notes WHERE user_id=?',[session.snapshot.profileId]))!.n,
        references:(await db.getFirstAsync<{n:number}>(`SELECT COUNT(*) n FROM audio_assets WHERE id IN (
          SELECT i.audio_asset_id FROM initial_stories i JOIN user_question_notes n ON n.id=i.note_id WHERE n.user_id=? UNION
          SELECT a.audio_asset_id FROM practice_attempts a JOIN practice_sessions s ON s.id=a.session_id JOIN user_question_notes n ON n.id=s.note_id WHERE n.user_id=? UNION
          SELECT r.audio_asset_id FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id WHERE n.user_id=?)`,[session.snapshot.profileId,session.snapshot.profileId,session.snapshot.profileId]))!.n,
        preferences:(await db.getFirstAsync<{n:number}>('SELECT COUNT(*) n FROM topic_preferences WHERE user_id=?',[session.snapshot.profileId]))!.n
      }));this.#assert(g);
    return numbers;
  }
  chooseLocal(kind:'existing'|'connect'|'separate',consent:boolean,expectedGeneration=this.#state.generation){
    if(!consent)return Promise.reject(Error('TRANSFER_BINDING_CONSENT_REQUIRED'));
    if(expectedGeneration!==this.#state.generation)return Promise.reject(Error('TRANSFER_PREPARATION_STALE'));
    return this.#work(async g=>{
      if(this.#state.step!=='choice'||!this.#storage||!this.#guest)throw Error('TRANSFER_PREPARATION_REQUIRED');
      if(this.#state.existing?kind!=='existing':kind==='existing')throw Error('TRANSFER_CHOICE_INVALID');
      if(this.#state.mode==='restore'&&kind==='connect')throw Error('TRANSFER_CHOICE_INVALID');
      await this.#verify(g);const account=this.#state.account!;
      const decision=kind==='existing'?undefined:{kind,expectedGuestProfileId:this.#guest.profileId,expectedRevision:this.#guest.revision,expectedRecordCount:this.#state.guestCount};
      const session=await this.#storage.coordinator.login(account,decision,()=>this.#assert(g));this.#assert(g);this.#session=session;
      await this.#verify(g);
      const numbers=await this.#counts(g);
      if(this.#state.mode==='restore'&&(numbers.notes||numbers.preferences))throw Error('TRANSFER_TARGET_NOT_EMPTY');
      this.#publish({step:'ready',notes:numbers.notes,references:numbers.references});
    });
  }
  refreshLocalSummary(expectedGeneration=this.#state.generation){
    if(expectedGeneration!==this.#state.generation||this.#state.step!=='ready')return Promise.reject(Error('TRANSFER_PREPARATION_STALE'));
    return this.#work(async g=>{
      await this.#verify(g);const numbers=await this.#counts(g);await this.#verify(g);
      this.#publish({notes:numbers.notes,references:numbers.references});
    });
  }
  async getIdToken(forceRefresh=false){
    const state=this.snapshot(),session=state.session;if(state.phase!=='ready'||!session||!this.#auth)throw Error('AUTH_REQUIRED');
    try{return await session.request(async()=>{await this.#verify(state.generation);const token=await this.#auth!.getIdToken(forceRefresh);await this.#verify(state.generation);session.assertActive();return token;});}
    catch{this.#changed();throw Error('AUTH_SESSION_STALE');}
  }
  dispose(){this.#closed=true;this.#revoke();this.#stop?.();this.#stop=undefined;this.#listeners.clear();void this.#storage?.close().catch(()=>{});}
}
