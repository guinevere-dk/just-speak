import {OpenAiCosts} from '../../src/server/admin/openAiCosts';
import {OpenAiProjectSpendCap,GmailBudgetAlerts,ManagedBudgetController} from '../../src/server/admin/budgetConnections';
import {LocalMaintenanceQuiescence,createSyntheticLocalCoverageForTests} from '../../src/server/accounts/maintenanceQuiescence';
import {runMaintenanceAsync,withMaintenanceWriter} from '../../src/server/accounts/maintenanceWork';

const NOW=Date.UTC(2026,10,15);
const deferred=<T>()=>{let resolve!:(value:T)=>void;const promise=new Promise<T>(yes=>{resolve=yes;});return {promise,resolve};};
const synthetic=()=>{
 const tracker=new LocalMaintenanceQuiescence(),owner={},surfaces=['http-request','managed-budget-sync'] as const;
 tracker.bindWriterSurfaces(owner,surfaces);
 tracker.attestSyntheticCoverage({bindingOwner:owner,surfaces,capability:createSyntheticLocalCoverageForTests(),unknownWriters:[]});
 return tracker;
};
const response=(url:string,value:unknown)=>{const r=new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});Object.defineProperty(r,'url',{value:url});return r;};
const cap=(scope:string,cents:number)=>({object:scope+'.spend_limit',currency:'USD',interval:'month',threshold_amount:cents,enforcement:{status:'inactive'}});
beforeEach(()=>{jest.useFakeTimers();jest.setSystemTime(NOW);});
afterEach(()=>{jest.useRealTimers();jest.restoreAllMocks();});

test('late costs transport keeps drain pending after the seven-second reader deadline; no late cache write',async()=>{
 const tracker=synthetic(),pending=deferred<Response>(),saved=jest.fn();let url='';
 const fetcher=jest.fn((input:unknown)=>{url=String(input);return pending.promise;});
 const costs=new OpenAiCosts({key:'sk-admin-synthetic-key',projectId:'proj_synthetic',fetch:fetcher,save:saved});
 const bounded=runMaintenanceAsync(tracker,'managed-budget-sync',()=>costs.read());
 await jest.advanceTimersByTimeAsync(7000);
 expect((await bounded).status).toBe('unavailable');
 const drain=tracker.drain({owner:{},timeoutMs:1000});
 expect(tracker.snapshot()).toMatchObject({state:'DRAINING',productionGate:'NO_GO_EXTERNAL_WRITERS'});
 expect(tracker.snapshot().inFlight).toBeGreaterThan(0);
 pending.resolve(response(url,{object:'page',data:[],has_more:false}));
 await drain;expect(saved).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(1);
 expect(tracker.snapshot()).toMatchObject({state:'QUIESCED',inFlight:0});
});

test('a normal costs cache save remains covered through its final write',async()=>{
 const tracker=synthetic(),pending=deferred<Response>();let url='';
 const saved=jest.fn(()=>{expect(tracker.snapshot().state).toBe('DRAINING');expect(tracker.snapshot().inFlight).toBeGreaterThan(0);});
 const costs=new OpenAiCosts({key:'sk-admin-synthetic-key',projectId:'proj_synthetic',fetch:jest.fn((input:unknown)=>{url=String(input);return pending.promise;}),save:saved});
 const read=runMaintenanceAsync(tracker,'http-request',()=>costs.read());
 const drain=tracker.drain({owner:{},timeoutMs:1000});
 pending.resolve(response(url,{object:'page',data:[],has_more:false}));
 expect((await read).status).toBe('available');await drain;expect(saved).toHaveBeenCalledTimes(1);
});

