import {createHash,randomBytes,randomUUID} from 'crypto';
import {mkdtempSync,mkdirSync} from 'fs';
import type {Server} from 'http';
import {join,resolve} from 'path';
import Database from 'better-sqlite3';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {ADMIN_MONITOR_STATUS} from '../../src/config/adminMonitor';
import {createAccountVerificationServer} from '../../src/server/accounts/accountVerificationServer';
import {LocalMaintenanceQuiescence,createSyntheticLocalCoverageForTests} from '../../src/server/accounts/maintenanceQuiescence';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {SqliteAccountDeletionRequests} from '../../src/server/accounts/accountDeletionRequests';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAiReports} from '../../src/server/accounts/aiReports';
import type {IssuedServerAccountSession} from '../../src/server/accounts/contracts';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {AdminMonitor} from '../../src/server/admin/adminMonitor';
import {OpenAiCosts} from '../../src/server/admin/openAiCosts';
import {OperationsStore} from '../../src/server/admin/operationsStore';
import {BetaStore} from '../../src/server/betaStore';
import {mockSafetyConfig} from '../../src/server/betaConfig';
import {mockBetaUpstream} from '../../src/server/gatewayServer';
import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {betaGenerationInput} from '../helpers/closedBeta';
import {listenLocalHttp} from '../helpers/localHttp';

