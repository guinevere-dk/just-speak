import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {ManagedAiBudget} from '../../src/server/accounts/managedAiBudget';
import {createRenderInfrastructureMonitor} from '../../src/server/admin/infrastructureMonitor';
import {captureAdminBudgetSnapshot,captureAdminMonitorV2} from '../../src/config/adminMonitor';
import {adminMonitorV2Fixture} from '../helpers/adminBudget';

let root:string,budget:ManagedAiBudget|undefined;
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'admin-disk-observation-'));});
afterEach(()=>{budget?.close();budget=undefined;const target=resolve(root);
 if(!target.startsWith(resolve(tmpdir())+sep)||!target.split(/[\\/]/).at(-1)?.startsWith('admin-disk-observation-'))throw Error('UNEXPECTED_TEST_TEMP_PATH');
 rmSync(target,{recursive:true,force:true});});

test('existing mocked monitor feeds sanitized disk observations through the budget without writes, mail or extra fetches',async()=>{
 let now=Date.UTC(2026,10,15),used:number|null=9.25;
 const at=now,service='srv-'+'a'.repeat(20),disk='dsk-'+'b'.repeat(20);
 const transport=jest.fn(async(url:RequestInfo|URL,init?:RequestInit)=>{
  expect(init?.method).toBe('GET');const u=new URL(String(url));
  const body=u.pathname.includes('/metrics/')?(used===null?[]:[{unit:'GB',labels:[{field:'service',value:service}],values:[{timestamp:new Date(now).toISOString(),value:used}]}]):
   u.pathname.includes('/services/')?{id:service,type:'web_service',name:'synthetic-private-label',serviceDetails:{plan:'starter',numInstances:1,disk:{id:disk,sizeGB:10}}}:
   {id:disk,serviceId:service,sizeGB:10,mountPath:'/synthetic/private'};
  const response=new Response(JSON.stringify(body));Object.defineProperty(response,'url',{value:String(url)});return response;
 });
 const monitor=createRenderInfrastructureMonitor({token:'synthetic-token',serviceIds:[service],disks:[{id:disk,serviceId:service}],now:()=>now,fetch:transport,
  tariff:{observedAtMs:at-1,expiresAtMs:at+86400000,servicePlans:{starter:7000000},postgresPlans:{},diskMicrosPerGbMonth:250000,postgresDiskMicrosPerGbMonth:0,additionalMonthlyMicros:0}});
 budget=new ManagedAiBudget(join(root,'budget.sqlite'),root,{validFromMs:at-1,validUntilMs:at+86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},
  {freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:400000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:2},
  ()=>({asOfMs:now,accounts:1,freeAvailable:3,freeReserved:0,paidAvailable:0,paidReserved:0,refundDebt:0,nextRenewalAtMs:null}),monitor.read,()=>now);
 const snapshot=()=>captureAdminBudgetSnapshot(budget!.snapshot(),now),unknown={diskCapacityGb:null,diskUsedGb:null,diskAlert:'unknown'};
 expect(snapshot().infrastructure).toMatchObject({status:'unavailable',...unknown});expect(transport).not.toHaveBeenCalled();
 const before=snapshot();await monitor.refresh();const fresh=snapshot();
 expect(fresh.infrastructure).toMatchObject({status:'fresh',diskCapacityGb:10,diskUsedGb:9.25,diskAlert:'disk_90_percent'});
 expect(JSON.stringify(fresh)).not.toMatch(/synthetic-token|synthetic-private|synthetic\/private|srv-|dsk-|cpuUtilization|errorRate/);
 expect(fresh.control.state).toBe('held');expect(fresh.policy).toEqual(before.policy);expect(fresh.alerts).toEqual(before.alerts);
 snapshot();snapshot();expect(transport).toHaveBeenCalledTimes(3);
 used=null;await monitor.refresh();expect(snapshot().infrastructure).toMatchObject({diskCapacityGb:10,diskUsedGb:null,diskAlert:'unknown'});
 used=0;await monitor.refresh();expect(snapshot().infrastructure).toMatchObject({diskCapacityGb:10,diskUsedGb:0,diskAlert:'none'});
 now+=300000;expect(snapshot().infrastructure).toMatchObject({status:'unavailable',...unknown});expect(transport).toHaveBeenCalledTimes(9);
 expect(snapshot().policy).toEqual(before.policy);expect(snapshot().alerts).toEqual(before.alerts);expect(snapshot().costs.estimatedMicros).toBe(0);
});

test('old v2 remains valid while new disk fields are bounded, consistent and stripped to the allowlist',()=>{
 const sample=adminMonitorV2Fixture(),parse=(patch:Record<string,unknown>)=>captureAdminMonitorV2({...sample,budget:{...sample.budget,infrastructure:{...sample.budget.infrastructure,...patch}}});
 expect(parse({}).budget.infrastructure.diskUsedGb).toBeUndefined();
 expect(parse({diskCapacityGb:10,diskUsedGb:9.25,diskAlert:'disk_90_percent',mountPath:'synthetic-private',cpuUtilizationBps:5000}).budget.infrastructure).toMatchObject({diskCapacityGb:10,diskUsedGb:9.25,diskAlert:'disk_90_percent'});
 expect(JSON.stringify(parse({diskCapacityGb:10,diskUsedGb:9.25,diskAlert:'disk_90_percent',mountPath:'synthetic-private',cpuUtilizationBps:5000}))).not.toMatch(/synthetic-private|mountPath|cpuUtilization/);
 expect(parse({diskCapacityGb:10,diskUsedGb:null,diskAlert:'unknown'}).budget.infrastructure.diskUsedGb).toBeNull();
 for(const patch of [
  {diskUsedGb:1},
  {diskCapacityGb:10.5,diskUsedGb:1,diskAlert:'none'},
  {diskCapacityGb:10,diskUsedGb:-1,diskAlert:'none'},
  {diskCapacityGb:10,diskUsedGb:11,diskAlert:'disk_90_percent'},
  {diskCapacityGb:10,diskUsedGb:NaN,diskAlert:'none'},
  {diskCapacityGb:10,diskUsedGb:Infinity,diskAlert:'none'},
  {diskCapacityGb:10,diskUsedGb:9,diskAlert:'none'},
  {diskCapacityGb:10,diskUsedGb:null,diskAlert:'none'},
  {diskCapacityGb:null,diskUsedGb:0,diskAlert:'none'},
  {diskCapacityGb:10,diskUsedGb:0,diskAlert:'disk_90_percent'},
  {status:'stale',diskCapacityGb:10,diskUsedGb:9,diskAlert:'disk_90_percent'},
  {status:'unavailable',diskCapacityGb:10,diskUsedGb:9,diskAlert:'disk_90_percent'},
 ])expect(()=>parse(patch)).toThrow('OPERATIONS_RESPONSE_INVALID');
 expect(parse({status:'stale',diskCapacityGb:null,diskUsedGb:null,diskAlert:'unknown'}).budget.infrastructure.diskAlert).toBe('unknown');
});
