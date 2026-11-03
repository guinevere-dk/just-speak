import {mkdtempSync,rmSync,readFileSync} from 'fs';
import {tmpdir} from 'os';import {join} from 'path';import {randomBytes,randomUUID} from 'crypto';import type {Server} from 'http';
import {BetaStore} from '../../src/server/betaStore';import {mockSafetyConfig} from '../../src/server/betaConfig';
import {createGatewayServer,mockBetaUpstream} from '../../src/server/gatewayServer';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {createAccountAiRoutes} from '../../src/server/accounts/accountAiRoutes';import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {BETA_TERMS_VERSION} from '../../src/config/closedBeta';import {betaGenerationInput} from '../helpers/closedBeta';import {listenLocalHttp} from '../helpers/localHttp';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
import {accountAttemptBudget} from '../../src/server/adaptiveAiLimits';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {SubscriptionService} from '../../src/server/billing/subscriptionService';
import {refreshAccountAllowance} from '../../src/server/billing/accountBillingRoutes';
import {BillingLifecycleProcessor} from '../../src/server/billing/billingLifecycle';
import {policy,playResponse,token} from '../helpers/billingFixtures';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
let participation:SqliteAccountServiceParticipation;
let root:string,now:number,beta:BetaStore,accounts:SqliteAccountStore,service:AccountSessionService,ledger:SqliteAllowanceLedger,results:SqliteAccountAiResults;
let server:Server,base:string,headers:Record<string,string>,issued:Awaited<ReturnType<AccountSessionService['exchange']>>,upstream:jest.Mock,safety:ReturnType<typeof mockSafetyConfig>;
let subject:string,refresh:jest.Mock;
const stop=async()=>{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));};
let adaptive=false;
const start=async(enabled=true)=>{server=createGatewayServer({upstreamMode:'mock',store:beta,safety,accountSessions:service,onLog:()=>{},mockUpstream:(...args)=>upstream(...args),
  accountParticipation:participation,...(adaptive?{accountAttemptBudget:(identity:any)=>accountAttemptBudget(identity,1)}:{}),accountAi:enabled?createAccountAiRoutes({accounts:service,allowances:ledger,results,participation,refreshAllowance:refresh}):undefined});base=await listenLocalHttp(server);};
const exchange=async()=>{const req='areq_'+randomUUID(),revision=service.challenge(headers.Authorization,req).revision;issued=await service.exchange(headers.Authorization,req,'fixture-id',revision);headers['X-Verory-Account-Session']=issued.sessionToken;participation.accept(issued.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});};
beforeEach(async()=>{
  adaptive=false;root=mkdtempSync(join(tmpdir(),'verory-account-ai-'));now=Date.now();subject='fixture-A';
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,17),60000,()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  service=new AccountSessionService(accounts,{verify:async()=>({issuer:'https://securetoken.google.com/verory',subject,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now-1000})},h=>beta.accountInstallProof(h),()=>now);
  const install='jmi_'+randomBytes(32).toString('base64url'),ch=beta.createPlayChallenge(install),credential=beta.completePlayBootstrap({challengeId:ch.challenge_id,installId:install,nonce:ch.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  headers={Authorization:'Bearer '+credential,'X-Verory-Firebase-Token':'fixture-id','X-Verory-AI-Workflow':'answer_generation','Content-Type':'application/json'};await exchange();
  upstream=jest.fn(mockBetaUpstream);refresh=jest.fn(async(a)=>{a.assertCurrent();ledger.enroll(a.principal);});
  safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=100;safety.perTokenConcurrency=3;safety.globalConcurrency=5;await start();
});
afterEach(async()=>{await stop();participation.close();results.close();ledger.close();accounts.close();beta.close();rmSync(root,{recursive:true,force:true});});
const generate=(id='fixture-one',extra={})=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers,body:JSON.stringify({...betaGenerationInput(),submissionId:id,...extra})});
const balance=()=>ledger.status(issued.principal).remaining;
const transcript=async(id='fixture-one')=>{
  const form=new FormData();form.append('requestId','fixture-asr');form.append('submissionId',id);form.append('duration_ms','1000');
  form.append('file',new Blob([Buffer.from([0,0,0,24,102,116,121,112,77,52,65,32])],{type:'audio/m4a'}),'fixture.m4a');
  const h={...headers};delete h['Content-Type'];return fetch(base+'/api/v1/transcribe',{method:'POST',headers:h,body:form});
};

