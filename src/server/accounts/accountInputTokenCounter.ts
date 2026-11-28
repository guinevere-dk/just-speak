import {createHash} from 'crypto';
import {ANSWER_PROMPT_REVISION,PRODUCT_AI_MODELS} from '../../config/aiModels';
import type {AnswerGenerationRequest} from '../../ai/contracts';
import {buildAnswerGenerationPayload} from '../serverOpenAiAdapters';
import {AccountCostError} from './accountCostAuthority';

export const INPUT_TOKEN_ENDPOINT='https://api.openai.com/v1/responses/input_tokens';
export type GenerationBinding={model:string;inputHash:string;revision:string};
export type MockTokenMeasurement=GenerationBinding & {evidence:'MOCK_INPUT_TOKENS';complete:true;inputTokens:number;outputTokens:1200;audioSeconds:0};
export type VerifiedTokenMeasurement=Omit<MockTokenMeasurement,'evidence'>&{evidence:'VERIFIED_INPUT_TOKENS'};
const verifiedCounts=new WeakSet<object>();
export const isVerifiedTokenMeasurement=(v:unknown):v is VerifiedTokenMeasurement=>!!v&&typeof v==='object'&&verifiedCounts.has(v);
// A provider receipt is deliberately not accepted by the synthetic cost authority.
export type UnverifiedProviderCount={evidence:'UNVERIFIED_PROVIDER_COUNT';inputTokens:number};
export function generationEnvelope(input:AnswerGenerationRequest){
  if(!input||['promptEn','originalStoryText','requestedStyle'].some(k=>typeof (input as any)[k]!=='string'||!(input as any)[k].trim())
    ||['model','schema','system','instructions','text'].some(k=>Object.hasOwn(input,k)))throw new AccountCostError();
  const payload=buildAnswerGenerationPayload(input);
  // The count contract accepts input/reasoning/text (including the complete schema).
  // Output cap and response storage are not count endpoint parameters.
  const {store:_store,max_output_tokens:_cap,...countBody}=payload;
  const revision=ANSWER_PROMPT_REVISION;
  const inputHash=createHash('sha256').update(JSON.stringify({revision,payload})).digest('hex');
  return {payload,countBody,binding:{model:payload.model,inputHash,revision}};
}
export function assertGenerationBinding(input:AnswerGenerationRequest,binding:Partial<GenerationBinding>|undefined){
  const expected=generationEnvelope(input).binding;
  if(!binding||binding.model!==PRODUCT_AI_MODELS.answerGeneration||binding.model!==expected.model||binding.inputHash!==expected.inputHash||binding.revision!==expected.revision)throw new AccountCostError();
}

/** Explicit non-production adapter. No environment key/default fetch fallback.
 * A production transport/consent/model/tariff approval has NOT been implemented.
 * Timeout/abort poisons the instance so an uncooperative transport cannot create
 * unbounded overlapping requests by releasing its concurrency slot early. */
export class OpenAiInputTokenCounter {
  private active=0;
  private poisoned=false;
  private readonly timeoutMs:number;
  constructor(private readonly config?:{evidence:'MOCK_INPUT_TOKENS';credential:'synthetic-count-credential';fetchImpl:typeof fetch;timeoutMs?:number}){
    this.timeoutMs=config?.timeoutMs??5000;
    if(!Number.isInteger(this.timeoutMs)||this.timeoutMs<1||this.timeoutMs>5000)throw new AccountCostError();
  }
  async measure(input:AnswerGenerationRequest,signal?:AbortSignal):Promise<MockTokenMeasurement>{
    if(process.env.NODE_ENV!=='test'||!this.config||this.config.evidence!=='MOCK_INPUT_TOKENS'||this.config.credential!=='synthetic-count-credential'||typeof this.config.fetchImpl!=='function'||this.poisoned||this.active>=2||signal?.aborted)throw new AccountCostError();
    const envelope=generationEnvelope(input),wire=JSON.stringify(envelope.countBody);
    const controller=new AbortController();let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
    let rejectAbort!:(error:Error)=>void;
    const cancelled=new Promise<never>((_,reject)=>{rejectAbort=reject;});
    const abort=()=>{this.poisoned=true;controller.abort();rejectAbort(new AccountCostError());};
    signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,this.timeoutMs);this.active++;
    const bounded=<T>(p:Promise<T>)=>Promise.race([p,cancelled]);
    try{
      const response=await bounded(this.config.fetchImpl(INPUT_TOKEN_ENDPOINT,{method:'POST',redirect:'error',signal:controller.signal,
        headers:{'Content-Type':'application/json',Authorization:`Bearer ${this.config.credential}`},body:wire}));
      if(controller.signal.aborted||response.status!==200||response.redirected||response.url!==INPUT_TOKEN_ENDPOINT||!response.body)throw new AccountCostError();
      const length=response.headers.get('content-length');
      if(length!==null&&(!/^\d+$/.test(length)||Number(length)>4096))throw new AccountCostError();
      reader=response.body.getReader();let bytes=0;const chunks:Uint8Array[]=[];
      for(;;){const item=await bounded(reader.read());if(controller.signal.aborted)throw new AccountCostError();if(item.done)break;
        bytes+=item.value.byteLength;if(bytes>4096)throw new AccountCostError();chunks.push(item.value);}
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
      const value=JSON.parse(raw);
      if(!value||Object.keys(value).sort().join(',')!=='input_tokens,object'||(raw.match(/"(?:object|input_tokens)"\s*:/g)||[]).length!==2||value.object!=='response.input_tokens'||!Number.isSafeInteger(value.input_tokens)||value.input_tokens<=0)throw new AccountCostError();
      if(controller.signal.aborted||signal?.aborted)throw new AccountCostError();
      assertGenerationBinding(input,envelope.binding);
      return {...envelope.binding,evidence:'MOCK_INPUT_TOKENS',complete:true,inputTokens:value.input_tokens,outputTokens:1200,audioSeconds:0};
    }catch{throw new AccountCostError();}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();void reader?.cancel().catch(()=>{});this.active--;}
  }
}

