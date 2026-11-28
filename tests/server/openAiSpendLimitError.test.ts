import {readOpenAiSpendLimitError,isOpenAiSpendLimitError} from '../../src/server/openAiSpendLimitError';
import {ServerOpenAiGptTranscribeProvider,ServerOpenAiLunaAnswerGenerationProvider,ServerOpenAiLunaPracticeAnalysisProvider} from '../../src/server/serverOpenAiAdapters';
const requestId='gw_12345678-1234-1234-1234-123456789abc';
const response=(body:unknown,status=429)=>new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
const read=(body:unknown,status=429)=>readOpenAiSpendLimitError(response(body,status),requestId,new AbortController().signal);
test.each(['project','organization'])('exact %s spend rejection exposes only the static wire code and gateway correlation',async kind=>{
 const error=await read({error:{code:kind+'_spend_limit_exceeded',message:'PRIVATE_TOKEN_AUDIO_EMAIL',param:'PRIVATE_PATH'}});
 expect(isOpenAiSpendLimitError(error)).toBe(true);
 expect(error?.code).toBe(kind.toUpperCase()+'_SPEND_LIMIT_EXCEEDED');
 expect(error?.toJSON()).toMatchObject({error_code:'SERVICE_NOT_READY',request_id:requestId,retryable:false});
 expect(error?.status).toBe(429);expect(JSON.stringify(error?.toJSON())).not.toContain('PRIVATE');
});
test.each(['rate_limit_exceeded','insufficient_quota','project_spend_limit_exceeded_private','PRIVATE_CODE'])('unrecognized 429 %s remains uncertain',async code=>{
 expect(await read({error:{code}})).toBeUndefined();
});
test('status mismatch, malformed JSON, oversized and unsupported content types do not prove rejection',async()=>{
 for(const status of [400,403,500])expect(await read({error:{code:'project_spend_limit_exceeded'}},status)).toBeUndefined();
 expect(await read('{"error":{"code":"project_spend_limit_exceeded"}')).toBeUndefined();
 expect(await read({error:{code:'project_spend_limit_exceeded',message:'x'.repeat(8192)}})).toBeUndefined();
 const html=new Response('{"error":{"code":"project_spend_limit_exceeded"}}',{status:429,headers:{'content-type':'text/html'}});
 expect(await readOpenAiSpendLimitError(html,requestId,new AbortController().signal)).toBeUndefined();
});
test('an unfinished body is cancelled within a bounded diagnostic window and cannot invent a rejection',async()=>{
 const cancelled=jest.fn();const body=new ReadableStream<Uint8Array>({start(controller){controller.enqueue(new TextEncoder().encode('{"error":{"code":"project_spend_limit_exceeded"}}'));},cancel:cancelled});
 expect(await readOpenAiSpendLimitError(new Response(body,{status:429,headers:{'content-type':'application/json'}}),requestId,new AbortController().signal)).toBeUndefined();
 expect(cancelled).toHaveBeenCalledTimes(1);
});
test('invalid correlation ID is not returned and an aborted request is not classified',async()=>{
 const error=await readOpenAiSpendLimitError(response({error:{code:'project_spend_limit_exceeded'}}),'PRIVATE_ID',new AbortController().signal);
 expect(error?.requestId).toBeUndefined();const abort=new AbortController();abort.abort();
 expect(await readOpenAiSpendLimitError(response({error:{code:'project_spend_limit_exceeded'}}),requestId,abort.signal)).toBeUndefined();
});

test.each(['transcription','generation','analysis'])('real %s adapter preserves the classified GatewayError through catch with a synthetic fetch response',async operation=>{
 const fetcher=jest.spyOn(global,'fetch').mockResolvedValue(new Response(JSON.stringify({error:{code:'project_spend_limit_exceeded',message:'PRIVATE_PROVIDER_SECRET'}}),{status:429,headers:{'content-type':'application/json','x-request-id':'req_synthetic-adapter'}}));
 const logs:string[]=[],log=jest.spyOn(console,'log').mockImplementation(line=>logs.push(String(line)));
 const config={apiKey:'sk-synthetic-never-real',isLiveCallAuthorized:true,betaBeforeDispatch:()=>{},timeoutMs:1000};
 try{
  const invoke=operation==='transcription'?()=>new ServerOpenAiGptTranscribeProvider(config).transcribe({requestId,audioBuffer:Buffer.from('SYNTHETIC_AUDIO'),audioAsset:{duration_ms:1000,mime_type:'audio/m4a'}} as any)
   :operation==='generation'?()=>new ServerOpenAiLunaAnswerGenerationProvider(config).generateAnswer({requestId,promptEn:'Synthetic question',originalStoryText:'Synthetic story',requestedStyle:'natural'} as any)
   :()=>new ServerOpenAiLunaPracticeAnalysisProvider(config).analyzePractice({requestId,transcriptRaw:'Synthetic story',promptEn:'Synthetic question'} as any);
  await expect(invoke()).rejects.toMatchObject({name:'GatewayError',code:'PROJECT_SPEND_LIMIT_EXCEEDED',requestId,status:429,retryable:false});
  expect(fetcher).toHaveBeenCalledTimes(1);
  const terminal=logs.map(line=>JSON.parse(line)).find(entry=>entry.event==='beta_upstream_attempt');
  expect(terminal).toMatchObject({gatewayRequestId:requestId,openaiRequestId:'req_synthetic-adapter',httpStatus:429,errorCode:'PROJECT_SPEND_LIMIT_EXCEEDED',outcome:'failure'});
  expect(logs.join('')).not.toMatch(/PRIVATE_PROVIDER_SECRET|sk-synthetic-never-real|SYNTHETIC_AUDIO/);
 }finally{fetcher.mockRestore();log.mockRestore();}
});
