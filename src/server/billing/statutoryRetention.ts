import Database from 'better-sqlite3';
import {createCipheriv,createDecipheriv,createHmac,randomBytes,timingSafeEqual} from 'crypto';
import {lstatSync,realpathSync} from 'fs';
import {basename,dirname,isAbsolute,parse,resolve} from 'path';
import {checkpointPrivateStore} from '../accounts/privateStoreCleanup';
import {StatutoryRecordCategory,statutoryRetentionDeadline,STATUTORY_RETENTION_VERSION} from '../../config/statutoryRetention';
const APP_ID=0x56545254;
const SQL='CREATE TABLE statutory_records (record_id TEXT PRIMARY KEY NOT NULL,owner_ref TEXT NOT NULL,category TEXT NOT NULL,event_at INTEGER NOT NULL,start_at INTEGER NOT NULL CHECK(start_at>=event_at),expires_at INTEGER NOT NULL CHECK(expires_at>start_at),policy_version INTEGER NOT NULL,payload BLOB NOT NULL)';
const KEY_SQL='CREATE TABLE retention_key_check (id INTEGER PRIMARY KEY CHECK(id=1),verifier BLOB NOT NULL)';
export interface StatutoryRecord {id:string;accountId:string|null;category:StatutoryRecordCategory;occurredAtMs:number;retentionStartAtMs:number;document:string;}
type Row={record_id:string;owner_ref:string;category:StatutoryRecordCategory;event_at:number;start_at:number;expires_at:number;policy_version:number;payload:Buffer};
/** Explicit operator/server capability for curated, verified transaction evidence only.
 * Only finalized evidence with a reviewed statutory start (contract/performance end or complaint closure as applicable).
 * Unresolved matters stay with the source system; never infer closure or unlock paid-account deletion from this store.
 * No HTTP ingestion, ambient key, purchase/AI authority or automatic existing-data import.
 * Document minimization, complete inventory and external backup/support-system deletion
 * must be verified before production wiring or a paid-account erasure is released. */