/** Explicit project-scoped official counter. Full system prompt/schema is counted.
 * No retry, approximation, synthetic evidence promotion, logging or env fallback.
 * An abort poisons the transport until a deliberate runtime restart.
 */
export class VerifiedInputTokenCounter {
 private active=0;private poisoned=false;
 constructor(private readonly config:{credential:string;projectId:string;fetchImpl:typeof fetch}){
  if(!/^sk-[A-Za-z0-9_-]{8,512}$/.test(config.credential)||config.credential.startsWith('sk-admin-')||!/^proj_[A-Za-z0-9_-]{1,128}$/.test(config.projectId)||typeof config.fetchImpl!=='function')throw new AccountCostError();
 }
 async measure(input:AnswerGenerationRequest,signal?:AbortSignal):Promise<VerifiedTokenMeasurement>{
  if(this.poisoned||this.active>=2||signal?.aborted)throw new AccountCostError();
  const envelope=generationEnvelope(input),controller=new AbortController();let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
  let rejectAbort!:(e:Error)=>void;const cancellation=new Promise<never>((_,reject)=>{rejectAbort=reject;});
  const abort=()=>{this.poisoned=true;controller.abort();rejectAbort(new AccountCostError());};
  signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,5000);this.active++;
  const bounded=<T>(p:Promise<T>)=>Promise.race([p,cancellation]);
  try{
   const response=await bounded(this.config.fetchImpl(INPUT_TOKEN_ENDPOINT,{method:'POST',redirect:'error',signal:controller.signal,
    headers:{'Content-Type':'application/json',Authorization:`Bearer ${this.config.credential}`,'OpenAI-Project':this.config.projectId},body:JSON.stringify(envelope.countBody)}));
   if(response.status!==200||response.redirected||response.url!==INPUT_TOKEN_ENDPOINT||!response.body||controller.signal.aborted)throw new AccountCostError();
   const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>4096))throw new AccountCostError();
   reader=response.body.getReader();const chunks:Uint8Array[]=[];let bytes=0;
   for(;;){const part=await bounded(reader.read());if(part.done)break;bytes+=part.value.length;if(bytes>4096)throw new AccountCostError();chunks.push(part.value);}
   const raw=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)),value=JSON.parse(raw);
   if(Object.keys(value).sort().join(',')!=='input_tokens,object'||(raw.match(/"(?:object|input_tokens)"\s*:/g)||[]).length!==2||value.object!=='response.input_tokens'||!Number.isSafeInteger(value.input_tokens)||value.input_tokens<1||value.input_tokens>32768||controller.signal.aborted||signal?.aborted)throw new AccountCostError();
   assertGenerationBinding(input,envelope.binding);
   const result:VerifiedTokenMeasurement=Object.freeze({...envelope.binding,evidence:'VERIFIED_INPUT_TOKENS',complete:true,inputTokens:value.input_tokens,outputTokens:1200,audioSeconds:0});verifiedCounts.add(result);return result;
  }catch{throw new AccountCostError();}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();void reader?.cancel().catch(()=>{});this.active--;}
 }
}
