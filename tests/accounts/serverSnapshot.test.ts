import Database from 'better-sqlite3';
import {join,resolve,sep} from 'path';import {tmpdir} from 'os';
import {readFileSync,writeFileSync,rmSync,copyFileSync,readdirSync,linkSync,renameSync} from 'fs';
import {SnapshotLab} from '../helpers/snapshotLab';
import {openSnapshotManagedBudget,startSnapshotBudget,reserveSnapshotBudget} from '../helpers/snapshotManagedBudget';
import {ManagedAiBudget} from '../../src/server/accounts/managedAiBudget';
import {accountRecoveryInventory,assertAccountRecoveryInventory} from '../../src/server/accounts/accountRecoveryInventory';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {SqliteAccountDeletionRequests} from '../../src/server/accounts/accountDeletionRequests';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAiReports} from '../../src/server/accounts/aiReports';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {SubscriptionSales} from '../../src/server/billing/subscriptionSales';
import {SqliteStatutoryRetention} from '../../src/server/billing/statutoryRetention';
import {OperationsStore} from '../../src/server/admin/operationsStore';
import {BetaStore} from '../../src/server/betaStore';
import {CREDIT_PACKS,CREDIT_PACK_TERMS,CREDIT_PACK_TERMS_VERSION} from '../../src/commerce/billing/creditPacks';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {principal} from '../helpers/billingFixtures';
import {AccountDeletionExecutor} from '../../src/server/accounts/accountDeletionExecutor';
import {AccountDeletionEvidence,DELETION_EXTERNAL_SCOPES} from '../../src/server/accounts/accountDeletionEvidence';
let now=Date.UTC(2026,9,30);const account='va_00000000-0000-0000-0000-000000000001',fp='a'.repeat(64),key=Buffer.alloc(32,41);
let lab:SnapshotLab,opened:{close():void}[],credits:SqliteCreditPackLedger,results:SqliteAccountAiResults;
const p=()=>{const v=principal(account);if(v.account.kind==='signed_in')v.account.session.expiresAtMs=now+3600000;return v;};
function openAll(root:string,badKey=false){
 const stores=[new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now)),new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now),
 new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,()=>now),new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now),
 new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now),new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,key,()=>now),
 new SubscriptionSales(join(root,'subscription-sales.sqlite'),root,key,()=>now),new OperationsStore(join(root,'operations.sqlite'),root,()=>now),openSnapshotManagedBudget(root,()=>now)];opened.push(...stores);
 const c=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key,()=>now);opened.push(c);
 const a=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,42),86400000,()=>now);opened.push(a);
 const r=new SqliteAiReports(join(root,'ai-reports.sqlite'),root,Buffer.alloc(32,badKey?99:43),86400000,()=>now);opened.push(r);
 const l=new SqliteStatutoryRetention(join(root,'legal-records.sqlite'),root,Buffer.alloc(32,44),()=>now);opened.push(l);return {c,a,r,l};
}
function crossCheck(root:string){
 const a=new Database(join(root,'account-ai.sqlite'),{readonly:true}),c=new Database(join(root,'credit-packs.sqlite'),{readonly:true});
 try{for(const row of a.prepare("SELECT * FROM ai_settlements WHERE applied=1 AND outcome='committed'").all() as any[]){
  const job=c.prepare('SELECT * FROM credit_jobs WHERE account_id=? AND job_id=?').get(row.account_id,row.job_id) as any;
  if(!job||job.state!=='committed'||job.result_id!==row.result_id||job.result_sha256!==row.sha256)throw Error('CROSS_DB_CONFLICT');
 }}finally{a.close();c.close();}
 const databases=Object.fromEntries(['accounts','account-deletions','credit-packs','allowances','subscriptions'].map(n=>[n,new Database(join(root,n+'.sqlite'),{readonly:true})]));
 try{
  for(const r of databases['account-deletions'].prepare("SELECT * FROM account_deletion_requests WHERE state='completed'").all() as any[]){
   if(databases.accounts.prepare('SELECT 1 FROM accounts WHERE account_id=?').get(r.account_id))throw Error('DELETED_ACCOUNT_RESURRECTED');
   const j=databases['account-deletions'].prepare('SELECT * FROM account_deletion_journal WHERE request_id=?').get(r.request_id) as any;if(!j||JSON.parse(j.steps).verified!=='done')throw Error('DELETION_PROOF_MISSING');
   for(const guard of JSON.parse(j.personal_inventory).replayGuards){const table=guard.scope==='credit-packs'?'credit_revocations':guard.scope==='allowances'?'allowance_revocations':'billing_revocations';if(!databases[guard.scope].prepare('SELECT 1 FROM '+table+' WHERE purchase_ref=?').get(guard.purchaseRef))throw Error('TOMBSTONE_MISSING');}
  }
  for(const row of databases.subscriptions.prepare('SELECT * FROM billing_subscriptions WHERE bound=1').all() as any[]){
   const periods=databases.allowances.prepare('SELECT * FROM allowance_periods WHERE purchase_ref=?').all(row.purchase_ref) as any[];
   if(periods.some(p=>p.account_id!==row.account_id))throw Error('SUBSCRIPTION_OWNER_CONFLICT');
  }
 }finally{Object.values(databases).forEach(db=>db.close());}
}
beforeEach(()=>{now=Date.UTC(2026,9,30);lab=new SnapshotLab();opened=[];const s=openAll(lab.source);credits=s.c;results=s.a;credits.enroll(p());const budget=opened.find(v=>v instanceof ManagedAiBudget) as ManagedAiBudget;startSnapshotBudget(budget);budget.finish(reserveSnapshotBudget(budget,'real-settled'),'success');budget.setRunning('synthetic-snapshot-hold',budget.snapshot().policy.revision,false,()=>{});
 for(const [i,pack] of CREDIT_PACKS.entries()){const token='synthetic-token-'+i;credits.grant(p(),token,pack.productId,'{}');if(i!==2)credits.consumed(purchaseReference(token));}
 credits.discoverPurchase('synthetic-pending');credits.recordRecovery(purchaseReference('synthetic-pending'),'pending','PAYMENT_PENDING');
 credits.reserve(p(),'job',fp);results.claim(account,'job','session','answer_generation','answer_generation',fp);const r=results.retain(account,'job','answer_generation',{schema_version:'1.0',status:'ready',answer:'Synthetic answer.'});credits.complete(p(),'job',r.resultId,r.sha256);results.markSettlementApplied(account,'job','committed');
 credits.reserve(p(),'grace',fp);results.observeJob(account,'grace');credits.grant(p(),'synthetic-revoked',CREDIT_PACKS[0].productId,'{}');credits.consumed(purchaseReference('synthetic-revoked'));credits.revokePurchase(purchaseReference('synthetic-revoked'));
 s.r.receive(account,{requestId:'airq_'+'a'.repeat(32),kind:'answer',reason:'harmful',excerpt:'SYNTHETIC_PRIVATE_REPORT'});
 s.l.archive({id:'b'.repeat(64),accountId:account,category:'contract',occurredAtMs:now-1000,retentionStartAtMs:now,document:'SYNTHETIC_MINIMUM_LEGAL_RECORD'});lab.seal();
});
afterEach(()=>{for(const s of opened.reverse())s.close();if(!resolve(lab.root).startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_CLEANUP');rmSync(lab.root,{recursive:true,force:true});});
test('whole 13-store committed WAL set restores exact rows, balances, reservations, encrypted results and legal records',async()=>{
 const before=credits.status(p()),snapshot=await lab.snapshot(crossCheck),out=await lab.restore(snapshot,crossCheck);expect(out.productionApproval).toBe(false);
 const expected=accountRecoveryInventory({phase:'ai-approved',creditPacks:true,subscriptionSales:false,reports:true,operations:true,managedBudget:true},['subscription-sales','legal-records']);
 const manifest=JSON.parse(readFileSync(join(snapshot.directory,'manifest.json'),'utf8'));
 expect(assertAccountRecoveryInventory(expected,manifest.files.map((f:{name:string})=>f.name))).toEqual({scopeCount:13,productionApproval:false});
 const s=openAll(out.directory);expect(s.c.status(p())).toEqual(before);expect(s.c.recoveryDiagnostics()).toEqual(credits.recoveryDiagnostics());expect(s.c.pendingConsumptions()).toEqual(credits.pendingConsumptions());
 expect(s.a.recover(account,'job','answer_generation').output).toMatchObject({answer:'Synthetic answer.'});expect(s.c.purchaseBlocked(purchaseReference('synthetic-revoked'))).toBe(true);
 expect(s.l.readForAccount(account,'b'.repeat(64))?.document).toBe('SYNTHETIC_MINIMUM_LEGAL_RECORD');
 expect(readFileSync(join(snapshot.directory,'manifest.json'),'utf8')).not.toMatch(/synthetic-token|Synthetic answer|SYNTHETIC_PRIVATE_REPORT|SYNTHETIC_MINIMUM_LEGAL_RECORD/);
});
test('a writer cannot change any source while the entire set is fenced',async()=>{
 let blocked=false;await lab.snapshot(crossCheck,index=>{if(index!==0)return;const db=new Database(join(lab.source,'credit-packs.sqlite'));try{db.pragma('busy_timeout=0');expect(()=>db.prepare('UPDATE credit_accounts SET revision=revision+1').run()).toThrow(/locked/);blocked=true;}finally{db.close();}});expect(blocked).toBe(true);
});
test('active writer prevents a complete manifest',async()=>{const db=new Database(join(lab.source,'credit-packs.sqlite'));db.exec('BEGIN IMMEDIATE');try{await expect(lab.snapshot(crossCheck)).rejects.toThrow(/locked/);}finally{db.exec('ROLLBACK');db.close();}});
test('interruption leaves partial output without completion and keeps previous output byte-identical',async()=>{
 const first=await lab.snapshot(crossCheck),bytes=readFileSync(join(first.directory,'manifest.json'));
 await expect(lab.snapshot(crossCheck,()=>{throw Error('INJECTED_INTERRUPTION');})).rejects.toThrow('INJECTED_INTERRUPTION');
 expect(readFileSync(join(first.directory,'manifest.json'))).toEqual(bytes);expect((await lab.restore(first,crossCheck)).status).toBe('synthetic-verified');
});
test('repeat snapshots preserve old files and latest trusted generation rejects a pre-purchase rollback',async()=>{
 const first=await lab.snapshot(crossCheck);credits.grant(p(),'new-payment',CREDIT_PACKS[0].productId,'{}');await expect(lab.restore(first,crossCheck)).rejects.toThrow('POST_SNAPSHOT_WRITES_REQUIRE_REVIEW');const next=await lab.snapshot(crossCheck);
 expect(next.directory).not.toBe(first.directory);await expect(lab.restore(first,crossCheck)).rejects.toThrow('UNTRUSTED_OR_STALE_GENERATION');await expect(lab.restore(next,crossCheck)).resolves.toBeDefined();
});
test('same-generation source already inconsistent across final receipt/ledger is rejected',async()=>{
 const db=new Database(join(lab.source,'credit-packs.sqlite'));db.prepare("UPDATE credit_jobs SET result_sha256=? WHERE job_id='job'").run('c'.repeat(64));db.close();await expect(lab.snapshot(crossCheck)).rejects.toThrow('CROSS_DB_CONFLICT');
});
test.each(['mixed','corrupt','manifest','missing'] as const)('%s snapshot cannot restore',async kind=>{
 const first=await lab.snapshot(crossCheck);credits.invalidateAccount(account);const latest=await lab.snapshot(crossCheck),target=join(latest.directory,'credit-packs.sqlite');
 if(kind==='mixed')copyFileSync(join(first.directory,'credit-packs.sqlite'),target);
 if(kind==='corrupt')writeFileSync(target,'not SQLite');
 if(kind==='manifest')writeFileSync(join(latest.directory,'manifest.json'),'{}');
 if(kind==='missing')rmSync(target);
 await expect(lab.restore(latest,crossCheck)).rejects.toThrow();
});
test('wrong separate decryption key cannot validate the restored service constructors',async()=>{
 const snap=await lab.snapshot(crossCheck);await expect(lab.restore(snap,dir=>{crossCheck(dir);openAll(dir,true);})).rejects.toThrow(/KEY/);
});
test('schema drift, extra DB and hardlinks are not admitted as valid source',async()=>{
 const db=new Database(join(lab.source,'credit-packs.sqlite'));db.pragma('user_version=999');db.close();await expect(lab.snapshot(crossCheck)).rejects.toThrow('SCHEMA_CHANGED');
});
test('linked source file and unlisted database fail closed',async()=>{
 linkSync(join(lab.source,'credit-packs.sqlite'),join(lab.root,'extra-link'));await expect(lab.snapshot(crossCheck)).rejects.toThrow('UNSAFE_PATH');
});
test('completed and pending deletion journals survive; pre-deletion account resurrection is rejected',async()=>{
 const find=<T>(type:new(...args:any[])=>T)=>opened.find(s=>s instanceof type) as T;
 const accounts=find(SqliteAccountStore),requests=find(SqliteAccountDeletionRequests),retention=find(SqliteStatutoryRetention);
 const id='va_00000000-0000-0000-0000-000000000002';const db=new Database(join(lab.source,'accounts.sqlite'));
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?,NULL)').run(id,'https://securetoken.google.com/verory','synthetic-deleted','d'.repeat(64));db.close();
 const auth:any={account:{kind:'signed_in',identity:{accountId:id,provider:'firebase',issuer:'https://securetoken.google.com/verory',subject:'synthetic-deleted'},session:{accountId:id,revoked:false,expiresAtMs:now+60000}}};
 const request=requests.request(auth);const before=await lab.snapshot(crossCheck);
 const worker=new AccountDeletionExecutor({accounts,requests,results,reports:find(SqliteAiReports),participation:find(SqliteAccountServiceParticipation),allowances:find(SqliteAllowanceLedger),creditPacks:credits,subscriptions:find(SqliteSubscriptionStore),
 additionalStores:{managedBudget:find(ManagedAiBudget),subscriptionSales:find(SubscriptionSales)},operatorReview:{assertApproved(){}},executionAuthorized:true,exclusiveWriterLease:{assertHeld(){}},identity:{async erase(){}},evidence:new AccountDeletionEvidence(retention,()=>now),external:{
 preflight(input){return {...input,pendingObligations:0,operatorApprovalSha256:fp,legalApprovalSha256:fp,closures:[],externalProofs:DELETION_EXTERNAL_SCOPES.map(scope=>({scope,disposition:'not-present',artifactSha256:fp,approvalSha256:fp,checkedAtMs:now}))};},
 verify(input){return {...input,externalProofs:DELETION_EXTERNAL_SCOPES.map(scope=>({scope,disposition:'not-present',artifactSha256:fp,approvalSha256:fp,checkedAtMs:now}))};}}});
 // Global ownerless inbox intentionally blocks deletion. Resolve only synthetic
 // unrelated fixture before invoking the existing executor.
 const c=new Database(join(lab.source,'credit-packs.sqlite'));c.prepare('DELETE FROM credit_recoveries WHERE purchase_ref=?').run(purchaseReference('synthetic-pending'));c.close();
 expect((await worker.process(request.requestId)).status).toBe('completed');
 const pending=requests.request({...auth,account:{...auth.account,identity:{...auth.account.identity,accountId:account},session:{...auth.account.session,accountId:account}}});
 const latest=await lab.snapshot(crossCheck),restored=await lab.restore(latest,crossCheck);const req=new SqliteAccountDeletionRequests(join(restored.directory,'account-deletions.sqlite'),restored.directory,()=>now);opened.push(req);
 expect(req.executionJournal(request.requestId)?.steps.verified).toBe('done');expect(req.claim(pending.requestId)).toHaveProperty('lease');
 const restoredAccounts=new Database(join(restored.directory,'accounts.sqlite'),{readonly:true});expect(restoredAccounts.prepare('SELECT * FROM accounts WHERE account_id=?').get(id)).toBeUndefined();expect(restoredAccounts.prepare('SELECT * FROM account_deletion_fences').all()).toHaveLength(1);restoredAccounts.close();
 copyFileSync(join(before.directory,'accounts.sqlite'),join(latest.directory,'accounts.sqlite'));await expect(lab.restore(latest,crossCheck)).rejects.toThrow('MIXED_OR_CORRUPT_GENERATION');
 const resurrect=new Database(join(lab.source,'accounts.sqlite'));resurrect.prepare('INSERT INTO accounts VALUES(?,?,?,?,NULL)').run(id,'https://securetoken.google.com/verory','synthetic-deleted','d'.repeat(64));resurrect.close();await expect(lab.snapshot(crossCheck)).rejects.toThrow('DELETED_ACCOUNT_RESURRECTED');
});
test.each(['credit-packs','account-ai','account-deletions','subscriptions'] as const)('%s previous schema migrates before sealed snapshot',async name=>{
 for(const s of opened.reverse())s.close();opened=[];const db=new Database(join(lab.source,name+'.sqlite'));
 const tables={'credit-packs':['credit_recoveries'],'account-ai':['ai_settlements','ai_expired_stages'],'account-deletions':['account_deletion_journal','deletion_watermark'],subscriptions:['billing_revocations']}[name];
 for(const table of tables)db.exec('DROP TABLE '+table);db.pragma('user_version=1');db.close();const stores=openAll(lab.source);credits=stores.c;results=stores.a;lab.seal();
 const snap=await lab.snapshot(crossCheck);await expect(lab.restore(snap,crossCheck)).resolves.toHaveProperty('productionApproval',false);
});
test('disk capacity denial leaves source and personal fixture untouched',async()=>{
 const recording=join(lab.root,'personal-recording.fixture');writeFileSync(recording,'SYNTHETIC_ORIGINAL');const status=credits.status(p());
 const spy=jest.spyOn(require('fs'),'statfsSync').mockReturnValue({bavail:0,bsize:4096});
 try{await expect(lab.snapshot(crossCheck)).rejects.toThrow('SPACE_REQUIRED');}finally{spy.mockRestore();}
 expect(readFileSync(recording,'utf8')).toBe('SYNTHETIC_ORIGINAL');expect(credits.status(p())).toEqual(status);
});
test('unexpected additional store is not silently omitted',async()=>{
 const extra=new Database(join(lab.source,'unexpected.sqlite'));extra.close();await expect(lab.snapshot(crossCheck)).rejects.toThrow('INCOMPLETE_SET');
});

test.each(['entire-source','credit-packs.sqlite'] as const)('R4 source disaster %s never approves without independent watermarks',async missing=>{
 const snap=await lab.snapshot(crossCheck);for(const s of opened.reverse())s.close();opened=[];
 const source=missing==='entire-source'?lab.source:join(lab.source,missing),isolated=join(lab.root,'unavailable-fixture');
 if(!resolve(source).startsWith(lab.root+sep)||!resolve(isolated).startsWith(lab.root+sep))throw Error('UNSAFE_TEST_MOVE');
 renameSync(source,isolated);
 try{await expect(lab.restore(snap,crossCheck)).rejects.toThrow('NO_GO_REVIEW_REQUIRED_SOURCE_UNAVAILABLE');expect(readdirSync(lab.root).filter(n=>n.startsWith('restore-'))).toEqual([]);}
 finally{renameSync(isolated,source);}
});

test.each(['credit-packs','account-ai','account-deletions','subscriptions','allowances','accounts','legal-records'] as const)('R4 single old %s store in a newer generation is refused',async name=>{
 const before=await lab.snapshot(crossCheck),path=join(lab.source,name+'.sqlite'),db=new Database(path);
 try{
  if(name==='credit-packs')db.exec('UPDATE credit_accounts SET revision=revision+1');
  if(name==='account-ai')db.exec('UPDATE ai_settlements SET updated_at=updated_at+1');
  if(name==='account-deletions')db.prepare("INSERT INTO account_deletion_requests VALUES(?,?,?,'requested',NULL,NULL,NULL,NULL)").run('adr_00000000-0000-0000-0000-000000000001',account,now);
  if(name==='subscriptions')db.prepare('INSERT INTO billing_accounts VALUES(?,?)').run('synthetic-new-owner',0);
  if(name==='allowances')db.prepare('INSERT INTO allowance_accounts VALUES(?,?,?)').run('synthetic-new-owner',now,0);
  if(name==='accounts')db.prepare('INSERT INTO account_deletion_fences VALUES(?,?)').run('e'.repeat(64),now+86400000);
  if(name==='legal-records'){
   const retention=opened.find(s=>s instanceof SqliteStatutoryRetention) as SqliteStatutoryRetention;
   retention.archive({id:'c'.repeat(64),accountId:account,category:'contract',occurredAtMs:now,retentionStartAtMs:now,document:'SYNTHETIC_ADDITIONAL_LEGAL_EVIDENCE'});
  }
 }finally{db.close();}
 // Each newer source is valid; R3 separately tests ciphertext authentication.
 const latest=await lab.snapshot(crossCheck);copyFileSync(join(before.directory,name+'.sqlite'),join(latest.directory,name+'.sqlite'));
 await expect(lab.restore(latest,crossCheck)).rejects.toThrow('MIXED_OR_CORRUPT_GENERATION');
});

test.each([true,false])('R4 paid deletion TTL cannot approve without watermark (post-deletion snapshot observed=%s)',async observed=>{
 const find=<T>(type:new(...args:any[])=>T)=>opened.find(s=>s instanceof type) as T;
 const accounts=find(SqliteAccountStore),requests=find(SqliteAccountDeletionRequests),legal=find(SqliteStatutoryRetention),allowances=find(SqliteAllowanceLedger),subscriptions=find(SqliteSubscriptionStore);
 const id='va_00000000-0000-0000-0000-000000000003',token='synthetic-deleted-paid-token',ref=purchaseReference(token);
 const auth:any={obfuscatedAccountId:'f'.repeat(64),account:{kind:'signed_in',identity:{accountId:id,provider:'firebase',issuer:'https://securetoken.google.com/verory',subject:'synthetic-paid-deleted'},session:{sessionId:'synthetic-paid-session',accountId:id,revoked:false,expiresAtMs:now+3600000}}};
 const a=new Database(join(lab.source,'accounts.sqlite'));try{a.prepare('INSERT INTO accounts VALUES(?,?,?,?,NULL)').run(id,auth.account.identity.issuer,auth.account.identity.subject,auth.obfuscatedAccountId);}finally{a.close();}
 credits.enroll(auth);credits.grant(auth,token,CREDIT_PACKS[0].productId,JSON.stringify({version:CREDIT_PACK_TERMS_VERSION,terms:CREDIT_PACK_TERMS,productId:CREDIT_PACKS[0].productId,credits:5,catalogPriceKrw:2900,orderId:'GPA.0000-0000-0000-00003',purchaseCompletionTime:new Date(now).toISOString(),recordedAtMs:now}));credits.consumed(ref);
 for(let i=0;i<8;i++){credits.reserve(auth,'deleted-use-'+i,fp);credits.complete(auth,'deleted-use-'+i,'res_'+(i+100).toString(16).padStart(32,'0'),fp);}
 const c=new Database(join(lab.source,'credit-packs.sqlite'));try{c.prepare('DELETE FROM credit_recoveries WHERE purchase_ref=?').run(purchaseReference('synthetic-pending'));}finally{c.close();}
 const before=await lab.snapshot(crossCheck),request=requests.request(auth);
 const worker=new AccountDeletionExecutor({accounts,requests,results,reports:find(SqliteAiReports),participation:find(SqliteAccountServiceParticipation),allowances,creditPacks:credits,subscriptions,
  additionalStores:{managedBudget:find(ManagedAiBudget),subscriptionSales:find(SubscriptionSales)},operatorReview:{assertApproved(){}},executionAuthorized:true,exclusiveWriterLease:{assertHeld(){}},identity:{async erase(){}},evidence:new AccountDeletionEvidence(legal,()=>now),external:{
   preflight(input){return {...input,pendingObligations:0,operatorApprovalSha256:fp,legalApprovalSha256:fp,
    closures:[allowances,credits,subscriptions].flatMap(s=>s.deletionInventory(id).transactions).flatMap(t=>(['contract','payment_supply','withdrawal','complaint'] as const).map(category=>({source:t.source,id:t.id,category,disposition:'retain' as const,occurredAtMs:now,retentionStartAtMs:now,policyApprovalSha256:fp,closureEvidenceSha256:fp}))),
    externalProofs:DELETION_EXTERNAL_SCOPES.map(scope=>({scope,disposition:'not-present',artifactSha256:fp,approvalSha256:fp,checkedAtMs:now}))};},
   verify(input){return {...input,externalProofs:DELETION_EXTERNAL_SCOPES.map(scope=>({scope,disposition:'not-present',artifactSha256:fp,approvalSha256:fp,checkedAtMs:now}))};}}});
 expect((await worker.process(request.requestId)).status).toBe('completed');const journal=requests.executionJournal(request.requestId)!;expect(journal.replayGuards).toContainEqual({scope:'credit-packs',purchaseRef:ref});
 const after=observed?await lab.snapshot(crossCheck):before;if(observed)await expect(lab.restore(after,crossCheck)).resolves.toHaveProperty('productionApproval',false);
 now+=86400001;expect(requests.purgeCompleted()).toBe(1);accounts.purge();expect(requests.executionJournal(request.requestId)).toBeNull();expect(credits.purchaseBlocked(ref)).toBe(true);
 for(const r of journal.manifest.retained)expect(legal.readForAccount(id,r.id)).not.toBeNull();
 const check=new Database(join(lab.source,'accounts.sqlite'),{readonly:true});try{expect(check.prepare('SELECT * FROM account_deletion_fences').all()).toHaveLength(0);expect(check.prepare('SELECT * FROM accounts WHERE account_id=?').get(id)).toBeUndefined();}finally{check.close();}
 await expect(lab.restore(after,crossCheck)).rejects.toThrow('NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK');await expect(lab.snapshot(crossCheck)).rejects.toThrow('NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK');
 if(!observed){
  // A fresh lab has never observed a completed journal. Retained orphan
  // purchase tombstones still require independent deletion-history review.
  const fresh=new SnapshotLab();
  try{
   for(const name of readdirSync(lab.source).filter(n=>n.endsWith('.sqlite'))){const db=new Database(join(lab.source,name),{readonly:true,fileMustExist:true});try{await db.backup(join(fresh.source,name));}finally{db.close();}}
   fresh.seal();await expect(fresh.snapshot(crossCheck)).rejects.toThrow('NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK');
  }finally{if(!resolve(fresh.root).startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_CLEANUP');rmSync(fresh.root,{recursive:true,force:true});}
 }
 // No completed journal remains: old account/tombstone state must still fail.
 const resurrect=new Database(join(lab.source,'accounts.sqlite'));try{resurrect.prepare('INSERT INTO accounts VALUES(?,?,?,?,NULL)').run(id,auth.account.identity.issuer,auth.account.identity.subject,auth.obfuscatedAccountId);}finally{resurrect.close();}
 const revoke=new Database(join(lab.source,'credit-packs.sqlite'));try{revoke.prepare('DELETE FROM credit_revocations WHERE purchase_ref=?').run(ref);}finally{revoke.close();}
 await expect(lab.snapshot(crossCheck)).rejects.toThrow('NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK');await expect(lab.restore(before,crossCheck)).rejects.toThrow(observed?'UNTRUSTED_OR_STALE_GENERATION':'NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK');
});
