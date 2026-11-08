import type {AiDispatchEnvelope} from './accountAiBudget';

export type PublicCostPolicy = {
  tariffEvidenceSha256: string;
  validUntilMs: number;
  maxAudioSeconds: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  asrMicrosPerMinute: number;
  inputMicrosPerMillion: number;
  outputMicrosPerMillion: number;
  signupsPerHour: number;
  signupsPerDay: number;
};
/** Trusted SERVER dependency, never a count sent by the app. Must count the
 * complete immutable Responses request (system, schema and framing included).
 * No default approximate tokenizer and no unapproved network call. */
export interface FullRequestTokenCounter {
  readonly evidenceSha256: string;
  count(serializedRequest: string, signal?: AbortSignal): Promise<number>;
}
const integer = (n: unknown, min = 1): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= min;
export function validatePublicCostPolicy(value: unknown): PublicCostPolicy {
  const p = value as PublicCostPolicy;
  const keys = ['tariffEvidenceSha256','validUntilMs','maxAudioSeconds','maxInputTokens','maxOutputTokens','asrMicrosPerMinute','inputMicrosPerMillion','outputMicrosPerMillion','signupsPerHour','signupsPerDay'];
  if (!p || Object.keys(p).sort().join() !== keys.sort().join() || !/^[a-f0-9]{64}$/.test(p.tariffEvidenceSha256)
    || keys.filter(k => k !== 'tariffEvidenceSha256').some(k => !integer((p as any)[k]))
    || p.validUntilMs > 8640000000000000 || p.maxAudioSeconds > 180 || p.maxInputTokens > 272000 || p.maxOutputTokens !== 1200
    // USD micros; cache writes included, no cached-input discount. Long-context
    // surcharge is excluded by the input ceiling. Policy still needs approval.
    || p.asrMicrosPerMinute < 4500 || p.inputMicrosPerMillion < 2500000 || p.outputMicrosPerMillion < 12000000
    || p.signupsPerDay < p.signupsPerHour || p.signupsPerDay > 10000) throw Error('PUBLIC_COST_POLICY_INVALID');
  return Object.freeze({...p});
}

/** Canonical PCM16 mono WAV only. Compressed-container duration is NOT proof of
 * decoded samples. Reject M4A/AAC, extra chunks, truncation and trailing data;
 * supporting the existing app's M4A requires a separately verified decoder. */
export function verifiedPcmDuration(audio: Buffer, maxSeconds: number): number {
  if (!Buffer.isBuffer(audio) || audio.length < 46 || audio.length > 17280044
    || audio.toString('ascii',0,4) !== 'RIFF' || audio.readUInt32LE(4) !== audio.length-8
    || audio.toString('ascii',8,16) !== 'WAVEfmt ' || audio.readUInt32LE(16) !== 16
    || audio.readUInt16LE(20) !== 1 || audio.readUInt16LE(22) !== 1 || audio.readUInt16LE(34) !== 16
    || audio.toString('ascii',36,40) !== 'data' || audio.readUInt32LE(40) !== audio.length-44
    || (audio.length-44)%2 !== 0) throw Error('PUBLIC_AUDIO_UNVERIFIED');
  const rate=audio.readUInt32LE(24);
  if (![16000,24000,48000].includes(rate) || audio.readUInt32LE(28)!==rate*2 || audio.readUInt16LE(32)!==2
    || audio.length-44 > maxSeconds*rate*2) throw Error('PUBLIC_AUDIO_UNVERIFIED');
  return (audio.length-44)/(rate*2);
}
const ceilDiv=(n:bigint,d:bigint)=>(n+d-1n)/d;
/** Shared by measurement and the official counting adapter. No hidden history,
 * files, tools or client-selected model can enter the counting/generation pair. */
