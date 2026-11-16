import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'crypto';
import {existsSync,mkdtempSync,readFileSync,writeFileSync} from 'fs';
import {join} from 'path';

// Exact old deployed JS -> hash-verified candidate emitted JS. Every DB and key
// below is synthetic. No source-schema recreation, production import or provider.
// This is a store/runtime migration rehearsal, not the POSIX service launcher.
jest.setTimeout(120000);
const OLD_COMMIT='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';
const OLD_ARTIFACT='e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1';
const START=Date.parse('2026-11-17T00:00:00+09:00');
const CUTOVER=Date.parse('2026-12-01T00:00:00+09:00');
const NEXT_MONTH=Date.parse('2027-01-01T00:00:00+09:00');
const ANNIVERSARY=Date.parse('2026-12-17T00:00:00+09:00');
const policy=()=>({kind:'kst-calendar-v1',cutoverAtMs:CUTOVER});
const fingerprint='a'.repeat(64),key=()=>Buffer.alloc(32,111),resultKey=()=>Buffer.alloc(32,112);
const hash=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const purchaseRef=(token:string)=>'play_'+hash(token);
const resultId=(job:string)=>'res_'+createHash('md5').update(job).digest('hex');
const creditTables=['credit_accounts','credit_purchases','credit_revocations','credit_jobs'];
const files=['credit-packs','account-ai','account-deletions','subscriptions','allowances','managed-ai-budget'];
let artifacts:any,Old:any,New:any,root:string,now:number,stores:any[],priorUmask:number;
const evidence:any[]=[],networkSpies:jest.SpyInstance[]=[];

beforeAll(()=>{
 priorUmask=process.umask(0o077);
 // Block even local sockets: this rehearsal has no HTTP or provider dependency.
 for(const [module,names] of [['http',['request','get']],['https',['request','get']],['net',['connect','createConnection']],['tls',['connect']]] as const){
  const api=require(module);for(const name of names)networkSpies.push(jest.spyOn(api,name).mockImplementation(()=>{throw Error('SYNTHETIC_NETWORK_FORBIDDEN');}));
 }
 networkSpies.push(jest.spyOn(global,'fetch').mockImplementation(()=>{throw Error('SYNTHETIC_NETWORK_FORBIDDEN');}));
 artifacts=require('../helpers/task010Artifacts.cjs').prepare();
 expect(artifacts.oldCommit).toBe(OLD_COMMIT);expect(artifacts.oldArtifactId).toBe(OLD_ARTIFACT);
 const load=(directory:string)=>({
  Credit:require(join(directory,'app/src/server/billing/creditPackLedger.js')).SqliteCreditPackLedger,
  Ai:require(join(directory,'app/src/server/accounts/accountAiResults.js')).SqliteAccountAiResults,
  Requests:require(join(directory,'app/src/server/accounts/accountDeletionRequests.js')).SqliteAccountDeletionRequests,
  Subscriptions:require(join(directory,'app/src/server/billing/subscriptionStore.js')).SqliteSubscriptionStore,
  Allowances:require(join(directory,'app/src/server/billing/allowanceLedger.js')).SqliteAllowanceLedger,
  catalog:require(join(directory,'app/src/commerce/billing/creditPacks.js')),
 });
 Old=load(artifacts.old);New=load(artifacts.current);
 New.managed=require(join(artifacts.current,'app/src/server/accounts/managedBudgetRuntime.js'));
});
beforeEach(()=>{root=mkdtempSync(join(artifacts.run,'managed-synthetic-'));now=START;stores=[];});
afterEach(()=>{
 for(const store of stores.reverse())store.close();stores=[];
 const databases=Object.fromEntries(files.filter(file=>existsSync(join(root,file+'.sqlite'))).map(file=>{
  const tables=query(file,"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name") as {name:string}[];
  const counts=Object.fromEntries(tables.map(({name})=>{
   if(!/^[a-z_]+$/.test(name))throw Error('UNEXPECTED_SYNTHETIC_TABLE');
   return [name,(query(file,'SELECT count(*) n FROM '+name)[0] as {n:number}).n];
  }));
  return [file,{...schema(file),files:diskState(file),counts}];
 }));
 evidence.push({test:expect.getState().currentTestName,databases});
});
afterAll(()=>{
 try{
  for(const spy of networkSpies)expect(spy).not.toHaveBeenCalled();
  if(artifacts)writeFileSync(join(artifacts.run,'managed-deployment-migration-evidence.json'),JSON.stringify({
   syntheticOnly:true,productionGo:false,oldCommit:OLD_COMMIT,oldArtifactId:OLD_ARTIFACT,currentArtifactId:artifacts.currentArtifactId,
   cutoverAtMs:CUTOVER,cutoverKst:'2026-12-01T00:00:00+09:00',node:process.version,platform:process.platform,
   networkCalls:networkSpies.reduce((sum,spy)=>sum+spy.mock.calls.length,0),actualProtectedInputs:0,cases:evidence,
  },null,2)+'\n',{flag:'wx'});
 }finally{networkSpies.reverse().forEach(spy=>spy.mockRestore());process.umask(priorUmask);}
}); // Preserve this run's synthetic evidence; no cleanup of previous artifacts.