export class SqliteStatutoryRetention {
 private readonly db:Database.Database;private readonly key:Buffer;private closed=false;
 constructor(path:string,rootPath:string,key:Buffer,private readonly now:()=>number=Date.now){
  if(!Buffer.isBuffer(key)||key.length!==32)throw Error('RETENTION_KEY_REQUIRED');
  const root=resolve(rootPath),file=resolve(path),unsafe=(p:string)=>{try{const s=lstatSync(p);return !s.isFile()||s.isSymbolicLink()||s.nlink>1;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;return false;}};
  if(!isAbsolute(path)||!isAbsolute(rootPath)||root===parse(root).root||basename(file)!=='legal-records.sqlite'||dirname(file)!==root||realpathSync(root)!==root||['','-wal','-shm','-journal'].some(s=>unsafe(file+s)))throw Error('INVALID_RETENTION_PATH');
  this.key=Buffer.from(key);this.db=new Database(file);
  try{
   this.db.pragma('busy_timeout=5000');this.db.transaction(()=>{
    const objects=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
    const id=this.db.pragma('application_id',{simple:true}),v=this.db.pragma('user_version',{simple:true});
    const expected={statutory_records:SQL,retention_key_check:KEY_SQL};
    if(id===0&&v===0&&!objects.length){this.db.exec(SQL);this.db.exec(KEY_SQL);this.db.prepare('INSERT INTO retention_key_check VALUES(1,?)').run(createHmac('sha256',this.key).update('VERORY-statutory-key-v1').digest());this.db.pragma('application_id='+APP_ID);this.db.pragma('user_version=1');}
    else if(id!==APP_ID||v!==1||objects.length!==2||objects.some(o=>o.type!=='table'||!Object.hasOwn(expected,o.name)||o.sql!==expected[o.name as keyof typeof expected]))throw Error('NOT_RETENTION_DATABASE');
    const check=this.db.prepare('SELECT verifier FROM retention_key_check WHERE id=1').get() as {verifier:Buffer}|undefined,proof=createHmac('sha256',this.key).update('VERORY-statutory-key-v1').digest();
    if(!check||!Buffer.isBuffer(check.verifier)||check.verifier.length!==proof.length||!timingSafeEqual(check.verifier,proof))throw Error('RETENTION_KEY_MISMATCH');
    if(this.db.pragma('integrity_check',{simple:true})!=='ok')throw Error('RETENTION_INTEGRITY_FAILED');
   }).immediate();this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');this.db.pragma('secure_delete=ON');this.purgeExpired();
  }catch(e){this.db.close();this.key.fill(0);throw e;}
 }
 private time(){if(this.closed)throw Error('RETENTION_CLOSED');const n=this.now();if(!Number.isSafeInteger(n)||n<0)throw Error('RETENTION_CLOCK_INVALID');return n;}
 private owner(id:string|null){
  if(id!==null&&(typeof id!=='string'||!/^va_[a-f0-9-]{36}$/.test(id)))throw Error('RETENTION_OWNER_INVALID');
  return createHmac('sha256',this.key).update('VERORY-statutory-owner-v1:'+String(id)).digest('hex');
 }
 private aad(r:Omit<Row,'payload'>){return Buffer.from(JSON.stringify([r.record_id,r.owner_ref,r.category,r.event_at,r.start_at,r.expires_at,r.policy_version]));}
 private decode(r:Row):StatutoryRecord{
  try{const d=createDecipheriv('aes-256-gcm',this.key,r.payload.subarray(0,12));d.setAuthTag(r.payload.subarray(12,28));d.setAAD(this.aad(r));return JSON.parse(Buffer.concat([d.update(r.payload.subarray(28)),d.final()]).toString('utf8'));}catch{throw Error('RETENTION_EVIDENCE_UNAVAILABLE');}
 }
 archive(record:StatutoryRecord){
  const now=this.time();
  if(!record||typeof record!=='object'||Array.isArray(record)||Object.keys(record).sort().join(',')!=='accountId,category,document,id,occurredAtMs,retentionStartAtMs'
   ||typeof record.id!=='string'||!(/^[a-f0-9]{64}$/).test(record.id)||typeof record.document!=='string'||!record.document.trim()||Buffer.byteLength(record.document,'utf8')>65536||record.document.includes(String.fromCharCode(0))
   ||!Number.isSafeInteger(record.occurredAtMs)||record.occurredAtMs<0||record.occurredAtMs>now||!Number.isSafeInteger(record.retentionStartAtMs)||record.retentionStartAtMs<record.occurredAtMs||record.retentionStartAtMs>now||(record.category==='advertisement'?record.accountId!==null:record.accountId===null))throw Error('RETENTION_RECORD_INVALID');
  const expires=statutoryRetentionDeadline(record.category,record.retentionStartAtMs);if(expires<=now)throw Error('RETENTION_RECORD_EXPIRED');
  const value:StatutoryRecord={id:record.id,accountId:record.accountId,category:record.category,occurredAtMs:record.occurredAtMs,retentionStartAtMs:record.retentionStartAtMs,document:record.document};
  const row:Omit<Row,'payload'>={record_id:value.id,owner_ref:this.owner(value.accountId),category:value.category,event_at:value.occurredAtMs,start_at:value.retentionStartAtMs,expires_at:expires,policy_version:STATUTORY_RETENTION_VERSION};
  this.purgeExpired();return this.db.transaction(()=>{
   const prior=this.db.prepare('SELECT * FROM statutory_records WHERE record_id=?').get(value.id) as Row|undefined;
   if(prior){if(JSON.stringify(this.decode(prior))!==JSON.stringify(value))throw Error('RETENTION_RECORD_CONFLICT');return {recordId:value.id,expiresAtMs:prior.expires_at};}
   const nonce=randomBytes(12),c=createCipheriv('aes-256-gcm',this.key,nonce);c.setAAD(this.aad(row));const body=Buffer.concat([c.update(JSON.stringify(value),'utf8'),c.final()]),payload=Buffer.concat([nonce,c.getAuthTag(),body]);
   this.db.prepare('INSERT INTO statutory_records VALUES(?,?,?,?,?,?,?,?)').run(row.record_id,row.owner_ref,row.category,row.event_at,row.start_at,row.expires_at,row.policy_version,payload);
   return {recordId:value.id,expiresAtMs:expires};
  }).immediate();
 }
 /** Caller is an already-authorized operator; no public lookup by an account/order ID. */
 readForAccount(accountId:string|null,id:string){
  this.time();if(!/^[a-f0-9]{64}$/.test(id))throw Error('RETENTION_RECORD_INVALID');const owner=this.owner(accountId);this.purgeExpired();
  const row=this.db.prepare('SELECT * FROM statutory_records WHERE record_id=? AND owner_ref=?').get(id,owner) as Row|undefined;
  return row?this.decode(row):null;
 }
 /** Dedicated records only. Busy WAL cleanup remains pending, never reported as physical deletion success. */
 purgeExpired(){const n=this.time(),removed=this.db.prepare('DELETE FROM statutory_records WHERE expires_at<=?').run(n).changes;checkpointPrivateStore(this.db,'RETENTION_STORAGE_PENDING');return removed;}
 close(){if(!this.closed){this.closed=true;this.db.close();this.key.fill(0);}}
}