// Every file is newly generated synthetic SQLite. Preserve the local artifacts
// for inspection; never open, copy or remove operational files or credentials.
const issuer='https://securetoken.google.com/verory',subject='synthetic-maintenance-owner';
const subscription='projects/verory/subscriptions/synthetic-maintenance-rtdn',purchaseToken='synthetic-maintenance-purchase';
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
function deferred<T>(){let resolve!:(value:T)=>void,reject!:(reason?:unknown)=>void;const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
const turn=()=>new Promise<void>(done=>setImmediate(done));
let root:string,now:number,base:string,ready:boolean,server:Server|undefined,issued:IssuedServerAccountSession,headers:Record<string,string>;
let beta:BetaStore,accounts:SqliteAccountStore,participation:SqliteAccountServiceParticipation,deletions:SqliteAccountDeletionRequests;
let allowances:SqliteAllowanceLedger,credits:SqliteCreditPackLedger,subscriptions:SqliteSubscriptionStore,results:SqliteAccountAiResults,reports:SqliteAiReports;
let publisher:{getProductPurchase:jest.Mock;consumeProduct:jest.Mock;getSubscription:jest.Mock;acknowledgeSubscription:jest.Mock;listVoidedPurchases:jest.Mock};
let upstream:jest.Mock,callbacks:(()=>void)[],q:LocalMaintenanceQuiescence|undefined;
const events:unknown[]=[];
const verifier={verify:async(token:string)=>{if(token!==subject)throw Error('SYNTHETIC_IDENTITY_INVALID');return {issuer,subject,provider:'firebase' as const,expiresAtMs:now+3600000,authenticatedAtMs:now-1000};}};
function purchaseResponse(){return {kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:issued.principal.obfuscatedAccountId,
  purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.synthetic-maintenance',purchaseCompletionTime:new Date(now).toISOString(),
  productLineItem:[{productId:CREDIT_PACKS[0].productId,productOfferDetails:{purchaseOptionId:'buy',quantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]};}
async function start(options:{fence?:boolean;attest?:boolean;retries?:boolean;llmTimeoutMs?:number;monitor?:AdminMonitor}={}){
  const safety=mockSafetyConfig(beta.path);if(options.llmTimeoutMs)safety.llmTimeoutMs=options.llmTimeoutMs;
  q=options.fence===false?undefined:new LocalMaintenanceQuiescence({onEvent:event=>events.push(event)});
  server=createAccountVerificationServer({phase:'ai-approved',store:beta,safety,now:()=>now,isReady:()=>ready,quiescence:q,
    acknowledgementRetries:options.retries,onLog:()=>{},playIntegrityVerifier:{decode:async()=>{throw Error('UNUSED_SYNTHETIC_INTEGRITY');}},
    authority:{accounts,verifier,participation,allowances,subscriptions,publisher,reports,deletions,operations:options.monitor,
      identities:[hash(JSON.stringify([issuer,subject]))],installs:[hash(beta.accountInstallProof(headers.Authorization).sessionId)],
      notification:{subscription,authenticate:{verify:async h=>{if(h!=='Bearer synthetic-oidc')throw Error('SYNTHETIC_AUTH_INVALID');}}},
      creditPacks:{ledger:credits,publisher,salesEnabled:true,allowTestPurchases:true,now:()=>now}},
    ai:{results,upstream:{upstreamMode:'mock',mockUpstream:(...args)=>upstream(...args)}}});
  if(q&&options.attest!==false)q.attestSyntheticCoverage({bindingOwner:server,
    surfaces:['http-request','ai-settlement','ai-results-purge','ai-reports-purge','accounts-purge','deletions-purge',...(options.retries?['billing-retry' as const]:[])],
    capability:createSyntheticLocalCoverageForTests(),unknownWriters:[]});
  callbacks=[];const actual=setInterval,intervals=jest.spyOn(global,'setInterval').mockImplementation(((handler:()=>void,delay?:number,...args:unknown[])=>{
    if(delay===60000)callbacks.push(handler);return actual(handler,delay,...args);
  }) as typeof setInterval);
  try{base=await listenLocalHttp(server);}finally{intervals.mockRestore();}
}
async function stop(){if(server){const active=server;server=undefined;active.closeAllConnections();await new Promise<void>(done=>active.close(()=>done()));}}
const envelope=()=>({subscription,message:{messageId:'synthetic-maintenance-redelivery',data:Buffer.from(JSON.stringify({version:'1.0',packageName:'com.justspeak.app',eventTimeMillis:String(now),oneTimeProductNotification:{version:'1.0',notificationType:1,purchaseToken}})).toString('base64')}});
const rtdn=(signal?:AbortSignal)=>fetch(base+'/api/v1/billing/rtdn',{method:'POST',headers:{Authorization:'Bearer synthetic-oidc','Content-Type':'application/json'},body:JSON.stringify(envelope()),signal});
const generate=(job:string)=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers,body:JSON.stringify({...betaGenerationInput(),submissionId:job})});
const recover=(job:string)=>fetch(base+'/api/v1/account/ai-result',{method:'POST',headers,body:JSON.stringify({job_id:job,operation:'answer_generation'})});
const drain=()=>q!.drain({owner:{},timeoutMs:3000});
const owner=()=>issued.principal.account.identity.accountId;
// Assertions made during DRAINING/QUIESCED use an explicitly read-only SQLite
// connection or SELECT-only inventory APIs. Do not call a status helper that
// could acquire an IMMEDIATE transaction or perform lazy enrollment/cleanup.
function creditRows(){
  const db=new Database(join(root,'credit-packs.sqlite'),{readonly:true,fileMustExist:true});
  try{return {purchasedCredits:(db.prepare('SELECT COALESCE(SUM(credits),0) AS n FROM credit_purchases WHERE account_id=?').get(owner()) as {n:number}).n,
    committed:(db.prepare("SELECT COUNT(*) AS n FROM credit_jobs WHERE account_id=? AND state='committed'").get(owner()) as {n:number}).n,
    reserved:(db.prepare("SELECT COUNT(*) AS n FROM credit_jobs WHERE account_id=? AND state='reserved'").get(owner()) as {n:number}).n};}
  finally{db.close();}
}
const report=()=>reports.receive(owner(),{requestId:'airq_'+ '1'.repeat(32),reason:'harmful',kind:'answer',excerpt:'SYNTHETIC_PRIVATE_BODY'});
beforeEach(async()=>{
  const artifacts=resolve('artifacts');mkdirSync(artifacts,{recursive:true});root=mkdtempSync(join(artifacts,'task-011-maintenance-'));
  now=Date.UTC(2026,9,31);ready=true;events.length=0;
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  deletions=new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,()=>now);
  allowances=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,91),()=>now,allowances);
  subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,92));
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,93),60000,()=>now);
  reports=new SqliteAiReports(join(root,'ai-reports.sqlite'),root,Buffer.alloc(32,94),60000,()=>now);
  const installId='jmi_'+randomBytes(32).toString('base64url'),challenge=beta.createPlayChallenge(installId);
  const credential=beta.completePlayBootstrap({challengeId:challenge.challenge_id,installId,nonce:challenge.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  const authorization='Bearer '+credential,requestId='areq_'+randomUUID(),service=new AccountSessionService(accounts,verifier,h=>beta.accountInstallProof(h),()=>now);
  issued=await service.exchange(authorization,requestId,subject,service.challenge(authorization,requestId).revision);
  participation.accept(issued.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});credits.enroll(issued.principal);
  headers={Authorization:authorization,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':subject,'X-Verory-AI-Workflow':'answer_generation','Content-Type':'application/json'};
  upstream=jest.fn(mockBetaUpstream);publisher={getProductPurchase:jest.fn(async()=>purchaseResponse()),consumeProduct:jest.fn(async()=>{}),
    listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]})),getSubscription:jest.fn(async()=>{throw Error('UNUSED_SYNTHETIC_SUBSCRIPTION');}),acknowledgeSubscription:jest.fn(async()=>{})};
});
afterEach(async()=>{
  await stop();jest.restoreAllMocks();reports.close();results.close();subscriptions.close();credits.close();allowances.close();deletions.close();participation.close();accounts.close();beta.close();
  expect(JSON.stringify(events)).not.toMatch(/SYNTHETIC_PRIVATE_BODY|synthetic-maintenance-purchase|synthetic-maintenance-owner|airq_|va_/);
});

