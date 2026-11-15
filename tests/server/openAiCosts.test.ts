import {OpenAiCosts,utcMonthStart} from '../../src/server/admin/openAiCosts';
const project='proj_synthetic',key='sk-admin-synthetic-never-real';
let now:number,fetcher:jest.Mock;
const row=(amount:number)=>({object:'organization.costs.result',project_id:project,amount:{value:amount,currency:'usd'}});
const page=(rows:any[]=[],more=false,next:any=null)=>({object:'page',data:rows,has_more:more,next_page:next});
const bucket=(day:number,amounts:number[])=>({object:'bucket',start_time:day/1000,end_time:day/1000+86400,results:amounts.map(row)});
const response=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
// Node's synthetic Response has no URL; bind ordinary fixtures to the actual
// requested URL. Deliberately wrong URLs remain intact for adversarial tests.
const make=(extra:any={})=>new OpenAiCosts({key,projectId:project,fetch:async(input,init)=>{
 const r=await fetcher(input,init);if(!r.url)Object.defineProperty(r,'url',{value:String(input)});return r;
},now:()=>now,...extra});
beforeEach(()=>{now=Date.UTC(2026,9,19,12);fetcher=jest.fn(async()=>response(page([bucket(utcMonthStart(now),[0.12345,0.00655])])));});
test('reads supplier monetary costs for one explicit project, without pricing multiplication or model calls',async()=>{
 const save=jest.fn(),costs=make({save});const result=await costs.read();expect(result).toMatchObject({status:'available',total:0.13,currency:'usd',syncedAtMs:now});
 const [url,options]=fetcher.mock.calls[0],u=new URL(url);expect(u.origin+u.pathname).toBe('https://api.openai.com/v1/organization/costs');expect(u.searchParams.getAll('project_ids')).toEqual([project]);expect(u.searchParams.getAll('group_by')).toEqual(['project_id','line_item']);expect(options).toMatchObject({method:'GET',redirect:'error',headers:{Authorization:'Bearer '+key}});expect(save).toHaveBeenCalledTimes(1);expect(JSON.stringify(result)).not.toContain(key);expect(JSON.stringify(result)).not.toContain(project);
});
test('single-flight refresh and 15-minute cache keep concurrent screen reads from polling supplier',async()=>{
 const costs=make();await Promise.all([costs.read(),costs.read(),costs.read()]);expect(fetcher).toHaveBeenCalledTimes(1);now+=14*60000;await costs.read();expect(fetcher).toHaveBeenCalledTimes(1);now+=60001;await costs.read();expect(fetcher).toHaveBeenCalledTimes(2);
});
test('failed first read is unavailable, never zero, and uses a one-minute error backoff',async()=>{
 fetcher.mockRejectedValue(Error('private error content'));const costs=make();expect(await costs.read()).toMatchObject({status:'unavailable',total:null,syncedAtMs:null});await costs.read();expect(fetcher).toHaveBeenCalledTimes(1);now+=60001;await costs.read();expect(fetcher).toHaveBeenCalledTimes(2);
});
test('failed refresh preserves prior actual amount with a stale marker; next month never reuses it',async()=>{
 const costs=make();await costs.read();now+=16*60000;fetcher.mockRejectedValue(Error('synthetic failure'));expect(await costs.read()).toMatchObject({status:'stale',total:0.13});now=Date.UTC(2026,10,1,0,1);expect(await costs.read()).toMatchObject({status:'unavailable',total:null,days:[]});
});
test.each(['wrong-project','unknown-project','wrong-currency','non-numeric','bad-range','duplicate-day','bad-envelope','invalid-json','http-error','oversized','pagination-loop'])('fails closed for malformed supplier data: %s',async kind=>{
 const b=bucket(utcMonthStart(now),[1]),raw=page([b]);
 if(kind==='wrong-project')b.results[0].project_id='proj_other';if(kind==='unknown-project')b.results[0].project_id=null as any;if(kind==='wrong-currency')b.results[0].amount.currency='krw';if(kind==='non-numeric')b.results[0].amount.value='100' as any;if(kind==='bad-range')b.start_time=1;if(kind==='duplicate-day')raw.data.push(b);if(kind==='bad-envelope')raw.object='other';if(kind==='pagination-loop'){raw.has_more=true;raw.next_page='same';}
 fetcher.mockImplementation(async()=>kind==='invalid-json'?new Response('{'):kind==='http-error'?response({},403):kind==='oversized'?new Response('x'.repeat(1048577)):response(raw));
 expect(await make().read()).toMatchObject({status:'unavailable',total:null});expect(fetcher.mock.calls.length).toBeLessThanOrEqual(4);
});
test('follows pages and sums decimal vendor amounts, including negative adjustments',async()=>{
 const first=utcMonthStart(now);fetcher.mockResolvedValueOnce(response(page([bucket(first,[0.1,0.2])],true,'next'))).mockResolvedValueOnce(response(page([bucket(first+86400000,[-0.05])])));
 expect(await make().read()).toMatchObject({total:0.25,status:'available'});expect(new URL(fetcher.mock.calls[1][0]).searchParams.get('page')).toBe('next');
});
test('unconfigured does not read a key or request any API; explicit empty report is actual reported zero',async()=>{
 expect(await new OpenAiCosts(null).read()).toMatchObject({status:'unconfigured',total:null});expect(fetcher).not.toHaveBeenCalled();fetcher.mockResolvedValue(response(page()));expect(await make().read()).toMatchObject({status:'available',total:0,days:[]});
});
test('first second of UTC month never queries an invalid empty range or carries previous-month money',async()=>{
 const costs=make();await costs.read();now=Date.UTC(2026,10,1);expect(await costs.read()).toMatchObject({status:'unavailable',total:null,periodStartMs:now,periodEndMs:now});expect(fetcher).toHaveBeenCalledTimes(1);
});
test('accepts a supplier bucket ending at a partial-day query boundary',async()=>{
 const start=Date.UTC(2026,9,19),b=bucket(start,[0.25]);b.end_time=now/1000;fetcher.mockResolvedValue(response(page([b])));expect(await make().read()).toMatchObject({status:'available',total:0.25});
});