const track=(store:any)=>{stores.push(store);return store;};
const close=(store:any)=>{store.close();stores.splice(stores.indexOf(store),1);};
const principal=(id='synthetic-owner')=>({obfuscatedAccountId:'synthetic_binding_0123456789',account:{kind:'signed_in',identity:{accountId:id,provider:'firebase',subject:'synthetic-subject',issuer:'https://synthetic.invalid'},session:{sessionId:'synthetic-session',accountId:id,expiresAtMs:now+86400000,revoked:false}}});
const credit=(release:any,freePolicy?:any)=>track(new release.Credit(join(root,'credit-packs.sqlite'),root,key(),()=>now,undefined,false,freePolicy));
const ai=(release:any)=>track(new release.Ai(join(root,'account-ai.sqlite'),root,resultKey(),86400000,()=>now));
const requests=(release:any)=>track(new release.Requests(join(root,'account-deletions.sqlite'),root,()=>now));
const subscriptions=(release:any)=>track(new release.Subscriptions(join(root,'subscriptions.sqlite'),root,key(),()=>now));
const allowances=(release:any)=>track(new release.Allowances(join(root,'allowances.sqlite'),root,()=>now));
function inspect<T>(file:string,work:(db:Database.Database)=>T):T{
 const db=new Database(join(root,file+'.sqlite'),{readonly:true,fileMustExist:true});try{return work(db);}finally{db.close();}
}
const query=(file:string,sql:string)=>inspect(file,db=>db.prepare(sql).all());
const schema=(file:string)=>inspect(file,db=>({id:db.pragma('application_id',{simple:true}),version:db.pragma('user_version',{simple:true}),integrity:db.pragma('integrity_check',{simple:true}),foreignKeys:db.pragma('foreign_key_check')}));
const rows=(file:string,tables:string[])=>Object.fromEntries(tables.map(table=>[table,query(file,'SELECT * FROM '+table+' ORDER BY rowid')]));
const diskState=(file:string)=>Object.fromEntries(['','-wal','-shm','-journal'].map(suffix=>{
 const path=join(root,file+'.sqlite'+suffix);return [suffix||'main',existsSync(path)?{sha256:hash(readFileSync(path)),bytes:readFileSync(path).length}:null];
}));
const spend=(ledger:any,account:string,job:string)=>{ledger.reserve(principal(account),job,fingerprint);ledger.complete(principal(account),job,resultId(job),fingerprint);};
const contract=(origin:'real'|'test'|'unknown')=>JSON.stringify({version:New.catalog.CREDIT_PACK_TERMS_VERSION,terms:New.catalog.CREDIT_PACK_TERMS,productId:'verory_coaching_5',credits:5,catalogPriceKrw:2900,orderId:'GPA.1234-5678-9012-34567',purchaseCompletionTime:new Date(now).toISOString(),recordedAtMs:now,...(origin==='unknown'?{}:{purchaseOrigin:origin})});
const balances=(ledger:any,accounts:string[])=>Object.fromEntries(accounts.map(account=>[account,ledger.status(principal(account))]));
const receipts=(ledger:any,accounts:string[])=>Object.fromEntries(accounts.map(account=>[account,ledger.receipts(principal(account))]));
// v1 has no tie breaker for equal created_at; the candidate adds purchase_ref.
// Compare the exact retry records by identity, not accidental insertion order.
const consumptions=(ledger:any)=>ledger.pendingConsumptions().sort((a:any,b:any)=>a.purchaseRef.localeCompare(b.purchaseRef));
function preserveBalances(before:Record<string,any>,current:any){
 for(const [account,value] of Object.entries(before))expect(current.status(principal(account))).toEqual({...value,renewsAtMs:Math.min(value.renewsAtMs,CUTOVER)});
}
function seedCredit(){
 const ledger=credit(Old),accounts=['free','real','test','unknown','debt'].map(id=>'synthetic-'+id);
 for(const account of accounts)ledger.enroll(principal(account));
 spend(ledger,'synthetic-free','free-complete');ledger.reserve(principal('synthetic-free'),'free-unfinished',fingerprint);
 // The old ledger accepts opaque contracts. These complete real/test fixtures
 // prove storage/parser compatibility, NOT that the old Publisher emitted origin.
 for(const origin of ['real','test','unknown'] as const){
  const account='synthetic-'+origin,token='synthetic-purchase-'+origin;
  ledger.grant(principal(account),token,'verory_coaching_5',contract(origin));
  if(origin==='real')ledger.consumed(purchaseRef(token));
  for(let i=0;i<3;i++)spend(ledger,account,origin+'-free-'+i);
  spend(ledger,account,origin+'-paid-complete');ledger.reserve(principal(account),origin+'-paid-unfinished',fingerprint);
 }
 const token='synthetic-refunded';ledger.grant(principal('synthetic-debt'),token,'verory_coaching_5',contract('real'));
 ledger.consumed(purchaseRef(token));for(let i=0;i<5;i++)spend(ledger,'synthetic-debt','debt-complete-'+i);
 ledger.reserve(principal('synthetic-debt'),'refunded-unfinished',fingerprint);ledger.revokePurchase(purchaseRef(token));
 const before={accounts,status:balances(ledger,accounts),receipts:receipts(ledger,accounts),pending:consumptions(ledger)};
 expect(before.status['synthetic-debt'].refundDebt).toBe(2);close(ledger);
 expect(schema('credit-packs')).toMatchObject({id:0x5643504b,version:1,integrity:'ok',foreignKeys:[]});
 return {...before,rows:rows('credit-packs',creditTables)};
}
function assertRollbackRejected(file:string,open:()=>any,code:string){
 // All handles are closed before both snapshots. We do not checkpoint, change
 // journal mode or delete sidecars to make this comparison pass.
 const before=diskState(file);expect(()=>open()).toThrow(code);expect(diskState(file)).toEqual(before);
}

