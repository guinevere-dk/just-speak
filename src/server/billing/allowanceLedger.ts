import {checkpointPrivateStore} from '../accounts/privateStoreCleanup';
import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import { lstatSync, realpathSync } from 'fs';
import { basename, dirname, isAbsolute, parse, resolve } from 'path';
import { freeAllowancePeriod, AllowanceView } from '../../commerce/billing/allowancePolicy';
import type { BillingPrincipal } from './subscriptionService';
import type { SubscriptionView } from '../../commerce/billing/contracts';
import type {BillingDeletionInventory} from './creditPackLedger';

const APP_ID=0x56414c59;
const SQL={
  allowance_accounts:`CREATE TABLE allowance_accounts (account_id TEXT PRIMARY KEY NOT NULL, enrolled_at INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 0)`,
  allowance_periods:`CREATE TABLE allowance_periods (account_id TEXT NOT NULL REFERENCES allowance_accounts(account_id), period_id TEXT NOT NULL,
    plan TEXT NOT NULL CHECK(plan IN('free','paid')), total INTEGER NOT NULL CHECK(total IN(3,33)), available INTEGER NOT NULL CHECK(available BETWEEN 0 AND total),
    starts_at INTEGER NOT NULL, expires_at INTEGER NOT NULL CHECK(expires_at>starts_at), purchase_ref TEXT, verified_at INTEGER, eligible INTEGER NOT NULL CHECK(eligible IN(0,1)),
    PRIMARY KEY(account_id,period_id), UNIQUE(purchase_ref,period_id))`,
  allowance_jobs:`CREATE TABLE allowance_jobs (account_id TEXT NOT NULL, job_id TEXT NOT NULL, period_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
    revision INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN('reserved','committed','released')), result_id TEXT, result_sha256 TEXT,
    PRIMARY KEY(account_id,job_id), UNIQUE(result_id), FOREIGN KEY(account_id,period_id) REFERENCES allowance_periods(account_id,period_id),
    CHECK((state='committed' AND result_id IS NOT NULL AND result_sha256 IS NOT NULL) OR (state!='committed' AND result_id IS NULL AND result_sha256 IS NULL)))`,
};
const REVOCATIONS='CREATE TABLE allowance_revocations (purchase_ref TEXT NOT NULL,period_id TEXT NOT NULL,PRIMARY KEY(purchase_ref,period_id))';
type Period={account_id:string;period_id:string;plan:'free'|'paid';total:number;available:number;starts_at:number;expires_at:number;purchase_ref:string|null;verified_at:number|null;eligible:number};
type Job={account_id:string;job_id:string;period_id:string;fingerprint:string;revision:number;state:'reserved'|'committed'|'released';result_id:string|null;result_sha256:string|null};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,160}$/.test(v);
const deletionHash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
/** Local integration candidate only. Not mounted by runGateway; explicit account AI factories use it.
 * All principal/snapshot inputs belong to the verified SERVER authority, not request JSON.
 * One host/local disk. No learning/beta/commerce database is opened or migrated. */
