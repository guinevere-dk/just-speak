import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {randomBytes,randomUUID} from 'crypto';
import {createServer,Server} from 'http';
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
import {ManagedBudgetController,OpenAiProjectSpendCap} from '../../src/server/admin/budgetConnections';
import {AdminMonitor,adminIdentityHash} from '../../src/server/admin/adminMonitor';
import {OperationsStore} from '../../src/server/admin/operationsStore';
import {OpenAiCosts} from '../../src/server/admin/openAiCosts';
import {ADMIN_AI_CONTROL,ADMIN_BUDGET_POLICY,ADMIN_BUDGET_TRIAL,ADMIN_MONITOR_STATUS_V2,captureAdminMonitorV2} from '../../src/config/adminMonitor';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import type {IssuedServerAccountSession} from '../../src/server/accounts/contracts';
import {betaGenerationInput} from '../helpers/closedBeta';
import {listenLocalHttp} from '../helpers/localHttp';
import {syntheticProviderCosts} from '../helpers/providerCosts';

/** LOCAL SIMULATION ONLY: real HTTP routes, session authorization, SQLite credit
 * settlement, controller and budget writer. Identity verification, Publisher and
 * all provider responses are synthetic. The provider is an actual loopback HTTP
 * server and counts received generation requests. It proves local dispatch
 * refusal, not OpenAI enforcement, billing, production identity or deployment.
 * No production configuration, key, database, audio or external network is used.
 */
const OWNER='synthetic-owner-admin',MEMBER='synthetic-member-account';
const PROJECT='proj_synthetic_admin_e2e';
const ORG_CAP='https://api.openai.com/v1/organization/spend_limit';
const PROJECT_CAP='https://api.openai.com/v1/organization/projects/'+PROJECT+'/spend_limit';
const GENERATION_MICROS=1202; // ceil(1 token * 1.25) + 1200 reserved output tokens.
type Headers=Record<string,string>;
let root:string,now:number,base:string,fakeBase:string,changes:number;
let server:Server|undefined,fakeServer:Server|undefined;
let beta:BetaStore,accounts:SqliteAccountStore,allowances:SqliteAllowanceLedger;
let service:AccountSessionService,credits:SqliteCreditPackLedger,results:SqliteAccountAiResults;
let participation:SqliteAccountServiceParticipation,operations:OperationsStore;
let budget:ManagedAiBudget,controller:ManagedBudgetController;
let owner:IssuedServerAccountSession,member:IssuedServerAccountSession,headers:Headers,memberHeaders:Headers;
let projectCents:number,projectWrites:number[],providerError:boolean;
let generationReceived:number,tokenCountsReceived:number,providerReservations:number[];
let waitForGeneration:(()=>void)|undefined,releaseGeneration:(()=>void)|undefined;
let blockGeneration:Promise<void>|undefined;
let testPurchase:boolean;

async function closeServer(s:Server|undefined){
 if(!s)return;s.closeAllConnections();await new Promise<void>(done=>s.close(()=>done()));
}
function makeBudget(){
 return new ManagedAiBudget(join(root,'budget.sqlite'),root,
  {validFromMs:now-1000,validUntilMs:now+86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},
  {freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:400000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:2},
  ()=>credits.fundingSnapshot(),()=>({monthlyEstimateMicros:10000,observedAtMs:now,expiresAtMs:now+60000}),()=>now,
  (account,job)=>credits.reservationForCost(account,job),{trialMonthlyBudgetKrw:1000},
  account=>credits.fundingSnapshot(new Set([account])),()=>syntheticProviderCosts(now));
}
/** Explicit injection maps only these synthetic provider contracts to loopback.
 * The production adapters still validate their fixed URLs and response schema;
 * fake receipts test candidate handling only. Official API documentation does
 * not prove this account's permission or actual enforcement/readback. */
