import {mkdtempSync,readFileSync,writeFileSync} from 'fs';
import {join} from 'path';
import {tmpdir} from 'os';
import {createHash,randomUUID} from 'crypto';
import Database from 'better-sqlite3';
import {SqlitePublicAiGate,PublicAiGatePolicy} from '../../src/server/accounts/publicAiGate';
import {FencedPublicCostAuthority,IndependentBudgetWitness,PUBLIC_BUDGET_NAMESPACE} from '../../src/server/accounts/publicCostAuthority';
import {PublicCostMeter,PublicCostPolicy,verifiedPcmDuration,validatePublicCostPolicy} from '../../src/server/accounts/publicCostEnvelope';
import {assertLegacyGatewayMode,publicCostConfig,publicCostMode} from '../../src/server/accounts/publicCostMode';
import {SqliteAccountAiBudget} from '../../src/server/accounts/accountAiBudget';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {openAccountVerificationRuntime} from '../../src/server/accounts/accountVerificationRuntime';
import {createGatewayServer} from '../../src/server/gatewayServer';
import {ServerOpenAiGptTranscribeProvider,ServerOpenAiTerraAnswerGenerationProvider,ServerOpenAiLunaPracticeAnalysisProvider} from '../../src/server/serverOpenAiAdapters';
import {syntheticBudgetConfig} from '../helpers/aiBudgetFixtures';

// IN-MEMORY SYNTHETIC WITNESS ONLY. Not exported to runtime or env config.
class Witness implements IndependentBudgetWitness {
  head:string;calls=0;fail=false;lostAck=false;locked=false;
  constructor(head:string){this.head=head;}
  transact<T>(namespace:string,update:(head:string)=>{next:string;value:T}):T{
    expect(namespace).toBe(PUBLIC_BUDGET_NAMESPACE);
    if(this.fail||this.locked)throw Error('synthetic-unavailable');this.locked=true;
    try{this.calls++;const r=update(this.head);this.head=r.next;if(this.lostAck)throw Error('synthetic-ack-lost');return r.value;}
    finally{this.locked=false;}
  }
}
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const pcm=(seconds=1,rate=16000)=>{const b=Buffer.alloc(44+seconds*rate*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);return b;};
const payload=()=>({model:'gpt-5.6-terra',input:[{role:'system',content:'synthetic-system'},{role:'user',content:'합성 synthetic text'}],store:false,reasoning:{effort:'none'},max_output_tokens:1200,text:{format:{type:'json_schema',name:'fixture',strict:true,schema:{type:'object',properties:{}}}}});
let now:number,root:string,policy:PublicAiGatePolicy,cost:PublicCostPolicy,gate:SqlitePublicAiGate,witness:Witness,authority:FencedPublicCostAuthority;
const roots=()=>mkdtempSync(join(tmpdir(),'public-cost-08-'));
beforeEach(()=>{
 now=Date.UTC(2026,10,8);root=roots();policy={approvalId:'approval_synthetic_08',currency:'USD',validFromMs:now-1,validUntilMs:now+40*86400000,dailyMicros:50000,monthlyMicros:80000,maxConcurrent:2,failureThreshold:2};
 cost={tariffEvidenceSha256:hash('synthetic-NOT-official'),validUntilMs:policy.validUntilMs,maxAudioSeconds:180,maxInputTokens:20000,maxOutputTokens:1200,asrMicrosPerMinute:4500,inputMicrosPerMillion:2500000,outputMicrosPerMillion:12000000,signupsPerHour:2,signupsPerDay:3};
 gate=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,policy,()=>now);
 witness=new Witness(gate.stateDigest());authority=new FencedPublicCostAuthority(gate,witness);
 authority.resume(authority.snapshot().revision,policy.approvalId);
});
afterEach(()=>{gate.close();jest.restoreAllMocks();}); // retain synthetic evidence
const meter=(count=2000)=>new PublicCostMeter(cost,{evidenceSha256:hash('synthetic-full-counter'),count:async()=>count},()=>now);
const publicEnv=()=>({VERORY_PRODUCT_MODE:'PUBLIC',VERORY_PUBLIC_AI_GATE_JSON:JSON.stringify(policy),VERORY_PUBLIC_COST_POLICY_JSON:JSON.stringify(cost),VERORY_BILLING_MODEL:'subscription',VERORY_PLAY_ALLOW_TEST_PURCHASES:'0',VERORY_SUBSCRIPTION_SALES_ENABLED:'0'});