test('unattested server cannot label idle HTTP and timers as a complete local writer set',async()=>{
  await start({attest:false});await expect(drain()).rejects.toThrow('UNKNOWN_WRITER_NO_GO');
  expect(q!.snapshot()).toMatchObject({state:'FAILED',productionGate:'NO_GO_EXTERNAL_WRITERS'});
  expect((await rtdn()).status).toBe(503);expect(publisher.getProductPurchase).not.toHaveBeenCalled();
});

test('RTDN Publisher pending holds drain through grant, consume and final recovery commit; refused notifications get retryable 503',async()=>{
  const entered=deferred<void>(),gate=deferred<unknown>();publisher.getProductPurchase.mockImplementationOnce(()=>{entered.resolve();return gate.promise;});await start();
  const first=rtdn();await entered.promise;let completed=false;const draining=drain().then(lease=>{completed=true;return lease;});
  try{
    await turn();expect(completed).toBe(false);expect(q!.snapshot()).toMatchObject({state:'DRAINING'});expect(q!.snapshot().inFlight).toBeGreaterThan(0);
    expect((await rtdn()).status).toBe(503);expect(publisher.getProductPurchase).toHaveBeenCalledTimes(1);
    for(const path of ['/health','/privacy-policy','/account-deletion'])expect((await fetch(base+path)).status).toBe(200);
    expect((await fetch(base+'/readiness')).status).toBe(503);expect(creditRows().purchasedCredits).toBe(0);
  }finally{gate.resolve(purchaseResponse());}
  expect((await first).status).toBe(204);const lease=await draining;expect(q!.snapshot()).toMatchObject({state:'QUIESCED',inFlight:0,productionGate:'NO_GO_EXTERNAL_WRITERS'});
  expect(creditRows().purchasedCredits).toBe(5);expect(credits.receipts(issued.principal)).toHaveLength(1);expect(credits.isConsumed(purchaseReference(purchaseToken))).toBe(true);
  q!.resume(lease);expect((await rtdn()).status).toBe(204);expect(credits.receipts(issued.principal)).toHaveLength(1);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
});

test('in-flight RTDN failure commits durable retry before drain completes and redelivery grants exactly once',async()=>{
  const entered=deferred<void>(),gate=deferred<unknown>();publisher.getProductPurchase.mockImplementationOnce(()=>{entered.resolve();return gate.promise;});await start();
  const first=rtdn();await entered.promise;const draining=drain();gate.reject(Error('SYNTHETIC_PROVIDER_OFFLINE'));
  expect((await first).status).toBe(503);const lease=await draining;
  expect(credits.recoveryDiagnostics()).toEqual([{purchaseRef:purchaseReference(purchaseToken),state:'retry',reason:'RECOVERY_RETRY'}]);
  expect(credits.receipts(issued.principal)).toHaveLength(0);q!.resume(lease);
  expect((await rtdn()).status).toBe(204);expect((await rtdn()).status).toBe(204);expect(credits.receipts(issued.principal)).toHaveLength(1);
  expect(creditRows().purchasedCredits).toBe(5);
});

