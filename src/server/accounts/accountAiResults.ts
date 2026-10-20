import {checkpointPrivateStore} from './privateStoreCleanup';
import Database from 'better-sqlite3';
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'crypto';
import {lstatSync,realpathSync} from 'fs';
import {basename,dirname,isAbsolute,parse,resolve} from 'path';
import type {BetaOperation} from '../betaStore';
const APP_ID=0x56415259;
const SQL={
  ai_flows:`CREATE TABLE ai_flows (account_id TEXT NOT NULL,job_id TEXT NOT NULL,session_id TEXT NOT NULL,final_operation TEXT NOT NULL,PRIMARY KEY(account_id,job_id))`,
  ai_stages:`CREATE TABLE ai_stages (account_id TEXT NOT NULL,job_id TEXT NOT NULL,operation TEXT NOT NULL,fingerprint TEXT NOT NULL,
    state TEXT NOT NULL CHECK(state IN('dispatched','retained','failed')),result_id TEXT,sha256 TEXT,payload BLOB,expires_at INTEGER,
    PRIMARY KEY(account_id,job_id,operation),FOREIGN KEY(account_id,job_id) REFERENCES ai_flows(account_id,job_id),
    CHECK((state='retained' AND result_id IS NOT NULL AND sha256 IS NOT NULL AND payload IS NOT NULL AND expires_at IS NOT NULL)
      OR(state!='retained' AND result_id IS NULL AND sha256 IS NULL AND payload IS NULL AND expires_at IS NULL)))`,
};
const EXPIRATIONS=`CREATE TABLE ai_expired_stages (account_id TEXT NOT NULL,job_id TEXT NOT NULL,operation TEXT NOT NULL,expired_at_ms INTEGER NOT NULL,PRIMARY KEY(account_id,job_id,operation),FOREIGN KEY(account_id,job_id) REFERENCES ai_flows(account_id,job_id))`;
type Stage={fingerprint:string;state:'dispatched'|'retained'|'failed';result_id:string|null;sha256:string|null;payload:Buffer|null;expires_at:number|null};
/** Encrypted account-owned result/dispatch journal. No raw audio or request bodies.
 * Transcription/generation outputs are encrypted and cleared at their TTL.
 * Runtime key and retention policy MUST be explicitly approved/provisioned; no env/default activation. */
