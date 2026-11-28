import { createServer } from 'http';
import { randomUUID } from 'crypto';
import { GatewayError } from '../../src/ai/contracts/gatewayError';
import { BetaUpstreamTelemetry } from '../../src/server/betaUpstreamTelemetry';
import { ServerOpenAiGptTranscribeProvider, ServerOpenAiLunaAnswerGenerationProvider, ServerOpenAiLunaPracticeAnalysisProvider } from '../../src/server/serverOpenAiAdapters';
import { listenLocalHttp } from '../helpers/localHttp';

const requestId = 'gw_' + randomUUID();
const generation = { requestId, promptEn: 'A question', originalStoryText: 'PRIVATE_USER_TEXT', requestedStyle: 'natural' } as any;
const analysis = { requestId, transcriptRaw: 'PRIVATE_USER_TEXT', promptEn: 'A question' } as any;
const audio = { requestId, audioBuffer: Buffer.from('SYNTHETIC_AUDIO'), audioAsset: { duration_ms: 10000, mime_type: 'audio/m4a' } } as any;

test('allowlist omits content, secrets and malformed metadata; finish logs exactly once only after dispatch', () => {
  const logs: string[] = [];
  const collect = (line: string) => { if (JSON.parse(line).event === 'beta_upstream_attempt') logs.push(line); };
  const telemetry = new BetaUpstreamTelemetry('answer_generation', requestId, undefined, collect);
  telemetry.finish(); expect(logs).toEqual([]);
  telemetry.sent(); telemetry.response(200, 'req_safe-test');
  telemetry.receivedUsage({ input_tokens: 100, input_tokens_details: { cached_tokens: 25, secret: 'PRIVATE' }, output_tokens: 40, prompt: 'PRIVATE', Authorization: 'PRIVATE' });
  telemetry.succeeded(); telemetry.finish(); telemetry.finish();
  expect(logs).toHaveLength(1);
  expect(JSON.parse(logs[0])).toMatchObject({ event: 'beta_upstream_attempt', gatewayRequestId: requestId, openaiRequestId: 'req_safe-test', httpStatus: 200, success: true, usage: { inputTokens: 100, cachedInputTokens: 25, outputTokens: 40 } });
  expect(logs[0]).not.toMatch(/PRIVATE|Authorization|prompt/);
  const malformed = new BetaUpstreamTelemetry('answer_generation', 'PRIVATE', undefined, collect);
  malformed.sent(); malformed.response(200, 'PRIVATE'); malformed.receivedUsage({ input_tokens: 'PRIVATE', output_tokens: -1, input_tokens_details: { cached_tokens: Infinity } });
  malformed.failed(new Error('PRIVATE'), false); malformed.finish();
  expect(logs[1]).not.toContain('PRIVATE');
  expect(JSON.parse(logs[1]).usage).toEqual({ inputTokens:null, cachedInputTokens:null, cacheWriteTokens:null,
    outputTokens:null, reasoningTokens:null, audioDurationSec:null, uncachedInputTokens:null });
  const brokenLogger = new BetaUpstreamTelemetry('transcription', requestId, 10000, () => { throw new Error('sink unavailable'); });
  brokenLogger.sent(); expect(() => brokenLogger.finish()).not.toThrow();
});

test('provider numeric projection rejects arbitrary model/content fields and preserves a recognized dated model',()=>{
  const logs:any[]=[];
  const t=new BetaUpstreamTelemetry('answer_generation',requestId,undefined,line=>logs.push(JSON.parse(line)),'gpt-5.6-terra');
  t.sent();t.response(200);t.responseBodyReceived();
  t.receivedProviderMetadata({model:'gpt-PRIVATE_EMAIL',text:'PRIVATE_SCRIPT',audio:'PRIVATE_AUDIO',
    question:'PRIVATE_QUESTION',Authorization:'PRIVATE_KEY',email:'PRIVATE_EMAIL',usage:{input_tokens:10,output_tokens:1,
      input_tokens_details:{cached_tokens:0,cache_write_tokens:0},output_tokens_details:{reasoning_tokens:2}}});
  t.succeeded();t.finish();expect(logs[1].providerModelId).toBeNull();expect(JSON.stringify(logs)).not.toContain('PRIVATE_');
  expect(logs[1]).toMatchObject({usageIntegrity:'invalid',costMeasurement:'invalid',usage:{uncachedInputTokens:null}});
  const dated=new BetaUpstreamTelemetry('answer_generation','gw_'+randomUUID(),undefined,line=>logs.push(JSON.parse(line)),'gpt-5.6-terra');
  dated.sent();dated.receivedProviderMetadata({model:'gpt-5.6-terra-2026-10-01'});dated.finish();
  expect(logs[3].providerModelId).toBe('gpt-5.6-terra-2026-10-01');
});

