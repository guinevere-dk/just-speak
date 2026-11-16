"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BetaUpstreamTelemetry = void 0;
const gatewayError_1 = require("../ai/contracts/gatewayError");
const openAiSpendLimitError_1 = require("./openAiSpendLimitError");
const costTelemetry_1 = require("./costTelemetry");
const count = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
const seconds = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const object = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
/** Existing diagnostic sink only. Start+finish share one actual dispatch ID; no content or new storage. */
class BetaUpstreamTelemetry {
    operation;
    gatewayRequestId;
    audioDurationMs;
    log;
    model;
    context;
    started;
    httpStatus = 0;
    openaiRequestId;
    usage = { inputTokens: null, cachedInputTokens: null,
        cacheWriteTokens: null, outputTokens: null,
        reasoningTokens: null, audioDurationSec: null };
    providerAudioDurationSec = null;
    providerModelId = null;
    providerUsageType = null;
    bodyReceived = false;
    success = false;
    errorCode;
    validationFailureStage;
    diagnostic;
    finished = false;
    constructor(operation, gatewayRequestId, audioDurationMs, log = console.log, model, context) {
        this.operation = operation;
        this.gatewayRequestId = gatewayRequestId;
        this.audioDurationMs = audioDurationMs;
        this.log = log;
        this.model = model;
        this.context = context;
    }
    identity() {
        return { operation: this.operation,
            modelId: this.model ?? (this.operation === 'transcription' ? 'gpt-transcribe' : 'gpt-5.6-luna'),
            gatewayRequestId: /^gw_[a-f0-9-]{36}$/.test(this.gatewayRequestId) ? this.gatewayRequestId : undefined,
            ...this.context, upstreamMode: 'live' };
    }
    /** Called after successful quota reservation, immediately before fetch. */
    sent() {
        if (this.started !== undefined)
            return;
        this.started = Date.now();
        // This task instruments normal submission (ASR + generation); keep Recall's existing one-event stream.
        if (this.operation !== 'practice_analysis')
            (0, costTelemetry_1.logCostEvent)(this.log, 'beta_upstream_attempt_started', {
                ...this.identity(), outcome: 'unknown', startTimestamp: new Date(this.started).toISOString()
            });
    }
    response(status, requestId) {
        this.httpStatus = Number.isInteger(status) && status >= 100 && status <= 599 ? status : 0;
        this.openaiRequestId = requestId && /^req_[A-Za-z0-9_-]{1,160}$/.test(requestId) ? requestId : undefined;
    }
    responseBodyReceived() { this.bodyReceived = true; }
    receivedUsage(value) {
        const u = object(value), details = object(u.input_tokens_details ?? u.prompt_tokens_details);
        this.providerUsageType = u.type === 'tokens' || u.type === 'duration' ? u.type : null;
        this.usage = { ...this.usage, inputTokens: count(u.input_tokens ?? u.prompt_tokens),
            cachedInputTokens: count(details.cached_tokens), cacheWriteTokens: count(details.cache_write_tokens),
            outputTokens: count(u.output_tokens ?? u.completion_tokens),
            reasoningTokens: count(object(u.output_tokens_details ?? u.completion_tokens_details).reasoning_tokens),
            audioDurationSec: u.type === 'duration' ? seconds(u.seconds) : null };
    }
    receivedProviderMetadata(value) {
        const data = object(value);
        this.receivedUsage(data.usage);
        this.providerAudioDurationSec = seconds(data.duration);
        const requested = this.model ?? (this.operation === 'transcription' ? 'gpt-transcribe' : 'gpt-5.6-luna');
        // Accept only the requested public model or its dated snapshot; arbitrary provider strings are not log fields.
        this.providerModelId = typeof data.model === 'string' && (data.model === requested
            || data.model.startsWith(requested + '-') && /^\d{4}-\d{2}-\d{2}$/.test(data.model.slice(requested.length + 1))) ? data.model : null;
    }
    validationFailed(stage) {
        if (['http_provider', 'missing_model_content', 'json_parse', 'schema_parse', 'semantic_validation',
            'unsupported_schema_version', 'unexpected_provider_envelope'].includes(String(stage)))
            this.validationFailureStage = String(stage);
    }
    succeeded() { this.success = true; }
    diagnosed(value) { if (this.operation === 'practice_analysis' && !this.diagnostic)
        this.diagnostic = value; }
    failed(error, timedOut) {
        this.errorCode = timedOut ? 'UPSTREAM_TIMEOUT'
            : error instanceof SyntaxError ? 'INVALID_UPSTREAM_OUTPUT'
                : error instanceof gatewayError_1.GatewayError && (error.code === 'INVALID_UPSTREAM_OUTPUT' || (0, openAiSpendLimitError_1.isOpenAiSpendLimitError)(error)) ? error.code : 'UPSTREAM_ERROR';
    }
    finish() {
        if (this.started === undefined || this.finished)
            return;
        this.finished = true;
        const i = this.usage.inputTokens, c = this.usage.cachedInputTokens, w = this.usage.cacheWriteTokens;
        const o = this.usage.outputTokens, r = this.usage.reasoningTokens;
        const invalid = i !== null && ((c !== null && c > i) || (w !== null && w > i)
            || (c !== null && w !== null && c + w > i)) || o !== null && r !== null && r > o;
        const needed = this.operation === 'transcription' ? [this.usage.audioDurationSec]
            : [i, c, w, this.usage.outputTokens];
        const outcome = this.success ? 'success' : this.bodyReceived || this.httpStatus >= 400 ? 'failure' : 'unknown';
        (0, costTelemetry_1.logCostEvent)(this.log, 'beta_upstream_attempt', { ...this.identity(), openaiRequestId: this.openaiRequestId,
            httpStatus: this.httpStatus, startTimestamp: new Date(this.started).toISOString(), latencyMs: Date.now() - this.started,
            outcome, success: this.success, errorCode: this.success ? undefined : this.errorCode,
            validationFailureStage: this.validationFailureStage, diagnostic: this.success ? undefined : this.diagnostic,
            clientAudioDurationSec: this.audioDurationMs === undefined ? null : seconds(this.audioDurationMs / 1000),
            providerAudioDurationSec: this.providerAudioDurationSec,
            providerModelId: this.providerModelId, providerUsageType: this.providerUsageType,
            audioDurationSource: this.usage.audioDurationSec !== null && this.providerUsageType === 'duration' ? 'provider_usage' : 'unknown',
            usageIntegrity: invalid ? 'invalid' : 'not_invalid',
            costMeasurement: invalid ? 'invalid' : needed.every(n => n !== null) ? 'complete_units'
                : needed.some(n => n !== null) ? 'partial_units' : 'unknown_units',
            usage: { ...this.usage, uncachedInputTokens: !invalid && i !== null && c !== null && w !== null ? i - c - w : null } });
    }
}
exports.BetaUpstreamTelemetry = BetaUpstreamTelemetry;
