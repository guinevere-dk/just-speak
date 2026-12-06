"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminOperationsError = exports.ADMIN_BUDGET_DEFAULTS = exports.ADMIN_BUDGET_TRIAL = exports.ADMIN_AI_CONTROL = exports.ADMIN_BUDGET_POLICY = exports.ADMIN_MONITOR_STATUS_V2 = exports.ADMIN_MONITOR_STATUS = exports.ADMIN_MONITOR_ACCESS = void 0;
exports.captureAdminDiskObservation = captureAdminDiskObservation;
exports.captureAdminBudgetSnapshot = captureAdminBudgetSnapshot;
exports.captureAdminMonitorV2 = captureAdminMonitorV2;
exports.captureAdminBudgetChange = captureAdminBudgetChange;
exports.captureAdminMonitor = captureAdminMonitor;
exports.ADMIN_MONITOR_ACCESS = '/api/v1/account/operations/access';
exports.ADMIN_MONITOR_STATUS = '/api/v1/account/operations/status';
exports.ADMIN_MONITOR_STATUS_V2 = exports.ADMIN_MONITOR_STATUS + '?version=2';
exports.ADMIN_BUDGET_POLICY = '/api/v1/account/operations/budget-policy';
exports.ADMIN_AI_CONTROL = '/api/v1/account/operations/ai-control';
exports.ADMIN_BUDGET_TRIAL = '/api/v1/account/operations/budget-trial';
exports.ADMIN_BUDGET_DEFAULTS = { freeMonthlyBudgetKrw: 200000, safetyBufferBps: 2500 };
class AdminOperationsError extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
    }
}
exports.AdminOperationsError = AdminOperationsError;
const integer = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const nullableInteger = (v) => v === null || integer(v);
const record = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const invalid = () => { throw Error('OPERATIONS_RESPONSE_INVALID'); };
const pickNumbers = (value, names) => {
    if (!record(value))
        return invalid();
    const out = {};
    for (const name of names) {
        const n = value[name];
        if (!nullableInteger(n))
            return invalid();
        out[name] = n;
    }
    return out;
};
/** Reject inconsistent metrics instead of turning an unknown value into zero. */
function captureAdminDiskObservation(value, fresh) {
    if (!record(value))
        return invalid();
    const capacity = value.diskCapacityGb, used = value.diskUsedGb, alert = value.diskAlert;
    if (!nullableInteger(capacity) || !(used === null || typeof used === 'number' && Number.isFinite(used) && used >= 0 && used <= Number.MAX_SAFE_INTEGER)
        || !['disk_90_percent', 'none', 'unknown'].includes(String(alert)) || used !== null && (capacity === null || capacity <= 0 || used > capacity)
        || !fresh && (capacity !== null || used !== null || alert !== 'unknown')
        || used === null && alert !== 'unknown' || used !== null && alert !== (used / capacity >= 0.9 ? 'disk_90_percent' : 'none'))
        return invalid();
    return { diskCapacityGb: capacity, diskUsedGb: used, diskAlert: alert };
}
function captureAdminBudgetSnapshot(value, generatedAtMs) {
    const v = value;
    if (!v || !integer(v.observedAtMs) || v.observedAtMs > generatedAtMs || !integer(v.periodStartMs) || !integer(v.periodEndMs) || v.periodStartMs > v.observedAtMs || v.periodEndMs <= v.periodStartMs || !v.policy || !integer(v.policy.revision) || !integer(v.policy.freeMonthlyBudgetKrw) || v.policy.freeMonthlyBudgetKrw > 1e9 || !integer(v.policy.safetyBufferBps) || v.policy.safetyBufferBps > 10000)
        return invalid();
    if (Object.hasOwn(v.policy, 'totalMonthlyBudgetKrw') && (!integer(v.policy.totalMonthlyBudgetKrw) || v.policy.totalMonthlyBudgetKrw < 1 || v.policy.totalMonthlyBudgetKrw > 1e9 || v.policy.freeMonthlyBudgetKrw > v.policy.totalMonthlyBudgetKrw))
        return invalid();
    let automation;
    if (Object.hasOwn(v, 'automation')) {
        const a = v.automation, amounts = pickNumbers(a, ['monthlyMaximumMicros', 'requiredMicros', 'shortfallMicros']);
        if (!a || !['idle', 'syncing', 'uncertain'].includes(a.syncState) || v.policy.totalMonthlyBudgetKrw === undefined)
            return invalid();
        const trial = pickNumbers(a.trial, ['budgetMicros', 'remainingMicros', 'expiresAtMs', 'projectedMicros']);
        if (!a.trial || !['inactive', 'active', 'expired', 'stopped'].includes(a.trial.state)
            || trial.remainingMicros !== null && trial.budgetMicros !== null && trial.remainingMicros > trial.budgetMicros
            || trial.projectedMicros !== null && trial.remainingMicros !== null && trial.projectedMicros > trial.remainingMicros
            || a.trial.state === 'active' && (trial.expiresAtMs === null || trial.expiresAtMs <= v.observedAtMs)
            || a.trial.state === 'inactive' && trial.expiresAtMs !== null
            || a.trial.state === 'expired' && (trial.expiresAtMs === null || trial.expiresAtMs > v.observedAtMs)
            || a.trial.state !== 'active' && (trial.remainingMicros !== null && trial.remainingMicros !== 0 || trial.projectedMicros !== null && trial.projectedMicros !== 0)
            || amounts.monthlyMaximumMicros !== null && amounts.requiredMicros !== null && amounts.shortfallMicros !== null
                && amounts.shortfallMicros !== Math.max(0, amounts.requiredMicros - amounts.monthlyMaximumMicros))
            return invalid();
        automation = { ...amounts, syncState: a.syncState, trial: { ...trial, state: a.trial.state } };
    }
    const limits = pickNumbers(v.limits, ['expectedRevenueMicros', 'freeBudgetMicros', 'infrastructureMicros', 'safetyReserveMicros', 'effectiveLimitMicros', 'appliedServerLimitMicros', 'appliedProjectLimitMicros', 'serverAppliedAtMs', 'projectAppliedAtMs']);
    if (!['applied', 'pending', 'unavailable', 'failed'].includes(v.limits.projectStatus) || [limits.serverAppliedAtMs, limits.projectAppliedAtMs].some(n => n !== null && n > generatedAtMs))
        return invalid();
    const usage = pickNumbers(v.usage, ['asrAttempts', 'generationAttempts']), free = pickNumbers(v.usage.free, ['used', 'remaining', 'reserved']), paid = pickNumbers(v.usage.paid, ['used', 'remaining', 'reserved']);
    const sourceBalances = {};
    for (const source of ['paidReal', 'paidTest', 'paidUnknown'])
        if (Object.hasOwn(v.usage, source)) {
            const balance = pickNumbers(v.usage[source], ['used', 'remaining', 'reserved']);
            if (balance.remaining !== null && balance.reserved !== null && balance.reserved > balance.remaining)
                return invalid();
            sourceBalances[source] = balance;
        }
    const costs = pickNumbers(v.costs, ['estimatedMicros', 'reservedMicros', 'paidLiabilityMicros', 'fxKrwPerUsdMicros']);
    if (costs.fxKrwPerUsdMicros === 0)
        return invalid();
    if (Object.hasOwn(v.costs, 'testPurchaseProjectedMicros')) {
        if (!nullableInteger(v.costs.testPurchaseProjectedMicros))
            return invalid();
        costs.testPurchaseProjectedMicros = v.costs.testPurchaseProjectedMicros;
    }
    let provider;
    if (Object.hasOwn(v, 'provider')) {
        const amounts = pickNumbers(v.provider, ['observedAtMs', 'thresholdMicros']);
        if (!v.provider || !['inactive', 'enforcing', 'unknown'].includes(v.provider.enforcement) || amounts.observedAtMs !== null && amounts.observedAtMs > generatedAtMs
            || amounts.observedAtMs === null && (amounts.thresholdMicros !== null || v.provider.enforcement !== 'unknown')
            || v.provider.enforcement !== 'unknown' && amounts.thresholdMicros === null)
            return invalid();
        provider = { ...amounts, enforcement: v.provider.enforcement };
    }
    const infrastructure = pickNumbers(v.infrastructure, ['monthlyEstimateMicros', 'observedAtMs', 'expiresAtMs']);
    if (!['fresh', 'stale', 'unavailable'].includes(v.infrastructure.status) || infrastructure.observedAtMs !== null && infrastructure.observedAtMs > generatedAtMs || v.infrastructure.status === 'fresh' && (infrastructure.monthlyEstimateMicros === null || infrastructure.observedAtMs === null || infrastructure.expiresAtMs === null || infrastructure.expiresAtMs <= generatedAtMs))
        return invalid();
    const disk = ['diskCapacityGb', 'diskUsedGb', 'diskAlert'].some(key => Object.hasOwn(v.infrastructure, key)) ? captureAdminDiskObservation(v.infrastructure, v.infrastructure.status === 'fresh') : undefined;
    let capacity;
    if (Object.hasOwn(v, 'capacity') && v.capacity !== undefined) {
        if (!record(v.capacity))
            return invalid();
        const c = v.capacity;
        if (![c.freeDailyUsed, c.freeDailyLimit, c.globalDailyUsed, c.globalDailyLimit, c.globalConcurrencyLimit, c.accountRequestsPerMinute].every(integer)
            || c.freeDailyLimit < 1 || c.globalDailyLimit < 1 || c.globalConcurrencyLimit < 1 || c.accountRequestsPerMinute < 1)
            return invalid();
        capacity = { freeDailyUsed: c.freeDailyUsed, freeDailyLimit: c.freeDailyLimit, globalDailyUsed: c.globalDailyUsed, globalDailyLimit: c.globalDailyLimit, globalConcurrencyLimit: c.globalConcurrencyLimit, accountRequestsPerMinute: c.accountRequestsPerMinute };
    }
    if (!v.control || !['running', 'stopped', 'held', 'unavailable'].includes(v.control.state) || !['none', 'manual_stop', 'budget_exhausted', 'provider_unavailable', 'infrastructure_stale', 'reconciliation_required', 'not_configured', 'policy_pending'].includes(v.control.reason) || !nullableInteger(v.control.changedAtMs) || v.control.changedAtMs !== null && v.control.changedAtMs > generatedAtMs || !Array.isArray(v.alerts) || v.alerts.length > 20)
        return invalid();
    const alerts = v.alerts.map(a => { if (!a || !['budget_80_percent', 'budget_100_percent', 'ai_stopped', 'provider_sync_failed', 'infrastructure_stale', 'policy_changed', 'reconciliation_required'].includes(a.code) || !['pending', 'sent', 'failed'].includes(a.delivery) || !integer(a.occurredAtMs) || a.occurredAtMs > generatedAtMs)
        return invalid(); return { code: a.code, delivery: a.delivery, occurredAtMs: a.occurredAtMs }; });
    return { policy: { revision: v.policy.revision, freeMonthlyBudgetKrw: v.policy.freeMonthlyBudgetKrw, safetyBufferBps: v.policy.safetyBufferBps, ...(v.policy.totalMonthlyBudgetKrw !== undefined ? { totalMonthlyBudgetKrw: v.policy.totalMonthlyBudgetKrw } : {}) }, periodStartMs: v.periodStartMs, periodEndMs: v.periodEndMs, observedAtMs: v.observedAtMs, limits: { ...limits, projectStatus: v.limits.projectStatus }, usage: { ...usage, free, paid, ...sourceBalances }, costs, ...(provider ? { provider } : {}), ...(automation ? { automation } : {}), ...(capacity ? { capacity } : {}), infrastructure: { ...infrastructure, ...disk, status: v.infrastructure.status }, control: { state: v.control.state, reason: v.control.reason, changedAtMs: v.control.changedAtMs }, alerts };
}
function captureAdminMonitorV2(value) {
    const v = value;
    if (v?.version !== 2)
        return invalid();
    const base = captureAdminMonitor({ ...v, version: 1 });
    return { ...base, version: 2, budget: captureAdminBudgetSnapshot(v.budget, base.generatedAtMs) };
}
function captureAdminBudgetChange(value, kind) {
    if (!record(value) || !integer(value.expectedRevision) || typeof value.changeId !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(value.changeId))
        throw Error('OPERATIONS_REQUEST_INVALID');
    const common = { expectedRevision: value.expectedRevision, changeId: value.changeId };
    if (kind === 'policy') {
        if (Object.keys(value).sort().join(',') !== 'changeId,expectedRevision,freeMonthlyBudgetKrw,safetyBufferBps,totalMonthlyBudgetKrw' || !integer(value.totalMonthlyBudgetKrw) || value.totalMonthlyBudgetKrw < 1 || value.totalMonthlyBudgetKrw > 1e9 || !integer(value.freeMonthlyBudgetKrw) || value.freeMonthlyBudgetKrw > value.totalMonthlyBudgetKrw || !integer(value.safetyBufferBps) || value.safetyBufferBps > 10000)
            throw Error('OPERATIONS_REQUEST_INVALID');
        return { ...common, freeMonthlyBudgetKrw: value.freeMonthlyBudgetKrw, safetyBufferBps: value.safetyBufferBps, totalMonthlyBudgetKrw: value.totalMonthlyBudgetKrw };
    }
    if (kind === 'trial') {
        if (value.action === 'start' && Object.keys(value).sort().join(',') === 'action,budgetKrw,changeId,durationMinutes,expectedRevision'
            && integer(value.budgetKrw) && value.budgetKrw >= 1 && value.budgetKrw <= 1e9 && integer(value.durationMinutes) && value.durationMinutes >= 1 && value.durationMinutes <= 60)
            return { ...common, action: 'start', budgetKrw: value.budgetKrw, durationMinutes: value.durationMinutes };
        if (value.action === 'stop' && Object.keys(value).sort().join(',') === 'action,changeId,expectedRevision')
            return { ...common, action: 'stop' };
        throw Error('OPERATIONS_REQUEST_INVALID');
    }
    if (Object.keys(value).sort().join(',') !== 'action,changeId,expectedRevision' || !['stop', 'resume'].includes(String(value.action)))
        throw Error('OPERATIONS_REQUEST_INVALID');
    return { ...common, action: value.action };
}
/** Project only the numeric read model; no credentials, identities or provider bodies reach UI state. */
function captureAdminMonitor(value) {
    const v = value, n = (x) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
    const date = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && new Date(x + 'T00:00:00Z').toISOString().slice(0, 10) === x;
    const c = v?.costs;
    if (v?.version !== 1 || !n(v.generatedAtMs) || !n(v.collectionStartedAtMs) || v.collectionStartedAtMs > v.generatedAtMs || (v.operationsUpdatedAtMs !== null && !n(v.operationsUpdatedAtMs)) || typeof v.operationsDegraded !== 'boolean' || !Array.isArray(v.days) || v.days.length > 32 || !c || !['unconfigured', 'available', 'stale', 'unavailable'].includes(c.status) || c.currency !== 'usd' || !n(c.periodStartMs) || !n(c.periodEndMs) || c.periodStartMs > c.periodEndMs || c.periodEndMs > v.generatedAtMs || !(c.syncedAtMs === null || n(c.syncedAtMs) && c.syncedAtMs <= v.generatedAtMs) || !(c.total === null || typeof c.total === 'number' && Number.isFinite(c.total) && Math.abs(c.total) <= 1e6) || !Array.isArray(c.days) || c.days.length > 32)
        throw Error('OPERATIONS_RESPONSE_INVALID');
    if ((c.status === 'available' || c.status === 'stale') !== (c.total !== null && c.syncedAtMs !== null) || c.total === null && c.days.length)
        throw Error('OPERATIONS_RESPONSE_INVALID');
    const days = v.days.map(d => { if (!date(d.dateUtc) || ![d.calls, d.success, d.failure, d.unknown, d.retries, d.latencyMs].every(n) || d.success + d.failure + d.unknown !== d.calls || d.retries > d.calls)
        throw Error('OPERATIONS_RESPONSE_INVALID'); return { dateUtc: d.dateUtc, calls: d.calls, success: d.success, failure: d.failure, unknown: d.unknown, retries: d.retries, latencyMs: d.latencyMs }; });
    const costsDays = c.days.map(d => { if (!date(d.dateUtc) || typeof d.amount !== 'number' || !Number.isFinite(d.amount) || Math.abs(d.amount) > 1e6)
        throw Error('OPERATIONS_RESPONSE_INVALID'); return { dateUtc: d.dateUtc, amount: d.amount }; });
    if (new Set(days.map(d => d.dateUtc)).size !== days.length || new Set(costsDays.map(d => d.dateUtc)).size !== costsDays.length)
        throw Error('OPERATIONS_RESPONSE_INVALID');
    return { version: 1, generatedAtMs: v.generatedAtMs, collectionStartedAtMs: v.collectionStartedAtMs, operationsUpdatedAtMs: v.operationsUpdatedAtMs, operationsDegraded: v.operationsDegraded, days, costs: { status: c.status, currency: 'usd', periodStartMs: c.periodStartMs, periodEndMs: c.periodEndMs, syncedAtMs: c.syncedAtMs, total: c.total, days: costsDays } };
}
