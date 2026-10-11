import { randomUUID } from 'crypto';
import { costContext, summarizeCostEvents } from '../../src/server/costTelemetry';

const identity=()=>({...costContext('synthetic-owner','learning_synthetic',{
  invocationId:'cost_synthetic_01',attemptNumber:1,retryKind:'initial'},'answer_generation','a'.repeat(64),'test'),
  operation:'answer_generation',modelId:'gpt-5.6-terra',gatewayRequestId:'gw_'+randomUUID()});
const terminal=(id=identity())=>({...id,event:'beta_upstream_attempt',outcome:'success',httpStatus:200,
  usage:{inputTokens:100,cachedInputTokens:0,cacheWriteTokens:0,outputTokens:10,reasoningTokens:0},
  costMeasurement:'complete_units'});

test('replayed and reverse events are identical projections; starts never override a terminal or duplicate a receipt',()=>{
  const end=terminal(),start={...end,event:'beta_upstream_attempt_started',outcome:'unknown'};
  const receipt={event:'beta_success_receipt',requestKey:end.requestKey};
  const events=[start,end,receipt];
  const reordered={...end,usage:{outputTokens:10,reasoningTokens:0,cacheWriteTokens:0,cachedInputTokens:0,inputTokens:100}};
  expect(summarizeCostEvents([...events,reordered,receipt,...events.slice().reverse()])).toEqual(summarizeCostEvents(events));
  expect(summarizeCostEvents(events)).toMatchObject({apiCalls:1,observedSuccessReceipts:1,conflictedAttempts:0});
});

test('start-only and unidentified events remain missing; supplied start units cannot fabricate a complete cost',()=>{
  const start={...terminal(),event:'beta_upstream_attempt_started'};
  const summary=summarizeCostEvents([start,{...start,gatewayRequestId:undefined}]);
  expect(summary).toMatchObject({apiCalls:1,unidentifiedAttemptEvents:1,observedSuccessReceipts:0});
  expect(summary.attempts[0]).toMatchObject({outcome:'unknown',missingFinish:true,costMeasurement:'unknown_units',usage:{inputTokens:null}});
  expect(summary.requests[0].usage.inputTokens).toEqual({knownSum:null,knownAttempts:0,missingAttempts:1});
});

test.each(['outcome','usage','identity','errorCode'] as const)('conflicting %s terminals do not choose a winner or become complete/zero cost',field=>{
  const a=terminal();
  const b=field==='outcome'?{...a,outcome:'failure'}:field==='usage'?{...a,usage:{...a.usage,inputTokens:110}}:
    field==='identity'?{...a,requestKey:'b'.repeat(64)}:{...a,errorCode:'UPSTREAM_ERROR'};
  const summary=summarizeCostEvents([a,b,a]);
  expect(summary).toEqual(summarizeCostEvents([b,a,b]));
  expect(summary).toMatchObject({apiCalls:1,conflictedAttempts:1});
  expect(summary.attempts[0]).toMatchObject({outcome:'unknown',eventConflict:true,terminalRecordCount:2,
    costMeasurement:'conflicted_units',usage:{inputTokens:null,outputTokens:null}});
  expect(summary.attempts[0].conflictingTerminals).toHaveLength(2);
  expect(summary.requests[0]).toMatchObject({unknown:1,conflicted:1,succeeded:0,failed:0,
    usage:{inputTokens:{knownSum:null,missingAttempts:1}}});
  if(field==='identity')expect(summary.attempts[0].requestKey).toBeNull();
});

test('conflicting start identity is also explicit; a missing start does not erase observed terminal usage',()=>{
  const end=terminal(),start={...end,event:'beta_upstream_attempt_started',modelId:'gpt-5.6-luna'};
  expect(summarizeCostEvents([end,start]).attempts[0]).toMatchObject({eventConflict:true,modelId:null,costMeasurement:'conflicted_units'});
  const alone=summarizeCostEvents([end]);
  expect(alone.attempts[0]).toMatchObject({missingStart:true,missingFinish:false,usage:{inputTokens:100}});
});

test('two actual transmission IDs sharing a logical attempt are two calls, while a receipt is only an observation',()=>{
  const a=terminal(),b={...a,gatewayRequestId:'gw_'+randomUUID()};
  const summary=summarizeCostEvents([a,b]);
  expect(summary).toMatchObject({apiCalls:2,observedSuccessReceipts:0});
  expect(summary.requests[0].usage.inputTokens.knownSum).toBe(200);
  expect(summary).not.toHaveProperty('successDebits');
  expect(summarizeCostEvents([{event:'beta_success_receipt',requestKey:a.requestKey},
    {event:'beta_success_receipt',requestKey:a.requestKey},{event:'beta_success_receipt'}])).toMatchObject({
      apiCalls:0,observedSuccessReceipts:1,unattributedReceiptEvents:1});
});

test('missing cache and invalid units are flagged; explicit zero remains a measured zero',()=>{
  const a=terminal(),missing={...a,usage:{inputTokens:100,outputTokens:10}};
  const summary=summarizeCostEvents([missing]);
  expect(summary.attempts[0]).toMatchObject({costMeasurement:'partial_units',usage:{cachedInputTokens:null,uncachedInputTokens:null}});
  expect(summary.requests[0].usage.cachedInputTokens.knownSum).toBeNull();
  expect(summary.requests[0].usage.outputTokens.knownSum).toBe(10);
  expect(summarizeCostEvents([a]).requests[0].usage.cachedInputTokens.knownSum).toBe(0);
  expect(summarizeCostEvents([{...a,usage:{...a.usage,reasoningTokens:20}}]).attempts[0].costMeasurement).toBe('invalid');
});