test('listening consume retry is tracked past external success until its SQLite consume and recovery records commit',async()=>{
  credits.grant(issued.principal,purchaseToken,CREDIT_PACKS[0].productId,'{}');
  const entered=deferred<void>(),gate=deferred<void>();publisher.consumeProduct.mockImplementationOnce(()=>{entered.resolve();return gate.promise;});await start({retries:true});await entered.promise;
  let completed=false;const draining=drain().then(lease=>{completed=true;return lease;});
  try{await turn();for(const callback of callbacks)callback();await turn();expect(completed).toBe(false);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);expect(credits.isConsumed(purchaseReference(purchaseToken))).toBe(false);}
  finally{gate.resolve();}
  await draining;expect(credits.isConsumed(purchaseReference(purchaseToken))).toBe(true);expect(credits.receipts(issued.principal)).toHaveLength(1);
  expect(credits.recoveryDiagnostics()).toEqual([{purchaseRef:purchaseReference(purchaseToken),state:'purchased',reason:'PURCHASE_DELIVERED'}]);
});

test('AI final work stays admitted through provider, retained result and final ledger commit while new AI is refused',async()=>{
  const entered=deferred<void>(),gate=deferred<void>();upstream.mockImplementationOnce(async(o,i,s)=>{entered.resolve();await gate.promise;return mockBetaUpstream(o,i,s);});await start();
  const job='maintenance-final',first=generate(job);await entered.promise;const draining=drain();
  const actual=credits.settleJob.bind(credits),commits:unknown[]=[];jest.spyOn(credits,'settleJob').mockImplementation((...args)=>{commits.push(q!.snapshot());return actual(...args);});
  try{expect((await generate('maintenance-denied')).status).toBe(503);expect(credits.jobForSettlement(owner(),job)?.state).toBe('reserved');expect(upstream).toHaveBeenCalledTimes(1);}
  finally{gate.resolve();}
  expect((await first).status).toBe(200);const lease=await draining;
  expect(commits.length).toBeGreaterThan(0);expect(commits.every(s=>(s as any).state==='DRAINING'&&(s as any).inFlight>0)).toBe(true);
  expect(credits.jobForSettlement(owner(),job)?.state).toBe('committed');expect(creditRows()).toMatchObject({committed:1,reserved:0});
  q!.resume(lease);expect((await recover(job)).status).toBe(200);expect(creditRows()).toMatchObject({committed:1,reserved:0});expect(upstream).toHaveBeenCalledTimes(1);
});

test('AI timeout response does not make an unresolved provider Promise idle or manufacture a completed receipt',async()=>{
  const entered=deferred<void>(),gate=deferred<void>();upstream.mockImplementationOnce(async(o,i)=>{entered.resolve();await gate.promise;return mockBetaUpstream(o,i,new AbortController().signal);});await start({llmTimeoutMs:25});
  const job='maintenance-timeout',first=generate(job);await entered.promise;expect((await first).status).toBe(504);
  let completed=false;const draining=drain().then(lease=>{completed=true;return lease;});
  try{await turn();expect(completed).toBe(false);expect(q!.snapshot().inFlight).toBeGreaterThan(0);expect(credits.jobForSettlement(owner(),job)?.state).toBe('reserved');}
  finally{gate.resolve();}
  await draining;expect(q!.snapshot()).toMatchObject({state:'QUIESCED',inFlight:0});expect(credits.jobForSettlement(owner(),job)?.state).toBe('reserved');
  expect(creditRows()).toMatchObject({committed:0,reserved:1});
});

