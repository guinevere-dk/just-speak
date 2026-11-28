import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {createHash,randomBytes,randomUUID} from 'crypto';
import type {Server} from 'http';
import Database from 'better-sqlite3';
import {BetaStore} from '../../src/server/betaStore';
import {mockSafetyConfig} from '../../src/server/betaConfig';
import {createGatewayServer,mockBetaUpstream} from '../../src/server/gatewayServer';
import {createAccountVerificationServer} from '../../src/server/accounts/accountVerificationServer';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {SqliteAccountAiResults,AI_SETTLEMENT_GRACE_MS} from '../../src/server/accounts/accountAiResults';
import {AccountAiSettlement} from '../../src/server/accounts/accountAiSettlement';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {createAccountGatewayComposition,CREDIT_PACK_ACCOUNT_POLICY_ID} from '../../src/server/accounts/accountGatewayComposition';
import type {IssuedServerAccountSession} from '../../src/server/accounts/contracts';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {betaGenerationInput} from '../helpers/closedBeta';
import {listenLocalHttp} from '../helpers/localHttp';
import {vaultFixture} from './fixture';

// Actual loopback routes and SQLite stores; identity/provider responses are synthetic.
// A separate real local learning fixture witnesses that server settlement cannot
// mutate original recordings, notes, current scripts or previously saved feedback.
const tokenA='synthetic-settlement-owner-A',tokenB='synthetic-settlement-owner-B';
const issuer='https://securetoken.google.com/verory',key=Buffer.alloc(32,65),ttl=60000;
let root:string,now:number,base:string,install:string,headers:Record<string,string>,issued:IssuedServerAccountSession;
let server:Server|undefined,beta:BetaStore,accounts:SqliteAccountStore,service:AccountSessionService;
let legacy:SqliteAllowanceLedger,credits:SqliteCreditPackLedger,results:SqliteAccountAiResults,participation:SqliteAccountServiceParticipation,subscriptions:SqliteSubscriptionStore;
let upstream:jest.Mock,publisher:any,local:Awaited<ReturnType<typeof vaultFixture>>,localBefore:string,audioBefore:string;
const verifier={verify:async(token:string)=>{
  if(token!==tokenA&&token!==tokenB)throw Error('SYNTHETIC_IDENTITY_INVALID');
  return {issuer,subject:token,provider:'firebase' as const,expiresAtMs:now+3600000,authenticatedAtMs:now-1000};
}};
function open(){
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));
  accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  legacy=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key,()=>now,legacy);
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,66),ttl,()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,67));
  service=new AccountSessionService(accounts,verifier,h=>beta.accountInstallProof(h),()=>now);
}
function close(){subscriptions.close();participation.close();results.close();credits.close();legacy.close();accounts.close();beta.close();}
async function login(token=tokenA,accept=false){
  const id='areq_'+randomUUID(),authorization='Bearer '+install,revision=service.challenge(authorization,id).revision;
  issued=await service.exchange(authorization,id,token,revision);
  headers={Authorization:authorization,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':token,'X-Verory-AI-Workflow':'answer_generation','Content-Type':'application/json'};
  if(accept)participation.accept(issued.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});
}
async function start(verification=false){
  const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=200;safety.perTokenConcurrency=3;safety.globalConcurrency=5;
  const creditPacks={ledger:credits,publisher,salesEnabled:true,allowTestPurchases:true,now:()=>now};
  if(verification){
    const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
    server=createAccountVerificationServer({phase:'ai-approved',store:beta,safety,now:()=>now,isReady:()=>true,onLog:()=>{},
      playIntegrityVerifier:{decode:async()=>{throw Error('UNUSED_SYNTHETIC_INTEGRITY');}},
      authority:{accounts,verifier,participation,allowances:legacy,subscriptions,publisher,creditPacks,
        identities:[tokenA,tokenB].map(subject=>hash(JSON.stringify([issuer,subject]))),installs:[hash(beta.accountInstallProof(headers.Authorization).sessionId)],
        notification:{subscription:'projects/verory/subscriptions/synthetic',authenticate:{verify:async()=>{throw Error('UNUSED_SYNTHETIC_NOTIFICATION');}}}},
      ai:{results,upstream:{upstreamMode:'mock',mockUpstream:(...args)=>upstream(...args)}}});
  }else{
    const composition=createAccountGatewayComposition({accounts:service,participation,allowances:legacy,results,creditPacks,candidatePolicyId:CREDIT_PACK_ACCOUNT_POLICY_ID,now:()=>now});
    server=createGatewayServer({upstreamMode:'mock',store:beta,safety,...composition,onLog:()=>{},mockUpstream:(...args)=>upstream(...args)});
  }
  base=await listenLocalHttp(server);
}
async function stop(){if(server){const active=server;server=undefined;active.closeAllConnections();await new Promise<void>(done=>active.close(()=>done()));}}
const owner=()=>issued.principal.account.identity.accountId;
const generate=(job:string)=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers,body:JSON.stringify({...betaGenerationInput(),submissionId:job})});
const recover=(job:string,operation='answer_generation')=>fetch(base+'/api/v1/account/ai-result',{method:'POST',headers,body:JSON.stringify({job_id:job,operation})});
async function balance(){const response=await fetch(base+'/api/v1/billing/allowance',{headers});expect(response.status).toBe(200);return response.json();}
async function transcribe(job:string){
  const form=new FormData();form.append('requestId','synthetic-asr');form.append('submissionId',job);form.append('duration_ms','1000');
  form.append('file',new Blob([Buffer.from([0,0,0,24,102,116,121,112,77,52,65,32])],{type:'audio/m4a'}),'synthetic.m4a');
  const asrHeaders={...headers};delete asrHeaders['Content-Type'];return fetch(base+'/api/v1/transcribe',{method:'POST',headers:asrHeaders,body:form});
}
function reconciler(){return new AccountAiSettlement({results,allowances:credits,isAccountActive:id=>{try{accounts.billingBinding(id);return true;}catch{return false;}}});}
beforeEach(async()=>{
  root=mkdtempSync(join(tmpdir(),'verory-settlement-http-'));now=Date.UTC(2026,9,30);upstream=jest.fn(mockBetaUpstream);open();
  const installId='jmi_'+randomBytes(32).toString('base64url'),challenge=beta.createPlayChallenge(installId);
  install=beta.completePlayBootstrap({challengeId:challenge.challenge_id,installId,nonce:challenge.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  await login(tokenA,true);publisher={getProductPurchase:jest.fn(async()=>{throw Error('UNUSED_SYNTHETIC_PURCHASE');}),consumeProduct:jest.fn(async()=>{}),getSubscription:jest.fn(async()=>{throw Error('UNUSED_SYNTHETIC_SUBSCRIPTION');}),acknowledgeSubscription:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]}))};
  local=await vaultFixture();localBefore=await local.snapshot();audioBefore=local.hash();await start();
});
afterEach(async()=>{
  await stop();close();expect(await local.snapshot()).toBe(localBefore);expect(local.hash()).toBe(audioBefore);local.close();
  if(!resolve(root).startsWith(resolve(tmpdir())+sep)||!root.split(/[\\/]/).at(-1)?.startsWith('verory-settlement-http-'))throw Error('UNSAFE_TEST_CLEANUP');
  rmSync(root,{recursive:true,force:true});
});

