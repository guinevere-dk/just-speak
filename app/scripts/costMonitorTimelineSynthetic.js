"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.syntheticCostTimelineEvents = syntheticCostTimelineEvents;
const crypto_1 = require("crypto");
/** Deterministic simulated-day demo. All identities and usage are invented. */
function syntheticCostTimelineEvents(now) {
    const events = [];
    const hash = (s) => (0, crypto_1.createHash)('sha256').update('synthetic:' + s).digest('hex');
    const start = Math.floor(Date.parse(now) / 3_600_000) * 3_600_000 - 9 * 3_600_000;
    const add = (hour, id, op, n = 1, extra = {}) => {
        const at = new Date(start + hour * 3_600_000 + 15 * 60_000 + n * 100).toISOString();
        const a = { event: 'beta_upstream_attempt', telemetryVersion: 2, upstreamMode: 'live', gatewayRequestId: 'synthetic:' + id + ':' + op + ':' + n,
            requestKey: hash(id), invocationKey: hash(id + ':invocation'), logicalAttemptKey: hash(id + ':' + op + ':' + n), attemptNumber: n, retryKind: n === 1 ? 'initial' : 'automatic',
            operation: op, modelId: op === 'transcription' ? 'gpt-transcribe' : 'gpt-5.6-terra', startTimestamp: at, latencyMs: 300, outcome: 'success',
            audioDurationSource: 'provider_usage', providerUsageType: op === 'transcription' ? 'duration' : 'tokens',
            usage: op === 'transcription' ? { audioDurationSec: 18 } : { inputTokens: 1400, cachedInputTokens: 200, cacheWriteTokens: 0, outputTokens: 450 }, ...extra };
        events.push({ ...a, event: 'beta_upstream_attempt_started' }, a);
        return a;
    };
    for (const [h, count] of [[0, 12], [1, 14], [3, 10], [4, 22], [5, 20], [6, 65], [7, 14], [8, 8]])
        for (let n = 0; n < count; n++) {
            const id = h + ':' + n;
            add(h, id, 'transcription');
            const a = add(h, id, 'answer_generation', 1, h === 4 && n < 12 ? { outcome: 'failure', usage: null } : h === 3 && n < 4 ? { modelId: 'unverified-synthetic-model' } : {});
            if (!(h === 4 && n < 12))
                events.push({ event: 'beta_success_receipt', telemetryVersion: 2, upstreamMode: 'live', requestKey: hash(id), eventTimestamp: a.startTimestamp });
        }
    for (let n = 1; n <= 3; n++)
        add(7, 'retry-storm', 'answer_generation', n, { outcome: 'failure' });
    add(3, 'old-duration', 'transcription', 1, { telemetryVersion: null, audioDurationSource: null, providerUsageType: null });
    add(8, 'mock', 'answer_generation', 1, { upstreamMode: 'mock' });
    add(8, 'unknown', 'answer_generation', 1, { upstreamMode: 'unknown' });
    events.push({ ...events[1] });
    return events.reverse();
}
