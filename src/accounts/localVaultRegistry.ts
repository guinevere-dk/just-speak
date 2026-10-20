import {BACKUP_TABLE_SQL} from '../services/backupState';
import {SUBMISSION_TABLE_SQL} from '../services/submissionJournal';
import { IDatabase } from '../data/databaseInterface';
import { LocalProfile } from '../domain/types';
import { captureAccount, GuestConnectionDecision, LocalAudioIdentity, ownerKey, StableAccount, VaultInitializationMarker, VaultSnapshot } from './contracts';

export const VAULT_REGISTRY_APPLICATION_ID = 0x56564c54;
export const VAULT_REGISTRY_SCHEMA_VERSION = 3;
export const VAULT_REGISTRY_BASE_TABLES = {
  vault_bindings: `CREATE TABLE vault_bindings (
    profile_id TEXT PRIMARY KEY NOT NULL,
    owner_key TEXT NOT NULL UNIQUE CHECK(length(owner_key)>0)
  )`,
  vault_state: `CREATE TABLE vault_state (
    singleton_id INTEGER PRIMARY KEY CHECK(singleton_id=1),
    installation_id TEXT NOT NULL UNIQUE,
    revision INTEGER NOT NULL CHECK(revision>=1),
    guest_profile_id TEXT NOT NULL REFERENCES vault_bindings(profile_id) ON DELETE RESTRICT
  )`,
  vault_recording_owners: `CREATE TABLE vault_recording_owners (
    file_uri TEXT PRIMARY KEY NOT NULL,
    file_identity TEXT NOT NULL,
    profile_id TEXT NOT NULL REFERENCES vault_bindings(profile_id) ON DELETE RESTRICT
  )`,
} as const;
export const VAULT_REGISTRY_V2_TABLES={...VAULT_REGISTRY_BASE_TABLES,vault_submissions:SUBMISSION_TABLE_SQL} as const;
export const VAULT_REGISTRY_TABLES={...VAULT_REGISTRY_V2_TABLES,vault_backups:BACKUP_TABLE_SQL} as const;

type State = { installation_id: string; revision: number; guest_profile_id: string };
const normalized = (s: string) => s.replace(/\s+/g, ' ').trim();
const validId = (v: string) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);

/** Dedicated metadata DB only. The caller must validate/open its isolated path.
 * No credential, cloud identity verification, learning migration or data removal.
 * All guarded learning operations take the registry lock before the learning lock.
 */
export class LocalVaultRegistry {
  private constructor(private readonly registry: IDatabase, private readonly learning: IDatabase,
    private readonly marker: VaultInitializationMarker, private readonly installationId: string,
    private readonly newId: () => string) {}

