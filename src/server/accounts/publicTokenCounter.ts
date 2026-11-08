import {parsePublicGeneration, type FullRequestTokenCounter} from './publicCostEnvelope';

/** Candidate adapter, deliberately NOT wired into the production entrypoint.
 * Official /responses/input_tokens counts the structured request without
 * generation. Requires project/key + Terra/schema compatibility evidence before
 * operational use; mocks are not that evidence. No custom tokenizer/fallback.
 */
export class OpenAiInputTokenCounter implements FullRequestTokenCounter {
  private active=0;
  readonly evidenceSha256:string;
  constructor(private options:{key:string;evidenceSha256:string;fetchImpl:typeof fetch;timeoutMs?:number;maxConcurrent?:number}) {
    const {key,evidenceSha256,timeoutMs=5000,maxConcurrent=2}=options;
    if(!key||/[\r\n]/.test(key)||! /^[a-f0-9]{64}$/.test(evidenceSha256)||typeof options.fetchImpl!=='function'
      ||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000||!Number.isInteger(maxConcurrent)||maxConcurrent<1||maxConcurrent>2)
      throw Error('PUBLIC_COUNT_CONFIG_INVALID');
    this.options=Object.freeze({...options,timeoutMs,maxConcurrent});this.evidenceSha256=evidenceSha256;
  }
  async count(wire:string,signal?:AbortSignal):Promise<number> {
    if(signal?.aborted||this.active>=this.options.maxConcurrent!)throw Error('PUBLIC_COUNT_UNAVAILABLE');
    let p:any;try{p=parsePublicGeneration(wire);}catch{throw Error('PUBLIC_COUNT_INPUT_DENIED');}
    // max_output_tokens/store do not affect the input and are not accepted by
    // the count endpoint. Preserve every input-bearing field and structured schema.
    const body=JSON.stringify({model:p.model,input:p.input,reasoning:p.reasoning,text:p.text});
    const control=new AbortController();const abort=()=>control.abort();signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,this.options.timeoutMs);this.active++;
    let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
    try{
      const response=await this.options.fetchImpl('https://api.openai.com/v1/responses/input_tokens',{
        method:'POST',headers:{Authorization:'Bearer '+this.options.key,'Content-Type':'application/json'},
        body,redirect:'error',signal:control.signal,
      });
      if(control.signal.aborted||!response.ok||response.redirected||!response.body)throw Error();
      reader=response.body.getReader();let bytes=0;const chunks:Buffer[]=[];
      for(;;){const {done,value}=await reader.read();if(control.signal.aborted)throw Error();if(done)break;
        bytes+=value.byteLength;if(bytes>4096)throw Error();chunks.push(Buffer.from(value));}
      const result=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(result?.object!=='response.input_tokens'||!Number.isSafeInteger(result.input_tokens)||result.input_tokens<1||result.input_tokens>272000)throw Error();
      return result.input_tokens;
    }catch{throw Error('PUBLIC_COUNT_UNAVAILABLE');}
    finally{control.abort();void reader?.cancel().catch(()=>{});clearTimeout(timer);signal?.removeEventListener('abort',abort);this.active--;}
  }
}