test('readiness false alone still permits expiry writes in unchanged production defaults',async()=>{
  await start({fence:false});report();expect(reports.deletionInventory(owner()).count).toBe(1);ready=false;now+=60001;
  expect((await fetch(base+'/readiness')).status).toBe(503);for(const callback of callbacks)callback();
  expect(reports.deletionInventory(owner()).count).toBe(0);expect(q).toBeUndefined();
});

test('fenced TTL and GET lazy billing writes are refused; resume preserves the original writer behavior',async()=>{
  await start();report();const lease=await drain();now+=60001;
  const enroll=jest.spyOn(credits,'enroll');for(const callback of callbacks)callback();
  expect(reports.deletionInventory(owner()).count).toBe(1);expect((await fetch(base+'/api/v1/billing/status',{headers})).status).toBe(503);expect(enroll).not.toHaveBeenCalled();
  expect((await fetch(base+'/api/v1/account/deletion/status',{headers})).status).toBe(503);
  q!.resume(lease);expect((await fetch(base+'/api/v1/billing/status',{headers})).status).toBe(200);expect(enroll).toHaveBeenCalled();
  for(const callback of callbacks)callback();expect(reports.deletionInventory(owner()).count).toBe(0);
});

test('drain requested inside synchronous TTL cleanup cannot report quiesced before that cleanup commits',async()=>{
  await start();report();now+=60001;let draining:ReturnType<typeof drain>|undefined;const before=reports.purgeExpired.bind(reports);
  const purge=jest.spyOn(reports,'purgeExpired').mockImplementationOnce(()=>{draining=drain();expect(q!.snapshot()).toMatchObject({state:'DRAINING'});expect(q!.snapshot().inFlight).toBeGreaterThan(0);return before();});
  for(const callback of callbacks)callback();expect(purge).toHaveBeenCalledTimes(1);expect(draining).toBeDefined();await draining;
  expect(reports.deletionInventory(owner()).count).toBe(0);expect(q!.snapshot()).toMatchObject({state:'QUIESCED',inFlight:0});
});

test('periodic AI settlement holds drain across the ledger commit and the separate result-journal commit',async()=>{
  await start();const job='maintenance-settlement-retry';
  const failed=jest.spyOn(credits,'settleJob').mockImplementationOnce(()=>{throw Error('SYNTHETIC_FINAL_COMMIT_RETRY');});
  expect((await generate(job)).status).toBe(503);failed.mockRestore();expect(credits.jobForSettlement(owner(),job)?.state).toBe('reserved');
  let draining:ReturnType<typeof drain>|undefined;const applied=results.markSettlementApplied.bind(results);
  const mark=jest.spyOn(results,'markSettlementApplied').mockImplementationOnce((...args)=>{
    expect(credits.jobForSettlement(owner(),job)?.state).toBe('committed');draining=drain();
    expect(q!.snapshot()).toMatchObject({state:'DRAINING'});expect(q!.snapshot().inFlight).toBeGreaterThan(0);return applied(...args);
  });
  for(const callback of callbacks)callback();expect(mark).toHaveBeenCalledTimes(1);expect(draining).toBeDefined();await draining;
  expect(q!.snapshot()).toMatchObject({state:'QUIESCED',inFlight:0});expect(results.settlementDiagnostics()).toEqual([expect.objectContaining({state:'commit',applied:true,outcome:'committed'})]);
  expect(creditRows()).toMatchObject({committed:1,reserved:0});
});

test('HTTP client cancellation cannot discharge outstanding RTDN provider work before its final retry write',async()=>{
  const entered=deferred<void>(),gate=deferred<unknown>();publisher.getProductPurchase.mockImplementationOnce(()=>{entered.resolve();return gate.promise;});await start();
  const disconnected=deferred<void>();server!.once('request',(_request,response)=>response.once('close',()=>disconnected.resolve()));
  const controller=new AbortController(),first=rtdn(controller.signal).catch(error=>error);await entered.promise;controller.abort();await first;await disconnected.promise;
  let completed=false;const draining=drain().then(lease=>{completed=true;return lease;});
  try{await turn();expect(completed).toBe(false);expect(q!.snapshot().inFlight).toBeGreaterThan(0);}
  finally{gate.resolve(purchaseResponse());}
  await draining;expect(creditRows().purchasedCredits).toBe(0);expect(credits.receipts(issued.principal)).toHaveLength(0);
  expect(credits.recoveryDiagnostics()).toEqual([{purchaseRef:purchaseReference(purchaseToken),state:'retry',reason:'RECOVERY_RETRY'}]);
});