test('exact deployed v1 -> managed v3 preserves all original rows, encrypted receipts, rights, holds, debts and consume retries',()=>{
 const before=seedCredit(),current=credit(New,policy());
 expect(schema('credit-packs')).toEqual({id:0x5643504b,version:3,integrity:'ok',foreignKeys:[]});
 expect(rows('credit-packs',creditTables)).toEqual(before.rows);preserveBalances(before.status,current);
 expect(receipts(current,before.accounts)).toEqual(before.receipts);expect(consumptions(current)).toEqual(before.pending);
 expect(current.pendingRecoveries()).toEqual([]);expect(query('credit-packs','SELECT * FROM credit_free_windows')).toEqual([]);
 expect(query('credit-packs','SELECT kind,cutover_at,last_ms FROM credit_free_policy')).toEqual([{kind:'kst-calendar-v1',cutover_at:CUTOVER,last_ms:START}]);
 expect(current.fundingSnapshot()).toMatchObject({accounts:5,freeAvailable:1,freeReserved:1,paidAvailable:9,paidReserved:3,refundDebt:2,
  paidRealAvailable:3,paidRealReserved:1,paidTestAvailable:3,paidTestReserved:1,paidUnknownAvailable:3,paidUnknownReserved:1});
 for(const origin of ['real','test','unknown']){
  expect(current.boundOwner('synthetic-purchase-'+origin)).toBe('synthetic-'+origin);
  expect(current.reservationForCost('synthetic-'+origin,origin+'-paid-unfinished')).toEqual({pool:'paid',reserved:true,origin});
 }
 expect(current.reservationForCost('synthetic-free','free-unfinished')).toEqual({pool:'free',reserved:true});
 expect(current.reservationForCost('synthetic-debt','refunded-unfinished')).toEqual({pool:'paid',reserved:false,origin:'real'});
 expect(()=>current.grant(principal('synthetic-debt'),'synthetic-refunded','verory_coaching_5',contract('real'))).toThrow('PURCHASE_REVOKED');
 const aggregate=current.fundingSnapshot();expect(aggregate.paidRealAvailable+aggregate.paidTestAvailable+aggregate.paidUnknownAvailable).toBe(aggregate.paidAvailable);
 expect(aggregate.paidRealReserved+aggregate.paidTestReserved+aggregate.paidUnknownReserved).toBe(aggregate.paidReserved);
 const after=rows('credit-packs',[...creditTables,'credit_recoveries','credit_free_policy','credit_free_windows']);close(current);
 const restarted=credit(New,policy());expect(rows('credit-packs',[...creditTables,'credit_recoveries','credit_free_policy','credit_free_windows'])).toEqual(after);
 preserveBalances(before.status,restarted);expect(restarted.fundingSnapshot()).toEqual(aggregate);expect(consumptions(restarted)).toEqual(before.pending);
 expect(receipts(restarted,before.accounts)).toEqual(before.receipts);close(restarted);
 assertRollbackRejected('credit-packs',()=>credit(Old),'NOT_CREDIT_PACK_DATABASE');
 assertRollbackRejected('credit-packs',()=>credit(New),'CREDIT_FREE_POLICY_REQUIRED');
 assertRollbackRejected('credit-packs',()=>credit(New,{kind:'kst-calendar-v1',cutoverAtMs:NEXT_MONTH}),'CREDIT_FREE_POLICY_MISMATCH');
});