test('uncertain final timeout remains pending briefly, then recovery releases once after grace and never dispatches again',async()=>{
  const job='uncertain-final';upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));
  expect((await generate(job)).status).toBe(504);expect(await balance()).toMatchObject({remaining:3,reserved:1,available:2});
  now+=60000;expect(await (await recover(job)).json()).toEqual({state:'pending'});expect(await balance()).toMatchObject({reserved:1});
  now+=AI_SETTLEMENT_GRACE_MS;await login();expect(await (await recover(job)).json()).toEqual({state:'failed'});
  expect(await balance()).toMatchObject({remaining:3,reserved:0,available:3});expect(credits.jobInfo(issued.principal,job)?.state).toBe('released');
  expect((await generate(job)).status).toBe(409);expect(await (await recover(job)).json()).toEqual({state:'failed'});expect(upstream).toHaveBeenCalledTimes(1);
});

test('successful ASR then definitive final spend rejection releases the customer hold once without replaying either stage after restart',async()=>{
  const job='asr-before-cap';expect((await transcribe(job)).status).toBe(200);
  expect(await balance()).toMatchObject({remaining:3,reserved:1,available:2});
  upstream.mockRejectedValueOnce(new GatewayError('PROJECT_SPEND_LIMIT_EXCEEDED','gw_12345678-1234-1234-1234-123456789abc'));
  const response=await generate(job);expect(response.status).toBe(429);expect(await response.json()).toMatchObject({error_code:'SERVICE_NOT_READY',retryable:false});
  expect(await balance()).toMatchObject({remaining:3,reserved:0,available:3});
  expect(credits.jobInfo(issued.principal,job)?.state).toBe('released');expect(upstream).toHaveBeenCalledTimes(2);
  await stop();close();open();await start();await login();
  expect(await (await recover(job)).json()).toEqual({state:'failed'});
  expect((await generate(job)).status).toBe(409);expect((await transcribe(job)).status).toBe(409);
  expect(await balance()).toMatchObject({remaining:3,reserved:0,available:3});expect(upstream).toHaveBeenCalledTimes(2);
});

