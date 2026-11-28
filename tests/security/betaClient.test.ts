import { createConsentedToken, betaGenerationInput } from '../helpers/closedBeta';
jest.mock('expo-file-system/legacy',() => ({createUploadTask:jest.fn()}));
jest.mock('react-native',() => ({Platform:{OS:'android'},NativeModules:{BetaCredentials:{getToken:jest.fn(),getStatus:jest.fn(),saveToken:jest.fn(),markInvalid:jest.fn(),clearToken:jest.fn()}}}));
import { randomBytes } from 'crypto';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { listenLocalHttp } from '../helpers/localHttp';
import { createGatewayAiProviders } from '../../src/ai/adapters/gatewayAiProvider';
import { GatewayTransport } from '../../src/ai/adapters/gatewayTransport';
import { GatewayError } from '../../src/ai/contracts/gatewayError';
import { betaCredentialStore } from '../../src/services/betaCredentialStore';
import { createGatewayServer } from '../../src/server/gatewayServer';
import { BetaStore } from '../../src/server/betaStore';
import { mockSafetyConfig } from '../../src/server/betaConfig';
import { createNodeTestDatabase, NodeDatabaseAdapter } from '../../src/data/nodeDatabase';
import { getOrCreateLocalProfile } from '../../src/data/repository';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS } from '../../src/data/questions';
import { executeLearningPipeline } from '../../src/services/learningPipelineService';
import { executeRecallAnalysisPipeline } from '../../src/services/recallAnalysisService';
import { recallFixture } from '../helpers/recallFixture';
import { testGatewayAccess } from '../helpers/testGatewayAccess';

const audio={requestId:'synthetic',audioAsset:{uri:'file:///synthetic.m4a',duration_ms:1000,file_size_bytes:24,mime_type:'audio/m4a'}};
beforeEach(() => jest.clearAllMocks());

