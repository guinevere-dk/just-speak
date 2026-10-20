import Database from 'better-sqlite3';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { join, resolve, sep } from 'path';
import { tmpdir } from 'os';
import { BetaStore } from '../../src/server/betaStore';
import { betaGenerationInput, createConsentedToken } from '../helpers/closedBeta';
import { runQualityExportCommand } from '../../scripts/exportQualityCases';
import { createGatewayServer, mockBetaUpstream } from '../../src/server/gatewayServer';
import { PRODUCT_AI_MODELS } from '../../src/config/aiModels';
import { mockSafetyConfig } from '../../src/server/betaConfig';
import { listenLocalHttp } from '../helpers/localHttp';

const clock=()=>new Date('2026-09-28T10:00:00.000Z');
const qualityCase=(id='learning_audio_1')=>({schema_version:'1.0',submitted_answer_id:id,created_at:'2026-09-28T09:00:00.000Z',
  question:{topic_id:'travel',topic_display_name:'여행',family_id:'travel_memorable',family_display_name:'기억에 남는 여행 장소 묘사',variant_id:'travel_memorable_v1',text:'Tell me about a memorable place.'},
  answer:{transcript:'I visited Fatima with my wife.',recording_duration_ms:12345,original_recording_local:true},
  ai_config:{asr_provider:'openai',asr_model:'gpt-transcribe',answer_provider:'openai',answer_model:'gpt-5.6-terra',prompt_hash:'a'.repeat(64),prompt_version:'08f',feedback_schema_version:'1.1',app_version:'1.0.0-beta.5-play.4',app_version_code:16},
  ai_output:{practice_script:'The most memorable place I visited was Fatima.',feedback_cards:[{type:'next_practice',title_ko:'다음 연습',message_ko:'장소의 모습을 덧붙이세요.'}],takeaway_expressions:[]},
  operational:{asr_latency_ms:100,generation_latency_ms:200,input_tokens:20,output_tokens:30,asr_retry_count:0,generation_retry_count:0,success_state:'success'}});

let dir:string,store:BetaStore;
beforeEach(()=>{dir=mkdtempSync(join(tmpdir(),'verory-quality-'));store=new BetaStore(join(dir,'gateway.sqlite'),clock);});
afterEach(()=>{store.close();if(!dir.startsWith(resolve(tmpdir())+sep))throw Error('unsafe');rmSync(dir,{recursive:true,force:true});});

test('consent is optional, defaults off, and does not control core beta access',()=>{
  const issued=createConsentedToken(store,'quality');
  expect(store.quality.status(issued.record.id)).toMatchObject({text_allowed:false,audio_allowed:false});
  expect(()=>store.quality.saveCase(issued.record.id,qualityCase())).toThrow();
  expect(store.participation.status(issued.record.id).status).toBe('active');
  store.quality.consent(issued.record.id,true,false);
  expect(store.participation.status(issued.record.id).status).toBe('active');
});

test('normal AI completion without quality consent creates quota receipt but no improvement content',async()=>{
  const {record}=createConsentedToken(store,'no-quality'),request=betaGenerationInput();
  const generated=await mockBetaUpstream('answer_generation',request,new AbortController().signal);
  const output=store.participation.prepare(record.id,request,generated,{provider:'gateway_mock',model:PRODUCT_AI_MODELS.answerGeneration,
    prompt_hash:'a'.repeat(64),prompt_revision:'08f',schema_version:'1.1',latency_ms:1});
  store.participation.complete(record.id,output.beta_evaluation!.id,output.beta_evaluation!.submission_id);
  expect(store.participation.status(record.id).used).toBe(1);expect(store.participation.export()).toEqual([]);expect(store.quality.export()).toEqual([]);
});

test('one stable case and one mutable signal are stored; practice is joined without extra case rows',()=>{
  const {record}=createConsentedToken(store,'quality');store.quality.consent(record.id,true,false);
  store.quality.saveCase(record.id,qualityCase());store.quality.saveCase(record.id,qualityCase());
  store.quality.saveSignal(record.id,{submitted_answer_id:'learning_audio_1',helpful:false,reason_code:'transcription_error'});
  store.quality.saveSignal(record.id,{submitted_answer_id:'learning_audio_1',helpful:true,reason_code:null});
  store.quality.savePractice(record.id,{submitted_answer_id:'learning_audio_1',reading_count:2,speaking_count:1,practice_attempt_count:3,latest_practice_at:'2026-09-28T09:30:00Z'});
  expect(store.quality.export()).toHaveLength(1);
  expect(store.quality.export()[0]).toMatchObject({submitted_answer_id:'learning_audio_1',helpful:true,feedback_reason:null,reading_count:2,speaking_count:1,practice_attempt_count:3});
});