  static async open(registry: IDatabase, learning: IDatabase, marker: VaultInitializationMarker, newId: () => string) {
    if (registry === learning) throw Error('VAULT_REGISTRY_NOT_ISOLATED');
    const version = await learning.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (version?.user_version !== 8) throw Error('VAULT_REQUIRES_LEARNING_DB8');
    await registry.execAsync('PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
    const oldMarker = await marker.read();
    const objects = await registry.getAllAsync<{ name: string; type: string; sql: string }>(
      "SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name");
    const app = (await registry.getFirstAsync<{ application_id: number }>('PRAGMA application_id'))?.application_id;
    const schema = (await registry.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version;
    const fresh = app === 0 && schema === 0 && objects.length === 0;
    if (oldMarker !== null) {
      if (!validId(oldMarker) || fresh) throw Error('VAULT_REGISTRY_MISSING_OR_INTERRUPTED');
    } else if (!fresh) throw Error('VAULT_INITIALIZATION_MARKER_MISSING');

    let installationId = oldMarker;
    if (fresh) {
      // A marker is durably written first: interrupted initialization never
      // silently reclassifies existing claimed data as a brand new guest vault.
      const profiles = await learning.getAllAsync<LocalProfile>('SELECT * FROM local_profiles ORDER BY id');
      if (profiles.length > 1) throw Error('VAULT_LEGACY_PROFILE_AMBIGUOUS');
      installationId = newId();
      if (!validId(installationId)) throw Error('INVALID_VAULT_INSTALLATION_ID');
      await marker.writeOnce(installationId);
      if (await marker.read() !== installationId) throw Error('VAULT_MARKER_WRITE_FAILED');
      const profileId = profiles[0]?.id ?? await LocalVaultRegistry.createProfile(learning, newId);
      await registry.withExclusiveTransactionAsync(async txn => {
        // Recheck under lock: an existing/colliding store is never overwritten.
        const present = await txn.getAllAsync("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'");
        if (present.length) throw Error('VAULT_REGISTRY_ALREADY_INITIALIZED');
        for (const sql of Object.values(VAULT_REGISTRY_TABLES)) await txn.execAsync(sql);
        await txn.runAsync('INSERT INTO vault_bindings VALUES(?,?)', [profileId, 'guest']);
        await txn.runAsync('INSERT INTO vault_state VALUES(1,?,?,?)', [installationId, 1, profileId]);
        await txn.execAsync(`PRAGMA application_id=${VAULT_REGISTRY_APPLICATION_ID}; PRAGMA user_version=3;`);
      });
    }
    const result = new LocalVaultRegistry(registry, learning, marker, installationId!, newId);
    if(!fresh&&(schema===1||schema===2)){
      await registry.withExclusiveTransactionAsync(async txn=>{
        if((await txn.getFirstAsync<{user_version:number}>('PRAGMA user_version'))?.user_version===VAULT_REGISTRY_SCHEMA_VERSION){await result.validate(txn);return;}
        await result.validate(txn,schema,schema===1?VAULT_REGISTRY_BASE_TABLES:VAULT_REGISTRY_V2_TABLES);
        if(schema===1)await txn.execAsync(SUBMISSION_TABLE_SQL);await txn.execAsync(BACKUP_TABLE_SQL);await txn.execAsync('PRAGMA user_version=3;');
        await result.validate(txn);
      });
    }
    await result.inspect();
    return result;
  }

  private static async createProfile(db: IDatabase, newId: () => string): Promise<string> {
    const id = 'prof_vault_' + newId();
    if (!validId(id)) throw Error('INVALID_VAULT_PROFILE_ID');
    const now = new Date().toISOString();
    await db.withExclusiveTransactionAsync(async txn => {
      await txn.runAsync('INSERT INTO local_profiles VALUES(?,?,?,?)', [id, '매일 오픽 학습자', now, now]);
    });
    return id;
  }

  private async validate(txn: IDatabase,expectedVersion=VAULT_REGISTRY_SCHEMA_VERSION,tables:Readonly<Record<string,string>>=VAULT_REGISTRY_TABLES): Promise<State> {
    if (await this.marker.read() !== this.installationId) throw Error('VAULT_INITIALIZATION_MARKER_MISMATCH');
    const version = await txn.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const app = await txn.getFirstAsync<{ application_id: number }>('PRAGMA application_id');
    const objects = await txn.getAllAsync<{ name: string; type: string; sql: string }>(
      "SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'");
    if (version?.user_version !== expectedVersion || app?.application_id !== VAULT_REGISTRY_APPLICATION_ID || objects.length !== Object.keys(tables).length
      || objects.some(o => o.type !== 'table' || !Object.prototype.hasOwnProperty.call(tables,o.name)
        || normalized(o.sql) !== normalized(tables[o.name])))
      throw Error('VAULT_REGISTRY_SCHEMA_INVALID');
    const integrity = await txn.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
    if (integrity?.integrity_check !== 'ok' || (await txn.getAllAsync('PRAGMA foreign_key_check')).length)
      throw Error('VAULT_REGISTRY_CORRUPT');
    const states = await txn.getAllAsync<State>('SELECT * FROM vault_state');
    const bindings = await txn.getAllAsync<{ profile_id: string; owner_key: string }>('SELECT * FROM vault_bindings');
    const state = states[0];
    if (states.length !== 1 || state.installation_id !== this.installationId
      || !Number.isSafeInteger(state.revision) || state.revision < 1
      || bindings.filter(b => b.owner_key === 'guest').length !== 1
      || !bindings.some(b => b.owner_key === 'guest' && b.profile_id === state.guest_profile_id))
      throw Error('VAULT_REGISTRY_OWNERSHIP_INVALID');
    for (const binding of bindings) {
      if (binding.owner_key !== 'guest') {
        let key: unknown; try { key = JSON.parse(binding.owner_key); } catch { throw Error('VAULT_REGISTRY_OWNERSHIP_INVALID'); }
        if (!Array.isArray(key) || key.length !== 2 || ownerKey({kind:'account',account:{issuer:key[0],subject:key[1]}}) !== binding.owner_key)
          throw Error('VAULT_REGISTRY_OWNERSHIP_INVALID');
      }
      if (!await this.learning.getFirstAsync('SELECT id FROM local_profiles WHERE id=?', [binding.profile_id]))
        throw Error('VAULT_PROFILE_REFERENCE_MISSING');
    }
    return state;
  }
  private inspect() { return this.registry.withExclusiveTransactionAsync(txn => this.validate(txn)); }
  async guest(): Promise<VaultSnapshot> {
    return this.registry.withExclusiveTransactionAsync(async txn => {
      const state = await this.validate(txn);
      return Object.freeze({ profileId: state.guest_profile_id, ownerKey: 'guest', revision: state.revision });
    });
  }
  async account(raw: StableAccount): Promise<VaultSnapshot | null> {
    const key = ownerKey({kind:'account',account:captureAccount(raw)});
    return this.registry.withExclusiveTransactionAsync(async txn => {
      const state = await this.validate(txn);
      const row = await txn.getFirstAsync<{ profile_id: string }>('SELECT profile_id FROM vault_bindings WHERE owner_key=?', [key]);
      return row ? Object.freeze({ profileId: row.profile_id, ownerKey: key, revision: state.revision }) : null;
    });
  }
  async guestRecordCount(): Promise<number> {
    const guest = await this.guest();
    return this.withBinding(guest, async db => {
      const row = await db.getFirstAsync<{ n: number }>(`SELECT
        (SELECT COUNT(*) FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id WHERE n.user_id=?) +
        (SELECT COUNT(*) FROM user_question_notes n WHERE n.user_id=? AND NOT EXISTS(SELECT 1 FROM question_learning_records r WHERE r.note_id=n.id)) n`,
      [guest.profileId, guest.profileId]);
      return row!.n;
    });
  }
  async establishAccount(raw: StableAccount, rawDecision: GuestConnectionDecision,assertCurrent:()=>void=()=>{}): Promise<VaultSnapshot> {
    const decision = { kind:rawDecision.kind, expectedGuestProfileId:rawDecision.expectedGuestProfileId,
      expectedRevision:rawDecision.expectedRevision, expectedRecordCount:rawDecision.expectedRecordCount };
    if (!['connect','separate'].includes(decision.kind) || !Number.isSafeInteger(decision.expectedRecordCount) || decision.expectedRecordCount < 0)
      throw Error('VAULT_EXPLICIT_DECISION_REQUIRED');
    return this.establish(raw,decision,assertCurrent);
  }
  /** Only the first account on this installation receives its unowned guest
   * profile. Later accounts and relogins never import any newer guest records.
   * The choice and all binding writes share one exclusive metadata transaction.
   */
  establishAccountAutomatically(raw:StableAccount,assertCurrent:()=>void):Promise<VaultSnapshot> {
    return this.establish(raw,null,assertCurrent);
  }
  private async establish(raw:StableAccount,decision:GuestConnectionDecision|null,assertCurrent:()=>void):Promise<VaultSnapshot> {
    const account=captureAccount(raw),key=ownerKey({kind:'account',account});
    assertCurrent();
    const existing = await this.account(account);
    assertCurrent();
    if (existing) return existing; // Retry/relogin never imports newer guest records.
    // Creation precedes metadata commit. An interrupted/losing claim leaves an
    // empty UNBOUND profile, never chosen via LIMIT 1 and never deleted.
    const newProfileId = await LocalVaultRegistry.createProfile(this.learning, this.newId);
    assertCurrent();
    const snapshot=await this.registry.withExclusiveTransactionAsync(async txn => {
      const state = await this.validate(txn);
      assertCurrent();
      const retry = await txn.getFirstAsync<{ profile_id: string }>('SELECT profile_id FROM vault_bindings WHERE owner_key=?', [key]);
      assertCurrent();
      if (retry) return Object.freeze({ profileId: retry.profile_id, ownerKey:key, revision:state.revision });
      if (decision && (state.revision !== decision.expectedRevision || state.guest_profile_id !== decision.expectedGuestProfileId))
        throw Error('VAULT_CONNECTION_DECISION_STALE');
      const count = await this.learning.getFirstAsync<{ n: number }>(`SELECT
        (SELECT COUNT(*) FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id WHERE n.user_id=?) +
        (SELECT COUNT(*) FROM user_question_notes n WHERE n.user_id=? AND NOT EXISTS(SELECT 1 FROM question_learning_records r WHERE r.note_id=n.id)) n`,
      [state.guest_profile_id,state.guest_profile_id]);
      assertCurrent();
      if (decision && count!.n !== decision.expectedRecordCount) throw Error('VAULT_CONNECTION_DECISION_STALE');
      const accounts=await txn.getFirstAsync<{n:number}>("SELECT COUNT(*) n FROM vault_bindings WHERE owner_key!='guest'");
      assertCurrent();
      const connect=decision ? decision.kind==='connect' : accounts!.n===0;
      const write=async(sql:string,params?:any[])=>{assertCurrent();await txn.runAsync(sql,params);assertCurrent();};
      const profileId = connect ? state.guest_profile_id : newProfileId;
      if (connect) {
        await write('UPDATE vault_bindings SET owner_key=? WHERE profile_id=? AND owner_key=?', [key,profileId,'guest']);
        await write('INSERT INTO vault_bindings VALUES(?,?)', [newProfileId,'guest']);
        await write('UPDATE vault_state SET guest_profile_id=?,revision=revision+1 WHERE singleton_id=1', [newProfileId]);
      } else {
        await write('INSERT INTO vault_bindings VALUES(?,?)', [newProfileId,key]);
        await write('UPDATE vault_state SET revision=revision+1 WHERE singleton_id=1');
      }
      return Object.freeze({profileId,ownerKey:key,revision:state.revision+1});
    });
    // Stale callers cannot receive a committed snapshot for another epoch.
    assertCurrent();
    return snapshot;
  }
  /** Keeps metadata ownership locked until the learning transaction completes. */
  async withBinding<T>(snapshot: VaultSnapshot, action: (learning: IDatabase, checkFile:(identity:string,uri:string,audio:LocalAudioIdentity,requireReservation?:boolean)=>Promise<void>) => Promise<T>): Promise<T> {
    return this.registry.withExclusiveTransactionAsync(async txn => {
      const state = await this.validate(txn);
      const binding = await txn.getFirstAsync<{ owner_key: string }>('SELECT owner_key FROM vault_bindings WHERE profile_id=?', [snapshot.profileId]);
      if (state.revision !== snapshot.revision || binding?.owner_key !== snapshot.ownerKey) throw Error('VAULT_BINDING_STALE');
      return action(this.learning,async(identity,uri,audio,requireReservation=true)=>{
        const owners=await txn.getAllAsync<{profile_id:string;file_uri:string}>('SELECT profile_id,file_uri FROM vault_recording_owners');
        if(await audio.identity(uri)!==identity || (requireReservation && (!owners.some(o=>o.profile_id===snapshot.profileId&&o.file_uri===uri) || !await audio.isRecorded(uri))))throw Error('VAULT_ACCESS_DENIED');
        for(const other of owners)if(other.profile_id!==snapshot.profileId && (other.file_uri===uri || await audio.identity(other.file_uri)===identity))throw Error('VAULT_ACCESS_DENIED');
      });
    });
  }
  /** Private journal storage stays under the same owner/revision fence as learning data. */
  async withSubmissionStore<T>(snapshot:VaultSnapshot,action:(db:IDatabase)=>Promise<T>,assertCurrent:()=>void){
    return this.registry.withExclusiveTransactionAsync(async txn=>{
      assertCurrent();const state=await this.validate(txn);assertCurrent();
      const binding=await txn.getFirstAsync<{owner_key:string}>('SELECT owner_key FROM vault_bindings WHERE profile_id=?',[snapshot.profileId]);assertCurrent();
      if(snapshot.ownerKey==='guest'||state.revision!==snapshot.revision||binding?.owner_key!==snapshot.ownerKey)throw Error('VAULT_BINDING_STALE');
      const result=await action(txn);assertCurrent();return result;
    });
  }
  async registerRecordingOwner(snapshot:VaultSnapshot,identity:string,uri:string,audio:LocalAudioIdentity,allowAbsent=false) {
    if(typeof identity!=='string' || !identity || identity.length>4096 || typeof uri!=='string' || uri.length>4096)throw Error('INVALID_RECORDING_IDENTITY');
    return this.registry.withExclusiveTransactionAsync(async txn=>{
      const state=await this.validate(txn);
      const binding=await txn.getFirstAsync<{owner_key:string}>('SELECT owner_key FROM vault_bindings WHERE profile_id=?',[snapshot.profileId]);
      if(state.revision!==snapshot.revision || binding?.owner_key!==snapshot.ownerKey)throw Error('VAULT_BINDING_STALE');
      if((!allowAbsent&&!await audio.isRecorded(uri)) || await audio.identity(uri)!==identity)throw Error('VAULT_RECORDING_CHANGED');
      const owners=await txn.getAllAsync<{profile_id:string;file_uri:string;file_identity:string}>(
        'SELECT profile_id,file_uri,file_identity FROM vault_recording_owners');
      for(const existing of owners) {
        if(existing.profile_id===snapshot.profileId)continue;
        // Keep URI ownership forever. A reused inode at a DIFFERENT path is
        // harmless only after proving the former recording no longer aliases it.
        if(existing.file_uri===uri || await audio.identity(existing.file_uri)===identity)throw Error('VAULT_ACCESS_DENIED');
      }
      const ownUri=owners.find(o=>o.file_uri===uri);
      if(!ownUri)await txn.runAsync('INSERT INTO vault_recording_owners VALUES(?,?,?)',[uri,identity,snapshot.profileId]);
      else if(ownUri.file_identity!==identity)await txn.runAsync('UPDATE vault_recording_owners SET file_identity=? WHERE file_uri=?',[identity,uri]);
    });
  }
}