test('reverification cannot relabel a real old-format legacy contract; original receipt and ciphertext stay byte-exact unknown',()=>{
 const before=seedCredit(),current=credit(New,policy());
 expect(JSON.parse(before.receipts['synthetic-unknown'][0].contract)).not.toHaveProperty('purchaseOrigin');
 expect(current.grant(principal('synthetic-unknown'),'synthetic-purchase-unknown','verory_coaching_5',contract('real'))).toBe(false);
 expect(rows('credit-packs',creditTables)).toEqual(before.rows);expect(receipts(current,before.accounts)).toEqual(before.receipts);
 expect(current.fundingSnapshot(new Set(['synthetic-unknown']))).toMatchObject({paidRealAvailable:0,paidTestAvailable:0,paidUnknownAvailable:3,paidUnknownReserved:1});
});

test('staged v1 -> v2 -> v3 adds recovery/calendar state without rewriting old rows or durable recovery receipts',()=>{
 const before=seedCredit(),v2=credit(New);expect(schema('credit-packs').version).toBe(2);expect(rows('credit-packs',creditTables)).toEqual(before.rows);
 v2.discoverPurchase('synthetic-unresolved-recovery');v2.recordRecovery(purchaseRef('synthetic-unresolved-recovery'),'blocked','SYNTHETIC_RETRY');
 const pending=v2.pendingRecoveries(),diagnostics=v2.recoveryDiagnostics(),prior=rows('credit-packs',[...creditTables,'credit_recoveries']);close(v2);
 const v3=credit(New,policy());expect(schema('credit-packs').version).toBe(3);expect(rows('credit-packs',[...creditTables,'credit_recoveries'])).toEqual(prior);
 expect(v3.pendingRecoveries()).toEqual(pending);expect(v3.recoveryDiagnostics()).toEqual(diagnostics);close(v3);
 const reopened=credit(New,policy());expect(reopened.pendingRecoveries()).toEqual(pending);expect(reopened.recoveryDiagnostics()).toEqual(diagnostics);
});

