import {OpenAiInputTokenCounter,INPUT_TOKEN_ENDPOINT,generationEnvelope,assertGenerationBinding} from '../../src/server/accounts/accountInputTokenCounter';
import {ServerOpenAiTerraAnswerGenerationProvider,ANSWER_GENERATION_COACHING_JSON_SCHEMA} from '../../src/server/serverOpenAiAdapters';
import {practiceGoal} from '../../src/domain/practiceGoal';
import {betaGenerationInput} from '../helpers/closedBeta';

const input=()=>({...betaGenerationInput(),promptKo:'합성 한국어 질문',originalStoryText:'합성 이야기. My home is small.',practiceGoal:practiceGoal(2)});
const ok='{"object":"response.input_tokens","input_tokens":37}';
function response(body=ok,status=200,url=INPUT_TOKEN_ENDPOINT){const r=new Response(body,{status});Object.defineProperty(r,'url',{value:url});return r;}
const counter=(transport:typeof fetch,timeoutMs=100)=>new OpenAiInputTokenCounter({evidence:'MOCK_INPUT_TOKENS',credential:'synthetic-count-credential',fetchImpl:transport,timeoutMs});

test('count body equals the actual Terra provider fetch body minus only output cap/storage',async()=>{
  const request=input(),mock=jest.fn(async()=>response()),receipt=await counter(mock).measure(request);
  const spy=jest.spyOn(global,'fetch').mockResolvedValue({ok:false,status:500,headers:new Headers(),text:async()=>''} as Response);
  const log=jest.spyOn(console,'log').mockImplementation(()=>{});
  try{
    await expect(new ServerOpenAiTerraAnswerGenerationProvider({apiKey:'synthetic-test-only',baseUrl:'http://127.0.0.1:1',isLiveCallAuthorized:true,betaBeforeDispatch:()=>{}}).generateAnswer(request as any)).rejects.toBeDefined();
    expect(spy).toHaveBeenCalledTimes(1);
    const actual=JSON.parse(spy.mock.calls[0][1]!.body as string);
    expect(actual).toEqual(generationEnvelope(request as any).payload);
    const {store,max_output_tokens,...countBody}=actual;
    expect(store).toBe(false);expect(max_output_tokens).toBe(1200);
    expect(JSON.parse((mock.mock.calls as any)[0][1].body)).toEqual(countBody);
    expect(countBody.text.format.schema).toEqual(ANSWER_GENERATION_COACHING_JSON_SCHEMA);
    expect(countBody.input[0].content).toContain('초급반');expect(countBody.input[1].content).toContain(request.promptKo);
    expect(receipt).toMatchObject({...generationEnvelope(request as any).binding,evidence:'MOCK_INPUT_TOKENS',inputTokens:37,outputTokens:1200});
  }finally{spy.mockRestore();log.mockRestore();}
});
test.each(['promptEn','promptKo','originalStoryText','requestedStyle','practiceGoal','revision','inputHash','model','schema'])('changed %s cannot dispatch on the old count receipt',async field=>{
  const request=input(),receipt=await counter(jest.fn(async()=>response())).measure(request as any);
  if(['revision','inputHash','model'].includes(field))(receipt as any)[field]='changed';
  else if(field==='practiceGoal')request.practiceGoal=practiceGoal(3);
  else (request as any)[field]='changed';
  expect(()=>assertGenerationBinding(request as any,receipt)).toThrow('SERVICE_NOT_READY');
});
test.each([401,403,429,500,503,201,302])('HTTP %s fails closed without retry or body disclosure',async status=>{
  const mock=jest.fn(async()=>response('private-synthetic-body',status));
  await expect(counter(mock).measure(input() as any)).rejects.toThrow(/^SERVICE_NOT_READY$/);expect(mock).toHaveBeenCalledTimes(1);
});
test.each(['{',ok+ok,'x'.repeat(4097),'{"object":"wrong","input_tokens":1}','{"object":"response.input_tokens","input_tokens":0}',
  '{"object":"response.input_tokens","input_tokens":1.5}','{"object":"response.input_tokens","input_tokens":9007199254740992}',
  '{"object":"response.input_tokens","input_tokens":1,"input_tokens":2}','{"object":"response.input_tokens"}',
  '{"object":"response.input_tokens","input_tokens":1,"extra":true}'])('malformed response case %# fails closed',async raw=>{
  await expect(counter(jest.fn(async()=>response(raw))).measure(input() as any)).rejects.toThrow(/^SERVICE_NOT_READY$/);
});
test.each(['http://api.openai.com/v1/responses/input_tokens','https://other.invalid/v1/responses/input_tokens',INPUT_TOKEN_ENDPOINT+'?x=1'])('response URL mismatch %s rejected',async url=>{
  await expect(counter(jest.fn(async()=>response(ok,200,url))).measure(input() as any)).rejects.toThrow('SERVICE_NOT_READY');
});
test('redirect, declared oversize and transport rejection are generic failures',async()=>{
  const redirected=response();Object.defineProperty(redirected,'redirected',{value:true});
  const oversized=response();oversized.headers.set('content-length','4097');
  for(const r of [redirected,oversized])await expect(counter(jest.fn(async()=>r)).measure(input() as any)).rejects.toThrow(/^SERVICE_NOT_READY$/);
  await expect(counter(jest.fn(async()=>{throw Error('synthetic-private-text');})).measure(input() as any)).rejects.toThrow(/^SERVICE_NOT_READY$/);
});
test('default and production adapter are unconfigured; missing input or client model/schema reject before transport',async()=>{
  const mock=jest.fn(async()=>response());
  await expect(new OpenAiInputTokenCounter().measure(input() as any)).rejects.toThrow('SERVICE_NOT_READY');
  for(const request of [{}, {...input(),model:'forged'}, {...input(),schema:{}},{...input(),originalStoryText:''}])await expect(counter(mock).measure(request as any)).rejects.toThrow('SERVICE_NOT_READY');
  const env=process.env.NODE_ENV;try{process.env.NODE_ENV='production';await expect(counter(mock).measure(input() as any)).rejects.toThrow('SERVICE_NOT_READY');}finally{process.env.NODE_ENV=env;}
  expect(mock).not.toHaveBeenCalled();
});
test('maximum two concurrent requests; no retries, fixed target and redirect error',async()=>{
  const pending:Array<(r:Response)=>void>=[];const mock=jest.fn(()=>new Promise<Response>(resolve=>pending.push(resolve))),c=counter(mock,1000);
  const a=c.measure(input() as any),b=c.measure(input() as any);
  await expect(c.measure(input() as any)).rejects.toThrow('SERVICE_NOT_READY');expect(mock).toHaveBeenCalledTimes(2);
  expect((mock.mock.calls as any)[0][0]).toBe(INPUT_TOKEN_ENDPOINT);expect((mock.mock.calls as any)[0][1].redirect).toBe('error');
  pending.forEach(done=>done(response()));await Promise.all([a,b]);
});
test.each(['fetch','body'])('uncooperative %s timeout is bounded and poisons future calls',async mode=>{
  const r=response();Object.defineProperty(r,'body',{value:new ReadableStream({start(){}})});
  const mock=jest.fn(()=>mode==='fetch'?new Promise<Response>(()=>{}):Promise.resolve(r)),c=counter(mock,10);
  await expect(c.measure(input() as any)).rejects.toThrow('SERVICE_NOT_READY');
  await expect(c.measure(input() as any)).rejects.toThrow('SERVICE_NOT_READY');expect(mock).toHaveBeenCalledTimes(1);
});
test('abort then late success is rejected and transport receives abort',async()=>{
  const abort=new AbortController();let done!:(r:Response)=>void;
  const mock=jest.fn(()=>new Promise<Response>(resolve=>done=resolve)),c=counter(mock);
  const attempt=c.measure(input() as any,abort.signal);abort.abort();done(response());
  await expect(attempt).rejects.toThrow('SERVICE_NOT_READY');expect((mock.mock.calls as any)[0][1].signal.aborted).toBe(true);
  await expect(c.measure(input() as any,abort.signal)).rejects.toThrow('SERVICE_NOT_READY');expect(mock).toHaveBeenCalledTimes(1);
});
test('invalid UTF-8 and a split oversized stream fail closed',async()=>{
  const utf8=new Response(new Uint8Array([0xff]));Object.defineProperty(utf8,'url',{value:INPUT_TOKEN_ENDPOINT});
  const streamed=new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(2048));c.enqueue(new Uint8Array(2049));c.close();}}));Object.defineProperty(streamed,'url',{value:INPUT_TOKEN_ENDPOINT});
  for(const r of [utf8,streamed])await expect(counter(jest.fn(async()=>r)).measure(input() as any)).rejects.toThrow('SERVICE_NOT_READY');
});
