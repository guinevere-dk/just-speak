import { monitorCostEvents, CostMonitorOptions, costMonitorThresholds } from '../../src/server/costMonitor';
import { renderCostMonitorHtml } from '../../src/server/costMonitorReport';
import { syntheticCostMonitorEvents } from '../../scripts/costMonitorSynthetic';
const now='2026-10-11T01:10:00.000Z',at='2026-10-11T00:40:00.000Z';
const options:CostMonitorOptions={now,from:'2026-10-11T00:00:00.000Z',until:now,source:'operator_snapshot',coverage:'complete'};
const key=(n:number)=>n.toString(16).padStart(64,'0');
const attempt=(id:string,invocation=1,operation='answer_generation',n=1,extra:Record<string,any>={})=>({
  event:'beta_upstream_attempt',telemetryVersion:2,upstreamMode:'live',gatewayRequestId:id,requestKey:key(1),invocationKey:key(invocation),
  logicalAttemptKey:key(invocation*100+(operation==='transcription'?10:20)+n),operation,attemptNumber:n,retryKind:n===1?'initial':'automatic',
  startTimestamp:at,latencyMs:100,outcome:'success',providerUsageType:operation==='transcription'?'duration':'tokens',audioDurationSource:'provider_usage',
  usage:operation==='transcription'?{audioDurationSec:10}:{inputTokens:100,cachedInputTokens:0,cacheWriteTokens:0,outputTokens:20},...extra});
const paired=(e:Record<string,any>)=>[{...e,event:'beta_upstream_attempt_started'},e];
const receipt={event:'beta_success_receipt',telemetryVersion:2,upstreamMode:'live',requestKey:key(1),eventTimestamp:at};
const codes=(r:ReturnType<typeof monitorCostEvents>)=>r.signals.map(s=>s.code);

test('normal two-step submission and repeated manual invocations never trip cumulative retry limits',()=>{
  const events=[1,2,3].flatMap(inv=>['transcription','answer_generation'].flatMap(op=>paired(attempt(`${inv}-${op}`,inv,op))));
  const r=monitorCostEvents([...events,receipt],options);
  expect(r.normalSubmission).toMatchObject({liveCalls:6,linkedInvocations:3,knownTerminals:6,failures:0,oldUnreceiptedRequests:0});
  for(const code of ['invocation_call_limit_observed','stage_retry_storm_observed','repeated_logical_transport_observed']) expect(codes(r)).not.toContain(code);
});

test('two automatic attempts per stage are normal; a third stage attempt is only observed suspicion',()=>{
  const normal=['transcription','answer_generation'].flatMap(op=>[1,2].flatMap(n=>paired(attempt(`${op}-${n}`,1,op,n))));
  expect(codes(monitorCostEvents([...normal,receipt],options))).not.toContain('stage_retry_storm_observed');
  const r=monitorCostEvents([...normal,...paired(attempt('third',1,'answer_generation',3)),receipt],options);
  expect(r.signals).toEqual(expect.arrayContaining([
    {code:'invocation_call_limit_observed',level:'suspected',count:1},{code:'stage_retry_storm_observed',level:'suspected',count:1}]));
  expect(r.automaticAction).toBe('none');
});

test('duplicated and reversed logs are idempotent; a distinct actual transport for one logical attempt is suspicious',()=>{
  const e=attempt('a'),events=[...paired(e),receipt];
  expect(monitorCostEvents([...events,...events].reverse(),options)).toEqual(monitorCostEvents(events,options));
  expect(codes(monitorCostEvents([...events,attempt('b')],options))).toContain('repeated_logical_transport_observed');
});

test('known terminal live alone forms failure denominator; mock, unknown, missing and conflicting outcomes remain separate',()=>{
  const events=[attempt('fail',1,'answer_generation',1,{outcome:'failure'}),attempt('ok'),
    attempt('mock',1,'answer_generation',1,{upstreamMode:'mock',outcome:'failure'}),
    attempt('unknown-mode',1,'answer_generation',1,{upstreamMode:undefined,outcome:'failure'}),
    {...attempt('pending'),event:'beta_upstream_attempt_started'},attempt('conflict'),attempt('conflict',1,'answer_generation',1,{outcome:'failure'})];
  const r=monitorCostEvents(events,options);
  expect(r.normalSubmission).toMatchObject({liveCalls:4,knownTerminals:2,failures:1,failureRate:0.5,unknownOutcomes:2});
  expect(r.modeCounts.mock.apiCalls).toBe(1);expect(r.modeCounts.unknown.apiCalls).toBe(1);
  expect(codes(r)).toContain('conflicting_terminal_or_identity');
  expect(codes(r)).not.toContain('high_live_terminal_failure_rate');
  const threshold=monitorCostEvents(events,{...options,thresholds:{minimumKnownTerminals:2}});
  expect(codes(threshold)).toContain('high_live_terminal_failure_rate');
});

