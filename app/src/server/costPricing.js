"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.COST_RATE_SNAPSHOT = void 0;
exports.estimateAttempt = estimateAttempt;
/** Public standard-price snapshot; estimation only, never invoice reconciliation. */
exports.COST_RATE_SNAPSHOT = {
    verifiedAt: '2026-10-11T02:03:19.000Z',
    applyFrom: '2026-10-11T02:03:19.000Z',
    applyUntil: '2026-10-12T02:03:19.000Z',
    officialEffectiveFrom: null,
    assumption: 'public_standard_price_no_contract_tier_region_or_tax_reconciliation',
    rates: [
        { model: 'gpt-transcribe', perMinuteUsd: 0.0045, inputPerMillionUsd: null, cachedPerMillionUsd: null, writePerMillionUsd: null, outputPerMillionUsd: null,
            source: 'https://developers.openai.com/api/docs/models/gpt-transcribe' },
        { model: 'gpt-5.6-terra', perMinuteUsd: null, inputPerMillionUsd: 2, cachedPerMillionUsd: 0.2, writePerMillionUsd: 2.5, outputPerMillionUsd: 12,
            source: 'https://developers.openai.com/api/docs/models/gpt-5.6-terra' },
        { model: 'gpt-5.6-luna', perMinuteUsd: null, inputPerMillionUsd: 0.2, cachedPerMillionUsd: 0.02, writePerMillionUsd: 0.25, outputPerMillionUsd: 1.2,
            source: 'https://developers.openai.com/api/docs/models/gpt-5.6-luna' },
    ],
};
const count = (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
function estimateAttempt(a, startMs) {
    const none = (reason) => ({ knownUsd: null, state: 'unpriced', reason });
    if (!Number.isFinite(startMs))
        return none('rate_date_unverified');
    if (a.eventConflict || a.usageIntegrity === 'invalid' || a.missingFinish)
        return none('usage_unavailable_or_conflicted');
    if (startMs < Date.parse(exports.COST_RATE_SNAPSHOT.applyFrom) || startMs >= Date.parse(exports.COST_RATE_SNAPSHOT.applyUntil))
        return none('rate_date_unverified');
    const model = a.providerModelId ?? a.modelId;
    const rate = exports.COST_RATE_SNAPSHOT.rates.find(r => r.model === model);
    if (!rate)
        return none('model_price_unverified');
    if (a.operation === 'transcription') {
        const sec = a.usage?.audioDurationSec;
        if (rate.perMinuteUsd === null || a.audioDurationSource !== 'provider_usage' || typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0)
            return none('provider_duration_unavailable');
        return { knownUsd: sec / 60 * rate.perMinuteUsd, state: 'estimated_complete', reason: 'standard_rate_assumption' };
    }
    if (a.operation !== 'answer_generation' || rate.inputPerMillionUsd === null)
        return none('operation_price_unverified');
    const u = a.usage ?? {};
    // Missing total input also leaves context pricing (>272K) unknown: do not guess a multiplier.
    if (!count(u.inputTokens))
        return none('input_or_context_usage_unavailable');
    const long = u.inputTokens > 272_000, inputScale = long ? 2 : 1, outputScale = long ? 1.5 : 1;
    const parts = [];
    if (count(u.uncachedInputTokens))
        parts.push(u.uncachedInputTokens * rate.inputPerMillionUsd * inputScale / 1e6);
    if (count(u.cachedInputTokens))
        parts.push(u.cachedInputTokens * rate.cachedPerMillionUsd * inputScale / 1e6);
    if (count(u.cacheWriteTokens))
        parts.push(u.cacheWriteTokens * rate.writePerMillionUsd * inputScale / 1e6);
    if (count(u.outputTokens))
        parts.push(u.outputTokens * rate.outputPerMillionUsd * outputScale / 1e6);
    if (!parts.length)
        return none('provider_token_usage_unavailable');
    return { knownUsd: parts.reduce((x, y) => x + y, 0), state: a.costMeasurement === 'complete_units' ? 'estimated_complete' : 'known_partial', reason: 'standard_rate_assumption' };
}
