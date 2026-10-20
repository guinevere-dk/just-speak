import Database from 'better-sqlite3';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { migrateDatabase, CURRENT_SCHEMA_VERSION } from '../src/data/migrations';
import { dismissQualityConsentPrompt, getQualityConsent, getQualitySignal, saveQualitySignal, setQualityConsent, uploadQualityCaseIfConsented } from '../src/services/qualitySignalService';
import { readFileSync } from 'fs';

jest.mock('../src/services/playAccessService',()=>({getOrBootstrapBetaAccess:async()=> 'jmb_'+'a'.repeat(43)}));
jest.mock('../src/services/aiDataDisclosure',()=>({requireCurrentDisclosure:async()=>{},aiDataDisclosure:{readVersion:async()=>1}}));

async function fixture(){
  const raw=new Database(':memory:'),db=new NodeDatabaseAdapter(raw);await migrateDatabase(db);
  const variant=await db.getFirstAsync<any>('SELECT v.*,f.topic,f.title_ko FROM question_variants v JOIN question_families f ON f.id=v.family_id LIMIT 1');
  const t='2026-09-28T09:00:00Z';
  await db.runAsync('INSERT INTO local_profiles VALUES(?,?,?,?)',['quality_user','Tester',t,t]);
  await db.runAsync('INSERT INTO user_question_notes VALUES(?,?,?,?,?)',['note_q','quality_user',variant.family_id,t,t]);
  await db.runAsync('INSERT INTO audio_assets VALUES(?,?,?,?,?,?,?,?,?)',['audio_q','file:///private/recording.m4a','recordings/recording.m4a',1234,256,'audio/m4a','initial_story','verified',t]);
  await db.runAsync('INSERT INTO answer_versions VALUES(?,?,?,?,?,?,?)',['av_q','note_q','A tailored script.',1,'ai_generated','simple',t]);
  const output={schema_version:'1.1',status:'ready',answer:'A tailored script.',question_alignment:'on_question',
    feedback_cards:[{type:'next_practice',title_ko:'다음 연습',message_ko:'한 문장을 더 말해 보세요.'}],expressions:[],provider_metadata:{provider:'openai',model:'gpt-5.6-terra',style:'simple'}};
  await db.runAsync('INSERT INTO question_learning_records VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',['learning_audio_q','note_q',variant.id,'audio_q','av_q',null,null,'My real transcript.',JSON.stringify(output),'null',t,t]);
  await db.runAsync(`INSERT INTO quality_case_metadata(submitted_answer_id,topic_id,topic_display_name,question_family_id,question_family_display_name,
    question_variant_id,question_snapshot,question_variant_version,asr_provider,asr_model,answer_provider,answer_model,prompt_hash,prompt_version,
    feedback_schema_version,app_version,app_version_code,asr_latency_ms,generation_latency_ms,input_tokens,output_tokens,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,['learning_audio_q',variant.topic,'주제',variant.family_id,variant.title_ko,variant.id,variant.prompt_en,
      variant.variant_version,'openai','gpt-transcribe','openai','gpt-5.6-terra','a'.repeat(64),'08f','1.1','1.0.0-beta.5-play.4',16,10,20,30,40,t]);
  return {raw,db};
}

afterEach(()=>jest.restoreAllMocks());

test('v8 database preserves the v7 quality foundation and defaults both improvement consents OFF',async()=>{
  const {raw,db}=await fixture();
  expect(CURRENT_SCHEMA_VERSION).toBe(8);expect((await db.getFirstAsync<any>('PRAGMA user_version'))?.user_version).toBe(8);
  expect(await getQualityConsent(db,'quality_user')).toMatchObject({text_allowed:0,audio_allowed:0,first_prompt_state:'pending'});
  expect(await db.getFirstAsync<any>('SELECT COUNT(*) n FROM question_learning_records')).toEqual({n:1});raw.close();
});

test('consent OFF keeps core result and makes no quality upload',async()=>{
  const {raw,db}=await fixture(),fetchSpy=jest.spyOn(global,'fetch');
  expect(await uploadQualityCaseIfConsented(db,'quality_user','learning_audio_q')).toBe(false);
  expect(fetchSpy).not.toHaveBeenCalled();expect(await db.getFirstAsync<any>('SELECT answer_generation_json FROM question_learning_records WHERE id=?',['learning_audio_q'])).not.toBeNull();raw.close();
});

test('text consent uploads the associated case; audio consent still sends no raw audio',async()=>{
  const {raw,db}=await fixture(),requests:any[]=[];
  jest.spyOn(global,'fetch').mockImplementation(async(input,init)=>{requests.push({url:String(input),body:String(init?.body||'')});return new Response('{}',{status:200,headers:{'content-type':'application/json'}});});
  await setQualityConsent(db,'quality_user',true,true,'allowed');expect(await uploadQualityCaseIfConsented(db,'quality_user','learning_audio_q')).toBe(true);
  const payload=requests.find(r=>r.url.endsWith('/quality/case')).body;
  expect(payload).toContain('My real transcript.');expect(payload).toContain('gpt-transcribe');expect(payload).toContain('gpt-5.6-terra');expect(payload).toContain('"prompt_hash"');
  expect(payload).not.toMatch(/file:\/\/|recordings\/|audio_bytes|Authorization|integrity_token/);raw.close();
});

test('thumb reaction is one mutable local signal, reason is single-choice, and causes zero AI calls',async()=>{
  const {raw,db}=await fixture(),urls:string[]=[];
  jest.spyOn(global,'fetch').mockImplementation(async input=>{urls.push(String(input));return new Response('{}',{status:200,headers:{'content-type':'application/json'}});});
  await setQualityConsent(db,'quality_user',true,false,'allowed');urls.length=0;
  await saveQualitySignal(db,'quality_user','learning_audio_q',false,'missed_issue');await saveQualitySignal(db,'quality_user','learning_audio_q',true,null);
  expect(await getQualitySignal(db,'learning_audio_q')).toMatchObject({helpful:1,reason_code:null});
  expect(await db.getFirstAsync<any>('SELECT COUNT(*) n FROM quality_signals')).toEqual({n:1});
  expect(urls.every(url=>url.includes('/api/v1/quality/'))).toBe(true);expect(urls.some(url=>/transcribe|generate-answer|analyze-practice/.test(url))).toBe(false);raw.close();
});

test('quality upload failure never removes reaction or Answer Note; dismiss is one-time and reversible in Settings',async()=>{
  const {raw,db}=await fixture();jest.spyOn(global,'fetch').mockRejectedValue(new Error('offline'));
  await setQualityConsent(db,'quality_user',true,false,'allowed');await saveQualitySignal(db,'quality_user','learning_audio_q',false,'other');
  expect(await getQualitySignal(db,'learning_audio_q')).toMatchObject({helpful:0,reason_code:'other'});
  await dismissQualityConsentPrompt(db,'quality_user');expect((await getQualityConsent(db,'quality_user')).first_prompt_state).toBe('dismissed');
  await setQualityConsent(db,'quality_user',false,false);expect((await getQualityConsent(db,'quality_user')).text_allowed).toBe(0);
  expect(await db.getFirstAsync<any>('SELECT id FROM question_learning_records WHERE id=?',['learning_audio_q'])).not.toBeNull();raw.close();
});

test('production UI exposes compact whole-result feedback and separate optional text choice and no unsupported audio pre-consent',()=>{
  const feedback=readFileSync('src/features/notes/FeedbackSignal.tsx','utf8'),settings=readFileSync('src/features/settings/QualityImprovementSection.tsx','utf8');
  for(const copy of ['이 피드백 어땠나요?','도움됐어요','아쉬워요','매일 오픽 개선에 도움을 주시겠어요?','나중에','허용'])expect(feedback).toContain(copy);
  for(const reason of ['내 말을 잘못 이해했어요','사실과 다른 내용이 생겼어요','전사가 잘못됐어요','추천 대본이 마음에 안 들어요'])expect(readFileSync('src/config/qualitySignal.ts','utf8')).toContain(reason);
  expect(settings).toContain('학습 데이터 사용 허용');expect(settings).toContain('음성 원본은 품질 개선 자료로 수집하지 않습니다');expect(settings).not.toContain('quality-audio-consent');expect(settings).toContain('disabled={disabled}');
  expect(feedback).not.toMatch(/generateAnswer|transcribe|analyzePractice/);
});
