import {GatewayError} from '../ai/contracts/gatewayError';

const MAX_ERROR_BYTES=8192,MAX_READ_MS=250;
const cancel=(body:ReadableStream<Uint8Array>|null)=>{void body?.cancel().catch(()=>{});};
/** Only a complete, bounded JSON 429 with an exact provider code is evidence of
 * a rejected request. No provider message, identity or response body escapes.
 * Unknown/oversized/unfinished responses keep the existing uncertain-failure path. */
export async function readOpenAiSpendLimitError(response:Response,requestId:string,signal:AbortSignal):Promise<GatewayError|undefined>{
 const length=response.headers.get('content-length');
 if(response.status!==429||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??'')
  ||length!==null&&(!/^(0|[1-9][0-9]*)$/.test(length)||!Number.isSafeInteger(Number(length))||Number(length)>MAX_ERROR_BYTES)
  ||signal.aborted){cancel(response.body);return;}
 const reader=response.body?.getReader();if(!reader)return;
 let timer:ReturnType<typeof setTimeout>|undefined,abort!:()=>void,expired=false;
 const timeout=new Promise<undefined>(resolve=>{abort=()=>{expired=true;void reader.cancel().catch(()=>{});resolve(undefined);};timer=setTimeout(abort,MAX_READ_MS);signal.addEventListener('abort',abort,{once:true});});
 const read=(async()=>{
  try{
   const chunks:Uint8Array[]=[];let bytes=0;
   for(;;){const part=await reader.read();if(expired||signal.aborted)return;if(part.done)break;
    bytes+=part.value.byteLength;if(bytes>MAX_ERROR_BYTES){void reader.cancel().catch(()=>{});return;}chunks.push(part.value);}
   const raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))),code=raw?.error?.code;
   const request=/^gw_[a-f0-9-]{36}$/.test(requestId)?requestId:undefined;
   if(code==='project_spend_limit_exceeded')return new GatewayError('PROJECT_SPEND_LIMIT_EXCEEDED',request);
   if(code==='organization_spend_limit_exceeded')return new GatewayError('ORGANIZATION_SPEND_LIMIT_EXCEEDED',request);
  }catch{/* No raw provider content or parser error leaves this boundary. */}
  finally{reader.releaseLock();}
 })();
 try{return await Promise.race([read,timeout]);}
 finally{if(timer)clearTimeout(timer);signal.removeEventListener('abort',abort);}
}

export const isOpenAiSpendLimitError=(error:unknown):error is GatewayError=>error instanceof GatewayError
 &&(error.code==='PROJECT_SPEND_LIMIT_EXCEEDED'||error.code==='ORGANIZATION_SPEND_LIMIT_EXCEEDED');
