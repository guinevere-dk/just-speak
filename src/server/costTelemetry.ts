import { createHash } from 'crypto';
import { parseCostTrace } from '../ai/contracts/costTrace';
import type { BetaOperation } from './betaStore';

export interface CostContext {
  requestKey: string | null;
  invocationKey: string | null;
  retryOfInvocationKey: string | null;
  logicalAttemptKey: string | null;
  retryOfLogicalAttemptKey: string | null;
  attemptNumber: number | null;
  retryKind: 'initial' | 'automatic' | 'manual' | null;
  promptHash: string | null;
  promptRevision: string | null;
}
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
/** Namespace the existing submission identity by authenticated owner; do not log either raw value. */
export const costRequestKey = (owner: string, submission: unknown): string | null =>
  typeof submission === 'string' && /^[A-Za-z0-9_:-]{1,128}$/.test(submission)
    ? digest(`${owner}\0${submission}`) : null;
export function costContext(owner: string, submission: unknown, trace: unknown, operation: BetaOperation,
  promptHash: string | null = null, promptRevision: string | null = null): CostContext {
  const requestKey = costRequestKey(owner, submission), t = parseCostTrace(trace);
  const invocationKey = requestKey && t ? digest(`${requestKey}\0${t.invocationId}`) : null;
  const logical = (n: number) => invocationKey ? digest(`${invocationKey}\0${operation}\0${n}`) : null;
  return { requestKey, invocationKey,
    retryOfInvocationKey: requestKey && t?.retryOfInvocationId ? digest(`${requestKey}\0${t.retryOfInvocationId}`) : null,
    logicalAttemptKey: t ? logical(t.attemptNumber) : null,
    retryOfLogicalAttemptKey: t?.retryKind === 'automatic' ? logical(t.attemptNumber - 1) : null,
    attemptNumber: t?.attemptNumber ?? null, retryKind: t?.retryKind ?? null, promptHash, promptRevision };
}
export const COST_TELEMETRY_VERSION = 2;
export function logCostEvent(log: (line: string) => void, event: string, fields: Record<string, unknown>) {
  try { log(JSON.stringify({ event, eventTimestamp: new Date().toISOString(), ...fields, telemetryVersion: COST_TELEMETRY_VERSION })); } catch { /* Never change product behavior for diagnostics. */ }
}

const usageFields = ['inputTokens', 'cachedInputTokens', 'cacheWriteTokens', 'outputTokens',
  'reasoningTokens', 'audioDurationSec', 'uncachedInputTokens'] as const;
const modes = ['live', 'mock', 'unknown'] as const;
type UpstreamMode = typeof modes[number];
const modeOf = (value: unknown): UpstreamMode => value === 'live' || value === 'mock' ? value : 'unknown';
const identityFields = ['requestKey', 'invocationKey', 'retryOfInvocationKey', 'logicalAttemptKey',
  'retryOfLogicalAttemptKey', 'attemptNumber', 'retryKind', 'operation', 'modelId', 'promptHash', 'promptRevision',
  'upstreamMode', 'telemetryVersion'] as const;
const same = (values: unknown[]) => new Set(values.map(v => JSON.stringify(v))).size <= 1;
const numeric = (n: unknown, field: string): number | null => typeof n === 'number' && n >= 0
  && (field === 'audioDurationSec' ? Number.isFinite(n) : Number.isSafeInteger(n)) ? n : null;

