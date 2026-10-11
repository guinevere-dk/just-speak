import { summarizeCostEvents } from './costTelemetry';
import { buildCostTimeline } from './costTimeline';

export interface CostMonitorThresholds {
  maxCallsPerStage: number; maxCallsPerInvocation: number;
  failureRate: number; minimumKnownTerminals: number;
  missingUsageRate: number; minimumUsageAttempts: number;
  receiptGraceMs: number; staleAfterMs: number;
  spikeRatio: number; minimumBaselineCalls: number;
}
/** Provisional observation thresholds; never used for product limits or automatic blocking. */
export const DEFAULT_COST_MONITOR_THRESHOLDS: CostMonitorThresholds = {
  maxCallsPerStage: 2, maxCallsPerInvocation: 4, failureRate: 0.25,
  minimumKnownTerminals: 20, missingUsageRate: 0.25, minimumUsageAttempts: 5,
  receiptGraceMs: 15 * 60_000, staleAfterMs: 15 * 60_000,
  spikeRatio: 3, minimumBaselineCalls: 20,
};
export interface CostMonitorOptions {
  now: string; from: string; until: string;
  source: 'synthetic' | 'operator_snapshot' | 'disconnected';
  /** Operator evidence only; a snapshot never proves a continuously connected monitor. */
  coverage: 'complete' | 'partial' | 'unknown';
  /** Optional operator assumption, never a market quote or settled KRW bill. */
  usdKrw?: number;
  thresholds?: Partial<CostMonitorThresholds>;
  baseline?: { liveCalls: number; durationMs: number; coverage: 'complete' | 'partial' | 'unknown'; source: string;
    from?: string; until?: string; temporalCoverage?: string; reportVersion?: number };
  /** Aggregate quota ledger only. It is not a supplier invoice and does not match individual attempts. */
  ledger?: { count: number; from: string; until: string; checkedAt: string; modeScope: 'live' | 'mixed_or_unknown' };
}
type Signal = { code: string; level: 'info' | 'suspected'; count: number };
const timestamp = (value: unknown): number | null => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(value)) return null;
  const n = Date.parse(value); return Number.isFinite(n) ? n : null;
};
const validCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const stage = (v: unknown) => v === 'transcription' || v === 'answer_generation' ? v : null;
const linked = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);

export function costMonitorThresholds(overrides: Partial<CostMonitorThresholds> = {}): CostMonitorThresholds {
  const result = { ...DEFAULT_COST_MONITOR_THRESHOLDS };
  for (const name of Object.keys(overrides)) {
    if (!Object.prototype.hasOwnProperty.call(result, name)) throw new Error('Unknown monitor threshold');
    const value = overrides[name as keyof CostMonitorThresholds];
    const rate = name === 'failureRate' || name === 'missingUsageRate';
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || rate && value > 1
      || !rate && name !== 'spikeRatio' && !Number.isSafeInteger(value)) throw new Error('Invalid monitor threshold');
    result[name as keyof CostMonitorThresholds] = value;
  }
  return result;
}

