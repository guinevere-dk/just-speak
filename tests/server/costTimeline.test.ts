import { monitorCostEvents, CostMonitorOptions } from '../../src/server/costMonitor';
import { estimateAttempt, COST_RATE_SNAPSHOT } from '../../src/server/costPricing';
import { renderCostMonitorHtml } from '../../src/server/costMonitorReport';
const options:CostMonitorOptions={now:'2026-10-11T08:00:00Z',from:'2026-10-11T03:00:00Z',until:'2026-10-11T08:00:00Z',source:'operator_snapshot',coverage:'complete'};
const key='a'.repeat(64);
const e=(id:string,extra:Record<string,any>={})=>({event:'beta_upstream_attempt',telemetryVersion:2,upstreamMode:'live',gatewayRequestId:id,requestKey:key,invocationKey:key,logicalAttemptKey:key,
  retryKind:'initial',operation:'answer_generation',modelId:'gpt-5.6-terra',startTimestamp:'2026-10-11T03:30:00Z',latencyMs:10,outcome:'success',
  usage:{inputTokens:1000,cachedInputTokens:100,cacheWriteTokens:100,outputTokens:100},...extra});
test('official snapshot rates respect date, cache read/write separation and long context',()=>{
  const at=Date.parse(options.from),a={...e('a'),costMeasurement:'complete_units',usageIntegrity:'not_invalid',usage:{inputTokens:1000,uncachedInputTokens:800,cachedInputTokens:100,cacheWriteTokens:100,outputTokens:100}};
  expect(estimateAttempt(a,at).knownUsd).toBeCloseTo(.00307,10);
  expect(estimateAttempt({...a,usage:{inputTokens:300000,uncachedInputTokens:300000,cachedInputTokens:0,cacheWriteTokens:0,outputTokens:100}},at).knownUsd).toBeCloseTo(1.2018,10);
  expect(estimateAttempt(a,Date.parse(COST_RATE_SNAPSHOT.applyFrom)-1).reason).toBe('rate_date_unverified');
  expect(estimateAttempt(a,Date.parse(COST_RATE_SNAPSHOT.applyUntil)).knownUsd).toBeNull();
});
test('deduplication and mode buckets prevent mixed log cost denominators',()=>{
  const a=e('a');const r=monitorCostEvents([{...a,event:'beta_upstream_attempt_started'},a,a,e('mock',{upstreamMode:'mock'}),e('unknown',{upstreamMode:undefined})],options);
  expect(r.timeline.buckets[0]).toMatchObject({liveCalls:1,knownUsd:.00307,completeEstimates:1});expect(r.timeline.knownUsd).toBeCloseTo(.00307);
  expect(r.modeCounts.mock.apiCalls).toBe(1);expect(r.modeCounts.unknown.apiCalls).toBe(1);
});
test('gaps remain null and break cumulative lines; a later point is only the known partial sum',()=>{
  const r=monitorCostEvents([e('a'),e('b',{startTimestamp:'2026-10-11T05:01:00Z'})],options);
  expect(r.timeline.buckets[1]).toMatchObject({state:'no_observation',liveCalls:null,knownUsd:null,cumulativeKnownUsd:null});
  expect(r.timeline.buckets[2].cumulativeKnownUsd).toBeCloseTo(.00614);
  const empty=monitorCostEvents([],{...options,source:'disconnected'});expect(empty.timeline.knownUsd).toBeNull();expect(empty.timeline.buckets.every(b=>b.liveCalls===null)).toBe(true);
});
test('legacy client duration, unknown model and missing units never become zero-cost complete estimates',()=>{
  const r=monitorCostEvents([e('old',{operation:'transcription',modelId:'gpt-transcribe',telemetryVersion:null,usage:{audioDurationSec:60}}),e('model',{modelId:'unknown-model'}),e('usage',{usage:null})],options);
  expect(r.timeline.knownUsd).toBeNull();expect(r.timeline.unpricedAttempts).toBe(3);expect(r.normalSubmission.clientDurationOnlyAttempts).toBe(1);
});
test('partial usage keeps a known partial amount, not an exact full request cost',()=>{
  const r=monitorCostEvents([e('partial',{usage:{inputTokens:1000,cachedInputTokens:null,cacheWriteTokens:null,outputTokens:100}})],options);
  expect(r.timeline.buckets[0]).toMatchObject({knownUsd:.0012,partialEstimates:1,completeEstimates:0});
  expect(r.timeline.buckets[0].cumulativeUnpricedAttempts).toBe(1);
  expect(r.timeline.markers[0].code).toBe('cost_estimate_incomplete');
});
test('dispatch hour retains delayed terminals and conflict cannot supply cost or failure denominators',()=>{
  const a=e('a',{latencyMs:4_000_000}),r=monitorCostEvents([a],options);
  expect(r.timeline.buckets[0].liveCalls).toBe(1);expect(r.timeline.buckets[1].liveCalls).toBeNull();
  const conflict=monitorCostEvents([a,{...a,outcome:'failure'}],options);
  expect(conflict.timeline.knownUsd).toBeNull();expect(conflict.timeline.buckets[0]).toMatchObject({knownTerminals:0,unknownOutcomes:1,failureRate:null});
});
test('retry storm marker is timestamped and does not reveal correlation identities',()=>{
  const r=monitorCostEvents([1,2,3].map(n=>e(String(n),{attemptNumber:n,retryKind:n===1?'initial':'automatic',startTimestamp:`2026-10-11T03:3${n}:00Z`})),options);
  expect(r.timeline.markers).toContainEqual({at:'2026-10-11T03:33:00.000Z',code:'stage_retry_storm_observed',count:3,level:'suspected'});
  expect(r.timeline.buckets[0].retries).toBe(2);expect(JSON.stringify(r)).not.toContain(key);
});
test('hourly failure denominator excludes pending and unknown mode, cost outputs and HTML exclude private data',()=>{
  const list=Array.from({length:20},(_,n)=>e('a'+n,{invocationKey:n.toString(16).padStart(64,'0'),outcome:n<5?'failure':'success'}));
  const pending={...e('pending'),event:'beta_upstream_attempt_started',secret:'private-transcript',openaiRequestId:'private-provider-id'};
  const r=monitorCostEvents([...list,pending,e('unknown',{upstreamMode:'unknown',outcome:'failure'})],options);
  expect(r.timeline.buckets[0]).toMatchObject({liveCalls:21,failures:5,knownTerminals:20,unknownOutcomes:1,failureRate:.25});
  expect(r.timeline.markers.some(m=>m.code==='high_live_terminal_failure_rate')).toBe(true);
  const html=renderCostMonitorHtml(r);expect(html).toContain('<svg');expect(html).toContain('사용량 기반 추정 비용');expect(html).not.toMatch(/<script|<img|private-transcript|private-provider-id|aaaaaaa/);
});
test('unsupported wide windows stay bounded and explicitly unavailable',()=>{
  const r=monitorCostEvents([e('a')],{...options,from:'2026-01-01T00:00:00Z'});
  expect(r.timeline.state).toBe('window_too_wide');expect(r.timeline.buckets).toHaveLength(0);expect(r.timeline.knownUsd).toBeNull();
});


