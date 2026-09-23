import * as http from 'http';
import { randomUUID } from 'crypto';
import { resolve } from 'path';
import { BetaSafetyConfig, validSafetyConfig } from './betaConfig';
import { BetaOperation, BetaStore } from './betaStore';
import { GatewayError } from '../ai/contracts/gatewayError';
import { parseBetaRequest, readBoundedBody } from './betaRequest';
import { FakeAiQualityProvider } from '../ai/adapters/fakeAiQualityProvider';
import { mockRecallAnalysis, MOCK_RECALL_TRANSCRIPT } from './mockRecallAnalysis';
import { validateTranscriptionOutput, validateAnswerGenerationOutput, validatePracticeAnalysisOutput } from '../ai/contracts';
import { ServerOpenAiGptTranscribeProvider, ServerOpenAiLunaAnswerGenerationProvider, ServerOpenAiLunaPracticeAnalysisProvider } from './serverOpenAiAdapters';

export interface GatewayServerOptions {
  upstreamMode: 'mock' | 'live'; safety?: BetaSafetyConfig; store?: BetaStore;
  openAiKey?: string; isLiveCallAuthorized?: boolean; onLog?: (entry: string) => void;
  /** MOCK mode only; tests must honor cancellation. Never accepted by live readiness. */
  mockUpstream?: (operation: BetaOperation, request: any, signal: AbortSignal) => Promise<any>;
}
export async function mockBetaUpstream(operation: BetaOperation, request: any, signal: AbortSignal) {
  if (signal.aborted) throw new GatewayError('UPSTREAM_TIMEOUT');
  const fake = new FakeAiQualityProvider({ simulatedLatencyMs:0, customTranscript:MOCK_RECALL_TRANSCRIPT });
  const output = operation === 'transcription' ? await fake.transcribe(request)
    : operation === 'answer_generation' ? await fake.generateAnswer(request)
    : request.isRecallSpeaking ? mockRecallAnalysis(request) : await fake.analyzePractice(request);
  return { ...output, provider_metadata:{ ...output.provider_metadata, provider:'gateway_mock' } };
}
const routes: Record<string,BetaOperation> = { '/api/v1/transcribe':'transcription', '/api/v1/generate-answer':'answer_generation', '/api/v1/analyze-practice':'practice_analysis' };
export function createGatewayServer(options: GatewayServerOptions): http.Server {
  const { safety:config, store } = options;
  const modeValid = options.upstreamMode === 'mock' || options.upstreamMode === 'live';
  const ready = () => modeValid && validSafetyConfig(config) && store?.path === resolve(config.storePath) && store.ready()
    && (options.upstreamMode === 'mock' || (options.isLiveCallAuthorized === true && Boolean(options.openAiKey?.trim()) && !options.mockUpstream));
  const active = new Map<string,number>(); let globalActive = 0;
  const minuteCounts = new Map<string,{ minute:number; count:number }>();
  const handle = async (req: http.IncomingMessage,res: http.ServerResponse) => {
    const requestId='gw_'+randomUUID(), started=Date.now();
    let tokenId: string | undefined, operation: BetaOperation | undefined, acquired=false, dispatched=false, bytes=0;
    let outcome='INTERNAL_ERROR'; const controller=new AbortController();
    const send = (status: number,data: unknown) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status,{ 'Content-Type':'application/json','Cache-Control':'no-store','Connection':'close','X-Content-Type-Options':'nosniff' }); res.end(JSON.stringify(data));
    };
    res.on('finish',() => { if (!req.complete) req.destroy(); });
    res.on('close',() => { if (!res.writableEnded) controller.abort(); });
    try {
      const path=(req.url||'').split('?')[0];
      if (req.method==='GET' && ['/health','/api/v1/health'].includes(path)) { send(200,{status:'healthy'}); return; }
      if (req.method==='GET' && ['/readiness','/api/v1/readiness'].includes(path)) { const safe=ready(); send(safe?200:503,{status:safe?'ready':'not_ready'}); return; }
      operation=Object.prototype.hasOwnProperty.call(routes,path)?routes[path]:undefined; const access=path==='/api/v1/access' && req.method==='GET';
      if (!access && (!operation || req.method!=='POST')) { send(404,{error_code:'NOT_FOUND',request_id:requestId}); return; }
      if (!ready()) throw new GatewayError('SERVICE_NOT_READY');
      const token=store!.authenticate(req.headers.authorization); tokenId=token.id;
      if (access) { send(200,{status:'configured',upstream_mode:options.upstreamMode}); outcome='success'; return; }
      const minute=Math.floor(Date.now()/60000);
      for (const [id,value] of minuteCounts) if (value.minute!==minute) minuteCounts.delete(id);
      const rate=minuteCounts.get(tokenId)||{minute,count:0};
      if (rate.count>=config!.requestsPerMinute) throw new GatewayError('RATE_LIMITED');
      rate.count++; minuteCounts.set(tokenId,rate);
      const type=req.headers['content-type']||'', audio=operation==='transcription';
      if (audio ? !/^multipart\/form-data(?:\s*;|$)/i.test(type) : !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(type)) throw new GatewayError('UNSUPPORTED_MEDIA');
      if (req.headers['content-encoding'] && req.headers['content-encoding']!=='identity') throw new GatewayError('UNSUPPORTED_MEDIA');
      const max=audio?config!.maxAudioBytes+16384:config!.maxJsonBytes;
      if (req.headers['content-length'] && Number(req.headers['content-length'])>max) throw new GatewayError('REQUEST_TOO_LARGE');
      if ((active.get(tokenId)||0)>=config!.perTokenConcurrency || globalActive>=config!.globalConcurrency) throw new GatewayError('CONCURRENCY_LIMIT');
      active.set(tokenId,(active.get(tokenId)||0)+1); globalActive++; acquired=true;
      if (req.headers.expect?.toLowerCase()==='100-continue') res.writeContinue();
      const raw=await readBoundedBody(req,max,config!.bodyTimeoutMs); bytes=raw.length;
      const input=parseBetaRequest(operation!,raw,type,config!); input.requestId=requestId;
      if (controller.signal.aborted) throw new GatewayError('REQUEST_TIMEOUT');
      const beforeDispatch=() => { store!.reserve(tokenId!,operation!,requestId,config!); dispatched=true; };
      let output: any; const timeoutMs=audio?config!.asrTimeoutMs:config!.llmTimeoutMs;
      if (options.upstreamMode==='mock') {
        const timer=setTimeout(() => controller.abort(),timeoutMs);
        try {
          beforeDispatch();
          output=await Promise.race([(options.mockUpstream||mockBetaUpstream)(operation!,input,controller.signal),
            new Promise<never>((_,reject) => controller.signal.addEventListener('abort',() => reject(new GatewayError('UPSTREAM_TIMEOUT')),{once:true}))]);
        } finally { clearTimeout(timer); }
      } else {
        const adapterConfig={apiKey:options.openAiKey,isLiveCallAuthorized:true,timeoutMs,signal:controller.signal,betaBeforeDispatch:beforeDispatch};
        output=audio?await new ServerOpenAiGptTranscribeProvider(adapterConfig).transcribe(input)
          : operation==='answer_generation'?await new ServerOpenAiLunaAnswerGenerationProvider(adapterConfig).generateAnswer(input)
          : await new ServerOpenAiLunaPracticeAnalysisProvider(adapterConfig).analyzePractice(input);
      }
      const validation=audio?validateTranscriptionOutput(output):operation==='answer_generation'?validateAnswerGenerationOutput(output,input):validatePracticeAnalysisOutput(output,input);
      if (!validation.valid || output.status!=='ready') throw new GatewayError('INVALID_UPSTREAM_OUTPUT');
      outcome='success'; send(200,output);
    } catch (error) {
      const safe=error instanceof GatewayError?new GatewayError(error.code,requestId):new GatewayError(dispatched?'UPSTREAM_ERROR':'INTERNAL_ERROR',requestId);
      outcome=safe.code; send(safe.status,safe.toJSON());
    } finally {
      if (acquired) { globalActive--; const remaining=(active.get(tokenId!)||1)-1; if (remaining) active.set(tokenId!,remaining); else active.delete(tokenId!); }
      if (dispatched) { try { store!.finish(requestId,(['success','UPSTREAM_TIMEOUT','UPSTREAM_ERROR','INVALID_UPSTREAM_OUTPUT'].includes(outcome)?outcome:'INTERNAL_ERROR') as any); } catch { /* Never refund an uncertain dispatch. */ } }
      if (operation || tokenId) {
        try { (options.onLog||console.log)(JSON.stringify({requestId,operation,tokenId,outcome,latencyMs:Date.now()-started,bytes})); } catch { /* Logs cannot crash handling. */ }
      }
    }
  };
  const server=http.createServer({maxHeaderSize:8192,headersTimeout:config?.headerTimeoutMs||10000,requestTimeout:config?.bodyTimeoutMs||30000,connectionsCheckingInterval:1000},(req,res) => { void handle(req,res); });
  server.on('checkContinue',(req,res) => { void handle(req,res); });
  server.maxConnections=(config?.globalConcurrency||3)*4+8; server.keepAliveTimeout=1000;
  server.on('clientError',(_error,socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); else socket.destroy(); });
  return server;
}