/** Pure, bounded offline observer. The returned report never contains event bodies, identities or provider IDs. */
export function monitorCostEvents(events: readonly Record<string, any>[], options: CostMonitorOptions) {
  const now = timestamp(options.now), from = timestamp(options.from), until = timestamp(options.until);
  if (now === null || from === null || until === null || from >= until || until > now
    || !['synthetic', 'operator_snapshot', 'disconnected'].includes(options.source)
    || !['complete', 'partial', 'unknown'].includes(options.coverage)
    || options.usdKrw !== undefined && (!Number.isFinite(options.usdKrw) || options.usdKrw <= 0)) throw new Error('Invalid monitor window/source');
  const thresholds = costMonitorThresholds(options.thresholds);
  const signals: Signal[] = [];
  const signal = (code: string, count = 1, level: Signal['level'] = 'info') => { if (count) signals.push({ code, count, level }); };
  const operational = events.filter(e => e && typeof e === 'object' && !Array.isArray(e)
    && ['beta_upstream_attempt_started', 'beta_upstream_attempt', 'beta_success_receipt'].includes(e.event));
  const times = new Map<Record<string, any>, number | null>();
  for (const e of operational) {
    const start = timestamp(e.startTimestamp);
    const latency = typeof e.latencyMs === 'number' && Number.isFinite(e.latencyMs) && e.latencyMs >= 0 ? e.latencyMs : null;
    const time = e.event === 'beta_upstream_attempt' && start !== null && latency !== null ? start + latency
      : timestamp(e.eventTimestamp) ?? start;
    times.set(e, time !== null && time <= now ? time : null);
  }
  // Dispatch-start cohort. Visible delayed finishes reconcile the same dispatch, never create another call.
  // Receipt observations for the cohort can arrive later; neither count is an invoice-period denominator.
  const cohortTime = (e: Record<string, any>) => timestamp(e.startTimestamp) ?? times.get(e) ?? null;
  const selectedIds = new Set(operational.filter(e => e.event !== 'beta_success_receipt'
    && typeof e.gatewayRequestId === 'string' && e.gatewayRequestId
    && cohortTime(e) !== null && cohortTime(e)! >= from && cohortTime(e)! < until).map(e => e.gatewayRequestId));
  const selectedRequests = new Set(operational.filter(e => selectedIds.has(e.gatewayRequestId) && linked(e.requestKey)).map(e => e.requestKey));
  const inWindow = operational.filter(e => e.event === 'beta_success_receipt'
    ? times.get(e) !== null && (selectedRequests.has(e.requestKey) || times.get(e)! >= from && times.get(e)! < until)
    : selectedIds.has(e.gatewayRequestId) && times.get(e) !== null);
  const unplaced = operational.filter(e => times.get(e) === null).length;
  const summary = summarizeCostEvents(inWindow);
  const submissionSummary = summarizeCostEvents(inWindow.filter(e => e.event === 'beta_success_receipt' || stage(e.operation)));
  const temporalCoverage = unplaced ? 'unverified' : 'placed_events_only';
  const live = summary.attempts.filter(a => a.upstreamMode === 'live' && stage(a.operation));
  const excludedOperations = summary.byMode.live.apiCalls - live.length;
  const terminal = live.filter(a => !a.missingFinish && !a.eventConflict && ['success', 'failure'].includes(a.outcome));
  const failed = terminal.filter(a => a.outcome === 'failure').length;
  const measured = live.filter(a => !a.missingFinish && !a.eventConflict);
  const incompleteUsage = measured.filter(a => a.costMeasurement !== 'complete_units').length;
  const failureRate = terminal.length ? failed / terminal.length : null;
  const missingUsageRate = measured.length ? incompleteUsage / measured.length : null;
  const usableLinks = live.filter(a => !a.eventConflict && linked(a.requestKey) && linked(a.invocationKey) && linked(a.logicalAttemptKey));
  const invocations = new Map<string, typeof usableLinks>();
  for (const a of usableLinks) {
    const id = JSON.stringify([a.requestKey, a.invocationKey]);
    const group = invocations.get(id) ?? []; group.push(a); invocations.set(id, group);
  }
  let excessiveInvocations = 0, excessiveStages = 0, repeatedLogicalTransports = 0;
  for (const group of invocations.values()) {
    if (group.length > thresholds.maxCallsPerInvocation) excessiveInvocations++;
    for (const operation of ['transcription', 'answer_generation']) {
      if (group.filter(a => a.operation === operation).length > thresholds.maxCallsPerStage) excessiveStages++;
    }
    const logical = new Map<string, number>();
    for (const a of group) logical.set(a.logicalAttemptKey, (logical.get(a.logicalAttemptKey) ?? 0) + 1);
    repeatedLogicalTransports += [...logical.values()].filter(n => n > 1).length;
  }
  // Client-supplied trace is correlation evidence, never proof of a policy violation.
  signal('invocation_call_limit_observed', excessiveInvocations, 'suspected');
  signal('stage_retry_storm_observed', excessiveStages, 'suspected');
  signal('repeated_logical_transport_observed', repeatedLogicalTransports, 'suspected');
  signal('trace_link_unverified', live.length - usableLinks.length);
  signal('missing_start', live.filter(a => a.missingStart).length);
  signal('missing_terminal', live.filter(a => a.missingFinish).length);
  signal('conflicting_terminal_or_identity', summary.conflictedAttempts);
  signal('unplaced_event_time', unplaced);
  signal('unidentified_attempt', summary.unidentifiedAttemptEvents);
  signal('unattributed_receipt', summary.unattributedReceiptEvents);
  signal('out_of_scope_live_operation', excludedOperations);
  if (terminal.length >= thresholds.minimumKnownTerminals && failureRate! >= thresholds.failureRate) signal('high_live_terminal_failure_rate', failed, 'suspected');
  else if (terminal.length < thresholds.minimumKnownTerminals) signal('failure_rate_sample_insufficient');
  if (measured.length >= thresholds.minimumUsageAttempts && missingUsageRate! >= thresholds.missingUsageRate) signal('missing_provider_usage', incompleteUsage, 'suspected');
  else signal('incomplete_provider_usage_observed', incompleteUsage);
  // Missing log receipts cannot establish missing ledger debits or supplier charges.
  let oldUnreceiptedRequests = 0;
  for (const request of summary.requests.filter(r => r.upstreamMode === 'live' && r.requestKey && !r.observedSuccessReceipts)) {
    const group = live.filter(a => a.requestKey === request.requestKey);
    const groupTimes = inWindow.filter(e => e.requestKey === request.requestKey && e.upstreamMode === 'live')
      .map(e => times.get(e)).filter((n): n is number => typeof n === 'number');
    if (group.length && groupTimes.length && now - Math.max(...groupTimes) >= thresholds.receiptGraceMs) oldUnreceiptedRequests++;
  }
  signal('api_attempt_without_observed_success_receipt', oldUnreceiptedRequests,
    options.coverage === 'complete' && options.source !== 'disconnected' ? 'suspected' : 'info');
  const unitsStates = Object.fromEntries(['complete_units','partial_units','unknown_units','invalid','conflicted_units']
    .map(state => [state,live.filter(a => a.costMeasurement === state).length]));
  const clientDurationOnlyAttempts = live.filter(a => a.operation === 'transcription' && a.usage.audioDurationSec === null
    && typeof a.clientAudioDurationSec === 'number' && Number.isFinite(a.clientAudioDurationSec) && a.clientAudioDurationSec >= 0).length;
  const baseline = options.baseline;
  const baselineFrom = timestamp(baseline?.from), baselineUntil = timestamp(baseline?.until);
  const comparableBaseline = baseline && validCount(baseline.liveCalls) && baseline.liveCalls >= thresholds.minimumBaselineCalls
    && baseline.durationMs === until - from && baseline.coverage === 'complete' && options.coverage === 'complete'
    && baseline.source === options.source && options.source !== 'disconnected' && unplaced === 0
    && baseline.reportVersion === 1 && baseline.temporalCoverage === 'placed_events_only'
    && baselineFrom !== null && baselineUntil !== null && baselineUntil <= from
    && baselineUntil - baselineFrom === until - from;
  const spikeRatio = comparableBaseline ? live.length / baseline!.liveCalls : null;
  if (spikeRatio !== null && spikeRatio >= thresholds.spikeRatio) signal('live_call_spike_observed', live.length, 'suspected');
  else if (!comparableBaseline) signal('spike_baseline_unavailable');
  const dataTimes = inWindow.map(e => times.get(e)).filter((n): n is number => typeof n === 'number');
  const lastData = dataTimes.length ? Math.max(...dataTimes) : null;
  const liveDataTimes = inWindow.filter(e => e.upstreamMode === 'live' && stage(e.operation))
    .map(e => times.get(e)).filter((n): n is number => typeof n === 'number');
  const lastLiveData = liveDataTimes.length ? Math.max(...liveDataTimes) : null;
  const dataState = options.source === 'disconnected' ? 'disconnected' : options.source === 'synthetic' ? 'synthetic'
    : lastData === null ? 'no_data_or_loss_unverified' : now - lastData > thresholds.staleAfterMs ? 'stale_snapshot' : 'recent_snapshot';
  if (dataState === 'disconnected' || dataState === 'no_data_or_loss_unverified' || dataState === 'stale_snapshot') signal(dataState);
  if (options.coverage !== 'complete') signal('log_coverage_unverified');
  const ledger = options.ledger;
  const ledgerUsable = ledger && validCount(ledger.count) && ledger.from === options.from && ledger.until === options.until
    && timestamp(ledger.checkedAt) !== null && timestamp(ledger.checkedAt)! <= now && ledger.modeScope === 'live';
  if (!ledgerUsable) signal('live_ledger_scope_unverified');
  // Explicit aggregate projection: no pseudonymous identifiers escape into saved reports.
  const modeCounts = Object.fromEntries(['live', 'mock', 'unknown'].map(mode => {
    const row = summary.byMode[mode as keyof typeof summary.byMode];
    return [mode, { apiCalls: row.apiCalls, observedSuccessReceipts: row.observedSuccessReceipts,
      knownTerminalSuccess: row.succeeded, knownTerminalFailure: row.failed, unknownOutcome: row.unknown, conflicts: row.conflicted }];
  }));
  return {
    reportVersion: 1, source: options.source, coverage: options.coverage, temporalCoverage, dataState,
    lastCheckAt: new Date(now).toISOString(), lastDataAt: lastData === null ? null : new Date(lastData).toISOString(),
    lastLiveDataAt: lastLiveData === null ? null : new Date(lastLiveData).toISOString(),
    window: { from: new Date(from).toISOString(), until: new Date(until).toISOString(), durationMs: until - from },
    thresholds, modeCounts,
    timeline: buildCostTimeline(live, inWindow, {...options, coverage: unplaced ? 'unknown' : options.coverage}, thresholds),
    normalSubmission: { liveCalls: live.length, knownTerminals: terminal.length, failures: failed, failureRate,
      unknownOutcomes: live.length - terminal.length, completedUnitAttempts: measured.length - incompleteUsage,
      incompleteUnitAttempts: incompleteUsage, missingUsageRate, linkedInvocations: invocations.size,
      oldUnreceiptedRequests, spikeRatio, unitsStates, clientDurationOnlyAttempts },
    liveObservedUnits: submissionSummary.byMode.live.usage,
    ledgerObservation: ledger && validCount(ledger.count) && ledger.from === options.from && ledger.until === options.until
      && timestamp(ledger.checkedAt) !== null && timestamp(ledger.checkedAt)! <= now
      && ['live','mixed_or_unknown'].includes(ledger.modeScope)
      ? {count:ledger.count, modeScope:ledger.modeScope, checkedAt:ledger.checkedAt,
        stale:now - timestamp(ledger.checkedAt)! > thresholds.staleAfterMs} : null,
    liveLedgerReceipts: ledgerUsable ? ledger!.count : null,
    ledgerReconciliation: ledgerUsable ? 'aggregate_only_no_attempt_match' : 'unverified',
    confirmedCurrencyCost: null, supplierInvoiceStatus: 'unavailable',
    verdict: options.source === 'disconnected' || options.coverage !== 'complete' || unplaced > 0
      || lastLiveData === null || now - lastLiveData > thresholds.staleAfterMs
      ? 'observation_incomplete' : signals.some(s => s.level === 'suspected') ? 'review_observed_suspicions' : 'no_flags_in_snapshot',
    signals, automaticAction: 'none',
  };
}

export type CostMonitorReport = ReturnType<typeof monitorCostEvents>;