test.each(['wrong-url','redirect','wrong-type','created-status','bad-length','length-mismatch','invalid-utf8'])('rejects an unbound or malformed cost receipt: %s',async kind=>{
 const bytes=kind==='invalid-utf8'?new Uint8Array([0xc3,0x28]):JSON.stringify(page());
 const r=new Response(bytes,{status:kind==='created-status'?201:200,headers:{'content-type':kind==='wrong-type'?'text/plain':'application/json',...(kind==='bad-length'?{'content-length':'1e2'}:{}),...(kind==='length-mismatch'?{'content-length':'1'}:{})}});
 if(kind==='wrong-url')Object.defineProperty(r,'url',{value:'https://other.invalid/costs'});
 if(kind==='redirect')Object.defineProperty(r,'redirected',{value:true});
 fetcher.mockResolvedValue(r);expect(await make().read()).toMatchObject({status:'unavailable',total:null});
});

test('a persisted cache requires a new live read and cannot authorize reduction after process restart',async()=>{
 const previous=await make().read();fetcher.mockClear().mockRejectedValue(Error('synthetic unavailable'));
 expect(await make({load:()=>previous}).read()).toMatchObject({status:'stale',total:0.13});expect(fetcher).toHaveBeenCalledTimes(1);
});

test.each(['total','date','future','type'])('corrupt persisted costs are not treated as a fresh or zero balance: %s',async kind=>{
 const previous=await make().read();
 const changed=kind==='total'?{...previous,total:0}:kind==='date'?{...previous,days:[{dateUtc:'2025-01-01',amount:0.13}]}:kind==='future'?{...previous,syncedAtMs:now+1}:{...previous,total:'0.13'};
 fetcher.mockRejectedValue(Error('synthetic unavailable'));expect(await make({load:()=>changed}).read()).toMatchObject({status:'unavailable',total:null});
});

test('absolute deadline returns even when fetch ignores abort and never persists its late result',async()=>{
 jest.useFakeTimers();let release!:(r:Response)=>void;const save=jest.fn();
 try{
  fetcher.mockImplementation(()=>new Promise<Response>(resolve=>{release=resolve;}));
  const costs=make({save}),pending=costs.read();await jest.advanceTimersByTimeAsync(7000);
  expect(await pending).toMatchObject({status:'unavailable',total:null});expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
  release(response(page()));await Promise.resolve();await Promise.resolve();await Promise.resolve();expect(save).not.toHaveBeenCalled();
  expect(await costs.read()).toMatchObject({status:'unavailable',total:null});
 }finally{jest.useRealTimers();}
});

test('a body that stalls also respects the absolute deadline',async()=>{
 jest.useFakeTimers();let finish!:()=>void;const save=jest.fn();
 try{
  const body=new ReadableStream<Uint8Array>({start(c){finish=()=>{c.enqueue(new TextEncoder().encode(JSON.stringify(page())));c.close();};}});
  fetcher.mockResolvedValue(new Response(body,{headers:{'content-type':'application/json'}}));
  const pending=make({save}).read();await jest.advanceTimersByTimeAsync(7000);expect(await pending).toMatchObject({status:'unavailable'});
  finish();await Promise.resolve();await Promise.resolve();expect(save).not.toHaveBeenCalled();
 }finally{jest.useRealTimers();}
});
