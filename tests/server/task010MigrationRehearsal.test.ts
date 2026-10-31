import Database from 'better-sqlite3';
import {mkdtempSync,readFileSync,writeFileSync,existsSync} from 'fs';
import {join} from 'path';
import {randomUUID,createHash} from 'crypto';

// Real emitted constructors from the exact old deployment and immutable candidate;
// no TypeScript resolver fallback, schema re-creation, provider or production input.
jest.setTimeout(120000);
let artifacts:any,Old:any,New:any,root:string,now:number,stores:any[];
const evidence:any[]=[];
const key=()=>Buffer.alloc(32,101),resultKey=()=>Buffer.alloc(32,102),fingerprint='a'.repeat(64);
const ref=(token:string)=>'play_'+createHash('sha256').update(token).digest('hex');
const principal=(id='synthetic-owner')=>({obfuscatedAccountId:'synthetic_binding_0123456789',account:{kind:'signed_in',identity:{accountId:id,provider:'firebase',subject:'synthetic-subject',issuer:'https://synthetic.invalid'},session:{sessionId:'synthetic-session',accountId:id,expiresAtMs:now+86400000,revoked:false}}});
beforeAll(()=>{
 artifacts=require('../helpers/task010Artifacts.cjs').prepare();
 const load=(dir:string)=>({Credit:require(join(dir,'app/src/server/billing/creditPackLedger.js')).SqliteCreditPackLedger,
  Ai:require(join(dir,'app/src/server/accounts/accountAiResults.js')).SqliteAccountAiResults,
  Requests:require(join(dir,'app/src/server/accounts/accountDeletionRequests.js')).SqliteAccountDeletionRequests,
  Subscriptions:require(join(dir,'app/src/server/billing/subscriptionStore.js')).SqliteSubscriptionStore,
  Allowances:require(join(dir,'app/src/server/billing/allowanceLedger.js')).SqliteAllowanceLedger});
 Old=load(artifacts.old);New=load(artifacts.current);
});
beforeEach(()=>{root=mkdtempSync(join(artifacts.run,'synthetic-db-'));now=Date.UTC(2026,9,31,0);stores=[];});
afterEach(()=>{for(const s of stores.reverse())s.close();
 const databases=Object.fromEntries(['credit-packs','account-ai','account-deletions','subscriptions','allowances'].filter(file=>existsSync(join(root,file+'.sqlite'))).map(file=>{
  const tables=query(file,"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name") as {name:string}[];
  const counts=Object.fromEntries(tables.map(({name})=>{if(!/^[a-z_]+$/.test(name))throw Error('UNEXPECTED_SYNTHETIC_TABLE');return [name,(query(file,'SELECT count(*) n FROM '+name)[0] as {n:number}).n];}));
  return [file,{...schema(file),sha256:bytes(file),counts}];
 }));evidence.push({test:expect.getState().currentTestName,databases});
}); // Keep only this run's synthetic evidence; never delete other files.
afterAll(()=>{if(artifacts)writeFileSync(join(artifacts.run,'rehearsal-evidence.json'),JSON.stringify({productionGo:false,oldCommit:artifacts.oldCommit,oldArtifactId:artifacts.oldArtifactId,currentArtifactId:artifacts.currentArtifactId,platform:process.platform,node:process.version,cases:evidence},null,2)+'\n',{flag:'wx'});});
const track=(store:any)=>{stores.push(store);return store;};
const close=(store:any)=>{store.close();stores.splice(stores.indexOf(store),1);};
const credit=(release:any)=>track(new release.Credit(join(root,'credit-packs.sqlite'),root,key(),()=>now));
const ai=(release:any,k=resultKey())=>track(new release.Ai(join(root,'account-ai.sqlite'),root,k,86400000,()=>now));
const requests=(release:any)=>track(new release.Requests(join(root,'account-deletions.sqlite'),root,()=>now));
const subscriptions=(release:any,k=key())=>track(new release.Subscriptions(join(root,'subscriptions.sqlite'),root,k,()=>now));
const allowances=(release:any)=>track(new release.Allowances(join(root,'allowances.sqlite'),root,()=>now));
function query(file:string,sql:string){const db=new Database(join(root,file+'.sqlite'),{readonly:true,fileMustExist:true});try{return db.prepare(sql).all();}finally{db.close();}}
function schema(file:string){const db=new Database(join(root,file+'.sqlite'),{readonly:true,fileMustExist:true});try{return {id:db.pragma('application_id',{simple:true}),version:db.pragma('user_version',{simple:true}),integrity:db.pragma('integrity_check',{simple:true}),foreignKeys:db.pragma('foreign_key_check')};}finally{db.close();}}
const rows=(file:string,tables:string[])=>Object.fromEntries(tables.map(t=>[t,query(file,'SELECT * FROM '+t+' ORDER BY rowid')]));
const bytes=(file:string)=>createHash('sha256').update(readFileSync(join(root,file+'.sqlite'))).digest('hex');
const creditTables=['credit_accounts','credit_purchases','credit_revocations','credit_jobs'];
function spend(c:any,p:any,id:string){c.reserve(p,id,fingerprint);c.complete(p,id,'res_'+createHash('md5').update(id).digest('hex'),fingerprint);}