test('server close invalidates drain with consume outstanding; a new server resumes the durable retry without another grant',async()=>{
  credits.grant(issued.principal,purchaseToken,CREDIT_PACKS[0].productId,'{}');
  const entered=deferred<void>(),gate=deferred<void>();publisher.consumeProduct.mockImplementationOnce(()=>{entered.resolve();return gate.promise;});
  await start({retries:true});await entered.promise;const old=q!,draining=drain().catch(error=>error);
  await stop();expect(old.snapshot()).toMatchObject({state:'CLOSED'});expect(old.snapshot().inFlight).toBeGreaterThan(0);
  const failure=await draining;expect(failure).toBeInstanceOf(Error);expect(credits.isConsumed(purchaseReference(purchaseToken))).toBe(false);
  gate.resolve();for(let i=0;i<50&&old.snapshot().inFlight;i++)await turn();
  expect(old.snapshot()).toMatchObject({state:'CLOSED',inFlight:0});expect(credits.receipts(issued.principal)).toHaveLength(1);
  expect(credits.recoveryDiagnostics()).toEqual([{purchaseRef:purchaseReference(purchaseToken),state:'retry',reason:'RECOVERY_RETRY'}]);
  await start({retries:true});for(let i=0;i<50&&!credits.isConsumed(purchaseReference(purchaseToken));i++)await turn();
  expect(credits.isConsumed(purchaseReference(purchaseToken))).toBe(true);expect(credits.receipts(issued.principal)).toHaveLength(1);
  expect(creditRows().purchasedCredits).toBe(5);expect(q!.snapshot().productionGate).toBe('NO_GO_EXTERNAL_WRITERS');
});

test('cancelled account exchange retains the late verifier catch and failExchange transaction in its writer scope',async()=>{
  await start();const requestId='areq_'+randomUUID();
  const challenge=await fetch(base+'/api/v1/account/challenge',{method:'POST',headers,body:JSON.stringify({request_id:requestId})});expect(challenge.status).toBe(200);
  const revision=(await challenge.json()).revision,entered=deferred<void>(),gate=deferred<Awaited<ReturnType<typeof verifier.verify>>>();
  jest.spyOn(verifier,'verify').mockImplementationOnce(()=>{entered.resolve();return gate.promise;});
  const failures:ReturnType<LocalMaintenanceQuiescence['snapshot']>[]=[],actual=accounts.failExchange.bind(accounts),finish=jest.spyOn(accounts,'finishExchange');
  jest.spyOn(accounts,'failExchange').mockImplementation(ticket=>{failures.push(q!.snapshot());return actual(ticket);});
  const disconnected=deferred<void>();server!.once('request',(_request,response)=>response.once('close',()=>disconnected.resolve()));
  const controller=new AbortController(),request=fetch(base+'/api/v1/account/session',{method:'POST',headers,signal:controller.signal,
    body:JSON.stringify({request_id:requestId,id_token:subject,expected_revision:revision})}).catch(error=>error);
  await entered.promise;controller.abort();await request;await disconnected.promise;await turn();const before=failures.length;
  let completed=false;const draining=drain().then(lease=>{completed=true;return lease;});
  try{await turn();expect(completed).toBe(false);expect(q!.snapshot().inFlight).toBeGreaterThan(0);}
  finally{gate.reject(Error('SYNTHETIC_VERIFIER_LATE_FAILURE'));}
  await draining;expect(failures.length).toBeGreaterThan(before);expect(failures.at(-1)).toMatchObject({state:'DRAINING'});
  expect(failures.at(-1)!.inFlight).toBeGreaterThan(0);expect(finish).not.toHaveBeenCalled();expect(q!.snapshot()).toMatchObject({state:'QUIESCED',inFlight:0});
});