export function parsePublicGeneration(wire:string) {
  if(Buffer.byteLength(wire)>262144)throw Error('PUBLIC_INPUT_DENIED');
  const p=JSON.parse(wire);
  if(!p||Object.keys(p).sort().join()!==['input','max_output_tokens','model','reasoning','store','text'].sort().join()
    ||p.model!=='gpt-5.6-terra'||p.max_output_tokens!==1200||p.store!==false||JSON.stringify(p.reasoning)!=='{"effort":"none"}'
    ||!Array.isArray(p.input)||p.input.length!==2||p.input.some((x:any,i:number)=>Object.keys(x).sort().join()!=='content,role'||x.role!==(i?'user':'system')||typeof x.content!=='string')
    ||Object.keys(p.text??{}).join()!=='format'||p.text.format?.type!=='json_schema'||p.text.format?.strict!==true)throw Error('PUBLIC_MODEL_OR_PAYLOAD_DENIED');
  return p;
}
export class PublicCostMeter {
  private quotes=new WeakMap<AiDispatchEnvelope,number>();
  readonly policy: PublicCostPolicy;
  constructor(policy:PublicCostPolicy,private counter:FullRequestTokenCounter,private now=Date.now) {
    this.policy=validatePublicCostPolicy(policy);
    if (!counter || !/^[a-f0-9]{64}$/.test(counter.evidenceSha256) || typeof counter.count!=='function') throw Error('PUBLIC_TOKEN_COUNTER_REQUIRED');
  }
  private fresh(){if(!integer(this.now(),0)||this.now()>=this.policy.validUntilMs)throw Error('PUBLIC_TARIFF_EXPIRED');}
  private issue(model:string,inputBytes:number,maxOutputTokens:number,charge:bigint):AiDispatchEnvelope {
    if(charge<1n||charge>BigInt(Number.MAX_SAFE_INTEGER))throw Error('PUBLIC_COST_OVERFLOW');
    const result=Object.freeze({model,inputBytes,maxOutputTokens});this.quotes.set(result,Number(charge));return result;
  }
  audio(audio:Buffer):AiDispatchEnvelope {
    this.fresh();const seconds=verifiedPcmDuration(audio,this.policy.maxAudioSeconds);
    // Round UP to a full billing minute, never trust reported duration_ms.
    return this.issue('gpt-transcribe',audio.length,0,BigInt(Math.ceil(seconds/60))*BigInt(this.policy.asrMicrosPerMinute));
  }
  async generation(wire:string,signal?:AbortSignal):Promise<AiDispatchEnvelope> {
    this.fresh();if(signal?.aborted||Buffer.byteLength(wire)>262144)throw Error('PUBLIC_INPUT_DENIED');
    const p=parsePublicGeneration(wire);
    const tokens=await this.counter.count(wire,signal);this.fresh();
    if(signal?.aborted||!integer(tokens)||tokens>this.policy.maxInputTokens)throw Error('PUBLIC_INPUT_TOKENS_DENIED');
    const charge=ceilDiv(BigInt(tokens)*BigInt(this.policy.inputMicrosPerMillion)+BigInt(p.max_output_tokens)*BigInt(this.policy.outputMicrosPerMillion),1000000n);
    return this.issue(p.model,Buffer.byteLength(wire),p.max_output_tokens,charge);
  }
  maximumCharge(envelope:AiDispatchEnvelope):number {
    this.fresh();const amount=this.quotes.get(envelope);
    if(amount===undefined)throw Error('PUBLIC_SERVER_MEASUREMENT_REQUIRED');
    this.quotes.delete(envelope);return amount; // single-use, not client JSON
  }
  /** Success usage is evidence, not authority to refund or exceed reservation.
   * Missing/mismatched units require a hold; after a restart the caller has no
   * in-memory receipt and must reconcile independently, never guess. */
  assertSuccessfulUsage(event:any,reserved:number|undefined){
    if(!integer(reserved)||!event?.providerModelId||!(event.providerModelId===event.modelId||event.providerModelId.startsWith(event.modelId+'-')))throw Error('PUBLIC_USAGE_UNPROVEN');
    let amount:bigint;
    if(event.modelId==='gpt-transcribe'){
      const seconds=event.usage?.audioDurationSec;
      if(event.providerUsageType!=='duration'||event.audioDurationSource!=='provider_usage'||typeof seconds!=='number'||!Number.isFinite(seconds)||seconds<=0||seconds>this.policy.maxAudioSeconds)throw Error('PUBLIC_USAGE_UNPROVEN');
      amount=BigInt(Math.ceil(seconds/60))*BigInt(this.policy.asrMicrosPerMinute);
    }else{
      const i=event.usage?.inputTokens,o=event.usage?.outputTokens;
      if(event.modelId!=='gpt-5.6-terra'||!integer(i)||!integer(o,0)||i>this.policy.maxInputTokens||o>this.policy.maxOutputTokens)throw Error('PUBLIC_USAGE_UNPROVEN');
      amount=ceilDiv(BigInt(i)*BigInt(this.policy.inputMicrosPerMillion)+BigInt(o)*BigInt(this.policy.outputMicrosPerMillion),1000000n);
    }
    if(amount>BigInt(reserved))throw Error('PUBLIC_USAGE_EXCEEDS_RESERVATION');
  }
}