const simulatedProviderFetch:typeof fetch=async(input,init)=>{
 const url=String(input);
 const path=url===ORG_CAP?'/organization-cap':url===PROJECT_CAP?'/project-cap':url===INPUT_TOKEN_ENDPOINT?'/input-tokens':null;
 if(!path)throw Error('TEST_EXTERNAL_NETWORK_FORBIDDEN');
 if(init?.redirect!=='error')throw Error('REDIRECT_POLICY_REQUIRED');
 const response=await fetch(fakeBase+path,{...init,redirect:'error'});
 Object.defineProperty(response,'url',{value:url});return response;
};
async function startGateway(){
 const ownerHash=adminIdentityHash(owner.principal)!;
 controller=new ManagedBudgetController({budget,ownerIdentitySha256:ownerHash,refreshInputs:async()=>{},
  project:new OpenAiProjectSpendCap({key:'sk-admin-synthetic-local-only',projectId:PROJECT,fetch:simulatedProviderFetch,now:()=>now})});
 const monitor=new AdminMonitor([ownerHash],operations,new OpenAiCosts(null,()=>now),()=>now,controller,ownerHash);
 const counter=new VerifiedInputTokenCounter({credential:'sk-synthetic-local-only',projectId:PROJECT,fetchImpl:simulatedProviderFetch});
 const cost:AccountCostGate<ManagedAiBudget>={authority:budget,
  measure:(operation,input,signal)=>operation==='answer_generation'?counter.measure(input,signal):undefined,
  asrParser:createVerifiedFfmpegDecoder({executablePath:join(root,'unused-decoder.exe'),executableSha256:'a'.repeat(64)}),
  context:(accountId,jobId,operation)=>{
   const hold=credits.reservationForCost(accountId,jobId);if(!hold?.reserved)throw Error('CUSTOMER_HOLD_REQUIRED');
   return {accountId,jobId,pool:hold.pool,operation,...(hold.pool==='paid'?{origin:hold.origin}:{})};
  }};
 const publisher={getProductPurchase:jest.fn(async()=>({kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:owner.principal.obfuscatedAccountId,
  ...(testPurchase?{testPurchaseContext:{fopType:'TEST'}}:{}),
  purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.1234-5678-9012-34567',
  purchaseCompletionTime:new Date(now).toISOString(),productLineItem:[{productId:CREDIT_PACKS[0].productId,productOfferDetails:{purchaseOptionId:'buy',quantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]})),
  consumeProduct:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]}))};
 const deps={cost,accounts:service,allowances,participation,results,candidatePolicyId:CREDIT_PACK_ACCOUNT_POLICY_ID,
  creditPacks:{ledger:credits,publisher,salesEnabled:true,allowTestPurchases:true,now:()=>now},now:()=>now};
 const original=process.env.NODE_ENV;let parts:ReturnType<typeof createAccountGatewayComposition>;
 try{process.env.NODE_ENV='production';parts=createAccountGatewayComposition(deps);}finally{process.env.NODE_ENV=original;}
 expect(parts.accountManagedCost).toBe(true);expect(parts.accountCostCandidate).toBeUndefined();
 const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=200;safety.perTokenConcurrency=4;safety.globalConcurrency=8;
 server=createGatewayServer({upstreamMode:'mock',store:beta,safety,...parts,accountOperations:monitor,onLog:()=>{},
  mockUpstream:async(operation,input,signal)=>{
   const response=await fetch(fakeBase+'/generation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,input}),signal});
   if(!response.ok)throw Error('SYNTHETIC_PROVIDER_FAILURE');return response.json();
  }});
 base=await listenLocalHttp(server);
}
async function issue(identity:string){
 const installId='jmi_'+randomBytes(32).toString('base64url'),challenge=beta.createPlayChallenge(installId);
 const credential=beta.completePlayBootstrap({challengeId:challenge.challenge_id,installId,nonce:challenge.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
 const authorization='Bearer '+credential,request='areq_'+randomUUID();
 const issued=await service.exchange(authorization,request,identity,service.challenge(authorization,request).revision);
 participation.accept(issued.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});credits.enroll(issued.principal);
 return {issued,headers:{Authorization:authorization,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':identity,'X-Verory-AI-Workflow':'answer_generation','Content-Type':'application/json'}};
}
const generate=(job:string)=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers,body:JSON.stringify({...betaGenerationInput(),submissionId:job})});
async function view(){
 const response=await fetch(base+ADMIN_MONITOR_STATUS_V2,{headers});expect(response.status).toBe(200);
 expect(response.headers.get('cache-control')).toBe('no-store');return captureAdminMonitorV2(await response.json());
}
async function control(action:'stop'|'resume',h=headers){
 const current=await view();return fetch(base+ADMIN_AI_CONTROL,{method:'POST',headers:h,
  body:JSON.stringify({expectedRevision:current.budget.policy.revision,changeId:('admin-control-'+ ++changes).padEnd(24,'x'),action})});
}
async function setFreeBudget(freeMonthlyBudgetKrw:number){
 const current=await view();return fetch(base+ADMIN_BUDGET_POLICY,{method:'PATCH',headers,
  body:JSON.stringify({expectedRevision:current.budget.policy.revision,changeId:('admin-policy-'+ ++changes).padEnd(24,'x'),freeMonthlyBudgetKrw,totalMonthlyBudgetKrw:400000,safetyBufferBps:2500})});
}
async function purchase(){return fetch(base+'/api/v1/billing/verify',{method:'POST',headers,body:JSON.stringify({purchaseToken:'synthetic-purchased-five-credits'})});}

beforeEach(async()=>{
 root=mkdtempSync(join(tmpdir(),'admin-cost-control-'));now=Date.now()-100;changes=0;testPurchase=false;
 projectCents=1;projectWrites=[];generationReceived=0;tokenCountsReceived=0;providerReservations=[];providerError=false;
 waitForGeneration=undefined;releaseGeneration=undefined;blockGeneration=undefined;
 beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));
 accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
 allowances=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
 credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,83),()=>now,allowances,false,{kind:'kst-calendar-v1',cutoverAtMs:nextKstMonthStart(now)});
 results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,82),60000,()=>now);
 participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
 operations=new OperationsStore(join(root,'operations.sqlite'),root,()=>now);
 service=new AccountSessionService(accounts,{verify:async token=>{
  if(![OWNER,MEMBER].includes(token))throw Error('SYNTHETIC_IDENTITY_REQUIRED');
  return {issuer:'https://securetoken.google.com/verory',subject:token,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now-1000};
 }},header=>beta.accountInstallProof(header),()=>now);
 const first=await issue(OWNER),second=await issue(MEMBER);owner=first.issued;headers=first.headers;member=second.issued;memberHeaders=second.headers;
 budget=makeBudget();
 fakeServer=createServer((req,res)=>{void (async()=>{
  const chunks:Buffer[]=[];for await(const part of req)chunks.push(Buffer.from(part));
  const body=chunks.length?JSON.parse(Buffer.concat(chunks).toString('utf8')):{};
  let output:unknown;
  if(req.url==='/organization-cap')output={object:'organization.spend_limit',currency:'USD',interval:'month',threshold_amount:10000000,enforcement:{status:'enforcing'}};
  else if(req.url==='/project-cap'){
   if(req.method==='POST'){projectCents=body.threshold_amount;projectWrites.push(projectCents);}
   output={object:'project.spend_limit',project_id:PROJECT,currency:'USD',interval:'month',threshold_amount:projectCents,enforcement:{status:'enforcing'}};
  }else if(req.url==='/input-tokens'){tokenCountsReceived++;output={object:'response.input_tokens',input_tokens:1};}
  else if(req.url==='/generation'){
   generationReceived++;providerReservations.push(budget.snapshot().costs.reservedMicros!);waitForGeneration?.();
   if(blockGeneration)await blockGeneration;
   if(providerError){res.writeHead(502,{'Content-Type':'application/json'});res.end('{"error":"synthetic_failure"}');return;}
   output=await mockBetaUpstream(body.operation,body.input,new AbortController().signal);
  }else throw Error('UNEXPECTED_SYNTHETIC_ENDPOINT');
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(output));
 })().catch(()=>{res.writeHead(500);res.end();});});
 fakeBase=await listenLocalHttp(fakeServer);await startGateway();
});