test('ASR alone stays resumable until TTL and an expired transcript never produces a debit or new upload',async()=>{
  const job='asr-only';expect((await transcribe(job)).status).toBe(200);expect(await balance()).toMatchObject({remaining:3,reserved:1});
  now+=ttl-1;expect(await (await recover(job)).json()).toEqual({state:'not_started'});expect(upstream).toHaveBeenCalledTimes(1);
  now+=2;const expired=await recover(job);expect([200,410]).toContain(expired.status);expect(await expired.json()).not.toMatchObject({state:'pending'});
  now+=AI_SETTLEMENT_GRACE_MS;await login();expect(await (await recover(job)).json()).toEqual({state:'failed'});
  expect(await balance()).toMatchObject({remaining:3,reserved:0,available:3});expect((await transcribe(job)).status).not.toBe(200);expect(upstream).toHaveBeenCalledTimes(1);
});

test('final result retained before a ledger write failure commits exactly once across reopened stores and reauthentication',async()=>{
  const job='retained-before-ledger';const fail=jest.spyOn(credits,'settleJob').mockImplementationOnce(()=>{throw Error('SYNTHETIC_LEDGER_WRITE_FAILURE');});
  expect((await generate(job)).status).toBe(503);fail.mockRestore();expect(credits.jobInfo(issued.principal,job)?.state).toBe('reserved');
  await stop();close();open();await start();await login();
  const first=await recover(job);expect(first.status).toBe(200);const response=await first.json();expect(response.state).toBe('ready');
  expect(credits.jobInfo(issued.principal,job)?.state).toBe('committed');expect(await balance()).toMatchObject({remaining:2,reserved:0});
  expect(await (await recover(job)).json()).toEqual(response);expect(await balance()).toMatchObject({remaining:2,reserved:0});expect(upstream).toHaveBeenCalledTimes(1);
});

test('a committed result survives the response-side crash with no second charge or provider request',async()=>{
  const job='commit-before-response';const actual=credits.settleJob.bind(credits);
  const fail=jest.spyOn(credits,'settleJob').mockImplementationOnce((...args)=>{actual(...args);throw Error('SYNTHETIC_AFTER_COMMIT');});
  expect((await generate(job)).status).toBe(503);fail.mockRestore();expect(credits.jobInfo(issued.principal,job)?.state).toBe('committed');
  await stop();close();open();await start();await login();
  expect((await recover(job)).status).toBe(200);expect(await balance()).toMatchObject({remaining:2,reserved:0});expect(upstream).toHaveBeenCalledTimes(1);
});