/** Project only numeric/operational fields; never propagate arbitrary payload fields to the summary. */
function project(e: Record<string, any>) {
  const result: Record<string, any> = { event:e.event, gatewayRequestId:e.gatewayRequestId };
  for (const field of identityFields) result[field] = e[field] ?? null;
  result.upstreamMode = modeOf(e.upstreamMode);
  result.telemetryVersion = Number.isSafeInteger(e.telemetryVersion) && e.telemetryVersion > 0 ? e.telemetryVersion : null;
  for (const field of ['openaiRequestId', 'httpStatus', 'startTimestamp', 'latencyMs', 'validationFailureStage',
    'clientAudioDurationSec', 'providerAudioDurationSec', 'providerModelId', 'providerUsageType', 'errorCode']) result[field] = e[field] ?? null;
  const started = e.event === 'beta_upstream_attempt_started';
  const duration = started ? null : numeric(e.usage?.audioDurationSec, 'audioDurationSec');
  const providerDuration = duration !== null && result.telemetryVersion === COST_TELEMETRY_VERSION
    && e.audioDurationSource === 'provider_usage' && e.providerUsageType === 'duration';
  // The pre-version ASR shape stored client duration under usage.audioDurationSec.
  // Unversioned newer shapes and unsupported versions remain unknown, even with provider-looking fields.
  const legacyClientDuration = !started && e.operation === 'transcription' && duration !== null
    && e.telemetryVersion == null && e.audioDurationSource == null
    && e.providerUsageType == null && e.clientAudioDurationSec == null;
  result.audioDurationSource = providerDuration ? 'provider_usage' : legacyClientDuration ? 'legacy_client' : 'unknown';
  if (legacyClientDuration) result.clientAudioDurationSec = duration;
  result.outcome = started ? 'unknown'
    : ['success', 'failure', 'unknown'].includes(e.outcome) ? e.outcome : 'unknown';
  result.usage = Object.fromEntries(usageFields.map(field => [field,
    started ? null : field === 'audioDurationSec' ? providerDuration ? duration : null : numeric(e.usage?.[field],field)]));
  const {inputTokens:i,cachedInputTokens:c,cacheWriteTokens:w,outputTokens:o,reasoningTokens:r} = result.usage;
  const invalid = e.usageIntegrity === 'invalid' || i !== null && (c !== null && c > i || w !== null && w > i
    || c !== null && w !== null && c+w > i) || o !== null && r !== null && r > o;
  result.usage.uncachedInputTokens = !invalid && i !== null && c !== null && w !== null ? i-c-w : null;
  result.usageIntegrity = invalid ? 'invalid' : 'not_invalid';
  const needed = result.operation === 'transcription' ? [result.usage.audioDurationSec] : [i,c,w,o];
  result.costMeasurement = invalid ? 'invalid' : needed.every(n => n !== null) ? 'complete_units'
    : needed.some(n => n !== null) ? 'partial_units' : 'unknown_units';
  return result;
}

