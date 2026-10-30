import {checkpointPrivateStore} from './privateStoreCleanup';
import Database from 'better-sqlite3';
import {randomUUID} from 'crypto';
import {lstatSync,realpathSync} from 'fs';
import {basename,dirname,isAbsolute,parse,resolve} from 'path';
import type {ServerAccountPrincipal} from './contracts';
import type {AccountDeletionReceipt} from '../../config/accountDeletion';
import type {DeletionEvidenceManifest,DeletionExternalProof} from './accountDeletionEvidence';
const APP_ID=0x56414451;
const SQL=`CREATE TABLE account_deletion_requests (request_id TEXT PRIMARY KEY NOT NULL,account_id TEXT NOT NULL UNIQUE,requested_at_ms INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN('requested','processing','completed')),identity_deleted_at_ms INTEGER,lease TEXT,lease_until_ms INTEGER,completed_at_ms INTEGER)`;
const JOURNAL_SQL=`CREATE TABLE account_deletion_journal (request_id TEXT PRIMARY KEY NOT NULL REFERENCES account_deletion_requests(request_id) ON DELETE CASCADE,manifest TEXT NOT NULL,identity_sha256 TEXT NOT NULL,personal_inventory TEXT NOT NULL,steps TEXT NOT NULL)`;
export type DeletionPersonalInventory={scope:string;count:number;digest:string;blockers:string[]};
export type DeletionExecutionJournal={manifest:DeletionEvidenceManifest;identitySha256:string;personalInventory:DeletionPersonalInventory[];replayGuards:{scope:string;purchaseRef:string}[];externalReceipts:Partial<Record<'preflight'|'verified',DeletionExternalProof[]>>;steps:Record<string,'started'|'done'>};
type Row={request_id:string;account_id:string;requested_at_ms:number;state:AccountDeletionReceipt['status'];identity_deleted_at_ms:number|null;lease:string|null;lease_until_ms:number|null;completed_at_ms:number|null};
const receipt=(r:Row):AccountDeletionReceipt=>({requestId:r.request_id,status:r.state,requestedAtMs:r.requested_at_ms});
const account=(p:ServerAccountPrincipal,now:number)=>{
 const a=p?.account;if(a?.kind!=='signed_in'||a.identity?.provider!=='firebase'||!a.identity.subject||!a.identity.issuer||!/^va_[a-f0-9-]{36}$/.test(a.identity.accountId)
  ||a.session?.accountId!==a.identity.accountId||a.session.revoked!==false||!Number.isSafeInteger(a.session.expiresAtMs)||a.session.expiresAtMs<=now)throw Error('ACCOUNT_REQUIRED');
 return a.identity.accountId;
};
/** Request metadata only: never stores email, UID, credentials, learning content or purchase tokens. */
export class SqliteAccountDeletionRequests {
 private readonly db:Database.Database;
 constructor(path:string,rootPath:string,private readonly now=Date.now){
  const root=resolve(rootPath),file=resolve(path),unsafe=(p:string)=>{try{const s=lstatSync(p);return !s.isFile()||s.isSymbolicLink()||s.nlink>1;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;return false;}};
  if(!isAbsolute(path)||!isAbsolute(rootPath)||root===parse(root).root||basename(file)!=='account-deletions.sqlite'||dirname(file)!==root||realpathSync(root)!==root||['','-wal','-shm','-journal'].some(s=>unsafe(file+s)))throw Error('INVALID_DELETION_STORE_PATH');
  this.db=new Database(file);
  try{this.db.pragma('busy_timeout=5000');this.db.pragma('foreign_keys=ON');this.db.transaction(()=>{
   const objects=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
   const id=this.db.pragma('application_id',{simple:true}),v=this.db.pragma('user_version',{simple:true});
   const matches=(expected:Record<string,string>)=>objects.length===Object.keys(expected).length&&objects.every(o=>o.type==='table'&&o.sql===expected[o.name]);
   if(id===0&&v===0&&!objects.length){this.db.exec(SQL);this.db.exec(JOURNAL_SQL);this.db.pragma(`application_id=${APP_ID}`);this.db.pragma('user_version=2');}
   else if(id===APP_ID&&v===1&&matches({account_deletion_requests:SQL})){this.db.exec(JOURNAL_SQL);this.db.pragma('user_version=2');}
   else if(id!==APP_ID||v!==2||!matches({account_deletion_requests:SQL,account_deletion_journal:JOURNAL_SQL}))throw Error('NOT_DELETION_DATABASE');
   if(this.db.pragma('integrity_check',{simple:true})!=='ok')throw Error('DELETION_STORE_INTEGRITY_FAILED');
  }).immediate();this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');this.db.pragma('secure_delete=ON');this.purgeCompleted();}catch(e){this.db.close();throw e;}
 }
 private time(){const n=this.now();if(!Number.isSafeInteger(n)||n<0)throw Error('DELETION_CLOCK_INVALID');return n;}
 private row(requestId:string){if(!/^adr_[a-f0-9-]{36}$/.test(requestId))throw Error('DELETION_REQUEST_INVALID');return this.db.prepare('SELECT * FROM account_deletion_requests WHERE request_id=?').get(requestId) as Row|undefined;}
 request(p:ServerAccountPrincipal):AccountDeletionReceipt {return this.db.transaction(()=>{
  const n=this.time(),a=account(p,n),prior=this.db.prepare('SELECT * FROM account_deletion_requests WHERE account_id=?').get(a) as Row|undefined;
  if(prior)return receipt(prior);
  const requestId='adr_'+randomUUID();this.db.prepare("INSERT INTO account_deletion_requests VALUES(?,?,?,'requested',NULL,NULL,NULL,NULL)").run(requestId,a,n);
  return receipt(this.row(requestId)!);
 }).immediate();}
 status(p:ServerAccountPrincipal){const r=this.db.prepare('SELECT * FROM account_deletion_requests WHERE account_id=?').get(account(p,this.time())) as Row|undefined;return r?receipt(r):null;}
 /** Server operator only. Not an HTTP administrative surface. A lease fences concurrent processors. */
 claim(requestId:string):{receipt:AccountDeletionReceipt}|{accountId:string;identityDeleted:boolean;lease:string}{return this.db.transaction(()=>{
  const r=this.row(requestId);if(!r)throw Error('DELETION_REQUEST_INVALID');if(r.state==='completed')return {receipt:receipt(r)} as const;
  const n=this.time();if(r.lease&&r.lease_until_ms!>n)throw Error('DELETION_REQUEST_BUSY');
  const lease=randomUUID();this.db.prepare("UPDATE account_deletion_requests SET state='processing',lease=?,lease_until_ms=? WHERE request_id=?").run(lease,n+60000,requestId);
  return {accountId:r.account_id,identityDeleted:r.identity_deleted_at_ms!==null,lease} as const;
 }).immediate();}
 assertLease(requestId:string,lease:string){const r=this.row(requestId);if(!r||r.state!=='processing'||r.lease!==lease||r.lease_until_ms!<=this.time())throw Error('DELETION_LEASE_CHANGED');}
 identityDeleted(requestId:string,lease:string){this.assertLease(requestId,lease);this.db.prepare('UPDATE account_deletion_requests SET identity_deleted_at_ms=COALESCE(identity_deleted_at_ms,?) WHERE request_id=? AND lease=?').run(this.time(),requestId,lease);}
 /** Pinned hashes/receipts only; no UID, token, session or content is persisted here. */
 executionJournal(requestId:string):DeletionExecutionJournal|null{
  this.row(requestId);const row=this.db.prepare('SELECT * FROM account_deletion_journal WHERE request_id=?').get(requestId) as {manifest:string;identity_sha256:string;personal_inventory:string;steps:string}|undefined;
  if(!row)return null;const stored=JSON.parse(row.personal_inventory);
  return {manifest:JSON.parse(row.manifest),identitySha256:row.identity_sha256,personalInventory:stored.personalInventory,replayGuards:stored.replayGuards,externalReceipts:stored.externalReceipts,steps:JSON.parse(row.steps)};
 }
 prepareExecution(requestId:string,lease:string,journal:DeletionExecutionJournal){this.db.transaction(()=>{
  this.assertLease(requestId,lease);if(this.executionJournal(requestId))throw Error('DELETION_JOURNAL_EXISTS');
  if(journal.manifest.requestId!==requestId||journal.manifest.accountId!==this.row(requestId)?.account_id||!/^[a-f0-9]{64}$/.test(journal.identitySha256)||Object.keys(journal.steps).length)throw Error('DELETION_JOURNAL_INVALID');
  this.db.prepare('INSERT INTO account_deletion_journal VALUES(?,?,?,?,?)').run(requestId,JSON.stringify(journal.manifest),journal.identitySha256,JSON.stringify({personalInventory:journal.personalInventory,replayGuards:journal.replayGuards,externalReceipts:journal.externalReceipts}),'{}');
 }).immediate();}
 externalReceipt(requestId:string,lease:string,phase:'preflight'|'verified',proofs:DeletionExternalProof[]){this.db.transaction(()=>{
  this.assertLease(requestId,lease);const j=this.executionJournal(requestId);if(!j)throw Error('DELETION_JOURNAL_INVALID');
  j.externalReceipts[phase]=proofs;
  this.db.prepare('UPDATE account_deletion_journal SET personal_inventory=? WHERE request_id=?').run(JSON.stringify({personalInventory:j.personalInventory,replayGuards:j.replayGuards,externalReceipts:j.externalReceipts}),requestId);
 }).immediate();}
 executionStep(requestId:string,lease:string,step:string,state:'started'|'done'){this.db.transaction(()=>{
  this.assertLease(requestId,lease);const j=this.executionJournal(requestId);if(!j||!/^[a-z-]{1,64}$/.test(step))throw Error('DELETION_JOURNAL_INVALID');
  if(j.steps[step]==='done')return;j.steps[step]=state;
  this.db.prepare('UPDATE account_deletion_journal SET steps=? WHERE request_id=?').run(JSON.stringify(j.steps),requestId);
 }).immediate();}
 complete(requestId:string,lease:string){this.assertLease(requestId,lease);if(this.row(requestId)?.identity_deleted_at_ms==null)throw Error('DELETION_IDENTITY_PENDING');
  const journal=this.executionJournal(requestId);if(!journal||!journal.externalReceipts.verified||['fenced','ai-reports','account-ai','account-service','allowances','credit-packs','subscriptions','accounts','verified'].some(s=>journal.steps[s]!=='done'))throw Error('DELETION_VERIFICATION_PENDING');
  this.db.prepare("UPDATE account_deletion_requests SET state='completed',completed_at_ms=?,lease=NULL,lease_until_ms=NULL WHERE request_id=? AND lease=?").run(this.time(),requestId,lease);return receipt(this.row(requestId)!);}
 retry(requestId:string,lease:string){this.db.prepare("UPDATE account_deletion_requests SET state='requested',lease=NULL,lease_until_ms=NULL WHERE request_id=? AND lease=? AND state='processing'").run(requestId,lease);}
 /** Completed request metadata follows the existing 24-hour security-history horizon. Pending requests are never silently dropped. */
 purgeCompleted(){const removed=this.db.prepare("DELETE FROM account_deletion_requests WHERE state='completed' AND completed_at_ms<=?").run(this.time()-24*60*60_000).changes;checkpointPrivateStore(this.db);return removed;}
 close(){this.db.close();}
}