export class SqliteAccountAiResults {
  private readonly db:Database.Database;private readonly key:Buffer;
  private cleanupPending=true;
  private readonly timers=new Set<ReturnType<typeof setInterval>>();
  constructor(path:string,rootPath:string,key:Buffer,private readonly retentionMs:number,private readonly now=Date.now){
    const root=resolve(rootPath),file=resolve(path),unsafe=(p:string)=>{try{const s=lstatSync(p);return !s.isFile()||s.isSymbolicLink()||s.nlink>1;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;return false;}};
    if(!Buffer.isBuffer(key)||key.length!==32||!Number.isSafeInteger(retentionMs)||retentionMs<1||retentionMs>86400000)throw Error('ACCOUNT_RESULT_CONFIGURATION_REQUIRED');
    if(!isAbsolute(path)||!isAbsolute(rootPath)||root===parse(root).root||basename(file)!=='account-ai.sqlite'||dirname(file)!==root||realpathSync(root)!==root
      ||['','-wal','-shm','-journal'].some(s=>unsafe(file+s)))throw Error('INVALID_ACCOUNT_RESULT_PATH');
    this.key=Buffer.from(key);this.db=new Database(file);
    try{this.db.pragma('busy_timeout=5000');this.db.pragma('foreign_keys=ON');this.db.transaction(()=>{
      const rows=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
      const app=this.db.pragma('application_id',{simple:true}),version=this.db.pragma('user_version',{simple:true});
      const matches=(definitions:Record<string,string>)=>rows.length===Object.keys(definitions).length&&rows.every(r=>r.type==='table'&&Object.hasOwn(definitions,r.name)&&r.sql.replace(/\s+/g,' ').trim()===definitions[r.name].replace(/\s+/g,' ').trim());
      if(app===0&&version===0&&!rows.length){Object.values(SQL).forEach(s=>this.db.exec(s));this.db.exec(EXPIRATIONS);this.db.pragma(`application_id=${APP_ID}`);this.db.pragma('user_version=2');}
      else if(app===APP_ID&&version===1&&matches(SQL)){this.db.exec(EXPIRATIONS);this.db.pragma('user_version=2');}
      else if(app!==APP_ID||version!==2||!matches({...SQL,ai_expired_stages:EXPIRATIONS}))throw Error('NOT_ACCOUNT_RESULT_DATABASE');
      if(this.db.pragma('integrity_check',{simple:true})!=='ok'||(this.db.pragma('foreign_key_check') as unknown[]).length)throw Error('ACCOUNT_RESULT_INTEGRITY_FAILED');
    }).immediate();this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');this.db.pragma('secure_delete=ON');this.purgeExpired();}
    catch(e){this.db.close();this.key.fill(0);throw e;}
  }
  /** Remove content, hash and recovery ID, retaining only a non-redispatch marker. */
  purgeExpired(){const removed=this.db.transaction(()=>{
    const now=this.now();if(!Number.isSafeInteger(now)||now<0)throw Error('ACCOUNT_RESULT_CONFIGURATION_REQUIRED');
    this.db.prepare("INSERT OR IGNORE INTO ai_expired_stages SELECT account_id,job_id,operation,expires_at FROM ai_stages WHERE state='retained' AND expires_at<=?").run(now);
    return this.db.prepare("UPDATE ai_stages SET state='failed',fingerprint='',result_id=NULL,sha256=NULL,payload=NULL,expires_at=NULL WHERE state='retained' AND expires_at<=?").run(now).changes;
  }).immediate();
    if(removed)this.cleanupPending=true;
    if(this.cleanupPending&&!this.db.inTransaction){checkpointPrivateStore(this.db,'ACCOUNT_RESULT_CLEANUP_PENDING');this.cleanupPending=false;}
    return removed;
  }
  startExpiryCleanup(intervalMs=60000,onFailure:()=>void=()=>{}){
    if(!Number.isSafeInteger(intervalMs)||intervalMs<1||intervalMs>60000)throw Error('ACCOUNT_RESULT_CONFIGURATION_REQUIRED');
    const run=()=>{try{this.purgeExpired();}catch{try{onFailure();}catch{/* Never leak content or crash from diagnostics. */}}};
    run();const timer=setInterval(run,intervalMs);timer.unref();this.timers.add(timer);
    return ()=>{clearInterval(timer);this.timers.delete(timer);};
  }
  deleteAccount(accountId:string){
    if(!/^[A-Za-z0-9_:-]{1,160}$/.test(accountId))throw Error('ACCOUNT_REQUIRED');
    const removed=this.db.transaction(()=>{
      this.db.prepare('DELETE FROM ai_expired_stages WHERE account_id=?').run(accountId);
      const removed=this.db.prepare('DELETE FROM ai_stages WHERE account_id=?').run(accountId).changes;
      this.db.prepare('DELETE FROM ai_flows WHERE account_id=?').run(accountId);return removed;
    }).immediate();
    this.cleanupPending=true;checkpointPrivateStore(this.db);this.cleanupPending=false;return removed;
  }
  private expired(a:string,j:string,o:BetaOperation){return !!this.db.prepare('SELECT 1 FROM ai_expired_stages WHERE account_id=? AND job_id=? AND operation=?').get(a,j,o);}
  private row(a:string,j:string,o:BetaOperation){return this.db.prepare('SELECT * FROM ai_stages WHERE account_id=? AND job_id=? AND operation=?').get(a,j,o) as Stage|undefined;}
  check(a:string,j:string,session:string,final:BetaOperation,committed:boolean){
    const flow=this.db.prepare('SELECT * FROM ai_flows WHERE account_id=? AND job_id=?').get(a,j) as {session_id:string;final_operation:string}|undefined;
    if(flow&&(flow.final_operation!==final||(!committed&&flow.session_id!==session)))throw Error('ACCOUNT_RESULT_CONFLICT');
  }
  stage(a:string,j:string,o:BetaOperation,fingerprint:string){this.purgeExpired();if(this.expired(a,j,o))return 'expired' as const;const r=this.row(a,j,o);if(r&&r.fingerprint!==fingerprint)throw Error('ACCOUNT_RESULT_CONFLICT');return r?.state??null;}
  /** The durable dispatch marker is written BEFORE provider invocation. A crash leaves pending, never redispatch permission. */
  claim(a:string,j:string,session:string,final:BetaOperation,o:BetaOperation,fingerprint:string){return this.db.transaction(()=>{
    this.check(a,j,session,final,false);
    if(this.row(a,j,o))return false;
    this.db.prepare('INSERT OR IGNORE INTO ai_flows VALUES(?,?,?,?)').run(a,j,session,final);
    this.db.prepare("INSERT INTO ai_stages VALUES(?,?,?,?,'dispatched',NULL,NULL,NULL,NULL)").run(a,j,o,fingerprint);return true;
  }).immediate();}
  retain(a:string,j:string,o:BetaOperation,output:unknown){
    const text=JSON.stringify(output);if(!text||Buffer.byteLength(text)>262144)throw Error('ACCOUNT_RESULT_INVALID');
    const resultId='res_'+randomBytes(16).toString('hex'),sha256=createHash('sha256').update(text).digest('hex');
    const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',this.key,nonce);cipher.setAAD(Buffer.from(JSON.stringify([a,j,o,resultId])));
    const payload=Buffer.concat([cipher.update(text,'utf8'),cipher.final()]),encrypted=Buffer.concat([nonce,cipher.getAuthTag(),payload]);
    if(this.db.prepare("UPDATE ai_stages SET state='retained',result_id=?,sha256=?,payload=?,expires_at=? WHERE account_id=? AND job_id=? AND operation=? AND state='dispatched'")
      .run(resultId,sha256,encrypted,this.now()+this.retentionMs,a,j,o).changes!==1)throw Error('ACCOUNT_RESULT_CONFLICT');
    return {resultId,sha256};
  }
  recover(a:string,j:string,o:BetaOperation){
    this.purgeExpired();if(this.expired(a,j,o))throw Error('ACCOUNT_RESULT_EXPIRED');
    const r=this.row(a,j,o);if(!r||r.state!=='retained')throw Error('ACCOUNT_RESULT_PENDING');
    if(r.expires_at!<=this.now())throw Error('ACCOUNT_RESULT_EXPIRED');
    try{const p=r.payload!,cipher=createDecipheriv('aes-256-gcm',this.key,p.subarray(0,12));cipher.setAuthTag(p.subarray(12,28));cipher.setAAD(Buffer.from(JSON.stringify([a,j,o,r.result_id])));
      const text=Buffer.concat([cipher.update(p.subarray(28)),cipher.final()]).toString('utf8');if(createHash('sha256').update(text).digest('hex')!==r.sha256)throw Error();
      return {output:JSON.parse(text),resultId:r.result_id!,sha256:r.sha256!};
    }catch{throw Error('ACCOUNT_RESULT_UNAVAILABLE');}
  }
  recoveryStage(a:string,j:string,o:BetaOperation){
    this.purgeExpired();const flow=this.db.prepare('SELECT final_operation FROM ai_flows WHERE account_id=? AND job_id=?').get(a,j) as {final_operation:string}|undefined;
    if(flow&&flow.final_operation!=='answer_generation')throw Error('ACCOUNT_RESULT_CONFLICT');
    return {flow:!!flow,state:this.expired(a,j,o)?'expired' as const:this.row(a,j,o)?.state??null};
  }
  /** An authenticated same-owner continuation may hand off an ASR-only flow.
   * Never rebind a dispatched final operation or grant redispatch permission. */
  resumeTranscribed(a:string,j:string,session:string,assertCurrent:()=>void){this.purgeExpired();this.db.transaction(()=>{
    assertCurrent();const final=this.row(a,j,'answer_generation');
    if(final)throw Error('ACCOUNT_RESULT_PENDING');
    this.recover(a,j,'transcription');assertCurrent();
    if(this.db.prepare("UPDATE ai_flows SET session_id=? WHERE account_id=? AND job_id=? AND final_operation='answer_generation'").run(session,a,j).changes!==1)throw Error('ACCOUNT_RESULT_CONFLICT');
    assertCurrent();
  }).immediate();}
  /** Terminal validated failure, or proof that safety admission failed before dispatch. No timeout inference. */
  fail(a:string,j:string,o:BetaOperation){this.db.prepare("UPDATE ai_stages SET state='failed' WHERE account_id=? AND job_id=? AND operation=? AND state='dispatched'").run(a,j,o);}
  close(){for(const timer of this.timers)clearInterval(timer);this.timers.clear();this.db.close();this.key.fill(0);}
}
