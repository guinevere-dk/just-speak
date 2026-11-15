import type {AdminMonitorViewV2,AdminBudgetSnapshot} from '../../src/config/adminMonitor';
export function adminBudgetFixture(now=Date.now()):AdminBudgetSnapshot{
 const d=new Date(now),start=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1),end=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1);
 return {policy:{revision:3,freeMonthlyBudgetKrw:200000,safetyBufferBps:2500},periodStartMs:start,periodEndMs:end,observedAtMs:now,
  limits:{expectedRevenueMicros:100000000,freeBudgetMicros:125000000,infrastructureMicros:10000000,safetyReserveMicros:25000000,effectiveLimitMicros:190000000,appliedServerLimitMicros:190000000,appliedProjectLimitMicros:null,serverAppliedAtMs:now,projectAppliedAtMs:null,projectStatus:'unavailable'},
  usage:{asrAttempts:7,generationAttempts:6,free:{used:2,remaining:4,reserved:1},paid:{used:3,remaining:30,reserved:1}},
  costs:{estimatedMicros:1000000,reservedMicros:500000,paidLiabilityMicros:3000000,fxKrwPerUsdMicros:1600000000},
  infrastructure:{status:'fresh',monthlyEstimateMicros:10000000,observedAtMs:now,expiresAtMs:now+60000},
  control:{state:'running',reason:'none',changedAtMs:now},alerts:[{code:'budget_80_percent',delivery:'pending',occurredAtMs:now}]};
}
export function adminMonitorV2Fixture(now=Date.now()):AdminMonitorViewV2{
 return {version:2,generatedAtMs:now,collectionStartedAtMs:now,operationsUpdatedAtMs:now,operationsDegraded:false,days:[],
  costs:{status:'available',currency:'usd',periodStartMs:adminBudgetFixture(now).periodStartMs,periodEndMs:now,syncedAtMs:now,total:1.25,days:[]},budget:adminBudgetFixture(now)};
}
/** New automation contract; the fixtures above deliberately retain legacy v2 coverage. */
export function adminAutomationBudgetFixture(now=Date.now()):AdminMonitorViewV2{
 const view=adminMonitorV2Fixture(now);
 view.budget.policy.totalMonthlyBudgetKrw=400000;
 view.budget.automation={monthlyMaximumMicros:250000000,requiredMicros:190000000,shortfallMicros:0,syncState:'idle',
  trial:{state:'inactive',budgetMicros:0,remainingMicros:0,expiresAtMs:null,projectedMicros:0}};
 view.budget.usage.paidReal={used:2,remaining:20,reserved:1};
 view.budget.usage.paidTest={used:1,remaining:10,reserved:0};
 view.budget.usage.paidUnknown={used:null,remaining:0,reserved:0};
 return view;
}