test.each([undefined,'','null','{}','{"dailyMicros":0}'])('PUBLIC missing/corrupt policy %s never falls back to closed test',raw=>{
 expect(()=>publicCostConfig({...publicEnv(),VERORY_PUBLIC_AI_GATE_JSON:raw})).toThrow();
});
test('PUBLIC cannot be silently omitted for production; typo and closed-test downgrade rejected',()=>{
 for(const e of [{BETA_ENV:'production'},{BETA_ENV:'production',VERORY_PRODUCT_MODE:'CLOSED_TEST'},{VERORY_PRODUCT_MODE:'public'}])expect(()=>publicCostMode(e)).toThrow();
 expect(publicCostConfig({})).toBeUndefined();expect(publicCostConfig(publicEnv())?.gate.currency).toBe('USD');
});
test.each([{VERORY_BILLING_MODEL:'credit-packs'},{VERORY_PLAY_ALLOW_TEST_PURCHASES:'1'},{VERORY_CREDIT_PACK_SALES_ENABLED:'1'},{VERORY_SUBSCRIPTION_SALES_ENABLED:'1'},{VERORY_SUBSCRIPTION_SALES_ENABLED:undefined}])('PUBLIC product conflict is rejected without enabling sales: %p',change=>{
 expect(()=>publicCostConfig({...publicEnv(),...change})).toThrow('PUBLIC_PRODUCT_CONFLICT');
});
test('actual runtime stops before credential/platform/store initialization when independent witness is absent',()=>{
 expect(()=>openAccountVerificationRuntime(publicEnv())).toThrow('PUBLIC_INDEPENDENT_WITNESS_REQUIRED');
 expect(()=>openAccountVerificationRuntime({...publicEnv(),VERORY_PUBLIC_COST_POLICY_JSON:'{}'})).toThrow('PUBLIC_COST_POLICY_INVALID');
 expect(()=>openAccountVerificationRuntime(publicEnv(),{witness,counter:undefined as any})).toThrow('PUBLIC_TOKEN_COUNTER_REQUIRED');
});
test('legacy paid entry and public generic fallback fail before listener/provider',()=>{
 expect(()=>assertLegacyGatewayMode('live')).toThrow('LEGACY_PAID_AI_DISABLED');expect(()=>assertLegacyGatewayMode('mock')).not.toThrow();
 expect(()=>createGatewayServer({publicMode:true,upstreamMode:'live',openAiKey:'synthetic'})).toThrow('PUBLIC_AUTHORITY_REQUIRED');
 expect(()=>new ServerOpenAiGptTranscribeProvider({publicMode:true,isLiveCallAuthorized:true,apiKey:'synthetic'})).toThrow('PUBLIC_AUTHORITY_REQUIRED');
});
test('real legacy entry module rejects live mode at startup',()=>{
 const prior=process.env.OPENAI_UPSTREAM_MODE;process.env.OPENAI_UPSTREAM_MODE='live';
 try{jest.isolateModules(()=>expect(()=>require('../../src/server/runGateway')).toThrow('LEGACY_PAID_AI_DISABLED'));}
 finally{if(prior===undefined)delete process.env.OPENAI_UPSTREAM_MODE;else process.env.OPENAI_UPSTREAM_MODE=prior;}
});
test('PUBLIC cannot substitute another local SQLite for the independent authority',()=>{
 expect(()=>new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,syntheticBudgetConfig(now),()=>now,gate,meter())).toThrow('PUBLIC_BUDGET_REQUIRED');
});
test('same namespace, same DB workers share money and concurrency; no per-service aggregate fiction',()=>{
 const other=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,policy,()=>now),a=new FencedPublicCostAuthority(other,witness);
 try{authority.reserve(hash('first'),10000);a.reserve(hash('second'),10000);expect(()=>a.reserve(hash('third'),1)).toThrow('CONCURRENCY');authority.finish(hash('first'),'success');a.reserve(hash('third'),1);expect(authority.snapshot()).toMatchObject({pending:2,monthlyReservedMicros:20001});}finally{other.close();}
});
test('another root cannot mint another independent service budget',()=>{
 const r=roots(),second=new SqlitePublicAiGate(join(r,'public-ai-gate.sqlite'),r,policy,()=>now);
 try{expect(()=>new FencedPublicCostAuthority(second,witness)).toThrow('RECONCILIATION');}finally{second.close();}
});
test('older full SQLite restore is rejected by the independently retained head before spending',()=>{
 gate.close();const old=readFileSync(join(root,'public-ai-gate.sqlite'));
 gate=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,policy,()=>now);authority=new FencedPublicCostAuthority(gate,witness);
 authority.reserve(hash('spent'),1234);authority.finish(hash('spent'),'success');
 const restored=roots();writeFileSync(join(restored,'public-ai-gate.sqlite'),old);
 const stale=new SqlitePublicAiGate(join(restored,'public-ai-gate.sqlite'),restored,policy,()=>now);
 try{expect(()=>new FencedPublicCostAuthority(stale,witness)).toThrow('RECONCILIATION');expect(authority.snapshot().monthlyReservedMicros).toBe(1234);}finally{stale.close();}
});
test('restart with current independent head preserves pending liability and replay denial',()=>{
 authority.reserve(hash('restart'),10000);gate.close();gate=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,policy,()=>now);authority=new FencedPublicCostAuthority(gate,witness);
 expect(authority.reserve(hash('restart'),10000)).toBe(false);expect(authority.snapshot()).toMatchObject({pending:1,monthlyReservedMicros:10000});
});
test('missing witness or lost acknowledgement prevents a dispatch and poisons that owner',()=>{
 witness.fail=true;expect(()=>authority.reserve(hash('a'),100)).toThrow('RECONCILIATION');expect(gate.snapshot().monthlyReservedMicros).toBe(0);
 witness.fail=false;expect(()=>authority.reserve(hash('b'),100)).toThrow('RECONCILIATION');
 authority=new FencedPublicCostAuthority(gate,witness);witness.lostAck=true;
 expect(()=>authority.reserve(hash('c'),100)).toThrow('RECONCILIATION');expect(gate.snapshot()).toMatchObject({pending:1,monthlyReservedMicros:100});
});
test('no-op or asynchronous witness cannot be mistaken for a durable acknowledgement',()=>{
 for(const transact of [()=>undefined,()=>Promise.resolve(true)])expect(()=>new FencedPublicCostAuthority(gate,{transact} as any)).toThrow('RECONCILIATION');
});
test('daily/monthly limits and failure settlement cannot return spent liability',()=>{
 authority.reserve(hash('a'),50000);authority.finish(hash('a'),'failure');expect(()=>authority.reserve(hash('b'),1)).toThrow('CAP');
 now+=86400000;authority.resume(authority.snapshot().revision,policy.approvalId);authority.reserve(hash('c'),30000);authority.finish(hash('c'),'success');
 expect(()=>authority.reserve(hash('d'),1)).toThrow('CAP');expect(authority.snapshot()).toMatchObject({reason:'monthly_cap',monthlyReservedMicros:80000});
});
test('unknown and conflicting terminal outcomes halt; duplicate completion cannot release twice',()=>{
 authority.reserve(hash('a'),1);authority.finish(hash('a'),'unknown');expect(()=>authority.resume(authority.snapshot().revision,policy.approvalId)).toThrow();
 authority.finish(hash('a'),'success');authority.finish(hash('a'),'success');expect(authority.snapshot().pending).toBe(0);
 authority.finish(hash('a'),'failure');expect(authority.snapshot().reason).toBe('outcome_conflict');expect(()=>authority.resume(authority.snapshot().revision,policy.approvalId)).toThrow();
});
test('new UID admission shares hourly/daily counters, restart does not reset them',()=>{
 authority.admitSignup(2,3);authority.admitSignup(2,3);expect(()=>authority.admitSignup(2,3)).toThrow('SIGNUP_RATE');
 now+=3600000;authority.admitSignup(2,3);expect(()=>authority.admitSignup(2,3)).toThrow('SIGNUP_RATE');
 gate.close();gate=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,policy,()=>now);authority=new FencedPublicCostAuthority(gate,witness);
 expect(()=>authority.admitSignup(2,3)).toThrow('SIGNUP_RATE');
});
test('actual account creation hook limits distinct verified UIDs while existing account login remains available',async()=>{
 const store=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now,()=>authority.admitSignup(2,3));
 let subject='synthetic-uid-a';
 const proof={tokenId:'token_synthetic',sessionId:'install_synthetic',expiresAtMs:now+86400000};
 const service=new AccountSessionService(store,{verify:async()=>({provider:'firebase',issuer:'https://securetoken.google.com/verory',subject,expiresAtMs:now+86400000,authenticatedAtMs:now})},()=>proof,()=>now);
 const login=async()=>{const request='areq_'+randomUUID(),revision=service.challenge(undefined,request).revision;return service.exchange(undefined,request,'synthetic',revision);};
 try{await login();await login();subject='synthetic-uid-b';await login();subject='synthetic-uid-c';await expect(login()).rejects.toThrow();
  const db=new Database(join(root,'accounts.sqlite'),{readonly:true});try{expect((db.prepare('SELECT COUNT(*) n FROM accounts').get() as any).n).toBe(2);}finally{db.close();}
 }finally{store.close();}
});
test('server PCM sample count rejects duration/header lies, compressed containers and extra bytes',()=>{
 expect(verifiedPcmDuration(pcm(61),180)).toBe(61);
 for(const audio of [Buffer.from('0000ftypM4A '),pcm(181),Buffer.concat([pcm(),Buffer.from([0])])])expect(()=>verifiedPcmDuration(audio,180)).toThrow();
 const bad=pcm();bad.writeUInt32LE(999,28);expect(()=>verifiedPcmDuration(bad,180)).toThrow();
 const m=meter();expect(m.maximumCharge(m.audio(pcm(61)))).toBe(9000);
});
test('full request counter receives schema/system/non-ASCII; exact server quote is single use',async()=>{
 const count=jest.fn(async()=>2000),m=new PublicCostMeter(cost,{evidenceSha256:hash('fixture'),count},()=>now),wire=JSON.stringify(payload());
 const e=await m.generation(wire);expect(count).toHaveBeenCalledWith(wire,undefined);expect(m.maximumCharge(e)).toBe(19400);
 expect(()=>m.maximumCharge(e)).toThrow('MEASUREMENT');expect(()=>m.maximumCharge({...e})).toThrow('MEASUREMENT');
});
test.each([NaN,Infinity,-1,1.5,20001])('invalid or excess input token count %s blocks quote',async count=>{
 await expect(meter(count).generation(JSON.stringify(payload()))).rejects.toThrow('TOKENS');
});
test('alternate model, output enlargement, tools, tariff underpricing/expiry reject before dispatch',async()=>{
 for(const change of [{model:'gpt-5.6-luna'},{max_output_tokens:1201},{tools:[]},{previous_response_id:'not-allowed'}])await expect(meter().generation(JSON.stringify({...payload(),...change}))).rejects.toThrow();
 for(const change of [{asrMicrosPerMinute:1},{maxInputTokens:272001},{inputMicrosPerMillion:2},{maxOutputTokens:0}])expect(()=>validatePublicCostPolicy({...cost,...change})).toThrow();
 now=cost.validUntilMs;expect(()=>meter().audio(pcm())).toThrow('EXPIRED');
});
test('reported successful usage above measured reservation or missing model/units requires reconciliation',()=>{
 const m=meter(),event={modelId:'gpt-5.6-terra',providerModelId:'gpt-5.6-terra',usage:{inputTokens:2000,outputTokens:1200}};
 expect(()=>m.assertSuccessfulUsage(event,19400)).not.toThrow();
 expect(()=>m.assertSuccessfulUsage({...event,usage:{inputTokens:2001,outputTokens:1200}},19400)).toThrow('EXCEEDS');
 expect(()=>m.assertSuccessfulUsage({...event,providerModelId:null},19400)).toThrow('UNPROVEN');
 expect(()=>m.assertSuccessfulUsage(event,undefined)).toThrow('UNPROVEN');
});
test('actual provider adapter counts frozen payload then admits once before fake fetch; no redirects or retry',async()=>{
 const m=meter(),charge:number[]=[],fetchSpy=jest.spyOn(global,'fetch').mockResolvedValue(new Response('{}',{status:400}));
 const provider=new ServerOpenAiTerraAnswerGenerationProvider({publicMode:true,publicCostMeter:m,apiKey:'synthetic-only',isLiveCallAuthorized:true,betaBeforeDispatch:e=>{const n=m.maximumCharge(e!);authority.reserveEnvelope(hash('provider'),n,e!);charge.push(n);},betaTelemetry:{context:{} as any,log:()=>{}}});
 await expect(provider.generateAnswer({requestId:'fixture',promptEn:'Test',originalStoryText:'synthetic',requestedStyle:'simple'} as any)).rejects.toThrow();
 expect(fetchSpy).toHaveBeenCalledTimes(1);expect(charge).toEqual([19400]);expect(fetchSpy.mock.calls[0][1]).toMatchObject({redirect:'error'});
 expect(JSON.parse(fetchSpy.mock.calls[0][1]!.body as string).max_output_tokens).toBe(1200);
});
test('invalid audio and disabled analysis send no provider request',async()=>{
 const fetchSpy=jest.spyOn(global,'fetch').mockRejectedValue(Error('should-not-fetch'));
 const config={publicMode:true,publicCostMeter:meter(),apiKey:'synthetic',isLiveCallAuthorized:true,betaBeforeDispatch:()=>{},betaTelemetry:{context:{} as any,log:()=>{}}};
 await expect(new ServerOpenAiGptTranscribeProvider(config).transcribe({requestId:'fixture',audioBuffer:Buffer.from('0000ftypM4A '),audioAsset:{duration_ms:1}} as any)).rejects.toThrow();
 await expect(new ServerOpenAiLunaPracticeAnalysisProvider(config).analyzePractice({} as any)).rejects.toThrow('PUBLIC_ANALYSIS_DISABLED');expect(fetchSpy).not.toHaveBeenCalled();
});
test('successful callback without fenced reservation cannot dispatch even valid audio',async()=>{
 const fetchSpy=jest.spyOn(global,'fetch').mockRejectedValue(Error('should-not-fetch'));
 const provider=new ServerOpenAiGptTranscribeProvider({publicMode:true,publicCostMeter:meter(),apiKey:'synthetic',isLiveCallAuthorized:true,betaBeforeDispatch:()=>{},betaTelemetry:{context:{} as any,log:()=>{}}});
 await expect(provider.transcribe({requestId:'fixture',audioBuffer:pcm(),audioAsset:{duration_ms:1}} as any)).rejects.toThrow();expect(fetchSpy).not.toHaveBeenCalled();
});
test('actual account budget and provider retain failure liability, different UIDs share same authority',async()=>{
 const m=meter(),config=syntheticBudgetConfig(now);config.currency='USD';config.dailyCapMicros=100000;config.perRequestCapMicros=20000;
 config.operations.transcription.upperBoundMicros=10000;config.operations.transcription.maxInputBytes=4*1024*1024;config.operations.answer_generation.upperBoundMicros=20000;
 const b=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,config,()=>now,authority,m);
 const fetchSpy=jest.spyOn(global,'fetch').mockResolvedValue(new Response('{}',{status:400}));
 try{
  for(const account of ['new-uid-1','new-uid-2']){
   const provider=new ServerOpenAiGptTranscribeProvider({publicMode:true,publicCostMeter:m,apiKey:'synthetic',isLiveCallAuthorized:true,betaBeforeDispatch:e=>{if(!b.reserve(account,'job','transcription',hash('input'),e!))throw Error('replay');},betaTelemetry:{context:{} as any,log:line=>b.observe(account,'job','transcription',JSON.parse(line))}});
   await expect(provider.transcribe({requestId:'fixture',audioBuffer:pcm(61),audioAsset:{duration_ms:1}} as any)).rejects.toThrow();
  }
  expect(fetchSpy).toHaveBeenCalledTimes(2);expect(authority.snapshot()).toMatchObject({monthlyReservedMicros:18000,pending:0,reason:'failure_burst'});
  expect(()=>b.reserve('new-uid-3','job','transcription',hash('input'),m.audio(pcm()))).toThrow('PAUSED');
  expect(()=>b.reserve('forged','job','transcription',hash('input'),{model:'gpt-transcribe',inputBytes:100,maxOutputTokens:0})).toThrow('MEASUREMENT');
 }finally{b.close();}
});