test('legacy ASR client duration never becomes provider billing units; version and explicit source are required',()=>{
  const legacy={...terminal(),operation:'transcription',modelId:'gpt-transcribe',usage:{audioDurationSec:10}};
  const observed=summarizeCostEvents([legacy]);
  expect(observed.attempts[0]).toMatchObject({telemetryVersion:null,upstreamMode:'unknown',audioDurationSource:'legacy_client',
    clientAudioDurationSec:10,costMeasurement:'unknown_units',usage:{audioDurationSec:null}});
  expect(observed.byMode.unknown.usage.audioDurationSec).toEqual({knownSum:null,knownAttempts:0,missingAttempts:1});
  const measured={...legacy,telemetryVersion:2,upstreamMode:'live',providerUsageType:'duration',audioDurationSource:'provider_usage',
    clientAudioDurationSec:9,providerAudioDurationSec:13.25,usage:{audioDurationSec:12.5}};
  expect(summarizeCostEvents([measured]).attempts[0]).toMatchObject({costMeasurement:'complete_units',
    audioDurationSource:'provider_usage',clientAudioDurationSec:9,providerAudioDurationSec:13.25,usage:{audioDurationSec:12.5}});
  for(const override of [{telemetryVersion:undefined},{telemetryVersion:1},{telemetryVersion:3},{telemetryVersion:'2'},
    {audioDurationSource:undefined},{audioDurationSource:'client'},{providerUsageType:undefined},{providerUsageType:'tokens'}]) {
    expect(summarizeCostEvents([{...measured,...override}]).attempts[0]).toMatchObject({costMeasurement:'unknown_units',usage:{audioDurationSec:null}});
  }
  expect(summarizeCostEvents([{...measured,usage:{audioDurationSec:0}}]).byMode.live.usage.audioDurationSec)
    .toEqual({knownSum:0,knownAttempts:1,missingAttempts:0});
  const mixed=summarizeCostEvents([legacy,{...measured,gatewayRequestId:'gw_'+randomUUID()}]);
  expect(mixed.byMode.live.usage.audioDurationSec.knownSum).toBe(12.5);
  expect(mixed.byMode.unknown.usage.audioDurationSec.knownSum).toBeNull();
});

test('mixed live/mock/missing modes isolate calls, units and receipt denominators without guessing or losing conflicts',()=>{
  const live={...terminal(),telemetryVersion:2,upstreamMode:'live'};
  const mock={...live,gatewayRequestId:'gw_'+randomUUID(),upstreamMode:'mock',usage:{...live.usage,inputTokens:200}};
  const missing={...live,gatewayRequestId:'gw_'+randomUUID(),upstreamMode:undefined,usage:{...live.usage,inputTokens:300}};
  const invalid={...live,gatewayRequestId:'gw_'+randomUUID(),upstreamMode:'invalid',usage:{...live.usage,inputTokens:400}};
  const receipts=['live','mock',undefined,'invalid'].map(upstreamMode=>({event:'beta_success_receipt',requestKey:live.requestKey,upstreamMode}));
  const events=[live,mock,missing,invalid,...receipts];
  const summary=summarizeCostEvents(events);
  expect(summary).toEqual(summarizeCostEvents([...events.slice().reverse(),...events]));
  expect(summary).toMatchObject({apiCalls:4,observedSuccessReceipts:3,byMode:{
    live:{apiCalls:1,observedSuccessReceipts:1,usage:{inputTokens:{knownSum:100}}},
    mock:{apiCalls:1,observedSuccessReceipts:1,usage:{inputTokens:{knownSum:200}}},
    unknown:{apiCalls:2,observedSuccessReceipts:1,usage:{inputTokens:{knownSum:700}}}}});
  expect(summary.requests).toHaveLength(3);
  expect(summary.requests.map(r=>[r.upstreamMode,r.requestKey,r.observedSuccessReceipts])).toEqual([
    ['live',live.requestKey,1],['mock',live.requestKey,1],['unknown',live.requestKey,1]]);
  const unscopedReceipt=summarizeCostEvents([live,{event:'beta_success_receipt',requestKey:live.requestKey}]);
  expect(unscopedReceipt.byMode.live).toMatchObject({apiCalls:1,observedSuccessReceipts:0});
  expect(unscopedReceipt.byMode.unknown).toMatchObject({apiCalls:0,observedSuccessReceipts:1});
  for(const otherMode of ['mock',undefined]) {
    const other={...live,upstreamMode:otherMode};
    for(const event of ['beta_upstream_attempt','beta_upstream_attempt_started']) {
      const conflictEvents=[live,{...other,event}];
      const conflict=summarizeCostEvents(conflictEvents);
      expect(conflict).toEqual(summarizeCostEvents(conflictEvents.slice().reverse()));
      expect(conflict.attempts[0]).toMatchObject({upstreamMode:'unknown',eventConflict:true,costMeasurement:'conflicted_units',usage:{inputTokens:null}});
      expect(conflict.byMode.live.apiCalls).toBe(0);
      expect(conflict.byMode.mock.apiCalls).toBe(0);
      expect(conflict.byMode.unknown).toMatchObject({apiCalls:1,conflicted:1});
    }
  }
});
