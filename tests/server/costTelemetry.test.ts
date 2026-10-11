import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve, sep } from 'path';
import { randomUUID } from 'crypto';
import { BetaStore } from '../../src/server/betaStore';
import { BetaSafetyConfig } from '../../src/server/betaConfig';
import { mockSafetyConfig } from '../../src/server/betaConfig';
import { createGatewayServer, mockBetaUpstream } from '../../src/server/gatewayServer';
import { costContext, summarizeCostEvents } from '../../src/server/costTelemetry';
import { BetaUpstreamTelemetry } from '../../src/server/betaUpstreamTelemetry';
import { betaGenerationInput, createConsentedToken } from '../helpers/closedBeta';
import { listenLocalHttp } from '../helpers/localHttp';

const trace = (id = 'cost_synthetic_01', attemptNumber: 1 | 2 = 1, parent?: string) => ({
  invocationId:id, attemptNumber, retryKind:attemptNumber === 2 ? 'automatic' : parent ? 'manual' : 'initial',
  ...(parent ? { retryOfInvocationId:parent } : {}) });
const units = { input_tokens:1000, input_tokens_details:{cached_tokens:200,cache_write_tokens:100},
  output_tokens:80,output_tokens_details:{reasoning_tokens:30} };

test('explicit links separate owners, stages, invocations and automatic/manual parents without time inference', () => {
  const first = costContext('owner','learning_a',trace(),'answer_generation');
  const retry = costContext('owner','learning_a',trace(undefined,2),'answer_generation');
  const manual = costContext('owner','learning_a',trace('cost_synthetic_02',1,'cost_synthetic_01'),'answer_generation');
  expect(retry.retryOfLogicalAttemptKey).toBe(first.logicalAttemptKey);
  expect(manual.retryOfInvocationKey).toBe(first.invocationKey);
  expect(manual.requestKey).toBe(first.requestKey);
  expect(manual.invocationKey).not.toBe(first.invocationKey);
  expect(costContext('owner','learning_a',trace(),'transcription').logicalAttemptKey).not.toBe(first.logicalAttemptKey);
  expect(costContext('other','learning_a',trace(),'answer_generation').requestKey).not.toBe(first.requestKey);
  expect(costContext('owner','learning_a',undefined,'answer_generation')).toMatchObject({
    invocationKey:null,attemptNumber:null,retryKind:null,retryOfInvocationKey:null });
  expect(costContext('owner','learning_a',{...trace(),invocationId:'PRIVATE_EMAIL@example.com'},'answer_generation').invocationKey).toBeNull();
});

test('a dispatched start with no final event remains unknown; replay/order cannot duplicate it or a receipt', () => {
  const logs: any[] = [], key = costContext('owner','learning_a',trace(),'answer_generation');
  const t = new BetaUpstreamTelemetry('answer_generation','gw_'+randomUUID(),undefined,
    line => logs.push(JSON.parse(line)),'gpt-5.6-terra',key);
  t.sent(); t.sent();
  expect(logs).toHaveLength(1);
  expect(summarizeCostEvents(logs).requests[0]).toMatchObject({apiCalls:1,unknown:1,observedSuccessReceipts:0,
    usage:{inputTokens:{knownSum:null,missingAttempts:1}}});
  t.response(200); t.responseBodyReceived(); t.receivedUsage(units); t.succeeded(); t.finish(); t.finish();
  const receipt = {event:'beta_success_receipt',requestKey:key.requestKey,upstreamMode:'live'};
  const summary = summarizeCostEvents([...logs,receipt,...logs.slice().reverse(),receipt]);
  expect(summary).toMatchObject({apiCalls:1,observedSuccessReceipts:1});
  expect(summary.requests[0]).toMatchObject({succeeded:1,unknown:0,usage:{inputTokens:{knownSum:1000,missingAttempts:0},outputTokens:{knownSum:80}}});
  expect(summary.attempts[0].usage).toMatchObject({uncachedInputTokens:700,reasoningTokens:30});
  // Identical client/logical attempt IDs do not collapse distinct gateway dispatch IDs.
  expect(summarizeCostEvents([logs[1],{...logs[1],gatewayRequestId:'gw_'+randomUUID()}]).apiCalls).toBe(2);
});