test.each(['early-month','late-cutover'] as const)('%s rejects fixed December cutover atomically and leaves old v1 reopenable',kind=>{
 const old=credit(Old);old.enroll(principal());close(old);const before=diskState('credit-packs');
 now=kind==='early-month'?Date.parse('2026-10-31T23:59:59+09:00'):CUTOVER;
 expect(()=>credit(New,policy())).toThrow('CREDIT_FREE_CUTOVER_MUST_BE_NEXT_MONTH');expect(diskState('credit-packs')).toEqual(before);
 expect(schema('credit-packs').version).toBe(1);const stillOld=credit(Old);close(stillOld);
 now=START;const current=credit(New,policy());expect(schema('credit-packs').version).toBe(3);expect(current.status(principal()).freeRemaining).toBe(3);
});

test('December 1 KST preserves the original free bridge/unfinished job, adds only one calendar quota and keeps paid/refund records',()=>{
 const before=seedCredit(),current=credit(New,policy());
 expect(CUTOVER).toBe(Date.UTC(2026,10,30,15));now=CUTOVER-1;preserveBalances(before.status,current);
 now=CUTOVER;expect(current.status(principal('synthetic-free'))).toMatchObject({freeRemaining:5,available:4,reserved:1,renewsAtMs:NEXT_MONTH});
 for(const account of ['synthetic-real','synthetic-test','synthetic-unknown'])expect(current.status(principal(account))).toMatchObject({freeRemaining:3,purchasedRemaining:4,reserved:1});
 expect(current.status(principal('synthetic-debt'))).toMatchObject({freeRemaining:3,purchasedRemaining:0,refundDebt:2});
 expect(rows('credit-packs',creditTables)).toEqual(before.rows);expect(receipts(current,before.accounts)).toEqual(before.receipts);
 expect(query('credit-packs',"SELECT period_id,kind,expires_at FROM credit_free_windows WHERE account_id='synthetic-free' ORDER BY expires_at")).toEqual([
  {period_id:'free:0',kind:'bridge',expires_at:ANNIVERSARY},{period_id:'free:kst:v2:2026-12',kind:'calendar',expires_at:NEXT_MONTH},
 ]);
 current.complete(principal('synthetic-free'),'free-unfinished',resultId('free-unfinished'),fingerprint);
 current.reserve(principal('synthetic-free'),'use-remaining-bridge',fingerprint);
 expect(current.jobInfo(principal('synthetic-free'),'use-remaining-bridge').period_id).toBe('free:0');
 current.complete(principal('synthetic-free'),'use-remaining-bridge',resultId('use-remaining-bridge'),fingerprint);
 const status=current.status(principal('synthetic-free'));expect(status.freeRemaining).toBe(3);close(current);
 const restarted=credit(New,policy());expect(restarted.status(principal('synthetic-free'))).toEqual(status);
 expect(restarted.reserve(principal('synthetic-free'),'free-unfinished',fingerprint)).toMatchObject({kind:'replay',state:'committed'});
 expect(restarted.status(principal('synthetic-free'))).toEqual(status);
 now=ANNIVERSARY;expect(restarted.status(principal('synthetic-free')).freeRemaining).toBe(3);
 expect(rows('credit-packs',['credit_accounts','credit_purchases','credit_revocations'])).toEqual(Object.fromEntries(Object.entries(before.rows).filter(([table])=>table!=='credit_jobs')));
 expect(query('credit-packs',"SELECT count(*) n FROM credit_free_windows WHERE account_id='synthetic-free'")).toEqual([{n:2}]);
});