test('ordinary verified account dispatches with service acceptance without beta/research consent; a fresh unaccepted account gets no grant',async()=>{
  const installId=beta.accountInstallProof(headers.Authorization).tokenId,participationBefore=beta.participation.status(installId);expect(()=>beta.quality.status(installId)).toThrow(expect.objectContaining({code:'BETA_CONSENT_REQUIRED'}));
  expect((await generate('ordinary-account')).status).toBe(200);expect(balance()).toBe(2);expect(beta.participation.status(installId)).toEqual(participationBefore);expect(()=>beta.quality.status(installId)).toThrow(expect.objectContaining({code:'BETA_CONSENT_REQUIRED'}));
  subject='fixture-unaccepted';const req='areq_'+randomUUID(),revision=service.challenge(headers.Authorization,req).revision;issued=await service.exchange(headers.Authorization,req,'fixture-unaccepted-token',revision);headers['X-Verory-Account-Session']=issued.sessionToken;
  const denied=await generate('unaccepted');expect(denied.status).toBe(403);expect(await denied.json()).toMatchObject({error_code:'ACCOUNT_SERVICE_CONSENT_REQUIRED'});
  expect(()=>ledger.status(issued.principal)).toThrow('ACCOUNT_REQUIRED');expect(upstream).toHaveBeenCalledTimes(1);
});
test('actual HTTP flow charges once, restores lost success across reopen, rejects changed content and expires recovery',async()=>{
  const first=await generate();expect(first.status).toBe(200);const output=await first.json();expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
  await stop();results.close();ledger.close();results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,17),60000,()=>now);ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);await start();
  expect(await (await generate()).json()).toEqual(output);expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
  expect((await generate('fixture-one',{originalStoryText:'Different synthetic story.'})).status).toBe(409);
  now+=60000;expect((await generate()).status).toBe(410);expect(upstream).toHaveBeenCalledTimes(1);
});
test('ASR reservation and final answer share one credit; duplicate ASR is cached and a second final operation cannot reuse it',async()=>{
  expect((await transcript()).status).toBe(200);expect(balance()).toBe(2);
  expect((await transcript()).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(1);
  expect((await generate()).status).toBe(200);expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(2);
  headers['X-Verory-AI-Workflow']='practice_analysis';expect((await generate()).status).toBe(400);expect(balance()).toBe(2);
});
test('two real HTTP requests competing for final credit dispatch only one; exhaustion includes a safe settings instruction',async()=>{
  expect((await generate('one')).status).toBe(200);expect((await generate('two')).status).toBe(200);
  const rs=await Promise.all([generate('last-A'),generate('last-B')]);expect(rs.map(r=>r.status).sort()).toEqual([200,429]);expect(balance()).toBe(0);expect(upstream).toHaveBeenCalledTimes(3);
  const denied=await (await generate('extra')).json();expect(denied.error_code).toBe('ACCOUNT_ALLOWANCE_EXHAUSTED');expect(denied.message).toContain('갱신일');
});
test('terminal invalid output releases once; definite daily safety rejection releases reservation without dispatch',async()=>{
  upstream.mockResolvedValueOnce({status:'failed'});expect((await generate('bad')).status).toBe(502);expect(balance()).toBe(3);
  expect((await generate('bad')).status).toBe(409);expect(upstream).toHaveBeenCalledTimes(1);
  safety.perTokenDailyLlm=1;expect((await generate('safety')).status).toBe(429);expect(balance()).toBe(3);expect(upstream).toHaveBeenCalledTimes(1);
});
test('uncertain provider failure never releases or redispatches, including reopened pending dispatch markers',async()=>{
  upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate('uncertain')).status).toBe(504);expect(balance()).toBe(2);
  await stop();results.close();ledger.close();
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,17),60000,()=>now);
  ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);await start();
  expect((await generate('uncertain')).status).toBe(409);expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
});
test('duplicate requests while a provider is running cannot dispatch or charge twice',async()=>{
  let release!:()=>void,started!:()=>void;const gate=new Promise<void>(r=>release=r),entered=new Promise<void>(r=>started=r);
  upstream.mockImplementationOnce(async(o,i,s)=>{started();await gate;return mockBetaUpstream(o,i,s);});
  const first=generate('concurrent');await entered;
  expect((await generate('concurrent')).status).toBe(409);expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
  release();expect((await first).status).toBe(200);expect((await generate('concurrent')).status).toBe(200);expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
});
test('adapter validation failure releases once but never permits redispatch of the failed ID',async()=>{
  upstream.mockRejectedValueOnce(new GatewayError('INVALID_UPSTREAM_OUTPUT'));
  expect((await generate('invalid-adapter')).status).toBe(502);expect(balance()).toBe(3);
  expect((await generate('invalid-adapter')).status).toBe(409);expect(upstream).toHaveBeenCalledTimes(1);
});
test('retained result survives commit failure; retry completes receipt once without provider redispatch',async()=>{
  const complete=jest.spyOn(ledger,'settleJob');complete.mockImplementationOnce(()=>{throw Error('fixture-commit-failure');});
  expect((await generate('commit-failure')).status).toBe(503);expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
  complete.mockRestore();await stop();results.close();ledger.close();
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,17),60000,()=>now);
  ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);await start();
  expect((await generate('commit-failure')).status).toBe(200);expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
  expect((await generate('commit-failure')).status).toBe(200);expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
});
test('logout while provider is pending withholds result; B cannot recover A result; new A session cannot revive unfinished old admission',async()=>{
  let release!:()=>void,started!:()=>void;const gate=new Promise<void>(r=>release=r),entered=new Promise<void>(r=>started=r);
  upstream.mockImplementationOnce(async(o,i,s)=>{started();await gate;return mockBetaUpstream(o,i,s);});
  const request=generate('delayed');await entered;service.logout(headers.Authorization,issued.requestId);release();expect((await request).status).toBe(401);
  subject='fixture-B';await exchange();expect((await generate('delayed')).status).toBe(200);expect(balance()).toBe(2);
  subject='fixture-A';await exchange();expect((await generate('delayed')).status).toBe(409);
});
test('server result storage encrypts synthetic payload; confirmed purchase revocation blocks committed receipt recovery',async()=>{
  ledger.enroll(issued.principal);ledger.reconcilePaid(issued.principal,{purchaseRef:'play_'+'a'.repeat(64),productId:'fixture',basePlanId:'monthly',state:'active',expiresAtMs:now+100000,verifiedAtMs:now,eligible:true,acknowledgementPending:false},'fixture-period');
  expect((await generate('paid')).status).toBe(200);ledger.revokePurchase('play_'+'a'.repeat(64));
  expect((await generate('paid')).status).toBe(403);
  const bytes=Buffer.concat([readFileSync(join(root,'account-ai.sqlite')),readFileSync(join(root,'account-ai.sqlite-wal'))]);expect(bytes.includes(Buffer.from('I enjoy spending time at home.'))).toBe(false);
});
test('account headers with missing mount fail closed; unchanged installation beta flow still succeeds',async()=>{
  await stop();await start(false);expect((await generate()).status).toBe(503);expect(upstream).not.toHaveBeenCalled();
  beta.participation.accept(beta.accountInstallProof(headers.Authorization).tokenId,BETA_TERMS_VERSION,true);
  const response=await fetch(base+'/api/v1/generate-answer',{method:'POST',headers:{Authorization:headers.Authorization,'Content-Type':'application/json'},body:JSON.stringify(betaGenerationInput())});expect(response.status).toBe(200);expect(upstream).toHaveBeenCalledTimes(1);
});
test('direct account headers cannot bypass the research collection fence or change installation consent',async()=>{
  const tokenId=beta.accountInstallProof(headers.Authorization).tokenId;
  beta.participation.accept(tokenId,BETA_TERMS_VERSION,true);
  const before=beta.quality.status(tokenId);
  expect((await fetch(base+'/api/v1/beta/status',{headers})).status).toBe(503);
  const consent=await fetch(base+'/api/v1/quality/consent',{method:'POST',headers,body:JSON.stringify({text_allowed:true,audio_allowed:true})});
  expect(consent.status).toBe(503);expect(beta.quality.status(tokenId)).toEqual(before);expect(upstream).not.toHaveBeenCalled();
  const guest={Authorization:headers.Authorization,'Content-Type':'application/json'};
  expect((await fetch(base+'/api/v1/quality/consent',{method:'POST',headers:guest,body:JSON.stringify({text_allowed:false,audio_allowed:false})})).status).toBe(200);
});
test('real account AI HTTP refresh composes with the verified purchase ledger and background hold/renewal processing',async()=>{
  const subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,25));
  let state='SUBSCRIPTION_STATE_ACTIVE',order='fixture-order-1';const publisher={getSubscription:jest.fn(async()=>{
    const r=playResponse(state);r.externalAccountIdentifiers.obfuscatedExternalAccountId=issued.principal.obfuscatedAccountId;
    r.lineItems[0].expiryTime=new Date(now+86400000).toISOString();r.lineItems[0].latestSuccessfulOrderId=order;return r;
  }),acknowledgeSubscription:jest.fn(async()=>{})};
  const authority=await service.authenticate(headers.Authorization,headers['X-Verory-Account-Session'],headers['X-Verory-Firebase-Token']);
  try{
    ledger.enroll(authority.principal);
    await new SubscriptionService(policy,publisher,subscriptions,p=>authority.revalidate(p),(p,s)=>{authority.assertCurrent(p);ledger.reconcilePaid(p,s,s.allowancePeriodKey!);return undefined;},()=>now).verify(authority.principal,token);
    refresh.mockImplementation(a=>refreshAccountAllowance({accounts:service,policy,publisher,subscriptions,allowances:ledger,participation,now:()=>now},a));
    expect((await generate('verified-paid')).status).toBe(200);expect(balance()).toBe(32);
    const calls=publisher.getSubscription.mock.calls.length;expect((await generate('verified-paid')).status).toBe(200);expect(publisher.getSubscription).toHaveBeenCalledTimes(calls);expect(upstream).toHaveBeenCalledTimes(1);
    const processor=new BillingLifecycleProcessor({policy,publisher,subscriptions,allowances:ledger,bindingForAccount:id=>accounts.billingBinding(id),voided:{listVoidedPurchases:async()=>({voidedPurchases:[]})},now:()=>now});
    state='SUBSCRIPTION_STATE_ON_HOLD';await processor.process({kind:'subscription',token});
    expect((await generate('withheld')).status).toBe(503);expect(upstream).toHaveBeenCalledTimes(1);
    state='SUBSCRIPTION_STATE_ACTIVE';order='fixture-order-2';await processor.process({kind:'subscription',token});
    expect((await generate('renewed')).status).toBe(200);expect(balance()).toBe(32);expect(upstream).toHaveBeenCalledTimes(2);
    expect((await generate('renewed')).status).toBe(200);expect(balance()).toBe(32);
  }finally{authority.dispose();subscriptions.close();}
});


