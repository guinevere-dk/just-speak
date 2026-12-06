"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ADAPTIVE_AI_LIMITS = void 0;
exports.accountAttemptBudget = accountAttemptBudget;
const gatewayError_1 = require("../ai/contracts/gatewayError");
exports.ADAPTIVE_AI_LIMITS = { freeDailyAttempts: 200, paidAttemptsPerAccount: 132, freeStageAttempts: 6, paidStageAttempts: 66, accountRequestsPerMinute: 12 };
/** 33 feedbacks x ASR/final x two attempt headroom per paid account.
 * Monthly credits and every paid dispatch still require fresh Play evidence. */
function accountAttemptBudget(identity, activePaidAccounts) {
    if (!identity || !/^[A-Za-z0-9_:-]{1,160}$/.test(identity.accountId) || !['free', 'paid'].includes(identity.plan)
        || !Number.isSafeInteger(activePaidAccounts) || activePaidAccounts < 0
        || activePaidAccounts > Math.floor((Number.MAX_SAFE_INTEGER - 48) / 132)
        || identity.plan === 'paid' && activePaidAccounts === 0)
        throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
    return { ...identity, activePaidAccounts, freeDailyAttempts: exports.ADAPTIVE_AI_LIMITS.freeDailyAttempts,
        paidDailyAttempts: activePaidAccounts * exports.ADAPTIVE_AI_LIMITS.paidAttemptsPerAccount,
        accountDailyStageAttempts: identity.plan === 'paid' ? exports.ADAPTIVE_AI_LIMITS.paidStageAttempts : exports.ADAPTIVE_AI_LIMITS.freeStageAttempts,
        accountRequestsPerMinute: exports.ADAPTIVE_AI_LIMITS.accountRequestsPerMinute };
}