test('audio consent is only eligibility; raw audio and secrets are rejected and never exported',()=>{
  const {record}=createConsentedToken(store,'quality');store.quality.consent(record.id,true,true);
  expect(store.quality.status(record.id).audio_allowed).toBe(true);
  expect(()=>store.quality.saveCase(record.id,{...qualityCase(),audio_bytes:'secret'})).toThrow();
  store.quality.saveCase(record.id,qualityCase());
  const text=JSON.stringify(store.quality.export());
  expect(text).not.toMatch(/audio_bytes|file_uri|Authorization|integrity_token|credential|jmb_/i);
  expect(text).toContain('recording_duration_ms');
});

test('revocation stops collection and removes improvement copies without revoking VERORY access',()=>{
  const issued=createConsentedToken(store,'quality');store.quality.consent(issued.record.id,true,false);store.quality.saveCase(issued.record.id,qualityCase());
  store.quality.consent(issued.record.id,false,false);
  expect(store.quality.export()).toEqual([]);expect(()=>store.quality.saveCase(issued.record.id,qualityCase('learning_2'))).toThrow();
  expect(store.authenticate('Bearer '+issued.token).id).toBe(issued.record.id);
});

test('answer deletion removes its quality copy and export remains consent-filtered',()=>{
  const a=createConsentedToken(store,'a'),b=createConsentedToken(store,'b');
  store.quality.consent(a.record.id,true,false);store.quality.saveCase(a.record.id,qualityCase());
  expect(store.quality.export()).toHaveLength(1);store.quality.deleteCase(a.record.id,'learning_audio_1');expect(store.quality.export()).toEqual([]);
  expect(()=>store.quality.saveCase(b.record.id,qualityCase('learning_b'))).toThrow();
});

test('developer export writes stable consented JSONL/CSV/manifest with review-ready fields',()=>{
  store.close();
  const root=resolve('.local-beta'),stamp='quality-export-test-'+process.pid,path=join(root,stamp),db=join(root,stamp+'.sqlite');
  mkdirSync(root,{recursive:true});
  const local=new BetaStore(db,clock);const {record}=createConsentedToken(local,'export');local.quality.consent(record.id,true,false);local.quality.saveCase(record.id,qualityCase());local.close();
  try{
    const result=runQualityExportCommand(['--store',db,'--output',path],clock);expect(result.count).toBe(1);
    const jsonl=readFileSync(join(path,'cases.jsonl'),'utf8'),manifest=readFileSync(join(path,'manifest.json'),'utf8');
    expect(jsonl).toContain('selected_for_review');expect(jsonl).not.toMatch(/jmb_|integrity_token|audio_bytes/);expect(manifest).toContain('quality_improvement_consent=true');
  }finally{rmSync(path,{recursive:true,force:true});rmSync(db,{force:true});store=new BetaStore(join(dir,'gateway.sqlite'),clock);}
});

