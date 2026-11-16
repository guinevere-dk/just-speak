"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.nextKstMonthStart = void 0;
exports.kstFreeAllowancePeriod = kstFreeAllowancePeriod;
exports.captureKstFreeAllowancePolicy = captureKstFreeAllowancePolicy;
const OFFSET_MS = 9 * 60 * 60 * 1000;
const validTime = (n) => Number.isSafeInteger(n) && n >= 0 && n < 253402268400000;
function kstFreeAllowancePeriod(nowMs) {
    if (!validTime(nowMs))
        throw Error('ALLOWANCE_CLOCK_INVALID');
    const local = new Date(nowMs + OFFSET_MS), year = local.getUTCFullYear(), month = local.getUTCMonth();
    const startsAtMs = Date.UTC(year, month, 1) - OFFSET_MS;
    const expiresAtMs = Date.UTC(year, month + 1, 1) - OFFSET_MS;
    return { periodId: `free:kst:v2:${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}`, startsAtMs, expiresAtMs };
}
const nextKstMonthStart = (nowMs) => kstFreeAllowancePeriod(nowMs).expiresAtMs;
exports.nextKstMonthStart = nextKstMonthStart;
function captureKstFreeAllowancePolicy(value) {
    if (!value || Object.keys(value).sort().join(',') !== 'cutoverAtMs,kind')
        throw Error('CREDIT_FREE_POLICY_INVALID');
    const policy = { kind: value.kind, cutoverAtMs: value.cutoverAtMs };
    if (policy.kind !== 'kst-calendar-v1' || !validTime(policy.cutoverAtMs) || kstFreeAllowancePeriod(policy.cutoverAtMs).startsAtMs !== policy.cutoverAtMs)
        throw Error('CREDIT_FREE_POLICY_INVALID');
    return Object.freeze(policy);
}
