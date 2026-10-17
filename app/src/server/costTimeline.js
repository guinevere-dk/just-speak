"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildCostTimeline = buildCostTimeline;
const costPricing_1 = require("./costPricing");
const HOUR = 3_600_000;
const date = (n) => new Date(n).toISOString();
const time = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null;
/** Receives the existing mode-safe deduplicated live cohort; IDs remain in memory only. */
function buildCostTimeline(attempts, events, options, thresholds) {
    const from = Date.parse(options.from), until = Date.parse(options.until), now = Date.parse(options.now);
    const bucketCount = Math.ceil((until - Math.floor(from / HOUR) * HOUR) / HOUR);
    const buckets = [], markers = [], unpricedReasons = {};
    const pricing = { ...costPricing_1.COST_RATE_SNAPSHOT, label: '사용량 기반 추정 비용', currency: 'USD', invoiceReconciled: false, fx: options.usdKrw === undefined ? null : { usdKrw: options.usdKrw, source: 'operator_assumption_not_market_quote', appliedAt: options.now } };
    if (bucketCount > 744)
        return { pricing, state: 'window_too_wide', buckets, markers, knownUsd: null, unpricedReasons, unplacedAttempts: attempts.length, unpricedAttempts: attempts.length };
    for (let s = Math.floor(from / HOUR) * HOUR; s < until; s += HOUR)
        buckets.push({ from: date(Math.max(s, from)), until: date(Math.min(s + HOUR, until)), state: 'no_observation',
            liveCalls: null, failures: null, retries: null, retryUnknown: null, unknownOutcomes: null, knownTerminals: null, failureRate: null,
            asrKnownUsd: null, generationKnownUsd: null, knownUsd: null, cumulativeKnownUsd: null, cumulativeUnpricedAttempts: 0, completeEstimates: 0, partialEstimates: 0, unpricedAttempts: 0 });
    const placements = attempts.map(a => {
        const ts = [...new Set(events.filter(e => e.gatewayRequestId === a.gatewayRequestId).map(e => time(e.startTimestamp)).filter((t) => t !== null))];
        // Conflicting start times cannot be assigned to one hour with confidence.
        const t = ts.length === 1 ? ts[0] : ts.length === 0 ? time(a.startTimestamp) : null;
        return { a, t: t !== null && t >= from && t < until && t <= now ? t : null };
    });
    let unplacedAttempts = 0, knownUsd = null, cumulative = null, unpricedAttempts = 0;
    for (const { a, t } of placements) {
        if (t === null) {
            unplacedAttempts++;
            unpricedAttempts++;
            unpricedReasons.unplaced_time = (unpricedReasons.unplaced_time ?? 0) + 1;
            continue;
        }
        const b = buckets.find(b => t >= Date.parse(b.from) && t < Date.parse(b.until));
        if (b.state === 'no_observation') {
            b.state = 'observed';
            b.liveCalls = 0;
            b.failures = 0;
            b.retries = 0;
            b.retryUnknown = 0;
            b.unknownOutcomes = 0;
            b.knownTerminals = 0;
        }
        b.liveCalls++;
        const terminal = !a.missingFinish && !a.eventConflict && ['success', 'failure'].includes(a.outcome);
        if (terminal) {
            b.knownTerminals++;
            if (a.outcome === 'failure')
                b.failures++;
        }
        else
            b.unknownOutcomes++;
        if (!a.eventConflict && ['automatic', 'manual'].includes(a.retryKind))
            b.retries++;
        else if (a.eventConflict || !['initial', 'automatic', 'manual'].includes(a.retryKind))
            b.retryUnknown++;
        const price = (0, costPricing_1.estimateAttempt)(a, t);
        if (price.knownUsd !== null) {
            b.knownUsd = (b.knownUsd ?? 0) + price.knownUsd;
            knownUsd = (knownUsd ?? 0) + price.knownUsd;
            const name = a.operation === 'transcription' ? 'asrKnownUsd' : 'generationKnownUsd';
            b[name] = (b[name] ?? 0) + price.knownUsd;
            if (price.state === 'estimated_complete')
                b.completeEstimates++;
            else {
                b.partialEstimates++;
                unpricedReasons.partial_provider_units = (unpricedReasons.partial_provider_units ?? 0) + 1;
            }
        }
        else {
            b.unpricedAttempts++;
            unpricedAttempts++;
            unpricedReasons[price.reason] = (unpricedReasons[price.reason] ?? 0) + 1;
        }
    }
    const mark = (at, code, count = 1, level = 'suspected') => markers.push({ at: date(at), code, count, level });
    const groups = new Map();
    for (const p of placements)
        if (p.t !== null && !p.a.eventConflict && /^[a-f0-9]{64}$/.test(p.a.requestKey) && /^[a-f0-9]{64}$/.test(p.a.invocationKey) && /^[a-f0-9]{64}$/.test(p.a.logicalAttemptKey)) {
            const k = JSON.stringify([p.a.requestKey, p.a.invocationKey, p.a.operation]);
            const g = groups.get(k) ?? [];
            g.push(p);
            groups.set(k, g);
        }
    for (const g of groups.values())
        if (g.length > thresholds.maxCallsPerStage) {
            const ordered = g.sort((x, y) => x.t - y.t);
            mark(ordered[thresholds.maxCallsPerStage].t, 'stage_retry_storm_observed', g.length);
        }
    let cumulativeUnpriced = unplacedAttempts;
    for (let i = 0; i < buckets.length; i++) {
        const b = buckets[i];
        if (b.knownUsd !== null)
            cumulative = (cumulative ?? 0) + b.knownUsd;
        cumulativeUnpriced += b.unpricedAttempts + b.partialEstimates;
        b.cumulativeUnpricedAttempts = cumulativeUnpriced;
        // A gap is not a zero-cost or normal hour. The next known point remains an observed partial sum.
        b.cumulativeKnownUsd = b.state === 'observed' && b.knownUsd !== null ? cumulative : null;
        b.failureRate = b.knownTerminals ? b.failures / b.knownTerminals : null;
        if (b.knownTerminals >= thresholds.minimumKnownTerminals && b.failureRate >= thresholds.failureRate)
            mark(Date.parse(b.from), 'high_live_terminal_failure_rate', b.failures);
        if (b.unpricedAttempts + b.partialEstimates)
            mark(Date.parse(b.from), 'cost_estimate_incomplete', b.unpricedAttempts + b.partialEstimates, 'info');
        const prior = buckets[i - 1];
        if (prior && options.coverage === 'complete' && options.source !== 'disconnected' && unplacedAttempts === 0
            && Date.parse(b.until) - Date.parse(b.from) === HOUR && Date.parse(prior.until) - Date.parse(prior.from) === HOUR
            && prior.liveCalls !== null && prior.liveCalls >= thresholds.minimumBaselineCalls && b.liveCalls !== null && b.liveCalls / prior.liveCalls >= thresholds.spikeRatio)
            mark(Date.parse(b.from), 'live_call_spike_observed', b.liveCalls);
    }
    return { pricing, state: options.source === 'disconnected' ? 'disconnected' : attempts.length ? 'observed_partial_sum' : 'no_live_observation',
        unpricedReasons, buckets, markers: markers.sort((a, b) => a.at.localeCompare(b.at)), knownUsd, unplacedAttempts, unpricedAttempts };
}
