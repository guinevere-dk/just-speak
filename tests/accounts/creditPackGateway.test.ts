import {realM4a,timelineM4a,locate} from '../helpers/realM4a';
import {generationEnvelope,OpenAiInputTokenCounter,INPUT_TOKEN_ENDPOINT} from '../../src/server/accounts/accountInputTokenCounter';
import {containerM4aParser,MOCK_ASR_USAGE} from '../../src/server/accounts/accountAsrEvidence';
import {inspectMockM4a,mockM4a} from '../helpers/mockM4a';
import {AccountCostGate,SqliteAccountCostAuthority,CostPolicy} from '../../src/server/accounts/accountCostAuthority';
import {PRODUCT_AI_MODELS} from '../../src/config/aiModels';
import {SqliteAccountAdmission,AccountAdmissionGate,ADMISSION_ADMIN_PATH,ADMISSION_PENDING} from '../../src/server/accounts/accountAdmission';
import {CreditPackLifecycleProcessor} from '../../src/server/billing/creditPackService';
import {LocalMaintenanceQuiescence,createSyntheticLocalCoverageForTests} from '../../src/server/accounts/maintenanceQuiescence';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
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
import type {IssuedServerAccountSession} from '../../src/server/accounts/contracts';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {createAccountGatewayComposition,CREDIT_PACK_ACCOUNT_POLICY_ID} from '../../src/server/accounts/accountGatewayComposition';
import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {betaGenerationInput} from '../helpers/closedBeta';
import {listenLocalHttp} from '../helpers/localHttp';