afterEach(async()=>{
 releaseGeneration?.();await closeServer(server);server=undefined;controller?.close();
 await closeServer(fakeServer);fakeServer=undefined;
 budget?.close();operations?.close();credits?.close();participation?.close();results?.close();allowances?.close();accounts?.close();beta?.close();
 const target=resolve(root);if(!target.startsWith(resolve(tmpdir())+sep)||!target.split(/[\\/]/).at(-1)?.startsWith('admin-cost-control-'))throw Error('UNEXPECTED_TEST_TEMP_PATH');
 rmSync(target,{recursive:true,force:true});
});

test('real session owner alone reads and changes the shared budget through HTTP; official billing stays unknown',async()=>{
 const initial=await view();expect(initial.budget.control.state).toBe('held');
 expect(initial.costs).toMatchObject({status:'unconfigured',total:null});
 expect((await fetch(base+ADMIN_MONITOR_STATUS_V2,{headers:memberHeaders})).status).toBe(403);
 expect((await control('resume',memberHeaders)).status).toBe(403);
 expect(projectWrites).toHaveLength(0);expect(generationReceived).toBe(0);
 const response=await control('resume');expect(response.status).toBe(200);
 const resumed=captureAdminMonitorV2(await response.json());expect(resumed.budget.control).toMatchObject({state:'running',reason:'none'});
 expect(resumed.budget.limits.appliedProjectLimitMicros).toBe(projectCents*10000);
 expect(resumed.budget.provider).toEqual({observedAtMs:now,thresholdMicros:projectCents*10000,enforcement:'enforcing'});
 expect(resumed.budget).toEqual((await view()).budget);expect(projectWrites).toHaveLength(1);
 const serialized=JSON.stringify(resumed);
 for(const privateValue of [OWNER,MEMBER,owner.sessionToken,member.sessionToken,root,'sk-admin-synthetic-local-only'])expect(serialized).not.toContain(privateValue);
 expect(generationReceived).toBe(0);
});