test('startup commits validated success after payload TTL without reviving expired content or dispatch permission',async()=>{
  const job='success-after-ttl';const fail=jest.spyOn(credits,'settleJob').mockImplementationOnce(()=>{throw Error('SYNTHETIC_BEFORE_LEDGER_WRITE');});
  expect((await generate(job)).status).toBe(503);fail.mockRestore();const accountId=owner();
  await stop();close();now+=ttl+1;open();await login();await start(true);
  expect(credits.jobForSettlement(accountId,job)?.state).toBe('committed');expect(await balance()).toMatchObject({remaining:2,reserved:0});
  expect((await recover(job)).status).toBe(410);expect((await generate(job)).status).toBe(410);expect(upstream).toHaveBeenCalledTimes(1);
});

test('pre-upgrade committed result with expired payload stays charged and expired after the new observation grace',async()=>{
  const job='legacy-committed-expired';expect((await generate(job)).status).toBe(200);const accountId=owner();
  expect(credits.jobForSettlement(accountId,job)?.state).toBe('committed');now+=ttl+1;results.purgeExpired();await stop();results.close();
  // Simulate the actual v2 result journal: expired marker remains, settlement
  // metadata did not exist before TASK-002, and the ledger already committed.
  const previous=new Database(join(root,'account-ai.sqlite'));
  try{previous.exec('DROP TABLE ai_settlements; PRAGMA user_version=2;');}finally{previous.close();}
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,66),ttl,()=>now);await start();
  expect((await recover(job)).status).toBe(410);now+=AI_SETTLEMENT_GRACE_MS+1;await login();
  expect((await recover(job)).status).toBe(410);reconciler().run();expect(credits.jobForSettlement(accountId,job)?.state).toBe('committed');
  expect(await balance()).toMatchObject({remaining:2,reserved:0});expect((await generate(job)).status).toBe(410);expect(upstream).toHaveBeenCalledTimes(1);
  expect(results.settlementDiagnostics().some(item=>item.state==='release'&&!item.applied)).toBe(false);
});

test('late provider completion after the durable release fence cannot recreate a result or debit',async()=>{
  const job='late-after-fence';let resume!:()=>void,entered!:()=>void;const gate=new Promise<void>(r=>resume=r),started=new Promise<void>(r=>entered=r);
  upstream.mockImplementationOnce(async(o,i,s)=>{entered();await gate;return mockBetaUpstream(o,i,s);});
  const request=generate(job);await started;const accountId=owner();
  try{now+=AI_SETTLEMENT_GRACE_MS+1;reconciler().run();expect(credits.jobForSettlement(accountId,job)?.state).toBe('released');}
  finally{resume();}
  expect((await request).status).not.toBe(200);
  await login();expect(await (await recover(job)).json()).toEqual({state:'failed'});expect(await balance()).toMatchObject({remaining:3,reserved:0});
  expect((await generate(job)).status).toBe(409);expect(upstream).toHaveBeenCalledTimes(1);
});

test('startup reconciliation closes an old discovered reservation after every database reopens without a client recovery call',async()=>{
  const job='startup-timeout';upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate(job)).status).toBe(504);
  const accountId=owner();await stop();close();now+=AI_SETTLEMENT_GRACE_MS+1;open();await login();await start(true);
  expect(credits.jobForSettlement(accountId,job)?.state).toBe('released');expect(await balance()).toMatchObject({remaining:3,reserved:0});
  expect(await (await recover(job)).json()).toEqual({state:'failed'});expect(upstream).toHaveBeenCalledTimes(1);
});