export class SqliteAllowanceLedger {
  private readonly db:Database.Database;
  constructor(path:string,rootPath:string,private readonly now:()=>number=Date.now) {
    const root=resolve(rootPath),file=resolve(path);
    const unsafe=(p:string)=>{try{const s=lstatSync(p);return !s.isFile()||s.isSymbolicLink()||s.nlink>1;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;return false;}};
    if(!isAbsolute(path)||!isAbsolute(rootPath)||root===parse(root).root||basename(file)!=='allowances.sqlite'||dirname(file)!==root
      ||realpathSync(root)!==root||['','-wal','-shm','-journal'].some(s=>unsafe(file+s)))throw Error('INVALID_ALLOWANCE_PATH');
    this.db=new Database(file);
    try {
      this.db.pragma('busy_timeout=5000');this.db.pragma('foreign_keys=ON');
      this.db.transaction(()=>{
        const objects=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
        const app=this.db.pragma('application_id',{simple:true}),version=this.db.pragma('user_version',{simple:true});
        const matches=(expected:Record<string,string>)=>objects.length===Object.keys(expected).length&&objects.every(o=>o.type==='table'&&Object.hasOwn(expected,o.name)
          &&o.sql.replace(/\s+/g,' ').trim()===expected[o.name].replace(/\s+/g,' ').trim());
        if(app===0&&version===0&&!objects.length){Object.values(SQL).forEach(s=>this.db.exec(s));this.db.exec(REVOCATIONS);this.db.pragma(`application_id=${APP_ID}`);this.db.pragma('user_version=2');}
        else if(app===APP_ID&&version===1&&matches(SQL)){this.db.exec(REVOCATIONS);this.db.pragma('user_version=2');}
        else if(app!==APP_ID||version!==2||!matches({...SQL,allowance_revocations:REVOCATIONS}))throw Error('NOT_ALLOWANCE_DATABASE');
        if(this.db.pragma('integrity_check',{simple:true})!=='ok'||(this.db.pragma('foreign_key_check') as unknown[]).length)throw Error('ALLOWANCE_INTEGRITY_FAILED');
      }).immediate();
      this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');this.db.pragma('secure_delete=ON');
    }catch(e){this.db.close();throw e;}
  }
  private time(){const n=this.now();if(!Number.isSafeInteger(n)||n<0)throw Error('ALLOWANCE_CLOCK_INVALID');return n;}
  private account(p:BillingPrincipal){
    const n=this.time(),a=p.account;
    if(a.kind!=='signed_in'||!id(a.identity.accountId)||!id(a.session.sessionId)||!a.identity.subject||!['firebase','google'].includes(a.identity.provider)
      ||a.session.accountId!==a.identity.accountId||a.session.revoked!==false||!Number.isSafeInteger(a.session.expiresAtMs)||a.session.expiresAtMs<=n)throw Error('ACCOUNT_REQUIRED');
    return a.identity.accountId;
  }
  private row(account:string,period:string){return this.db.prepare('SELECT * FROM allowance_periods WHERE account_id=? AND period_id=?').get(account,period) as Period|undefined;}
  private job(account:string,job:string){return this.db.prepare('SELECT * FROM allowance_jobs WHERE account_id=? AND job_id=?').get(account,job) as Job|undefined;}
  private owner(account:string){const r=this.db.prepare('SELECT * FROM allowance_accounts WHERE account_id=?').get(account) as {enrolled_at:number;revision:number}|undefined;if(!r)throw Error('ACCOUNT_REQUIRED');return r;}
  enroll(p:BillingPrincipal){const account=this.account(p);this.db.prepare('INSERT OR IGNORE INTO allowance_accounts(account_id,enrolled_at) VALUES(?,?)').run(account,this.time());}
  /** No legacy balances are converted. Reviewed expired periods retain job IDs;
   * unexpired entitlements or unresolved paid work always require manual review. */
  creditMigration(p:BillingPrincipal,allowExpiredPaidHistory=false){const account=this.account(p);this.enroll(p);
    if(this.hasPaidRecords(account)&&(!allowExpiredPaidHistory||this.db.prepare("SELECT 1 FROM allowance_periods WHERE account_id=? AND plan='paid' AND expires_at>? LIMIT 1").get(account,this.time())||this.db.prepare("SELECT 1 FROM allowance_jobs j JOIN allowance_periods p USING(account_id,period_id) WHERE j.account_id=? AND p.plan='paid' AND j.state='reserved' LIMIT 1").get(account)))throw Error('BILLING_MIGRATION_REVIEW_REQUIRED');
    return {enrolledAtMs:this.owner(account).enrolled_at,jobs:this.db.prepare('SELECT * FROM allowance_jobs WHERE account_id=?').all(account) as Job[]};
  }
  invalidateAccount(account:string){if(!id(account))throw Error('ACCOUNT_REQUIRED');this.db.transaction(()=>{
    this.db.prepare('UPDATE allowance_accounts SET revision=revision+1 WHERE account_id=?').run(account);
    this.db.prepare("UPDATE allowance_periods SET eligible=0 WHERE account_id=? AND plan='paid'").run(account);
  }).immediate();}
  withholdPaid(p:BillingPrincipal){const account=this.account(p);this.db.prepare("UPDATE allowance_periods SET eligible=0 WHERE account_id=? AND plan='paid'").run(account);}
  /** Stable provider renewal key is mandatory. Expiry extension/grace alone MUST NOT create another grant.
   * Caller runs this synchronously inside the subscription source-store ticket guard. */
  reconcilePaid(p:BillingPrincipal,s:Readonly<SubscriptionView>,providerPeriodKey:string){
    if(!/^play_[a-f0-9]{64}$/.test(s.purchaseRef)||!id(providerPeriodKey)||!Number.isSafeInteger(s.expiresAtMs)||!Number.isSafeInteger(s.verifiedAtMs))throw Error('ALLOWANCE_EVIDENCE_INVALID');
    const account=this.account(p),n=this.time(),period='paid:'+providerPeriodKey;
    if(s.verifiedAtMs>n||n-s.verifiedAtMs>30_000)throw Error('ALLOWANCE_EVIDENCE_STALE');
    this.db.transaction(()=>{
      this.owner(account);
      if(this.purchaseBlocked(s.purchaseRef,period))throw Error('PURCHASE_REVOKED');
      const foreign=this.db.prepare('SELECT account_id FROM allowance_periods WHERE purchase_ref=? AND account_id!=?').get(s.purchaseRef,account);
      if(foreign)throw Error('PURCHASE_ACCOUNT_MISMATCH');
      const old=this.row(account,period);
      if(old&&old.purchase_ref!==s.purchaseRef)throw Error('ALLOWANCE_EVIDENCE_INVALID');
      const eligible=s.eligible&&['active','canceled','grace'].includes(s.state)&&s.expiresAtMs>n;
      this.db.prepare("UPDATE allowance_periods SET eligible=0 WHERE account_id=? AND purchase_ref=?").run(account,s.purchaseRef);
      if(old){this.db.prepare('UPDATE allowance_periods SET expires_at=?,verified_at=?,eligible=? WHERE account_id=? AND period_id=?')
        .run(eligible?s.expiresAtMs:old.expires_at,s.verifiedAtMs,Number(eligible),account,period);return;}
      if(!eligible)return;
      const active=this.db.prepare("SELECT 1 FROM allowance_periods WHERE account_id=? AND plan='paid' AND eligible=1 AND expires_at>?").get(account,n);
      if(active)throw Error('MULTIPLE_PAID_PERIODS_UNSUPPORTED');
      const prior=this.db.prepare("SELECT MAX(expires_at) expiry FROM allowance_periods WHERE account_id=? AND plan='paid'").get(account) as {expiry:number|null};
      const free=freeAllowancePeriod(this.owner(account).enrolled_at,n);
      if(this.db.prepare("SELECT 1 FROM allowance_jobs WHERE account_id=? AND state='reserved'").get(account))throw Error('ALLOWANCE_JOBS_PENDING');
      // A resumed subscription after a genuinely new free window includes that window's usage.
      // Renewal of a previous paid window must not deduct historical free usage a second time.
      const includeFree=prior.expiry===null||free.startsAtMs>=prior.expiry;
      const spent=includeFree?(this.db.prepare("SELECT COUNT(*) n FROM allowance_jobs WHERE account_id=? AND period_id=? AND state!='released'").get(account,free.periodId) as {n:number}).n:0;
      this.db.prepare('INSERT INTO allowance_periods VALUES(?,?,?,?,?,?,?,?,?,?)').run(account,period,'paid',33,Math.max(0,33-spent),n,s.expiresAtMs,s.purchaseRef,s.verifiedAtMs,1);
    }).immediate();
  }
  private current(account:string):Period {
    const n=this.time(),owner=this.owner(account);
    const paid=this.db.prepare("SELECT * FROM allowance_periods WHERE account_id=? AND plan='paid' AND expires_at>? ORDER BY eligible DESC,starts_at DESC,period_id DESC LIMIT 1").get(account,n) as Period|undefined;
    // An unavailable/stale paid state cannot silently become a second free allowance.
    if(paid){if(!paid.eligible||paid.verified_at===null||paid.verified_at>n||n-paid.verified_at>30_000)throw Error('ALLOWANCE_REVERIFY_REQUIRED');return paid;}
    const free=freeAllowancePeriod(owner.enrolled_at,n);
    const overlap=this.db.prepare("SELECT MAX(expires_at) expiry FROM allowance_periods WHERE account_id=? AND plan='paid' AND expires_at>?").get(account,free.startsAtMs) as {expiry:number|null};
    if(overlap.expiry!==null)return {account_id:account,period_id:free.periodId,plan:'free',total:3,available:0,
      starts_at:free.startsAtMs,expires_at:free.expiresAtMs,purchase_ref:null,verified_at:null,eligible:1};
    // A paid period already included this window's free uses. Expose exhaustion
    // without a new grant or a login-blocking exception. No row is inserted or
    // changed for that exhausted view; reserve still fails with zero available.
    this.db.prepare('INSERT OR IGNORE INTO allowance_periods VALUES(?,?,?,?,?,?,?,?,?,?)').run(account,free.periodId,'free',3,3,free.startsAtMs,free.expiresAtMs,null,null,1);
    return this.row(account,free.periodId)!;
  }
  status(p:BillingPrincipal):AllowanceView {return this.db.transaction(()=>{
    const r=this.current(this.account(p));return {plan:r.plan,total:r.total,remaining:r.available,renewsAtMs:r.expires_at,exhausted:r.available===0};
  }).immediate();}
  purchaseBlocked(ref:string,period='*'){return !!this.db.prepare("SELECT 1 FROM allowance_revocations WHERE purchase_ref=? AND period_id IN('*',?)").get(ref,period);}
  /** Delivery evidence only. A background ACK retry may not mint/revive credits. */
  hasDeliveredPurchase(account:string,ref:string,periodKey:string){
    if(!id(account)||!/^play_[a-f0-9]{64}$/.test(ref)||!(/^[a-f0-9]{64}$/).test(periodKey))return false;
    return !!this.db.prepare("SELECT 1 FROM allowance_periods WHERE account_id=? AND period_id=? AND purchase_ref=? AND plan='paid' AND total=33").get(account,'paid:'+periodKey,ref);
  }
  withholdAccount(account:string){if(!id(account))throw Error('ACCOUNT_REQUIRED');this.db.prepare("UPDATE allowance_periods SET eligible=0 WHERE account_id=? AND plan='paid'").run(account);}
  /** Only server-verified voided/revoked purchase processing calls this. No refund/payment action. */
  revokePurchase(ref:string,period='*'){
    if(!/^play_[a-f0-9]{64}$/.test(ref)||(period!=='*'&&!/^paid:[a-f0-9]{64}$/.test(period)))throw Error('ALLOWANCE_EVIDENCE_INVALID');
    this.db.transaction(()=>{
      if(!this.db.prepare('INSERT OR IGNORE INTO allowance_revocations VALUES(?,?)').run(ref,period).changes)return;
      this.db.prepare('UPDATE allowance_accounts SET revision=revision+1 WHERE account_id IN(SELECT account_id FROM allowance_periods WHERE purchase_ref=?)').run(ref);
      this.db.prepare("UPDATE allowance_periods SET eligible=0 WHERE purchase_ref=? AND (?='*' OR period_id=?)").run(ref,period,period);
    }).immediate();
  }
  jobInfo(p:BillingPrincipal,jobId:string){
    const account=this.account(p),job=this.job(account,jobId);
    if(!job)return null;const period=this.row(account,job.period_id)!;
    return {...job,purchaseRef:period.purchase_ref};
  }
  /** Internal reconciliation only: no expired app session is fabricated. */
  jobForSettlement(accountId:string,jobId:string){
    if(!id(accountId)||!id(jobId))throw Error('INVALID_ALLOWANCE_JOB');
    const job=this.job(accountId,jobId);if(!job)return null;
    return {...job,accountId,jobId,purchaseRef:this.row(accountId,job.period_id)!.purchase_ref};
  }
  reservedJobs(after?:string,limit=100){
    if(!Number.isSafeInteger(limit)||limit<1||limit>100||after!==undefined&&!/^[A-Za-z0-9_:-]{1,160}\|[A-Za-z0-9_:-]{1,160}$/.test(after))throw Error('INVALID_ALLOWANCE_JOB');
    return this.db.prepare("SELECT account_id AS accountId,job_id AS jobId FROM allowance_jobs WHERE state='reserved' AND (account_id || '|' || job_id)>? ORDER BY account_id || '|' || job_id LIMIT ?").all(after??'',limit) as {accountId:string;jobId:string}[];
  }
  /** Apply the result journal's immutable decision to the ORIGINAL period.
   * Reserve already decremented available; committing never decrements twice.
   * Releasing a revoked period cannot restore its purchased allowance. */
  settleJob(accountId:string,jobId:string,decision:'commit'|'release',resultId?:string,sha256?:string):'committed'|'released'|'missing'{
    if(!id(accountId)||!id(jobId)||!['commit','release'].includes(decision))throw Error('INVALID_ALLOWANCE_JOB');
    return this.db.transaction(()=>{
      const job=this.job(accountId,jobId);if(!job)return 'missing';
      if(job.state==='released')return 'released';
      if(decision==='commit'&&(!/^res_[a-f0-9]{32}$/.test(resultId??'')||!/^[a-f0-9]{64}$/.test(sha256??'')))throw Error('INVALID_RESULT_RECEIPT');
      if(job.state==='committed'){
        if(decision==='commit'&&(job.result_id!==resultId||job.result_sha256!==sha256))throw Error('RESULT_IDEMPOTENCY_CONFLICT');
        return 'committed';
      }
      const period=this.row(accountId,job.period_id)!;
      const revoked=period.purchase_ref!==null&&this.purchaseBlocked(period.purchase_ref,job.period_id);
      if(decision==='release'||revoked||job.revision!==this.owner(accountId).revision){
        this.db.prepare("UPDATE allowance_jobs SET state='released' WHERE account_id=? AND job_id=? AND state='reserved'").run(accountId,jobId);
        if(!revoked)this.db.prepare('UPDATE allowance_periods SET available=MIN(total,available+1) WHERE account_id=? AND period_id=?').run(accountId,job.period_id);
        return 'released';
      }
      this.db.prepare("UPDATE allowance_jobs SET state='committed',result_id=?,result_sha256=? WHERE account_id=? AND job_id=? AND state='reserved'").run(resultId,sha256,accountId,jobId);return 'committed';
    }).immediate();
  }
  assertReserved(p:BillingPrincipal,jobId:string){
    this.db.transaction(()=>{const account=this.account(p),job=this.job(account,jobId);
      if(!job||job.state!=='reserved'||job.revision!==this.owner(account).revision||this.current(account).period_id!==job.period_id)throw Error('ALLOWANCE_ADMISSION_STALE');
    }).immediate();
  }
  reserve(p:BillingPrincipal,jobId:string,fingerprint:string){
    if(!id(jobId)||!/^[a-f0-9]{64}$/.test(fingerprint))throw Error('INVALID_ALLOWANCE_JOB');
    return this.db.transaction(()=>{
      const account=this.account(p),old=this.job(account,jobId);
      if(old){if(old.fingerprint!==fingerprint)throw Error('IDEMPOTENCY_CONFLICT');return {kind:'replay' as const,state:old.state,resultId:old.result_id};}
      const r=this.current(account);
      if(r.available===0)throw Error('ALLOWANCE_EXHAUSTED');
      if(this.db.prepare('UPDATE allowance_periods SET available=available-1 WHERE account_id=? AND period_id=? AND available>0').run(account,r.period_id).changes!==1)throw Error('ALLOWANCE_EXHAUSTED');
      this.db.prepare('INSERT INTO allowance_jobs VALUES(?,?,?,?,?,?,?,?)').run(account,jobId,r.period_id,fingerprint,this.owner(account).revision,'reserved',null,null);
      return {kind:'admitted' as const,state:'reserved' as const,resultId:null};
    }).immediate();
  }
  /** Trusted result owner retains the payload first. Persist the receipt and charge in one transaction. */
  complete(p:BillingPrincipal,jobId:string,resultId:string,sha256:string){
    if(!/^res_[a-f0-9]{32}$/.test(resultId)||!/^[a-f0-9]{64}$/.test(sha256))throw Error('INVALID_RESULT_RECEIPT');
    return this.db.transaction(()=>{
      const account=this.account(p),job=this.job(account,jobId);if(!job)throw Error('UNKNOWN_JOB');
      if(job.state==='committed'){if(job.result_id!==resultId||job.result_sha256!==sha256)throw Error('RESULT_IDEMPOTENCY_CONFLICT');return {resultId:job.result_id};}
      if(job.state!=='reserved'||job.revision!==this.owner(account).revision)throw Error('ALLOWANCE_ADMISSION_STALE');
      const current=this.current(account);if(current.period_id!==job.period_id)throw Error('ALLOWANCE_PERIOD_EXPIRED');
      this.db.prepare("UPDATE allowance_jobs SET state='committed',result_id=?,result_sha256=? WHERE account_id=? AND job_id=?").run(resultId,sha256,account,jobId);return {resultId};
    }).immediate();
  }
  /** Only a trusted dispatcher may release proven non-dispatch or terminal invalid output.
   * A retained/committed success or uncertain provider timeout must never be released. */
  releaseUndispatched(account:string,jobId:string){this.db.transaction(()=>{
    const job=this.job(account,jobId);if(!job||job.state!=='reserved')return;
    this.db.prepare("UPDATE allowance_jobs SET state='released' WHERE account_id=? AND job_id=?").run(account,jobId);
    this.db.prepare('UPDATE allowance_periods SET available=MIN(total,available+1) WHERE account_id=? AND period_id=?').run(account,job.period_id);
  }).immediate();}
  hasPaidRecords(accountId:string){if(!id(accountId))throw Error('ACCOUNT_REQUIRED');return !!this.db.prepare('SELECT 1 FROM allowance_periods WHERE account_id=? AND purchase_ref IS NOT NULL LIMIT 1').get(accountId);}
  /** Source evidence only. Expiry is not a legal closure date; the coordinator
   * requires independent closure/retention proof before permitting erasure. */
  deletionInventory(accountId:string):BillingDeletionInventory {
    if(!id(accountId))throw Error('ACCOUNT_REQUIRED');
    return this.db.transaction(():BillingDeletionInventory=>{
      const accounts=this.db.prepare('SELECT * FROM allowance_accounts WHERE account_id=?').all(accountId);
      const periods=this.db.prepare('SELECT * FROM allowance_periods WHERE account_id=? ORDER BY period_id').all(accountId) as Period[];
      const jobs=this.db.prepare('SELECT * FROM allowance_jobs WHERE account_id=? ORDER BY job_id').all(accountId) as Job[];
      const revocations=this.db.prepare('SELECT * FROM allowance_revocations WHERE purchase_ref IN(SELECT purchase_ref FROM allowance_periods WHERE account_id=?) ORDER BY purchase_ref,period_id').all(accountId);
      const groups=[['allowance_accounts',accounts],['allowance_periods',periods],['allowance_paid_periods',periods.filter(p=>p.purchase_ref!==null)],['allowance_jobs',jobs],['allowance_revocations',revocations]] as const;
      const scopes=groups.map(([scope,rows])=>({scope,count:rows.length,digest:deletionHash(rows)}));
      const blockers:string[]=[];
      if(jobs.some(j=>j.state==='reserved'))blockers.push('ALLOWANCE_JOBS_PENDING');
      if(periods.some(p=>p.purchase_ref!==null&&p.expires_at>this.time()))blockers.push('ALLOWANCE_PAID_PERIOD_UNRESOLVED');
      const transactions=periods.filter(p=>p.purchase_ref!==null).map(p=>({source:'allowance_periods',id:deletionHash(['allowance_periods',p.purchase_ref,p.period_id]),purchaseRef:p.purchase_ref!,
        document:JSON.stringify({purchaseRef:p.purchase_ref,periodId:p.period_id,total:p.total,available:p.available,startsAtMs:p.starts_at,expiresAtMs:p.expires_at,
          verifiedAtMs:p.verified_at,revoked:this.purchaseBlocked(p.purchase_ref!,p.period_id),committedUses:jobs.filter(j=>j.period_id===p.period_id&&j.state==='committed').length})}));
      return {scope:'allowances',digest:deletionHash(scopes),rowCount:accounts.length+periods.length+jobs.length,scopes,blockers,transactions};
    }).immediate();
  }
  eraseRetainedAccount(accountId:string,expectedDigest:string){
    if(!id(accountId)||!/^[a-f0-9]{64}$/.test(expectedDigest))throw Error('ACCOUNT_DELETION_INVENTORY_INVALID');
    this.db.transaction(()=>{
      const inventory=this.deletionInventory(accountId);if(inventory.rowCount===0)return;
      if(inventory.digest!==expectedDigest)throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
      if(inventory.blockers.length)throw Error('ACCOUNT_DELETION_UNRESOLVED_BILLING');
      const refs=this.db.prepare('SELECT DISTINCT purchase_ref FROM allowance_periods WHERE account_id=? AND purchase_ref IS NOT NULL').all(accountId) as {purchase_ref:string}[];
      // Keep a token-only replay denial independently of erased account/period rows.
      for(const row of refs)this.db.prepare("INSERT OR IGNORE INTO allowance_revocations VALUES(?,'*')").run(row.purchase_ref);
      this.db.prepare('DELETE FROM allowance_jobs WHERE account_id=?').run(accountId);
      this.db.prepare('DELETE FROM allowance_periods WHERE account_id=?').run(accountId);
      this.db.prepare('DELETE FROM allowance_accounts WHERE account_id=?').run(accountId);
    }).immediate();checkpointPrivateStore(this.db);
  }
  deleteFreeAccount(accountId:string){
    if(!id(accountId))throw Error('ACCOUNT_REQUIRED');
    this.db.transaction(()=>{
      if(this.hasPaidRecords(accountId))throw Error('ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED');
      this.db.prepare('DELETE FROM allowance_jobs WHERE account_id=?').run(accountId);
      this.db.prepare('DELETE FROM allowance_periods WHERE account_id=?').run(accountId);
      this.db.prepare('DELETE FROM allowance_accounts WHERE account_id=?').run(accountId);
    }).immediate();
    checkpointPrivateStore(this.db);
  }
  close(){this.db.close();}
}
