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