test('missing/invalid counts stay unknown and impossible cache splits are flagged without invented units', () => {
  const logs: any[]=[];
  const t=new BetaUpstreamTelemetry('answer_generation','gw_'+randomUUID(),undefined,line=>logs.push(JSON.parse(line)));
  t.sent();t.response(200);t.responseBodyReceived();t.receivedUsage({input_tokens:100,output_tokens:12,
    input_tokens_details:{cached_tokens:90,cache_write_tokens:40}});t.failed(new Error('PRIVATE'),false);t.finish();
  expect(logs[1]).toMatchObject({outcome:'failure',usageIntegrity:'invalid',costMeasurement:'invalid',usage:{uncachedInputTokens:null}});
  const missing=new BetaUpstreamTelemetry('answer_generation','gw_'+randomUUID(),undefined,line=>logs.push(JSON.parse(line)));
  missing.sent();missing.receivedUsage({input_tokens:0,output_tokens:0});missing.succeeded();missing.finish();
  expect(logs[3].usage).toMatchObject({inputTokens:0,outputTokens:0,cachedInputTokens:null,cacheWriteTokens:null,uncachedInputTokens:null});
  expect(logs[3].costMeasurement).toBe('partial_units');
  expect(JSON.stringify(logs)).not.toContain('PRIVATE');
});