test('owner HTTP low-cap change blocks generation on the shared writer before provider dispatch and preserves credits',async()=>{
 expect((await setFreeBudget(1)).status).toBe(200);expect((await control('resume')).status).toBe(200);
 const before=credits.status(owner.principal);
 expect((await generate('admin-low-cap-0001')).status).toBe(503);
 expect(generationReceived).toBe(0);expect(tokenCountsReceived).toBe(1);
 expect(credits.status(owner.principal)).toEqual(before);
 expect((await view()).budget).toMatchObject({policy:{freeMonthlyBudgetKrw:1},costs:{estimatedMicros:0,reservedMicros:0},usage:{generationAttempts:0}});
 expect((await setFreeBudget(200000)).status).toBe(200);expect((await control('resume')).status).toBe(200);
 expect((await generate('admin-restored-0001')).status).toBe(200);
 expect(generationReceived).toBe(1);expect(providerReservations).toEqual([GENERATION_MICROS]);
 expect(credits.status(owner.principal)).toMatchObject({freeRemaining:2,purchasedRemaining:0,reserved:0});
 expect((await view()).budget).toMatchObject({costs:{estimatedMicros:GENERATION_MICROS,reservedMicros:0},usage:{free:{used:1},generationAttempts:1}});
});

test('owner policy raises then restores the project cap and the dashboard reads back both applied values',async()=>{
 expect((await setFreeBudget(500)).status).toBe(200);
 const baseline=(await view()).budget.limits;
 const before=projectCents;
 const writeCount=projectWrites.length;
 expect(baseline.appliedProjectLimitMicros).toBe(before*10000);

 expect((await setFreeBudget(200000)).status).toBe(200);
 const raised=(await view()).budget.limits;
 const higher=projectCents;
 expect(higher).toBeGreaterThan(before);
 expect(raised.appliedProjectLimitMicros).toBe(higher*10000);
 expect(raised.appliedServerLimitMicros).toBe(raised.effectiveLimitMicros);

 expect((await setFreeBudget(500)).status).toBe(200);
 const restored=(await view()).budget.limits;
 expect(projectWrites.slice(writeCount)).toEqual([higher,before]);
 expect(restored).toMatchObject({
  appliedProjectLimitMicros:baseline.appliedProjectLimitMicros,
  appliedServerLimitMicros:baseline.appliedServerLimitMicros,
  projectStatus:'applied',
 });
 expect(generationReceived).toBe(0);
 expect(tokenCountsReceived).toBe(0);
});

