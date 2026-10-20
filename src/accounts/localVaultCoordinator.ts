import { registerInternalServiceDatabase } from './learningAccess';
import { IDatabase } from '../data/databaseInterface';
import { GuestConnectionDecision, LocalAudioIdentity, StableAccount, VaultAccessError, VaultSnapshot, captureAccount } from './contracts';
import { LocalVaultRegistry } from './localVaultRegistry';
import { ScopedLearningRepository } from '../data/scopedLearningRepository';
const mint = Symbol('vault-session-mint');

/** Captured scope capability. Client-supplied account IDs are not authentication. */
export class VaultSession {
  #active = true;
  #cancel = new Set<() => void | Promise<void>>();
  readonly learning: ScopedLearningRepository;
  #registry: LocalVaultRegistry;
  #audio: LocalAudioIdentity;
  #snapshot: Readonly<VaultSnapshot>;
  get snapshot() { return this.#snapshot; }
  constructor(registry: LocalVaultRegistry, snapshot: Readonly<VaultSnapshot>, audio: LocalAudioIdentity, capability: symbol) {
    if (capability!==mint) throw Error('VAULT_SESSION_MINT_DENIED');
    this.#registry=registry;
    this.#audio=audio;
    this.#snapshot=Object.freeze({...snapshot});
    this.learning=new ScopedLearningRepository(action=>this.#transaction(action),snapshot.profileId,audio,async(identity,uri,allowAbsent)=>{
      this.assertActive();await this.#registry.registerRecordingOwner(this.#snapshot,identity,uri,audio,allowAbsent);this.assertActive();
    },{assertActive:()=>this.assertActive(),request:work=>this.request(()=>work()),bindServices:db=>registerInternalServiceDatabase(db,this),ownerKey:()=>this.snapshot.ownerKey,submissions:work=>this.#registry.withSubmissionStore(this.#snapshot,work,()=>this.assertActive())});
  }
  assertActive() { if (!this.#active) throw new VaultAccessError('VAULT_SESSION_STALE'); }
  invalidate() {
    this.#active = false;
    for (const cancel of this.#cancel) { try { void Promise.resolve(cancel()).catch(() => {}); } catch { /* Continue invalidating. */ } }
    this.#cancel.clear();
  }
  onInvalidate(cancel: () => void | Promise<void>) {
    this.assertActive(); this.#cancel.add(cancel);
    return () => { this.#cancel.delete(cancel); };
  }
  publish(action: () => void) { this.assertActive(); action(); }
  async request<T>(work: (signal: AbortSignal, trackCancel: (cancel: () => void | Promise<void>) => () => void) => Promise<T>): Promise<T> {
    this.assertActive(); const controller = new AbortController();
    const remove = this.onInvalidate(() => controller.abort());
    const removers: (() => void)[] = [];
    try {
      const result = await work(controller.signal, cancel => { const off=this.onInvalidate(cancel); removers.push(off); return off; });
      this.assertActive(); return result;
    } catch (error) { this.assertActive(); throw error; }
    finally { remove(); removers.forEach(off=>off()); }
  }
  /** A serialized learning transaction with epoch checks around every await.
   * Nested existing repository transactions reuse this transaction, never commit independently.
   * The raw database is private to vetted repository callbacks, not exposed to UI.
   */
  async #transaction<T>(action: (db: IDatabase, checkFile:(identity:string,uri:string,requireReservation?:boolean)=>Promise<void>) => Promise<T>): Promise<T> {
    this.assertActive();
    try {
    const result=await this.#registry.withBinding(this.snapshot, (learning,authorizeFile) => learning.withExclusiveTransactionAsync(async txn => {
      const check = async <R>(work: () => Promise<R>) => { this.assertActive(); const result=await work(); this.assertActive(); return result; };
      const guarded: IDatabase = {
        execAsync: sql=>check(()=>txn.execAsync(sql)), runAsync:(sql,p)=>check(()=>txn.runAsync(sql,p)),
        getFirstAsync:<R>(sql:string,p?:any[])=>check(()=>txn.getFirstAsync<R>(sql,p)),
        getAllAsync:<R>(sql:string,p?:any[])=>check(()=>txn.getAllAsync<R>(sql,p)),
        withExclusiveTransactionAsync:<R>(work:(db:IDatabase)=>Promise<R>)=>check(()=>work(guarded)),
      };
      const usedFiles=new Map<string,{identity:string;requireReservation:boolean}>();
      const value=await check(()=>action(guarded,(identity,uri,requireReservation=true)=>{
        const previous=usedFiles.get(uri);
        if(previous && previous.identity!==identity)throw Error('VAULT_ACCESS_DENIED');
        usedFiles.set(uri,{identity,requireReservation:requireReservation || !!previous?.requireReservation});
        return check(()=>authorizeFile(identity,uri,this.#audio,requireReservation));
      }));
      for(const [uri,file] of usedFiles)await check(()=>authorizeFile(file.identity,uri,this.#audio,file.requireReservation));
      return value;
    }));
    // Invalidation can occur while the adapters finish COMMIT/release locks.
    // Already committed work stays in its owner vault; stale results never escape.
    this.assertActive();return result;
    } catch(error) {this.assertActive();throw error;}
  }
}

/** Disabled/offline seam: account inputs must eventually come from a vetted
 * restored provider identity. This class neither verifies identity nor grants AI.
 */
export class LocalVaultCoordinator {
  #current: VaultSession | null = null;
  #transitioning = false;
  constructor(private readonly registry: LocalVaultRegistry, private readonly audio: LocalAudioIdentity) {}
  get current() { if (!this.#current) throw Error('VAULT_SESSION_REQUIRED'); return this.#current; }
  private async transition(resolve: () => Promise<VaultSnapshot>) {
    if (this.#transitioning) throw Error('VAULT_TRANSITION_IN_PROGRESS');
    this.#transitioning=true; this.#current?.invalidate(); this.#current=null;
    try { const snapshot=await resolve(); return this.#current=new VaultSession(this.registry,snapshot,this.audio,mint); }
    finally { this.#transitioning=false; }
  }
  guest() { return this.transition(()=>this.registry.guest()); }
  logout() { return this.guest(); }
  loginAutomatically(raw:StableAccount,assertCurrent:()=>void) {
    const account=captureAccount(raw);
    return this.transition(()=>this.registry.establishAccountAutomatically(account,assertCurrent));
  }
  login(raw: StableAccount, decision?: GuestConnectionDecision,assertCurrent:()=>void=()=>{}) {
    const account=captureAccount(raw);
    return this.transition(async()=> {
      assertCurrent();const existing=await this.registry.account(account);assertCurrent();
      if (existing) return existing;
      if (!decision) throw Error('VAULT_EXPLICIT_DECISION_REQUIRED');
      return this.registry.establishAccount(account,decision,assertCurrent);
    });
  }
}