test('actual old credit v1 preserves owners, receipts, unconsumed purchase and positive refund debt in candidate v2',()=>{
 const old=credit(Old),debt=principal(),pending=principal('synthetic-pending'),debtToken='synthetic-refunded-purchase',pendingToken='synthetic-unconsumed-purchase';
 old.enroll(debt);old.enroll(pending);old.grant(debt,debtToken,'verory_coaching_5','{"synthetic":true}');old.consumed(ref(debtToken));
 for(let i=0;i<5;i++)spend(old,debt,'spent-'+i);old.revokePurchase(ref(debtToken));
 old.grant(pending,pendingToken,'verory_coaching_15','{"synthetic":true}');old.reserve(pending,'pending-job',fingerprint);
 const status=old.status(debt),pendingStatus=old.status(pending),pendingConsume=old.pendingConsumptions(),receipts=old.receipts(debt);
 expect(status.refundDebt).toBe(2);close(old);expect(schema('credit-packs').version).toBe(1);const before=rows('credit-packs',creditTables);
 const current=credit(New);expect(schema('credit-packs')).toMatchObject({id:0x5643504b,version:2,integrity:'ok',foreignKeys:[]});
 expect(rows('credit-packs',creditTables)).toEqual(before);expect(current.status(debt)).toEqual(status);expect(current.status(pending)).toEqual(pendingStatus);
 expect(current.pendingConsumptions()).toEqual(pendingConsume);expect(current.receipts(debt)).toEqual(receipts);expect(current.boundOwner(pendingToken)).toBe('synthetic-pending');
 expect(current.pendingRecoveries()).toEqual([]);current.discoverPurchase(pendingToken);expect(current.pendingRecoveries()).toEqual([{purchaseRef:ref(pendingToken),token:pendingToken}]);
 current.discoverPurchase(debtToken);expect(current.pendingRecoveries()).toHaveLength(1);expect(()=>current.grant(debt,debtToken,'verory_coaching_5','{}')).toThrow('PURCHASE_REVOKED');
 spend(current,debt,'spent-4');expect(current.status(debt).refundDebt).toBe(2);close(current);
 const migrated=bytes('credit-packs');expect(()=>credit(Old)).toThrow('NOT_CREDIT_PACK_DATABASE');expect(bytes('credit-packs')).toBe(migrated);
});

