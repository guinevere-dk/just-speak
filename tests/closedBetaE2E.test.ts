let mockGatewayUrl='http://127.0.0.1:3000',mockCredential:string|null=null;
jest.mock('../src/config/gateway',()=>({get GATEWAY_BASE_URL(){return mockGatewayUrl;}}));
jest.mock('react-native',()=>({NativeModules:{BetaCredentials:{getToken:async()=>mockCredential,saveToken:async(t:string)=>{mockCredential=t;},markInvalid:async()=>{}}}}));
jest.mock('expo-sqlite/kv-store',()=>({default:{getItemAsync:async()=>JSON.stringify({acknowledged_version:2})}}));
jest.mock('expo-file-system/legacy',()=>({createUploadTask:jest.fn()}));
import {mkdtempSync,rmSync,readFileSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {createNodeTestDatabase,NodeDatabaseAdapter} from '../src/data/nodeDatabase';
import {getOrCreateLocalProfile} from '../src/data/repository';
import {getAnswerItems,saveAnswerPractice} from '../src/data/answerLearning';
import {BetaStore} from '../src/server/betaStore';
import {mockSafetyConfig} from '../src/server/betaConfig';
import {createGatewayServer,mockBetaUpstream} from '../src/server/gatewayServer';
import {listenLocalHttp} from './helpers/localHttp';
import {ACTIVE_QUESTION_VARIANTS,ACTIVE_QUESTION_FAMILIES} from '../src/data/questions';
import {activateBetaLink} from '../src/services/betaActivationService';
import {ACTIVATION_ORIGIN} from '../src/config/betaActivation';
import {executeLearningPipeline} from '../src/services/learningPipelineService';
import {createGatewayAiProviders} from '../src/ai/adapters/gatewayAiProvider';
import {getBetaParticipation,sendBetaSignal,reportBetaPractice,withdrawBetaParticipation,syncBetaCompletions} from '../src/services/betaParticipationService';
import {AudioAsset} from '../src/domain/types';

test('MOCK E2E: invite → explicit consent → 50 → saved answer → 49 → signal → local practice → restart → withdraw → local preservation',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'just-speak-09a-e2e-'));let store=new BetaStore(join(dir,'ops.sqlite'));
  const db=await createNodeTestDatabase() as NodeDatabaseAdapter;
  const calls:string[]=[],logs:string[]=[];
  let server=createGatewayServer({upstreamMode:'mock',store,safety:mockSafetyConfig(store.path),onLog:s=>logs.push(s),mockUpstream:async(op,input,signal)=>{calls.push(op);return mockBetaUpstream(op,input,signal);}});
  mockGatewayUrl=await listenLocalHttp(server);mockCredential=null;
  const stop=async()=>{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));};
  try{
    const invite=store.createActivation('synthetic-owner'),link=ACTIVATION_ORIGIN+'/activate#ref='+invite.reference;
    const dependencies={request:((url:string,options:any)=>fetch(mockGatewayUrl+new URL(url).pathname,options)) as typeof fetch,save:async(t:string)=>{mockCredential=t;}};
    await expect(activateBetaLink(link,dependencies,false)).rejects.toMatchObject({code:'BETA_CONSENT_REQUIRED'});
    expect(store.list()).toEqual([]);expect(calls).toEqual([]);
    await activateBetaLink(link,dependencies,true);expect(await getBetaParticipation()).toMatchObject({remaining:50,used:0});
    require('expo-file-system/legacy').createUploadTask.mockImplementation((endpoint:string,_uri:string,options:any)=>({cancelAsync:async()=>{},uploadAsync:async()=>{
      const form=new FormData();for(const[k,v]of Object.entries(options.parameters))form.append(k,String(v));
      form.append('file',new Blob([Buffer.from([0,0,0,24,102,116,121,112,77,52,65,32])],{type:'audio/m4a'}),'synthetic.m4a');
      const res=await fetch(endpoint,{method:'POST',headers:options.headers,body:form});return{status:res.status,body:await res.text()};
    }}));
    const user=await getOrCreateLocalProfile(db),variant=ACTIVE_QUESTION_VARIANTS[0],family=ACTIVE_QUESTION_FAMILIES.find(f=>f.id===variant.family_id)!;
    const audio:AudioAsset={id:'synthetic_answer',file_uri:'file:///synthetic.m4a',relative_path:'synthetic.m4a',duration_ms:1000,file_size_bytes:12,mime_type:'audio/m4a',category:'initial_story',state:'verified',created_at:new Date().toISOString()};
    const providers=createGatewayAiProviders(mockGatewayUrl);
    const params={db,userId:user.id,family,variant,audioAsset:audio,providers};
    const answer=await executeLearningPipeline(params),ref=answer.answerGeneration.beta_evaluation!;
    expect(calls).toEqual(['transcription','answer_generation']);expect(answer.practiceAnalysis).toBeNull();
    expect(await getBetaParticipation()).toMatchObject({remaining:49,used:1});
    await executeLearningPipeline(params);expect(calls).toHaveLength(2);
    await sendBetaSignal(ref,{kind:'vote',helpful:false,reason:'invented_facts'});
    const practice={...audio,id:'synthetic_practice',category:'practice_speaking' as const};
    await saveAnswerPractice(db,answer.learningRecord.id,answer.answerVersion.id,practice,false);
    await reportBetaPractice(db,answer.learningRecord.id);
    expect(store.participation.export()[0]).toMatchObject({helpful:false,negative_reason:'invented_facts',speaking_count:1,reading_count:0});
    const path=store.path;await stop();store.close();store=new BetaStore(path);
    server=createGatewayServer({upstreamMode:'mock',store,safety:mockSafetyConfig(path),onLog:s=>logs.push(s)});mockGatewayUrl=await listenLocalHttp(server);
    await syncBetaCompletions(db);expect(await getBetaParticipation()).toMatchObject({used:1,remaining:49});
    const before=await getAnswerItems(db,user.id),assets=await db.getAllAsync('SELECT * FROM audio_assets ORDER BY id');
    await withdrawBetaParticipation();expect(await getBetaParticipation()).toMatchObject({status:'withdrawn'});expect(store.participation.export()).toEqual([]);
    await expect(createGatewayAiProviders(mockGatewayUrl).transcriptionProvider.transcribe({requestId:'after',audioAsset:{uri:audio.file_uri,duration_ms:1000,file_size_bytes:12,mime_type:'audio/m4a'}})).rejects.toMatchObject({code:'AUTH_REVOKED'});
    expect(await getAnswerItems(db,user.id)).toEqual(before);expect(await db.getAllAsync('SELECT * FROM audio_assets ORDER BY id')).toEqual(assets);
    // Saving local practice and its failed telemetry still succeeds after withdrawal.
    await saveAnswerPractice(db,answer.learningRecord.id,answer.answerVersion.id,{...practice,id:'practice_after_withdrawal'},true);
    await expect(reportBetaPractice(db,answer.learningRecord.id)).resolves.toBeUndefined();
    expect((await getAnswerItems(db,user.id))[0]).toMatchObject({reading_count:1,speaking_count:1});
    expect(logs.join('')).not.toContain(mockCredential);expect(logs.join('')).not.toContain(invite.reference);expect(logs.join('')).not.toContain(answer.transcriptRaw.text);
  }finally{await stop();store.close();db.db.close();if(!dir.startsWith(resolve(tmpdir())+sep))throw Error('Unsafe cleanup');rmSync(dir,{recursive:true,force:true});}
});
test('UI keeps separate consent gates, declines without redemption, vector votes, confirmed withdrawal, and local practice boundary',()=>{
  const hook=readFileSync('src/features/settings/useBetaActivation.ts','utf8');
  expect(hook).toContain('setPending(url)');expect(hook).toContain('onAccept:()=>void accept()');
  const notice=readFileSync('src/features/settings/BetaParticipationSection.tsx','utf8');
  for(const label of ['동의하고 베타 시작','참여하지 않기','베타 참여를 철회할까요?'])expect(notice).toContain(label);
  const signal=readFileSync('src/features/notes/FeedbackSignal.tsx','utf8');expect(signal).toContain('icon="thumbs-up"');expect(signal).toContain('icon="thumbs-down"');expect(signal).not.toMatch(/generateAnswer|analyzePractice/);
  const practice=readFileSync('src/features/practice/AnswerPractice.tsx','utf8');expect(practice).not.toMatch(/createGatewayAiProviders|generateAnswer|transcribe/);expect(practice).toContain('void reportBetaPractice');
});
