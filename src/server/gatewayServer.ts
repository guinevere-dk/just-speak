import {AccountDispatchIdentity,AccountAttemptBudget} from './adaptiveAiLimits';
import {assertPublicLiveBlocked} from './publicLiveBoundary';
import {APP_UPDATE_POLICY_PATH,AppUpdatePolicy,DEFAULT_UPDATE_POLICY} from '../config/appUpdate';
import {ADMIN_MONITOR_ACCESS,ADMIN_MONITOR_STATUS} from '../config/adminMonitor';
import type {AdminMonitor} from './admin/adminMonitor';
import {privacyPolicyPage} from './accounts/privacyPolicyPage';
import type {SqliteAiReports} from './accounts/aiReports';
import * as http from 'http';
import { createHash, randomUUID } from 'crypto';
import { ANSWER_PROMPT_REVISION, PRODUCT_AI_MODELS } from '../config/aiModels';
import { resolve } from 'path';
import { BetaSafetyConfig, validSafetyConfig } from './betaConfig';
import { BetaOperation, BetaStore } from './betaStore';
import { GatewayError } from '../ai/contracts/gatewayError';
import { parseBetaRequest, readBoundedBody } from './betaRequest';
import { FakeAiQualityProvider } from '../ai/adapters/fakeAiQualityProvider';
import { mockRecallAnalysis, MOCK_RECALL_TRANSCRIPT } from './mockRecallAnalysis';
import { validateTranscriptionOutput, validateAnswerGenerationOutput, validatePracticeAnalysisOutput } from '../ai/contracts';
import { ANSWER_GENERATION_SYSTEM_PROMPT, ServerOpenAiGptTranscribeProvider, ServerOpenAiTerraAnswerGenerationProvider, ServerOpenAiLunaPracticeAnalysisProvider } from './serverOpenAiAdapters';
import { defaultPlayIntegrityPolicy, evaluatePlayIntegrityVerdict, PlayIntegrityDecodeError, PlayIntegrityPolicy, PlayIntegrityVerifier } from './playIntegrity';
import type { AppleAppAttestVerifier } from './appleAppAttest';
import type { AppleTokenRevoker } from './accounts/appleTokenRevoker';
import { costContext, costRequestKey, logCostEvent } from './costTelemetry';
import {isAdmissionRoute} from './accounts/accountAdmissionRoutes';
import { createAccountRouteHandler, isAccountRoute } from './accounts/accountRoutes';
import type { AccountSessionService } from './accounts/accountSessionService';
import { isAccountCommerceRoute } from './billing/accountBillingRoutes';
import type {AccountAiContext} from './accounts/accountAiRoutes';
import type {SqliteAccountServiceParticipation} from './accounts/accountServiceParticipation';
import type {LocalMaintenanceQuiescence,MaintenanceWriterLease} from './accounts/maintenanceQuiescence';
import {trackMaintenanceWork,withMaintenanceWriter} from './accounts/maintenanceWork';

