"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCostInvocationId = void 0;
exports.parseCostTrace = parseCostTrace;
const createCostInvocationId = () => 'cost_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 11);
exports.createCostInvocationId = createCostInvocationId;
/** Ignore invalid optional diagnostics without changing an otherwise valid submission. */
function parseCostTrace(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return;
    const v = value;
    if (typeof v.invocationId !== 'string' || !/^cost_[a-z0-9_]{8,96}$/.test(v.invocationId))
        return;
    if (v.attemptNumber !== 1 && v.attemptNumber !== 2)
        return;
    if (v.attemptNumber === 2 ? v.retryKind !== 'automatic' : v.retryKind !== 'initial' && v.retryKind !== 'manual')
        return;
    const parent = typeof v.retryOfInvocationId === 'string' && /^cost_[a-z0-9_]{8,96}$/.test(v.retryOfInvocationId)
        && v.retryOfInvocationId !== v.invocationId ? v.retryOfInvocationId : undefined;
    return { invocationId: v.invocationId, attemptNumber: v.attemptNumber, retryKind: v.retryKind,
        ...(parent ? { retryOfInvocationId: parent } : {}) };
}