test('a pre-migration free reservation can finish after natural expiry without consuming the new calendar allowance',()=>{
 seedCredit();const current=credit(New,policy());now=ANNIVERSARY;
 expect(current.liabilitySnapshot(new Set(['synthetic-free']))).toMatchObject({freeAvailable:3,freeReserved:1});
 expect(current.jobInfo(principal('synthetic-free'),'free-unfinished').period_id).toBe('free:0');
 current.complete(principal('synthetic-free'),'free-unfinished',resultId('free-unfinished'),fingerprint);
 expect(current.liabilitySnapshot(new Set(['synthetic-free']))).toMatchObject({freeAvailable:3,freeReserved:0});
 expect(current.reserve(principal('synthetic-free'),'free-unfinished',fingerprint)).toMatchObject({kind:'replay',state:'committed'});
});

test('old AI v2 retained and in-flight results migrate to v3 without losing receipt/ciphertext or settling unfinished work twice',()=>{
 const oldCredit=credit(Old),oldAi=ai(Old),account='synthetic-ai';oldCredit.enroll(principal(account));
 for(const job of ['ai-complete','ai-unfinished']){oldCredit.reserve(principal(account),job,fingerprint);oldAi.claim(account,job,'synthetic-session','answer_generation','answer_generation',fingerprint);}
 const receipt=oldAi.retain(account,'ai-complete','answer_generation',{schema_version:'1.0',status:'ready',answer:'Synthetic preserved migration answer.'});
 close(oldAi);close(oldCredit);expect(schema('account-ai').version).toBe(2);
 const oldRows=rows('account-ai',['ai_flows','ai_stages','ai_expired_stages']);
 now+=1000;const currentCredit=credit(New,policy()),currentAi=ai(New);
 expect(schema('account-ai')).toEqual({id:0x56415259,version:3,integrity:'ok',foreignKeys:[]});expect(rows('account-ai',['ai_flows','ai_stages','ai_expired_stages'])).toEqual(oldRows);
 expect(currentAi.recover(account,'ai-complete','answer_generation')).toMatchObject(receipt);
 expect(currentAi.settleDecision(account,'ai-unfinished')).toMatchObject({decision:'open'});
 expect(query('account-ai',"SELECT created_at FROM ai_settlements WHERE job_id='ai-unfinished'")).toEqual([{created_at:now}]);
 expect(currentAi.settleDecision(account,'ai-complete')).toMatchObject({decision:'commit',resultId:receipt.resultId,sha256:receipt.sha256});
 expect(currentCredit.settleJob(account,'ai-complete','commit',receipt.resultId,receipt.sha256)).toBe('committed');currentAi.markSettlementApplied(account,'ai-complete','committed');
 const balance=currentCredit.status(principal(account)),journal=rows('account-ai',['ai_settlements']);close(currentAi);close(currentCredit);
 const resumedCredit=credit(New,policy()),resumedAi=ai(New);expect(rows('account-ai',['ai_settlements'])).toEqual(journal);
 expect(resumedAi.recover(account,'ai-complete','answer_generation')).toMatchObject(receipt);
 expect(resumedCredit.settleJob(account,'ai-complete','commit',receipt.resultId,receipt.sha256)).toBe('committed');expect(resumedCredit.status(principal(account))).toEqual(balance);
 expect(resumedAi.settleDecision(account,'ai-unfinished')).toMatchObject({decision:'open'});expect(resumedCredit.reservationForCost(account,'ai-unfinished')).toEqual({pool:'free',reserved:true});
 close(resumedAi);close(resumedCredit);assertRollbackRejected('account-ai',()=>ai(Old),'NOT_ACCOUNT_RESULT_DATABASE');
});