test.each([false,true])('reservation boundary failure never invokes the provider and converges after restart (reserved=%s)',async reserved=>{
  const job='reservation-cut-'+String(reserved),actual=credits.reserve.bind(credits);
  const cut=jest.spyOn(credits,'reserve').mockImplementationOnce((...args)=>{if(reserved)actual(...args);throw Error('SYNTHETIC_RESERVATION_BOUNDARY_CUT');});
  expect((await generate(job)).status).toBe(503);cut.mockRestore();expect(upstream).not.toHaveBeenCalled();
  const accountId=owner();expect(credits.jobForSettlement(accountId,job)?.state).toBe(reserved?'reserved':undefined);
  await stop();close();now+=AI_SETTLEMENT_GRACE_MS+1;open();await login();await start(true);
  expect(credits.jobForSettlement(accountId,job)?.state).toBe(reserved?'released':undefined);
  expect(await balance()).toMatchObject({remaining:3,reserved:0,available:3});expect(upstream).not.toHaveBeenCalled();
});

test('periodic server cleanup settles an aged unknown dispatch without a recovery request or restart',async()=>{
  await stop();const callbacks:(()=>void)[]=[],actual=setInterval;
  const intervals=jest.spyOn(global,'setInterval').mockImplementation(((handler:()=>void,delay?:number,...args:unknown[])=>{
    if(delay===60000)callbacks.push(handler);return actual(handler,delay,...args);
  }) as typeof setInterval);
  try{await start(true);}finally{intervals.mockRestore();}
  const job='periodic-timeout';upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate(job)).status).toBe(504);const accountId=owner();
  expect(callbacks.length).toBeGreaterThan(0);now+=AI_SETTLEMENT_GRACE_MS+1;for(const callback of callbacks)callback();
  expect(credits.jobForSettlement(accountId,job)?.state).toBe('released');await login();
  expect(await balance()).toMatchObject({remaining:3,reserved:0});expect(await (await recover(job)).json()).toEqual({state:'failed'});expect(upstream).toHaveBeenCalledTimes(1);
});

test('another owner cannot settle or recover the first owners job and re-login preserves the terminal outcome',async()=>{
  const job='isolated-timeout';upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate(job)).status).toBe(504);const first=owner();
  await login(tokenB,true);expect(await (await recover(job)).json()).toEqual({state:'not_started'});expect(await balance()).toMatchObject({remaining:3,reserved:0});
  expect(credits.jobForSettlement(first,job)?.state).toBe('reserved');now+=AI_SETTLEMENT_GRACE_MS+1;await login(tokenA);expect(await (await recover(job)).json()).toEqual({state:'failed'});
  await login(tokenB);expect(await balance()).toMatchObject({remaining:3,reserved:0});expect(upstream).toHaveBeenCalledTimes(1);
});

test('account revocation terminates an unknown dispatch without restoring access or touching local learning data',async()=>{
  const job='revoked-owner';upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate(job)).status).toBe(504);const accountId=owner();
  accounts.revokeAccount(accountId);reconciler().run();expect(credits.jobForSettlement(accountId,job)?.state).toBe('released');
  expect((await recover(job)).status).not.toBe(200);expect((await generate(job)).status).not.toBe(200);expect(upstream).toHaveBeenCalledTimes(1);
});

test('refund while a paid reservation is uncertain never compensates the revoked pack or erases an earlier result',async()=>{
  for(let i=0;i<3;i++)expect((await generate('spent-free-'+i)).status).toBe(200);
  const token='synthetic-settlement-refund';credits.grant(issued.principal,token,CREDIT_PACKS[0].productId,'{}');
  const job='paid-uncertain';upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate(job)).status).toBe(504);
  expect(await balance()).toMatchObject({purchasedRemaining:5,reserved:1,available:4});credits.revokePurchase(purchaseReference(token));reconciler().run();
  expect(credits.jobInfo(issued.principal,job)?.state).toBe('released');expect(await balance()).toMatchObject({remaining:0,purchasedRemaining:0,reserved:0,available:0});
  expect((await recover('spent-free-0')).status).toBe(200);expect((await generate(job)).status).not.toBe(200);expect(upstream).toHaveBeenCalledTimes(4);
});