test('mid-flight owner stop refuses a new dispatch, retains in-flight reservation and never charges duplicate replay',async()=>{
 expect((await control('resume')).status).toBe(200);
 blockGeneration=new Promise<void>(done=>{releaseGeneration=done;});
 const reached=new Promise<void>(done=>{waitForGeneration=done;});
 const first=generate('admin-inflight-0001');await reached;
 expect((await view()).budget.costs.reservedMicros).toBe(GENERATION_MICROS);
 expect((await control('stop')).status).toBe(200);
 expect((await generate('admin-after-stop-0002')).status).toBe(503);
 expect(generationReceived).toBe(1);
 expect((await view()).budget.control).toMatchObject({state:'stopped',reason:'manual_stop'});
 releaseGeneration!();const finished=await first;expect(finished.status).toBe(200);const original=await finished.json();
 const settled=await view();expect(settled.budget.costs).toMatchObject({estimatedMicros:GENERATION_MICROS,reservedMicros:0});
 expect(await (await generate('admin-inflight-0001')).json()).toEqual(original);
 expect(generationReceived).toBe(1);expect(providerReservations).toEqual([GENERATION_MICROS]);
 expect((await view()).budget.costs).toEqual(settled.budget.costs);
 expect(credits.status(owner.principal)).toMatchObject({freeRemaining:2,reserved:0});
});

test('unknown provider failure survives a restarted writer and cannot be cleared by HTTP resume or duplicate retry',async()=>{
 expect((await control('resume')).status).toBe(200);providerError=true;
 expect((await generate('admin-unknown-0001')).status).toBe(502);expect(generationReceived).toBe(1);
 const failed=await view();expect(failed.budget).toMatchObject({costs:{estimatedMicros:GENERATION_MICROS},control:{state:'held',reason:'reconciliation_required'}});
 await closeServer(server);server=undefined;controller.close();budget.close();budget=makeBudget();await startGateway();
 const restarted=await view();expect(restarted.budget.costs.estimatedMicros).toBe(GENERATION_MICROS);
 expect(restarted.budget.control.state).toBe('held');expect((await control('resume')).status).toBe(503);
 expect((await generate('admin-unknown-0001')).status).not.toBe(200);
 expect((await generate('admin-unknown-new-0002')).status).toBe(503);
 expect(generationReceived).toBe(1);expect((await view()).budget.costs.estimatedMicros).toBe(GENERATION_MICROS);
});