test('quality endpoint requires the existing install credential and never becomes anonymous ingestion',async()=>{
  const issued=createConsentedToken(store,'endpoint'),server=createGatewayServer({upstreamMode:'mock',store,safety:mockSafetyConfig(store.path)}),url=await listenLocalHttp(server);
  try{
    expect((await fetch(url+'/api/v1/quality/consent',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"text_allowed":true,"audio_allowed":false}'})).status).toBe(401);
    const headers={'Content-Type':'application/json',Authorization:'Bearer '+issued.token};
    expect((await fetch(url+'/api/v1/quality/consent',{method:'POST',headers,body:'{"text_allowed":true,"audio_allowed":false}'})).status).toBe(200);
    expect((await fetch(url+'/api/v1/quality/case',{method:'POST',headers,body:JSON.stringify(qualityCase())})).status).toBe(200);
    expect(store.quality.export()).toHaveLength(1);
  }finally{server.closeAllConnections();await new Promise<void>(resolveClose=>server.close(()=>resolveClose()));}
});


const qualityCounts = (raw: Database.Database, participantId: string) => Object.fromEntries(
  ['quality_consents','quality_cases','quality_signals','quality_practice_summaries','beta_evaluation_items']
    .map(table => [table, (raw.prepare(`SELECT COUNT(*) n FROM ${table} WHERE participant_id=?`).get(participantId) as {n:number}).n])
);
function saveQualityFixture(tokenId: string, id = 'learning_audio_1') {
  store.quality.consent(tokenId,true,false);
  store.quality.saveCase(tokenId,qualityCase(id));
  store.quality.saveSignal(tokenId,{submitted_answer_id:id,helpful:false,reason_code:'transcription_error'});
  store.quality.savePractice(tokenId,{submitted_answer_id:id,reading_count:2,speaking_count:1,practice_attempt_count:3});
}
async function saveLegacyFixture(tokenId: string, acknowledge: boolean) {
  const request=betaGenerationInput(),generated=await mockBetaUpstream('answer_generation',request,new AbortController().signal);
  const output=store.participation.prepare(tokenId,request,generated,{provider:'gateway_mock',model:PRODUCT_AI_MODELS.answerGeneration,
    prompt_hash:'a'.repeat(64),prompt_revision:'08f',schema_version:'1.1',latency_ms:1});
  if(acknowledge)store.participation.complete(tokenId,output.beta_evaluation!.id,output.beta_evaluation!.submission_id);
  return {request,output};
}

test('beta withdrawal deletes every owned evaluation copy durably while preserving receipts and other participants',async()=>{
  const a=createConsentedToken(store,'withdraw-a'),b=createConsentedToken(store,'withdraw-b');
  saveQualityFixture(a.record.id);saveQualityFixture(b.record.id,'learning_b');
  const completed=await saveLegacyFixture(a.record.id,true),pending=await saveLegacyFixture(a.record.id,false);
  const raw=new Database(store.path);
  try{
    const participantId=(raw.prepare('SELECT participant_id FROM beta_participation WHERE token_id=?').get(a.record.id) as {participant_id:string}).participant_id;
    expect(qualityCounts(raw,participantId)).toEqual({quality_consents:1,quality_cases:1,quality_signals:1,quality_practice_summaries:1,beta_evaluation_items:1});
    expect(store.participation.withdraw(a.record.id)).toMatchObject({status:'withdrawn',evaluation_deletion:'completed'});
    expect(qualityCounts(raw,participantId)).toEqual({quality_consents:0,quality_cases:0,quality_signals:0,quality_practice_summaries:0,beta_evaluation_items:0});
    expect((raw.prepare('SELECT COUNT(*) n FROM beta_prepared_feedback WHERE token_id=?').get(a.record.id) as {n:number}).n).toBe(0);
    expect((raw.prepare('SELECT COUNT(*) n FROM beta_feedback_receipts WHERE token_id=?').get(a.record.id) as {n:number}).n).toBe(1);
    expect(store.participation.status(a.record.id)).toMatchObject({status:'withdrawn',used:1});
    expect(()=>store.authenticate('Bearer '+a.token)).toThrow(expect.objectContaining({code:'AUTH_REVOKED'}));
    expect(()=>store.quality.consent(a.record.id,true,false)).toThrow();
    expect(()=>store.quality.saveCase(a.record.id,qualityCase('late'))).toThrow();
    expect(()=>store.quality.saveSignal(a.record.id,{submitted_answer_id:'learning_audio_1',helpful:true})).toThrow();
    expect(()=>store.quality.savePractice(a.record.id,{submitted_answer_id:'learning_audio_1',reading_count:3,speaking_count:1,practice_attempt_count:4})).toThrow();
    expect(()=>store.participation.complete(a.record.id,pending.output.beta_evaluation!.id,pending.request.submissionId)).toThrow();
    expect(()=>store.participation.complete(a.record.id,completed.output.beta_evaluation!.id,completed.request.submissionId)).toThrow();
    expect(store.quality.export().map(item=>item.submitted_answer_id)).toEqual(['learning_b']);
    expect(store.authenticate('Bearer '+b.token).id).toBe(b.record.id);
    expect(store.participation.withdraw(a.record.id)).toMatchObject({evaluation_deletion:'completed'});
    expect(raw.pragma('foreign_key_check')).toEqual([]);
    const path=store.path;store.close();store=new BetaStore(path,clock);
    expect(qualityCounts(raw,participantId)).toEqual({quality_consents:0,quality_cases:0,quality_signals:0,quality_practice_summaries:0,beta_evaluation_items:0});
    expect(store.quality.export().map(item=>item.submitted_answer_id)).toEqual(['learning_b']);
    expect(store.participation.status(a.record.id).used).toBe(1);
  }finally{raw.close();}
});

test('withdrawal failure rolls back all deletion and revocation instead of reporting completed deletion',async()=>{
  const a=createConsentedToken(store,'withdraw-rollback');saveQualityFixture(a.record.id);
  await saveLegacyFixture(a.record.id,true);await saveLegacyFixture(a.record.id,false);
  const raw=new Database(store.path);
  try{
    const participantId=(raw.prepare('SELECT participant_id FROM beta_participation WHERE token_id=?').get(a.record.id) as {participant_id:string}).participant_id;
    const before=qualityCounts(raw,participantId);
    raw.exec("CREATE TRIGGER synthetic_withdraw_failure BEFORE UPDATE OF revoked_at ON beta_tokens BEGIN SELECT RAISE(ABORT,'SYNTHETIC_WITHDRAW_FAILURE'); END");
    expect(()=>store.participation.withdraw(a.record.id)).toThrow('SYNTHETIC_WITHDRAW_FAILURE');
    expect(qualityCounts(raw,participantId)).toEqual(before);
    expect(store.participation.status(a.record.id)).toMatchObject({status:'active',used:1});
    expect(store.authenticate('Bearer '+a.token).id).toBe(a.record.id);
    expect(store.quality.export()).toHaveLength(1);
    expect((raw.prepare('SELECT COUNT(*) n FROM beta_prepared_feedback WHERE token_id=?').get(a.record.id) as {n:number}).n).toBe(1);
    raw.exec('DROP TRIGGER synthetic_withdraw_failure');
    expect(store.participation.withdraw(a.record.id)).toMatchObject({evaluation_deletion:'completed'});
    expect(qualityCounts(raw,participantId)).toEqual({quality_consents:0,quality_cases:0,quality_signals:0,quality_practice_summaries:0,beta_evaluation_items:0});
  }finally{raw.close();}
});

test.each(['withdrawn','revoked','stale-terms'] as const)('quality export and late writes reject %s participants even if historical content remains',state=>{
  const a=createConsentedToken(store,'historical-a'),b=createConsentedToken(store,'historical-b');
  saveQualityFixture(a.record.id);saveQualityFixture(b.record.id,'learning_b');
  const raw=new Database(store.path);
  try{
    // Simulate rows left by an older runtime; an export must not make them eligible.
    if(state==='withdrawn')raw.prepare('UPDATE beta_participation SET withdrawn_at=? WHERE token_id=?').run(clock().toISOString(),a.record.id);
    if(state==='revoked')raw.prepare('UPDATE beta_tokens SET revoked_at=? WHERE id=?').run(clock().toISOString(),a.record.id);
    if(state==='stale-terms')raw.prepare("UPDATE beta_participation SET terms_version='old' WHERE token_id=?").run(a.record.id);
    expect((raw.prepare('SELECT COUNT(*) n FROM quality_cases').get() as {n:number}).n).toBe(2);
    expect(store.quality.export().map(item=>item.submitted_answer_id)).toEqual(['learning_b']);
    expect(()=>store.quality.saveCase(a.record.id,qualityCase('late'))).toThrow();
    expect(()=>store.quality.consent(a.record.id,true,false)).toThrow();
    expect(store.authenticate('Bearer '+b.token).id).toBe(b.record.id);
  }finally{raw.close();}
});

test('HTTP beta withdrawal confirms deletion only after all quality rows are gone and rejects late uploads',async()=>{
  const a=createConsentedToken(store,'http-withdraw');saveQualityFixture(a.record.id);
  const server=createGatewayServer({upstreamMode:'mock',store,safety:mockSafetyConfig(store.path)}),url=await listenLocalHttp(server);
  const headers={'Content-Type':'application/json',Authorization:'Bearer '+a.token};
  try{
    const response=await fetch(url+'/api/v1/beta/withdraw',{method:'POST',headers,body:JSON.stringify({confirmed:true})});
    expect(response.status).toBe(200);expect(await response.json()).toMatchObject({status:'withdrawn',evaluation_deletion:'completed'});
    const raw=new Database(store.path);
    try{for(const table of ['quality_consents','quality_cases','quality_signals','quality_practice_summaries'])expect((raw.prepare(`SELECT COUNT(*) n FROM ${table}`).get() as {n:number}).n).toBe(0);}finally{raw.close();}
    expect(store.quality.export()).toEqual([]);
    expect((await fetch(url+'/api/v1/quality/case',{method:'POST',headers,body:JSON.stringify(qualityCase('late-http'))})).status).toBe(403);
  }finally{server.closeAllConnections();await new Promise<void>(done=>server.close(()=>done()));}
});
