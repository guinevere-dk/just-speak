import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {join} from 'path';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {SubscriptionView} from '../../src/commerce/billing/contracts';
import {freeAllowancePeriod} from '../../src/commerce/billing/allowancePolicy';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {binding,principal} from './billingFixtures';

export const MONEY_NOW=Date.UTC(2026,9,30,12);
const HISTORICAL_START=Date.UTC(2026,8,1,12),HISTORICAL_END=Date.UTC(2026,9,1,12);
const fingerprint='a'.repeat(64);
// Synthetic, in-memory keys only. They are never written to a manifest or log.
const billingKey=()=>Buffer.alloc(32,111),resultKey=()=>Buffer.alloc(32,112);
export const packOwner=(credits:number)=>'snapshot-pack-'+credits;
export const packToken=(credits:number)=>'synthetic-snapshot-pack-'+credits;
export const debtOwner='snapshot-refund-debt',debtToken='synthetic-snapshot-refund-debt';
export const freeOwner='snapshot-free-unused';
export const legacyOwners=['legacy-free','legacy-expired','legacy-revoked','legacy-active','legacy-canceled','legacy-migrated'] as const;
export const legacyToken=(owner:string)=>'synthetic-subscription-'+owner;
export const legacyKey=(owner:string)=>createHash('sha256').update('synthetic-period-'+owner).digest('hex');