test('missing credential blocks ASR before native upload and both JSON operations before fetch',async () => {
  const fetchSpy=jest.spyOn(global,'fetch');
  const p=createGatewayAiProviders('http://127.0.0.1:3000',{...testGatewayAccess,getAccessToken:async () => null});
  try {
    await expect(p.transcriptionProvider.transcribe(audio)).rejects.toMatchObject({code:'AUTH_REQUIRED'});
    await expect(p.answerGenerationProvider.generateAnswer({} as any)).rejects.toMatchObject({code:'AUTH_REQUIRED'});
    await expect(p.practiceAnalysisProvider.analyzePractice({} as any)).rejects.toMatchObject({code:'AUTH_REQUIRED'});
    expect(require('expo-file-system/legacy').createUploadTask).not.toHaveBeenCalled();expect(fetchSpy).not.toHaveBeenCalled();
  } finally {fetchSpy.mockRestore();}
});
test('client accepts only allowlisted errors, hides raw diagnostics and persists revoked status without exposing token',async () => {
  const rejected=jest.fn().mockResolvedValue(undefined);
  const transport=new GatewayTransport({gatewayBaseUrl:'http://localhost:3000',onAccessRejected:rejected});
  await expect(transport.decode(403,JSON.stringify({error_code:'AUTH_REVOKED',message:'SQL and raw upstream payload',stack:'secret'}))).rejects.toMatchObject({code:'AUTH_REVOKED',message:'베타 이용 권한이 종료됐어요. 저장된 학습 기록은 계속 볼 수 있어요.'});
  expect(rejected).toHaveBeenCalledWith('revoked');
  await expect(transport.decode(500,'<html>raw error</html>')).rejects.toMatchObject({code:'CONNECTION_ERROR'});
  expect(() => new GatewayTransport({gatewayBaseUrl:'http://example.com'}).url('/api/v1/access')).toThrow(GatewayError);
  expect(new GatewayTransport({gatewayBaseUrl:'https://assigned-host.example'}).url('/api/v1/access')).toBe('https://assigned-host.example/api/v1/access');
  expect(new GatewayTransport({gatewayBaseUrl:'http://127.0.0.1:3000'}).url('/api/v1/access')).toBe('http://127.0.0.1:3000/api/v1/access');
});
test('native credential service uses protected module only and does not require auth for status',async () => {
  const native=require('react-native').NativeModules.BetaCredentials;
  const token='jmb_'+randomBytes(32).toString('base64url');
  native.saveToken.mockResolvedValue(undefined);native.getToken.mockResolvedValue(token);native.getStatus.mockResolvedValue('configured');
  await betaCredentialStore.saveToken(token);
  expect(native.saveToken.mock.calls.length).toBe(1);
  expect((await betaCredentialStore.getToken())===token).toBe(true);
  expect(await betaCredentialStore.getStatus()).toBe('configured');
});
test.each(['PROJECT_SPEND_LIMIT_EXCEEDED','ORGANIZATION_SPEND_LIMIT_EXCEEDED'] as const)('client safely receives the compatible %s envelope without retry or credential invalidation',async code=>{
  const rejected=jest.fn(),transport=new GatewayTransport({gatewayBaseUrl:'http://localhost:3000',onAccessRejected:rejected});
  const requestId='gw_12345678-1234-1234-1234-123456789abc';
  const wire=new GatewayError(code,requestId).toJSON();
  const error=await transport.decode(429,JSON.stringify({...wire,retryable:true,message:'PRIVATE_UPSTREAM_BODY',secret:'PRIVATE_TOKEN'})).catch(error=>error);
  expect(error).toMatchObject({code:'SERVICE_NOT_READY',requestId,status:503,retryable:false});
  expect(error.message).toContain('AI 서비스를 준비 중');expect(error.message).not.toContain('PRIVATE');expect(rejected).not.toHaveBeenCalled();
});
test('native upload is cancelled at client deadline',async () => {
  const cancelAsync=jest.fn().mockResolvedValue(undefined);
  require('expo-file-system/legacy').createUploadTask.mockReturnValue({uploadAsync:() => new Promise(() => {}),cancelAsync});
  const providers=createGatewayAiProviders('http://127.0.0.1:3000',{...testGatewayAccess,getAccessToken:async () => 'jmb_'+randomBytes(32).toString('base64url'),timeoutMs:20});
  await expect(providers.transcriptionProvider.transcribe(audio)).rejects.toMatchObject({code:'REQUEST_TIMEOUT'});
  expect(cancelAsync).toHaveBeenCalledTimes(1);
});
test('authenticated GatewayAiProvider executes initial + recall against mock HTTP, and a permanent auth error is not retried',async () => {
  const dir=mkdtempSync(join(tmpdir(),'just-speak-client-test-')),store=new BetaStore(join(dir,'ops.sqlite'));
  const issued=createConsentedToken(store,'client-test'),config={...mockSafetyConfig(store.path),requestsPerMinute:100};
  const server=createGatewayServer({upstreamMode:'mock',store,safety:config,onLog:() => {}});
  const db=await createNodeTestDatabase() as NodeDatabaseAdapter;
  const url=await listenLocalHttp(server);
  try {
    const seen:string[]=[];
    require('expo-file-system/legacy').createUploadTask.mockImplementation((endpoint:string,_uri:string,options:any) => ({
      cancelAsync:async () => {},uploadAsync:async () => {
        // Synthetic ISO-BMFF header only; real microphone evidence is a separate device smoke.
        const bytes=Buffer.from([0,0,0,24,102,116,121,112,77,52,65,32,0,0,0,0,109,112,52,50,0,0,0,0]);
        const form=new FormData();for(const [k,v] of Object.entries(options.parameters))form.append(k,String(v));
        form.append('file',new Blob([bytes],{type:'audio/m4a'}),'test.m4a');
        seen.push(options.headers.Authorization===`Bearer ${issued.token}`?'authorized':'missing');
        const res=await fetch(endpoint,{method:'POST',headers:options.headers,body:form});return {status:res.status,body:await res.text()};
      },
    }));
    const providers=createGatewayAiProviders(url,{...testGatewayAccess,getAccessToken:async () => issued.token,onAccessRejected:async () => {}});
    const profile=await getOrCreateLocalProfile(db),variant=ACTIVE_QUESTION_VARIANTS[0],family=ACTIVE_QUESTION_FAMILIES.find(f => f.id===variant.family_id)!;
    const asset={id:'aud_beta_test',file_uri:audio.audioAsset.uri,relative_path:'synthetic.m4a',duration_ms:1000,file_size_bytes:24,mime_type:'audio/m4a',category:'initial_story' as const,state:'verified' as const,created_at:new Date().toISOString()};
    const initial=await executeLearningPipeline({db,userId:profile.id,family,variant,audioAsset:asset,providers});
    expect(initial.answerGeneration.provider_metadata?.provider).toBe('gateway_mock');expect(store.usage(issued.record.id)).toEqual({asr:1,llm:1});
    const recall=await recallFixture(db,true,false);
    const result=await executeRecallAnalysisPipeline({db,practiceAttemptId:recall.attempt.id,providers});
    expect(result.status).toBe('completed');expect(store.usage(issued.record.id)).toEqual({asr:2,llm:2});expect(seen).toEqual(['authorized','authorized']);
    const noAccess=jest.fn().mockRejectedValue(new GatewayError('AUTH_REQUIRED'));
    await expect(executeLearningPipeline({db,userId:profile.id,family,variant,audioAsset:{...asset,id:'another_submission'},providers:{...providers,transcriptionProvider:{providerName:'test',transcribe:noAccess}}})).rejects.toMatchObject({attemptsMade:1});
    expect(noAccess).toHaveBeenCalledTimes(1);
  } finally {db.db.close();server.closeAllConnections();await new Promise<void>(r => server.close(() => r()));store.close();rmSync(dir,{recursive:true,force:true});}
});