test('old deletion v1 and subscriptions v1 migrate to v3/v2 preserving pending identity, paid receipts and legacy allowance rights',()=>{
 const oldRequests=requests(Old),pending=principal('va_'+randomUUID()),processing=principal('va_'+randomUUID());
 const pendingReceipt=oldRequests.request(pending),processingReceipt=oldRequests.request(processing),lease=oldRequests.claim(processingReceipt.requestId);oldRequests.identityDeleted(processingReceipt.requestId,lease.lease);
 const oldSubscriptions=subscriptions(Old),oldAllowances=allowances(Old),owner='synthetic-subscriber',p=principal(owner),token='synthetic-legacy-subscription';
 oldSubscriptions.registerAccount(owner);oldAllowances.enroll(p);const ticket=oldSubscriptions.begin(owner,token);
 const paid={purchaseRef:purchaseRef(token),productId:'fixture-subscription',basePlanId:'fixture-monthly',state:'active',expiresAtMs:now+86400000,verifiedAtMs:now,eligible:true,acknowledgementPending:false,allowancePeriodKey:'c'.repeat(64)};
 expect(oldSubscriptions.publish(ticket,token,p.obfuscatedAccountId,paid)).toBe(true);oldAllowances.reconcilePaid(p,paid,paid.allowancePeriodKey);spend(oldAllowances,owner,'legacy-paid-complete');oldAllowances.reserve(p,'legacy-paid-unfinished',fingerprint);
 const oldBalance=oldAllowances.status(p);[oldRequests,oldSubscriptions,oldAllowances].forEach(close);
 expect([schema('account-deletions').version,schema('subscriptions').version]).toEqual([1,1]);
 const deletionRows=rows('account-deletions',['account_deletion_requests']),subRows=rows('subscriptions',['billing_accounts','billing_subscriptions']),allowanceRows=rows('allowances',['allowance_accounts','allowance_periods','allowance_jobs','allowance_revocations']);
 const currentRequests=requests(New),currentSubscriptions=subscriptions(New),currentAllowances=allowances(New);
 expect([schema('account-deletions').version,schema('subscriptions').version]).toEqual([3,2]);
 expect(rows('account-deletions',['account_deletion_requests'])).toEqual(deletionRows);expect(rows('subscriptions',['billing_accounts','billing_subscriptions'])).toEqual(subRows);expect(rows('allowances',['allowance_accounts','allowance_periods','allowance_jobs','allowance_revocations'])).toEqual(allowanceRows);
 expect(currentRequests.status(pending)).toEqual(pendingReceipt);expect(currentRequests.status(processing).status).toBe('processing');
 expect(currentRequests.executionJournal(processingReceipt.requestId)).toBeNull();expect(currentRequests.recoveryWatermark()).toMatchObject({completedCount:0,history:'legacy-unknown'});
 expect(()=>currentRequests.complete(processingReceipt.requestId,lease.lease)).toThrow('DELETION_VERIFICATION_PENDING');
 expect(currentSubscriptions.tokensForAccount(owner)).toEqual([token]);expect(currentSubscriptions.boundOwner(token)).toBe(owner);expect(currentAllowances.status(p)).toEqual(oldBalance);
 currentSubscriptions.registerAccount('synthetic-stranger');expect(()=>currentSubscriptions.begin('synthetic-stranger',token)).toThrow('PURCHASE_ACCOUNT_MISMATCH');
 const watermark=currentRequests.recoveryWatermark();[currentRequests,currentSubscriptions,currentAllowances].forEach(close);
 const restartedRequests=requests(New),restartedSubscriptions=subscriptions(New),restartedAllowances=allowances(New);
 expect(restartedRequests.status(pending)).toEqual(pendingReceipt);expect(restartedRequests.recoveryWatermark()).toEqual(watermark);expect(restartedSubscriptions.tokensForAccount(owner)).toEqual([token]);expect(restartedAllowances.status(p)).toEqual(oldBalance);
 [restartedRequests,restartedSubscriptions,restartedAllowances].forEach(close);
 assertRollbackRejected('account-deletions',()=>requests(Old),'NOT_DELETION_DATABASE');assertRollbackRejected('subscriptions',()=>subscriptions(Old),'NOT_SUBSCRIPTION_DATABASE');
});