describe('real adapters against local MOCK upstream only', () => {
  let upstream: ReturnType<typeof createServer>, baseUrl: string, responseBody: unknown, status: number, requests: number;
  let logs: string[], spy: jest.SpyInstance;
  beforeEach(async () => {
    logs = []; spy = jest.spyOn(console, 'log').mockImplementation(line => {
      if (JSON.parse(String(line)).event === 'beta_upstream_attempt') logs.push(String(line));
    });
    status = 200; requests = 0; responseBody = { text: 'A short synthetic transcript.' };
    upstream = createServer((req, res) => {
      requests++; req.resume();
      res.writeHead(status, { 'Content-Type': 'application/json', 'x-request-id': 'req_local-test' });
      res.end(typeof responseBody === 'string' ? responseBody : JSON.stringify(responseBody));
    });
    baseUrl = await listenLocalHttp(upstream);
  });
  afterEach(async () => { spy.mockRestore(); upstream.closeAllConnections(); await new Promise<void>(r => upstream.close(() => r())); });
  const output = () => ({ status: 'completed', usage: { input_tokens: 111, input_tokens_details: { cached_tokens: 11 }, output_tokens: 22 }, output: [{ type: 'message', content: [{ type: 'output_text', text: '{"private":"PRIVATE_AI_TEXT"}' }] }] });
  const config = () => ({ apiKey: 'synthetic-unit-test-only', baseUrl, isLiveCallAuthorized: true, betaBeforeDispatch: () => {}, timeoutMs: 1000 });

  test('ASR success reports actual dispatch, request ID and audio duration without transcript', async () => {
    await new ServerOpenAiGptTranscribeProvider(config()).transcribe(audio);
    expect(requests).toBe(1); expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0])).toMatchObject({ operation: 'transcription', success: true, openaiRequestId: 'req_local-test',
      clientAudioDurationSec:10, providerAudioDurationSec:null, usage: { audioDurationSec:null } });
    expect(logs[0]).not.toMatch(/synthetic transcript|SYNTHETIC_AUDIO|synthetic-unit-test-only/);
  });
  test.each(['generation', 'analysis'])('%s output-validation failure still records usage once', async operation => {
    responseBody = output();
    const invoke = operation === 'generation' ? () => new ServerOpenAiLunaAnswerGenerationProvider(config()).generateAnswer(generation) : () => new ServerOpenAiLunaPracticeAnalysisProvider(config()).analyzePractice(analysis);
    await expect(invoke()).rejects.toBeDefined();
    expect(requests).toBe(1); expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0])).toMatchObject({ httpStatus: 200, success: false, usage: { inputTokens: 111, cachedInputTokens: 11, outputTokens: 22 } });
    expect(logs[0]).not.toMatch(/PRIVATE|synthetic-unit-test-only/);
  });
  test('HTTP failure and explicit retry each emit one event; malformed JSON is also recorded', async () => {
    status = 500; responseBody = { error: 'PRIVATE_UPSTREAM_ERROR' };
    const provider = new ServerOpenAiLunaAnswerGenerationProvider(config());
    for (let i = 0; i < 2; i++) await expect(provider.generateAnswer(generation)).rejects.toMatchObject({ code: 'UPSTREAM_ERROR' });
    expect(requests).toBe(2); expect(logs).toHaveLength(2);
    expect(logs.every(line => JSON.parse(line).httpStatus === 500)).toBe(true);
    status = 200; responseBody = output();
    (responseBody as any).output[0].content[0].text = '{';
    await expect(provider.generateAnswer(generation)).rejects.toMatchObject({ code: 'INVALID_UPSTREAM_OUTPUT' });
    expect(logs).toHaveLength(3); expect(JSON.parse(logs[2]).errorCode).toBe('INVALID_UPSTREAM_OUTPUT');
    expect(logs.join('')).not.toContain('PRIVATE');
  });
  test.each(['transcription','generation','analysis'])('%s spend-limit rejection reaches the caller and existing correlation log without raw body',async operation=>{
    status=429;responseBody={error:{code:'project_spend_limit_exceeded',message:'PRIVATE_PROVIDER_SECRET'}};
    const invoke=operation==='transcription'?()=>new ServerOpenAiGptTranscribeProvider(config()).transcribe(audio):operation==='generation'?()=>new ServerOpenAiLunaAnswerGenerationProvider(config()).generateAnswer(generation):()=>new ServerOpenAiLunaPracticeAnalysisProvider(config()).analyzePractice(analysis);
    await expect(invoke()).rejects.toMatchObject({code:'PROJECT_SPEND_LIMIT_EXCEEDED',requestId,status:429,retryable:false});
    expect(requests).toBe(1);expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0])).toMatchObject({gatewayRequestId:requestId,openaiRequestId:'req_local-test',httpStatus:429,errorCode:'PROJECT_SPEND_LIMIT_EXCEEDED',outcome:'failure',usage:{inputTokens:null,outputTokens:null}});
    expect(logs.join('')).not.toMatch(/PRIVATE|synthetic-unit-test-only/);
  });
  test.each(['transcription','generation'])('%s HTTP error with unfinished body preserves original UPSTREAM_ERROR rather than timeout',async operation=>{
    upstream.removeAllListeners('request');upstream.on('request',(req,res)=>{
      requests++;req.resume();res.writeHead(500,{'Content-Type':'application/json'});res.flushHeaders();
      res.write('{"usage":'); // Never finishes. Production's existing HTTP error path must cancel it.
    });
    const invoke=operation==='transcription'
      ?()=>new ServerOpenAiGptTranscribeProvider({...config(),timeoutMs:1000}).transcribe(audio)
      :()=>new ServerOpenAiLunaAnswerGenerationProvider({...config(),timeoutMs:1000}).generateAnswer(generation);
    await expect(invoke()).rejects.toMatchObject({code:'UPSTREAM_ERROR',status:502,retryable:true});
    expect(requests).toBe(1);expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0])).toMatchObject({httpStatus:500,errorCode:'UPSTREAM_ERROR',outcome:'failure',
      costMeasurement:'unknown_units',usage:{inputTokens:null}});
  });
  test.each(['transcription','generation'])('%s HTTP success with unfinished body retains the existing timeout even when sink throws',async operation=>{
    upstream.removeAllListeners('request');upstream.on('request',(req,res)=>{
      requests++;req.resume();res.writeHead(200,{'Content-Type':'application/json'});res.flushHeaders();res.write('{');
    });
    spy.mockImplementation(()=>{throw new Error('PRIVATE_SINK');});
    const invoke=operation==='transcription'
      ?()=>new ServerOpenAiGptTranscribeProvider({...config(),timeoutMs:150}).transcribe(audio)
      :()=>new ServerOpenAiLunaAnswerGenerationProvider({...config(),timeoutMs:150}).generateAnswer(generation);
    await expect(invoke()).rejects.toMatchObject({code:'UPSTREAM_TIMEOUT',status:504,retryable:true});
    expect(requests).toBe(1);
  });
  test.each(['transcription','generation'])('%s malformed error body is not read by telemetry and never changes the HTTP error code',async operation=>{
    status=400;responseBody='{PRIVATE_UNPARSEABLE';
    const invoke=operation==='transcription'?()=>new ServerOpenAiGptTranscribeProvider(config()).transcribe(audio)
      :()=>new ServerOpenAiLunaAnswerGenerationProvider(config()).generateAnswer(generation);
    await expect(invoke()).rejects.toMatchObject({code:'UPSTREAM_ERROR',status:502,retryable:true});
    expect(JSON.parse(logs[0])).toMatchObject({httpStatus:400,outcome:'failure',usage:{inputTokens:null,outputTokens:null}});
    expect(logs.join('')).not.toContain('PRIVATE');
  });
  test('quota rejection before fetch emits no upstream attempt', async () => {
    const provider = new ServerOpenAiLunaAnswerGenerationProvider({ ...config(), betaBeforeDispatch: () => { throw new GatewayError('DAILY_QUOTA_EXCEEDED'); } });
    await expect(provider.generateAnswer(generation)).rejects.toMatchObject({ code: 'DAILY_QUOTA_EXCEEDED' });
    expect(requests).toBe(0); expect(logs).toEqual([]);
  });
  test('timed out dispatch has one safe event and cannot leak thrown text', async () => {
    upstream.removeAllListeners('request'); upstream.on('request', req => { requests++; req.resume(); });
    const provider = new ServerOpenAiLunaAnswerGenerationProvider({ ...config(), timeoutMs: 50 });
    await expect(provider.generateAnswer(generation)).rejects.toMatchObject({ code: 'UPSTREAM_TIMEOUT' });
    expect(requests).toBe(1); expect(logs).toHaveLength(1); expect(JSON.parse(logs[0])).toMatchObject({ errorCode: 'UPSTREAM_TIMEOUT', success: false });
  });
});
