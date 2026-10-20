import type {SubmissionStore} from './submissionJournal';
export const BACKUP_TABLE_SQL=`CREATE TABLE vault_backups (
 profile_id TEXT PRIMARY KEY NOT NULL REFERENCES vault_bindings(profile_id) ON DELETE RESTRICT,owner_key TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=0),
 saved_at TEXT,saved_fingerprint TEXT,verified_at TEXT,verified_fingerprint TEXT,verified_digest TEXT)`;
export type BackupReceipt={revision:number;saved_at:string|null;saved_fingerprint:string|null;verified_at:string|null;verified_fingerprint:string|null;verified_digest:string|null};
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export class BackupJournal{
 constructor(private readonly store:SubmissionStore,private readonly profile:string,private readonly owner:string){if(owner==='guest')throw Error('BACKUP_ACCOUNT_REQUIRED');}
 private async row(db:Parameters<Parameters<SubmissionStore>[0]>[0]){return db.getFirstAsync<BackupReceipt>('SELECT revision,saved_at,saved_fingerprint,verified_at,verified_fingerprint,verified_digest FROM vault_backups WHERE profile_id=? AND owner_key=?',[this.profile,this.owner]);}
 read(){return this.store(db=>this.row(db));}
 saved(fingerprint:string){if(!hash(fingerprint))throw Error('BACKUP_FINGERPRINT_INVALID');return this.store(async db=>{
  const now=new Date().toISOString();await db.runAsync(`INSERT INTO vault_backups VALUES(?,?,1,?,?,NULL,NULL,NULL) ON CONFLICT(profile_id) DO UPDATE SET
   revision=vault_backups.revision+1,saved_at=excluded.saved_at,saved_fingerprint=excluded.saved_fingerprint,verified_at=NULL,verified_fingerprint=NULL,verified_digest=NULL`,[this.profile,this.owner,now,fingerprint]);
 });}
 verified(fingerprint:string,digest:string,expectedRevision:number){if(!hash(fingerprint)||!hash(digest)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('BACKUP_FINGERPRINT_INVALID');return this.store(async db=>{
  const current=await this.row(db);if((current?.revision??0)!==expectedRevision)throw Error('BACKUP_STATE_CHANGED');
  await db.runAsync(`INSERT INTO vault_backups VALUES(?,?,0,NULL,NULL,?,?,?) ON CONFLICT(profile_id) DO UPDATE SET
   verified_at=excluded.verified_at,verified_fingerprint=excluded.verified_fingerprint,verified_digest=excluded.verified_digest`,[this.profile,this.owner,new Date().toISOString(),fingerprint,digest]);
 });}
}
export function backupStatus(receipt:BackupReceipt|null,currentFingerprint:string|null){
 const last=receipt?.verified_fingerprint??receipt?.saved_fingerprint;
 return {savedAt:receipt?.saved_at??null,verifiedAt:receipt?.verified_at??null,
  state:!receipt?'never' as const:!currentFingerprint?'unknown' as const:last!==currentFingerprint?'changed' as const:receipt.verified_fingerprint===currentFingerprint?'verified' as const:'saved' as const};
}