/** Offline projection only. Counts are observed events, never authoritative ledger debits or invoices. */
export function summarizeCostEvents(events: readonly Record<string, any>[]) {
  const groups = new Map<string, { starts: Record<string, any>[]; ends: Map<string, Record<string, any>> }>();
  // Mode is part of receipt identity; never infer a missing mode from another event for the request.
  const receiptKey = (mode: UpstreamMode, request: string | null) => JSON.stringify([mode,request]);
  const receipts = new Map<string, {upstreamMode:UpstreamMode;requestKey:string}>();
  type Row = {apiCalls:number;observedSuccessReceipts:number;succeeded:number;failed:number;unknown:number;conflicted:number;
    usage:Record<string,{knownSum:number|null;knownAttempts:number;missingAttempts:number}>};
  const emptyRow = (): Row => ({apiCalls:0,observedSuccessReceipts:0,succeeded:0,failed:0,unknown:0,conflicted:0,usage:{}});
  const byMode = Object.fromEntries(modes.map(mode => [mode,{...emptyRow(),
    unidentifiedAttemptEvents:0,unattributedReceiptEvents:0}])) as Record<UpstreamMode,Row & {
      unidentifiedAttemptEvents:number;unattributedReceiptEvents:number}>;
  let unidentifiedAttemptEvents = 0, unattributedReceiptEvents = 0;
  for (const e of events) {
    const mode = modeOf(e.upstreamMode);
    if (e.event === 'beta_success_receipt') {
      if (typeof e.requestKey === 'string') receipts.set(receiptKey(mode,e.requestKey),{upstreamMode:mode,requestKey:e.requestKey});
      else { unattributedReceiptEvents++; byMode[mode].unattributedReceiptEvents++; }
    }
    if (!['beta_upstream_attempt_started', 'beta_upstream_attempt'].includes(e.event)) continue;
    if (typeof e.gatewayRequestId !== 'string' || !e.gatewayRequestId) {
      unidentifiedAttemptEvents++; byMode[mode].unidentifiedAttemptEvents++; continue;
    }
    const group = groups.get(e.gatewayRequestId) ?? {starts:[] as Record<string, any>[],ends:new Map<string, Record<string, any>>()};
    groups.set(e.gatewayRequestId,group);
    const entry = project(e);
    if (e.event === 'beta_upstream_attempt_started') group.starts.push(entry);
    // Canonical field order makes identical terminals idempotent regardless of JSON key order.
    else group.ends.set(JSON.stringify(entry),entry);
  }
  const attempts: (Record<string, any> & {eventConflict:boolean})[] = [...groups].sort(([a],[b]) => a.localeCompare(b)).map(([id,g]) => {
    const ends = [...g.ends.values()], records = [...g.starts,...ends];
    const conflicts: string[] = [];
    for (const field of identityFields) {
      const known = records.map(r => r[field]).filter(v => v !== null);
      if (!same(known)) conflicts.push(field);
    }
    if (ends.length > 1) for (const field of Object.keys(ends[0])) {
      if (!same(ends.map(e => e[field])) && !conflicts.includes(field)) conflicts.push(field);
    }
    const entry = {...(ends[0] ?? g.starts.slice().sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))[0])};
    for (const field of identityFields) {
      const known = records.map(r => r[field]).filter(v => v !== null);
      entry[field] = same(known) ? known[0] ?? null : null;
    }
    if (conflicts.length) {
      // No last-write winner; retain distinct allowlisted observations for reconciliation.
      entry.conflictingTerminals=ends.sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
      for (const field of conflicts) if (field !== 'usage') entry[field]=null;
      entry.outcome='unknown';entry.costMeasurement='conflicted_units';entry.usageIntegrity='conflicted';
      entry.usage=Object.fromEntries(usageFields.map(field => [field,null]));
    }
    return {...entry,upstreamMode:modeOf(entry.upstreamMode),gatewayRequestId:id,eventConflict:conflicts.length>0,conflictFields:conflicts.sort(),
      terminalRecordCount:ends.length,missingStart:g.starts.length===0,missingFinish:ends.length===0};
  });
  const byRequest = new Map<string,{upstreamMode:UpstreamMode;requestKey:string|null} & Row>();
  const row = (mode:UpstreamMode, key:string|null) => {
    const id = receiptKey(mode,key);
    if (!byRequest.has(id)) byRequest.set(id,{upstreamMode:mode,requestKey:key,...emptyRow(),observedSuccessReceipts:receipts.has(id)?1:0});
    return byRequest.get(id)!;
  };
  for (const receipt of receipts.values()) {
    row(receipt.upstreamMode,receipt.requestKey);
    byMode[receipt.upstreamMode].observedSuccessReceipts++;
  }
  const addAttempt = (r:Row, a:Record<string, any>) => {
    r.apiCalls++;
    if (a.eventConflict) r.conflicted++;
    if (a.outcome === 'success') r.succeeded++; else if (a.outcome === 'failure') r.failed++; else r.unknown++;
    for (const field of usageFields) {
      const item=r.usage[field]??={knownSum:null,knownAttempts:0,missingAttempts:0};
      const n=numeric(a.usage[field],field);
      if (n !== null) {item.knownSum=(item.knownSum??0)+n;item.knownAttempts++;} else item.missingAttempts++;
    }
  };
  for (const a of attempts) {
    const mode = modeOf(a.upstreamMode);
    addAttempt(row(mode,a.requestKey),a);
    addAttempt(byMode[mode],a);
  }
  // Top-level counts are all-mode diagnostics only. Cost denominators and units must use one byMode bucket.
  return {apiCalls:attempts.length,observedSuccessReceipts:receipts.size,byMode,
    conflictedAttempts:attempts.filter(a => a.eventConflict).length,unidentifiedAttemptEvents,unattributedReceiptEvents,attempts,
    requests:[...byRequest.values()].sort((a,b) => a.upstreamMode.localeCompare(b.upstreamMode)
      || (a.requestKey??'').localeCompare(b.requestKey??''))};
}