/** Four real stores, no provider clients or operational paths. */
export class SnapshotMoney {
  now=MONEY_NOW;
  readonly allowances:SqliteAllowanceLedger;
  readonly subscriptions:SqliteSubscriptionStore;
  readonly credits:SqliteCreditPackLedger;
  readonly results:SqliteAccountAiResults;
  constructor(readonly root:string){
    this.allowances=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>this.now);
    this.subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,billingKey(),()=>this.now);
    this.credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,billingKey(),()=>this.now,this.allowances,true);
    this.results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,resultKey(),86400000,()=>this.now);
  }
  principal(owner:string){const p=principal(owner);if(p.account.kind==='signed_in')p.account.session.expiresAtMs=this.now+3600000;return p;}
  spend(owner:string,job:string,ledger:SqliteAllowanceLedger|SqliteCreditPackLedger=this.credits){
    const p=this.principal(owner);ledger.reserve(p,job,fingerprint);
    this.results.claim(owner,job,'synthetic-session','answer_generation','answer_generation',fingerprint);
    const receipt=this.results.retain(owner,job,'answer_generation',{schema_version:'1.0',status:'ready',answer:'Synthetic snapshot answer.'});
    ledger.complete(p,job,receipt.resultId,receipt.sha256);
    this.results.markSettlementApplied(owner,job,'committed');return receipt;
  }
  subscription(owner:string,state:SubscriptionView['state'],expiresAtMs:number){
    const token=legacyToken(owner),snapshot:SubscriptionView={purchaseRef:purchaseReference(token),productId:'fixture-subscription',basePlanId:'fixture-monthly',state,
      expiresAtMs,verifiedAtMs:this.now,eligible:['active','canceled','grace'].includes(state)&&expiresAtMs>this.now,acknowledgementPending:false,allowancePeriodKey:legacyKey(owner)};
    this.subscriptions.registerAccount(owner);
    const ticket=this.subscriptions.begin(owner,token);
    if(!this.subscriptions.publish(ticket,token,binding,snapshot))throw Error('SYNTHETIC_PUBLICATION_FAILED');
    if(state==='revoked')this.allowances.revokePurchase(snapshot.purchaseRef);
    else if(!this.subscriptions.reconcile(ticket,()=>{this.allowances.reconcilePaid(this.principal(owner),snapshot,legacyKey(owner));return undefined;}))throw Error('SYNTHETIC_RECONCILIATION_FAILED');
    return snapshot;
  }
  seed(){
    // Historical rows are produced before the current credit-pack enrollment.
    this.now=HISTORICAL_START;
    for(const owner of legacyOwners)this.allowances.enroll(this.principal(owner));
    this.spend('legacy-free','legacy-free-final',this.allowances);
    for(const owner of ['legacy-expired','legacy-revoked','legacy-migrated']){
      this.subscription(owner,'active',HISTORICAL_END);
      this.spend(owner,'legacy-paid-final',this.allowances);
    }
    this.now=MONEY_NOW;
    this.subscription('legacy-expired','expired',HISTORICAL_END);
    this.subscription('legacy-migrated','expired',HISTORICAL_END);
    this.subscription('legacy-revoked','revoked',HISTORICAL_END);
    for(const owner of ['legacy-active','legacy-canceled']){
      this.subscription(owner,owner==='legacy-active'?'active':'canceled',Date.UTC(2026,10,30,12));
      this.spend(owner,'legacy-current-final',this.allowances);
    }
    // Preserve old receipts while the normal TTL removes old encrypted payloads.
    this.results.purgeExpired();
    for(const owner of legacyOwners)this.allowances.status(this.principal(owner));
    this.credits.enroll(this.principal('legacy-migrated'));
    this.credits.grant(this.principal('legacy-migrated'),'synthetic-migrated-current-pack',CREDIT_PACKS[0].productId,'{}');
    this.spend('legacy-migrated','current-after-migration');
    for(const pack of CREDIT_PACKS){
      const owner=packOwner(pack.credits),p=this.principal(owner),token=packToken(pack.credits);
      this.credits.enroll(p);this.credits.grant(p,token,pack.productId,JSON.stringify({synthetic:true,credits:pack.credits}));
      if(pack.credits!==30)this.credits.consumed(purchaseReference(token));
      else{this.credits.discoverPurchase(token);this.credits.recordRecovery(purchaseReference(token),'retry','CONSUMPTION_PENDING');}
      // Three free completions, then a paid completion; unused paid balance remains.
      for(let i=0;i<4;i++)this.spend(owner,'pack-use-'+i);
      this.credits.reserve(p,'pack-reserved',fingerprint);this.results.observeJob(owner,'pack-reserved');
    }
    this.credits.enroll(this.principal(freeOwner));
    this.credits.enroll(this.principal(debtOwner));
    this.credits.grant(this.principal(debtOwner),debtToken,CREDIT_PACKS[0].productId,'{"synthetic":true}');
    this.credits.consumed(purchaseReference(debtToken));
    for(let i=0;i<5;i++)this.spend(debtOwner,'debt-use-'+i);
    this.credits.discoverPurchase(debtToken);this.credits.recordRecovery(purchaseReference(debtToken),'purchased','GRANTED');
    for(const state of ['retry','pending','blocked'] as const){const token='synthetic-inbox-'+state;this.credits.discoverPurchase(token);this.credits.recordRecovery(purchaseReference(token),state,'SYNTHETIC_'+state.toUpperCase());}
  }
  refund(){this.credits.revokePurchase(purchaseReference(debtToken));}
  close(){this.results.close();this.credits.close();this.subscriptions.close();this.allowances.close();}
}

type Job={account_id:string;job_id:string;period_id:string;purchase_ref?:string|null;fingerprint:string;state:string;result_id:string|null;result_sha256:string|null};
type Period={account_id:string;period_id:string;plan:string;total:number;available:number;starts_at:number;expires_at:number;purchase_ref:string|null;verified_at:number|null;eligible:number};
type Purchase={purchase_ref:string;account_id:string;product_id:string;credits:number};
type Subscription={purchase_ref:string;account_id:string;bound:number;verified:number;snapshot:string|null};
type Settlement={account_id:string;job_id:string;decision:string;result_id:string|null;sha256:string|null;applied:number;outcome:string|null};
const identity=(r:{account_id:string;job_id:string})=>JSON.stringify([r.account_id,r.job_id]);