test('delayed terminal replaces unknown on recheck without double counting, and unknown trace cannot prove retry violation',()=>{
  const e=attempt('late',1,'answer_generation',1,{invocationKey:null,logicalAttemptKey:null});
  const start={...e,event:'beta_upstream_attempt_started'};
  expect(monitorCostEvents([start],options).normalSubmission.unknownOutcomes).toBe(1);
  const after=monitorCostEvents([start,e,e],options);
  expect(after.normalSubmission).toMatchObject({liveCalls:1,knownTerminals:1,unknownOutcomes:0});
  expect(codes(after)).toContain('trace_link_unverified');
  expect(codes(after)).not.toContain('stage_retry_storm_observed');
});

test('receipt absence waits for grace, does not infer paid invoice or authoritative debit, and mixed-mode receipts cannot cancel it',()=>{
  const recent=attempt('recent',1,'answer_generation',1,{startTimestamp:'2026-10-11T01:09:00.000Z'});
  expect(monitorCostEvents([recent],options).normalSubmission.oldUnreceiptedRequests).toBe(0);
  const r=monitorCostEvents([attempt('old'),{...receipt,upstreamMode:'mock'}],{...options,ledger:{count:1,from:options.from,until:options.until,checkedAt:now,modeScope:'mixed_or_unknown'}});
  expect(r.normalSubmission.oldUnreceiptedRequests).toBe(1);
  expect(r.liveLedgerReceipts).toBeNull();expect(r.confirmedCurrencyCost).toBeNull();
  expect(r.ledgerReconciliation).toBe('unverified');
  expect(r.signals).toContainEqual({code:'api_attempt_without_observed_success_receipt',level:'suspected',count:1});
});

test('no comparable baseline is guidance; only complete same-duration same-source adequate baseline permits spike suspicion',()=>{
  const events=Array.from({length:9},(_,n)=>attempt(String(n),n+1));
  const base={liveCalls:2,durationMs:Date.parse(options.until)-Date.parse(options.from),coverage:'complete' as const,source:options.source,
    from:new Date(Date.parse(options.from)-(Date.parse(options.until)-Date.parse(options.from))).toISOString(),until:options.from,reportVersion:1,temporalCoverage:'placed_events_only'};
  expect(codes(monitorCostEvents(events,{...options,baseline:base}))).not.toContain('live_call_spike_observed');
  expect(codes(monitorCostEvents(events,{...options,baseline:base,thresholds:{minimumBaselineCalls:2}}))).toContain('live_call_spike_observed');
  expect(codes(monitorCostEvents(events,{...options,baseline:{...base,durationMs:1},thresholds:{minimumBaselineCalls:2}}))).not.toContain('live_call_spike_observed');
  expect(codes(monitorCostEvents(events,{...options,baseline:{...base,source:'synthetic'},thresholds:{minimumBaselineCalls:2}}))).not.toContain('live_call_spike_observed');
});

test('no data, stale snapshot and disconnected monitor never claim normal or recovery; last data and check are distinct',()=>{
  const empty=monitorCostEvents([],options);
  expect(empty).toMatchObject({dataState:'no_data_or_loss_unverified',lastDataAt:null,lastCheckAt:now,verdict:'observation_incomplete'});
  const stale=monitorCostEvents([attempt('old')],options);
  expect(stale.verdict).toBe('observation_incomplete');expect(stale.dataState).toBe('stale_snapshot');expect(stale.lastDataAt).not.toBe(stale.lastCheckAt);
  expect(monitorCostEvents([],{...options,source:'disconnected'}).dataState).toBe('disconnected');
});

test('timestamps without evidence are excluded and legacy client ASR length cannot become supplier units',()=>{
  const legacy=attempt('legacy',1,'transcription',1,{telemetryVersion:undefined,providerUsageType:undefined,audioDurationSource:undefined,usage:{audioDurationSec:99}});
  const r=monitorCostEvents([legacy,{...attempt('undated'),startTimestamp:undefined}],options);
  expect(r.liveObservedUnits.audioDurationSec.knownSum).toBeNull();
  expect(codes(r)).toContain('unplaced_event_time');
  expect(r.normalSubmission.liveCalls).toBe(1);
});

