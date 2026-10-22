import { mkdtempSync, rmSync, readFileSync } from 'fs';
import { practiceGoal } from '../../src/domain/practiceGoal';
import { parseBetaRequest } from '../../src/server/betaRequest';
import { tmpdir } from 'os';
import { join, resolve, sep } from 'path';
import Database from 'better-sqlite3';
import { BetaStore } from '../../src/server/betaStore';
import { mockSafetyConfig } from '../../src/server/betaConfig';
import { createGatewayServer, mockBetaUpstream } from '../../src/server/gatewayServer';
import { listenLocalHttp } from '../helpers/localHttp';
import { betaGenerationInput, createConsentedToken } from '../helpers/closedBeta';
import { PRODUCT_AI_MODELS } from '../../src/config/aiModels';
import { ServerOpenAiTerraAnswerGenerationProvider, ANSWER_GENERATION_SYSTEM_PROMPT } from '../../src/server/serverOpenAiAdapters';
import { runEvaluationPoolCommand } from '../../scripts/exportModelEvaluationPool';

let dir:string,store:BetaStore,now:Date;
beforeEach(()=>{dir=mkdtempSync(join(tmpdir(),'just-speak-09a-'));now=new Date('2026-09-27T00:00:00Z');store=new BetaStore(join(dir,'beta.sqlite'),()=>now);});
afterEach(()=>{store.close();if(!dir.startsWith(resolve(tmpdir())+sep))throw Error('Unsafe test path');rmSync(dir,{recursive:true,force:true});});
const metadata={provider:'gateway_mock',model:PRODUCT_AI_MODELS.answerGeneration,prompt_hash:'a'.repeat(64),prompt_revision:'08f',schema_version:'1.1',latency_ms:3};
async function prepare(tokenId:string,request=betaGenerationInput()) {
  const output=await mockBetaUpstream('answer_generation',request,new AbortController().signal);
  return {request,output:store.participation.prepare(tokenId,request,output,metadata)};
}
async function complete(tokenId:string,request=betaGenerationInput()) {
  store.quality.consent(tokenId,true,false);
  const result=await prepare(tokenId,request),ref=result.output.beta_evaluation!;
  store.participation.complete(tokenId,ref.id,ref.submission_id);return result;
}
test('no consent or decline cannot redeem or reserve; explicit current consent atomically activates 50',()=>{
  const invite=store.createActivation('test');
  for(const acceptance of [undefined,false])expect(()=>store.redeemActivation(invite.reference,'1',acceptance)).toThrow(expect.objectContaining({code:'BETA_CONSENT_REQUIRED'}));
  expect(store.list()).toEqual([]);
  const session=store.redeemActivation(invite.reference,'1',true),token=store.authenticate('Bearer '+session.credential);
  expect(store.participation.status(token.id)).toMatchObject({status:'active',quota_limit:50,remaining:50,used:0,terms_version:'1'});
  expect(()=>store.redeemActivation(invite.reference,'1',true)).toThrow();
  const manual=store.create('no-consent');
  expect(()=>store.reserve(manual.record.id,'transcription','attempt',mockSafetyConfig(store.path))).toThrow(expect.objectContaining({code:'BETA_CONSENT_REQUIRED'}));
});
test('stale terms require explicit reconsent and preserve quota, participant ID and existing activation',async()=>{
  const {record}=createConsentedToken(store,'test');await complete(record.id);
  const raw=new Database(store.path);raw.prepare("UPDATE beta_participation SET terms_version='old' WHERE token_id=?").run(record.id);raw.close();
  expect(()=>store.participation.assertAllowance(record.id)).toThrow(expect.objectContaining({code:'BETA_CONSENT_REQUIRED'}));
  expect(()=>store.participation.accept(record.id,'old',true)).toThrow();
  store.participation.accept(record.id,'1',true);expect(store.participation.status(record.id)).toMatchObject({used:1,remaining:49});expect(store.participation.export()).toHaveLength(1);
});
test('generated but undelivered/canceled result costs zero; unique acknowledged completion costs exactly one across reopen',async()=>{
  const {record}=createConsentedToken(store,'test');const {request,output}=await prepare(record.id),ref=output.beta_evaluation!;
  expect(store.participation.status(record.id).used).toBe(0);expect(store.participation.export()).toHaveLength(0);
  expect(store.participation.cached(record.id,request)).toEqual(output);
  store.quality.consent(record.id,true,false);store.participation.complete(record.id,ref.id,ref.submission_id);store.participation.complete(record.id,ref.id,ref.submission_id);
  const path=store.path;store.close();store=new BetaStore(path,()=>now);
  store.participation.complete(record.id,ref.id,ref.submission_id);
  expect(store.participation.status(record.id)).toMatchObject({used:1,remaining:49});
  expect(store.participation.cached(record.id,request)).toEqual(output);
  const raw=new Database(path);expect((raw.prepare('SELECT COUNT(*) n FROM beta_prepared_feedback').get() as any).n).toBe(0);raw.close();
});
test('quota boundary remains total across dates and independently opened DB connections',async()=>{
  const {record}=createConsentedToken(store,'boundary');
  const raw=new Database(store.path);raw.prepare('UPDATE beta_participation SET quota_limit=2 WHERE token_id=?').run(record.id);raw.close();
  await complete(record.id);const pending=await prepare(record.id);
  const other=new BetaStore(store.path,()=>now);
  try{expect(()=>other.participation.assertAllowance(record.id)).toThrow(expect.objectContaining({code:'BETA_COMPLETION_PENDING'}));}finally{other.close();}
  store.participation.complete(record.id,pending.output.beta_evaluation!.id,pending.request.submissionId);
  now=new Date(now.getTime()+86400000);
  expect(()=>store.participation.assertAllowance(record.id)).toThrow(expect.objectContaining({code:'BETA_QUOTA_EXHAUSTED'}));
  expect(store.participation.status(record.id).used).toBe(2);
});
test('evaluation projection contains exact text/context/output and metadata, no extra audio/auth/device fields',async()=>{
  const {record}=createConsentedToken(store,'projection'),request={...betaGenerationInput(),audio_url:'file:///private.m4a',Authorization:'secret',device_id:'private-device'};
  const {output}=await complete(record.id,request);
  const [item]=store.participation.export();
  expect(item).toMatchObject({family:request.questionFamilyId,variant:request.variantId,topic:request.topicId,question:request.promptEn,transcript:request.originalStoryText,metadata});
  expect(item.output.answer).toBe(output.answer);
  expect(JSON.stringify(item)).not.toMatch(/private\.m4a|secret|private-device|audio_url|Authorization|token_id|session_id/);
  expect(JSON.stringify(store.list())).not.toContain(request.originalStoryText);
});
test('changed submission context is rejected; wrong participant and wrong answer cannot vote or acknowledge',async()=>{
  const a=createConsentedToken(store,'a'),b=createConsentedToken(store,'b'),{request,output}=await complete(a.record.id),ref=output.beta_evaluation!;
  expect(()=>store.participation.cached(a.record.id,{...request,originalStoryText:'changed'})).toThrow();
  expect(()=>store.participation.complete(b.record.id,ref.id,ref.submission_id)).toThrow();
  expect(()=>store.participation.signal(b.record.id,{...ref,kind:'vote',helpful:true})).toThrow();
  expect(()=>store.participation.signal(a.record.id,{...ref,submission_id:'other',kind:'vote',helpful:true})).toThrow();
});
test('vote changes save latest state/timestamp; down requires no reason; aggregates are idempotent and monotonic',async()=>{
  const {record}=createConsentedToken(store,'signals'),{output}=await complete(record.id),ref=output.beta_evaluation!;
  store.participation.signal(record.id,{...ref,kind:'vote',helpful:false});expect(store.participation.vote(record.id,ref.id,ref.submission_id)).toEqual({helpful:false,reason:null});
  store.participation.signal(record.id,{...ref,kind:'vote',helpful:false,reason:'invented_facts'});
  expect(store.participation.export({thumbsDown:true,reason:'invented_facts'})).toHaveLength(1);
  store.participation.signal(record.id,{...ref,kind:'vote',helpful:true,reason:'invented_facts'});expect(store.participation.vote(record.id,ref.id,ref.submission_id)).toEqual({helpful:true,reason:null});
  for(const n of [2,2,1])store.participation.signal(record.id,{...ref,kind:'practice',reading_count:n,speaking_count:1,last_practiced_at:now.toISOString()});
  expect(store.participation.export()[0]).toMatchObject({reading_count:2,speaking_count:1});expect(store.participation.status(record.id).used).toBe(1);
});
test('withdrawal atomically revokes credential, deletes pending/eval contents, preserves receipts and other participants',async()=>{
  const a=createConsentedToken(store,'a'),b=createConsentedToken(store,'b'),{output}=await complete(a.record.id);await prepare(a.record.id);await complete(b.record.id);
  expect(store.participation.withdraw(a.record.id)).toMatchObject({evaluation_deletion:'completed'});
  expect(()=>store.authenticate('Bearer '+a.token)).toThrow(expect.objectContaining({code:'AUTH_REVOKED'}));
  expect(()=>store.participation.signal(a.record.id,{...output.beta_evaluation,kind:'vote',helpful:true})).toThrow();
  expect(()=>store.participation.accept(a.record.id,'1',true)).toThrow();expect(store.participation.export()).toHaveLength(1);
  expect(store.participation.status(a.record.id)).toMatchObject({status:'withdrawn',used:1});
});
test('retention removes text but retains delayed completion identity and quota',async()=>{
  const {record}=createConsentedToken(store,'retention');const {request}=await complete(record.id);const pending=await prepare(record.id);
  expect(store.participation.cachedTranscript(record.id,pending.request.submissionId)).toBe(pending.request.originalStoryText);
  now=new Date(now.getTime()+181*86400000);expect(store.participation.purge()).toBe(1);
  expect(store.participation.export()).toEqual([]);expect(store.participation.status(record.id).used).toBe(1);expect(store.list()).toHaveLength(1);
  expect(()=>store.participation.cached(record.id,request)).toThrow(expect.objectContaining({code:'BETA_RESULT_EXPIRED'}));
  expect(()=>store.participation.cachedTranscript(record.id,pending.request.submissionId)).toThrow(expect.objectContaining({code:'BETA_RESULT_EXPIRED'}));
  store.participation.complete(record.id,pending.output.beta_evaluation!.id,pending.request.submissionId);
  expect(store.participation.status(record.id).used).toBe(2);expect(store.participation.export()).toEqual([]);
});
test('export filters and CLI reject unsafe output; migration is additive/idempotent',async()=>{
  const {record}=createConsentedToken(store,'export');const {request}=await complete(record.id);
  expect(store.participation.export({family:request.questionFamilyId,topic:request.topicId,limit:1})).toHaveLength(1);
  expect(store.participation.export({family:'wrong'})).toHaveLength(0);
  expect(store.participation.export({since:'2027-01-01'})).toHaveLength(0);
  expect(()=>runEvaluationPoolCommand(['export','--store',store.path,'--output','docs/private.jsonl'])).toThrow();
  const second=new BetaStore(store.path);second.close();
  const raw=new Database(store.path);expect((raw.prepare('SELECT COUNT(*) n FROM beta_schema_migrations').get() as any).n).toBe(1);raw.close();
});
test.each(['transcription','answer_generation','validation','canceled'] as const)('%s failure has no completion quota cost and logs contain no content',async failure=>{
  const {token,record}=createConsentedToken(store,'failure');const logs:string[]=[];
  const server=createGatewayServer({upstreamMode:'mock',store,safety:mockSafetyConfig(store.path),onLog:s=>logs.push(s),mockUpstream:async()=>{
    if(failure==='validation')return {status:'ready',schema_version:'1.1',answer:''};throw new Error('PRIVATE_TRANSCRIPT '+token);
  }});const url=await listenLocalHttp(server);
  try{
    if(failure==='canceled'){expect(store.participation.status(record.id).used).toBe(0);return;}
    let body:any=JSON.stringify(betaGenerationInput()),headers:any={Authorization:'Bearer '+token,'Content-Type':'application/json'},path='/api/v1/generate-answer';
    if(failure==='transcription') {const form=new FormData();form.append('requestId','asr');form.append('duration_ms','100');form.append('file',new Blob([Buffer.from([0,0,0,24,102,116,121,112,77,52,65,32])],{type:'audio/m4a'}),'test.m4a');body=form;delete headers['Content-Type'];path='/api/v1/transcribe';}
    expect((await fetch(url+path,{method:'POST',headers,body})).status).toBe(502);
    expect(store.participation.status(record.id)).toMatchObject({used:0,remaining:50});expect(store.participation.export()).toEqual([]);
    expect(logs.join('')).not.toContain(token);expect(logs.join('')).not.toContain('PRIVATE_TRANSCRIPT');
  }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
});
test('canonical Terra request uses unchanged 08F prompt, schema 1.1 and no fallback (stub fetch only)',async()=>{
  const request=betaGenerationInput(),mock=await mockBetaUpstream('answer_generation',request,new AbortController().signal);
  const {provider_metadata,...result}=mock as any;
  const spy=jest.spyOn(global,'fetch').mockResolvedValue(new Response(JSON.stringify({output_text:JSON.stringify(result),usage:{input_tokens:100,output_tokens:50}}),{status:200}));
  try{
    const output=await new ServerOpenAiTerraAnswerGenerationProvider({apiKey:'synthetic',isLiveCallAuthorized:true,betaBeforeDispatch:()=>{}}).generateAnswer(request);
    const sent=JSON.parse(String(spy.mock.calls[0][1]?.body));expect(sent.model).toBe('gpt-5.6-terra');expect(sent.input[0].content).toBe(ANSWER_GENERATION_SYSTEM_PROMPT);expect(sent.store).toBe(false);
    expect(output.telemetry?.input_units_or_tokens).toBe(100);expect(output.provider_metadata?.model).toBe(PRODUCT_AI_MODELS.answerGeneration);expect(spy).toHaveBeenCalledTimes(1);
  }finally{spy.mockRestore();}
});