const lookup=(job_id='fixture-one',operation='answer_generation')=>fetch(base+'/api/v1/account/ai-result',{method:'POST',headers,body:JSON.stringify({job_id,operation})});
test('result-only lookup after a new same-account session recovers success at zero balance without upstream or another debit',async()=>{
 const original=await (await generate()).json();await generate('second');await generate('third');expect(balance()).toBe(0);await exchange();
 const response=await lookup();expect(response.status).toBe(200);expect(await response.json()).toEqual({state:'ready',output:original});
 expect(upstream).toHaveBeenCalledTimes(3);expect(balance()).toBe(0);
 subject='fixture-B';await exchange();expect(await (await lookup()).json()).toEqual({state:'not_started'});expect(upstream).toHaveBeenCalledTimes(3);
});

test('an ASR-only job hands off to the fresh same-owner session and final generation uses its original reservation once',async()=>{
 expect((await transcript()).status).toBe(200);expect(balance()).toBe(2);await exchange();
 expect((await generate()).status).toBe(409);expect(upstream).toHaveBeenCalledTimes(1);
 expect(await (await lookup()).json()).toEqual({state:'not_started'});
 expect((await generate()).status).toBe(200);expect(balance()).toBe(2);expect(upstream).toHaveBeenCalledTimes(2);
 expect((await lookup()).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(2);
});

test('a retained final result completes the same reservation after interrupted receipt commit, without a new provider call',async()=>{
 const complete=jest.spyOn(ledger,'settleJob').mockImplementationOnce(()=>{throw Error('SYNTHETIC_BEFORE_RECEIPT_COMMIT');});
 expect((await generate()).status).toBe(503);expect(balance()).toBe(2);complete.mockRestore();await exchange();
 expect((await lookup()).status).toBe(200);expect(ledger.jobInfo(issued.principal,'fixture-one')?.state).toBe('committed');
 expect((await lookup()).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(1);expect(balance()).toBe(2);
});

test('uncertain final dispatch stays pending across same-account session changes; lookup never resets its marker or releases credits',async()=>{
 upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate()).status).toBe(504);await exchange();
 expect(await (await lookup()).json()).toEqual({state:'pending'});expect(await (await lookup()).json()).toEqual({state:'pending'});
 expect(upstream).toHaveBeenCalledTimes(1);expect(balance()).toBe(2);
});

