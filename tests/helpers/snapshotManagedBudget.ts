import {join} from 'path';
import type {ProviderCosts} from '../../src/config/adminMonitor';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {ManagedAiBudget,ManagedPolicy,ManagedTariff,BudgetLiability} from '../../src/server/accounts/managedAiBudget';
/** Synthetic inputs only, deliberately no provider transport or environment. */
export function openSnapshotManagedBudget(root:string,now:()=>number){
 const tariff:ManagedTariff={validFromMs:now()-86400000,validUntilMs:now()+400*86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000};
 const policy:ManagedPolicy={totalMonthlyBudgetKrw:1000,freeMonthlyBudgetKrw:500,safetyBufferBps:2500,dailyLimitMicros:100000,maxConcurrent:4};
 const liability=():BudgetLiability=>({asOfMs:now(),accounts:2,freeAvailable:3,freeReserved:0,paidAvailable:4,paidReserved:0,paidRealAvailable:2,paidRealReserved:0,paidTestAvailable:2,paidTestReserved:0,paidUnknownAvailable:0,paidUnknownReserved:0,refundDebt:0,nextRenewalAtMs:nextKstMonthStart(now())});
 const costs=():ProviderCosts=>({status:'available',currency:'usd',total:0,periodStartMs:Date.parse(new Date(now()).toISOString().slice(0,7)+'-01T00:00:00.000Z'),periodEndMs:now(),syncedAtMs:now(),days:[]});
 return new ManagedAiBudget(join(root,'managed-ai-budget.sqlite'),root,tariff,policy,liability,()=>({monthlyEstimateMicros:1,observedAtMs:now(),expiresAtMs:now()+60000}),now,
  (_a,job)=>job.startsWith('free')?{pool:'free',reserved:true}:{pool:'paid',reserved:true,origin:job.startsWith('test')?'test':'real'},
  {trialMonthlyBudgetKrw:10},()=>liability(),costs);
}
export function syncSnapshotBudget(budget:ManagedAiBudget){const plan=budget.plan();budget.beginProviderSync(plan);budget.applyProjectReceipt(plan,plan.thresholdMicros,()=>{});return plan;}
export function startSnapshotBudget(budget:ManagedAiBudget,changeId='synthetic-budget-resume'){
 syncSnapshotBudget(budget);budget.setRunning(changeId,budget.snapshot().policy.revision,true,()=>{});
}
export function reserveSnapshotBudget(budget:ManagedAiBudget,jobId:string,amount=100,accountId='synthetic-budget-owner'){
 const pool=jobId.startsWith('free')?'free':'paid',ref=budget.reference(accountId,jobId,'answer_generation');
 budget.reserve(ref,'a'.repeat(64),amount,{accountId,jobId,pool,operation:'answer_generation',...(pool==='paid'?{origin:jobId.startsWith('test')?'test' as const:'real' as const}:{})});return ref;
}