// Explicit synthetic authentication/provider responses, real SQLite/session/HTTP
// logic. The suite's fetch boundary permits loopback only; no Firebase or Play calls.
let admission:AccountAdmissionGate|undefined;
let cost:AccountCostGate|undefined;
let quiescence:LocalMaintenanceQuiescence|undefined, authenticationAgeMs:number;
let credits:SqliteCreditPackLedger;let publisher:any;
let root:string,now:number,base:string,install:string;
let beta:BetaStore,accounts:SqliteAccountStore,service:AccountSessionService;
let ledger:SqliteAllowanceLedger,results:SqliteAccountAiResults,participation:SqliteAccountServiceParticipation;
let server:Server|undefined,issued:IssuedServerAccountSession,headers:Record<string,string>,upstream:jest.Mock,logs:jest.Mock;
const tokenA='synthetic-quota-account-A',tokenB='synthetic-quota-account-B';
function openStores(){
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));
  accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,89),()=>now,ledger);
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,39),60000,()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  service=new AccountSessionService(accounts,{verify:async token=>{
    if(token!==tokenA&&token!==tokenB)throw Error('synthetic identity rejected');
    return {issuer:'https://securetoken.google.com/verory',subject:token,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now-authenticationAgeMs};
  }},header=>beta.accountInstallProof(header),()=>now);
}
function closeStores(){credits.close();participation.close();results.close();ledger.close();accounts.close();beta.close();}
async function start(){
  const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=200;safety.perTokenConcurrency=3;safety.globalConcurrency=5;
  const accountParts=createAccountGatewayComposition({cost,admission,accounts:service,allowances:ledger,participation,results,candidatePolicyId:CREDIT_PACK_ACCOUNT_POLICY_ID,creditPacks:{ledger:credits,publisher,salesEnabled:true,allowTestPurchases:true,now:()=>now},now:()=>now});
  server=createGatewayServer({upstreamMode:'mock',store:beta,safety,...accountParts,quiescence,onLog:logs,mockUpstream:(...args)=>upstream(...args)});
  base=await listenLocalHttp(server);
}
async function stop(){if(server){const active=server;server=undefined;active.closeAllConnections();await new Promise<void>(done=>active.close(()=>done()));}}
async function login(token=tokenA,accept=false){
  const requestId='areq_'+randomUUID(),authorization='Bearer '+install;
  const revision=service.challenge(authorization,requestId).revision;
  issued=await service.exchange(authorization,requestId,token,revision);
  headers={Authorization:authorization,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':token,'X-Verory-AI-Workflow':'answer_generation','Content-Type':'application/json'};
  if(accept)participation.accept(issued.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});
}
async function balance(){
  const response=await fetch(base+'/api/v1/billing/allowance',{headers});
  expect(response.status).toBe(200);return response.json();
}
function generate(job:string,requestHeaders=headers){
  return fetch(base+'/api/v1/generate-answer',{method:'POST',headers:requestHeaders,body:JSON.stringify({...betaGenerationInput(),submissionId:job})});
}
beforeEach(async()=>{
  root=mkdtempSync(join(tmpdir(),'verory-credit-gateway-'));now=Date.UTC(2026,9,17,9);authenticationAgeMs=1000;quiescence=undefined;upstream=jest.fn(mockBetaUpstream);logs=jest.fn();openStores();
  const installId='jmi_'+randomBytes(32).toString('base64url'),challenge=beta.createPlayChallenge(installId);
  install=beta.completePlayBootstrap({challengeId:challenge.challenge_id,installId,nonce:challenge.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  await login(tokenA,true);publisher={getProductPurchase:jest.fn(async()=>({kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:issued.principal.obfuscatedAccountId,purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.synthetic',purchaseCompletionTime:new Date(now).toISOString(),productLineItem:[{productId:CREDIT_PACKS[0].productId,productOfferDetails:{purchaseOptionId:'buy',quantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]})),consumeProduct:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]}))};await start();
});
afterEach(async()=>{
  await stop();cost?.authority.close();cost=undefined;admission?.store.close();admission=undefined;closeStores();
  const target=resolve(root),temporary=resolve(tmpdir());
  if(!target.startsWith(temporary+'\\')&&!target.startsWith(temporary+'/'))throw Error('UNEXPECTED_TEST_TEMP_PATH');
  if(!target.split(/[\\/]/).at(-1)?.startsWith('verory-credit-gateway-'))throw Error('UNEXPECTED_TEST_TEMP_PATH');
  rmSync(target,{recursive:true,force:true});
});

const purchase=()=>fetch(base+'/api/v1/billing/verify',{method:'POST',headers,body:JSON.stringify({purchaseToken:'synthetic-paid-credit-token'})});
test('authenticated HTTP catalog, repeated purchase verification, successful generation, refund and retained feedback share one durable ledger',async()=>{
  expect(await balance()).toMatchObject({model:'credit-packs',freeRemaining:3,purchasedRemaining:0});
  const catalog=await fetch(base+'/api/v1/billing/status',{headers});expect(catalog.status).toBe(200);expect(await catalog.json()).toMatchObject({model:'credit-packs',products:CREDIT_PACKS.map(p=>({productId:p.productId}))});
  expect((await purchase()).status).toBe(200);expect((await purchase()).status).toBe(200);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
  expect(await balance()).toMatchObject({remaining:8,freeRemaining:3,purchasedRemaining:5});
  let retained:unknown;for(let i=0;i<4;i++){const result=await generate('credit-success-'+i);expect(result.status).toBe(200);if(i===3)retained=await result.json();}
  expect(await balance()).toMatchObject({remaining:4,freeRemaining:0,purchasedRemaining:4,reserved:0});
  const calls=upstream.mock.calls.length;expect((await generate('credit-success-3')).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(calls);
  credits.revokePurchase(purchaseReference('synthetic-paid-credit-token'));expect(await balance()).toMatchObject({remaining:0,refundDebt:1});
  const replay=await generate('credit-success-3');expect(replay.status).toBe(200);expect(await replay.json()).toEqual(retained);expect(upstream).toHaveBeenCalledTimes(calls);
  expect((await generate('credit-new-exhausted')).status).toBe(429);
});
test('invalid AI output releases the hold; uncertain timeout stays pending without a final debit',async()=>{
  upstream.mockRejectedValueOnce(new GatewayError('INVALID_UPSTREAM_OUTPUT'));expect((await generate('credit-invalid')).status).not.toBe(200);expect(await balance()).toMatchObject({remaining:3,available:3,reserved:0});
  upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate('credit-timeout')).status).not.toBe(200);expect(await balance()).toMatchObject({remaining:3,available:2,reserved:1});
});
test('reopen and relogin use server balances when consumed inventory is empty; another account never receives those credits',async()=>{
  expect((await purchase()).status).toBe(200);expect((await generate('credit-before-restart')).status).toBe(200);
  await stop();closeStores();openStores();await start();await login();expect(await balance()).toMatchObject({remaining:7,freeRemaining:2,purchasedRemaining:5});
  service.logout(headers.Authorization,issued.requestId);await login(tokenB,true);expect(await balance()).toMatchObject({remaining:3,purchasedRemaining:0});
  expect((await purchase()).status).not.toBe(200);expect(await balance()).toMatchObject({remaining:3,purchasedRemaining:0});
});
test('client-forged quantities and unauthenticated callbacks cannot mint credits; teen free access remains',async()=>{
  const forged=await fetch(base+'/api/v1/billing/verify',{method:'POST',headers,body:JSON.stringify({purchaseToken:'synthetic-token',credits:999})});expect(forged.status).not.toBe(200);expect(publisher.getProductPurchase).not.toHaveBeenCalled();
  const guest=await fetch(base+'/api/v1/billing/verify',{method:'POST',headers:{Authorization:headers.Authorization,'Content-Type':'application/json'},body:JSON.stringify({purchaseToken:'synthetic-token'})});expect(guest.status).toBe(401);expect(publisher.getProductPurchase).not.toHaveBeenCalled();
  const prior=participation.status(issued.principal).ageDeclaration!;participation.updateAge(issued.principal,ACCOUNT_SERVICE_VERSION,prior.recordedAtMs,true,{band:'16_18',guardianPermission:true});
  expect((await purchase()).status).not.toBe(200);expect((await generate('teen-free-coaching')).status).toBe(200);expect(await balance()).toMatchObject({freeRemaining:2,purchasedRemaining:0});
});


async function enableAdmission(limit=0) {
  await stop();
  const store=new SqliteAccountAdmission(join(root,'admission.sqlite'),root,c=>c.approvalId==='reviewed-fixture');
  const operator=issued.principal.account.identity.accountId;
  admission={store,right:()=> 'new',isAdmin:account=>account===operator};
  const policy=store.read();
  store.patch({limit,expectedRevision:policy.revision,changeId:'initial',approvalId:'reviewed-fixture',generation:policy.generation,resume:true},operator);
  await start();
}
test('admission pending blocks free enrollment, AI and checkout without disclosing capacity',async()=>{
  await enableAdmission();
  for(const [path,method,body] of [
    ['/api/v1/account/admission','GET',undefined],
    ['/api/v1/billing/checkout-intent','POST',undefined],
    ['/api/v1/billing/status','GET',undefined],
    ['/api/v1/billing/allowance','GET',undefined],
    ['/api/v1/generate-answer','POST',JSON.stringify({...betaGenerationInput(),submissionId:'pending-ai'})],
  ] as const){
    const response=await fetch(base+path,{method,headers,body});
    expect(await response.json()).toEqual(ADMISSION_PENDING);
    expect(JSON.stringify([...response.headers])).not.toMatch(/capacity|revision|approved|sequence|position/i);
  }
  expect(credits.isEnrolled(issued.principal.account.identity.accountId)).toBe(false);
  expect(upstream).not.toHaveBeenCalled();
  expect(publisher.getProductPurchase).not.toHaveBeenCalled();
});
test.each([0,1,2])('verified paid restoration preserves the %s pack while admission is full',async index=>{
  await enableAdmission();
  const raw=await publisher.getProductPurchase();
  raw.productLineItem[0].productId=CREDIT_PACKS[index].productId;
  publisher.getProductPurchase.mockResolvedValue(raw);
  expect((await purchase()).status).toBe(200);
  expect((await purchase()).status).toBe(200);
  expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
  expect(await balance()).toMatchObject({purchasedRemaining:CREDIT_PACKS[index].credits});
  const response=await fetch(base+'/api/v1/account/admission',{headers});
  expect(await response.json()).toEqual({state:'SERVICE_APPROVED'});
  expect(admission!.store.read().approved).toBe(1);
  expect((await purchase()).status).toBe(200);
  expect(admission!.store.read().approved).toBe(1);
});
test('unverified pending Play purchase does not enroll a pending user',async()=>{
  await enableAdmission();
  const raw=await publisher.getProductPurchase();
  raw.purchaseStateContext.purchaseState='PENDING';
  publisher.getProductPurchase.mockResolvedValue(raw);
  expect((await purchase()).status).toBe(200);
  expect(credits.isEnrolled(issued.principal.account.identity.accountId)).toBe(false);
  expect(publisher.consumeProduct).not.toHaveBeenCalled();
});
test('real authenticated admin route roundtrip, RBAC and rejected changes preserve policy',async()=>{
  await enableAdmission(500);
  const anonymous=await fetch(base+ADMISSION_ADMIN_PATH,{headers:{Authorization:headers.Authorization}});
  expect(anonymous.status).toBe(401);
  const initial=await (await fetch(base+ADMISSION_ADMIN_PATH,{headers})).json();
  const change={limit:501,expectedRevision:initial.revision,changeId:'up',approvalId:'reviewed-fixture',generation:initial.generation,resume:false};
  const patch=(value:unknown)=>fetch(base+ADMISSION_ADMIN_PATH,{method:'PATCH',headers,body:JSON.stringify(value)});
  const up=await patch(change);expect(up.status).toBe(200);
  const increased=await up.json();expect(increased.limit).toBe(501);
  expect(await (await patch(change)).json()).toEqual(increased);
  expect((await patch({...change,limit:502})).status).toBe(409);
  expect((await patch({...change,changeId:'stale'})).status).toBe(409);
  expect((await patch({...change,changeId:'no-evidence',expectedRevision:increased.revision,approvalId:'missing'})).status).toBe(403);
  expect((await patch({...change,limit:500,changeId:'restore',expectedRevision:increased.revision})).status).toBe(200);
  expect((await (await fetch(base+ADMISSION_ADMIN_PATH,{headers})).json()).limit).toBe(500);
  authenticationAgeMs=6*60_000;
  expect((await fetch(base+ADMISSION_ADMIN_PATH,{headers})).status).toBe(403);
  authenticationAgeMs=1000;
  await login(tokenB,true);
  expect((await fetch(base+ADMISSION_ADMIN_PATH,{headers})).status).toBe(403);
});

test('pre-existing retained and unfinished AI jobs survive pending admission without creating a seat or redispatch',async()=>{
  const done=await generate('before-admission');expect(done.status).toBe(200);const output=await done.json();
  upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));
  expect((await generate('uncertain-before-admission')).status).not.toBe(200);
  const before=credits.status(issued.principal),calls=upstream.mock.calls.length;
  await enableAdmission();
  expect(await (await generate('before-admission')).json()).toEqual(output);
  expect((await generate('uncertain-before-admission')).status).toBe(409);
  const recovered=await fetch(base+'/api/v1/account/ai-result',{method:'POST',headers,body:JSON.stringify({job_id:'uncertain-before-admission',operation:'answer_generation'})});
  expect(await recovered.json()).toEqual({state:'pending'});
  expect((await generate('new-after-admission')).status).toBe(403);
  expect(credits.status(issued.principal)).toEqual(before);
  expect(upstream).toHaveBeenCalledTimes(calls);expect(admission!.store.read().approved).toBe(0);
});

test('a durable ASR reservation can finish after admission HOLD with no new free grant',async()=>{
  const p=issued.principal,account=p.account.identity.accountId,job='retained-asr';
  credits.enroll(p);
  const fingerprint=require('crypto').createHash('sha256').update(JSON.stringify([job,'answer_generation'])).digest('hex');
  credits.reserve(p,job,fingerprint);
  results.claim(account,job,p.account.session.sessionId,'answer_generation','transcription','a'.repeat(64));
  results.retain(account,job,'transcription',{status:'ready',transcript:'Synthetic transcript'});
  await enableAdmission();
  const recovered=await fetch(base+'/api/v1/account/ai-result',{method:'POST',headers,body:JSON.stringify({job_id:job,operation:'transcription'})});
  expect(recovered.status).toBe(200);expect(await recovered.json()).toMatchObject({state:'ready'});
  expect((await generate(job)).status).toBe(200);
  expect(credits.status(p)).toMatchObject({freeRemaining:2,reserved:0});
  expect(upstream).toHaveBeenCalledTimes(1);expect(admission!.store.read().approved).toBe(0);
});

test('RTDN and verify preserve one paid grant at full capacity; refund cannot be revived',async()=>{
  await enableAdmission();
  const p=issued.principal,account=p.account.identity.accountId;
  const worker=new CreditPackLifecycleProcessor({ledger:credits,publisher,salesEnabled:true,allowTestPurchases:true,now:()=>now,
    accountForBillingBinding:binding=>binding===p.obfuscatedAccountId?account:null,bindingForAccount:id=>id===account?p.obfuscatedAccountId:null});
  const raced=await Promise.allSettled([purchase(),worker.process({kind:'product',token:'synthetic-paid-credit-token'})]);
  expect(raced[0].status).toBe('fulfilled');
  if(raced[0].status==='fulfilled')expect(raced[0].value!.status).toBe(200);
  // RTDN arriving before authenticated enrollment retains its retry inbox. Do
  // not weaken the existing owner/enrollment proof just to force first-attempt success.
  if(raced[1].status==='rejected')expect(raced[1].reason.message).toBe('RTDN_RETRY');
  await worker.retryAcknowledgements();await worker.process({kind:'product',token:'synthetic-paid-credit-token'});
  expect(credits.status(p)).toMatchObject({purchasedRemaining:5});expect(credits.receipts(p)).toHaveLength(1);
  expect(await (await fetch(base+'/api/v1/account/admission',{headers})).json()).toEqual({state:'SERVICE_APPROVED'});
  credits.revokePurchase(purchaseReference('synthetic-paid-credit-token'));
  await worker.process({kind:'product',token:'synthetic-paid-credit-token'});
  expect((await purchase()).status).not.toBe(200);
  expect(credits.status(p)).toMatchObject({purchasedRemaining:0});expect(admission!.store.read().approved).toBe(1);
});

test('admission is OFF by default and rejects live or production wiring',async()=>{
  expect((await fetch(base+'/api/v1/account/admission',{headers})).status).toBe(503);
  await enableAdmission();
  expect(()=>createGatewayServer({upstreamMode:'live',accountAdmission:async()=>{}} as any)).toThrow('ADMISSION_NONPRODUCTION_ONLY');
  const env=process.env.NODE_ENV;
  try{
    process.env.NODE_ENV='production';
    expect(()=>new SqliteAccountAdmission(join(root,'never-created.sqlite'),root,()=>true)).toThrow('ADMISSION_NONPRODUCTION_ONLY');
    expect(()=>createAccountGatewayComposition({admission,candidatePolicyId:CREDIT_PACK_ACCOUNT_POLICY_ID,creditPacks:{ledger:credits}} as any)).toThrow('ADMISSION_NONPRODUCTION_ONLY');
  }finally{process.env.NODE_ENV=env;}
});

test('maintenance drain closes admission HTTP writes and admin PATCH before mutation',async()=>{
  await stop();quiescence=new LocalMaintenanceQuiescence();const owner={};
  quiescence.bindWriterSurfaces(owner,['http-request']);
  quiescence.attestSyntheticCoverage({bindingOwner:owner,surfaces:['http-request'],capability:createSyntheticLocalCoverageForTests(),unknownWriters:[]});
  await enableAdmission(500);const policy=admission!.store.read();
  const lease=await quiescence.drain({owner,timeoutMs:1000});
  expect((await fetch(base+'/api/v1/account/admission',{headers})).status).toBe(503);
  expect((await fetch(base+ADMISSION_ADMIN_PATH,{method:'PATCH',headers,body:JSON.stringify({limit:501,expectedRevision:policy.revision,changeId:'drained',approvalId:'reviewed-fixture',generation:policy.generation,resume:false})})).status).toBe(503);
  expect(admission!.store.read()).toEqual(policy);quiescence.resume(lease);
  expect((await fetch(base+'/api/v1/account/admission',{headers})).status).toBe(200);
});

const costPolicy=():CostPolicy=>({dailyMicros:2402,monthlyMicros:4804,perRequestMicros:2000,maxConcurrent:3,validFromMs:now-1000,validUntilMs:now+86400000,
  inputTokenMicros:1,outputTokenMicros:1,audioSecondMicros:1});
async function enableCost(resume=true,policy=costPolicy()){
  await enableAdmission(500);await stop();
  const authority=new SqliteAccountCostAuthority(join(root,'cost.sqlite'),root,policy,c=>c.approvalId==='cost-reviewed',()=>now);
  cost={authority,measure:(operation,input)=>operation==='answer_generation'
    ?{...generationEnvelope(input).binding,evidence:'SYNTHETIC_ONLY',complete:true,model:PRODUCT_AI_MODELS.answerGeneration,inputTokens:1,outputTokens:1200,audioSeconds:0}
    :undefined};
  if(resume){const s=authority.snapshot();authority.resume({generation:s.generation,revision:s.revision,approvalId:'cost-reviewed',changeId:'open-cost'});}
  await start();
}

function countResponse(raw='{"object":"response.input_tokens","input_tokens":1}',status=200){
  const r=new Response(raw,{status});Object.defineProperty(r,'url',{value:INPUT_TOKEN_ENDPOINT});return r;
}
function transcribe(job: string, bytes: Buffer = mockM4a(), reportedMs = 1000, mime = 'audio/m4a', signal?: AbortSignal) {
  const form = new FormData();
  form.append('requestId', 'mock-asr');
  form.append('submissionId', job);
  form.append('duration_ms', String(reportedMs));
  form.append('file', new Blob([new Uint8Array(bytes)], {type: mime}), 'fixture.m4a');
  const {'Content-Type': _type, ...auth} = headers;
  return fetch(base + '/api/v1/transcribe', {method: 'POST', headers: auth, body: form, signal});
}

function useMockM4a(inspect = jest.fn(inspectMockM4a)) {
  cost!.asrParser = {inspect};
  return inspect;
}

const transcript = {schema_version: '1.0', status: 'ready', transcript_raw: 'Synthetic transcript'};
function usageStats() {
  return logs.mock.calls.map(([line]) => JSON.parse(line)).filter(entry => entry.event === 'account_mock_asr_usage');
}

test('ASR checks original upload, reserves 185 seconds before dispatch and replays across cost restart', async () => {
  await enableCost();
  const inspect = useMockM4a();
  const bytes = mockM4a();
  upstream.mockImplementation((_operation, input) => {
    expect(input).toMatchObject({model: 'gpt-transcribe', filename: 'recording.m4a', audioAsset: {mime_type: 'audio/m4a', duration_ms: 1000}});
    expect(input.audioBuffer).toEqual(bytes);
    expect(input.audioBuffer).not.toBe(inspect.mock.calls[0][0]);
    expect(cost!.authority.snapshot()).toMatchObject({daily: 185, pending: 1});
    expect(credits.status(issued.principal)).toMatchObject({freeRemaining: 3, reserved: 1});
    return {...transcript, [MOCK_ASR_USAGE]: {evidence: 'MOCK_ASR_USAGE', model: 'gpt-transcribe', usage: {type: 'duration', seconds: 1}}};
  });
  const response = await transcribe('asr-bound', bytes);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(transcript);
  expect(usageStats()).toEqual([{event: 'account_mock_asr_usage', evidence: 'MOCK_ASR_USAGE', model: 'gpt-transcribe', status: 'MATCHED', seconds: 1}]);
  expect(cost!.authority.snapshot()).toMatchObject({daily: 185, pending: 0, held: false});
  await stop();
  cost!.authority.close();
  cost!.authority = new SqliteAccountCostAuthority(join(root, 'cost.sqlite'), root, costPolicy(), () => false, () => now);
  await start();
  const replay = await transcribe('asr-bound', bytes);
  expect(replay.status).toBe(200);
  expect(await replay.json()).toEqual(transcript);
  expect(inspect).toHaveBeenCalledTimes(1);
  expect(upstream).toHaveBeenCalledTimes(1);
  expect(cost!.authority.snapshot()).toMatchObject({daily: 185, held: true});
  expect(credits.status(issued.principal)).toMatchObject({freeRemaining: 3, reserved: 1});
});

test.each(['missing', 'wrong-model', 'wrong-type', 'excess', 'different', 'zero', 'nan', 'untrusted-evidence'])(
  'ASR %s usage preserves the maximum and never publishes unmatched seconds', async scenario => {
    await enableCost();
    useMockM4a();
    const receipt = {
      evidence: scenario === 'untrusted-evidence' ? 'LIVE' : 'MOCK_ASR_USAGE',
      model: scenario === 'wrong-model' ? 'other' : 'gpt-transcribe',
      usage: scenario === 'missing' ? undefined : {
        type: scenario === 'wrong-type' ? 'tokens' : 'duration',
        seconds: ({excess: 186, different: 2, zero: 0, nan: NaN} as Record<string,number>)[scenario] ?? 1,
      },
    };
    upstream.mockResolvedValueOnce({...transcript, [MOCK_ASR_USAGE]: receipt});
    const r = await transcribe('asr-usage');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual(transcript);
    const missing = scenario === 'missing';
    expect(cost!.authority.snapshot()).toMatchObject({daily: 185, held: !missing, pending: missing ? 0 : 1});
    expect(usageStats()).toEqual([{event: 'account_mock_asr_usage', evidence: 'MOCK_ASR_USAGE', model: 'gpt-transcribe', status: missing ? 'MISSING' : 'INCONSISTENT'}]);
  },
);

test.each(['missing parser', 'malformed', 'long', 'mime', 'magic', 'size', 'invalid hint', 'per-request cap'])(
  'ASR %s is rejected without calling upstream or reserving', async scenario => {
    await enableCost(true, {...costPolicy(), perRequestMicros: scenario === 'per-request cap' ? 184 : 2000});
    if (scenario !== 'missing parser') useMockM4a();
    let bytes = mockM4a(scenario === 'long' ? 185002 : 1000);
    if (scenario === 'malformed') bytes = bytes.subarray(0, -1);
    if (scenario === 'magic') bytes.write('xxxx', 4, 'ascii');
    if (scenario === 'size') bytes = Buffer.concat([bytes, Buffer.alloc(4 * 1024 * 1024)]);
    const r = await transcribe('asr-rejected', bytes, scenario === 'invalid hint' ? 0 : 1000, scenario === 'mime' ? 'audio/wav' : 'audio/m4a');
    const status: Record<string,number> = {'missing parser':503, malformed:415, long:415, mime:415, magic:415, size:413, 'invalid hint':400, 'per-request cap':503};
    expect(r.status).toBe(status[scenario]);
    expect(upstream).not.toHaveBeenCalled();
    expect(cost!.authority.snapshot()).toMatchObject({daily: 0, pending: 0});
    if (['mime', 'magic', 'size', 'invalid hint'].includes(scenario)) expect(credits.isEnrolled(issued.principal.account.identity.accountId)).toBe(false);
    else expect(credits.status(issued.principal)).toMatchObject({freeRemaining: 3, reserved: 0});
  },
);

test.each(['unknown provider', 'daily cap', 'monthly cap', 'exhausted credits'])(
  'ASR preserves both ledgers at %s', async scenario => {
    if (scenario === 'exhausted credits') {
      for (let i = 0; i < 3; i++) expect((await generate('use-credit-' + i)).status).toBe(200);
      upstream.mockClear();
    }
    const policy = scenario === 'daily cap' || scenario === 'monthly cap'
      ? {...costPolicy(), dailyMicros: 369, monthlyMicros: scenario === 'monthly cap' ? 369 : 500, perRequestMicros: 185}
      : costPolicy();
    await enableCost(true, policy);
    useMockM4a();
    if (scenario === 'unknown provider') upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));
    else upstream.mockResolvedValue(transcript);
    if (scenario === 'daily cap' || scenario === 'monthly cap') {
      expect((await transcribe('asr-first')).status).toBe(200);
      if (scenario === 'monthly cap') {
        // Cross a UTC day without leaving the same month or expiring the synthetic policy.
        now = Date.UTC(2026, 9, 18, 0);
        await login();
      }
    }
    expect((await transcribe('asr-second')).status).toBeGreaterThanOrEqual(400);
    const exhausted = scenario === 'exhausted credits';
    expect(upstream).toHaveBeenCalledTimes(exhausted ? 0 : 1);
    expect(cost!.authority.snapshot()).toMatchObject({monthly: exhausted ? 0 : 185, held: !exhausted, pending: scenario === 'unknown provider' ? 1 : 0});
    expect(credits.status(issued.principal)).toMatchObject({reserved: exhausted ? 0 : 1});
  },
);

function deferredM4a() {
  let entered!: () => void;
  let release!: () => void;
  const started = new Promise<void>(done => {entered = done;});
  const inspect = jest.fn(async (bytes: Buffer, _signal?: AbortSignal) => {
    entered();
    await new Promise<void>(done => {release = done;});
    return inspectMockM4a(bytes);
  });
  useMockM4a(inspect);
  return {started, release: () => release(), inspect};
}

test('same job in flight cannot run another ASR measurement or dispatch', async () => {
  await enableCost();
  const blocked = deferredM4a();
  upstream.mockResolvedValue(transcript);
  const first = transcribe('asr-dedup');
  await blocked.started;
  try {
    expect((await transcribe('asr-dedup')).status).toBe(409);
    expect(blocked.inspect).toHaveBeenCalledTimes(1);
    expect(upstream).not.toHaveBeenCalled();
  } finally {
    blocked.release();
  }
  expect((await first).status).toBe(200);
  expect(upstream).toHaveBeenCalledTimes(1);
  expect(cost!.authority.snapshot().daily).toBe(185);
});

test('ASR in-flight cost capacity blocks a different job before dispatch', async () => {
  await enableCost(true, {...costPolicy(), maxConcurrent: 1});
  useMockM4a();
  let enter!: () => void;
  let release!: () => void;
  const entered = new Promise<void>(done => {enter = done;});
  upstream.mockImplementation(async () => {
    enter();
    await new Promise<void>(done => {release = done;});
    return transcript;
  });
  const first = transcribe('asr-concurrent-first');
  await entered;
  try {
    expect((await transcribe('asr-concurrent-second')).status).toBe(503);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(cost!.authority.snapshot()).toMatchObject({daily: 185, pending: 1});
    expect(credits.status(issued.principal)).toMatchObject({freeRemaining: 3, reserved: 1});
  } finally {
    release();
  }
  expect((await first).status).toBe(200);
});

test('PENDING account cannot invoke the M4A parser or reserve cost', async () => {
  await enableCost();
  const inspect = useMockM4a();
  const policy = admission!.store.read();
  admission!.store.patch({limit:0,expectedRevision:policy.revision,generation:policy.generation,
    changeId:'no-asr-admission',approvalId:'reviewed-fixture',resume:false},issued.principal.account.identity.accountId);
  const response = await transcribe('asr-pending');
  expect(await response.json()).toEqual(ADMISSION_PENDING);
  expect(inspect).not.toHaveBeenCalled();
  expect(upstream).not.toHaveBeenCalled();
  expect(cost!.authority.snapshot().daily).toBe(0);
});

test.each(['logout', 'deletion', 'participation', 'expiry', 'refund', 'maintenance'])(
  'ASR parser await rechecks %s before reservations', async scenario => {
    const owner = {};
    if (scenario === 'maintenance') {
      await stop();
      quiescence = new LocalMaintenanceQuiescence();
      quiescence.bindWriterSurfaces(owner, ['http-request']);
      quiescence.attestSyntheticCoverage({bindingOwner: owner, surfaces: ['http-request'], capability: createSyntheticLocalCoverageForTests(), unknownWriters: []});
    }
    if (scenario === 'refund') {
      expect((await purchase()).status).toBe(200);
      for (let i = 0; i < 3; i++) expect((await generate('use-free-asr-' + i)).status).toBe(200);
      upstream.mockClear();
    }
    await enableCost();
    const blocked = deferredM4a();
    const pending = transcribe('asr-recheck');
    await blocked.started;
    let drain: ReturnType<LocalMaintenanceQuiescence['drain']> | undefined;
    try {
      if (scenario === 'logout') service.logout(headers.Authorization, issued.requestId);
      if (scenario === 'deletion') accounts.revokeAccount(issued.principal.account.identity.accountId);
      if (scenario === 'participation') participation.deleteAccount(issued.principal.account.identity.accountId);
      if (scenario === 'expiry') now = issued.principal.account.session.expiresAtMs + 1;
      if (scenario === 'refund') credits.revokePurchase(purchaseReference('synthetic-paid-credit-token'));
      if (scenario === 'maintenance') drain = quiescence!.drain({owner, timeoutMs: 3000});
    } finally {
      blocked.release();
    }
    expect((await pending).status).toBeGreaterThanOrEqual(400);
    expect(upstream).not.toHaveBeenCalled();
    if (scenario === 'expiry') now = Date.UTC(2026,9,17,9);
    expect(cost!.authority.snapshot()).toMatchObject({daily: 0, pending: 0});
    if (drain) quiescence!.resume(await drain);
    if (!['logout', 'deletion'].includes(scenario)) expect(credits.status(issued.principal).reserved).toBe(0);
  },
);

test.each(['timeout', 'disconnect'])('ASR %s cancels the parser and rejects late evidence', async scenario => {
  await enableCost();
  const blocked = deferredM4a();
  if (scenario === 'timeout') cost!.asrParser = {...cost!.asrParser!,timeoutMs:40};
  const controller = new AbortController();
  const pending = transcribe('asr-cancel', mockM4a(), 1000, 'audio/m4a', controller.signal);
  const captured = pending.then(response => response.status, () => 'aborted');
  await blocked.started;
  const signal = blocked.inspect.mock.calls[0][1]!;
  const aborted = signal.aborted ? Promise.resolve() : new Promise<void>(done => signal.addEventListener('abort', () => done(), {once: true}));
  if (scenario === 'disconnect') controller.abort();
  try {
    await aborted;
    expect(await captured).toBe(scenario === 'timeout' ? 504 : 'aborted');
  } finally {
    blocked.release();
  }
  await new Promise<void>(done => setImmediate(done));
  expect(upstream).not.toHaveBeenCalled();
  expect(cost!.authority.snapshot()).toMatchObject({daily: 0, pending: 0});
  expect(credits.status(issued.principal).reserved).toBe(0);
});
function useCounter(transport:typeof fetch,timeoutMs=1000){
  const adapter=new OpenAiInputTokenCounter({evidence:'MOCK_INPUT_TOKENS',credential:'synthetic-count-credential',fetchImpl:transport,timeoutMs});
  cost!.measure=(operation,input,signal)=>operation==='answer_generation'?adapter.measure(input,signal):undefined;
}
test('async count HTTP pipeline reserves once and retained results do not recount',async()=>{
  await enableCost();const transport=jest.fn(async()=>{
    expect(cost!.authority.snapshot().daily).toBe(0);expect(credits.status(issued.principal).reserved).toBe(0);return countResponse();
  });useCounter(transport);
  upstream.mockImplementation((...args)=>{expect(cost!.authority.snapshot()).toMatchObject({daily:1201,pending:1});expect(credits.status(issued.principal).reserved).toBe(1);return (mockBetaUpstream as any)(...args);});
  expect((await generate('count-success')).status).toBe(200);expect((await generate('count-success')).status).toBe(200);
  expect(transport).toHaveBeenCalledTimes(1);expect(upstream).toHaveBeenCalledTimes(1);expect(credits.status(issued.principal)).toMatchObject({freeRemaining:2,reserved:0});
});
test.each(['401','403','429','500','malformed','oversize','wrong-object','zero','fraction','overflow','duplicate','timeout','redirect'])('counter %s prevents provider and both reservations over real synthetic HTTP',async scenario=>{
  await enableCost();const transport=jest.fn(async()=>{
    if(scenario==='timeout')return new Promise<Response>(()=>{});
    if(/^\d+$/.test(scenario))return countResponse('synthetic-private-body',Number(scenario));
    const bodies:Record<string,string>={malformed:'{',oversize:'x'.repeat(4097),'wrong-object':'{"object":"wrong","input_tokens":1}',zero:'{"object":"response.input_tokens","input_tokens":0}',fraction:'{"object":"response.input_tokens","input_tokens":1.5}',overflow:'{"object":"response.input_tokens","input_tokens":9007199254740992}',duplicate:'{"object":"response.input_tokens","input_tokens":1,"input_tokens":2}'};
    const r=countResponse(bodies[scenario]);if(scenario==='redirect')Object.defineProperty(r,'redirected',{value:true});return r;
  });useCounter(transport,20);
  const r=await generate('count-failure');expect(r.status).not.toBe(200);expect(JSON.stringify(await r.json())).not.toMatch(/synthetic-private|input_tokens|prompt|schema/);
  expect(upstream).not.toHaveBeenCalled();expect(transport).toHaveBeenCalledTimes(1);expect(cost!.authority.snapshot()).toMatchObject({daily:0,pending:0});expect(credits.status(issued.principal)).toMatchObject({freeRemaining:3,reserved:0});
});
test.each(['model','inputHash','revision','schema','story'])('changed %s after measurement rejects before debit or dispatch',async field=>{
  await enableCost();const adapter=new OpenAiInputTokenCounter({evidence:'MOCK_INPUT_TOKENS',credential:'synthetic-count-credential',fetchImpl:jest.fn(async()=>countResponse())});
  cost!.measure=async(_operation,input,signal)=>{const result=await adapter.measure(input,signal);if(field==='schema')input.schema={};else if(field==='story')input.originalStoryText+=' changed';else (result as any)[field]='changed';return result;};
  expect((await generate('tampered-count')).status).not.toBe(200);expect(upstream).not.toHaveBeenCalled();expect(cost!.authority.snapshot().daily).toBe(0);expect(credits.status(issued.principal)).toMatchObject({freeRemaining:3,reserved:0});
});
test('same job in flight does not issue a second count or provider call',async()=>{
  await enableCost();let entered!:()=>void,release!:(r:Response)=>void;const enteredPromise=new Promise<void>(r=>entered=r);
  const transport=jest.fn(()=>{entered();return new Promise<Response>(r=>release=r);});useCounter(transport);
  const first=generate('same-count');await enteredPromise;
  expect((await generate('same-count')).status).not.toBe(200);expect(transport).toHaveBeenCalledTimes(1);
  release(countResponse());expect((await first).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(1);expect(cost!.authority.snapshot().daily).toBe(1201);
});
test('HTTP concurrency above two cannot send another count or reserve credits',async()=>{
  await enableCost();const releases:Array<(r:Response)=>void>=[];let entered!:()=>void;const twoEntered=new Promise<void>(r=>entered=r);
  const transport=jest.fn(()=>new Promise<Response>(r=>{releases.push(r);if(releases.length===2)entered();}));useCounter(transport);
  const requests=[generate('parallel-count-a'),generate('parallel-count-b')];await twoEntered;
  expect((await generate('parallel-count-c')).status).toBe(503);expect(transport).toHaveBeenCalledTimes(2);
  expect(cost!.authority.snapshot().daily).toBe(0);expect(credits.status(issued.principal).reserved).toBe(0);
  releases.forEach(r=>r(countResponse()));expect((await Promise.all(requests)).map(r=>r.status)).toEqual([200,200]);
  expect(upstream).toHaveBeenCalledTimes(2);expect(cost!.authority.snapshot().daily).toBe(2402);
});
test('HTTP cancellation during count aborts the transport and never reserves',async()=>{
  await enableCost();let entered!:()=>void,aborted!:()=>void,late!:(r:Response)=>void;
  const countEntered=new Promise<void>(r=>entered=r),countAborted=new Promise<void>(r=>aborted=r);
  useCounter(jest.fn((_url,options)=>new Promise<Response>(r=>{late=r;options!.signal!.addEventListener('abort',()=>aborted(),{once:true});entered();})));
  const controller=new AbortController();
  const request=fetch(base+'/api/v1/generate-answer',{method:'POST',headers,signal:controller.signal,body:JSON.stringify({...betaGenerationInput(),submissionId:'cancelled-count'})});
  const rejected=expect(request).rejects.toBeDefined();await countEntered;controller.abort();await rejected;await countAborted;late(countResponse());
  await new Promise<void>(r=>setImmediate(r));expect(upstream).not.toHaveBeenCalled();expect(cost!.authority.snapshot()).toMatchObject({daily:0,pending:0});expect(credits.status(issued.principal)).toMatchObject({freeRemaining:3,reserved:0});
});
test.each(['logout','deletion','expiry','maintenance','refund'])('%s during count blocks fresh dispatch and debit',async scenario=>{
  let owner:{}|undefined;
  if(scenario==='maintenance'){
    await stop();quiescence=new LocalMaintenanceQuiescence();owner={};quiescence.bindWriterSurfaces(owner,['http-request']);
    quiescence.attestSyntheticCoverage({bindingOwner:owner,surfaces:['http-request'],capability:createSyntheticLocalCoverageForTests(),unknownWriters:[]});
  }
  if(scenario==='refund'){
    expect((await purchase()).status).toBe(200);
    for(let i=0;i<3;i++)expect((await generate('consume-free-'+i)).status).toBe(200);
    upstream.mockClear();
  }
  await enableCost();let entered!:()=>void,release!:(r:Response)=>void;const enteredPromise=new Promise<void>(r=>entered=r);
  useCounter(jest.fn(()=>{entered();return new Promise<Response>(r=>release=r);}));
  const request=generate('revoked-during-count');await enteredPromise;
  let drain:ReturnType<LocalMaintenanceQuiescence['drain']>|undefined;
  if(scenario==='logout')service.logout(headers.Authorization,issued.requestId);
  if(scenario==='deletion')accounts.revokeAccount(issued.principal.account.identity.accountId);
  if(scenario==='expiry')now=issued.principal.account.session.expiresAtMs+1;
  if(scenario==='refund')credits.revokePurchase(purchaseReference('synthetic-paid-credit-token'));
  if(scenario==='maintenance')drain=quiescence!.drain({owner:owner!,timeoutMs:2000});
  release(countResponse());expect((await request).status).not.toBe(200);expect(upstream).not.toHaveBeenCalled();
  // Reset only the synthetic clock for inspection of the still-empty cost ledger.
  if(scenario==='expiry')now=Date.UTC(2026,9,17,9);
  expect(cost!.authority.snapshot()).toMatchObject({daily:0,pending:0});
  if(!['deletion','expiry','logout'].includes(scenario))expect(credits.status(issued.principal).reserved).toBe(0);
  if(drain)quiescence!.resume(await drain);
});
test('unapproved practice analysis remains fail-closed before counting',async()=>{
  await enableCost();const transport=jest.fn(async()=>countResponse());useCounter(transport);
  const response=await fetch(base+'/api/v1/analyze-practice',{method:'POST',headers:{...headers,'X-Verory-AI-Workflow':'practice_analysis'},body:'{}'});
  expect(response.status).toBe(503);expect(transport).not.toHaveBeenCalled();expect(upstream).not.toHaveBeenCalled();expect(cost!.authority.snapshot().daily).toBe(0);
});
test('cost and customer reservations are durable before upstream, and cap denial never spends a customer credit',async()=>{
  await enableCost();
  upstream.mockImplementation((...args)=>{
    expect(cost!.authority.snapshot().pending).toBe(1);
    expect(credits.status(issued.principal).reserved).toBe(1);
    return (mockBetaUpstream as any)(...args);
  });
  expect((await generate('cost-one')).status).toBe(200);
  expect(cost!.authority.snapshot()).toMatchObject({daily:1201,pending:0});
  expect((await generate('cost-one')).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(1);
  expect((await generate('cost-two')).status).toBe(200);
  const response=await generate('cost-denied');expect(response.status).toBe(503);
  const error=JSON.stringify(await response.json());expect(error).not.toMatch(/2402|4804|daily|monthly|Micros|generation|revision|budget/i);
  expect(credits.status(issued.principal)).toMatchObject({freeRemaining:1,reserved:0});
  expect(cost!.authority.snapshot()).toMatchObject({daily:2402,held:true});expect(upstream).toHaveBeenCalledTimes(2);
});
test('unknown provider outcome retains both reservations and blocks new calls and replays',async()=>{
  await enableCost();upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));
  expect((await generate('uncertain-cost')).status).not.toBe(200);
  expect(cost!.authority.snapshot()).toMatchObject({held:true,daily:1201,pending:1});
  expect(credits.status(issued.principal)).toMatchObject({freeRemaining:3,reserved:1});
  expect((await generate('uncertain-cost')).status).not.toBe(200);
  expect((await generate('after-uncertain')).status).toBe(503);
  expect(upstream).toHaveBeenCalledTimes(1);expect(credits.status(issued.principal).reserved).toBe(1);
});
test('invalid output also retains cost liability while existing customer settlement releases proven invalid delivery',async()=>{
  await enableCost();upstream.mockResolvedValueOnce({status:'ready',invalid:true});
  expect((await generate('invalid-cost-output')).status).not.toBe(200);
  expect(cost!.authority.snapshot()).toMatchObject({held:true,daily:1201,pending:1});
  expect(credits.status(issued.principal)).toMatchObject({freeRemaining:3,reserved:0});
});
test('restart cost HOLD preserves paid verification and retained results but blocks new dispatch',async()=>{
  await enableCost();const response=await generate('before-cost-restart');expect(response.status).toBe(200);const output=await response.json();
  await stop();cost!.authority.close();cost!.authority=new SqliteAccountCostAuthority(join(root,'cost.sqlite'),root,costPolicy(),()=>false,()=>now);await start();
  expect(await (await generate('before-cost-restart')).json()).toEqual(output);
  expect((await purchase()).status).toBe(200);expect(await balance()).toMatchObject({purchasedRemaining:5});
  expect((await generate('after-cost-restart')).status).toBe(503);expect(upstream).toHaveBeenCalledTimes(1);
  credits.revokePurchase(purchaseReference('synthetic-paid-credit-token'));
  expect(cost!.authority.snapshot()).toMatchObject({daily:1201,held:true});expect(await balance()).toMatchObject({purchasedRemaining:0,freeRemaining:2});
});
test('pending and unknown input evidence cannot reserve costs or invoke upstream',async()=>{
  await enableCost();const s=admission!.store.read();admission!.store.patch({limit:0,expectedRevision:s.revision,generation:s.generation,changeId:'no-new',approvalId:'reviewed-fixture',resume:false},issued.principal.account.identity.accountId);
  expect(await (await generate('pending-cost')).json()).toEqual(ADMISSION_PENDING);
  expect(cost!.authority.snapshot().daily).toBe(0);expect(credits.isEnrolled(issued.principal.account.identity.accountId)).toBe(false);
  admission!.store.state(issued.principal.account.identity.accountId,'verified');cost!.measure=()=>undefined;
  expect((await generate('unknown-measurement')).status).toBe(503);
  expect(cost!.authority.snapshot().daily).toBe(0);expect(upstream).not.toHaveBeenCalled();
});
test('cost candidate rejects old subscription composition and unauthenticated Gateway fallback',async()=>{
  await enableCost();
  expect(()=>createAccountGatewayComposition({cost,admission,results,accounts:service,allowances:ledger,participation,candidatePolicyId:'candidate-free3-paid33-anniversary-utc-v1'})).toThrow('ADMISSION_NONPRODUCTION_ONLY');
  const r=await generate('no-account',{Authorization:headers.Authorization,'Content-Type':'application/json'});
  expect(r.status).toBe(503);expect(cost!.authority.snapshot().daily).toBe(0);expect(upstream).not.toHaveBeenCalled();
});

test('cost HOLD preserves existing ASR reservation and output while denying its new generation stage',async()=>{
  await enableCost(false);
  const p=issued.principal,account=p.account.identity.accountId,job='pre-hold-asr';credits.enroll(p);
  credits.reserve(p,job,require('crypto').createHash('sha256').update(JSON.stringify([job,'answer_generation'])).digest('hex'));
  results.claim(account,job,p.account.session.sessionId,'answer_generation','transcription','c'.repeat(64));
  results.retain(account,job,'transcription',{status:'ready',transcript:'Synthetic retained transcript'});
  expect((await generate(job)).status).toBe(503);
  const response=await fetch(base+'/api/v1/account/ai-result',{method:'POST',headers,body:JSON.stringify({job_id:job,operation:'transcription'})});
  expect(response.status).toBe(200);expect(await response.json()).toMatchObject({state:'ready'});
  expect(credits.status(p)).toMatchObject({freeRemaining:3,reserved:1});
  expect(cost!.authority.snapshot()).toMatchObject({daily:0,held:true});expect(upstream).not.toHaveBeenCalled();
});

test('maintenance drain prevents both cost and customer writes before a fake provider call',async()=>{
  await stop();quiescence=new LocalMaintenanceQuiescence();const owner={};
  quiescence.bindWriterSurfaces(owner,['http-request']);
  quiescence.attestSyntheticCoverage({bindingOwner:owner,surfaces:['http-request'],capability:createSyntheticLocalCoverageForTests(),unknownWriters:[]});
  await enableCost();const before=cost!.authority.snapshot();
  const lease=await quiescence.drain({owner,timeoutMs:1000});
  expect((await generate('maintenance-cost')).status).toBe(503);
  expect(cost!.authority.snapshot()).toEqual(before);expect(upstream).not.toHaveBeenCalled();
  expect(credits.isEnrolled(issued.principal.account.identity.accountId)).toBe(false);quiescence.resume(lease);
});

const actualContainerBytes = realM4a;
const actualContainerParser = () => containerM4aParser;
function deferActualContainer() {
  let entered!:()=>void, release!:()=>void;
  const started=new Promise<void>(done=>{entered=done;});
  const parser=actualContainerParser();
  const inspect=jest.fn(async(bytes:Buffer,signal:AbortSignal)=>{
    entered();await new Promise<void>(done=>{release=done;});return parser.inspect(bytes,signal);
  });
  cost!.asrParser={kind:'M4A_CONTAINER',inspect};
  return {started,inspect,release:()=>release()};
}
test('real AAC upload binds SHA, reserves 185 before fake dispatch and replays without reparse after restart',async()=>{
  await enableCost();
  const parser=actualContainerParser(),inspect=jest.fn(parser.inspect);cost!.asrParser={...parser,inspect};
  const bytes=actualContainerBytes();
  upstream.mockImplementation((_op,input)=>{
    expect(input.audioBuffer).toEqual(bytes);expect(input.audioBuffer).not.toBe(inspect.mock.calls[0][0]);
    expect(cost!.authority.snapshot()).toMatchObject({daily:185,pending:1});
    expect(credits.status(issued.principal)).toMatchObject({freeRemaining:3,reserved:1});
    return {...transcript,[MOCK_ASR_USAGE]:{evidence:'MOCK_ASR_USAGE',model:'gpt-transcribe',usage:{type:'duration',seconds:13024/48000}}};
  });
  expect((await transcribe('actual-container-replay',bytes,272)).status).toBe(200);
  expect(usageStats()).toEqual([{event:'account_mock_asr_usage',evidence:'MOCK_ASR_USAGE',model:'gpt-transcribe',status:'MATCHED',seconds:13024/48000}]);
  await stop();cost!.authority.close();
  cost!.authority=new SqliteAccountCostAuthority(join(root,'cost.sqlite'),root,costPolicy(),()=>false,()=>now);
  await start();
  expect((await transcribe('actual-container-replay',bytes,272)).status).toBe(200);
  expect(inspect).toHaveBeenCalledTimes(1);expect(upstream).toHaveBeenCalledTimes(1);
  expect(cost!.authority.snapshot()).toMatchObject({held:true,daily:185});
});
test.each(['malformed','invalid hint','pending','per-request','daily','monthly'])('real container %s blocks fake ASR before cost mutation',async scenario=>{
  const policy={...costPolicy(),validUntilMs:now+3*86400000,...(scenario==='per-request'?{perRequestMicros:184}:{}),
    ...(scenario==='daily'?{dailyMicros:185,monthlyMicros:370,perRequestMicros:185}:{}),...(scenario==='monthly'?{monthlyMicros:185,dailyMicros:185,perRequestMicros:185}:{})};
  await enableCost(true,policy);cost!.asrParser=actualContainerParser();
  if(scenario==='pending'){
    const p=admission!.store.read();admission!.store.patch({limit:0,expectedRevision:p.revision,generation:p.generation,
      changeId:'pending-real-m4a',approvalId:'reviewed-fixture',resume:false},issued.principal.account.identity.accountId);
  }
  if(['daily','monthly'].includes(scenario)){
    upstream.mockResolvedValue(transcript);
    expect((await transcribe('actual-first-budget',actualContainerBytes(),272)).status).toBe(200);
    if(scenario==='monthly')now+=86400000;
    await login(); // Renew synthetic session; preserve the budget DB and month.
  }
  const bytes=actualContainerBytes();if(scenario==='malformed')bytes.writeUInt32BE(1,0);
  expect((await transcribe('actual-reject',bytes,scenario==='invalid hint'?0:272)).status).toBeGreaterThanOrEqual(400);
  expect(upstream).toHaveBeenCalledTimes(['daily','monthly'].includes(scenario)?1:0);
  expect(cost!.authority.snapshot()).toMatchObject({daily:scenario==='daily'?185:0,pending:0});
});
test.each(['logout','deletion','participation','expiry','refund','maintenance','timeout','disconnect','duplicate','mutated'])(
  'actual container delayed parse preserves %s gate',async scenario=>{
    const owner={};
    if(scenario==='maintenance'){await stop();quiescence=new LocalMaintenanceQuiescence();
      quiescence.bindWriterSurfaces(owner,['http-request']);
      quiescence.attestSyntheticCoverage({bindingOwner:owner,surfaces:['http-request'],capability:createSyntheticLocalCoverageForTests(),unknownWriters:[]});}
    if(scenario==='refund'){expect((await purchase()).status).toBe(200);
      for(let i=0;i<3;i++)expect((await generate('free-before-real-'+i)).status).toBe(200);upstream.mockClear();}
    await enableCost();const wait=deferActualContainer(),controller=new AbortController(),bytes=actualContainerBytes();
    if(scenario==='timeout')cost!.asrParser={...cost!.asrParser!,timeoutMs:40};
    upstream.mockResolvedValue(transcript);
    const pending=transcribe('actual-await',bytes,272,'audio/m4a',controller.signal).then(r=>r.status,()=>0);
    await wait.started;
    let drain:ReturnType<LocalMaintenanceQuiescence['drain']>|undefined;
    try{
      if(scenario==='logout')service.logout(headers.Authorization,issued.requestId);
      if(scenario==='deletion')accounts.revokeAccount(issued.principal.account.identity.accountId);
      if(scenario==='participation')participation.deleteAccount(issued.principal.account.identity.accountId);
      if(scenario==='expiry')now=issued.principal.account.session.expiresAtMs+1;
      if(scenario==='refund')credits.revokePurchase(purchaseReference('synthetic-paid-credit-token'));
      if(scenario==='maintenance')drain=quiescence!.drain({owner,timeoutMs:3000});
      if(scenario==='duplicate')expect((await transcribe('actual-await',bytes,272)).status).toBe(409);
      if(scenario==='mutated')wait.inspect.mock.calls[0][0][50]^=1;
      if(['timeout','disconnect'].includes(scenario)){
        const signal=wait.inspect.mock.calls[0][1];const aborted=signal.aborted?Promise.resolve():new Promise<void>(done=>signal.addEventListener('abort',()=>done(),{once:true}));
        if(scenario==='disconnect')controller.abort();await aborted;
      }
    }finally{wait.release();}
    const status=await pending;await new Promise<void>(done=>setImmediate(done));
    if(scenario==='duplicate'){expect(status).toBe(200);expect(upstream).toHaveBeenCalledTimes(1);expect(cost!.authority.snapshot().daily).toBe(185);}
    else{expect(status===0||status>=400).toBe(true);expect(upstream).not.toHaveBeenCalled();
      if(scenario==='expiry')now=Date.UTC(2026,9,17,9);
      expect(cost!.authority.snapshot()).toMatchObject({daily:0,pending:0});}
    if(drain)quiescence!.resume(await drain);
});
test.each(['missing','mismatched','uncertain'])('real container with mock usage %s preserves reservation and HOLD semantics',async scenario=>{
  await enableCost();cost!.asrParser=actualContainerParser();
  if(scenario==='uncertain')upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));
  else upstream.mockResolvedValueOnce(scenario==='missing'?transcript:{...transcript,
    [MOCK_ASR_USAGE]:{evidence:'MOCK_ASR_USAGE',model:'gpt-transcribe',usage:{type:'duration',seconds:0.272}}});
  const response=await transcribe('actual-usage',actualContainerBytes(),272);
  expect(response.status).toBe(scenario==='uncertain'?504:200);
  expect(cost!.authority.snapshot()).toMatchObject({daily:185,held:scenario!=='missing'});
  expect(upstream).toHaveBeenCalledTimes(1);
});

