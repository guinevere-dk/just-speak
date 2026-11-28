import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import Database from 'better-sqlite3';
import {SqliteAiReports} from '../../src/server/accounts/aiReports';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'fs';import {tmpdir} from 'os';import {join,resolve,sep} from 'path';import {randomBytes,randomUUID} from 'crypto';import type {Server} from 'http';
import {BetaStore} from '../../src/server/betaStore';import {mockSafetyConfig} from '../../src/server/betaConfig';import {createGatewayServer} from '../../src/server/gatewayServer';
import {SqliteAccountStore,ACCOUNT_HISTORY_RETENTION_MS} from '../../src/server/accounts/sqliteAccountStore';import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {SqliteAccountDeletionRequests} from '../../src/server/accounts/accountDeletionRequests';import {AccountDeletionExecutor,firebaseAccountIdentityEraser} from '../../src/server/accounts/accountDeletionExecutor';
import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';import {listenLocalHttp} from '../helpers/localHttp';import {accountDeletionPage} from '../../src/server/accounts/accountDeletionPage';
import {AccountDeletionEvidence,DELETION_EXTERNAL_SCOPES,DeletionOperatorEvidence} from '../../src/server/accounts/accountDeletionEvidence';
import {SqliteStatutoryRetention} from '../../src/server/billing/statutoryRetention';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {CREDIT_PACKS,CREDIT_PACK_TERMS,CREDIT_PACK_TERMS_VERSION} from '../../src/commerce/billing/creditPacks';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {ManagedAiBudget} from '../../src/server/accounts/managedAiBudget';
import {SubscriptionSales} from '../../src/server/billing/subscriptionSales';
let retention:SqliteStatutoryRetention,creditPacks:SqliteCreditPackLedger,approved:Map<string,DeletionOperatorEvidence>;
const finalOutput={schema_version:'1.0',status:'ready',answer:'SYNTHETIC_PRIVATE_RESULT'};
let reports:SqliteAiReports;let root:string,now:number,beta:BetaStore,accounts:SqliteAccountStore,participation:SqliteAccountServiceParticipation,results:SqliteAccountAiResults,ledger:SqliteAllowanceLedger,subscriptions:SqliteSubscriptionStore,requests:SqliteAccountDeletionRequests,service:AccountSessionService,server:Server|undefined,base:string;
const sdkIdentity=(subject:string)=>({issuer:'https://securetoken.google.com/verory',subject,provider:'firebase' as const,expiresAtMs:now+3600000,authenticatedAtMs:now-1000});
function install(){const id='jmi_'+randomBytes(32).toString('base64url'),ch=beta.createPlayChallenge(id);return beta.completePlayBootstrap({challengeId:ch.challenge_id,installId:id,nonce:ch.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;}
async function issue(subject='synthetic-A'){
 const credential=install(),header='Bearer '+credential,requestId='areq_'+randomUUID();
 const issued=await service.exchange(header,requestId,subject,service.challenge(header,requestId).revision);
 return {...issued,header,headers:{Authorization:header,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':subject,'Content-Type':'application/json'}};
}
const count=(file:string,table:string,a:string)=>{const db=new Database(join(root,file),{readonly:true});try{return (db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE account_id=?`).get(a) as any).n;}finally{db.close();}};
const executor=(erase=jest.fn(async()=>{}),preflight:()=>void=jest.fn(),additionalStores:{managedBudget:ManagedAiBudget|null;subscriptionSales:SubscriptionSales|null}={managedBudget:null,subscriptionSales:null})=>{
 const external={preflight:jest.fn((input:{requestId:string;accountId:string;sourceDigest:string})=>{
  preflight();let evidence=approved.get(input.requestId);if(!evidence){
   const transactions=[ledger,creditPacks,subscriptions].flatMap(s=>s.deletionInventory(input.accountId).transactions);
   evidence={...input,operatorApprovalSha256:'a'.repeat(64),legalApprovalSha256:'b'.repeat(64),pendingObligations:0,
    externalProofs:DELETION_EXTERNAL_SCOPES.map(scope=>({scope,disposition:'not-present' as const,artifactSha256:'c'.repeat(64),approvalSha256:'d'.repeat(64),checkedAtMs:now})),
    closures:transactions.flatMap(t=>(['contract','payment_supply','withdrawal','complaint'] as const).map(category=>({source:t.source,id:t.id,category,
     disposition:'retain' as const,occurredAtMs:now,retentionStartAtMs:now,policyApprovalSha256:'e'.repeat(64),closureEvidenceSha256:'f'.repeat(64)})))};
   approved.set(input.requestId,evidence);
  }return evidence;
 }),verify:jest.fn((input:{requestId:string;accountId:string;sourceDigest:string})=>({...input,externalProofs:approved.get(input.requestId)!.externalProofs}))};
 const writer={assertHeld:jest.fn(()=>{})};
 const operatorReview={assertApproved:jest.fn((_input:{requestId:string;planSha256:string})=>{})};
 return {erase,preflight,external,writer,operatorReview,worker:new AccountDeletionExecutor({additionalStores,operatorReview,reports,requests,accounts,participation,results,allowances:ledger,creditPacks,subscriptions,identity:{erase},executionAuthorized:true,
  evidence:new AccountDeletionEvidence(retention,()=>now),external,exclusiveWriterLease:writer})};
};
beforeEach(()=>{
 root=mkdtempSync(join(tmpdir(),'verory-deletion-'));now=Date.parse('2026-10-17T02:00:00Z');
 approved=new Map();retention=new SqliteStatutoryRetention(join(root,'legal-records.sqlite'),root,Buffer.alloc(32,81),()=>now);creditPacks=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,82),()=>now);
 reports=new SqliteAiReports(join(root,'ai-reports.sqlite'),root,Buffer.alloc(32,79),86400000,()=>now);
 beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
 participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,17),1000,()=>now);
 ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,21));requests=new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,()=>now);
 service=new AccountSessionService(accounts,{verify:async token=>{if(!token.startsWith('synthetic-'))throw Error('SYNTHETIC_INVALID');return sdkIdentity(token);}},header=>beta.accountInstallProof(header),()=>now);
});
afterEach(async()=>{if(server){server.closeAllConnections();await new Promise<void>(done=>server!.close(()=>done()));server=undefined;}retention.close();creditPacks.close();reports.close();requests.close();subscriptions.close();ledger.close();results.close();participation.close();accounts.close();beta.close();if(!root.startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_TEST_CLEANUP');rmSync(root,{recursive:true,force:true});});
async function start(mount=true){const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=100;server=createGatewayServer({upstreamMode:'mock',store:beta,safety,accountSessions:service,...(mount?{accountDeletions:requests}:{}),onLog:()=>{}});base=await listenLocalHttp(server);}
function seed(p:any){const a=p.account.identity.accountId;participation.accept(p,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});ledger.enroll(p);ledger.reserve(p,'synthetic-job','f'.repeat(64));results.claim(a,'synthetic-job','synthetic-session','answer_generation','answer_generation','f'.repeat(64));const r=results.retain(a,'synthetic-job','answer_generation',finalOutput);ledger.complete(p,'synthetic-job',r.resultId,r.sha256);results.markSettlementApplied(a,'synthetic-job','committed');}
test('request is persistent and idempotent, scoped to the verified owner, and does not delete anything or grant credits',async()=>{
 const a=await issue(),b=await issue('synthetic-B');seed(a.principal);seed(b.principal);
 const first=requests.request(a.principal);expect(first.status).toBe('requested');expect(requests.request(a.principal)).toEqual(first);expect(requests.status(b.principal)).toBeNull();
 expect(accounts.deletionIdentity(a.principal.account.identity.accountId)?.subject).toBe('synthetic-A');expect(ledger.status(a.principal).remaining).toBe(2);
 requests.close();requests=new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,()=>now);expect(requests.status(a.principal)).toEqual(first);
 const db=new Database(join(root,'account-deletions.sqlite'),{readonly:true});try{expect(JSON.stringify(db.prepare('SELECT * FROM account_deletion_requests').all())).not.toMatch(/synthetic-A|SYNTHETIC_PRIVATE_RESULT|securetoken|Bearer|@|id_token/);}finally{db.close();}
});
test('HTTP requires exact confirmed body and same-owner authentication; response is accepted, never completed',async()=>{
 const a=await issue(),b=await issue('synthetic-B');await start();const url=base+'/api/v1/account/deletion/request';
 expect((await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"confirmed":true}'})).status).toBe(401);
 for(const body of [{confirmed:false},{confirmed:true,account_id:b.principal.account.identity.accountId}])expect((await fetch(url,{method:'POST',headers:a.headers,body:JSON.stringify(body)})).status).toBe(400);
 expect((await fetch(url,{method:'POST',headers:{...a.headers,'X-Verory-Firebase-Token':'synthetic-B'},body:'{"confirmed":true}'})).status).toBe(401);
 expect(requests.status(a.principal)).toBeNull();
 const first=await fetch(url,{method:'POST',headers:a.headers,body:'{"confirmed":true}'});expect(first.status).toBe(202);const accepted=await first.json();expect(accepted.request.status).toBe('requested');
 expect(await (await fetch(url,{method:'POST',headers:a.headers,body:'{"confirmed":true}'})).json()).toEqual(accepted);
 expect(requests.status(b.principal)).toBeNull();expect(await (await fetch(base+'/api/v1/account/deletion/status',{headers:a.headers})).json()).toEqual(accepted);
});
test('missing request store fails closed and public email page needs no installation, login or password',async()=>{
 const a=await issue();await start(false);expect((await fetch(base+'/api/v1/account/deletion/request',{method:'POST',headers:a.headers,body:'{"confirmed":true}'})).status).toBe(503);
 const res=await fetch(base+'/account-deletion');expect(res.status).toBe(200);expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
 const html=await res.text();expect(html).toContain('mailto:');expect(html).toContain('매일 오픽');expect(html).not.toMatch(/<script|<input|<form|id_token|synthetic-A/);expect(accountDeletionPage()).toBe(html);
});
test('explicit fulfillment deletes provider/account/AI/service/free-usage data and preserves other owner and local files',async()=>{
 const a=await issue(),b=await issue('synthetic-B');seed(a.principal);seed(b.principal);const local=join(root,'local-original-recording.m4a');writeFileSync(local,Buffer.from('SYNTHETIC_LOCAL_ORIGINAL'));
 const ar=reports.receive(a.principal.account.identity.accountId,{requestId:'airq_'+ 'a'.repeat(32),kind:'answer',reason:'harmful',excerpt:'SYNTHETIC_REPORT_A'}),br=reports.receive(b.principal.account.identity.accountId,{requestId:'airq_'+ 'b'.repeat(32),kind:'answer',reason:'harmful',excerpt:'SYNTHETIC_REPORT_B'});
 const request=requests.request(a.principal),{worker,erase}=executor();const done=await worker.process(request.requestId);expect(done.status).toBe('completed');expect(erase).toHaveBeenCalledWith({issuer:'https://securetoken.google.com/verory',subject:'synthetic-A'});
 expect(reports.readForReview(ar.receiptId)).toBeNull();expect(reports.readForReview(br.receiptId)?.report.excerpt).toBe('SYNTHETIC_REPORT_B');
 const aid=a.principal.account.identity.accountId,bid=b.principal.account.identity.accountId;
 for(const [file,table] of [['accounts.sqlite','accounts'],['accounts.sqlite','account_sessions'],['account-ai.sqlite','ai_flows'],['account-ai.sqlite','ai_stages'],['account-service.sqlite','account_service_acceptance'],['allowances.sqlite','allowance_accounts']])expect(count(file,table,aid)).toBe(0);
 expect(count('accounts.sqlite','accounts',bid)).toBe(1);expect((await service.authenticate(b.header,b.sessionToken,'synthetic-B')).principal.account.identity.accountId).toBe(bid);
 expect(results.recover(bid,'synthetic-job','answer_generation').output).toEqual(finalOutput);expect(readFileSync(local).toString()).toBe('SYNTHETIC_LOCAL_ORIGINAL');
 expect(await worker.process(request.requestId)).toEqual(done);expect(erase).toHaveBeenCalledTimes(1);
});
test('provider failure never reports completion and resumes with the original owner request',async()=>{
 const a=await issue();seed(a.principal);const r=requests.request(a.principal),erase=jest.fn().mockRejectedValueOnce(Error('SYNTHETIC_PROVIDER_FAILURE')).mockResolvedValue(undefined),{worker}=executor(erase);
 await expect(worker.process(r.requestId)).rejects.toThrow('SYNTHETIC_PROVIDER_FAILURE');expect(requests.status(a.principal)?.status).toBe('requested');expect(count('account-ai.sqlite','ai_stages',a.principal.account.identity.accountId)).toBe(1);
 await expect(service.authenticate(a.header,a.sessionToken,'synthetic-A')).rejects.toBeDefined();expect((await worker.process(r.requestId)).status).toBe('completed');expect(erase).toHaveBeenCalledTimes(2);
});
test('local cleanup failure after identity deletion is durable and resumes without another provider deletion',async()=>{
 const a=await issue();seed(a.principal);const r=requests.request(a.principal),{worker,erase}=executor();const fail=jest.spyOn(results,'deleteAccount').mockImplementationOnce(()=>{throw Error('SYNTHETIC_LOCAL_FAILURE');});
 await expect(worker.process(r.requestId)).rejects.toThrow('SYNTHETIC_LOCAL_FAILURE');expect(requests.status(a.principal)?.status).toBe('requested');fail.mockRestore();
 requests.close();requests=new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,()=>now);const retry=executor(erase);expect((await retry.worker.process(r.requestId)).status).toBe('completed');expect(erase).toHaveBeenCalledTimes(1);
});
test('payment records or unresolved external retention stop fulfillment before provider deletion or revocation',async()=>{
 const a=await issue();seed(a.principal);const r=requests.request(a.principal),{worker,erase}=executor(jest.fn(async()=>{}),()=>{throw Error('EXTERNAL_RETENTION_UNCONFIRMED');});
 await expect(worker.process(r.requestId)).rejects.toThrow('EXTERNAL_RETENTION_UNCONFIRMED');expect(erase).not.toHaveBeenCalled();expect((await service.authenticate(a.header,a.sessionToken,'synthetic-A')).principal).toBeDefined();
 ledger.reconcilePaid(a.principal,{purchaseRef:'play_'+'a'.repeat(64),productId:'fixture',basePlanId:'monthly',state:'active',expiresAtMs:now+100000,verifiedAtMs:now,eligible:true,acknowledgementPending:false},'fixture-period');
 const paid=executor();await expect(paid.worker.process(r.requestId)).rejects.toThrow('ACCOUNT_DELETION_UNRESOLVED_BILLING');expect(paid.erase).not.toHaveBeenCalled();expect(ledger.status(a.principal).plan).toBe('paid');expect(requests.status(a.principal)?.status).toBe('requested');
});
test('a deletion fence blocks only deleted identity, including a stale verified exchange from another connection',async()=>{
 const a=await issue(),b=await issue('synthetic-B'),r=requests.request(a.principal),newInstall=install(),proof=beta.accountInstallProof('Bearer '+newInstall),nonce='areq_'+randomUUID();
 const late=accounts.beginExchange(proof,nonce,0),independent=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
 const otherNonce='areq_'+randomUUID(),otherInstall=install(),otherProof=beta.accountInstallProof('Bearer '+otherInstall),pendingB=accounts.beginExchange(otherProof,otherNonce,0);
 await executor().worker.process(r.requestId);
 try{expect(()=>independent.finishExchange(late,sdkIdentity('synthetic-A'),now+60000)).toThrow(expect.objectContaining({code:'AUTH_REVOKED'}));}finally{independent.close();}
 expect(accounts.finishExchange(pendingB,sdkIdentity('synthetic-B'),now+60000).principal.account.identity.accountId).toBe(b.principal.account.identity.accountId);
 const db=new Database(join(root,'accounts.sqlite'),{readonly:true});try{const rows=db.prepare('SELECT * FROM account_deletion_fences').all();expect(rows).toHaveLength(1);expect(JSON.stringify(rows)).not.toContain('synthetic-A');}finally{db.close();}
 now+=ACCOUNT_HISTORY_RETENTION_MS+1;accounts.purge();const check=new Database(join(root,'accounts.sqlite'),{readonly:true});try{expect((check.prepare('SELECT COUNT(*) n FROM account_deletion_fences').get() as any).n).toBe(0);}finally{check.close();}
});
test('schema 1 upgrades without replacing existing account, session or issuer/subject identity',async()=>{
 const a=await issue(),file=join(root,'accounts.sqlite');accounts.close();const old=new Database(file);old.exec('DROP TABLE account_deletion_fences');old.pragma('user_version=1');old.close();accounts=new SqliteAccountStore(file,root,()=>now);
 expect(accounts.authenticate(beta.accountInstallProof(a.header),a.sessionToken).principal).toEqual(a.principal);const db=new Database(file,{readonly:true});try{expect(db.pragma('user_version',{simple:true})).toBe(2);expect(db.pragma('foreign_key_check')).toEqual([]);}finally{db.close();}
});
test('worker lease rejects concurrent processing and the SDK capability is explicitly authorized and project-scoped',async()=>{
 const a=await issue(),r=requests.request(a.principal),claim=requests.claim(r.requestId);expect(()=>requests.claim(r.requestId)).toThrow('DELETION_REQUEST_BUSY');if(!('lease' in claim))throw Error();requests.retry(r.requestId,claim.lease);
 const sdk={app:{options:{projectId:'verory'}},deleteUser:jest.fn(async()=>{})};expect(()=>firebaseAccountIdentityEraser(sdk,false)).toThrow('ACCOUNT_DELETION_AUTHORIZATION_REQUIRED');expect(sdk.deleteUser).not.toHaveBeenCalled();
 const eraser=firebaseAccountIdentityEraser(sdk,true);await eraser.erase({issuer:'https://securetoken.google.com/verory',subject:'synthetic-A'});expect(sdk.deleteUser).toHaveBeenCalledWith('synthetic-A');
 await expect(eraser.erase({issuer:'https://securetoken.google.com/other',subject:'synthetic-B'})).rejects.toThrow('ACCOUNT_DELETION_IDENTITY_INVALID');expect(sdk.deleteUser).toHaveBeenCalledTimes(1);
});


test('completed receipt metadata expires without losing unresolved requests',async()=>{
 const a=await issue(),b=await issue('synthetic-B'),r=requests.request(a.principal);requests.request(b.principal);await executor().worker.process(r.requestId);
 now+=24*60*60_000;expect(requests.purgeCompleted()).toBe(1);
 const db=new Database(join(root,'account-deletions.sqlite'),{readonly:true});try{expect(db.prepare('SELECT state FROM account_deletion_requests').all()).toEqual([{state:'requested'}]);}finally{db.close();}
});


test('provider absence is idempotent while permission errors remain pending without leaking SDK details',async()=>{
 const sdk={app:{options:{projectId:'verory'}},deleteUser:jest.fn().mockRejectedValueOnce({code:'auth/user-not-found'}).mockRejectedValueOnce({code:'auth/insufficient-permission',message:'SYNTHETIC_PRIVATE_DETAIL'})},eraser=firebaseAccountIdentityEraser(sdk,true),identity={issuer:'https://securetoken.google.com/verory',subject:'synthetic-A'};
 await expect(eraser.erase(identity)).resolves.toBeUndefined();await expect(eraser.erase(identity)).rejects.toThrow('ACCOUNT_DELETION_PROVIDER_PENDING');
});


test('a busy WAL reader is not cancelled; fulfillment stays pending and resumes after it closes',async()=>{
 const a=await issue(),b=await issue('synthetic-B');seed(a.principal);seed(b.principal);const r=requests.request(a.principal),{worker,erase}=executor(),reader=new Database(join(root,'account-ai.sqlite'));
 try{
  reader.exec('BEGIN');expect((reader.prepare('SELECT COUNT(*) n FROM ai_stages').get() as any).n).toBe(2);
  await expect(worker.process(r.requestId)).rejects.toThrow('ACCOUNT_DELETION_STORAGE_PENDING');expect(requests.status(a.principal)?.status).toBe('requested');
  expect((reader.prepare('SELECT COUNT(*) n FROM ai_stages WHERE account_id=?').get(b.principal.account.identity.accountId) as any).n).toBe(1);
  reader.exec('COMMIT');expect((await worker.process(r.requestId)).status).toBe('completed');expect(erase).toHaveBeenCalledTimes(1);
  expect(results.recover(b.principal.account.identity.accountId,'synthetic-job','answer_generation').output).toEqual(finalOutput);
 }finally{if(reader.inTransaction)reader.exec('ROLLBACK');reader.close();}
},20000);

const paidToken='synthetic-paid-erasure-token';
function seedClosedPaid(p:any){
 creditPacks.enroll(p);creditPacks.grant(p,paidToken,CREDIT_PACKS[0].productId,JSON.stringify({version:CREDIT_PACK_TERMS_VERSION,terms:CREDIT_PACK_TERMS,
  productId:CREDIT_PACKS[0].productId,credits:5,catalogPriceKrw:2900,orderId:'GPA.0000-0000-0000-00000',purchaseCompletionTime:new Date(now).toISOString(),recordedAtMs:now}));
 creditPacks.consumed(purchaseReference(paidToken));
 for(let i=0;i<8;i++){creditPacks.reserve(p,'paid-job-'+i,'a'.repeat(64));creditPacks.complete(p,'paid-job-'+i,'res_'+i.toString(16).padStart(32,'0'),'b'.repeat(64));}
 creditPacks.discoverPurchase(paidToken);creditPacks.recordRecovery(purchaseReference(paidToken),'purchased','PURCHASED');
}
test('closed paid owner completes with separately readable minimal legal records and permanent replay denial',async()=>{
 const a=await issue(),b=await issue('synthetic-B');seed(a.principal);seed(b.principal);seedClosedPaid(a.principal);
 const aid=a.principal.account.identity.accountId,bid=b.principal.account.identity.accountId,other=accounts.deletionInventory(bid),r=requests.request(a.principal),x=executor();
 expect((await x.worker.process(r.requestId)).status).toBe('completed');const journal=requests.executionJournal(r.requestId)!;
 expect(journal.manifest.retained).toHaveLength(4);expect(journal.steps.verified).toBe('done');
 for(const item of journal.manifest.retained){const record=retention.readForAccount(aid,item.id)!;expect(record.document).toContain('GPA.0000-0000-0000-00000');expect(record.document).not.toMatch(/synthetic-A|synthetic-paid-erasure-token|SYNTHETIC_PRIVATE_RESULT|securetoken|session/);}
 expect(accounts.deletionInventory(bid)).toEqual(other);expect(creditPacks.deletionInventory(aid).rowCount).toBe(0);
 expect(creditPacks.purchaseBlocked(purchaseReference(paidToken))).toBe(true);creditPacks.discoverPurchase(paidToken);expect(creditPacks.recoveryDiagnostics()).toEqual([]);
 expect(JSON.stringify(journal)).not.toMatch(/synthetic-A|SYNTHETIC_PRIVATE_RESULT|synthetic-paid-erasure-token/);
});

test.each(['archive','fence','identity-ack','reports','results','participation','allowances','credit-packs','subscriptions','accounts','external','complete'] as const)('paid deletion resumes after the %s boundary, including committed changes before lost acknowledgement',async boundary=>{
 const a=await issue();seed(a.principal);seedClosedPaid(a.principal);const aid=a.principal.account.identity.accountId,r=requests.request(a.principal),x=executor();
 const failAfter=(object:any,method:string)=>{const original=object[method].bind(object);return jest.spyOn(object,method).mockImplementationOnce((...args:any[])=>{original(...args);throw Error('SYNTHETIC_CRASH');});};
 let spy:jest.SpyInstance|undefined;
 if(boundary==='archive')spy=failAfter(requests,'prepareExecution');
 else if(boundary==='fence')spy=failAfter(accounts,'revokeAccount');
 else if(boundary==='identity-ack')x.erase.mockRejectedValueOnce(Error('SYNTHETIC_CRASH'));
 else if(boundary==='reports')spy=failAfter(reports,'deleteAccount');
 else if(boundary==='results')spy=failAfter(results,'deleteAccount');
 else if(boundary==='participation')spy=failAfter(participation,'deleteAccount');
 else if(boundary==='allowances')spy=failAfter(ledger,'eraseRetainedAccount');
 else if(boundary==='credit-packs')spy=failAfter(creditPacks,'eraseRetainedAccount');
 else if(boundary==='subscriptions')spy=failAfter(subscriptions,'eraseRetainedAccount');
 else if(boundary==='accounts')spy=failAfter(accounts,'deleteAccountData');
 else if(boundary==='external')x.external.verify.mockImplementationOnce(()=>{throw Error('SYNTHETIC_CRASH');});
 else spy=jest.spyOn(requests,'complete').mockImplementationOnce(()=>{throw Error('SYNTHETIC_CRASH');});
 await expect(x.worker.process(r.requestId)).rejects.toThrow('SYNTHETIC_CRASH');spy?.mockRestore();expect(requests.status(a.principal)?.status).toBe('requested');
 requests.close();requests=new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,()=>now);
 const retry=executor(x.erase);expect((await retry.worker.process(r.requestId)).status).toBe('completed');expect(accounts.deletionInventory(aid).count).toBe(0);
 expect((x.erase.mock.calls as unknown[][]).every(call=>JSON.stringify(call[0])===JSON.stringify({issuer:'https://securetoken.google.com/verory',subject:'synthetic-A'}))).toBe(true);
 expect(x.erase).toHaveBeenCalledTimes(boundary==='identity-ack'?2:1);
});

test.each(['pending-ai','writer','backup','source-change','retention-tamper'] as const)('%s blocks irreversible deletion and never completes',async problem=>{
 const a=await issue();seed(a.principal);seedClosedPaid(a.principal);const aid=a.principal.account.identity.accountId,r=requests.request(a.principal),x=executor();
 if(problem==='pending-ai')results.observeJob(aid,'still-pending');
 if(problem==='writer')x.writer.assertHeld.mockImplementation(()=>{throw Error('WRITER_STILL_ACTIVE');});
 if(problem==='backup'){const original=x.external.preflight.getMockImplementation()!;x.external.preflight.mockImplementation(input=>{const evidence=original(input);return {...evidence,externalProofs:evidence.externalProofs.filter(p=>p.scope!=='backups-snapshots')};});}
 if(problem==='source-change'){const original=x.external.preflight.getMockImplementation()!;x.external.preflight.mockImplementation(input=>{const e=original(input);creditPacks.invalidateAccount(aid);return e;});}
 if(problem==='retention-tamper'){const original=retention.readForAccount.bind(retention);jest.spyOn(retention,'readForAccount').mockImplementation((account,id)=>{const found=original(account,id);return found?{...found,document:'TAMPERED'}:found;});}
 await expect(x.worker.process(r.requestId)).rejects.toThrow();expect(x.erase).not.toHaveBeenCalled();expect(accounts.isAccountActive(aid)).toBe(true);expect(creditPacks.hasPaidRecords(aid)).toBe(true);expect(requests.status(a.principal)?.status).toBe('requested');
});

test('original UID binding and lease remain fenced after archive/restart and a timed-out provider',async()=>{
 const a=await issue(),r=requests.request(a.principal),x=executor();x.erase.mockImplementationOnce(async()=>{now+=60001;});
 await expect(x.worker.process(r.requestId)).rejects.toThrow('DELETION_LEASE_CHANGED');
 const db=new Database(join(root,'accounts.sqlite'));try{db.prepare('UPDATE accounts SET subject=? WHERE account_id=?').run('synthetic-DIFFERENT',a.principal.account.identity.accountId);}finally{db.close();}
 await expect(executor(x.erase).worker.process(r.requestId)).rejects.toThrow('ACCOUNT_DELETION_IDENTITY_CHANGED');expect(x.erase).toHaveBeenCalledTimes(1);
});

test('deletion request schema v1 is upgraded additively, preserving pending owner and request',async()=>{
 const a=await issue(),r=requests.request(a.principal);requests.close();const db=new Database(join(root,'account-deletions.sqlite'));db.exec('DROP TABLE account_deletion_journal; DROP TABLE deletion_watermark');db.pragma('user_version=1');db.close();
 requests=new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,()=>now);expect(requests.status(a.principal)).toEqual(r);expect((await executor().worker.process(r.requestId)).status).toBe('completed');
});

test.each(['missing','released','different-receipt'] as const)('a %s ledger entry cannot pass an applied AI journal from a different DB restore point',async variant=>{
 const a=await issue();seed(a.principal);const aid=a.principal.account.identity.accountId,r=requests.request(a.principal),x=executor();
 const db=new Database(join(root,'allowances.sqlite'));try{
  if(variant==='missing')db.prepare('DELETE FROM allowance_jobs WHERE account_id=?').run(aid);
  else if(variant==='released')db.prepare("UPDATE allowance_jobs SET state='released',result_id=NULL,result_sha256=NULL WHERE account_id=?").run(aid);
  else db.prepare('UPDATE allowance_jobs SET result_sha256=? WHERE account_id=?').run('e'.repeat(64),aid);
 }finally{db.close();}
 await expect(x.worker.process(r.requestId)).rejects.toThrow('ACCOUNT_DELETION_SETTLEMENT_CONFLICT');expect(x.erase).not.toHaveBeenCalled();expect(accounts.isAccountActive(aid)).toBe(true);
});

test('a restored account is fenced again and a missing replay tombstone prevents final completion',async()=>{
 const a=await issue();seedClosedPaid(a.principal);const aid=a.principal.account.identity.accountId,r=requests.request(a.principal),x=executor();
 x.erase.mockRejectedValueOnce(Error('SYNTHETIC_ACK_LOST'));await expect(x.worker.process(r.requestId)).rejects.toThrow('SYNTHETIC_ACK_LOST');
 const accountDb=new Database(join(root,'accounts.sqlite'));try{accountDb.prepare('UPDATE accounts SET disabled_at_ms=NULL WHERE account_id=?').run(aid);accountDb.prepare('UPDATE account_sessions SET revoked_at_ms=NULL WHERE account_id=?').run(aid);}finally{accountDb.close();}
 const retry=executor(jest.fn(async()=>{expect(accounts.isAccountActive(aid)).toBe(false);}));
 const verify=retry.external.verify.getMockImplementation()!;retry.external.verify.mockImplementation(input=>{
  const db=new Database(join(root,'credit-packs.sqlite'));try{db.prepare('DELETE FROM credit_revocations WHERE purchase_ref=?').run(purchaseReference(paidToken));}finally{db.close();}return verify(input);
 });
 await expect(retry.worker.process(r.requestId)).rejects.toThrow('ACCOUNT_DELETION_REPLAY_GUARD_PENDING');expect(requests.status(a.principal)?.status).toBe('requested');expect(accounts.deletionInventory(aid).count).toBe(0);
});

test('complete cannot bypass durable stage and final external verification receipts',async()=>{
 const a=await issue(),r=requests.request(a.principal),ticket=requests.claim(r.requestId);if('receipt' in ticket)throw Error();
 requests.identityDeleted(r.requestId,ticket.lease);expect(()=>requests.complete(r.requestId,ticket.lease)).toThrow('DELETION_VERIFICATION_PENDING');expect(requests.status(a.principal)?.status).toBe('processing');
});

test('operator dry-run is bounded, read-only, and exact review is required before identity mutation',async()=>{
 const a=await issue();seed(a.principal);const id=a.principal.account.identity.accountId,r=requests.request(a.principal),x=executor();
 const before=accounts.deletionInventory(id),summary=x.worker.dryRun(id);
 expect(summary.scopes.map(s=>s.scope)).toEqual(['account-ai','account-service','accounts','ai-reports','allowances','credit-packs','managed-ai-budget','subscription-sales','subscriptions']);
 expect(summary.blockers).toEqual([]);expect(summary.planSha256).toMatch(/^[a-f0-9]{64}$/);
 expect(JSON.stringify(summary)).not.toMatch(/synthetic-A|va_|SYNTHETIC_PRIVATE|GPA\.|Bearer|[A-Z]:\\/);
 expect(accounts.deletionInventory(id)).toEqual(before);expect(requests.status(a.principal)).toEqual(r);expect(requests.executionJournal(r.requestId)).toBeNull();
 x.operatorReview.assertApproved.mockImplementation(()=>{throw Error('OPERATOR_REVIEW_PENDING');});
 await expect(x.worker.process(r.requestId)).rejects.toThrow('OPERATOR_REVIEW_PENDING');expect(x.erase).not.toHaveBeenCalled();expect(accounts.isAccountActive(id)).toBe(true);
 x.operatorReview.assertApproved.mockImplementation(input=>{expect(input).toEqual({requestId:r.requestId,planSha256:summary.planSha256});});
 expect((await x.worker.process(r.requestId)).status).toBe('completed');
 expect(requests.executionJournal(r.requestId)?.reviewSha256).toBe(summary.planSha256);
});

test('anonymous deletion watermark survives TTL and duplicate completion without resetting history',async()=>{
 const a=await issue(),r=requests.request(a.principal),x=executor(),initial=requests.recoveryWatermark();
 expect(initial).toMatchObject({completedCount:0,history:'complete-from-origin'});
 await x.worker.process(r.requestId);const after=requests.recoveryWatermark();expect(after.completedCount).toBe(1);expect(after.sha256).not.toBe(initial.sha256);
 await x.worker.process(r.requestId);expect(requests.recoveryWatermark()).toEqual(after);
 now+=86400001;requests.purgeCompleted();requests.close();requests=new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,()=>now);
 expect(requests.recoveryWatermark()).toEqual(after);
 const db=new Database(join(root,'account-deletions.sqlite'),{readonly:true});try{expect(JSON.stringify(db.prepare('SELECT * FROM deletion_watermark').all())).not.toMatch(/va_|adr_|synthetic-A/);}finally{db.close();}
});

test('legacy deletion schema migrates atomically but cannot invent earlier purged deletion history',async()=>{
 const a=await issue(),r=requests.request(a.principal);requests.close();const db=new Database(join(root,'account-deletions.sqlite'));
 db.exec('DROP TABLE deletion_watermark');db.pragma('user_version=2');db.close();
 requests=new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,()=>now);
 expect(requests.recoveryWatermark()).toMatchObject({completedCount:0,history:'legacy-unknown'});expect(requests.status(a.principal)).toEqual(r);
 await executor().worker.process(r.requestId);expect(requests.recoveryWatermark()).toMatchObject({completedCount:1,history:'legacy-unknown'});
});

test('changed personal inventory cannot reuse an earlier operator approval after a crash',async()=>{
 const a=await issue(),aid=a.principal.account.identity.accountId,r=requests.request(a.principal),x=executor(jest.fn(async()=>{throw Error('SYNTHETIC_PROVIDER_WAIT');}));
 await expect(x.worker.process(r.requestId)).rejects.toThrow('SYNTHETIC_PROVIDER_WAIT');
 reports.receive(aid,{requestId:'airq_'+'c'.repeat(32),kind:'answer',reason:'harmful',excerpt:'SYNTHETIC_LATE_REPORT'});
 const db=new Database(join(root,'account-deletions.sqlite'));try{
  const row=db.prepare('SELECT personal_inventory FROM account_deletion_journal WHERE request_id=?').get(r.requestId) as {personal_inventory:string};
  const changed=JSON.parse(row.personal_inventory);changed.personalInventory=changed.personalInventory.map((i:{scope:string})=>i.scope==='ai-reports'?reports.deletionInventory(aid):i);
  db.prepare('UPDATE account_deletion_journal SET personal_inventory=? WHERE request_id=?').run(JSON.stringify(changed),r.requestId);
 }finally{db.close();}
 await expect(x.worker.process(r.requestId)).rejects.toThrow('ACCOUNT_DELETION_SCOPE_REVIEW_REQUIRED');expect(x.erase).toHaveBeenCalledTimes(1);
});

test('optional subscription contracts cannot be silently skipped before provider deletion',async()=>{
 const a=await issue(),aid=a.principal.account.identity.accountId,r=requests.request(a.principal),sales=new SubscriptionSales(join(root,'subscription-sales.sqlite'),root,Buffer.alloc(32,21),()=>now);
 try{
  sales.record(aid,{purchaseRef:'play_'+'a'.repeat(64),productId:'verory_monthly_33',basePlanId:'monthly-33',state:'active',expiresAtMs:now+86400000,verifiedAtMs:now,eligible:true,acknowledgementPending:false,allowancePeriodKey:'b'.repeat(64)});
  const x=executor(jest.fn(async()=>{}),jest.fn(),{managedBudget:null,subscriptionSales:sales});
  expect(x.worker.dryRun(aid).blockers).toContain('SUBSCRIPTION_SALES_RETENTION_REVIEW_REQUIRED');
  await expect(x.worker.process(r.requestId)).rejects.toThrow('ACCOUNT_DELETION_UNRESOLVED_RECORDS');expect(x.erase).not.toHaveBeenCalled();expect(accounts.isAccountActive(aid)).toBe(true);expect(sales.deletionInventory(aid).count).toBe(1);
 }finally{sales.close();}
});

test('watermark update and completion roll back together when completion storage fails',async()=>{
 const a=await issue(),r=requests.request(a.principal),x=executor(),before=requests.recoveryWatermark(),db=new Database(join(root,'account-deletions.sqlite'));
 try{
  db.exec("CREATE TRIGGER fail_completion BEFORE UPDATE OF state ON account_deletion_requests WHEN NEW.state='completed' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_COMPLETE_FAILURE'); END");
  await expect(x.worker.process(r.requestId)).rejects.toThrow('SYNTHETIC_COMPLETE_FAILURE');
  expect(requests.recoveryWatermark()).toEqual(before);expect(requests.status(a.principal)?.status).toBe('requested');
  db.exec('DROP TRIGGER fail_completion');expect((await x.worker.process(r.requestId)).status).toBe('completed');expect(requests.recoveryWatermark().completedCount).toBe(1);expect(x.erase).toHaveBeenCalledTimes(1);
 }finally{db.close();}
});

test('managed cost erasure is journaled, atomic and resumable after committed work loses its acknowledgement',async()=>{
 const a=await issue();seed(a.principal);const aid=a.principal.account.identity.accountId,r=requests.request(a.principal);
 const budget=new ManagedAiBudget(join(root,'managed-ai-budget.sqlite'),root,
  {validFromMs:now-1000,validUntilMs:now+86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},
  {totalMonthlyBudgetKrw:200000,freeMonthlyBudgetKrw:200000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:2},
  ()=>({asOfMs:now,accounts:1,freeAvailable:3,freeReserved:0,paidAvailable:0,paidReserved:0,refundDebt:0,nextRenewalAtMs:now+86400000}),
  ()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),()=>now,undefined,{trialMonthlyBudgetKrw:0},undefined,
  ()=>({status:'available',currency:'usd',periodStartMs:Date.UTC(2026,9,1),periodEndMs:now,syncedAtMs:now,total:0,days:[]}));
 try{
  const plan=budget.plan();budget.beginProviderSync(plan);budget.applyProjectReceipt(plan,plan.thresholdMicros,()=>{});budget.setRunning('synthetic-start-0000001',budget.snapshot().policy.revision,true,()=>{});
  const ref=budget.reference(aid,'synthetic-job','answer_generation');budget.reserve(ref,'a'.repeat(64),123,{accountId:aid,jobId:'synthetic-job',pool:'free',operation:'answer_generation'});
  const pending=executor(jest.fn(async()=>{}),jest.fn(),{managedBudget:budget,subscriptionSales:null});
  expect(pending.worker.dryRun(aid).blockers).toContain('managed-budget-pending');
  await expect(pending.worker.process(r.requestId)).rejects.toThrow('ACCOUNT_DELETION_UNRESOLVED_RECORDS');expect(pending.erase).not.toHaveBeenCalled();
  budget.finish(ref,'success');
  budget.setRunning('synthetic-stop-00000001',budget.snapshot().policy.revision,false,()=>{});
  const before=budget.snapshot().costs.estimatedMicros,x=executor(jest.fn(async()=>{}),jest.fn(),{managedBudget:budget,subscriptionSales:null});
  const original=budget.eraseAccount.bind(budget),spy=jest.spyOn(budget,'eraseAccount').mockImplementationOnce((...args)=>{original(...args);throw Error('SYNTHETIC_ERASURE_ACK_LOST');});
  await expect(x.worker.process(r.requestId)).rejects.toThrow('SYNTHETIC_ERASURE_ACK_LOST');spy.mockRestore();
  expect(budget.deletionInventory(aid).count).toBe(0);expect(budget.snapshot().costs.estimatedMicros).toBe(before);
  expect((await x.worker.process(r.requestId)).status).toBe('completed');expect(x.erase).toHaveBeenCalledTimes(1);
  expect(requests.executionJournal(r.requestId)?.steps['managed-ai-budget']).toBe('done');expect(budget.snapshot().costs.estimatedMicros).toBe(before);
 }finally{budget.close();}
});
