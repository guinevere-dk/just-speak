import {OpenAiInputTokenCounter} from '../../src/server/accounts/publicTokenCounter';
import {PublicCostMeter, type PublicCostPolicy} from '../../src/server/accounts/publicCostEnvelope';
const request={model:'gpt-5.6-terra',input:[{role:'system',content:'한국어 규칙'},{role:'user',content:'합성 입력 📝'}],max_output_tokens:1200,reasoning:{effort:'none'},store:false,text:{format:{type:'json_schema',name:'answer',strict:true,schema:{type:'object',properties:{answer:{type:'string'}},required:['answer'],additionalProperties:false}}}};
const wire=()=>JSON.stringify(request),evidence='a'.repeat(64);
const json=(v:any,status=200)=>new Response(JSON.stringify(v),{status});
const ok=()=>json({object:'response.input_tokens',input_tokens:123});
const create=(fetchImpl:any,extra={})=>new OpenAiInputTokenCounter({key:'synthetic-only',evidenceSha256:evidence,fetchImpl,...extra});
test('official endpoint retains full Korean/emoji input, system and schema without history/tools; no generation',async()=>{
 const f=jest.fn(async()=>ok());expect(await create(f).count(wire())).toBe(123);expect(f).toHaveBeenCalledTimes(1);
 const [url,options]=f.mock.calls[0] as any;expect(url).toBe('https://api.openai.com/v1/responses/input_tokens');expect(options.redirect).toBe('error');
 expect(JSON.parse(options.body)).toEqual({model:request.model,input:request.input,reasoning:request.reasoning,text:request.text});
});
test.each([0,-1,1.5,'123',272001,null])('invalid count %p fails closed without fallback',async n=>{
 const f=jest.fn(async()=>json({object:'response.input_tokens',input_tokens:n}));await expect(create(f).count(wire())).rejects.toThrow('PUBLIC_COUNT_UNAVAILABLE');expect(f).toHaveBeenCalledTimes(1);
});
test.each([400,401,429,500])('HTTP %p neither retries nor returns a guessed count',async status=>{
 const f=jest.fn(async()=>json({error:'synthetic-secret'},status));await expect(create(f).count(wire())).rejects.toThrow(/^PUBLIC_COUNT_UNAVAILABLE$/);expect(f).toHaveBeenCalledTimes(1);
});
test('unexpected response, excessive output and malformed JSON never expose provider contents',async()=>{
 for(const response of [json({object:'wrong',input_tokens:123}),new Response('x'.repeat(4097)),new Response('synthetic-private')]){
  await expect(create(async()=>response).count(wire())).rejects.toThrow(/^PUBLIC_COUNT_UNAVAILABLE$/);
 }
});
test.each([{tools:[]},{previous_response_id:'hidden'},{model:'other'},{input:[{role:'user',content:'x'}]}])('changed request rejected before network %p',async override=>{
 const f=jest.fn();await expect(create(f).count(JSON.stringify({...request,...override}))).rejects.toThrow('PUBLIC_COUNT_INPUT_DENIED');expect(f).not.toHaveBeenCalled();
});
test('abort and timeout stop counting; concurrency is bounded and released',async()=>{
 const aborted=new AbortController();aborted.abort();const unused=jest.fn();await expect(create(unused).count(wire(),aborted.signal)).rejects.toThrow();expect(unused).not.toHaveBeenCalled();
 const f=jest.fn((_url:any,options:any)=>new Promise<Response>((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(Error('synthetic-secret')))));
 const counter=create(f,{timeoutMs:10,maxConcurrent:1});const first=counter.count(wire());
 await expect(counter.count(wire())).rejects.toThrow('PUBLIC_COUNT_UNAVAILABLE');await expect(first).rejects.toThrow(/^PUBLIC_COUNT_UNAVAILABLE$/);
 await expect(counter.count(wire())).rejects.toThrow('PUBLIC_COUNT_UNAVAILABLE');expect(f).toHaveBeenCalledTimes(2);
});
test('official count plus full output ceiling is reserved through the existing meter',async()=>{
 const policy:PublicCostPolicy={tariffEvidenceSha256:evidence,validUntilMs:100000,maxAudioSeconds:180,maxInputTokens:10000,maxOutputTokens:1200,asrMicrosPerMinute:4500,inputMicrosPerMillion:2500000,outputMicrosPerMillion:12000000,signupsPerHour:10,signupsPerDay:100};
 const meter=new PublicCostMeter(policy,create(async()=>ok()),()=>100);const envelope=await meter.generation(wire());expect(meter.maximumCharge(envelope)).toBe(14708);expect(()=>meter.maximumCharge(envelope)).toThrow('PUBLIC_SERVER_MEASUREMENT_REQUIRED');
});
