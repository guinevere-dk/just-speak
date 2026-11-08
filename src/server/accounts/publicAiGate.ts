import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {lstatSync,realpathSync} from 'fs';
import {basename,dirname,isAbsolute,resolve,parse} from 'path';

export type PublicAiGatePolicy={approvalId:string;currency:string;validFromMs:number;validUntilMs:number;
  dailyMicros:number;monthlyMicros:number;maxConcurrent:number;failureThreshold:number};
const int=(v:unknown,min=0):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min;
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const ID=0x56504737;
const SQL={
  control:"CREATE TABLE control (id INTEGER PRIMARY KEY CHECK(id=1),policy TEXT NOT NULL,paused INTEGER NOT NULL,reason TEXT NOT NULL,revision INTEGER NOT NULL,last_ms INTEGER NOT NULL,failures INTEGER NOT NULL)",
  periods:"CREATE TABLE periods (period TEXT PRIMARY KEY,total INTEGER NOT NULL CHECK(total>=0))",
  attempts:"CREATE TABLE attempts (ref TEXT PRIMARY KEY,amount INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN('pending','success','failure')),created INTEGER NOT NULL)",
};
export function validatePublicAiGatePolicy(v:unknown):PublicAiGatePolicy{
  const p=v as PublicAiGatePolicy;
  if(!p||Object.keys(p).sort().join(',')!==['approvalId','currency','validFromMs','validUntilMs','dailyMicros','monthlyMicros','maxConcurrent','failureThreshold'].sort().join(',')
    ||!/^approval_[A-Za-z0-9_-]{1,80}$/.test(p.approvalId)||!/^[A-Z]{3}$/.test(p.currency)
    ||!int(p.validFromMs)||!int(p.validUntilMs,1)||p.validUntilMs>8640000000000000||p.validUntilMs<=p.validFromMs
    ||!int(p.dailyMicros,1)||!int(p.monthlyMicros,p.dailyMicros)||!int(p.maxConcurrent,1)||p.maxConcurrent>32
    ||!int(p.failureThreshold,1)||p.failureThreshold>100)throw Error('PUBLIC_AI_POLICY_INVALID');
  return JSON.parse(JSON.stringify(p));
}
export function publicAiGatePolicyFromEnv(env:Readonly<Record<string,string|undefined>>){
  const raw=env.VERORY_PUBLIC_AI_GATE_JSON;
  if(raw===undefined){if(env.VERORY_PRODUCT_MODE==='PUBLIC')throw Error('PUBLIC_BUDGET_REQUIRED');return undefined;}
  try{if(raw.length>4096)throw Error();return validatePublicAiGatePolicy(JSON.parse(raw));}
  catch{throw Error('PUBLIC_AI_POLICY_INVALID');}
}
/** Opt-in, local single-disk authority shared by every account worker. Never an
 * invoice cap or a provider-wide cap. New/empty databases start PAUSED. Budget is
 * never returned after admission, even on errors. No TTL frees uncertain work.
 * No HTTP/admin credentials, customer data or deployment side effects here. */