test('verified synthetic purchase raises backing limit once; free then paid consumption and readback use the same ledger',async()=>{
 expect((await control('resume')).status).toBe(200);const initial=await view();
 expect(initial.budget.usage.paid.remaining).toBe(0);const initialCap=projectCents;
 expect((await purchase()).status).toBe(200);
 expect((await control('resume')).status).toBe(200);
 const purchased=await view();expect(purchased.budget.usage.paid.remaining).toBe(5);
 expect(projectCents).toBeGreaterThan(initialCap);const raisedCap=projectCents;
 expect((await purchase()).status).toBe(200);expect((await control('resume')).status).toBe(200);
 expect(projectCents).toBe(raisedCap);expect((await view()).budget.usage.paid.remaining).toBe(5);
 for(let index=0;index<4;index++)expect((await generate('admin-free-paid-'+index)).status).toBe(200);
 const final=await view();expect(final.budget).toMatchObject({usage:{free:{used:3},paid:{used:1,remaining:4}},costs:{estimatedMicros:4*GENERATION_MICROS,reservedMicros:0}});
 expect(credits.status(owner.principal)).toMatchObject({freeRemaining:0,purchasedRemaining:4,reserved:0});
 expect(generationReceived).toBe(4);expect(providerReservations).toEqual(Array(4).fill(GENERATION_MICROS));
 expect(final.costs).toMatchObject({status:'unconfigured',total:null});
});

test('owner trial purchase changes the same provider lane within its trial cap and stopping recalculates without deleting credits',async()=>{
 testPurchase=true;expect((await control('resume')).status).toBe(200);const initialCap=projectCents;
 const sendTrial=async(action:'start'|'stop')=>{
  const current=await view();return fetch(base+ADMIN_BUDGET_TRIAL,{method:'POST',headers,
   body:JSON.stringify({expectedRevision:current.budget.policy.revision,changeId:('admin-trial-'+ ++changes).padEnd(24,'x'),action,...(action==='start'?{budgetKrw:500,durationMinutes:5}:{})})});
 };
 expect((await sendTrial('start')).status).toBe(200);expect(projectCents).toBe(initialCap);
 expect((await purchase()).status).toBe(200);await controller.sync();
 const purchased=(await view()).budget;
 expect(credits.fundingSnapshot()).toMatchObject({paidRealAvailable:0,paidTestAvailable:5});
 expect(purchased.automation?.trial.state).toBe('active');
 expect(purchased.automation?.trial.projectedMicros).toBeGreaterThan(0);
 expect(purchased.automation?.trial.projectedMicros).toBeLessThanOrEqual(500000);
 expect(projectCents).toBeGreaterThan(initialCap);const raised=projectCents,writes=projectWrites.length;
 expect((await purchase()).status).toBe(200);await controller.sync();expect(projectCents).toBe(raised);expect(projectWrites.length).toBe(writes);
 expect((await sendTrial('stop')).status).toBe(200);expect(projectCents).toBe(initialCap);
 expect((await view()).budget.automation?.trial.state).toBe('stopped');
 expect(credits.status(owner.principal)).toMatchObject({purchasedRemaining:5,reserved:0});
 expect(generationReceived).toBe(0);expect(tokenCountsReceived).toBe(0);
});

test('background sync skips while AI request is in flight without locking sync_journal, and owner resume clears uncertain sync',async()=>{
 expect((await control('resume')).status).toBe(200);
 blockGeneration=new Promise<void>(done=>{releaseGeneration=done;});
 const reached=new Promise<void>(done=>{waitForGeneration=done;});
 const inFlight=generate('admin-sync-race-0001');await reached;
 await controller.sync();
 expect((await view()).budget).toMatchObject({control:{state:'running'},automation:{syncState:'idle'}});
 releaseGeneration!();expect((await inFlight).status).toBe(200);

 // Simulate an uncertain sync_journal left behind by an aborted provider write; owner resume clears it cleanly
 const stuckPlan=budget.plan();
 budget.beginProviderSync(stuckPlan);
 budget.failProviderSync(stuckPlan);
 expect((await view()).budget).toMatchObject({control:{state:'held'},automation:{syncState:'uncertain'}});
 expect((await control('resume')).status).toBe(200);
 expect((await view()).budget).toMatchObject({control:{state:'running'},automation:{syncState:'idle'}});
});
