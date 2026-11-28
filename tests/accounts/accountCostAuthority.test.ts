import {mkdtempSync,rmSync,copyFileSync,renameSync} from 'fs';
import {join,resolve,sep} from 'path';
import {tmpdir} from 'os';
import {createServer,Server} from 'http';
import Database from 'better-sqlite3';
import {SqliteAccountCostAuthority,CostPolicy,SyntheticMeasurement} from '../../src/server/accounts/accountCostAuthority';
import {PRODUCT_AI_MODELS} from '../../src/config/aiModels';
import {listenLocalHttp} from '../helpers/localHttp';

jest.setTimeout(30000);
let root:string,now:number,writer:SqliteAccountCostAuthority,policy:CostPolicy;
const servers:Server[]=[];
const measurement:SyntheticMeasurement={evidence:'SYNTHETIC_ONLY',complete:true,model:PRODUCT_AI_MODELS.answerGeneration,inputTokens:1,outputTokens:1200,audioSeconds:0};
const open=(proof=true,path=join(root,'cost.sqlite'))=>new SqliteAccountCostAuthority(path,root,policy,c=>proof&&c.approvalId==='reviewed-fixture',()=>now);
const approval=()=>{const s=writer.snapshot();return {generation:s.generation,revision:s.revision,approvalId:'reviewed-fixture',changeId:'resume-'+s.revision};};
const reserve=(job:string,amount=1201)=>writer.reserve(writer.reference('account',job,'answer_generation'),'a'.repeat(64),amount);
beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'capacity13-cost-'));now=Date.UTC(2026,10,10);
  policy={dailyMicros:2402,monthlyMicros:3603,perRequestMicros:2000,maxConcurrent:100,validFromMs:now-86400000,validUntilMs:now+90*86400000,inputTokenMicros:1,outputTokenMicros:1,audioSecondMicros:1};
  writer=open();
});
afterEach(async()=>{
  for(const s of servers.splice(0)){s.closeAllConnections();await new Promise<void>(r=>s.close(()=>r()));}
  writer.close();
  if(!resolve(root).startsWith(resolve(tmpdir())+sep)||!root.split(/[\\/]/).at(-1)?.startsWith('capacity13-cost-'))throw Error('UNSAFE_FIXTURE_PATH');
  rmSync(root,{recursive:true,force:true});
});
test.each([10,100])('two local HTTP facades share one writer; %i attempts cannot exceed daily budget',async count=>{
  writer.resume(approval());let calls=0;const urls:string[]=[];
  for(let i=0;i<2;i++){
    const s=createServer((req,res)=>{try{reserve(req.url!.slice(1));calls++;res.end('ok');}catch{res.statusCode=503;res.end('SERVICE_NOT_READY');}});
    servers.push(s);urls.push(await listenLocalHttp(s));
  }
  const results=await Promise.all(Array.from({length:count},(_,i)=>fetch(urls[i%2]+'/job-'+i).then(r=>r.status)));
  expect(results.filter(n=>n===200)).toHaveLength(2);expect(calls).toBe(2);
  expect(writer.snapshot()).toMatchObject({daily:2402,monthly:2402,pending:2,held:true});
});
test('daily and monthly ceilings remain reserved after success; no refund method exists',()=>{
  writer.resume(approval());reserve('one');writer.finish(writer.reference('account','one','answer_generation'),'success');
  reserve('two');writer.finish(writer.reference('account','two','answer_generation'),'success');
  expect(()=>reserve('daily-denied')).toThrow();
  now+=86400000;writer.resume(approval());reserve('three');writer.finish(writer.reference('account','three','answer_generation'),'success');
  expect(()=>reserve('monthly-denied')).toThrow();expect(writer.snapshot()).toMatchObject({daily:1201,monthly:3603,held:true});
});
test('same request and conflicting replay never acquire a second reservation',()=>{
  writer.resume(approval());reserve('same');expect(()=>reserve('same')).toThrow();
  expect(writer.snapshot().monthly).toBe(1201);
  expect(()=>reserve('same',1202)).toThrow();expect(writer.snapshot().held).toBe(true);
});
test('concurrency is separate from daily budget; uncertain results retain slot and HOLD',()=>{
  writer.close();policy={...policy,maxConcurrent:1};writer=open(true,join(root,'concurrency.sqlite'));writer.resume(approval());reserve('first');
  expect(()=>reserve('second')).toThrow();expect(writer.snapshot()).toMatchObject({monthly:1201,pending:1});
  writer.finish(writer.reference('account','first','answer_generation'),'unknown');
  expect(()=>writer.resume(approval())).toThrow();expect(()=>reserve('after-unknown')).toThrow();
  writer.finish(writer.reference('account','first','answer_generation'),'success');
  expect(writer.snapshot()).toMatchObject({held:true,pending:1,monthly:1201});
});
test('startup HOLD, nonce-bound evidence and duplicate writer fencing',()=>{
  const stale=approval();expect(()=>reserve('held')).toThrow();
  expect(()=>writer.resume({...stale,approvalId:'missing'})).toThrow();writer.resume(stale);
  const old=writer;writer=open();expect(()=>old.snapshot()).toThrow();old.close();
  expect(()=>writer.resume(stale)).toThrow();expect(()=>reserve('restart')).toThrow();
  writer.resume(approval());reserve('resumed');
});
test('a previously approved resume cannot reopen a later HOLD or mask clock rollback',()=>{
  const original=approval();writer.resume(original);writer.resume(original);reserve('uncertain');
  writer.finish(writer.reference('account','uncertain','answer_generation'),'unknown');
  expect(()=>writer.resume(original)).toThrow();now-=1;expect(()=>reserve('backward-clock')).toThrow();
});
test('restored old synthetic snapshot remains held without independent approval',()=>{
  writer.close();copyFileSync(join(root,'cost.sqlite'),join(root,'snapshot.sqlite'));
  writer=open();writer.resume(approval());reserve('newer');writer.close();
  writer=open(false,join(root,'snapshot.sqlite'));
  expect(writer.snapshot()).toMatchObject({held:true,monthly:0});
  expect(()=>writer.resume(approval())).toThrow();expect(()=>reserve('stale')).toThrow();
});
test('missing file or policy corruption closes dispatch without inventing replacement rows',()=>{
  writer.resume(approval());const observer=new Database(join(root,'cost.sqlite'));
  observer.prepare('DELETE FROM cost_control').run();observer.close();expect(()=>reserve('corrupt')).toThrow();
  writer.close();writer=open(false,join(root,'fresh.sqlite'));writer.close();renameSync(join(root,'fresh.sqlite'),join(root,'preserved.sqlite'));
  writer=open(false,join(root,'fresh.sqlite'));
  expect(writer.snapshot()).toMatchObject({held:true,monthly:0});expect(()=>writer.resume(approval())).toThrow();
  expect(()=>reserve('missing')).toThrow();
});
test('audit insert failure rolls resume back and poisons the local owner',()=>{
  const observer=new Database(join(root,'cost.sqlite'));observer.exec("CREATE TRIGGER reject_resume BEFORE INSERT ON cost_audit BEGIN SELECT RAISE(ABORT,'synthetic audit failure'); END");
  expect(()=>writer.resume(approval())).toThrow();expect(()=>reserve('blocked')).toThrow();
  expect(observer.prepare('SELECT held FROM cost_control').get()).toEqual({held:1});observer.close();
});
test('clock rollback, expired policy and cross-day unresolved work deny dispatch',()=>{
  writer.resume(approval());reserve('first');now+=86400000;expect(()=>reserve('next-day')).toThrow();
  expect(writer.snapshot().held).toBe(true);
  now=policy.validUntilMs;expect(()=>reserve('expired')).toThrow();
});
test.each([undefined,{...measurement,complete:false},{...measurement,inputTokens:0},{...measurement,outputTokens:1199},{...measurement,model:'unapproved'},
  {...measurement,model:PRODUCT_AI_MODELS.transcription,inputTokens:0,outputTokens:0,audioSeconds:181}])('unverified or incomplete measurements never produce a cheap quote: %#',value=>{
  expect(()=>writer.quote('answer_generation',value as SyntheticMeasurement)).toThrow();expect(writer.snapshot().monthly).toBe(0);
});
test('synthetic full token/schema and complete audio bounds produce integer upper reservations',()=>{
  expect(writer.quote('answer_generation',measurement)).toBe(1201);
  expect(writer.quote('transcription',{evidence:'MOCK_ASR_TIMELINE',complete:true,model:PRODUCT_AI_MODELS.transcription,
    inputTokens:0,outputTokens:0,audioSeconds:1.5,sha256:'a'.repeat(64),bytes:100,reportedMs:1500})).toBe(185);
  expect(()=>writer.quote('answer_generation',{...measurement,inputTokens:10000})).toThrow();
});
