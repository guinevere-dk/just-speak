import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve} from 'path';
import {randomBytes,randomUUID} from 'crypto';
import type {Server} from 'http';
import {BetaStore} from '../../src/server/betaStore';
import {mockSafetyConfig} from '../../src/server/betaConfig';
import {createGatewayServer,mockBetaUpstream} from '../../src/server/gatewayServer';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {createAccountGatewayComposition,CREDIT_PACK_ACCOUNT_POLICY_ID} from '../../src/server/accounts/accountGatewayComposition';
import {ManagedAiBudget} from '../../src/server/accounts/managedAiBudget';
import type {AccountCostGate} from '../../src/server/accounts/accountCostAuthority';
import {VerifiedInputTokenCounter,INPUT_TOKEN_ENDPOINT} from '../../src/server/accounts/accountInputTokenCounter';
import {createVerifiedFfmpegDecoder} from '../../src/server/accounts/verifiedFfmpegDecoder';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import type {IssuedServerAccountSession} from '../../src/server/accounts/contracts';
import {betaGenerationInput} from '../helpers/closedBeta';
import {listenLocalHttp} from '../helpers/localHttp';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
import {syntheticProviderCosts} from '../helpers/providerCosts';

// Real managed authority, account settlement and temporary SQLite; only identity,
// token-count transport and generation provider responses are synthetic. No cloud
// credentials, provider settings, native decoder or external network are used.
let root:string,now:number,base:string,headers:Record<string,string>,server:Server|undefined;
let beta:BetaStore,accounts:SqliteAccountStore,service:AccountSessionService,allowances:SqliteAllowanceLedger;
let credits:SqliteCreditPackLedger,results:SqliteAccountAiResults,participation:SqliteAccountServiceParticipation;
let budget:ManagedAiBudget,issued:IssuedServerAccountSession,cost:AccountCostGate<ManagedAiBudget>;
let upstream:jest.Mock,transport:jest.Mock,changes:number;
const identity='synthetic-managed-account';
const sync=()=>{const plan=budget.plan();budget.beginProviderSync(plan);budget.applyProjectReceipt(plan,plan.thresholdMicros,()=>{});};
const resume=()=>{sync();budget.setRunning(('resume-'+ ++changes).padEnd(20,'x'),budget.snapshot().policy.revision,true,()=>{});};
const policy=(freeKrw:number)=>{budget.setPolicy(('policy-'+ ++changes).padEnd(20,'x'),budget.snapshot().policy.revision,freeKrw,2500,()=>{},400000);resume();};
const generate=(job:string,h=headers)=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers:h,body:JSON.stringify({...betaGenerationInput(),submissionId:job})});

