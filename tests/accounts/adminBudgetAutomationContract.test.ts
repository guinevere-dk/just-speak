import {captureAdminBudgetChange,captureAdminMonitorV2} from '../../src/config/adminMonitor';
import {adminAutomationBudgetFixture,adminMonitorV2Fixture} from '../helpers/adminBudget';

const common={expectedRevision:3,changeId:'synthetic-change-0001'};
const start={...common,action:'start',budgetKrw:1600,durationMinutes:15};

test('legacy snapshots remain readable without inventing an administrator ceiling or source balances',()=>{
 const view=captureAdminMonitorV2(adminMonitorV2Fixture());
 expect(view.budget.policy.totalMonthlyBudgetKrw).toBeUndefined();expect(view.budget.automation).toBeUndefined();expect(view.budget.usage.paidReal).toBeUndefined();
});

test('aggregate automation projection strips unknown identities, paths and provider details',()=>{
 const data=adminAutomationBudgetFixture();
 Object.assign(data.budget.automation!,{providerBody:'synthetic-private-detail'});
 Object.assign(data.budget.automation!.trial,{accountId:'synthetic-private-account'});
 Object.assign(data.budget.usage.paidReal!,{purchaseToken:'synthetic-private-token'});
 const view=captureAdminMonitorV2(data);expect(view.budget.policy.totalMonthlyBudgetKrw).toBe(400000);
 expect(view.budget.automation?.trial.state).toBe('inactive');expect(view.budget.usage.paidUnknown?.used).toBeNull();expect(JSON.stringify(view)).not.toContain('synthetic-private');
});

test.each([
 (v:any)=>{v.budget.policy.totalMonthlyBudgetKrw=0;},
 (v:any)=>{delete v.budget.policy.totalMonthlyBudgetKrw;},
 (v:any)=>{v.budget.policy.totalMonthlyBudgetKrw=199999;},
 (v:any)=>{v.budget.automation.syncState='success';},
 (v:any)=>{v.budget.automation.shortfallMicros=1;},
 (v:any)=>{v.budget.automation.trial.state='active';v.budget.automation.trial.expiresAtMs=v.generatedAtMs;},
 (v:any)=>{v.budget.automation.trial.state='expired';v.budget.automation.trial.expiresAtMs=v.generatedAtMs+1;},
 (v:any)=>{v.budget.automation.trial.projectedMicros=1;},
 (v:any)=>{v.budget.automation.trial.remainingMicros=1;},
 (v:any)=>{Object.assign(v.budget.automation.trial,{state:'stopped',budgetMicros:2,remainingMicros:1,projectedMicros:1});},
 (v:any)=>{v.budget.usage.paidReal.reserved=21;},
 (v:any)=>{v.budget.usage.paidTest.remaining=-1;},
])('inconsistent automation or source quantities are rejected instead of rendered as success %#',mutate=>{
 const data=adminAutomationBudgetFixture();mutate(data);expect(()=>captureAdminMonitorV2(data)).toThrow('OPERATIONS_RESPONSE_INVALID');
});

test('unknown automation money stays unknown and a true ceiling shortfall is preserved',()=>{
 const data=adminAutomationBudgetFixture();data.budget.automation!.requiredMicros=300000000;data.budget.automation!.shortfallMicros=50000000;
 expect(captureAdminMonitorV2(data).budget.automation?.shortfallMicros).toBe(50000000);
 Object.assign(data.budget.automation!,{monthlyMaximumMicros:null,requiredMicros:null,shortfallMicros:null});
 expect(captureAdminMonitorV2(data).budget.automation?.requiredMicros).toBeNull();
});

test('policy requires an explicit total, free remains a bounded separate allocation, and trial start/stop have exact schemas',()=>{
 const policy={...common,freeMonthlyBudgetKrw:200000,safetyBufferBps:2500,totalMonthlyBudgetKrw:400000};
 expect(captureAdminBudgetChange(policy,'policy')).toEqual(policy);expect(captureAdminBudgetChange(start,'trial')).toEqual(start);
 expect(captureAdminBudgetChange({...common,action:'stop'},'trial')).toEqual({...common,action:'stop'});
 const {totalMonthlyBudgetKrw:_omitted,...legacy}=policy;
 expect(()=>captureAdminBudgetChange(legacy,'policy')).toThrow('OPERATIONS_REQUEST_INVALID');
 expect(()=>captureAdminBudgetChange({...policy,freeMonthlyBudgetKrw:400001},'policy')).toThrow('OPERATIONS_REQUEST_INVALID');
});

test.each([
 {...start,accountId:'forged-owner'}, {...start,email:'synthetic@example.invalid'}, {...start,budgetKrw:0},
 {...start,budgetKrw:1e9+1},{...start,budgetKrw:1.1},{...start,durationMinutes:0},{...start,durationMinutes:61},
 {...start,expectedRevision:-1},{...start,changeId:'short'},{...common,action:'start'},
 {...common,action:'stop',durationMinutes:15},{...common,action:'stop',budgetKrw:0},
])('rejects forged identity, unbounded trial and ambiguous stop input (%j)',value=>{
 expect(()=>captureAdminBudgetChange(value,'trial')).toThrow('OPERATIONS_REQUEST_INVALID');
});
