import {createRenderInfrastructureMonitor,RenderInfrastructureConfig} from '../../src/server/admin/infrastructureMonitor';
const service='srv-'+'a'.repeat(20),disk='dsk-'+'b'.repeat(20),postgres='dpg-'+'c'.repeat(20);
let at=Date.UTC(2026,10,15);
function response(body:BodyInit|null,url:RequestInfo|URL,status=200){
  const value=new Response(body,{status});Object.defineProperty(value,'url',{value:String(url)});return value;
}
function fixture(){
  const bodies:Record<string,any>={
    ['/services/'+service]:{id:service,type:'web_service',name:'never expose this',repo:'private repository',
      serviceDetails:{plan:'starter',numInstances:1,disk:{id:disk,sizeGB:10},autoscaling:{enabled:false}}},
    ['/disks/'+disk]:{id:disk,serviceId:service,sizeGB:10,mountPath:'/private/path'},
    ['/postgres/'+postgres]:{id:postgres,plan:'basic_1gb',diskSizeGB:20,highAvailabilityEnabled:false,
      diskAutoscalingEnabled:false,role:'primary',readReplicas:[],databaseUser:'never expose this'},
  };
  const transport=jest.fn(async(url:RequestInfo|URL,_init?:RequestInit)=>{
    const u=new URL(String(url)),path=u.pathname.replace('/v1','');
    if(path==='/metrics/disk-usage')return response(JSON.stringify([{unit:'GB',labels:[{field:'service',value:u.searchParams.get('resource')}],values:[{timestamp:new Date(at).toISOString(),value:9}]}]),url);
    return response(JSON.stringify(bodies[path]),url);
  });
  const config:RenderInfrastructureConfig={token:'synthetic-token',serviceIds:[service],disks:[{id:disk,serviceId:service}],
    tariff:{observedAtMs:at-1000,expiresAtMs:at+86400_000,servicePlans:{starter:7_000_000},postgresPlans:{basic_1gb:19_000_000},
      diskMicrosPerGbMonth:250_000,postgresDiskMicrosPerGbMonth:300_000,additionalMonthlyMicros:1_000_000},
    fetch:transport as typeof fetch,now:()=>at};
  return {config,bodies,transport};
}
beforeEach(()=>{at=Date.UTC(2026,10,15);});
test('only pinned read-only routes produce a fresh cost/capacity receipt and sanitize provider data',async()=>{
  const {config,transport}=fixture(),monitor=createRenderInfrastructureMonitor(config);
  expect(monitor.read()).toBeNull();const result=await monitor.refresh();
  expect(result).toMatchObject({status:'fresh',monthlyEstimateMicros:10_500_000,serviceComputeMicros:7_000_000,
    storageMicros:2_500_000,diskCapacityGb:10,diskUsedGb:9,cpuUtilizationBps:null,errorRateBps:null,alerts:['disk_90_percent']});
  expect(monitor.read()).toEqual({monthlyEstimateMicros:10_500_000,observedAtMs:at,expiresAtMs:at+300_000,diskCapacityGb:10,diskUsedGb:9,diskAlert:'disk_90_percent'});
  expect(JSON.stringify(monitor.read())).not.toMatch(/synthetic-token|private|never expose|srv-|dsk-|cpu|errorRate/);
  expect(transport).toHaveBeenCalledTimes(3);
  for(const [url,init] of transport.mock.calls){expect(String(url)).toMatch(/^https:\/\/api\.render\.com\/v1\//);
    expect(init).toMatchObject({method:'GET',redirect:'error'});expect(String(url)).not.toMatch(/env|secret|connections/);}
  expect(JSON.stringify(result)).not.toMatch(/synthetic-token|private|never expose|srv-|dsk-/);
});
test('Postgres compute and storage require explicit matching fresh prices',async()=>{
  const {config}=fixture();config.postgresIds=[postgres];const monitor=createRenderInfrastructureMonitor(config);
  expect(await monitor.refresh()).toMatchObject({status:'fresh',monthlyEstimateMicros:35_500_000,databaseComputeMicros:19_000_000,diskCapacityGb:30});
});
test('autoscaling uses the upper instance bound instead of the stale manual count',async()=>{
  const {config,bodies}=fixture();bodies['/services/'+service].serviceDetails.autoscaling={enabled:true,max:3};
  expect(await createRenderInfrastructureMonitor(config).refresh()).toMatchObject({monthlyEstimateMicros:29_500_000,diskCapacityGb:30});
});
test.each(['unknown price','wrong disk','extra disk','missing count','invalid scale','future tariff','expired tariff','HTTP failure','oversize','wrong response URL','invalid UTF-8'])(
  '%s yields UNKNOWN without a zero-cost readiness receipt',async scenario=>{
    const {config,bodies,transport}=fixture();
    if(scenario==='unknown price')config.tariff.servicePlans={};
    if(scenario==='wrong disk')bodies['/disks/'+disk].serviceId='srv-'+'d'.repeat(20);
    if(scenario==='extra disk')config.disks=[];
    if(scenario==='missing count')delete bodies['/services/'+service].serviceDetails.numInstances;
    if(scenario==='invalid scale')bodies['/services/'+service].serviceDetails.autoscaling={enabled:true,max:0};
    if(scenario==='future tariff'){config.tariff.observedAtMs=at+1;}
    if(scenario==='expired tariff'){config.tariff.observedAtMs=at-2000;config.tariff.expiresAtMs=at-1;}
    if(scenario==='HTTP failure')transport.mockImplementation(async url=>response('private failure',url,401));
    if(scenario==='oversize')transport.mockImplementation(async url=>response('x'.repeat(65537),url));
    if(scenario==='wrong response URL')transport.mockImplementation(async()=>response('{}','https://example.invalid'));
    if(scenario==='invalid UTF-8')transport.mockImplementation(async url=>response(new Uint8Array([0xc3,0x28]),url));
    const monitor=createRenderInfrastructureMonitor(config);expect((await monitor.refresh()).status).toBe('unavailable');expect(monitor.read()).toBeNull();
  });
test('stale observations and expired tariffs stop readiness without hiding old observations',async()=>{
  const {config}=fixture(),monitor=createRenderInfrastructureMonitor(config);await monitor.refresh();at+=300_000;
  expect(monitor.snapshot().status).toBe('stale');expect(monitor.read()).toBeNull();
});
test('missing usage metrics remain unknown rather than inventing zero disk use or CPU/error rates',async()=>{
  const {config,transport}=fixture();const normal=transport.getMockImplementation()!;
  transport.mockImplementation((url,init)=>String(url).includes('/metrics/')?Promise.resolve(response('[]',url)):normal(url,init));
  const monitor=createRenderInfrastructureMonitor(config),result=await monitor.refresh();expect(result).toMatchObject({status:'fresh',diskUsedGb:null,cpuUtilizationBps:null,errorRateBps:null,alerts:[]});
  expect(monitor.read()).toMatchObject({diskCapacityGb:10,diskUsedGb:null,diskAlert:'unknown'});
});
test('timeout aborts requests and cannot queue more requests behind an uncooperative transport',async()=>{
  const {config,transport}=fixture();let release!:(r:Response)=>void;
  transport.mockImplementation(()=>new Promise(resolve=>{release=resolve;}));config.disks=[];config.timeoutMs=10;
  const monitor=createRenderInfrastructureMonitor(config),first=monitor.refresh();expect(monitor.refresh()).toBe(first);
  expect((await first).status).toBe('unavailable');expect(transport.mock.calls[0][1]?.signal?.aborted).toBe(true);
  await monitor.refresh();expect(transport).toHaveBeenCalledTimes(1);release(new Response('{}'));
});
test.each(['srv-../../env-vars','https://example.invalid','srv-x'])('rejects unpinned resource path %s before fetching',id=>{
  const {config,transport}=fixture();config.serviceIds=[id];config.disks=[];
  expect(()=>createRenderInfrastructureMonitor(config)).toThrow('INFRASTRUCTURE_UNAVAILABLE');expect(transport).not.toHaveBeenCalled();
});
