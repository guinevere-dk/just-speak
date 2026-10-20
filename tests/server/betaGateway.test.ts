import { createConsentedToken, betaGenerationInput } from '../helpers/closedBeta';
import { createServer, request as httpRequest, Server } from 'http';
import { listenLocalHttp } from '../helpers/localHttp';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { BetaStore } from '../../src/server/betaStore';
import { mockSafetyConfig, safetyConfigFromEnv, BetaSafetyConfig } from '../../src/server/betaConfig';
import { createGatewayServer, mockBetaUpstream, GatewayServerOptions } from '../../src/server/gatewayServer';
import { GatewayError } from '../../src/ai/contracts/gatewayError';
import { globalLiveCallTracker, ServerOpenAiLunaAnswerGenerationProvider } from '../../src/server/serverOpenAiAdapters';

const generation={requestId:'synthetic',promptEn:'Describe your home.',taskType:'description',originalStoryText:'I live in a small home.',requestedStyle:'simple'};
const sampleAudio=Buffer.from([0,0,0,24,102,116,121,112,77,52,65,32,0,0,0,0,109,112,52,50,0,0,0,0]);
function audioForm(mime='audio/m4a', bytes: Uint8Array=sampleAudio) {
  const form=new FormData(); form.append('requestId','synthetic'); form.append('duration_ms','1000');
  form.append('file',new Blob([bytes as any],{type:mime}),'recording.m4a'); return form;
}
describe('Beta gateway — real local HTTP, MOCK upstream, persistent operational store',() => {
  let dir:string, store:BetaStore, config:BetaSafetyConfig, server:Server, url:string;
  let a:ReturnType<BetaStore['create']>,b:ReturnType<BetaStore['create']>,c:ReturnType<BetaStore['create']>;
  let logs:string[];
  const stop=async () => { if (server?.listening) { server.closeAllConnections(); await new Promise<void>(r => server.close(() => r())); } };
  const start=async (overrides:Partial<GatewayServerOptions>={}) => {
    server=createGatewayServer({upstreamMode:'mock',store,safety:config,onLog:entry => logs.push(entry),...overrides});
    url=await listenLocalHttp(server);
  };
  beforeEach(async () => {
    dir=mkdtempSync(join(tmpdir(),'just-speak-beta-test-')); store=new BetaStore(join(dir,'operations.sqlite'));
    config={...mockSafetyConfig(store.path),requestsPerMinute:100}; logs=[];
    a=createConsentedToken(store,'tester-a'); b=createConsentedToken(store,'tester-b'); c=createConsentedToken(store,'tester-c'); await start();
  });
  afterEach(async () => { await stop(); store.close(); rmSync(dir,{recursive:true,force:true}); });
  const auth=(token:string) => ({Authorization:`Bearer ${token}`});
  const generate=(token:string, text=generation.originalStoryText) => fetch(url+'/api/v1/generate-answer',{method:'POST',headers:{...auth(token),'Content-Type':'application/json'},body:JSON.stringify({...betaGenerationInput(),originalStoryText:text})});
  const code=async (res:Response, expected:string) => { expect((await res.json()).error_code).toBe(expected); };

  test('a live-mode listener cannot promote injected mock success into operational readiness or consumption',async()=>{
    await stop();const fixture=jest.fn(mockBetaUpstream);
    await start({upstreamMode:'live',openAiKey:'synthetic-do-not-call',isLiveCallAuthorized:true,mockUpstream:fixture});
    expect((await fetch(url+'/health')).status).toBe(200);expect((await fetch(url+'/readiness')).status).toBe(503);
    expect((await generate(a.token)).status).toBe(503);expect(fixture).not.toHaveBeenCalled();
    expect(store.usage(a.record.id).llm).toBe(0);expect(store.globalUsage()).toBe(0);
    expect(globalLiveCallTracker.getEntries()).toEqual([]);
  });
  test('A/B/C isolation, revocation and >2 sequential calls are independent of verification breaker',async () => {
    config.perTokenDailyLlm=2;
    expect((await generate(a.token)).status).toBe(200); expect((await generate(a.token)).status).toBe(200);
    await code(await generate(a.token),'DAILY_QUOTA_EXCEEDED');
    expect((await generate(b.token)).status).toBe(200);
    store.revoke(a.record.id);
    await code(await generate(a.token),'AUTH_REVOKED');
    expect((await generate(c.token)).status).toBe(200); expect((await generate(b.token)).status).toBe(200);
    expect(store.usage(a.record.id).llm).toBe(2); expect(store.usage(b.record.id).llm).toBe(2); expect(store.usage(c.record.id).llm).toBe(1);
    expect(globalLiveCallTracker.getEntries()).toEqual([]);
  });
  test('quota boundary is atomic under simultaneous requests',async () => {
    config.perTokenDailyLlm=1; config.perTokenConcurrency=2;
    const responses=await Promise.all([generate(a.token),generate(a.token)]);
    expect(responses.map(r => r.status).sort()).toEqual([200,429]);
    expect(store.usage(a.record.id).llm).toBe(1); expect(store.globalUsage()).toBe(1);
  });
  test('global quota boundary is atomic across different testers',async () => {
    config.globalDailyAttempts=1;
    const responses=await Promise.all([generate(a.token),generate(b.token)]);
    expect(responses.map(r => r.status).sort()).toEqual([200,429]);
    expect(store.usage(a.record.id).llm+store.usage(b.record.id).llm).toBe(1);
    expect(store.globalUsage()).toBe(1);
  });
  test('global daily breaker applies to everyone only after exhaustion',async () => {
    config.globalDailyAttempts=2;
    expect((await generate(a.token)).status).toBe(200); expect((await generate(b.token)).status).toBe(200);
    await code(await generate(c.token),'DAILY_QUOTA_EXCEEDED'); expect(store.usage(c.record.id).llm).toBe(0);
  });
  test('token-specific override and all persistent counts/statuses survive gateway/store reopen',async () => {
    const limited=createConsentedToken(store,'limited',1,1);
    expect((await generate(limited.token)).status).toBe(200); store.revoke(b.record.id);
    const path=store.path; await stop(); store.close();
    store=new BetaStore(path); await start();
    await code(await generate(limited.token),'DAILY_QUOTA_EXCEEDED'); await code(await generate(b.token),'AUTH_REVOKED');
    expect((await generate(a.token)).status).toBe(200);
    const rotated=createConsentedToken(store,'tester-b-rotated'); expect((await generate(rotated.token)).status).toBe(200);
    const listing=JSON.stringify(store.list());
    for (const token of [a.token,b.token,c.token,limited.token,rotated.token]) {
      expect(listing.includes(token)).toBe(false);
      expect(readFileSync(path).includes(Buffer.from(token))).toBe(false);
    }
    expect(store.globalUsage()).toBe(3);
  });
  test('headers-only unauthorized / invalid requests get an immediate answer without 100 Continue or body buffering',async () => {
    for (const token of [undefined,'invalid']) {
      let continued=false;
      const result=await new Promise<{status:number;body:string}>(resolve => {
        const req=httpRequest(url+'/api/v1/transcribe',{method:'POST',headers:{...(token?auth(token):{}),'Content-Type':'multipart/form-data; boundary=test','Content-Length':'99999999',Expect:'100-continue'}},res => {
          let body='';res.on('data',d => body+=d);res.on('end',() => { resolve({status:res.statusCode!,body});req.destroy(); });
        }); req.on('continue',() => {continued=true;}); req.on('error',() => {});req.flushHeaders();
      });
      expect(result.status).toBe(401); expect(continued).toBe(false);
      expect(JSON.parse(result.body).error_code).toBe(token?'AUTH_INVALID':'AUTH_REQUIRED');
    }
    expect(store.globalUsage()).toBe(0);
  });
  test('Content-Length and streamed JSON byte caps reject before upstream accounting',async () => {
    config.maxJsonBytes=256;
    await code(await generate(a.token,'x'.repeat(1000)),'REQUEST_TOO_LARGE');
    const streamed=await new Promise<string>(resolve => {
      const req=httpRequest(url+'/api/v1/generate-answer',{method:'POST',headers:{...auth(a.token),'Content-Type':'application/json'}},res => { let body='';res.on('data',d => body+=d);res.on('end',() => resolve(body)); });
      req.on('error',() => {}); req.write('x'.repeat(180));req.write('x'.repeat(180));req.end();
    });
    expect(JSON.parse(streamed).error_code).toBe('REQUEST_TOO_LARGE'); expect(store.globalUsage()).toBe(0);
  });
  test('strict multipart framing, file count, MIME, container signature and audio cap',async () => {
    const post=(body:any, type?:string) => fetch(url+'/api/v1/transcribe',{method:'POST',headers:{...auth(a.token),...(type?{'Content-Type':type}:{})},body});
    await code(await post('x','multipart/form-data'),'INVALID_REQUEST');
    await code(await post('--x\r\n','multipart/form-data; boundary=x'),'INVALID_REQUEST');
    const duplicate=audioForm(); duplicate.append('file',new Blob([sampleAudio]),'second.m4a');
    await code(await post(duplicate),'INVALID_REQUEST');
    await code(await post(audioForm('application/octet-stream')),'UNSUPPORTED_MEDIA');
    await code(await post(audioForm('audio/m4a',Buffer.from('arbitrary binary bytes'))),'UNSUPPORTED_MEDIA');
    config.maxAudioBytes=16;
    await code(await post(audioForm()),'REQUEST_TOO_LARGE');
    expect(store.globalUsage()).toBe(0);
    config.maxAudioBytes=1024;
    expect((await post(audioForm())).status).toBe(200); expect(store.usage(a.record.id).asr).toBe(1);
  });
  test('missing/wrong content type, invalid JSON and malformed input cost zero; no ledger routes',async () => {
    await code(await fetch(url+'/api/v1/generate-answer',{method:'POST',headers:auth(a.token),body:'{}'}),'UNSUPPORTED_MEDIA');
    await code(await fetch(url+'/api/v1/generate-answer',{method:'POST',headers:{...auth(a.token),'Content-Type':'application/json'},body:'{'}),'INVALID_REQUEST');
    await code(await fetch(url+'/api/v1/generate-answer',{method:'POST',headers:{...auth(a.token),'Content-Type':'application/json'},body:'null'}),'INVALID_REQUEST');
    for (const route of ['/call-ledger','/api/v1/call-ledger','/api/v1/mock-ledger']) expect((await fetch(url+route,{headers:auth(a.token)})).status).toBe(404);
    expect(store.globalUsage()).toBe(0);
  });
  test('per-token and global concurrency release without corrupting other testers',async () => {
    await stop();config.globalConcurrency=2;
    const pending:Array<() => void>=[];
    await start({mockUpstream:async (op,input,signal) => { if(input.originalStoryText==='hold') await new Promise<void>(r => {pending.push(r);signal.addEventListener('abort',() => r(),{once:true});}); return mockBetaUpstream(op,input,signal); }});
    const one=generate(a.token,'hold'); while(pending.length<1) await new Promise(r => setTimeout(r,2));
    await code(await generate(a.token),'CONCURRENCY_LIMIT');
    const two=generate(b.token,'hold'); while(pending.length<2) await new Promise(r => setTimeout(r,2));
    await code(await generate(c.token),'CONCURRENCY_LIMIT');
    pending.forEach(r => r()); expect((await one).status).toBe(200);expect((await two).status).toBe(200);
    expect((await generate(c.token)).status).toBe(200);expect(store.globalUsage()).toBe(3);
  });
  test('hanging body times out with no upstream attempt and frees its admission slot',async () => {
    await stop();config.bodyTimeoutMs=80;config.headerTimeoutMs=40;await start();
    const body=await new Promise<string>(resolve => {
      const req=httpRequest(url+'/api/v1/generate-answer',{method:'POST',headers:{...auth(a.token),'Content-Type':'application/json','Content-Length':'200'}},res => {let output='';res.on('data',d => output+=d);res.on('end',() => {resolve(output);req.destroy();});});
      req.on('error',() => {});req.write('{');
    });
    expect(JSON.parse(body).error_code).toBe('REQUEST_TIMEOUT');expect(store.globalUsage()).toBe(0);
    expect((await generate(a.token)).status).toBe(200);
  });
  test('sent failures and retries each count; response/logs redact arbitrary upstream errors',async () => {
    await stop();let calls=0;
    const sensitive='synthetic transcript and Authorization must never escape';
    await start({mockUpstream:async () => {calls++;throw new Error(sensitive+a.token);}});
    for(let i=0;i<2;i++) {const res=await generate(a.token);const body=await res.text();expect(res.status).toBe(502);expect(JSON.parse(body).error_code).toBe('UPSTREAM_ERROR');expect(body.includes(sensitive)).toBe(false);expect(body.includes(a.token)).toBe(false);}
    expect(calls).toBe(2);expect(store.usage(a.record.id).llm).toBe(2);
    expect(logs.join('').includes(a.token)).toBe(false);expect(logs.join('').includes(sensitive)).toBe(false);expect(logs.join('').includes(generation.originalStoryText)).toBe(false);
  });
  test('upstream timeout cancels, consumes once, then releases the slot; invalid output is safe',async () => {
    await stop();config.llmTimeoutMs=30;let aborted=false;
    await start({mockUpstream:async (_op,_input,signal) => new Promise((_,reject) => signal.addEventListener('abort',() => {aborted=true;reject(new GatewayError('UPSTREAM_TIMEOUT'));},{once:true}))});
    await code(await generate(a.token),'UPSTREAM_TIMEOUT');expect(aborted).toBe(true);expect(store.globalUsage()).toBe(1);
    await stop();await start({mockUpstream:async () => ({schema_version:'1.0',status:'ready'})});
    await code(await generate(a.token),'INVALID_UPSTREAM_OUTPUT');expect(store.globalUsage()).toBe(2);
  });
  test('rate rejection adds zero upstream usage and does not block B',async () => {
    config.requestsPerMinute=1;expect((await generate(a.token)).status).toBe(200);
    await code(await generate(a.token),'RATE_LIMITED');expect((await generate(b.token)).status).toBe(200);expect(store.globalUsage()).toBe(2);
  });
  test('health is liveness only; live safety missing/invalid or unauthorized means not-ready and no dispatch',async () => {
    for (const overrides of [{safety:undefined},{openAiKey:undefined},{isLiveCallAuthorized:false}]) {
      await stop();await start({upstreamMode:'live',openAiKey:'synthetic-unit-test-only',isLiveCallAuthorized:true,...overrides});
      expect((await fetch(url+'/health')).status).toBe(200);expect((await fetch(url+'/readiness')).status).toBe(503);
      await code(await generate(a.token),'SERVICE_NOT_READY');
    }
    expect(store.globalUsage()).toBe(0);
    expect(safetyConfigFromEnv({},'live')).toBeUndefined();
    const completeLiveEnv: Record<string,string> = {
      BETA_AUTH_ENABLED:'1',BETA_PERSISTENT_ROOT:dir,BETA_STORE_PATH:store.path,
      BETA_DAILY_ASR_LIMIT:'20',BETA_DAILY_LLM_LIMIT:'40',BETA_GLOBAL_DAILY_LIMIT:'300',
      BETA_REQUESTS_PER_MINUTE:'12',BETA_PER_TOKEN_CONCURRENCY:'1',BETA_GLOBAL_CONCURRENCY:'3',
      BETA_MAX_AUDIO_BYTES:String(4*1024*1024),BETA_MAX_JSON_BYTES:String(64*1024),
      BETA_BODY_TIMEOUT_MS:'30000',BETA_HEADER_TIMEOUT_MS:'10000',
      BETA_ASR_TIMEOUT_MS:'45000',BETA_LLM_TIMEOUT_MS:'30000',
    };
    expect(safetyConfigFromEnv(completeLiveEnv,'live')).toBeDefined();
    for (const required of ['BETA_AUTH_ENABLED','BETA_PERSISTENT_ROOT','BETA_STORE_PATH','BETA_DAILY_ASR_LIMIT','BETA_GLOBAL_DAILY_LIMIT']) {
      const incomplete={...completeLiveEnv}; delete incomplete[required];
      expect(safetyConfigFromEnv(incomplete,'live')).toBeUndefined();
    }
    expect(safetyConfigFromEnv({...completeLiveEnv,BETA_STORE_PATH:'.local-beta/gateway.sqlite'},'live')).toBeUndefined();
    expect(safetyConfigFromEnv({...completeLiveEnv,BETA_PERSISTENT_ROOT:store.path},'live')).toBeUndefined();
    expect(safetyConfigFromEnv({BETA_AUTH_ENABLED:'0'},'mock')).toBeUndefined();
    expect(safetyConfigFromEnv({BETA_MAX_AUDIO_BYTES:'Infinity'},'mock')).toBeUndefined();
  });
});

test('production adapter cancels a local MOCK HTTP upstream; no real credential or OpenAI request',async () => {
  let closed=false, received=false, sent=0;
  const upstream=createServer((req,res) => {received=true;req.resume();res.on('close',() => {closed=true;});});
  const baseUrl=await listenLocalHttp(upstream);
  try {
    const provider=new ServerOpenAiLunaAnswerGenerationProvider({apiKey:'synthetic-unit-test-only',baseUrl,isLiveCallAuthorized:true,timeoutMs:500,betaBeforeDispatch:() => {sent++;}});
    await expect(provider.generateAnswer(generation as any)).rejects.toMatchObject({code:'UPSTREAM_TIMEOUT'});
    // Local connection setup and close notifications vary on loaded Windows hosts.
    // Keep real in-flight cancellation assertions, without a single 20ms scheduling assumption.
    for(let i=0;i<100&&!closed;i++)await new Promise(r=>setTimeout(r,20));
    expect(received).toBe(true);expect(closed).toBe(true);expect(sent).toBe(1);
  } finally {upstream.closeAllConnections();await new Promise<void>(r => upstream.close(() => r()));}
});
