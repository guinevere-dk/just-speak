/** Explicit server policy; importing this helper never changes an existing ledger. */
export type KstFreeAllowancePolicy = {kind:'kst-calendar-v1';cutoverAtMs:number};
const OFFSET_MS=9*60*60*1000;
const validTime=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<253402268400000;

export function kstFreeAllowancePeriod(nowMs:number){
  if(!validTime(nowMs))throw Error('ALLOWANCE_CLOCK_INVALID');
  const local=new Date(nowMs+OFFSET_MS),year=local.getUTCFullYear(),month=local.getUTCMonth();
  const startsAtMs=Date.UTC(year,month,1)-OFFSET_MS;
  const expiresAtMs=Date.UTC(year,month+1,1)-OFFSET_MS;
  return {periodId:`free:kst:v2:${String(year).padStart(4,'0')}-${String(month+1).padStart(2,'0')}`,startsAtMs,expiresAtMs};
}
export const nextKstMonthStart=(nowMs:number)=>kstFreeAllowancePeriod(nowMs).expiresAtMs;

export function captureKstFreeAllowancePolicy(value:KstFreeAllowancePolicy):Readonly<KstFreeAllowancePolicy>{
  if(!value||Object.keys(value).sort().join(',')!=='cutoverAtMs,kind')throw Error('CREDIT_FREE_POLICY_INVALID');
  const policy={kind:value.kind,cutoverAtMs:value.cutoverAtMs};
  if(policy.kind!=='kst-calendar-v1'||!validTime(policy.cutoverAtMs)||kstFreeAllowancePeriod(policy.cutoverAtMs).startsAtMs!==policy.cutoverAtMs)throw Error('CREDIT_FREE_POLICY_INVALID');
  return Object.freeze(policy);
}