import type {SqliteAccountDeletionRequests} from './accounts/accountDeletionRequests';
import {accountDeletionPage} from './accounts/accountDeletionPage';
import {supportPage} from './accounts/supportPage';
export interface GatewayServerOptions {
  accountCostCandidate?:true;
  accountManagedCost?:true;
  /** Internal synthetic harness only; no runtime/env/HTTP activation. */
  quiescence?:LocalMaintenanceQuiescence;
  accountDeletions?:SqliteAccountDeletionRequests;
  accountReports?:SqliteAiReports;
  accountOperations?:AdminMonitor;
  appUpdatePolicy?:AppUpdatePolicy;
  upstreamMode: 'mock' | 'live'; safety?: BetaSafetyConfig; store?: BetaStore;
  openAiProjectId?: string;
  openAiKey?: string; isLiveCallAuthorized?: boolean; onLog?: (entry: string) => void;
  /** Public release signer fingerprints, never private signing keys. */
  appLinkFingerprints?: string[];
  playIntegrityVerifier?: PlayIntegrityVerifier;
  playIntegrityPolicy?: PlayIntegrityPolicy;
  appleAppAttestVerifier?: AppleAppAttestVerifier;
  appleTokenRevoker?: AppleTokenRevoker;
  /** Optional, owner-configured Firebase account authority. Never replaces
   * install/Integrity/quota checks or grants AI/subscription entitlement. */
  accountSessions?: AccountSessionService;
  accountParticipation?:SqliteAccountServiceParticipation;
  /** Optional verified account/ledger integration. Unset in the deployed runtime. */
  accountAdmission?: (req:http.IncomingMessage,res:http.ServerResponse)=>Promise<void>;
  accountBilling?: (req:http.IncomingMessage,res:http.ServerResponse)=>Promise<void>;
  /** Explicit owner-configured account AI handler; never falls back to beta when account headers are present. */
  accountAi?: (req:http.IncomingMessage,res:http.ServerResponse,ctx:AccountAiContext)=>Promise<void>;
  /** Optional small account canary budget; never raises existing limits. */
  accountRequestBudget?:{maximumActive:number;reservedGlobalSlots:number;maximumRequestsPerMinute:number};
  /** Optional separate per-install minute cap for lightweight authenticated
   * read/session/result-recovery routes. Never applies to AI dispatch or
   * sensitive mutations (which stay strictly capped at safety.requestsPerMinute). */
  accountReadRequestsPerMinute?: number;
  accountAttemptBudget?:(identity:AccountDispatchIdentity)=>AccountAttemptBudget;
  accountInstallAdmission?:(header:string|undefined)=>void;
  readinessCheck?:()=>boolean;
  /** Separately OIDC-authenticated Pub/Sub mount. Unset in runGateway; never accepts installation/Firebase auth. */
  billingNotifications?:(req:http.IncomingMessage,res:http.ServerResponse)=>Promise<void>;
  /** Separately JWS-authenticated App Store Server Notifications V2 mount. */
  appleBillingNotifications?:(req:http.IncomingMessage,res:http.ServerResponse)=>Promise<void>;
  /** MOCK mode only; tests must honor cancellation. Never accepted by live readiness. */
  mockUpstream?: (operation: BetaOperation, request: any, signal: AbortSignal) => Promise<any>;
}
export async function mockBetaUpstream(operation: BetaOperation, request: any, signal: AbortSignal): Promise<any> {
  if (signal.aborted) throw new GatewayError('UPSTREAM_TIMEOUT');
  const fake = new FakeAiQualityProvider({ simulatedLatencyMs:0, customTranscript:MOCK_RECALL_TRANSCRIPT });
  const output = operation === 'transcription' ? await fake.transcribe(request)
    : operation === 'answer_generation' ? await fake.generateAnswer(request)
    : request.isRecallSpeaking ? mockRecallAnalysis(request) : await fake.analyzePractice(request);
  if (operation === 'answer_generation') return { schema_version:'1.1', status:'ready',
    answer:'I enjoy spending time at home. It helps me relax.', question_alignment:'on_question',
    feedback_cards:[{type:'next_practice',title_ko:'예시 피드백',message_ko:'연결 확인용 예시입니다. 실제 답변 분석 결과가 아닙니다.'}],
    expressions:[{english_expression:'spend time at home',meaning_ko:'집에서 시간을 보내다',usage_example:'I enjoy spending time at home.',source_type:'ai_suggested_expression'}],
    provider_metadata:{provider:'gateway_mock',model:PRODUCT_AI_MODELS.answerGeneration,style:request.requestedStyle} };
  return { ...output, provider_metadata:{ ...output.provider_metadata, provider:'gateway_mock' } };
}
const routes: Record<string,BetaOperation> = { '/api/v1/transcribe':'transcription', '/api/v1/generate-answer':'answer_generation', '/api/v1/analyze-practice':'practice_analysis' };
const ACCOUNT_READ_RATE_PATHS = new Set<string>([
  '/api/v1/account/challenge',
  '/api/v1/account/session',
  '/api/v1/account/status',
  '/api/v1/account/logout',
  '/api/v1/account/service/status',
  '/api/v1/account/deletion/status',
  '/api/v1/billing/allowance',
  '/api/v1/billing/status',
  '/api/v1/billing/receipts',
  '/api/v1/account/ai-result',
  ADMIN_MONITOR_ACCESS,
  ADMIN_MONITOR_STATUS,
]);
export function createGatewayServer(options: GatewayServerOptions): http.Server {
  if(options.upstreamMode==='live')assertPublicLiveBlocked();
  if(options.upstreamMode==='live'&&process.env.VERORY_MANAGED_AI_BUDGET_ENABLED==='1'&&!options.accountManagedCost)throw Error('SINGLE_AI_AUTHORITY_REQUIRED');
  if(options.accountCostCandidate&&(process.env.NODE_ENV!=='test'||options.upstreamMode!=='mock'))throw Error('COST_CANDIDATE_ONLY');
  if (options.accountAdmission && (process.env.NODE_ENV !== 'test' || options.upstreamMode !== 'mock')) throw Error('ADMISSION_NONPRODUCTION_ONLY');
  const { safety:config, store } = options;
  const budget=options.accountRequestBudget;
  if(budget&&(!config||!Number.isSafeInteger(budget.maximumActive)||budget.maximumActive!==1||budget.reservedGlobalSlots!==1
    ||config.globalConcurrency<=budget.reservedGlobalSlots||!Number.isSafeInteger(budget.maximumRequestsPerMinute)||budget.maximumRequestsPerMinute<1||budget.maximumRequestsPerMinute>12))throw Error('ACCOUNT_BUDGET_INVALID');
  const readLimit = options.accountReadRequestsPerMinute;
  if (readLimit !== undefined && (!config || !Number.isSafeInteger(readLimit) || readLimit < config.requestsPerMinute || readLimit > 60)) {
    throw Error('ACCOUNT_READ_LIMIT_INVALID');
  }
  const modeValid = options.upstreamMode === 'mock' || options.upstreamMode === 'live';
  const ready = () => (!options.quiescence||options.quiescence.snapshot().state==='ACTIVE') && modeValid && validSafetyConfig(config) && store?.path === resolve(config.storePath) && store.ready() && (options.readinessCheck?.()??true)
    && (options.upstreamMode === 'mock' || (options.isLiveCallAuthorized === true && Boolean(options.openAiKey?.trim()) && !options.mockUpstream));
  const active = new Map<string,number>(); let globalActive = 0;
  const minuteCounts = new Map<string,{ minute:number; count:number }>();
  const aiMinuteCounts = new Map<string, { minute: number; count: number }>();
  const accountReadMinuteCounts = new Map<string, { minute: number; count: number }>();
  const accountWriteMinuteCounts = new Map<string, { minute: number; count: number }>();
  let activationMinute = -1, activationCount = 0, activationActive = 0;
  let bootstrapMinute = -1, bootstrapCount = 0, bootstrapActive = 0;
  let notificationMinute=-1,notificationCount=0;
  let accountActive=0,accountMinute=-1,accountCount=0;
  const accountHandler = options.accountSessions && createAccountRouteHandler(options.accountSessions,options.accountParticipation,options.accountDeletions,options.accountReports,options.accountOperations,options.appleTokenRevoker);
  const handle = async (req: http.IncomingMessage,res: http.ServerResponse) => {
    const requestId='gw_'+randomUUID(), started=Date.now();
    let tokenId: string | undefined, operation: BetaOperation | undefined, acquired=false, acquiredAccount=false, dispatched=false, bytes=0;
    let outcome='INTERNAL_ERROR';
    let accountError:{status:number;errorCode:string;stage:string}|undefined;
    const controller=new AbortController();
    const logPlay=(stage:string,details:Record<string,unknown>={})=>{try{(options.onLog||console.log)(JSON.stringify({event:'play_integrity_bootstrap',requestId,stage,...details}));}catch{/* Diagnostics cannot affect authorization. */}};
    const send = (status: number,data: unknown) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status,{ 'Content-Type':'application/json','Cache-Control':'no-store','Connection':'close','X-Content-Type-Options':'nosniff' }); res.end(JSON.stringify(data));
    };
    res.on('finish',() => { if (!req.complete) req.destroy(); });
    res.on('close',() => { if (!res.writableEnded) controller.abort(); });
    try {
      const path=(req.url||'').split('?')[0];
      if(options.upstreamMode==='live')assertPublicLiveBlocked();
      if(req.method==='GET'&&path===APP_UPDATE_POLICY_PATH){send(200,options.appUpdatePolicy??DEFAULT_UPDATE_POLICY);return;}
      if(req.method==='GET'&&path==='/privacy-policy'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});res.end(privacyPolicyPage());return;}
      if(req.method==='GET'&&path==='/account-deletion'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});res.end(accountDeletionPage());return;}
      if(req.method==='GET'&&path==='/support'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});res.end(supportPage());return;}
      if (req.method==='GET' && ['/health','/api/v1/health'].includes(path)) { send(200,{status:'healthy'}); return; }
      if (req.method==='GET' && ['/readiness','/api/v1/readiness'].includes(path)) { const safe=ready(); send(safe?200:503,{status:safe?'ready':'not_ready'}); return; }
      if (req.method === 'GET' && path === '/.well-known/assetlinks.json') {
        const fingerprints = options.appLinkFingerprints || [];
        if (!fingerprints.length || fingerprints.some(f => !/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(f))) { send(404,{error_code:'NOT_FOUND'}); return; }
        send(200,[{ relation:['delegate_permission/common.handle_all_urls'], target:{ namespace:'android_app', package_name:'com.justspeak.app', sha256_cert_fingerprints:fingerprints } }]); return;
      }
      if (req.method === 'GET' && path === '/activate') {
        res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer',
          'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'", 'X-Content-Type-Options':'nosniff' });
      res.end('<!doctype html><html lang="ko"><meta name="viewport" content="width=device-width,initial-scale=1"><title>매일 오픽 베타 초대</title><h1>매일 오픽 베타 초대</h1><p>앱을 설치한 뒤 전달받은 초대 링크를 다시 눌러 주세요. 앱이 열리지 않으면 초대 담당자에게 알려 주세요.</p></html>'); return;
      }
      if(path==='/api/v1/billing/rtdn'){
        if(!ready()||!options.billingNotifications)throw new GatewayError('SERVICE_NOT_READY');
        const minute=Math.floor(Date.now()/60000);if(notificationMinute!==minute){notificationMinute=minute;notificationCount=0;}
        if(++notificationCount>30)throw new GatewayError('RATE_LIMITED');
        if(globalActive>=config!.globalConcurrency)throw new GatewayError('CONCURRENCY_LIMIT');
        globalActive++;acquired=true;await options.billingNotifications(req,res);outcome=res.statusCode<400?'success':'INTERNAL_ERROR';return;
      }
      if(path==='/api/v1/billing/apple-notifications'){
        if(!ready()||!options.appleBillingNotifications)throw new GatewayError('SERVICE_NOT_READY');
        const minute=Math.floor(Date.now()/60000);if(notificationMinute!==minute){notificationMinute=minute;notificationCount=0;}
        if(++notificationCount>30)throw new GatewayError('RATE_LIMITED');
        if(globalActive>=config!.globalConcurrency)throw new GatewayError('CONCURRENCY_LIMIT');
        globalActive++;acquired=true;await options.appleBillingNotifications(req,res);outcome=res.statusCode<400?'success':'INTERNAL_ERROR';return;
      }
      if(req.method==='POST'&&(path==='/api/v1/play-bootstrap/challenge'||path==='/api/v1/play-bootstrap/verify')){
        if(!ready())throw new GatewayError('SERVICE_NOT_READY');
        if(!options.playIntegrityVerifier)throw new GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');
        const minute=Math.floor(Date.now()/60000);if(bootstrapMinute!==minute){bootstrapMinute=minute;bootstrapCount=0;}
        if(++bootstrapCount>30)throw new GatewayError('RATE_LIMITED');
        if(bootstrapActive>=3)throw new GatewayError('CONCURRENCY_LIMIT');
        if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')||req.headers['content-encoding'])throw new GatewayError('INVALID_REQUEST');
        if(req.headers['content-length']&&Number(req.headers['content-length'])>24*1024)throw new GatewayError('REQUEST_TOO_LARGE');
        bootstrapActive++;
        try{
          if(req.headers.expect?.toLowerCase()==='100-continue')res.writeContinue();
          const raw=await readBoundedBody(req,24*1024,config!.bodyTimeoutMs);let input:any;
          try{input=JSON.parse(raw.toString('utf8'));}catch{throw new GatewayError('PLAY_VERIFICATION_FAILED');}
          if(!input||typeof input!=='object'||Array.isArray(input))throw new GatewayError('PLAY_VERIFICATION_FAILED');
          if(path.endsWith('/challenge')){
            if(Object.keys(input).some(k=>k!=='install_id')||typeof input.install_id!=='string')throw new GatewayError('PLAY_VERIFICATION_FAILED');
            const challenge=store!.createPlayChallenge(input.install_id);logPlay('challenge_issued',{internalFailureCode:null});
            send(200,challenge);outcome='success';return;
          }
          if(Object.keys(input).some(k=>!['challenge_id','install_id','nonce','integrity_token'].includes(k))||
              !['challenge_id','install_id','nonce','integrity_token'].every(k=>typeof input[k]==='string'))throw new GatewayError('PLAY_VERIFICATION_FAILED');
          logPlay('token_received',{tokenPresent:input.integrity_token.length>0,tokenLengthAccepted:input.integrity_token.length>=100&&input.integrity_token.length<=20_000});
          const challengeDiagnostic=store!.diagnosePlayChallenge(input.challenge_id,input.install_id,input.nonce);
          logPlay('challenge_validated',{nonceMatch:challengeDiagnostic.nonceMatch,bindingMatch:challengeDiagnostic.bindingMatch,
            internalFailureCode:challengeDiagnostic.valid?null:challengeDiagnostic.code});
          if(!challengeDiagnostic.valid)throw new GatewayError('PLAY_VERIFICATION_FAILED');
          let verdict;try{verdict=await options.playIntegrityVerifier.decode(input.integrity_token);}
          catch(error){const diagnostic=error instanceof PlayIntegrityDecodeError?error:undefined;
            logPlay('google_decode_failed',{googleHttpStatus:diagnostic?.httpStatus??null,googleErrorCode:diagnostic?.googleErrorCode??null,
              internalFailureCode:diagnostic?.diagnosticCode||'PLAY_DECODE_FAILED'});throw new GatewayError('PLAY_VERIFICATION_FAILED');}
          logPlay('google_decode_succeeded',{internalFailureCode:null});
          const policy=options.playIntegrityPolicy||defaultPlayIntegrityPolicy();
          const evaluation=evaluatePlayIntegrityVerdict(verdict,input.nonce,policy);
          logPlay('verdict_validated',{...evaluation.sanitized,internalFailureCode:evaluation.valid?null:evaluation.code});
          if(!evaluation.valid)throw new GatewayError('PLAY_VERIFICATION_FAILED');
          let session;try{session=store!.completePlayBootstrap({challengeId:input.challenge_id,installId:input.install_id,nonce:input.nonce,
            packageName:policy.packageName,certificateSha256:policy.certificateSha256,versionCode:Number(verdict.appIntegrity!.versionCode)});}
          catch(error){logPlay('credential_issue_failed',{internalFailureCode:error instanceof GatewayError?error.code:'SESSION_ISSUE_FAILED'});throw error;}
          logPlay('credential_issued',{internalFailureCode:null});
          send(200,session);outcome='success';return;
        }finally{bootstrapActive--;}
      }
      if(req.method==='POST'&&(path==='/api/v1/apple-bootstrap/challenge'||path==='/api/v1/apple-bootstrap/verify')){
        if(!ready())throw new GatewayError('SERVICE_NOT_READY');
        if(!options.appleAppAttestVerifier)throw new GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');
        const minute=Math.floor(Date.now()/60000);if(bootstrapMinute!==minute){bootstrapMinute=minute;bootstrapCount=0;}
        if(++bootstrapCount>30)throw new GatewayError('RATE_LIMITED');
        if(bootstrapActive>=3)throw new GatewayError('CONCURRENCY_LIMIT');
        if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')||req.headers['content-encoding'])throw new GatewayError('INVALID_REQUEST');
        if(req.headers['content-length']&&Number(req.headers['content-length'])>32*1024)throw new GatewayError('REQUEST_TOO_LARGE');
        bootstrapActive++;
        try{
          if(req.headers.expect?.toLowerCase()==='100-continue')res.writeContinue();
          const raw=await readBoundedBody(req,32*1024,config!.bodyTimeoutMs);let input:any;
          try{input=JSON.parse(raw.toString('utf8'));}catch{throw new GatewayError('PLAY_VERIFICATION_FAILED');}
          if(!input||typeof input!=='object'||Array.isArray(input))throw new GatewayError('PLAY_VERIFICATION_FAILED');
          if(path.endsWith('/challenge')){
            if(Object.keys(input).some(k=>k!=='install_id')||typeof input.install_id!=='string')throw new GatewayError('PLAY_VERIFICATION_FAILED');
            const challenge=store!.createAppleChallenge(input.install_id);
            send(200,challenge);outcome='success';return;
          }
          if(Object.keys(input).some(k=>!['challenge_id','install_id','nonce','key_id','attestation'].includes(k))||
              !['challenge_id','install_id','nonce','key_id','attestation'].every(k=>typeof input[k]==='string'))throw new GatewayError('PLAY_VERIFICATION_FAILED');
          const challengeDiagnostic=store!.diagnoseAppleChallenge(input.challenge_id,input.install_id,input.nonce);
          if(!challengeDiagnostic.valid)throw new GatewayError('PLAY_VERIFICATION_FAILED');
          const verdict=options.appleAppAttestVerifier.verifyAttestation({keyId:input.key_id,attestation:input.attestation,nonce:input.nonce});
          if(!verdict.valid||!verdict.environment)throw new GatewayError('PLAY_VERIFICATION_FAILED');
          const session=store!.completeAppleBootstrap({challengeId:input.challenge_id,installId:input.install_id,nonce:input.nonce,
            bundleId:'com.maeilopic.app',keyId:input.key_id,environment:verdict.environment});
          send(200,session);outcome='success';return;
        }finally{bootstrapActive--;}
      }
      const accountRecovery=path==='/api/v1/account/ai-result';
      const accountOperation=accountRecovery?'answer_generation' as const:Object.prototype.hasOwnProperty.call(routes,path)?routes[path]:undefined;
      const accountAiRequest=accountRecovery||!!accountOperation&&!!(req.headers['x-verory-account-session']||req.headers['x-verory-firebase-token']||req.headers['x-verory-ai-workflow']);
      if (isAdmissionRoute(path)||isAccountRoute(path)||isAccountCommerceRoute(path)||accountAiRequest) {
        const handler=isAdmissionRoute(path)?options.accountAdmission:accountAiRequest?options.accountAi:isAccountCommerceRoute(path)?options.accountBilling:accountHandler;
        if (!ready() || !handler) throw new GatewayError('SERVICE_NOT_READY');
        options.accountInstallAdmission?.(req.headers.authorization);
        tokenId = store!.accountInstallProof(req.headers.authorization).tokenId;
        const minute = Math.floor(Date.now() / 60_000);
        if(budget){
          if(accountMinute!==minute){accountMinute=minute;accountCount=0;}
          if(accountCount>=budget.maximumRequestsPerMinute)throw new GatewayError('RATE_LIMITED');
          if(accountActive>=budget.maximumActive||globalActive>=config!.globalConcurrency-budget.reservedGlobalSlots)throw new GatewayError('CONCURRENCY_LIMIT');
          accountCount++;
        }
        if (readLimit === undefined) {
          for (const [id, value] of minuteCounts) if (value.minute !== minute) minuteCounts.delete(id);
          const rate = minuteCounts.get(tokenId) || { minute, count: 0 };
          if (rate.count >= config!.requestsPerMinute) throw new GatewayError('RATE_LIMITED');
          rate.count++; minuteCounts.set(tokenId, rate);
        } else {
          const aiDispatchRequest = accountAiRequest && !accountRecovery;
          const bucket = aiDispatchRequest
            ? aiMinuteCounts
            : ACCOUNT_READ_RATE_PATHS.has(path)
              ? accountReadMinuteCounts
              : accountWriteMinuteCounts;
          const limit = !aiDispatchRequest && ACCOUNT_READ_RATE_PATHS.has(path)
            ? readLimit
            : config!.requestsPerMinute;
          for (const [id, value] of bucket) if (value.minute !== minute) bucket.delete(id);
          const rate = bucket.get(tokenId) || { minute, count: 0 };
          if (rate.count >= limit) throw new GatewayError('RATE_LIMITED');
          rate.count++; bucket.set(tokenId, rate);
        }
        if (globalActive >= config!.globalConcurrency || (active.get(tokenId) || 0) >= config!.perTokenConcurrency)
          throw new GatewayError('CONCURRENCY_LIMIT');
        globalActive++; active.set(tokenId, (active.get(tokenId) || 0) + 1); acquired = true;
        if(budget){accountActive++;acquiredAccount=true;}
        if(accountAiRequest){
          operation=accountOperation;
          await options.accountAi!(req,res,{synthetic:options.upstreamMode==='mock',assertDispatchReady:()=>{if(!ready())throw new GatewayError('SERVICE_NOT_READY');},
            reportMockAsrUsage:statistic=>options.onLog?.(JSON.stringify({event:'account_mock_asr_usage',...statistic})),
            reportError:info=>{accountError=info;},
            operation:operation!,safety:config!,execute:async(input,signal,beforeDispatch,assertParticipation,identity)=>{
            input.requestId=requestId;
            const admit=()=>{if(signal.aborted)throw new GatewayError('REQUEST_TIMEOUT');beforeDispatch(()=>{if(options.accountAttemptBudget&&!identity)throw new GatewayError('SERVICE_NOT_READY');
              let attemptBudget:AccountAttemptBudget|undefined;
              try{attemptBudget=options.accountAttemptBudget?.(identity!);}catch{throw new GatewayError('SERVICE_NOT_READY');}
              store!.reserveAccount(tokenId!,operation!,requestId,config!,assertParticipation,attemptBudget);dispatched=true;});};
            if(options.upstreamMode==='mock'){
              const timeout=new AbortController(),abort=()=>timeout.abort();signal.addEventListener('abort',abort,{once:true});
              const timer=setTimeout(abort,operation==='transcription'?config!.asrTimeoutMs:config!.llmTimeoutMs);
              try{admit();return await Promise.race([trackMaintenanceWork(()=>(options.mockUpstream||mockBetaUpstream)(operation!,input,timeout.signal)),
                new Promise<never>((_,reject)=>timeout.signal.addEventListener('abort',()=>reject(new GatewayError('UPSTREAM_TIMEOUT')),{once:true}))]);}
              finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
            }
            const cost=costContext(tokenId!,input.submissionId,input.costTrace,operation!,operation==='answer_generation'?createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex'):null,operation==='answer_generation'?ANSWER_PROMPT_REVISION:null);
            const adapter={apiKey:options.openAiKey,projectId:options.openAiProjectId,isLiveCallAuthorized:true,timeoutMs:operation==='transcription'?config!.asrTimeoutMs:config!.llmTimeoutMs,
              signal,betaBeforeDispatch:admit,betaTelemetry:{context:cost,log:options.onLog||console.log}};
            return operation==='transcription'?new ServerOpenAiGptTranscribeProvider(adapter).transcribe(input):operation==='answer_generation'?
              new ServerOpenAiTerraAnswerGenerationProvider(adapter).generateAnswer(input):new ServerOpenAiLunaPracticeAnalysisProvider(adapter).analyzePractice(input);
          }});
        }else await (handler as (req:http.IncomingMessage,res:http.ServerResponse)=>Promise<void>)(req,res);
        outcome=res.statusCode<400?'success':(accountError?.errorCode??'INTERNAL_ERROR');return;
      }
      if (req.method === 'POST' && path === '/api/v1/activate') {
        if (!ready()) throw new GatewayError('SERVICE_NOT_READY');
        const minute = Math.floor(Date.now()/60000);
        if (activationMinute !== minute) { activationMinute = minute; activationCount = 0; }
        // Global bound also works behind a proxy without trusting spoofable forwarded IPs.
        if (++activationCount > 20) throw new GatewayError('RATE_LIMITED');
        if (activationActive >= 2) throw new GatewayError('CONCURRENCY_LIMIT');
        if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') || req.headers['content-encoding']) throw new GatewayError('UNSUPPORTED_MEDIA');
        if (req.headers['content-length'] && Number(req.headers['content-length']) > 1024) throw new GatewayError('REQUEST_TOO_LARGE');
        activationActive++;
        try {
          if (req.headers.expect?.toLowerCase() === '100-continue') res.writeContinue();
          const raw = await readBoundedBody(req,1024,config!.bodyTimeoutMs);
          let input: any; try { input = JSON.parse(raw.toString('utf8')); } catch { throw new GatewayError('ACTIVATION_INVALID'); }
          if (!input || Object.keys(input).some(k => !['reference','terms_version','accepted'].includes(k)) || typeof input.reference !== 'string') throw new GatewayError('ACTIVATION_INVALID');
          const session = store!.redeemActivation(input.reference,input.terms_version,input.accepted);
          send(200,session); outcome='success'; return;
        } finally { activationActive--; }
      }
      operation=Object.prototype.hasOwnProperty.call(routes,path)?routes[path]:undefined; const access=path==='/api/v1/access' && req.method==='GET';
      if((options.accountCostCandidate||options.accountManagedCost)&&operation)throw new GatewayError('SERVICE_NOT_READY');
      const betaRoute = ['/api/v1/beta/status','/api/v1/beta/consent','/api/v1/beta/withdraw','/api/v1/beta/complete','/api/v1/beta/signal','/api/v1/beta/vote'].includes(path);
      const qualityRoute=['/api/v1/quality/status','/api/v1/quality/consent','/api/v1/quality/case','/api/v1/quality/signal','/api/v1/quality/practice','/api/v1/quality/case/delete'].includes(path);
      if (!access && !betaRoute && !qualityRoute && (!operation || req.method!=='POST')) { send(404,{error_code:'NOT_FOUND',request_id:requestId}); return; }
      if (!ready()) throw new GatewayError('SERVICE_NOT_READY');
      // Account data/consent cannot silently enter installation-only collection, even if a
      // direct client bypasses the transport fence. A separately scoped handler is required.
      if((betaRoute||qualityRoute)&&(req.headers['x-verory-account-session']||req.headers['x-verory-firebase-token']||req.headers['x-verory-ai-workflow']))
        throw new GatewayError('SERVICE_NOT_READY');
      const token=store!.authenticate(req.headers.authorization,betaRoute && path==='/api/v1/beta/status'); tokenId=token.id;
      if (access) { send(200,{status:'configured',upstream_mode:options.upstreamMode}); outcome='success'; return; }
      const minute=Math.floor(Date.now()/60000);
      for (const [id,value] of minuteCounts) if (value.minute!==minute) minuteCounts.delete(id);
      const rate=minuteCounts.get(tokenId)||{minute,count:0};
      if (rate.count>=config!.requestsPerMinute) throw new GatewayError('RATE_LIMITED');
      rate.count++; minuteCounts.set(tokenId,rate);
      if(qualityRoute) {
        store!.participation.assertActive(tokenId);
        if(path==='/api/v1/quality/status'&&req.method==='GET'){send(200,store!.quality.status(tokenId));outcome='success';return;}
        if(req.method!=='POST'||!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')||req.headers['content-encoding'])throw new GatewayError('INVALID_REQUEST');
        const raw=await readBoundedBody(req,config!.maxJsonBytes,config!.bodyTimeoutMs);bytes=raw.length;
        let data:any;try{data=JSON.parse(raw.toString('utf8'));}catch{throw new GatewayError('INVALID_REQUEST');}
        if(!data||typeof data!=='object'||Array.isArray(data))throw new GatewayError('INVALID_REQUEST');
        let result:any;
        if(path.endsWith('/consent'))result=store!.quality.consent(tokenId,data.text_allowed,data.audio_allowed);
        else if(path.endsWith('/signal'))result=store!.quality.saveSignal(tokenId,data);
        else if(path.endsWith('/practice'))result=store!.quality.savePractice(tokenId,data);
        else if(path.endsWith('/delete'))result=store!.quality.deleteCase(tokenId,data.submitted_answer_id);
        else result=store!.quality.saveCase(tokenId,data);
        send(200,result);outcome='success';return;
      }
      if (betaRoute) {
        if (path==='/api/v1/beta/status' && req.method==='GET') { send(200,store!.participation.status(tokenId)); outcome='success'; return; }
        if(req.method!=='POST' || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'') || req.headers['content-encoding']) throw new GatewayError('INVALID_REQUEST');
        const body=await readBoundedBody(req,2048,config!.bodyTimeoutMs);
        let data:any; try { data=JSON.parse(body.toString('utf8')); } catch { throw new GatewayError('INVALID_REQUEST'); }
        if(!data || typeof data!=='object' || Array.isArray(data)) throw new GatewayError('INVALID_REQUEST');
        let result:any={status:'saved'};
        if(path.endsWith('/consent')) result=store!.participation.accept(tokenId,data.terms_version,data.accepted);
        else if(path.endsWith('/withdraw')) {
          if(data.confirmed!==true) throw new GatewayError('INVALID_REQUEST');
          result=store!.participation.withdraw(tokenId);
        } else {
          if(!/^eval_[a-f0-9-]{36}$/.test(data.id||'') || typeof data.submission_id!=='string' || data.submission_id.length>128) throw new GatewayError('INVALID_REQUEST');
          if(path.endsWith('/complete')) {
            result=store!.participation.complete(tokenId,data.id,data.submission_id);
            logCostEvent(options.onLog||console.log,'beta_success_receipt',{
              requestKey:costRequestKey(tokenId,data.submission_id), gatewayRequestId:requestId,
              upstreamMode:options.upstreamMode });
          }
          else if(path.endsWith('/vote')) result=store!.participation.vote(tokenId,data.id,data.submission_id);
          else store!.participation.signal(tokenId,data);
        }
        send(200,result); outcome='success'; return;
      }
      store!.participation.assertActive(tokenId);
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
      const cost = costContext(tokenId,input.submissionId,input.costTrace,operation!,
        operation==='answer_generation'?createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex'):null,
        operation==='answer_generation'?ANSWER_PROMPT_REVISION:null);
      const reused = () => logCostEvent(options.onLog||console.log,'beta_result_reused',{
        ...cost,gatewayRequestId:requestId,operation,upstreamMode:options.upstreamMode });
      store!.participation.purge();
      if(operation==='transcription') {
        const transcript=store!.participation.cachedTranscript(tokenId,input.submissionId);
        if(transcript) {reused();send(200,{schema_version:'1.0',status:'ready',transcript_raw:transcript,
          provider_metadata:{provider:'gateway_cached',model:PRODUCT_AI_MODELS.transcription}});outcome='success';return;}
      }
      if(operation==='answer_generation') {
        const cached=store!.participation.cached(tokenId,input);
        if(cached) { reused();send(200,cached); outcome='success'; return; }
      }
      store!.participation.assertAllowance(tokenId,input.submissionId);
      if (controller.signal.aborted) throw new GatewayError('REQUEST_TIMEOUT');
      const beforeDispatch=() => { store!.reserve(tokenId!,operation!,requestId,config!); dispatched=true; };
      let output: any; const timeoutMs=audio?config!.asrTimeoutMs:config!.llmTimeoutMs;
      if (options.upstreamMode==='mock') {
        const timer=setTimeout(() => controller.abort(),timeoutMs);
        try {
          beforeDispatch();
          output=await Promise.race([trackMaintenanceWork(()=>(options.mockUpstream||mockBetaUpstream)(operation!,input,controller.signal)),
            new Promise<never>((_,reject) => controller.signal.addEventListener('abort',() => reject(new GatewayError('UPSTREAM_TIMEOUT')),{once:true}))]);
        } finally { clearTimeout(timer); }
      } else {
        const adapterConfig={apiKey:options.openAiKey,projectId:options.openAiProjectId,isLiveCallAuthorized:true,timeoutMs,signal:controller.signal,betaBeforeDispatch:beforeDispatch,
          betaTelemetry:{context:cost,log:options.onLog||console.log}};
        output=audio?await new ServerOpenAiGptTranscribeProvider(adapterConfig).transcribe(input)
          : operation==='answer_generation' ? await new ServerOpenAiTerraAnswerGenerationProvider(adapterConfig).generateAnswer(input)
          : await new ServerOpenAiLunaPracticeAnalysisProvider(adapterConfig).analyzePractice(input);
      }
      const validation=audio?validateTranscriptionOutput(output):operation==='answer_generation'?validateAnswerGenerationOutput(output,input):validatePracticeAnalysisOutput(output,input);
      if (!validation.valid || output.status!=='ready') throw new GatewayError('INVALID_UPSTREAM_OUTPUT');
      if(controller.signal.aborted) throw new GatewayError('REQUEST_TIMEOUT');
      if(operation==='answer_generation') output=store!.participation.prepare(tokenId,input,output,{
        provider:options.upstreamMode==='mock'?'gateway_mock':PRODUCT_AI_MODELS.provider, model:PRODUCT_AI_MODELS.answerGeneration,
        prompt_hash:createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex'), prompt_revision:ANSWER_PROMPT_REVISION,
        schema_version:'1.1', latency_ms:Date.now()-started,
        input_tokens:output.telemetry?.input_units_or_tokens,output_tokens:output.telemetry?.output_units_or_tokens,
      });
      outcome='success'; send(200,output);
    } catch (error) {
      const safe=error instanceof GatewayError?new GatewayError(error.code,requestId):new GatewayError(dispatched?'UPSTREAM_ERROR':'INTERNAL_ERROR',requestId);
      outcome=safe.code; send(safe.status,safe.toJSON());
    } finally {
      if(acquiredAccount)accountActive--;
      if (acquired) { globalActive--; if(tokenId){const remaining=(active.get(tokenId)||1)-1; if (remaining) active.set(tokenId,remaining); else active.delete(tokenId);} }
      if (dispatched) { try { store!.finish(requestId,(['success','UPSTREAM_TIMEOUT','UPSTREAM_ERROR','INVALID_UPSTREAM_OUTPUT'].includes(outcome)?outcome:'INTERNAL_ERROR') as any); } catch { /* Never refund an uncertain dispatch. */ } }
      if (operation || tokenId) {
        try { (options.onLog||console.log)(JSON.stringify({requestId,operation,tokenId,outcome,latencyMs:Date.now()-started,bytes,...(accountError?{httpStatus:accountError.status,failureStage:accountError.stage}:{})})); } catch { /* Logs cannot crash handling. */ }
      }
    }
  };
  // Do not release admission on response finish/close: raced provider work and
  // the handler's catch/finally can still commit after the socket has gone.
  const dispatch=(req:http.IncomingMessage,res:http.ServerResponse)=>{
    const readOnly=req.method==='GET'&&['/health','/readiness','/privacy-policy','/account-deletion','/support',APP_UPDATE_POLICY_PATH].includes(req.url??'');
    if(!options.quiescence||readOnly){void handle(req,res);return;}
    let writer:MaintenanceWriterLease;
    try{writer=options.quiescence.enter('http-request');}
    catch{
      res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store','Connection':'close','X-Content-Type-Options':'nosniff'});
      res.once('finish',()=>{if(!req.complete)req.destroy();});
      res.end(JSON.stringify({error_code:'SERVICE_NOT_READY'}));return;
    }
    void withMaintenanceWriter(writer,()=>handle(req,res)).then(()=>writer.finish(),()=>{writer.finish();res.destroy();});
  };
  const server=http.createServer({maxHeaderSize:8192,headersTimeout:config?.headerTimeoutMs||10000,requestTimeout:config?.bodyTimeoutMs||30000,connectionsCheckingInterval:1000},dispatch);
  server.on('checkContinue',dispatch);
  server.maxConnections=(config?.globalConcurrency||3)*4+8; server.keepAliveTimeout=1000;
  server.on('clientError',(_error,socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); else socket.destroy(); });
  return server;
}