export class SqlitePublicAiGate{
  private db:Database.Database;private policy:PublicAiGatePolicy;private policyHash:string;
  constructor(path:string,root:string,policy:PublicAiGatePolicy,private now=Date.now){
    this.policy=validatePublicAiGatePolicy(policy);this.policyHash=digest(this.policy);
    if(!isAbsolute(path)||!isAbsolute(root)||root===parse(root).root||resolve(path)!==path||resolve(root)!==root||realpathSync(root)!==root||dirname(path)!==root||basename(path)!=='public-ai-gate.sqlite')throw Error('PUBLIC_AI_PATH_INVALID');
    for(const suffix of ['','-wal','-shm','-journal'])try{const s=lstatSync(path+suffix);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1)throw Error('PUBLIC_AI_PATH_INVALID');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
    this.db=new Database(path);
    try{this.db.pragma('busy_timeout=5000');this.db.transaction(()=>{
      const objects=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
      const id=this.db.pragma('application_id',{simple:true}),version=this.db.pragma('user_version',{simple:true});
      if(!objects.length&&id===0&&version===0){Object.values(SQL).forEach(s=>this.db.exec(s));this.db.prepare("INSERT INTO control VALUES(1,?,1,'initial_hold',0,0,0)").run(this.policyHash);this.db.pragma('application_id='+ID);this.db.pragma('user_version=1');}
      else if(id!==ID||version!==1||objects.length!==3||objects.some(o=>o.type!=='table'||o.sql!==(SQL as Record<string,string>)[o.name]))throw Error('PUBLIC_AI_SCHEMA_INVALID');
      if(this.db.pragma('integrity_check',{simple:true})!=='ok'||this.control()?.policy!==this.policyHash)throw Error('PUBLIC_AI_POLICY_OR_INTEGRITY_CONFLICT');
    }).immediate();this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');}catch(e){this.db.close();throw e;}
  }
  private control(){return this.db.prepare('SELECT * FROM control WHERE id=1').get() as {policy:string;paused:number;reason:string;revision:number;last_ms:number;failures:number};}
  private time(){const n=this.now(),c=this.control();if(!int(n)||n<c.last_ms||n<this.policy.validFromMs||n>=this.policy.validUntilMs)throw Error('PUBLIC_AI_CLOCK_OR_APPROVAL_INVALID');return n;}
  private pending(){return (this.db.prepare("SELECT count(*) n FROM attempts WHERE state='pending'").get() as {n:number}).n;}
  private total(period:string){return (this.db.prepare('SELECT total FROM periods WHERE period=?').get(period) as {total:number}|undefined)?.total??0;}
  private pause(reason:string){this.db.prepare('UPDATE control SET paused=1,reason=?,revision=revision+1 WHERE id=1').run(reason);}
  reserve(ref:string,amount:number){
    if(!/^[a-f0-9]{64}$/.test(ref)||!int(amount,1))throw Error('PUBLIC_AI_INPUT_INVALID');
    const result=this.db.transaction(()=>{
      const n=this.time(),c=this.control(),previous=this.db.prepare('SELECT amount FROM attempts WHERE ref=?').get(ref) as {amount:number}|undefined;
      if(previous){if(previous.amount!==amount)throw Error('PUBLIC_AI_REPLAY_CONFLICT');return 'replay';}
      if(c.paused)return 'paused';
      const date=new Date(n).toISOString(),periods=[['d:'+date.slice(0,10),this.policy.dailyMicros],['m:'+date.slice(0,7),this.policy.monthlyMicros]] as const;
      for(const [period,limit] of periods){const total=this.total(period);if(!int(total)||total>limit||amount>limit-total){this.pause(period[0]==='d'?'daily_cap':'monthly_cap');return 'cap';}}
      if(this.pending()>=this.policy.maxConcurrent)return 'concurrency';
      for(const [period] of periods)this.db.prepare('INSERT INTO periods VALUES(?,?) ON CONFLICT(period) DO UPDATE SET total=total+excluded.total').run(period,amount);
      this.db.prepare("INSERT INTO attempts VALUES(?,?,'pending',?)").run(ref,amount,n);
      this.db.prepare('UPDATE control SET last_ms=? WHERE id=1').run(n);return 'admitted';
    }).immediate();
    if(result==='replay')return false;
    if(result!=='admitted')throw Error('PUBLIC_AI_'+result.toUpperCase());return true;
  }
  /** Only trusted terminal provider telemetry. Unknown outcomes keep their slot.
   * Failure closes the socket's slot but retains its entire budget liability. */
  finish(ref:string,outcome:unknown){
    if(!/^[a-f0-9]{64}$/.test(ref)||!['success','failure','unknown'].includes(outcome as string))throw Error('PUBLIC_AI_OUTCOME_INVALID');
    this.db.transaction(()=>{
      const row=this.db.prepare('SELECT state FROM attempts WHERE ref=?').get(ref) as {state:string}|undefined;
      if(!row)throw Error('PUBLIC_AI_ATTEMPT_REQUIRED');
      if(row.state!=='pending'){if(outcome!==row.state){this.pause('outcome_conflict');}return;}
      if(outcome==='unknown'){this.pause('unknown_outcome');return;}
      this.db.prepare('UPDATE attempts SET state=? WHERE ref=?').run(outcome,ref);
      const failures=outcome==='failure'?this.control().failures+1:0;
      this.db.prepare('UPDATE control SET failures=? WHERE id=1').run(failures);
      if(failures>=this.policy.failureThreshold)this.pause('failure_burst');
    }).immediate();
  }
  halt(){this.db.transaction(()=>this.pause('operator_stop')).immediate();}
  /** Privileged local adapter only. Callers must establish operator identity and
   * approved reconciliation externally. No automatic recovery/HTTP mutation. */
  resume(expectedRevision:number,approvalId:string){
    this.db.transaction(()=>{
      const n=this.time(),c=this.control();
      if(!int(expectedRevision)||c.revision!==expectedRevision||!c.paused||approvalId!==this.policy.approvalId||this.pending()!==0||c.reason==='outcome_conflict')throw Error('PUBLIC_AI_RESUME_DENIED');
      const date=new Date(n).toISOString();if(this.total('d:'+date.slice(0,10))>=this.policy.dailyMicros||this.total('m:'+date.slice(0,7))>=this.policy.monthlyMicros)throw Error('PUBLIC_AI_RESUME_DENIED');
      this.db.prepare("UPDATE control SET paused=0,reason='running',revision=revision+1,last_ms=?,failures=0 WHERE id=1").run(n);
    }).immediate();
  }
  snapshot(){
    return this.db.transaction(()=>{const n=this.time(),date=new Date(n).toISOString(),c=this.control(),daily=this.total('d:'+date.slice(0,10)),monthly=this.total('m:'+date.slice(0,7)),pending=this.pending();
      return {paused:!!c.paused,reason:c.reason,revision:c.revision,currency:this.policy.currency,dailyReservedMicros:daily,monthlyReservedMicros:monthly,pending,
        alerts:[...(daily/this.policy.dailyMicros>=.8?['daily_80_percent']:[]),...(monthly/this.policy.monthlyMicros>=.8?['monthly_80_percent']:[]),...(pending>=this.policy.maxConcurrent?['concurrency_full']:[]),...(c.paused?[c.reason]:[])],delivery:'not_sent' as const};}).deferred();
  }
  /** No identity/IP/UID is collected. A failed account transaction may consume
   * a slot conservatively; deleting an account never restores this counter. */
  admitSignup(hourLimit:number,dayLimit:number){
    if(!int(hourLimit,1)||!int(dayLimit,hourLimit)||dayLimit>10000)throw Error('PUBLIC_SIGNUP_POLICY_INVALID');
    this.db.transaction(()=>{const n=this.time(),date=new Date(n).toISOString();
      if(this.control().paused)throw Error('PUBLIC_AI_PAUSED');
      const buckets=[['signup-h:'+date.slice(0,13),hourLimit],['signup-d:'+date.slice(0,10),dayLimit]] as const;
      if(buckets.some(([key,limit])=>this.total(key)>=limit))throw Error('PUBLIC_SIGNUP_RATE_LIMIT');
      for(const [key] of buckets)this.db.prepare('INSERT INTO periods VALUES(?,1) ON CONFLICT(period) DO UPDATE SET total=total+1').run(key);
      this.db.prepare('UPDATE control SET last_ms=? WHERE id=1').run(n);
    }).immediate();
  }
  /** Exact logical state, including policy, pending work and admission counts.
   * Used only inside an independently serialized witness transaction. Never
   * expose rows to clients or treat this local digest as an external witness. */
  stateDigest(){return this.db.transaction(()=>{
    const hash=createHash('sha256');
    for(const sql of ['SELECT * FROM control ORDER BY id','SELECT * FROM periods ORDER BY period','SELECT * FROM attempts ORDER BY ref']){
      hash.update(sql);for(const row of this.db.prepare(sql).iterate())hash.update(JSON.stringify(row)+'\n');
    }
    return hash.digest('hex');
  }).deferred();}
  close(){this.db.close();}
}
