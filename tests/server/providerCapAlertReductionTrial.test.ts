export {};
const {runProviderCapAlertReductionTrial}=require('../../scripts/providerCapAlertReductionTrial.cjs');
const projectId='proj_synthetic',id='D4pE1tsq0KPXpGlp6eLRem75',base='https://api.openai.com/v1/organization/projects/'+projectId;
const capUrl=base+'/spend_limit',listUrl=base+'/spend_alerts?limit=100',alertUrl=base+'/spend_alerts/'+id;
const reply=(url:string,body:unknown,status=200)=>{const r=new Response(JSON.stringify(body),{status,headers:{'x-request-id':'req_synthetic'}});Object.defineProperty(r,'url',{value:url});return r;};
function fixture(){
 let cap=2000,amount=2000,channel:any={type:'email',recipients:[],subject_prefix:'PRIVATE_SUBJECT'},extra=false;
 const alert=()=>({object:'project.spend_alert',id,threshold_amount:amount,currency:'USD',interval:'month',notification_channel:channel});
 const fetcher=jest.fn(async(url:string,init:any)=>{
  if(url===capUrl){if(init.method==='POST')cap=JSON.parse(init.body).threshold_amount;return reply(url,{object:'project.spend_limit',project_id:projectId,threshold_amount:cap,currency:'USD',interval:'month',enforcement:{status:'inactive'}});}
  if(url===listUrl)return reply(url,{object:'list',has_more:false,data:extra?[alert(),alert()]:[alert()]});
  if(url===alertUrl){if(init.method==='POST'){const b=JSON.parse(init.body);amount=b.threshold_amount;channel=b.notification_channel;}return reply(url,alert());}
  throw Error('UNAPPROVED_ENDPOINT');
 });
 const seen=new Set<string>(),claimAttempt=jest.fn(async(input:any)=>{const key=input.phase+input.trialId;if(seen.has(key))return {claimed:false};seen.add(key);return {...input,claimed:true,attempt:1};});
 return {projectId,adminKey:'sk-admin-synthetic-secret',expectedAlertId:id,trialId:'b'.repeat(32),fetch:fetcher,claimAttempt,claimCapAttempt:claimAttempt,
  state:()=>({cap,amount,channel}),setCap:(v:number)=>{cap=v;},setAmount:(v:number)=>{amount=v;},setChannel:(v:any)=>{channel=v;},setExtra:()=>{extra=true;}};
}
test('single alert reduction permits cap roundtrip and restores cap before alert, preserving channel privately',async()=>{
 const f=fixture(),result=await runProviderCapAlertReductionTrial(f);
 expect(result).toMatchObject({result:'ALERT_AND_CAP_REDUCTION_ROUND_TRIP_PASS',restorationVerified:true,finalCapUsdCents:2000,finalAlertUsdCents:2000,
  attempts:{alertLowerWrites:1,alertRestoreWrites:1,modelRequests:0,costsRequests:0},capTrial:{result:'CAP_REDUCTION_ROUND_TRIP_PASS'}});
 const posts=f.fetch.mock.calls.filter(([,v])=>v.method==='POST').map(([url,v])=>({url,body:JSON.parse(v.body)}));
 expect(posts.map(p=>[p.url,p.body.threshold_amount])).toEqual([[alertUrl,1],[capUrl,1],[capUrl,2000],[alertUrl,2000]]);
 for(const p of posts.filter(p=>p.url===alertUrl))expect(p.body).toEqual({threshold_amount:p.body.threshold_amount,currency:'USD',interval:'month',notification_channel:{type:'email',recipients:[],subject_prefix:'PRIVATE_SUBJECT'}});
 expect(JSON.stringify(result)).not.toContain('PRIVATE_SUBJECT');expect(JSON.stringify(f.claimAttempt.mock.calls)).not.toContain('PRIVATE_SUBJECT');
 expect(f.fetch.mock.calls.every(([url,v])=>[capUrl,listUrl,alertUrl].includes(url)&&['GET','POST'].includes(v.method)&&v.redirect==='error')).toBe(true);
});
test.each(['absent','null'])('subject_prefix %s is preserved exactly',async variant=>{
 const f=fixture();f.setChannel(variant==='null'?{type:'email',recipients:[],subject_prefix:null}:{type:'email',recipients:[]});const original=f.state().channel;
 expect((await runProviderCapAlertReductionTrial(f)).restorationVerified).toBe(true);expect(f.state().channel).toEqual(original);
});
test('cap HTTP400 after alert lowering restores original alert while preserving cap failure',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;
 f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'?reply(url,{error:{type:'invalid_request_error',param:'threshold_amount',message:'Hard spend limit must be greater than or equal to every spend alert.'}},400):original(url,init));
 const result=await runProviderCapAlertReductionTrial(f);
 expect(result).toMatchObject({result:'BLOCKED',reason:'CAP_TRIAL_BLOCKED',restorationVerified:true,finalCapUsdCents:2000,finalAlertUsdCents:2000,capTrial:{reason:'LOWER_WRITE_UNCERTAIN',restorationVerified:false}});
 expect(f.state().amount).toBe(2000);expect(f.fetch.mock.calls.filter(([url,v])=>url===capUrl&&v.method==='POST')).toHaveLength(1);
});
test('concurrent channel change is never overwritten during restoration',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;let changed=false;
 f.fetch.mockImplementation(async(url,init)=>{const r=await original(url,init);if(url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===2000&&!changed){changed=true;f.setChannel({type:'email',recipients:[],subject_prefix:'OTHER_PRIVATE_SUBJECT'});}return r;});
 const result=await runProviderCapAlertReductionTrial(f);expect(result).toMatchObject({reason:'CONCURRENT_ALERT_CHANGE',restorationVerified:false,attempts:{alertRestoreWrites:0}});
 expect(JSON.stringify(result)).not.toContain('OTHER_PRIVATE_SUBJECT');expect(f.state().channel.subject_prefix).toBe('OTHER_PRIVATE_SUBJECT');
});
test('failed cap restore prevents raising alert above current cap',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===2000?reply(url,{error:{}},503):original(url,init));
 const result=await runProviderCapAlertReductionTrial(f);expect(result).toMatchObject({reason:'CAP_NOT_RESTORED',restorationVerified:false,finalCapUsdCents:1,attempts:{alertRestoreWrites:0}});expect(f.state().amount).toBe(1);
});
test('failed alert restore is not retried or reported complete',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===alertUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===2000?reply(url,{error:{message:'PRIVATE_ERROR'}},503):original(url,init));
 const result=await runProviderCapAlertReductionTrial(f);expect(result).toMatchObject({reason:'ALERT_RESTORE_NOT_VERIFIED',restorationVerified:false,attempts:{alertRestoreWrites:1}});expect(JSON.stringify(result)).not.toContain('PRIVATE_ERROR');
});
test.each(['multiple','recipients','wrong-id','wrong-amount','wrong-cap'])('unexpected initial %s blocks before claim/mutation',async kind=>{
 const f=fixture();if(kind==='multiple')f.setExtra();if(kind==='recipients')f.setChannel({type:'email',recipients:['PRIVATE@example.invalid']});if(kind==='wrong-id')f.expectedAlertId='other';if(kind==='wrong-amount')f.setAmount(1000);if(kind==='wrong-cap')f.setCap(1000);
 const result=await runProviderCapAlertReductionTrial(f);expect(result.result).toBe('BLOCKED');expect(f.claimAttempt).not.toHaveBeenCalled();expect(f.fetch.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);expect(JSON.stringify(result)).not.toContain('PRIVATE@example.invalid');
});
test('claim must match alert ID/channel hash and is not replayed',async()=>{
 const f=fixture();expect((await runProviderCapAlertReductionTrial(f)).result).toBe('ALERT_AND_CAP_REDUCTION_ROUND_TRIP_PASS');expect((await runProviderCapAlertReductionTrial(f)).reason).toBe('ATTEMPT_NOT_CLAIMED');
 const g=fixture();g.claimAttempt.mockImplementationOnce(async(input:any)=>({...input,claimed:true,attempt:1,notificationChannelSha256:'0'.repeat(64)}));expect((await runProviderCapAlertReductionTrial(g)).reason).toBe('ATTEMPT_NOT_CLAIMED');expect(g.fetch.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
});
test('ambiguous alert write preserves uncertainty even if safely restored',async()=>{
 jest.useFakeTimers();try{
  const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>{if(url===alertUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===1){f.setAmount(1);return new Promise<never>(()=>{});}return original(url,init);});
  const pending=runProviderCapAlertReductionTrial(f);await jest.advanceTimersByTimeAsync(8000);
  expect(await pending).toMatchObject({reason:'ALERT_LOWER_UNCERTAIN',restorationVerified:false,finalAlertUsdCents:2000,capTrial:null,attempts:{alertRestoreWrites:1}});
 }finally{jest.useRealTimers();}
});
test('ambiguous timed-out cap lowering does not raise alert on a possibly transient20 read',async()=>{
 jest.useFakeTimers();try{
  const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>{if(url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===1)return new Promise<never>(()=>{});return original(url,init);});
  const pending=runProviderCapAlertReductionTrial(f);await jest.advanceTimersByTimeAsync(8000);
  expect(await pending).toMatchObject({reason:'CAP_WRITE_UNCERTAIN',restorationVerified:false,finalCapUsdCents:2000,attempts:{alertRestoreWrites:0}});expect(f.state().amount).toBe(1);
 }finally{jest.useRealTimers();}
});
test('cap change during alert restore is reported from fresh final read and never overwritten',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;
 f.fetch.mockImplementation(async(url,init)=>{const r=await original(url,init);if(url===alertUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===2000)f.setCap(2500);return r;});
 expect(await runProviderCapAlertReductionTrial(f)).toMatchObject({result:'BLOCKED',reason:'CONCURRENT_CAP_CHANGE',finalCapUsdCents:2500,restorationVerified:false,finalAlertUsdCents:2000});
 expect(f.state().cap).toBe(2500);expect(f.fetch.mock.calls.filter(([url,init])=>url===capUrl&&init.method==='POST')).toHaveLength(2);
});