beforeEach(async()=>{
 root=mkdtempSync(join(tmpdir(),'managed-credit-gateway-'));now=Date.UTC(2026,9,17,9);changes=0;
 beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));
 accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
 allowances=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
 credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,83),()=>now,allowances,false,{kind:'kst-calendar-v1',cutoverAtMs:nextKstMonthStart(now)});
 results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,82),60000,()=>now);
 participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
 service=new AccountSessionService(accounts,{verify:async token=>{
  if(token!==identity)throw Error('SYNTHETIC_IDENTITY_REQUIRED');
  return {issuer:'https://securetoken.google.com/verory',subject:token,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now-1000};
 }},header=>beta.accountInstallProof(header),()=>now);
 const installId='jmi_'+randomBytes(32).toString('base64url'),challenge=beta.createPlayChallenge(installId);
 const install=beta.completePlayBootstrap({challengeId:challenge.challenge_id,installId,nonce:challenge.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
 const authorization='Bearer '+install,request='areq_'+randomUUID();
 issued=await service.exchange(authorization,request,identity,service.challenge(authorization,request).revision);
 headers={Authorization:authorization,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':identity,'X-Verory-AI-Workflow':'answer_generation','Content-Type':'application/json'};
 participation.accept(issued.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});
 credits.enroll(issued.principal);
 budget=new ManagedAiBudget(join(root,'budget.sqlite'),root,
  {validFromMs:now-1000,validUntilMs:now+86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},
  {freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:400000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:2},
  ()=>credits.fundingSnapshot(),()=>({monthlyEstimateMicros:10000,observedAtMs:now,expiresAtMs:now+60000}),()=>now,
  (account,job)=>credits.reservationForCost(account,job),undefined,undefined,()=>syntheticProviderCosts(now));
 transport=jest.fn(async(url,init)=>{
  expect(url).toBe(INPUT_TOKEN_ENDPOINT);expect(init.redirect).toBe('error');
  expect(init.headers['OpenAI-Project']).toBe('proj_synthetic_managed');
  const response=new Response('{"object":"response.input_tokens","input_tokens":1}',{status:200});
  Object.defineProperty(response,'url',{value:INPUT_TOKEN_ENDPOINT});return response;
 });
 const counter=new VerifiedInputTokenCounter({credential:'sk-synthetic-managed-counter',projectId:'proj_synthetic_managed',fetchImpl:transport});
 cost={authority:budget,measure:(operation,input,signal)=>operation==='answer_generation'?counter.measure(input,signal):undefined,
  asrParser:createVerifiedFfmpegDecoder({executablePath:join(root,'unused-decoder.exe'),executableSha256:'a'.repeat(64)}),
  context:(accountId,jobId,operation)=>{
   const hold=credits.reservationForCost(accountId,jobId);if(!hold?.reserved)throw Error('CUSTOMER_HOLD_REQUIRED');
   return {accountId,jobId,pool:hold.pool,operation,...(hold.pool==='paid'?{origin:hold.origin}:{})};
  }};
 const publisher={getProductPurchase:jest.fn(async()=>({kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:issued.principal.obfuscatedAccountId,purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.1234-5678-9012-34567',purchaseCompletionTime:new Date(now).toISOString(),productLineItem:[{productId:CREDIT_PACKS[0].productId,productOfferDetails:{purchaseOptionId:'buy',quantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]})),consumeProduct:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]}))};
 const deps={cost,accounts:service,allowances,participation,results,candidatePolicyId:CREDIT_PACK_ACCOUNT_POLICY_ID,creditPacks:{ledger:credits,publisher,salesEnabled:true,allowTestPurchases:false,now:()=>now},now:()=>now};
 // Managed composition is not the NODE_ENV=test candidate cost adapter.
 const original=process.env.NODE_ENV;let parts:ReturnType<typeof createAccountGatewayComposition>;
 try{process.env.NODE_ENV='production';parts=createAccountGatewayComposition(deps);}finally{process.env.NODE_ENV=original;}
 expect(parts.accountManagedCost).toBe(true);expect(parts.accountCostCandidate).toBeUndefined();
 const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=200;safety.perTokenConcurrency=3;safety.globalConcurrency=5;
 upstream=jest.fn(mockBetaUpstream);server=createGatewayServer({upstreamMode:'mock',store:beta,safety,...parts,onLog:()=>{},mockUpstream:(...args)=>upstream(...args)});
 base=await listenLocalHttp(server);
 expect((await fetch(base+'/api/v1/billing/verify',{method:'POST',headers,body:JSON.stringify({purchaseToken:'synthetic-paid-managed-token'})})).status).toBe(200);
 expect(credits.fundingSnapshot()).toMatchObject({paidRealAvailable:5,paidTestAvailable:0,paidUnknownAvailable:0});resume();
});
afterEach(async()=>{
 if(server){const s=server;server=undefined;s.closeAllConnections();await new Promise<void>(done=>s.close(()=>done()));}
 budget?.close();credits?.close();participation?.close();results?.close();allowances?.close();accounts?.close();beta?.close();
 const target=resolve(root);if(!target.startsWith(resolve(tmpdir())+require('path').sep)||!target.split(/[\\/]/).at(-1)?.startsWith('managed-credit-gateway-'))throw Error('UNEXPECTED_TEST_TEMP_PATH');
 rmSync(target,{recursive:true,force:true});
});

test('managed authority reserves the actual free/paid pool before dispatch, then replays retained output without counting or charging',async()=>{
 const account=issued.principal.account.identity.accountId;
 for(let index=0;index<4;index++){
  const job='managed-success-'+index,pool=index<3?'free':'paid';
  upstream.mockImplementationOnce((...args)=>{
   expect(credits.reservationForCost(account,job)).toEqual({pool,reserved:true,...(pool==='paid'?{origin:'real'}:{})});
   expect(budget.snapshot()).toMatchObject({costs:{estimatedMicros:1202*(index+1),reservedMicros:1202},usage:{[pool]:{reserved:1}}});
   return (mockBetaUpstream as any)(...args);
  });
  const response=await generate(job);expect(response.status).toBe(200);
 }
 expect(credits.status(issued.principal)).toMatchObject({freeRemaining:0,purchasedRemaining:4,reserved:0});
 expect(budget.snapshot()).toMatchObject({usage:{free:{used:3},paid:{used:1}},costs:{estimatedMicros:4808,reservedMicros:0}});
 const before=budget.snapshot(),first=await (await generate('managed-success-3')).json();
 budget.setRunning('stop-after-result-000',before.policy.revision,false,()=>{});
 expect(await (await generate('managed-success-3')).json()).toEqual(first);
 expect(transport).toHaveBeenCalledTimes(4);expect(upstream).toHaveBeenCalledTimes(4);
 expect(budget.snapshot().costs).toEqual(before.costs);
});

test('exhausted free money blocks dispatch and releases only the undispatched hold without silently selecting paid credits',async()=>{
 policy(1);const before=credits.status(issued.principal);
 expect((await generate('managed-free-cap')).status).toBe(503);
 expect(credits.status(issued.principal)).toEqual(before);
 expect(budget.snapshot()).toMatchObject({costs:{estimatedMicros:0,reservedMicros:0},usage:{free:{used:0,reserved:0},paid:{used:0,reserved:0}}});
 expect(transport).toHaveBeenCalledTimes(1);expect(upstream).not.toHaveBeenCalled();
});

test('managed gate blocks installation-only generic fallback and unrelated workflow before token count or dispatch',async()=>{
 expect((await generate('no-account',{Authorization:headers.Authorization,'Content-Type':'application/json'})).status).toBe(503);
 expect((await generate('wrong-workflow',{...headers,'X-Verory-AI-Workflow':'practice_analysis'})).status).toBe(503);
 expect(transport).not.toHaveBeenCalled();expect(upstream).not.toHaveBeenCalled();
 expect(budget.snapshot().costs.estimatedMicros).toBe(0);
 expect(credits.status(issued.principal)).toMatchObject({freeRemaining:3,purchasedRemaining:5,reserved:0});
});

test.each(['free','paid'] as const)('definitive provider cap rejection releases the %s customer hold once, retaining booked cost and HOLD',async pool=>{
 if(pool==='paid')for(let i=0;i<3;i++)expect((await generate('consume-free-'+i)).status).toBe(200);
 const before=credits.status(issued.principal),booked=budget.snapshot().costs.estimatedMicros!,calls=upstream.mock.calls.length;
 upstream.mockRejectedValueOnce(new GatewayError('PROJECT_SPEND_LIMIT_EXCEEDED','gw_12345678-1234-1234-1234-123456789abc'));
 const response=await generate('provider-cap-rejected');expect(response.status).toBe(429);expect(await response.json()).toMatchObject({error_code:'SERVICE_NOT_READY',retryable:false});
 expect(credits.status(issued.principal)).toEqual(before);
 expect(credits.jobInfo(issued.principal,'provider-cap-rejected')?.state).toBe('released');
 expect(budget.snapshot()).toMatchObject({costs:{estimatedMicros:booked+1202,reservedMicros:0},control:{state:'held',reason:'reconciliation_required'}});
 expect((await generate('provider-cap-rejected')).status).toBe(409);
 expect((await generate('different-while-held')).status).toBe(503);
 expect(upstream).toHaveBeenCalledTimes(calls+1);expect(credits.status(issued.principal)).toEqual(before);
 expect(()=>resume()).toThrow();
});
