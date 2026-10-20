import {OpenAiCosts,utcMonthStart} from '../../src/server/admin/openAiCosts';
const project='proj_synthetic',key='sk-admin-synthetic-never-real';
let now:number,fetcher:jest.Mock;
const row=(amount:number)=>({object:'organization.costs.result',project_id:project,amount:{value:amount,currency:'usd'}});
const page=(rows:any[]=[],more=false,next:any=null)=>({object:'page',data:rows,has_more:more,next_page:next});
const bucket=(day:number,amounts:number[])=>({object:'bucket',start_time:day/1000,end_time:day/1000+86400,results:amounts.map(row)});
const response=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status});
const make=(extra:any={})=>new OpenAiCosts({key,projectId:project,fetch:fetcher,now:()=>now,...extra});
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
