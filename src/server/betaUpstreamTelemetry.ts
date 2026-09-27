import { GatewayError } from '../ai/contracts/gatewayError';
import type { BetaOperation } from './betaStore';
import type { PracticeDiagnostic } from './practiceAnalysisDiagnostics';

const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;

/** One allowlisted log for each dispatched beta upstream attempt; never logs content. */
export class BetaUpstreamTelemetry {
  private started?: number;
  private httpStatus = 0;
  private openaiRequestId?: string;
  private usage?: { inputTokens?: number; cachedInputTokens?: number; outputTokens?: number };
  private success = false;
  private errorCode?: string;
  private diagnostic?: PracticeDiagnostic;
  private finished = false;
  constructor(
    private readonly operation: BetaOperation,
    private readonly gatewayRequestId: string,
    private readonly audioDurationMs?: number,
    private readonly log: (entry: string) => void = console.log,
    private readonly model?: string,
  ) {}
  /** Called after successful quota reservation, immediately before fetch. */
  sent() { this.started = Date.now(); }
  response(status: number, requestId?: string) {
    this.httpStatus = Number.isInteger(status) && status >= 100 && status <= 599 ? status : 0;
    this.openaiRequestId = requestId && /^req_[A-Za-z0-9_-]{1,160}$/.test(requestId) ? requestId : undefined;
  }
  receivedUsage(value: unknown) {
    if (!value || typeof value !== 'object') return;
    const u = value as Record<string, unknown>;
    const details = u.input_tokens_details as Record<string, unknown> | undefined;
    this.usage = {
      inputTokens: count(u.input_tokens ?? u.prompt_tokens),
      cachedInputTokens: count(details?.cached_tokens),
      outputTokens: count(u.output_tokens ?? u.completion_tokens),
    };
  }
  succeeded() { this.success = true; }
  diagnosed(value: PracticeDiagnostic) { if (this.operation === 'practice_analysis' && !this.diagnostic) this.diagnostic = value; }
  failed(error: unknown, timedOut: boolean) {
    this.errorCode = timedOut ? 'UPSTREAM_TIMEOUT'
      : error instanceof SyntaxError ? 'INVALID_UPSTREAM_OUTPUT'
      : error instanceof GatewayError && error.code === 'INVALID_UPSTREAM_OUTPUT' ? error.code : 'UPSTREAM_ERROR';
  }
  finish() {
    if (this.started === undefined || this.finished) return;
    this.finished = true;
    const duration = count(this.audioDurationMs);
    try {
      this.log(JSON.stringify({
        event: 'beta_upstream_attempt', operation: this.operation,
        modelId: this.model ?? (this.operation === 'transcription' ? 'gpt-transcribe' : 'gpt-5.6-luna'),
        gatewayRequestId: /^gw_[a-f0-9-]{36}$/.test(this.gatewayRequestId) ? this.gatewayRequestId : undefined,
        openaiRequestId: this.openaiRequestId, httpStatus: this.httpStatus,
        startTimestamp: new Date(this.started).toISOString(), latencyMs: Date.now() - this.started,
        success: this.success, errorCode: this.success ? undefined : this.errorCode,
        diagnostic: this.success ? undefined : this.diagnostic,
        usage: this.operation === 'transcription'
          ? { audioDurationSec: duration === undefined ? undefined : duration / 1000 } : this.usage,
      }));
    } catch { /* Diagnostic output cannot change request/quota behavior. */ }
  }
}
