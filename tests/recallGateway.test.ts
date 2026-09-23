jest.mock('expo-file-system/legacy', () => {
  const uploadAsync=jest.fn(require('./helpers/mockNativeUpload').uploadAsync);
  return {uploadAsync,createUploadTask:(url: string,uri: string,options: any) => ({uploadAsync:() => uploadAsync(url,uri,options),cancelAsync:async () => {}})};
});
import { testGatewayAccess } from './helpers/testGatewayAccess';
import { AddressInfo } from 'net';
import { createGatewayServer } from '../src/server/verificationGatewayServer';
import { createGatewayAiProviders } from '../src/ai/adapters/gatewayAiProvider';
import { createNodeTestDatabase, NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { executeRecallAnalysisPipeline } from '../src/services/recallAnalysisService';
import { recallFixture } from './helpers/recallFixture';
import { ServerOpenAiGptTranscribeProvider, ServerOpenAiLunaPracticeAnalysisProvider, globalLiveCallTracker, RECALL_PRACTICE_ANALYSIS_JSON_SCHEMA, RECALL_COACHING_INSTRUCTIONS } from '../src/server/serverOpenAiAdapters';

describe('Recall gateway real HTTP, mock upstream only',()=>{
  const server=createGatewayServer({upstreamMode:'mock',isLiveCallAuthorized:false,onLog:()=>{}});
  let url:string;
  beforeAll(async()=>{await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));url=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;});
  afterAll(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));});

  test.each([false,true])('accepted recording traverses both HTTP operations; baseline=%s; completed reopen adds zero requests',async baseline=>{
    const db=await createNodeTestDatabase() as NodeDatabaseAdapter;
    const asrSpy=jest.spyOn(ServerOpenAiGptTranscribeProvider.prototype,'transcribe');
    const paSpy=jest.spyOn(ServerOpenAiLunaPracticeAnalysisProvider.prototype,'analyzePractice');
    try {
      const f=await recallFixture(db,baseline,true),providers=createGatewayAiProviders(url,testGatewayAccess);
      const before=await (await fetch(url+'/api/v1/mock-ledger')).json();
      const result=await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers});
      const after=await (await fetch(url+'/api/v1/mock-ledger')).json();
      const entries=after.slice(before.length);
      expect(entries.map((e:any)=>e.operation)).toEqual(['transcription','practice_analysis']);
      expect(entries[0].receivedBytes).toBe(8);
      expect(entries[0].mimeType).toBe('audio/m4a');
      expect(entries[1]).toMatchObject({answerVersionId:f.answer.id,baselinePresent:baseline,assistance:'ASSISTED_RECALL',taskType:'comparison'});
      expect(result.status).toBe('completed');
      await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers});
      expect(await (await fetch(url+'/api/v1/mock-ledger')).json()).toEqual(after);
      expect(asrSpy).not.toHaveBeenCalled(); expect(paSpy).not.toHaveBeenCalled();
      expect(globalLiveCallTracker.getEntries()).toEqual([]);
    } finally {db.db.close();asrSpy.mockRestore();paSpy.mockRestore();}
  });

  test('health proves mock and non-live; metadata-only ASR is rejected',async()=>{
    expect(await (await fetch(url+'/health')).json()).toMatchObject({upstreamMode:'mock',liveAuthorized:false});
    const res=await fetch(url+'/api/v1/transcribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:'test',audioAsset:{file_size_bytes:100}})});
    expect(res.status).toBe(400);
  });
  test.each(['empty','mime','requestId'])('rejects multipart %s without upstream operation',async kind=>{
    const data=new FormData();
    if(kind!=='requestId')data.append('requestId','test');
    data.append('file',new Blob([kind==='empty'?'':'bytes'],{type:kind==='mime'?'text/plain':'audio/m4a'}),'test.m4a');
    expect((await fetch(url+'/api/v1/transcribe',{method:'POST',body:data})).status).toBe(400);
  });
  test('native upload failure never falls back to metadata-only second request',async()=>{
    const native=require('expo-file-system/legacy');
    native.uploadAsync.mockRejectedValueOnce(new Error('upload failed'));
    const before=await (await fetch(url+'/api/v1/mock-ledger')).json();
    await expect(createGatewayAiProviders(url,testGatewayAccess).transcriptionProvider.transcribe({requestId:'failed',audioAsset:{uri:'file:///missing.m4a',duration_ms:2,file_size_bytes:5,mime_type:'audio/m4a'}})).rejects.toMatchObject({code:'CONNECTION_ERROR'});
    expect(await (await fetch(url+'/api/v1/mock-ledger')).json()).toEqual(before);
  });
  test('future live schema uses the same operation and recall-specific coaching boundaries without invocation',()=>{
    expect(RECALL_PRACTICE_ANALYSIS_JSON_SCHEMA.properties.schema_version.enum).toEqual(['1.1']);
    expect(RECALL_PRACTICE_ANALYSIS_JSON_SCHEMA.required).toContain('comparison_evidence');
    expect(RECALL_COACHING_INSTRUCTIONS).toContain('not memorization');
    expect(RECALL_COACHING_INSTRUCTIONS).toContain('ASSISTED_RECALL');
  });
});
