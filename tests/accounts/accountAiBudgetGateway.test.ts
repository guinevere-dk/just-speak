import {AccountAiSettlement} from '../../src/server/accounts/accountAiSettlement';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {SqliteAccountAiBudget} from '../../src/server/accounts/accountAiBudget';
import {SqlitePublicAiGate} from '../../src/server/accounts/publicAiGate';
import {readAiBudgetPage} from '../../src/server/accounts/accountAiOperations';
import {syntheticBudgetConfig} from '../helpers/aiBudgetFixtures';
import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';import {join} from 'path';import {randomBytes,randomUUID} from 'crypto';import type {Server} from 'http';
import {BetaStore} from '../../src/server/betaStore';import {mockSafetyConfig} from '../../src/server/betaConfig';
import {createGatewayServer,mockBetaUpstream} from '../../src/server/gatewayServer';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {createAccountAiRoutes} from '../../src/server/accounts/accountAiRoutes';import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {betaGenerationInput} from '../helpers/closedBeta';import {listenLocalHttp} from '../helpers/localHttp';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
import {accountAttemptBudget} from '../../src/server/adaptiveAiLimits';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
let participation:SqliteAccountServiceParticipation;
let root:string,now:number,beta:BetaStore,accounts:SqliteAccountStore,service:AccountSessionService,ledger:SqliteAllowanceLedger,results:SqliteAccountAiResults;
let server:Server,base:string,headers:Record<string,string>,issued:Awaited<ReturnType<AccountSessionService['exchange']>>,upstream:jest.Mock,safety:ReturnType<typeof mockSafetyConfig>;
let subject:string,refresh:jest.Mock;
const stop=async()=>{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));};
let adaptive=false;let budget:SqliteAccountAiBudget|undefined;
const start=async(enabled=true)=>{server=createGatewayServer({upstreamMode:'mock',store:beta,safety,accountSessions:service,onLog:()=>{},mockUpstream:(...args)=>upstream(...args),
  accountParticipation:participation,...(adaptive?{accountAttemptBudget:(identity:any)=>accountAttemptBudget(identity,1)}:{}),accountAi:enabled?createAccountAiRoutes({accounts:service,allowances:ledger,results,participation,refreshAllowance:refresh,budget}):undefined});base=await listenLocalHttp(server);};
const exchange=async()=>{const req='areq_'+randomUUID(),revision=service.challenge(headers.Authorization,req).revision;issued=await service.exchange(headers.Authorization,req,'fixture-id',revision);headers['X-Verory-Account-Session']=issued.sessionToken;participation.accept(issued.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});};
beforeEach(async()=>{
  adaptive=false;root=mkdtempSync(join(tmpdir(),'verory-account-ai-'));now=Date.now();subject='fixture-A';
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,17),60000,()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  service=new AccountSessionService(accounts,{verify:async()=>({issuer:'https://securetoken.google.com/verory',subject,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now-1000})},h=>beta.accountInstallProof(h),()=>now);
  const install='jmi_'+randomBytes(32).toString('base64url'),ch=beta.createPlayChallenge(install),credential=beta.completePlayBootstrap({challengeId:ch.challenge_id,installId:install,nonce:ch.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  headers={Authorization:'Bearer '+credential,'X-Verory-Firebase-Token':'fixture-id','X-Verory-AI-Workflow':'answer_generation','Content-Type':'application/json'};await exchange();
  budget=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,syntheticBudgetConfig(now),()=>now);
  upstream=jest.fn(mockBetaUpstream);refresh=jest.fn(async(a)=>{a.assertCurrent();ledger.enroll(a.principal);});
  safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=100;safety.perTokenConcurrency=3;safety.globalConcurrency=5;await start();
});
afterEach(async()=>{await stop();budget?.close();participation.close();results.close();ledger.close();accounts.close();beta.close();rmSync(root,{recursive:true,force:true});});
const generate=(id='fixture-one',extra={})=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers,body:JSON.stringify({...betaGenerationInput(),submissionId:id,...extra})});
const balance=()=>ledger.status(issued.principal).remaining;
const transcript=async(id='fixture-one')=>{
  const form=new FormData();form.append('requestId','fixture-asr');form.append('submissionId',id);form.append('duration_ms','1000');
  form.append('file',new Blob([Buffer.from([0,0,0,24,102,116,121,112,77,52,65,32])],{type:'audio/m4a'}),'fixture.m4a');
  const h={...headers};delete h['Content-Type'];return fetch(base+'/api/v1/transcribe',{method:'POST',headers:h,body:form});
};

test('HTTP daily cap denies before provider and restores the user allowance while retaining spent budget',async()=>{
  expect((await generate('one')).status).toBe(200);expect((await generate('two')).status).toBe(200);
  const blocked=await generate('three');expect(blocked.status).toBe(429);expect(upstream).toHaveBeenCalledTimes(2);
  expect(balance()).toBe(1);expect(readAiBudgetPage(root,{limit:10}).rows).toHaveLength(2);
});