test.each([
  ['priming',250,()=>realM4a(),13024/48000],
  ['tiny hint long file',1,()=>timelineM4a(179989),179.989],
  ['over UI stop',1,()=>timelineM4a(180001),180.001],
  ['exact structural cap',1,()=>timelineM4a(185000,32000),185],
  ['large hint',Number.MAX_SAFE_INTEGER,()=>realM4a(),13024/48000],
] as const)('UI telemetry %s never reduces the 185-second reservation',async(_name,hint,makeBytes,seconds)=>{
  await enableCost();cost!.asrParser=actualContainerParser();const bytes=makeBytes();
  upstream.mockImplementation((_op,input)=>{
    expect(Buffer.isBuffer(input.audioBuffer)).toBe(true);
    expect(input.audioBuffer.equals(bytes)).toBe(true);
    expect(input.audioAsset.duration_ms).toBe(hint);
    expect(cost!.authority.snapshot()).toMatchObject({daily:185,pending:1});
    expect(credits.status(issued.principal)).toMatchObject({freeRemaining:3,reserved:1});
    return {...transcript,[MOCK_ASR_USAGE]:{evidence:'MOCK_ASR_USAGE',model:'gpt-transcribe',usage:{type:'duration',seconds}}};
  });
  expect((await transcribe('hint-independent',bytes,hint)).status).toBe(200);
  expect(cost!.authority.snapshot()).toMatchObject({daily:185,pending:0,held:false});
  expect(upstream).toHaveBeenCalledTimes(1);
  expect((await transcribe('hint-independent',bytes,hint)).status).toBe(200);
  expect(upstream).toHaveBeenCalledTimes(1);
});
test.each([undefined,'','0','-1','0.5','NaN','Infinity','9007199254740992','true','{}','[]','1e309'])(
  'wire UI hint %p cannot bypass validation or reserve',async hint=>{
    await enableCost();const inspect=jest.fn(containerM4aParser.inspect);cost!.asrParser={...containerM4aParser,inspect};
    const form=new FormData();form.append('requestId','hint-shape');form.append('submissionId','hint-shape');
    if(hint!==undefined)form.append('duration_ms',hint);
    form.append('file',new Blob([new Uint8Array(realM4a())],{type:'audio/m4a'}),'fixture.m4a');
    const {'Content-Type':_type,...auth}=headers;
    expect((await fetch(base+'/api/v1/transcribe',{method:'POST',headers:auth,body:form})).status).toBe(400);
    expect(inspect).not.toHaveBeenCalled();expect(upstream).not.toHaveBeenCalled();
    expect(cost!.authority.snapshot()).toMatchObject({daily:0,pending:0});
});
test.each(['over185','sample mismatch','offset','truncate','file cap'])(
  '1ms hint cannot excuse %s before fake ASR',async scenario=>{
    await enableCost();cost!.asrParser=containerM4aParser;let bytes=realM4a();
    if(scenario==='over185')bytes=timelineM4a(185001);
    if(scenario==='sample mismatch')bytes.writeUInt32BE(12,locate(bytes,'stsz')+8);
    if(scenario==='offset')bytes.writeUInt32BE(0xffffffff,locate(bytes,'stco')+8);
    if(scenario==='truncate')bytes=bytes.subarray(0,bytes.length-1);
    if(scenario==='file cap')bytes=Buffer.concat([bytes,Buffer.alloc(4*1024*1024)]);
    expect((await transcribe('hint-media-reject',bytes,1)).status).toBe(scenario==='file cap'?413:415);
    expect(upstream).not.toHaveBeenCalled();expect(cost!.authority.snapshot()).toMatchObject({daily:0,pending:0});
});
test('normal UI hint does not certify AAC payload validity in a synthetic upstream',async()=>{
  await enableCost();cost!.asrParser=containerM4aParser;const bytes=realM4a(),p=locate(bytes,'mdat');
  bytes.fill(0,p,p+bytes.readUInt32BE(p-8)-8);
  upstream.mockResolvedValue(transcript);
  expect((await transcribe('corrupt-payload-limit',bytes,250)).status).toBe(200);
  expect(cost!.authority.snapshot().daily).toBe(185);
  // Deliberate proof of the container-only limitation, never a real codec/provider PASS.
  expect(upstream).toHaveBeenCalledTimes(1);
});