describe('normal gateway flow with fully mocked provider fetch; no external network or paid calls', () => {
  let dir:string,store:BetaStore,server:ReturnType<typeof createGatewayServer>,base:string,credential:string;
  let logs:any[],input:ReturnType<typeof betaGenerationInput>,valid:any,providerCalls:number,fetchSpy:jest.SpyInstance;
  let safety:BetaSafetyConfig,throwLogs:boolean;
  let failure:'none'|'asr'|'generation'|'validation'|'unknown'|'manual',missingCache:boolean;
  const localFetch=global.fetch;
  beforeEach(async()=>{
    dir=mkdtempSync(join(tmpdir(),'verory-cost-test-'));store=new BetaStore(join(dir,'beta.sqlite'));
    credential=createConsentedToken(store,'synthetic').token;logs=[];providerCalls=0;failure='none';missingCache=false;
    input=betaGenerationInput();safety={...mockSafetyConfig(store.path),requestsPerMinute:100};throwLogs=false;
    const output=await mockBetaUpstream('answer_generation',input,new AbortController().signal);
    const {provider_metadata,...content}=output;valid=content;
    let asrCalls=0,genCalls=0;
    fetchSpy=jest.spyOn(global,'fetch').mockImplementation(async(url,options)=>{
      const target=String(url);
      if(!target.startsWith('https://api.openai.com/v1/'))return localFetch(url,options);
      providerCalls++;
      const asr=target.endsWith('/audio/transcriptions');asr?asrCalls++:genCalls++;
      if((failure==='asr'&&asr&&asrCalls===1)||(failure==='generation'&&!asr&&genCalls===1)
        ||(failure==='manual'&&!asr&&genCalls<=2)) return new Response(JSON.stringify({error:'PRIVATE_ERROR',usage:units}),{status:500});
      if(failure==='unknown'&&!asr&&genCalls===1)throw new TypeError('PRIVATE_TRANSPORT_MESSAGE');
      if(asr)return new Response(JSON.stringify({text:input.originalStoryText,model:'gpt-transcribe',duration:13.25,usage:{type:'duration',seconds:12.5}}));
      const usage=missingCache?{input_tokens:1000,output_tokens:80}:units;
      return new Response(JSON.stringify({model:'gpt-5.6-terra',usage,output_text:JSON.stringify(failure==='validation'&&genCalls===1?{schema_version:'1.1',status:'ready'}:valid)}),
        {headers:{'x-request-id':'req_synthetic'}});
    });
    server=createGatewayServer({upstreamMode:'live',store,safety,openAiKey:'synthetic-unit-test-only',
      isLiveCallAuthorized:true,onLog:line=>{if(throwLogs)throw new Error('PRIVATE_SINK_ERROR');logs.push(JSON.parse(line));}});base=await listenLocalHttp(server);
  });
  afterEach(async()=>{
    fetchSpy.mockRestore();server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));store.close();
    if(!dir.startsWith(resolve(tmpdir())+sep))throw new Error('Unsafe test path');rmSync(dir,{recursive:true,force:true});
  });
  const post=async(path:string,body:unknown)=>{
    const response=await fetch(base+path,{method:'POST',headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify(body)});
    return {status:response.status,body:await response.json() as any};
  };
  const asr=async(t:unknown)=>{
    const form=new FormData();form.append('requestId','synthetic');form.append('submissionId',input.submissionId);
    form.append('duration_ms','9000');if(t!==undefined)form.append('costTrace',JSON.stringify(t));
    const bytes=Buffer.alloc(24);bytes.write('ftyp',4);form.append('file',new Blob([bytes],{type:'audio/m4a'}),'synthetic.m4a');
    const response=await fetch(base+'/api/v1/transcribe',{method:'POST',headers:{Authorization:'Bearer '+credential},body:form});
    return response.status;
  };
  const generate=(t=trace())=>post('/api/v1/generate-answer',{...input,costTrace:t});
  const complete=(output:any)=>post('/api/v1/beta/complete',{id:output.beta_evaluation.id,submission_id:input.submissionId});
  const finals=()=>logs.filter(e=>e.event==='beta_upstream_attempt');

  test.each([undefined,null,{...trace(),retryKind:{toString:null}},
    {...trace(),attemptNumber:99},{...trace(),requestKey:'PRIVATE_OWNER',modelId:'PRIVATE_MODEL',promptHash:'PRIVATE_PROMPT',
      Authorization:'PRIVATE_KEY',email:'PRIVATE_EMAIL'}])('omitted/manipulated trace %# cannot alter submission, receipt or cache identity',async altered=>{
    expect(await asr(altered)).toBe(200);
    const result=await post('/api/v1/generate-answer',{...input,costTrace:altered});expect(result.status).toBe(200);
    const cached=await post('/api/v1/generate-answer',{...input,costTrace:{...trace(),retryKind:{toString:null}}});
    expect(cached.body).toEqual(result.body);expect(providerCalls).toBe(2);
    expect(finals()[1].modelId).toBe('gpt-5.6-terra');expect(finals()[1].promptHash).toMatch(/^[a-f0-9]{64}$/);
    await post('/api/v1/beta/complete',{id:result.body.beta_evaluation.id,submission_id:input.submissionId,costTrace:altered});
    await complete(result.body);
    expect(store.participation.status(store.authenticate('Bearer '+credential).id).used).toBe(1);
    expect(JSON.stringify(logs)).not.toMatch(/PRIVATE_|Bearer|originalStoryText|transcript_raw/);
  });

  test('trace cannot bypass authentication, daily allowance or owner-bound result reuse',async()=>{
    safety.perTokenDailyLlm=1;
    const result=await generate();expect(result.status).toBe(200);
    const cached=await post('/api/v1/generate-answer',{...input,costTrace:{...trace(),attemptNumber:2,retryKind:'automatic'}});
    expect(cached.body).toEqual(result.body);expect(providerCalls).toBe(1);
    const newInput=betaGenerationInput();
    for(const altered of [undefined,{...trace(),attemptNumber:99},{...trace(),retryKind:{toString:null}}]) {
      const denied=await post('/api/v1/generate-answer',{...newInput,costTrace:altered});
      expect(denied).toMatchObject({status:429,body:{error_code:'DAILY_QUOTA_EXCEEDED',retryable:false}});
    }
    const ownerCredential=credential;credential='invalid-synthetic';
    const unauthorized=await post('/api/v1/generate-answer',{...input,costTrace:trace()});
    expect(unauthorized).toMatchObject({status:401,body:{error_code:'AUTH_INVALID',retryable:false}});
    credential=createConsentedToken(store,'other-synthetic',undefined,1).token;
    const wrongReceipt=await complete(result.body);expect(wrongReceipt.status).toBe(400);
    const other=await generate();expect(other.status).toBe(200);expect(other.body.beta_evaluation.id).not.toBe(result.body.beta_evaluation.id);
    expect(providerCalls).toBe(2);credential=ownerCredential;
    expect(store.usage(store.authenticate('Bearer '+credential).id).llm).toBe(1);
    await complete(result.body);expect(store.participation.status(store.authenticate('Bearer '+credential).id).used).toBe(1);
  });

  test('throwing sink cannot change success/reuse/receipt; observed receipts can be missing while ledger used is one',async()=>{
    throwLogs=true;await asr(trace());const result=await generate();expect(result.status).toBe(200);
    expect((await generate(trace('cost_synthetic_02'))).body).toEqual(result.body);
    expect((await complete(result.body)).status).toBe(200);expect((await complete(result.body)).status).toBe(200);
    expect(providerCalls).toBe(2);expect(store.participation.status(store.authenticate('Bearer '+credential).id).used).toBe(1);
    expect(logs).toEqual([]);expect(summarizeCostEvents(logs).observedSuccessReceipts).toBe(0);
  });

  test.each(['generation','validation','unknown'] as const)('throwing sink preserves %s failure status, retryable flag and reserved attempt',async kind=>{
    throwLogs=true;failure=kind;const result=await generate();
    expect(result).toMatchObject({status:502,body:{error_code:kind==='validation'?'INVALID_UPSTREAM_OUTPUT':'UPSTREAM_ERROR',retryable:true}});
    expect(providerCalls).toBe(1);expect(store.usage(store.authenticate('Bearer '+credential).id).llm).toBe(1);
    expect(store.participation.status(store.authenticate('Bearer '+credential).id).used).toBe(0);
  });

  test('normal success: two API attempts, one successful debit; separate provider/client audio and token subsets',async()=>{
    expect(await asr(trace())).toBe(200);const result=await generate();expect(result.status).toBe(200);
    expect(await complete(result.body)).toMatchObject({status:200});
    const summary=summarizeCostEvents(logs);expect(summary).toMatchObject({apiCalls:2,observedSuccessReceipts:1});
    expect(summary.byMode.live).toMatchObject({apiCalls:2,observedSuccessReceipts:1});
    expect(summary.byMode.mock).toMatchObject({apiCalls:0,observedSuccessReceipts:0});
    expect(summary.byMode.unknown).toMatchObject({apiCalls:0,observedSuccessReceipts:0});
    expect(logs.filter(e=>e.event==='beta_success_receipt')[0]).toMatchObject({telemetryVersion:2,upstreamMode:'live'});
    expect(finals()[0]).toMatchObject({telemetryVersion:2,upstreamMode:'live',audioDurationSource:'provider_usage',modelId:'gpt-transcribe',promptHash:null,clientAudioDurationSec:9,
      providerAudioDurationSec:13.25,providerUsageType:'duration',providerModelId:'gpt-transcribe',usage:{audioDurationSec:12.5},costMeasurement:'complete_units'});
    expect(finals()[1]).toMatchObject({modelId:'gpt-5.6-terra',providerModelId:'gpt-5.6-terra',attemptNumber:1,outcome:'success',
      usage:{inputTokens:1000,cachedInputTokens:200,cacheWriteTokens:100,uncachedInputTokens:700,outputTokens:80,reasoningTokens:30}});
    expect(finals()[1].promptHash).toMatch(/^[a-f0-9]{64}$/);expect(finals()[1].invocationKey).toBe(finals()[0].invocationKey);
    expect(providerCalls).toBe(2);
    expect(JSON.stringify(logs)).not.toMatch(/PRIVATE|synthetic-unit-test-only|I live in a small home|Bearer|originalStoryText|transcript_raw/);
  });

  test.each(['asr','generation','validation','unknown'] as const)('%s retry: explicit links, failed/unknown units retained and one debit',async kind=>{
    failure=kind;
    let status=await asr(trace());if(status!==200)status=await asr(trace(undefined,2));expect(status).toBe(200);
    let result=await generate();if(result.status!==200)result=await generate(trace(undefined,2));expect(result.status).toBe(200);
    await complete(result.body);const summary=summarizeCostEvents(logs);expect(summary).toMatchObject({apiCalls:3,observedSuccessReceipts:1});
    const stage=kind==='asr'?'transcription':'answer_generation',attempts=finals().filter(e=>e.operation===stage);
    expect(attempts[1]).toMatchObject({attemptNumber:2,retryKind:'automatic',retryOfLogicalAttemptKey:attempts[0].logicalAttemptKey});
    expect(attempts[0].outcome).toBe(kind==='unknown'?'unknown':'failure');
    if(kind==='validation')expect(attempts[0]).toMatchObject({validationFailureStage:'schema_parse',usage:{inputTokens:1000,outputTokens:80}});
    if(kind==='generation')expect(attempts[0].usage.inputTokens).toBeNull();
    if(kind==='unknown')expect(attempts[0].usage.inputTokens).toBeNull();
    expect(summary.requests[0]).toMatchObject({unknown:kind==='unknown'?1:0,failed:kind==='unknown'?0:1});
    expect(providerCalls).toBe(3);
  });

  test('missing cache fields stay null and ordinary-input price units stay unknown',async()=>{
    missingCache=true;await asr(trace());const result=await generate();await complete(result.body);
    expect(finals()[1]).toMatchObject({costMeasurement:'partial_units',usage:{cachedInputTokens:null,cacheWriteTokens:null,uncachedInputTokens:null}});
    expect(summarizeCostEvents(logs)).toMatchObject({apiCalls:2,observedSuccessReceipts:1});
  });

  test('same result requery and repeated receipt acknowledgment do not add API calls or debit',async()=>{
    await asr(trace());const result=await generate();
    await asr(trace('cost_synthetic_02'));const again=await generate(trace('cost_synthetic_02'));expect(again.body).toEqual(result.body);
    await complete(result.body);await complete(result.body);await complete(again.body);
    // Existing no-quality-consent retention behavior is preserved after acknowledgment.
    expect((await generate()).body.error_code).toBe('BETA_RESULT_EXPIRED');
    expect(providerCalls).toBe(2);expect(logs.filter(e=>e.event==='beta_result_reused')).toHaveLength(2);
    expect(summarizeCostEvents([...logs,...logs])).toMatchObject({apiCalls:2,observedSuccessReceipts:1});
    expect(store.participation.status(store.authenticate('Bearer '+credential).id).used).toBe(1);
  });

  test('manual retry keeps previous failed attempts and connects a new invocation to the same submission',async()=>{
    failure='manual';await asr(trace());expect((await generate()).status).toBe(502);expect((await generate(trace(undefined,2))).status).toBe(502);
    const manual=trace('cost_synthetic_02',1,'cost_synthetic_01');await asr(manual);const result=await generate(manual);await complete(result.body);
    expect(summarizeCostEvents(logs)).toMatchObject({apiCalls:5,observedSuccessReceipts:1});
    const attempts=finals();expect(attempts[3]).toMatchObject({retryKind:'manual',requestKey:attempts[0].requestKey,retryOfInvocationKey:attempts[0].invocationKey});
    expect(attempts[3].invocationKey).not.toBe(attempts[0].invocationKey);
    expect(providerCalls).toBe(5);expect(store.participation.status(store.authenticate('Bearer '+credential).id).used).toBe(1);
  });
});