/** Fixture-domain validation, deliberately read-only while SnapshotLab holds locks.
 * It is not a production restore adapter and cannot establish external watermarks. */
export function validateSnapshotMoney(root:string){
  const opened=['allowances','subscriptions','credit-packs','account-ai'].map(name=>new Database(join(root,name+'.sqlite'),{readonly:true,fileMustExist:true}));
  const [allowances,subscriptions,credits,results]=opened;
  try{
    const periods=allowances.prepare('SELECT * FROM allowance_periods').all() as Period[];
    const legacyJobs=allowances.prepare('SELECT * FROM allowance_jobs').all() as Job[];
    const creditJobs=credits.prepare('SELECT * FROM credit_jobs').all() as Job[];
    const purchases=credits.prepare('SELECT * FROM credit_purchases').all() as Purchase[];
    const subscriptionRows=subscriptions.prepare('SELECT * FROM billing_subscriptions WHERE bound=1').all() as Subscription[];
    const settlements=results.prepare('SELECT * FROM ai_settlements').all() as Settlement[];
    const revoked=(p:Period)=>!!allowances.prepare("SELECT 1 FROM allowance_revocations WHERE purchase_ref=? AND period_id IN('*',?)").get(p.purchase_ref,p.period_id);
    for(const p of periods){
      if(p.plan==='free'){
        const account=allowances.prepare('SELECT enrolled_at FROM allowance_accounts WHERE account_id=?').get(p.account_id) as {enrolled_at:number};
        const expected=freeAllowancePeriod(account.enrolled_at,p.starts_at);
        if(p.total!==3||p.purchase_ref!==null||p.verified_at!==null||p.period_id!==expected.periodId||p.expires_at!==expected.expiresAtMs)throw Error('LEGACY_FREE_PERIOD_CONFLICT');
      }else{
        const source=subscriptionRows.find(s=>s.purchase_ref===p.purchase_ref);
        if(!source)throw Error('LEGACY_SUBSCRIPTION_MISSING');
        if(source.account_id!==p.account_id)throw Error('LEGACY_SUBSCRIPTION_OWNER_CONFLICT');
        if(!source.snapshot)throw Error('LEGACY_SUBSCRIPTION_SNAPSHOT_CONFLICT');
        const snapshot=JSON.parse(source.snapshot) as SubscriptionView;
        if(snapshot.purchaseRef!==p.purchase_ref||p.total!==33||!Number.isSafeInteger(p.verified_at)||p.verified_at! > snapshot.verifiedAtMs)throw Error('LEGACY_SUBSCRIPTION_SNAPSHOT_CONFLICT');
        const current=p.period_id==='paid:'+snapshot.allowancePeriodKey;
        if(current){
          const entitled=source.verified===1&&snapshot.eligible&&['active','canceled','grace'].includes(snapshot.state)&&snapshot.expiresAtMs>MONEY_NOW;
          if((p.verified_at!==snapshot.verifiedAtMs&&snapshot.state!=='revoked')||p.eligible!==Number(entitled)||(entitled&&p.expires_at!==snapshot.expiresAtMs))throw Error('LEGACY_PERIOD_SNAPSHOT_CONFLICT');
          if(snapshot.state==='revoked'&&!revoked(p))throw Error('LEGACY_REVOCATION_MISSING');
        }else if(p.eligible)throw Error('LEGACY_STALE_PERIOD');
        if(revoked(p)&&p.eligible)throw Error('LEGACY_REVOKED_PERIOD_ACTIVE');
      }
      const spent=legacyJobs.filter(j=>j.account_id===p.account_id&&j.period_id===p.period_id&&j.state!=='released').length;
      // Existing paid grants can include free uses from the overlapping free period.
      let inherited=0;
      if(p.plan==='paid'){
        const account=allowances.prepare('SELECT enrolled_at FROM allowance_accounts WHERE account_id=?').get(p.account_id) as {enrolled_at:number};
        const free=freeAllowancePeriod(account.enrolled_at,p.starts_at);
        const previous=periods.filter(q=>q.account_id===p.account_id&&q.plan==='paid'&&q.starts_at<p.starts_at);
        if(!previous.length||free.startsAtMs>=Math.max(...previous.map(q=>q.expires_at)))inherited=legacyJobs.filter(j=>j.account_id===p.account_id&&j.period_id===free.periodId&&j.state!=='released').length;
      }
      const expected=p.total-spent-inherited;
      if(p.available>expected||!revoked(p)&&p.available!==expected)throw Error('LEGACY_BALANCE_CONFLICT');
    }
    for(const source of subscriptionRows){
      const snapshot=JSON.parse(source.snapshot!) as SubscriptionView;
      if(snapshot.purchaseRef!==source.purchase_ref||!snapshot.allowancePeriodKey||!periods.some(p=>p.account_id===source.account_id&&p.purchase_ref===source.purchase_ref&&p.period_id==='paid:'+snapshot.allowancePeriodKey))throw Error('LEGACY_CURRENT_PERIOD_MISSING');
    }
    for(const purchase of purchases){const pack=CREDIT_PACKS.find(p=>p.productId===purchase.product_id);if(pack?.credits!==purchase.credits)throw Error('CREDIT_PRODUCT_CONFLICT');}
    for(const job of creditJobs){
      if(job.purchase_ref){const purchase=purchases.find(p=>p.purchase_ref===job.purchase_ref);if(!purchase||purchase.account_id!==job.account_id||job.period_id!=='pack:'+job.purchase_ref)throw Error('CREDIT_PURCHASE_OWNER_CONFLICT');}
      const legacy=legacyJobs.find(j=>identity(j)===identity(job));
      if(legacy){
        // Migration intentionally keeps the same legacy job in both stores, with
        // null credit purchase_ref. Do not mistake this for a second charge.
        if(job.purchase_ref!==null||['period_id','fingerprint','state','result_id','result_sha256'].some(key=>job[key as keyof Job]!==legacy[key as keyof Job]))throw Error('LEGACY_IMPORTED_JOB_CONFLICT');
      }else if(job.purchase_ref===null&&!/^free:\d+$/.test(job.period_id))throw Error('LEGACY_IMPORTED_JOB_MISSING');
    }
    const allJobs=[...legacyJobs,...creditJobs];
    for(const job of allJobs){
      const settlement=settlements.find(s=>identity(s)===identity(job));
      if(job.state==='committed'&&(!settlement||settlement.applied!==1||settlement.outcome!=='committed'||settlement.decision!=='commit'||settlement.result_id!==job.result_id||settlement.sha256!==job.result_sha256))throw Error('MONEY_JOB_RECEIPT_CONFLICT');
    }
    for(const settlement of settlements.filter(s=>s.applied===1)){
      const jobs=allJobs.filter(j=>identity(j)===identity(settlement));
      if(!jobs.length||jobs.some(j=>j.state!==settlement.outcome)||settlement.outcome==='committed'&&jobs.some(j=>j.result_id!==settlement.result_id||j.result_sha256!==settlement.sha256))throw Error('MONEY_SETTLEMENT_JOB_CONFLICT');
    }
  }finally{for(const db of opened.reverse())db.close();}
}

/** Exact raw-table evidence, including ciphertext, with stable row ordering. */
export function moneyRows(root:string){
  return Object.fromEntries(['allowances','subscriptions','credit-packs','account-ai'].map(name=>{
    const db=new Database(join(root,name+'.sqlite'),{readonly:true,fileMustExist:true});
    try{const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as {name:string}[];
      return [name,Object.fromEntries(tables.map(({name:table})=>[table,db.prepare('SELECT * FROM '+table).all().map(row=>JSON.stringify(row)).sort()]))];
    }finally{db.close();}
  }));
}