test('old AI v2 encrypted final and in-flight dispatch migrate with receipt identity and fresh conservative grace',()=>{
 const old=ai(Old),owner='synthetic-owner';
 old.claim(owner,'final','session','answer_generation','answer_generation',fingerprint);const receipt=old.retain(owner,'final','answer_generation',{schema_version:'1.0',status:'ready',answer:'Synthetic migration answer.'});
 old.claim(owner,'inflight','session','answer_generation','answer_generation',fingerprint);
 close(old);expect(schema('account-ai').version).toBe(2);const before=rows('account-ai',['ai_flows','ai_stages','ai_expired_stages']);now+=1000;
 const current=ai(New);expect(schema('account-ai')).toMatchObject({id:0x56415259,version:3,integrity:'ok',foreignKeys:[]});
 expect(rows('account-ai',['ai_flows','ai_stages','ai_expired_stages'])).toEqual(before);expect(current.recover(owner,'final','answer_generation')).toMatchObject(receipt);
 expect(current.settleDecision(owner,'final')).toMatchObject({decision:'commit',resultId:receipt.resultId,sha256:receipt.sha256});
 expect(current.settleDecision(owner,'inflight')).toMatchObject({decision:'open'});expect(query('account-ai',"SELECT created_at FROM ai_settlements WHERE job_id='inflight'")).toEqual([{created_at:now}]);
 const credits=credit(New),p=principal(owner);credits.enroll(p);credits.reserve(p,'final',fingerprint);
 expect(credits.settleJob(owner,'final','commit',receipt.resultId,receipt.sha256)).toBe('committed');current.markSettlementApplied(owner,'final','committed');
 const balance=credits.status(p);expect(credits.settleJob(owner,'final','commit',receipt.resultId,receipt.sha256)).toBe('committed');expect(credits.status(p)).toEqual(balance);
 expect(()=>current.claim(owner,'inflight','session','answer_generation','answer_generation',fingerprint)).not.toThrow();
 expect(current.claim(owner,'inflight','session','answer_generation','answer_generation',fingerprint)).toBe(false);
 const wrong=ai(New,Buffer.alloc(32,103));expect(()=>wrong.recover(owner,'final','answer_generation')).toThrow('ACCOUNT_RESULT_UNAVAILABLE');close(wrong);close(current);
 const migrated=bytes('account-ai');expect(()=>ai(Old)).toThrow('NOT_ACCOUNT_RESULT_DATABASE');expect(bytes('account-ai')).toBe(migrated);
});

test('old deletion v1 requested and processing records gain empty durable journal; old completion cannot bypass new evidence',()=>{
 const old=requests(Old),a=principal('va_'+randomUUID()),b=principal('va_'+randomUUID());
 const requested=old.request(a),processing=old.request(b),lease=old.claim(processing.requestId);old.identityDeleted(processing.requestId,lease.lease);
 close(old);expect(schema('account-deletions').version).toBe(1);const before=rows('account-deletions',['account_deletion_requests']);
 const current=requests(New);expect(schema('account-deletions')).toMatchObject({id:0x56414451,version:2,integrity:'ok',foreignKeys:[]});expect(rows('account-deletions',['account_deletion_requests'])).toEqual(before);
 expect(current.request(a)).toEqual(requested);expect(current.executionJournal(processing.requestId)).toBeNull();
 expect(()=>current.complete(processing.requestId,lease.lease)).toThrow('DELETION_VERIFICATION_PENDING');expect(current.status(b).status).toBe('processing');
 expect(()=>current.claim(processing.requestId)).toThrow('DELETION_REQUEST_BUSY');
 close(current);const migrated=bytes('account-deletions');expect(()=>requests(Old)).toThrow('NOT_DELETION_DATABASE');expect(bytes('account-deletions')).toBe(migrated);
});

test('old completed deletion keeps the 24h boundary without converting pending work to completion',()=>{
 const old=requests(Old),done=principal('va_'+randomUUID()),pending=principal('va_'+randomUUID());
 const doneRequest=old.request(done),pendingRequest=old.request(pending),lease=old.claim(doneRequest.requestId);old.identityDeleted(doneRequest.requestId,lease.lease);old.complete(doneRequest.requestId,lease.lease);close(old);
 now+=86400000-1;const current=requests(New);expect(current.status(done).status).toBe('completed');expect(current.status(pending)).toEqual(pendingRequest);close(current);
 now+=1;const expired=requests(New);expect(expired.status(principal(done.account.identity.accountId))).toBeNull();expect(expired.status(principal(pending.account.identity.accountId))).toEqual(pendingRequest);
 // Purging local request history is not authority to accept old snapshots or erase external purchase tombstones.
});