test('result lookup expires safely and a missing account AI mount cannot fall through to the legacy AI dispatcher',async()=>{
 await generate();now+=60001;expect((await lookup()).status).toBe(410);expect(upstream).toHaveBeenCalledTimes(1);
 await stop();await start(false);expect((await lookup()).status).toBe(503);expect(upstream).toHaveBeenCalledTimes(1);
});

test('result lookup requires current verified account headers, service acceptance and exact bounded lookup fields',async()=>{
 await generate();const path=base+'/api/v1/account/ai-result';
 expect((await fetch(path,{method:'POST',headers:{Authorization:headers.Authorization,'Content-Type':'application/json'},body:JSON.stringify({job_id:'fixture-one',operation:'answer_generation'})})).status).toBe(401);
 expect((await fetch(path,{method:'POST',headers,body:JSON.stringify({job_id:'fixture-one',operation:'answer_generation',audio:'not-permitted'})})).status).toBe(400);
 subject='wrong-unexchanged-owner';expect((await lookup()).status).toBe(401);expect(upstream).toHaveBeenCalledTimes(1);
});


test('deletion during provider execution cannot recreate erased account result content',async()=>{
 let release!:()=>void,started!:()=>void;const gate=new Promise<void>(r=>release=r),entered=new Promise<void>(r=>started=r);
 upstream.mockImplementationOnce(async(o,i,s)=>{started();await gate;return mockBetaUpstream(o,i,s);});
 const request=generate('deleted-in-flight');await entered;const a=issued.principal.account.identity.accountId;
 accounts.revokeAccount(a);results.deleteAccount(a);const retain=jest.spyOn(results,'retain');release();expect((await request).status).toBe(401);expect(retain).not.toHaveBeenCalled();retain.mockRestore();
 expect(results.recoveryStage(a,'deleted-in-flight','answer_generation')).toEqual({flow:false,state:null});expect(upstream).toHaveBeenCalledTimes(1);
});


test('adaptive dispatch uses the verified allowance plan, bypasses old shared total, and never charges a blocked burst',async()=>{
  await stop();adaptive=true;safety.perTokenDailyAsr=66;safety.perTokenDailyLlm=66;safety.globalDailyAttempts=1;await start();
  // A client-supplied paid plan is ignored: this authenticated owner is free.
  expect((await generate('adaptive-one')).status).toBe(200);
  expect((await generate('adaptive-two')).status).toBe(200);
  expect(beta.globalUsage()).toBe(2);expect(balance()).toBe(1);
  const reserve=jest.spyOn(beta,'reserveAccount');reserve.mockImplementationOnce(()=>{throw new GatewayError('RATE_LIMITED');});
  expect((await generate('adaptive-rate-blocked')).status).toBe(429);expect(balance()).toBe(1);expect(upstream).toHaveBeenCalledTimes(2);
  reserve.mockRestore();expect((await generate('adaptive-after-rate')).status).toBe(200);expect(balance()).toBe(0);
});
