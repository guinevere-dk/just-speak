import { createHash } from 'crypto';
/** Only artificial identifiers and numeric usage; never a recording, transcript or runtime DB. */
export function syntheticCostMonitorEvents(now: string): Record<string, any>[] {
  const at = new Date(Date.parse(now) - 20 * 60_000).toISOString();
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const events: Record<string, any>[] = [];
  const add = (request: string, invocation: string, operation: string, n: number, mode: string, outcome = 'success') => {
    const e = { telemetryVersion: 2, upstreamMode: mode, requestKey: hash(request), invocationKey: hash(invocation),
      logicalAttemptKey: hash(`${invocation}:${operation}:${n}`), attemptNumber:n,retryKind:n === 1 ? 'initial' : 'automatic',
      operation, gatewayRequestId:`synthetic-${events.length}`, startTimestamp:at,latencyMs:100,outcome,httpStatus:200,
      providerUsageType:operation === 'transcription' ? 'duration' : 'tokens',audioDurationSource:'provider_usage',
      usage: operation === 'transcription' ? {audioDurationSec:8} : {inputTokens:100,cachedInputTokens:0,cacheWriteTokens:0,outputTokens:20} };
    events.push({...e,event:'beta_upstream_attempt_started'}, {...e,event:'beta_upstream_attempt'});
  };
  for (const invocation of ['normal','manual-retry']) for (const op of ['transcription','answer_generation']) add('same-submission',invocation,op,1,'live');
  events.push({event:'beta_success_receipt',upstreamMode:'live',requestKey:hash('same-submission'),eventTimestamp:at});
  for(let n=1;n<=3;n++) add('suspected-retry','storm','answer_generation',n,'live','failure');
  add('mock-request','mock','transcription',1,'mock');
  add('unknown-request','unknown','answer_generation',1,'unknown');
  // Replay and reverse transport order; these must not increase unique calls.
  events.push({...events[1]}); return events.reverse();
}