test('partial multi-DB migration has explicit mixed versions and proceeds forward; an old binary cannot roll migrated state back',()=>{
 const oldCredit=credit(Old);oldCredit.enroll(principal());const all=[oldCredit,ai(Old),requests(Old),subscriptions(Old)];
 const otherFiles=['account-ai','account-deletions','subscriptions'],oldVersions=otherFiles.map(file=>schema(file).version);expect(oldVersions).toEqual([2,1,1]);all.forEach(close);
 const untouched=Object.fromEntries(otherFiles.map(file=>[file,diskState(file)]));
 const current=credit(New,policy());expect([schema('credit-packs').version,...oldVersions]).toEqual([3,2,1,1]);close(current);
 assertRollbackRejected('credit-packs',()=>credit(Old),'NOT_CREDIT_PACK_DATABASE');
 for(const file of otherFiles)expect(diskState(file)).toEqual(untouched[file]);
 [ai(New),requests(New),subscriptions(New)].forEach(close);expect(['credit-packs',...otherFiles].map(file=>schema(file).version)).toEqual([3,3,3,2]);
 for(const file of ['credit-packs',...otherFiles])expect(schema(file)).toMatchObject({integrity:'ok',foreignKeys:[]});
});

test('migrated rights feed the emitted managed runtime; initial start and restart stay held with no provider/mail/decoder execution',async()=>{
 const before=seedCredit(),ledger=credit(New,policy()),fetcher=jest.fn(()=>{throw Error('SYNTHETIC_PROVIDER_FORBIDDEN');}),refresh=jest.fn(async()=>{}),costs=jest.fn(async()=>{throw Error('SYNTHETIC_COSTS_FORBIDDEN');}),gmail=jest.fn(async()=>{throw Error('SYNTHETIC_MAIL_FORBIDDEN');});
 const open=()=>track(New.managed.openManagedBudgetRuntime({root,ledger,config:{
  policy:{freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000,safetyBufferBps:2500,dailyLimitMicros:10000000,maxConcurrent:3},
  tariff:{validFromMs:START-1000,validUntilMs:START+86400000,fxKrwPerUsdMicros:1600000000,inputMicrosPerMillion:2000000,outputMicrosPerMillion:12000000,asrMicrosPerMinute:4500},
  cutoverAtMs:CUTOVER,trialMonthlyBudgetKrw:0,ffmpeg:{executablePath:join(root,'synthetic-never-executed-ffmpeg'),executableSha256:'b'.repeat(64)},
 },projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-never-used',inferenceKey:'sk-synthetic-never-used',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,
 infrastructure:{read:()=>({monthlyEstimateMicros:0,observedAtMs:now,expiresAtMs:now+60000}),refresh},providerCosts:costs,gmailToken:gmail,now:()=>now}));
 const runtime=open();runtime.start();await new Promise<void>(resolve=>setImmediate(resolve));const first=runtime.controller.snapshot(),generation=runtime.budget.generation;
 expect(schema('managed-ai-budget').version).toBe(3);expect(first.control.state).toBe('held');
 expect(first.usage).toMatchObject({paid:{remaining:9,reserved:3},paidReal:{remaining:4,reserved:1},paidTest:{remaining:4,reserved:1},paidUnknown:{remaining:4,reserved:1}});
 expect(runtime.gate.context('synthetic-unknown','unknown-paid-unfinished','answer_generation')).toMatchObject({pool:'paid',origin:'unknown'});
 expect(first.costs.estimatedMicros).toBe(0);close(runtime);
 const restarted=open();restarted.start();await new Promise<void>(resolve=>setImmediate(resolve));const second=restarted.controller.snapshot();
 expect(restarted.budget.generation).not.toBe(generation);expect(second.control.state).toBe('held');expect(second.policy.revision).toBe(first.policy.revision+1);expect(second.usage).toEqual(first.usage);expect(second.costs.estimatedMicros).toBe(0);
 expect(rows('credit-packs',creditTables)).toEqual(before.rows);expect(receipts(ledger,before.accounts)).toEqual(before.receipts);
 for(const mock of [fetcher,refresh,costs,gmail])expect(mock).not.toHaveBeenCalled();expect(existsSync(join(root,'synthetic-never-executed-ffmpeg'))).toBe(false);
});
