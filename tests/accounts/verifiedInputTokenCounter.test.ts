import {VerifiedInputTokenCounter,INPUT_TOKEN_ENDPOINT,generationEnvelope,isVerifiedTokenMeasurement,assertGenerationBinding} from '../../src/server/accounts/accountInputTokenCounter';
import {betaGenerationInput} from '../helpers/closedBeta';
const input=()=>betaGenerationInput() as any;
function receipt(n=32768,body?:string){const r=new Response(body??JSON.stringify({object:'response.input_tokens',input_tokens:n}));Object.defineProperty(r,'url',{value:INPUT_TOKEN_ENDPOINT});return r;}
const make=(fetchImpl:typeof fetch)=>new VerifiedInputTokenCounter({credential:'sk-synthetic-local-only',projectId:'proj_synthetic',fetchImpl});
test('full prompt/schema official count is immutable, project bound, never client supplied',async()=>{
 const fetcher=jest.fn(async()=>receipt()),request=input(),m=await make(fetcher).measure(request);
 expect(isVerifiedTokenMeasurement(m)).toBe(true);expect(isVerifiedTokenMeasurement({...m})).toBe(false);expect(Object.isFrozen(m)).toBe(true);
 const [url,options]=(fetcher.mock.calls as any)[0];expect(url).toBe(INPUT_TOKEN_ENDPOINT);expect(options.redirect).toBe('error');expect(options.headers['OpenAI-Project']).toBe('proj_synthetic');expect(JSON.parse(options.body)).toEqual(generationEnvelope(request).countBody);
 expect(()=>assertGenerationBinding({...request,originalStoryText:'changed'},m)).toThrow();
});
test.each([0,-1,32769,1.5,NaN])('invalid/full-input count %s fails before paid generation',async n=>{
 const fetcher=jest.fn(async()=>receipt(n));await expect(make(fetcher).measure(input())).rejects.toThrow(/^SERVICE_NOT_READY$/);expect(fetcher).toHaveBeenCalledTimes(1);
});
test.each(['{"object":"response.input_tokens","input_tokens":2,"input_tokens":1}','{"object":"response.input_tokens","input_tokens":4,"private":"secret"}','secret error','{"object":"wrong","input_tokens":1}'])('malformed/private provider payload is not returned',async body=>{
 await expect(make(jest.fn(async()=>receipt(1,body))).measure(input())).rejects.toThrow(/^SERVICE_NOT_READY$/);
});
test('timeout ignores late receipt and poisons retries',async()=>{
 jest.useFakeTimers();let done!:(r:Response)=>void;const fetcher=jest.fn(()=>new Promise<Response>(r=>{done=r;})),counter=make(fetcher);
 const p=counter.measure(input());const checked=expect(p).rejects.toThrow(/^SERVICE_NOT_READY$/);await jest.advanceTimersByTimeAsync(5001);await checked;done(receipt());await expect(counter.measure(input())).rejects.toThrow();expect(fetcher).toHaveBeenCalledTimes(1);jest.useRealTimers();
});
test('redirect and admin credential cannot become inference input',async()=>{
 expect(()=>new VerifiedInputTokenCounter({credential:'sk-admin-synthetic-local',projectId:'proj_synthetic',fetchImpl:jest.fn()})).toThrow();
 const r=receipt();Object.defineProperty(r,'redirected',{value:true});await expect(make(jest.fn(async()=>r)).measure(input())).rejects.toThrow();
});
