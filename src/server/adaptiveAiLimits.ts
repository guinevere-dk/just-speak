import {GatewayError} from '../ai/contracts/gatewayError';

/** Identity and plan are supplied by authenticated account/allowance authority,
 * never by HTTP bodies or installation count. This does not grant credits. */
export interface AccountDispatchIdentity {accountId:string;plan:'free'|'paid'}
export interface AccountAttemptBudget extends AccountDispatchIdentity {
  activePaidAccounts:number;freeDailyAttempts:number;paidDailyAttempts:number;
  accountDailyStageAttempts:number;accountRequestsPerMinute:number;
}
export const ADAPTIVE_AI_LIMITS={freeDailyAttempts:200,paidAttemptsPerAccount:132,freeStageAttempts:6,paidStageAttempts:66,accountRequestsPerMinute:12} as const;
/** 33 feedbacks x ASR/final x two attempt headroom per paid account.
 * Monthly credits and every paid dispatch still require fresh Play evidence. */
export function accountAttemptBudget(identity:AccountDispatchIdentity,activePaidAccounts:number):AccountAttemptBudget {
  if(!identity||!/^[A-Za-z0-9_:-]{1,160}$/.test(identity.accountId)||!['free','paid'].includes(identity.plan)
    ||!Number.isSafeInteger(activePaidAccounts)||activePaidAccounts<0
    ||activePaidAccounts>Math.floor((Number.MAX_SAFE_INTEGER-48)/132)
    ||identity.plan==='paid'&&activePaidAccounts===0)throw new GatewayError('SERVICE_NOT_READY');
  return {...identity,activePaidAccounts,freeDailyAttempts:ADAPTIVE_AI_LIMITS.freeDailyAttempts,
    paidDailyAttempts:activePaidAccounts*ADAPTIVE_AI_LIMITS.paidAttemptsPerAccount,
    accountDailyStageAttempts:identity.plan==='paid'?ADAPTIVE_AI_LIMITS.paidStageAttempts:ADAPTIVE_AI_LIMITS.freeStageAttempts,
    accountRequestsPerMinute:ADAPTIVE_AI_LIMITS.accountRequestsPerMinute};
}