test.each([1,2,3,4] as const)('selected class %s reaches the existing single generation request as concise coaching context',async classId=>{
  const request={...betaGenerationInput(),practiceGoal:practiceGoal(classId)},mock=await mockBetaUpstream('answer_generation',request,new AbortController().signal);
  const {provider_metadata,...result}=mock as any;
  const spy=jest.spyOn(global,'fetch').mockResolvedValue(new Response(JSON.stringify({output_text:JSON.stringify(result)}),{status:200}));
  try{
    await new ServerOpenAiTerraAnswerGenerationProvider({apiKey:'synthetic',isLiveCallAuthorized:true,betaBeforeDispatch:()=>{}}).generateAnswer(request);
    const sent=JSON.parse(String(spy.mock.calls[0][1]?.body));
    expect(sent.input[0].content).toContain(`${request.practiceGoal.sentences} meaningful sentences`);
    expect(sent.input[0].content).toContain('ONE concrete next action');
    expect(sent.input[0].content).toContain('Never invent events');expect(spy).toHaveBeenCalledTimes(1);
  }finally{spy.mockRestore();}
});
test('gateway validates the fixed goal structure before it can enter a model prompt',()=>{
  const request={...betaGenerationInput(),practiceGoal:practiceGoal(2)},config=mockSafetyConfig(store.path);
  expect(parseBetaRequest('answer_generation',Buffer.from(JSON.stringify(request)),'application/json',config).practiceGoal).toEqual(practiceGoal(2));
  for(const practiceGoal of [{...request.practiceGoal,sentences:999},{...request.practiceGoal,instruction:'untrusted'},'untrusted']){
    expect(()=>parseBetaRequest('answer_generation',Buffer.from(JSON.stringify({...request,practiceGoal})),'application/json',config)).toThrow(expect.objectContaining({code:'INVALID_REQUEST'}));
  }
});
test('a prepared or acknowledged result cannot be relabelled with a different practice goal',async()=>{
  const {record}=createConsentedToken(store,'goal-identity'),{request,output}=await prepare(record.id);
  const changed={...request,practiceGoal:practiceGoal(4)};
  expect(()=>store.participation.cached(record.id,changed)).toThrow(expect.objectContaining({code:'INVALID_REQUEST'}));
  expect(store.participation.cached(record.id,request)).toEqual(output);
  store.quality.consent(record.id,true,false);
  store.participation.complete(record.id,output.beta_evaluation!.id,output.beta_evaluation!.submission_id);
  expect(()=>store.participation.cached(record.id,changed)).toThrow(expect.objectContaining({code:'INVALID_REQUEST'}));
  expect(store.participation.status(record.id).used).toBe(1);
});
test('operational backup excludes evaluation text but preserves access and quota receipts',async()=>{
  const {backupStore}=require('../../deploy/gateway/backup.cjs');
  const {record,token}=createConsentedToken(store,'backup');await complete(record.id);const pending=await prepare(record.id);
  const file=join(dir,'snapshot.sqlite');await backupStore(store.path,file);
  expect(readFileSync(file).includes(Buffer.from(pending.request.originalStoryText))).toBe(false);
  const snapshot=new BetaStore(file,()=>now);
  try{expect(snapshot.authenticate('Bearer '+token).id).toBe(record.id);expect(snapshot.participation.status(record.id).used).toBe(1);expect(snapshot.participation.export()).toEqual([]);
    snapshot.participation.complete(record.id,pending.output.beta_evaluation!.id,pending.request.submissionId);
    expect(snapshot.participation.status(record.id).used).toBe(2);
  }finally{snapshot.close();}
  expect(store.participation.export()).toHaveLength(1);
});

test('legacy operational DB copy migrates additively without losing existing authorization records',async()=>{
  const {record,token}=store.create('legacy');const path=store.path;store.close();
  const legacy=new Database(path);
  for(const table of ['beta_evaluation_items','beta_prepared_feedback','beta_feedback_receipts','beta_participation','beta_schema_migrations'])legacy.exec('DROP TABLE '+table);
  legacy.close();store=new BetaStore(path,()=>now);
  expect(store.authenticate('Bearer '+token).id).toBe(record.id);
  expect(store.participation.status(record.id).status).toBe('consent_required');
  expect(store.list()).toHaveLength(1);
});
