import {mkdtempSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {createHash} from 'crypto';
import Database from 'better-sqlite3';
import {SqlitePublicAiGate,PublicAiGatePolicy,publicAiGatePolicyFromEnv} from '../../src/server/accounts/publicAiGate';
import {SqliteAccountAiBudget} from '../../src/server/accounts/accountAiBudget';
import {syntheticBudgetConfig} from '../helpers/aiBudgetFixtures';
const ref=(s:string)=>createHash('sha256').update(s).digest('hex');
let root:string,now:number,p:PublicAiGatePolicy,gate:SqlitePublicAiGate;
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'public-ops-07-'));now=Date.UTC(2026,10,8);p={approvalId:'approval_synthetic',currency:'XTS',validFromMs:now-86400000,validUntilMs:Date.UTC(2027,0,1),dailyMicros:100,monthlyMicros:150,maxConcurrent:2,failureThreshold:2};gate=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,p,()=>now);});
afterEach(()=>gate.close()); // Preserve this task's synthetic evidence; no existing data deletion.
const resume=()=>gate.resume(gate.snapshot().revision,p.approvalId);
test('new/empty DB is paused; missing or malformed explicit policy never silently enables public mode',()=>{
 expect(publicAiGatePolicyFromEnv({})).toBeUndefined();for(const raw of ['null','{}','false','{"dailyMicros":0}'])expect(()=>publicAiGatePolicyFromEnv({VERORY_PUBLIC_AI_GATE_JSON:raw})).toThrow();
 expect(()=>gate.reserve(ref('x'),10)).toThrow('PUBLIC_AI_PAUSED');expect(gate.snapshot().monthlyReservedMicros).toBe(0);
});
test('shared connections serialize account-independent concurrency, terminal completion releases only a slot',()=>{
 resume();const other=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,p,()=>now);
 try{gate.reserve(ref('a'),20);other.reserve(ref('b'),20);expect(()=>gate.reserve(ref('c'),20)).toThrow('PUBLIC_AI_CONCURRENCY');gate.finish(ref('a'),'success');expect(other.reserve(ref('c'),20)).toBe(true);expect(other.snapshot()).toMatchObject({pending:2,monthlyReservedMicros:60});}finally{other.close();}
});
test('daily denial is durable across connection/restart; does not debit rejected work',()=>{
 resume();gate.reserve(ref('a'),100);gate.finish(ref('a'),'success');expect(()=>gate.reserve(ref('b'),1)).toThrow('PUBLIC_AI_CAP');gate.close();gate=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,p,()=>now);
 expect(gate.snapshot()).toMatchObject({paused:true,reason:'daily_cap',dailyReservedMicros:100});expect(resume).toThrow();now+=86400000;resume();gate.reserve(ref('b'),50);
});
test('month cap spans UTC days; a new day cannot return prior liability',()=>{
 resume();gate.reserve(ref('a'),100);gate.finish(ref('a'),'success');now+=86400000;gate.reserve(ref('b'),50);gate.finish(ref('b'),'failure');expect(()=>gate.reserve(ref('c'),1)).toThrow('PUBLIC_AI_CAP');expect(gate.snapshot().reason).toBe('monthly_cap');now+=86400000;expect(resume).toThrow();
 now=Date.UTC(2026,11,1);resume();expect(gate.reserve(ref('c'),1)).toBe(true);
});
test('duplicate admission/completion cannot debit twice or double-release a slot',()=>{
 resume();gate.reserve(ref('a'),20);expect(gate.reserve(ref('a'),20)).toBe(false);expect(()=>gate.reserve(ref('a'),21)).toThrow('PUBLIC_AI_REPLAY_CONFLICT');gate.finish(ref('a'),'success');gate.finish(ref('a'),'success');expect(gate.snapshot()).toMatchObject({pending:0,monthlyReservedMicros:20});
});
test('unknown timeout/crash remains pending across restart; no time-based reset or automatic recovery',()=>{
 resume();gate.reserve(ref('a'),20);gate.finish(ref('a'),'unknown');gate.close();now+=86400000;gate=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,p,()=>now);
 expect(gate.snapshot()).toMatchObject({paused:true,pending:1,monthlyReservedMicros:20});expect(resume).toThrow();gate.finish(ref('a'),'success');resume();expect(gate.snapshot().monthlyReservedMicros).toBe(20);
});
test('consecutive failures stop new calls; recovery requires current revision and approved operator action',()=>{
 resume();for(const id of ['a','b']){gate.reserve(ref(id),10);gate.finish(ref(id),'failure');}expect(gate.snapshot().reason).toBe('failure_burst');
 expect(()=>gate.resume(0,p.approvalId)).toThrow();expect(()=>gate.resume(gate.snapshot().revision,'approval_wrong')).toThrow();resume();expect(gate.snapshot()).toMatchObject({paused:false,monthlyReservedMicros:20});
});
test('emergency stop is seen by other connection, existing success persists without replay',()=>{
 resume();gate.reserve(ref('a'),20);const other=new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,p,()=>now);
 try{other.halt();expect(()=>gate.reserve(ref('b'),10)).toThrow('PUBLIC_AI_PAUSED');expect(resume).toThrow();gate.finish(ref('a'),'success');resume();expect(gate.reserve(ref('a'),20)).toBe(false);}finally{other.close();}
});
test('conflicting terminal evidence permanently holds; snapshots contain aggregates only',()=>{
 resume();gate.reserve(ref('secret-account'),20);gate.finish(ref('secret-account'),'success');gate.finish(ref('secret-account'),'failure');expect(resume).toThrow();const json=JSON.stringify(gate.snapshot());expect(json).not.toContain('secret-account');expect(json).not.toContain(ref('secret-account'));expect(json).toContain('not_sent');
});
test('clock rollback, expired approval and policy changes cannot reset durable spending',()=>{
 resume();gate.reserve(ref('a'),20);now--;expect(()=>gate.reserve(ref('b'),20)).toThrow('CLOCK');now=p.validUntilMs;expect(()=>gate.reserve(ref('b'),20)).toThrow('APPROVAL');expect(()=>new SqlitePublicAiGate(join(root,'public-ai-gate.sqlite'),root,{...p,monthlyMicros:1000},()=>now)).toThrow('CONFLICT');
});
test.each([NaN,Infinity,-1,0,Number.MAX_SAFE_INTEGER+1])('reject invalid money %s without mutation',amount=>{
 resume();expect(()=>gate.reserve(ref('a'),amount)).toThrow();expect(gate.snapshot().monthlyReservedMicros).toBe(0);
});
test('overflow-safe subtraction blocks huge reservation and 80% warning is observable',()=>{
 resume();gate.reserve(ref('a'),80);expect(gate.snapshot().alerts).toContain('daily_80_percent');expect(()=>gate.reserve(ref('b'),Number.MAX_SAFE_INTEGER)).toThrow('PUBLIC_AI_CAP');expect(gate.snapshot().monthlyReservedMicros).toBe(80);
});
test('budget callback integrates gate: paused gate prevents dispatch; old budget conservatively remains reserved',()=>{
 const config=syntheticBudgetConfig(now),budget=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,config,()=>now,gate),envelope={model:'gpt-5.6-terra',inputBytes:100,maxOutputTokens:1200};
 try{expect(()=>budget.reserve('account','job','answer_generation',ref('payload'),envelope)).toThrow('PUBLIC_AI_PAUSED');resume();expect(budget.reserve('account','job','answer_generation',ref('payload'),envelope)).toBe(false);expect(budget.reserve('account','second','answer_generation',ref('payload'),envelope)).toBe(true);
 budget.observe('account','second','answer_generation',{event:'beta_upstream_attempt',operation:'answer_generation',modelId:'gpt-5.6-terra',upstreamMode:'live',outcome:'success',usage:{inputTokens:100,outputTokens:100}});expect(gate.snapshot()).toMatchObject({pending:0,monthlyReservedMicros:20});
 const db=new Database(join(root,'ai-budget.sqlite'),{readonly:true});try{expect((db.prepare('SELECT reserved_micros v FROM ai_budget_days').get() as {v:number}).v).toBe(40);}finally{db.close();}
 }finally{budget.close();}
});