test('aggregate JSON and HTML contain no arbitrary event content, identities or provider request IDs and clearly mark demo',()=>{
  const secret='PRIVATE_PAYLOAD_DO_NOT_SAVE';
  const e=attempt(secret,1,'answer_generation',1,{openaiRequestId:secret,promptHash:secret,raw:secret,transcript:secret});
  const r=monitorCostEvents([e],options),serialized=JSON.stringify(r)+renderCostMonitorHtml(r);
  expect(serialized).not.toContain(secret);expect(serialized).not.toContain(key(1));
  const demo=monitorCostEvents(syntheticCostMonitorEvents(now),{...options,source:'synthetic'});
  expect(renderCostMonitorHtml(demo)).toContain('SYNTHETIC / 데모');
  expect(renderCostMonitorHtml(demo)).not.toMatch(/<script|<img|<iframe|url\(/);
  expect(demo.normalSubmission.liveCalls).toBe(7);
});

test('invalid thresholds, ambiguous source and bad window are rejected without environmental or network fallback',()=>{
  expect(()=>costMonitorThresholds({failureRate:2})).toThrow();
  expect(()=>costMonitorThresholds({maxCallsPerStage:2.5})).toThrow();
  expect(()=>costMonitorThresholds({unexpected:1} as any)).toThrow();
  expect(()=>costMonitorThresholds({constructor:1} as any)).toThrow();
  expect(()=>monitorCostEvents([],{...options,source:'live' as any})).toThrow();
  expect(()=>monitorCostEvents([],{...options,until:options.from})).toThrow();
});


test('mock freshness cannot establish live freshness and practice usage does not pollute submission units',()=>{
  const mock=attempt('fresh-mock',1,'answer_generation',1,{upstreamMode:'mock',startTimestamp:'2026-10-11T01:09:00.000Z'});
  const practice=attempt('practice',1,'practice_analysis',1,{usage:{inputTokens:9000,cachedInputTokens:0,cacheWriteTokens:0,outputTokens:100}});
  const r=monitorCostEvents([attempt('submission'),mock,practice],options);
  expect(r.liveObservedUnits.inputTokens.knownSum).toBe(100);expect(r.normalSubmission.liveCalls).toBe(1);
  expect(r.lastDataAt).not.toBe(r.lastLiveDataAt);expect(r.verdict).toBe('observation_incomplete');
});


test('dispatch-start cohort reconciles delayed finishes and receipts outside the initial window without doubling calls',()=>{
  const end=attempt('delayed',1,'answer_generation',1,{latencyMs:40*60_000});
  const cutoff={...options,now:'2026-10-11T01:30:00.000Z',until:'2026-10-11T01:00:00.000Z'};
  const r=monitorCostEvents([...paired(end),{...receipt,eventTimestamp:'2026-10-11T01:21:00.000Z'}],cutoff);
  expect(r.normalSubmission).toMatchObject({liveCalls:1,knownTerminals:1,oldUnreceiptedRequests:0});
  expect(r.lastDataAt).toBe('2026-10-11T01:21:00.000Z');
});


test('overlapping, undated, and temporally unverified baseline reports cannot establish a spike',()=>{
  const events=Array.from({length:9},(_,n)=>attempt(String(n),n+1));
  const base={liveCalls:2,durationMs:Date.parse(options.until)-Date.parse(options.from),coverage:'complete' as const,source:options.source,
    from:new Date(Date.parse(options.from)-(Date.parse(options.until)-Date.parse(options.from))).toISOString(),until:options.from,reportVersion:1,temporalCoverage:'placed_events_only'};
  for(const invalid of [{...base,from:options.from,until:options.until},{...base,from:undefined},{...base,temporalCoverage:'unverified'},{...base,reportVersion:3}]) {
    expect(codes(monitorCostEvents(events,{...options,baseline:invalid,thresholds:{minimumBaselineCalls:2}}))).not.toContain('live_call_spike_observed');
  }
});

test('partial, unknown, invalid and conflicted unit observations remain separate from confirmed currency cost',()=>{
  const partial=attempt('partial',1,'answer_generation',1,{usage:{inputTokens:100}});
  const invalid=attempt('invalid',2,'answer_generation',1,{usage:{inputTokens:100,cachedInputTokens:110,cacheWriteTokens:0,outputTokens:10}});
  const legacy=attempt('legacy',3,'transcription',1,{telemetryVersion:undefined,providerUsageType:undefined,audioDurationSource:undefined,usage:{audioDurationSec:99}});
  const conflicting=attempt('conflicted',4);
  const r=monitorCostEvents([partial,invalid,legacy,conflicting,{...conflicting,outcome:'failure'}],options);
  expect(r.normalSubmission.unitsStates).toEqual({complete_units:0,partial_units:1,unknown_units:1,invalid:1,conflicted_units:1});
  expect(r.normalSubmission.clientDurationOnlyAttempts).toBe(1);expect(r.confirmedCurrencyCost).toBeNull();
});