test('unplaced source events disable hourly spike confidence even when operator declared complete',()=>{
  const list=[...Array.from({length:20},(_,n)=>e('prior'+n)),...Array.from({length:70},(_,n)=>e('current'+n,{startTimestamp:'2026-10-11T04:30:00Z'}))];
  const r=monitorCostEvents([...list,e('undated',{startTimestamp:null})],options);
  expect(r.temporalCoverage).toBe('unverified');expect(r.timeline.markers.some(m=>m.code==='live_call_spike_observed')).toBe(false);
});


test('manual invocations and duplicate events do not create storm markers; incomplete links stay unverified',()=>{
  const list=Array.from({length:6},(_,n)=>e('manual'+n,{invocationKey:Math.floor(n/2).toString(16).padStart(64,'0'),operation:n%2?'answer_generation':'transcription',retryKind:n<2?'initial':'manual'}));
  const r=monitorCostEvents([...list,...list],options);
  expect(r.normalSubmission.liveCalls).toBe(6);expect(r.timeline.markers.some(m=>m.code==='stage_retry_storm_observed')).toBe(false);
  const unlinked=monitorCostEvents([1,2,3].map(n=>e('unlinked'+n,{logicalAttemptKey:null})),options);
  expect(unlinked.timeline.markers.some(m=>m.code==='stage_retry_storm_observed')).toBe(false);
  expect(unlinked.signals.some(s=>s.code==='trace_link_unverified')).toBe(true);
});
test('FX is an explicit assumption; missing costs and invalid assumptions stay unavailable',()=>{
  const r=monitorCostEvents([e('priced')],{...options,usdKrw:1400});
  expect(r.timeline.pricing.fx).toMatchObject({usdKrw:1400,source:'operator_assumption_not_market_quote'});
  expect(renderCostMonitorHtml(r)).toContain('약 ₩4.30');
  expect(renderCostMonitorHtml(monitorCostEvents([],{...options,usdKrw:1400}))).toContain('원화 미확인');
  expect(()=>monitorCostEvents([],{...options,usdKrw:NaN})).toThrow();
  expect(estimateAttempt(e('a'),NaN).knownUsd).toBeNull();
});
test('mixed ledger count stays separate from live receipts and has freshness',()=>{
  const r=monitorCostEvents([e('a')],{...options,ledger:{count:2,from:options.from,until:options.until,checkedAt:'2026-10-11T07:00:00Z',modeScope:'mixed_or_unknown'}});
  expect(r.ledgerObservation).toMatchObject({count:2,modeScope:'mixed_or_unknown',stale:true});
  expect(r.liveLedgerReceipts).toBeNull();expect(r.modeCounts.live.observedSuccessReceipts).toBe(0);
  expect(renderCostMonitorHtml(r)).toContain('2건 · mixed_or_unknown');
});