test('cancelled billing verification retains late consume persistence and cannot create a second grant or response',async()=>{
  await start();const entered=deferred<void>(),gate=deferred<void>();publisher.consumeProduct.mockImplementationOnce(()=>{entered.resolve();return gate.promise;});
  const disconnected=deferred<void>();let finishes=0;server!.once('request',(_request,response)=>{response.once('close',()=>disconnected.resolve());response.on('finish',()=>finishes++);});
  const controller=new AbortController(),request=fetch(base+'/api/v1/billing/verify',{method:'POST',headers,signal:controller.signal,body:JSON.stringify({purchaseToken})}).catch(error=>error);
  await entered.promise;expect(credits.receipts(issued.principal)).toHaveLength(1);controller.abort();await request;await disconnected.promise;await turn();
  let completed=false;const draining=drain().then(lease=>{completed=true;return lease;});
  try{await turn();expect(completed).toBe(false);expect(q!.snapshot().inFlight).toBeGreaterThan(0);expect(credits.isConsumed(purchaseReference(purchaseToken))).toBe(false);}
  finally{gate.resolve();}
  const lease=await draining;expect(credits.isConsumed(purchaseReference(purchaseToken))).toBe(true);expect(credits.receipts(issued.principal)).toHaveLength(1);expect(finishes).toBe(0);
  q!.resume(lease);const replay=await fetch(base+'/api/v1/billing/verify',{method:'POST',headers,body:JSON.stringify({purchaseToken})});expect(replay.status).toBe(200);
  expect(credits.receipts(issued.principal)).toHaveLength(1);expect(creditRows().purchasedCredits).toBe(5);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
});

test('timed-out admin GET retains asynchronous cost cache save after the HTTP response and through drain',async()=>{
  const operations=new OperationsStore(join(root,'operations.sqlite'),root),entered=deferred<void>(),gate=deferred<Response>();
  const fetchCosts=jest.fn(async(input:RequestInfo|URL)=>{entered.resolve();const response=await gate.promise;Object.defineProperty(response,'url',{value:String(input)});return response;});
  const costs=new OpenAiCosts({key:'sk-admin-SYNTHETIC_ONLY',projectId:'proj_synthetic',now:()=>now,fetch:fetchCosts as typeof fetch,
    load:()=>operations.loadCosts(),save:value=>operations.saveCosts(value)});
  const monitor=new AdminMonitor([hash(JSON.stringify([issuer,subject]))],operations,costs,()=>now);
  let timerSpy:jest.SpyInstance|undefined;
  try{
    await start({monitor});const realTimeout=setTimeout;
    // Exercise the existing ten-second route timeout without waiting ten wall
    // seconds. This changes only this test's timer scheduler, not server code.
    timerSpy=jest.spyOn(global,'setTimeout').mockImplementation(((handler:()=>void,delay?:number,...args:unknown[])=>realTimeout(handler,delay===10000?30:delay,...args)) as typeof setTimeout);
    const request=fetch(base+ADMIN_MONITOR_STATUS,{headers});await entered.promise;expect((await request).status).toBe(408);timerSpy.mockRestore();timerSpy=undefined;
    expect(operations.loadCosts()).toBeNull();const save=operations.saveCosts.bind(operations),states:unknown[]=[];
    jest.spyOn(operations,'saveCosts').mockImplementation(value=>{states.push(q!.snapshot());return save(value);});
    let completed=false;const draining=drain().then(lease=>{completed=true;return lease;});
    await turn();expect(completed).toBe(false);expect(q!.snapshot().inFlight).toBeGreaterThan(0);
    gate.resolve(new Response(JSON.stringify({object:'page',data:[],has_more:false}),{status:200,headers:{'Content-Type':'application/json'}}));
    await draining;expect(states).toEqual([expect.objectContaining({state:'DRAINING'})]);expect((states[0] as any).inFlight).toBeGreaterThan(0);
    expect(operations.loadCosts()).toMatchObject({status:'available',total:0});expect(q!.snapshot()).toMatchObject({state:'QUIESCED',inFlight:0});expect(fetchCosts).toHaveBeenCalledTimes(1);
  }finally{timerSpy?.mockRestore();gate.resolve(new Response('{}'));await stop();operations.close();}
});