test('PUBLIC-OPS HTTP paused global gate sends no provider call and preserves customer allowance/results',async()=>{
 await stop();budget!.close();const gate=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,{approvalId:'approval_http_fixture',currency:'XTS',validFromMs:now-1,validUntilMs:now+86400000,dailyMicros:100,monthlyMicros:100,maxConcurrent:1,failureThreshold:1},()=>now);
 budget=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,syntheticBudgetConfig(now),()=>now,gate);await start();
 try{ledger.enroll(issued.principal);const before=balance();expect((await generate('held')).status).toBe(503);expect(upstream).toHaveBeenCalledTimes(0);expect(balance()).toBe(before);expect(gate.snapshot().pending).toBe(0);}finally{gate.close();}
});
test('HTTP parallel distinct requests cannot overspend the last budget slot',async()=>{
  expect((await generate('one')).status).toBe(200);
  const responses=await Promise.all([generate('two'),generate('three')]);expect(responses.map(r=>r.status).sort()).toEqual([200,429]);
  expect(upstream).toHaveBeenCalledTimes(2);expect(balance()).toBe(1);
});
test('HTTP retry and process restart replay result without provider or second cost reservation',async()=>{
  expect((await generate('once')).status).toBe(200);await stop();budget!.close();results.close();
  budget=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,syntheticBudgetConfig(now),()=>now);
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,17),60000,()=>now);await start();
  expect((await generate('once')).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(1);expect(readAiBudgetPage(root,{limit:10}).rows).toHaveLength(1);
});
test('uncertain dispatch stays budgeted; later account cannot reset the global daily cap',async()=>{
  upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));
  expect((await generate('uncertain')).status).toBe(504);expect(readAiBudgetPage(root,{limit:10}).rows[0].reservedMicros).toBe(20);
  subject='fixture-B';await exchange();expect((await generate('another-account')).status).toBe(200);
  expect((await generate('blocked-account')).status).toBe(429);expect(upstream).toHaveBeenCalledTimes(2);
});
test('invalid output releases user credit but never frees provider liability; refund-like release is separate',async()=>{
  upstream.mockResolvedValue({status:'failed'});
  expect((await generate('bad-one')).status).toBe(502);expect(balance()).toBe(3);
  expect((await generate('bad-two')).status).toBe(502);expect(balance()).toBe(3);
  expect((await generate('blocked')).status).toBe(429);expect(balance()).toBe(3);expect(upstream).toHaveBeenCalledTimes(2);
});
test('ASR and final each consume own bounded envelope while workflow still charges once',async()=>{
  expect((await transcript('workflow')).status).toBe(200);expect((await generate('workflow')).status).toBe(200);
  expect((await generate('more')).status).toBe(429);expect(upstream).toHaveBeenCalledTimes(2);expect(balance()).toBe(2);
  expect(readAiBudgetPage(root,{limit:10}).rows.map(x=>x.reservedMicros)).toEqual([10,20]);
});
test('missing budget on a live gateway fails before provider even if runtime composition is bypassed',async()=>{
  await stop();budget!.close();budget=undefined;
  server=createGatewayServer({upstreamMode:'live',openAiKey:'synthetic-not-real',isLiveCallAuthorized:true,store:beta,safety,accountSessions:service,onLog:()=>{},
    accountParticipation:participation,accountAi:createAccountAiRoutes({accounts:service,allowances:ledger,results,participation,refreshAllowance:refresh})});
  base=await listenLocalHttp(server);
  expect((await generate('live-no-budget')).status).toBe(503);expect(balance()).toBe(3);expect(upstream).not.toHaveBeenCalled();
});
test('24h settlement releases unknown user credit but historical cost cannot be removed or replayed',async()=>{
  upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate('timeout')).status).toBe(504);
  const account=issued.principal.account.identity.accountId,worker=new AccountAiSettlement({results,allowances:ledger});
  now+=86400000;worker.run();worker.run();
  expect(ledger.jobForSettlement(account,'timeout')?.state).toBe('released');
  expect(readAiBudgetPage(root,{limit:1}).rows[0]).toMatchObject({reservedMicros:20,usageState:'unknown'});
});
test('paid refund and repeated settlement cannot replenish the provider budget or double debit',async()=>{
  await stop();const credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,25),()=>now,ledger);
  try{
    const principal=issued.principal,account=principal.account.identity.accountId;credits.enroll(principal);
    for(let i=0;i<3;i++){credits.reserve(principal,'free-'+i,'a'.repeat(64));credits.settleJob(account,'free-'+i,'commit','res_'+String(i).repeat(32),'b'.repeat(64));}
    const token='synthetic-refund-budget';credits.grant(principal,token,CREDIT_PACKS[0].productId,'{}');
    server=createGatewayServer({upstreamMode:'mock',store:beta,safety,accountSessions:service,accountParticipation:participation,onLog:()=>{},
      mockUpstream:(...args)=>upstream(...args),accountAi:createAccountAiRoutes({accounts:service,allowances:credits,results,participation,budget,refreshAllowance:async a=>{a.assertCurrent();}})});
    base=await listenLocalHttp(server);upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));
    expect((await generate('paid-timeout')).status).toBe(504);credits.revokePurchase(purchaseReference(token));
    const worker=new AccountAiSettlement({results,allowances:credits});worker.run();worker.run();
    expect(credits.status(principal).purchasedRemaining).toBe(0);
    expect(readAiBudgetPage(root,{limit:10}).rows).toHaveLength(1);expect(readAiBudgetPage(root,{limit:1}).rows[0].reservedMicros).toBe(20);
  }finally{await stop();credits.close();await start();}
});