test('timed-out provider POST remains outstanding until the actual transport settles; no retry or late receipt',async()=>{
 const tracker=synthetic(),pending=deferred<Response>();let postUrl='';
 const fetcher=jest.fn(async(input:unknown,init?:RequestInit)=>{
  const url=String(input);if(init?.method==='POST'){postUrl=url;return pending.promise;}
  return response(url,url.includes('/projects/')?cap('project',1):cap('organization',100));
 });
 const provider=new OpenAiProjectSpendCap({key:'sk-admin-synthetic-key',projectId:'proj_synthetic',fetch:fetcher});
 const request=runMaintenanceAsync(tracker,'http-request',()=>provider.synchronize(20000)).then(()=>null,error=>error);
 await jest.advanceTimersByTimeAsync(0);expect(postUrl).not.toBe('');
 await jest.advanceTimersByTimeAsync(7000);expect((await request)?.message).toBe('OPERATIONS_UNAVAILABLE');
 const drain=tracker.drain({owner:{},timeoutMs:1000});
 expect(tracker.snapshot().inFlight).toBeGreaterThan(0);
 pending.resolve(response(postUrl,cap('project',2)));await drain;
 expect(provider.observation().thresholdMicros).toBeNull();expect(fetcher).toHaveBeenCalledTimes(3);
 await expect(provider.synchronize(20000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(3);
});

test('a token provider ignoring cancellation remains tracked and never sends a late email',async()=>{
 const tracker=synthetic(),token=deferred<string>(),fetcher=jest.fn();
 const alerts=new GmailBudgetAlerts({token:()=>token.promise,fetch:fetcher});
 const send=runMaintenanceAsync(tracker,'managed-budget-sync',()=>alerts.send({id:'a'.repeat(64),code:'ai_stopped',at_ms:NOW})).catch(error=>error);
 await jest.advanceTimersByTimeAsync(7000);expect((await send).message).toBe('OPERATIONS_UNAVAILABLE');
 const drain=tracker.drain({owner:{},timeoutMs:1000});expect(tracker.snapshot().inFlight).toBeGreaterThan(0);
 token.resolve('synthetic-token');await drain;expect(fetcher).not.toHaveBeenCalled();
});

test('queued controller work owns its lifetime after the original HTTP lease finishes',async()=>{
 const tracker=synthetic(),refresh=deferred<void>(),project=jest.fn(async()=>10000),applied=jest.fn();
 const budget={plan:()=>({thresholdMicros:10000,revision:0}),beginProviderSync:jest.fn(),applyProjectReceipt:applied,failProviderSync:jest.fn(),failProvider:jest.fn(),diagnose:jest.fn()};
 const controller=new ManagedBudgetController({budget:budget as unknown as ConstructorParameters<typeof ManagedBudgetController>[0]['budget'],project:{synchronize:project},refreshInputs:()=>refresh.promise});
 const actor={identitySha256:'a'.repeat(64),authenticatedAtMs:NOW,signal:new AbortController().signal,assertCurrent:()=>{}};
 const lease=tracker.enter('http-request');const task=withMaintenanceWriter(lease,()=>controller.sync(actor));lease.finish();
 await jest.advanceTimersByTimeAsync(0);const drain=tracker.drain({owner:{},timeoutMs:1000});
 expect(tracker.snapshot().inFlight).toBeGreaterThan(0);expect(project).not.toHaveBeenCalled();
 refresh.resolve();await task;await drain;expect(applied).toHaveBeenCalledTimes(1);controller.close();
});

test('closed maintenance admission never falls back to starting untracked work',async()=>{
 const tracker=synthetic(),work=jest.fn(async()=>1);await tracker.drain({owner:{},timeoutMs:1000});
 expect(()=>runMaintenanceAsync(tracker,'managed-budget-sync',work)).toThrow('WRITE_ADMISSION_CLOSED');
 expect(work).not.toHaveBeenCalled();
});

test('finished inherited writer rejects before controller work is enqueued',async()=>{
 const tracker=synthetic(),refresh=jest.fn(async()=>{}),project=jest.fn(async()=>10000);
 const controller=new ManagedBudgetController({budget:{} as ConstructorParameters<typeof ManagedBudgetController>[0]['budget'],project:{synchronize:project},refreshInputs:refresh});
 const lease=tracker.enter('http-request');lease.finish();
 await expect(withMaintenanceWriter(lease,()=>controller.sync())).rejects.toThrow('WRITER_LEASE_FINISHED');
 expect(refresh).not.toHaveBeenCalled();expect(project).not.toHaveBeenCalled();controller.close();
});