test('actual old subscriptions and legacy allowance history preserve encrypted ownership, paid receipt and migration restrictions',()=>{
 const old=subscriptions(Old),legacy=allowances(Old),owner='synthetic-legacy',p=principal(owner),token='synthetic-old-subscription';
 old.registerAccount(owner);legacy.enroll(p);const ticket=old.begin(owner,token),snapshot={purchaseRef:ref(token),productId:'fixture-subscription',basePlanId:'fixture-monthly',state:'active',expiresAtMs:now+86400000,verifiedAtMs:now,eligible:true,acknowledgementPending:false,allowancePeriodKey:'c'.repeat(64)};
 expect(old.publish(ticket,token,p.obfuscatedAccountId,snapshot)).toBe(true);legacy.reconcilePaid(p,snapshot,snapshot.allowancePeriodKey);for(let i=0;i<5;i++)spend(legacy,p,'legacy-paid-'+i);
 // Legacy subscription uses one total33 period (including free3), not the new pack ledger's separate free-first buckets.
 const status=legacy.status(p);expect(status).toMatchObject({total:33,remaining:28});
 expect(query('allowances',"SELECT count(*) n FROM allowance_jobs j JOIN allowance_periods p USING(account_id,period_id) WHERE p.plan='paid' AND p.purchase_ref IS NOT NULL AND j.state='committed'")).toEqual([{n:5}]);
 close(old);close(legacy);const version=schema('subscriptions').version;expect(version).toBe(1);
 const subBefore=rows('subscriptions',['billing_accounts','billing_subscriptions']),allowanceBefore=rows('allowances',['allowance_accounts','allowance_periods','allowance_jobs','allowance_revocations']);
 const current=subscriptions(New),nextLegacy=allowances(New);expect(schema('subscriptions')).toMatchObject({id:0x56534259,version:2,integrity:'ok',foreignKeys:[]});
 expect(rows('subscriptions',['billing_accounts','billing_subscriptions'])).toEqual(subBefore);expect(rows('allowances',['allowance_accounts','allowance_periods','allowance_jobs','allowance_revocations'])).toEqual(allowanceBefore);
 expect(current.tokensForAccount(owner)).toEqual([token]);expect(current.boundOwner(token)).toBe(owner);expect(nextLegacy.status(p)).toEqual(status);
 current.registerAccount('synthetic-stranger');expect(()=>current.begin('synthetic-stranger',token)).toThrow('PURCHASE_ACCOUNT_MISMATCH');
 const credits=track(new New.Credit(join(root,'credit-packs.sqlite'),root,key(),()=>now,nextLegacy,true));expect(()=>credits.enroll(p)).toThrow();expect(credits.isEnrolled(owner)).toBe(false);
 close(current);const migrated=bytes('subscriptions');expect(()=>subscriptions(Old)).toThrow('NOT_SUBSCRIPTION_DATABASE');expect(bytes('subscriptions')).toBe(migrated);
});

test('partial multi-file migration is detectable and rejected by old constructors without rewriting the migrated file',()=>{
 const c=credit(Old),a=ai(Old),d=requests(Old),s=subscriptions(Old);c.enroll(principal());[c,a,d,s].forEach(close);
 const unmigrated=Object.fromEntries(['account-ai','account-deletions','subscriptions'].map(file=>[file,bytes(file)]));const migrated=credit(New);close(migrated);
 expect(['credit-packs','account-ai','account-deletions','subscriptions'].map(file=>schema(file).version)).toEqual([2,2,1,1]);
 const creditHash=bytes('credit-packs');expect(()=>credit(Old)).toThrow('NOT_CREDIT_PACK_DATABASE');expect(bytes('credit-packs')).toBe(creditHash);
 for(const [file,hash] of Object.entries(unmigrated))expect(bytes(file)).toBe(hash);
 // No transaction spans these DBs. Recovery explicitly continues forward, never automatically starts an old server.
 [ai(New),requests(New),subscriptions(New)].forEach(close);expect(['credit-packs','account-ai','account-deletions','subscriptions'].map(file=>schema(file).version)).toEqual([2,3,2,2]);
});
