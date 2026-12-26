import type {AccountAdmissionGate} from './accountAdmission';
import type {AnyAccountCostGate as AccountCostGate} from './accountCostAuthority';
import {ManagedAiBudget} from './managedAiBudget';
import {assertGenerationBinding} from './accountInputTokenCounter';
import {assertAccountAsrBinding,compareMockAsrUsage,measureAccountAsr,MOCK_ASR_USAGE} from './accountAsrEvidence';
import {getServerFailureStage} from './verifiedFfmpegDecoder';
import type {MockAsrUsageStatistic} from './accountAsrEvidence';
import {PRODUCT_AI_MODELS} from '../../config/aiModels';
import {sendAdmissionError} from './accountAdmissionRoutes';
import {trackMaintenanceWork} from './maintenanceWork';
import type {IncomingMessage,ServerResponse} from 'http';
import type {AccountDispatchIdentity} from '../adaptiveAiLimits';
import {createHash} from 'crypto';
import type {BetaSafetyConfig} from '../betaConfig';
import type {BetaOperation} from '../betaStore';
import {parseBetaRequest,readBoundedBody} from '../betaRequest';
import {GatewayError} from '../../ai/contracts/gatewayError';
import {isOpenAiSpendLimitError} from '../openAiSpendLimitError';
import {validateTranscriptionOutput,validateAnswerGenerationOutput,validatePracticeAnalysisOutput} from '../../ai/contracts';
import type {AccountSessionService,AccountRequestAuthority} from './accountSessionService';
import type {SqliteAllowanceLedger} from '../billing/allowanceLedger';
import type {SqliteCreditPackLedger} from '../billing/creditPackLedger';
import type {SqliteStoreEntitlements} from '../billing/storeEntitlementsLedger';
import type {SqliteAccountAiResults} from './accountAiResults';
import type {SqliteAccountServiceParticipation} from './accountServiceParticipation';
import {AccountAiSettlement} from './accountAiSettlement';
export interface AccountAiContext {
  synthetic?:boolean;
  assertDispatchReady?:()=>void;
  reportMockAsrUsage?:(statistic:MockAsrUsageStatistic)=>void;
  reportError?:(info:{status:number;errorCode:string;stage:string})=>void;
  operation:BetaOperation;safety:BetaSafetyConfig;
  execute(input:any,signal:AbortSignal,beforeDispatch:(safetyAdmission:()=>void)=>void,assertParticipation:()=>void,identity?:AccountDispatchIdentity):Promise<any>;
}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v);
const canonical=(v:any):any=>Buffer.isBuffer(v)?createHash('sha256').update(v).digest('hex'):Array.isArray(v)?v.map(canonical)
  :v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().filter(k=>!['requestId','costTrace'].includes(k)).map(k=>[k,canonical(v[k])])):v;
const digest=(v:any)=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
// Multiple HTTP facades sharing the same isolated authority share the in-flight
// fence. This is not a distributed lease or an approval for multiple writers.
const costMeasurements=new WeakMap<AccountCostGate['authority'],Set<string>>();
/** Mounted only with verified account/purchase authority and explicit encrypted result store.
 * ASR + one final generation/analysis share one reservation. No client success/grant authority. */
export function createAccountAiRoutes(deps:{cost?:AccountCostGate;admission?:AccountAdmissionGate;accounts:AccountSessionService;allowances:SqliteAllowanceLedger|SqliteCreditPackLedger;entitlements?:SqliteStoreEntitlements;results:SqliteAccountAiResults;participation:SqliteAccountServiceParticipation;
  refreshAllowance(authority:AccountRequestAuthority,existingJob?:string):Promise<void>}){
  const settlements=new AccountAiSettlement({...deps,isAccountActive:accountId=>deps.accounts.isAccountActive(accountId)});
  let measuring=new Set<string>();
  if(deps.cost){measuring=costMeasurements.get(deps.cost.authority)??measuring;costMeasurements.set(deps.cost.authority,measuring);}
  return async(req:IncomingMessage,res:ServerResponse,ctx:AccountAiContext)=>{
    const controller=new AbortController(),cancel=()=>controller.abort(),onClose=()=>{if(!res.writableEnded)cancel();};
    req.once('aborted',cancel);res.once('close',onClose);
    const timeout=new Promise<never>((_,reject)=>controller.signal.addEventListener('abort',()=>reject(new GatewayError('UPSTREAM_TIMEOUT')),{once:true}));void timeout.catch(()=>{});
    const timer=setTimeout(cancel,ctx.safety.bodyTimeoutMs+ctx.safety.asrTimeoutMs+ctx.safety.llmTimeoutMs+30000);
    let authority:AccountRequestAuthority|undefined,account:string|undefined,job:string|undefined,claimed=false,dispatch=false,retained=false;
    let costRef:string|undefined,costReserved=false,measurementLock:string|undefined;
    let failureStage='auth';
    const send=(status:number,data:unknown)=>{if(!res.destroyed&&!res.writableEnded){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}};
    try{
      const session=req.headers['x-verory-account-session'],token=req.headers['x-verory-firebase-token'],final=req.headers['x-verory-ai-workflow'];
      if(req.method!=='POST'||typeof session!=='string'||typeof token!=='string'||token.length>8192)throw new GatewayError('AUTH_REQUIRED');
      if(!['answer_generation','practice_analysis'].includes(final as string)||(ctx.operation!=='transcription'&&ctx.operation!==final))throw new GatewayError('INVALID_REQUEST');
      authority=await Promise.race([trackMaintenanceWork(()=>deps.accounts.authenticate(req.headers.authorization,session,token,controller.signal)),timeout]);
      const p=authority.principal;account=p.account.identity.accountId;
      const assertParticipation=()=>{authority!.assertCurrent();deps.participation.assertActive(p);};
      assertParticipation();
      const jobLedger=(accountId:string,jobId:string,examSessionId?:string)=>{
        const useExam=!!(deps.entitlements&&(deps.entitlements.jobInfo(accountId,jobId)||examSessionId));
        return {
          isExam:useExam,
          jobInfo:(principal:typeof p,idVal:string)=>useExam?deps.entitlements!.jobInfo(accountId,idVal):deps.allowances.jobInfo(principal,idVal),
          assertReserved:(principal:typeof p,idVal:string)=>useExam?deps.entitlements!.assertReserved(accountId,idVal):deps.allowances.assertReserved(principal,idVal),
          reserve:(principal:typeof p,idVal:string,fp:string)=>useExam?deps.entitlements!.reserveExamJob(accountId,examSessionId!,idVal,fp):deps.allowances.reserve(principal,idVal,fp),
        };
      };
      const rawExamHeader=req.headers['x-verory-mock-exam-session'];
      const examSessionId=typeof rawExamHeader==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(rawExamHeader)?rawExamHeader:undefined;
      if(req.url==='/api/v1/account/ai-result'){
        failureStage='ai_result_recovery';
        if(final!=='answer_generation'||req.headers['content-encoding']||!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''))throw new GatewayError('INVALID_REQUEST');
        let body:any;try{body=JSON.parse((await readBoundedBody(req,1024,10000)).toString('utf8'));}catch{throw new GatewayError('INVALID_REQUEST');}
        if(!body||Object.keys(body).sort().join(',')!=='job_id,operation'||!id(body.job_id)||!['transcription','answer_generation'].includes(body.operation))throw new GatewayError('INVALID_REQUEST');
        job=body.job_id;settlements.reconcileJob(account!,job!);
        const jl=jobLedger(account!,job!);
        const operation=body.operation as 'transcription'|'answer_generation',prior=jl.jobInfo(p,job!);
        const state=deps.results.recoveryStage(account!,job!,operation);
        if(!prior){send(200,{state:state.flow?'pending':'not_started'});return;}
        if(!jl.isExam&&(prior.state!=='committed'||!('model' in deps.allowances))&&prior.purchaseRef&&deps.allowances.purchaseBlocked(prior.purchaseRef,prior.period_id))throw Error('PURCHASE_REVOKED');
        if(state.state==='expired')throw Error('ACCOUNT_RESULT_EXPIRED');
        if(prior.state==='released'||state.state==='failed'){send(200,{state:'failed'});return;}
        const validateReservation=async()=>{
          await Promise.race([trackMaintenanceWork(()=>deps.refreshAllowance(authority!,job)),timeout]);
          if(!await Promise.race([trackMaintenanceWork(()=>authority!.revalidate()),timeout]))throw new GatewayError('AUTH_INVALID');
          assertParticipation();jl.assertReserved(p,job!);
        };
        if(state.state==='retained'){
          const result=deps.results.recover(account!,job!,operation);
          if(operation==='answer_generation'&&prior.state==='committed'&&(prior.result_id!==result.resultId||prior.result_sha256!==result.sha256))throw Error('ACCOUNT_RESULT_CONFLICT');
          if(prior.state!=='committed'){
            await validateReservation();
            if(operation==='answer_generation'){
              if(settlements.reconcileJob(account!,job!)!=='committed')throw Error('ACCOUNT_RESULT_FAILED');
            }
            else if(!deps.results.recoveryStage(account!,job!,'answer_generation').state)deps.results.resumeTranscribed(account!,job!,p.account.session.sessionId,()=>{assertParticipation();jl.assertReserved(p,job!);});
          }
          assertParticipation();send(200,{state:'ready',output:result.output});return;
        }
        if(!state.state&&operation==='answer_generation'&&prior.state==='reserved'&&deps.results.recoveryStage(account!,job!,'transcription').state==='retained'){
          await validateReservation();deps.results.resumeTranscribed(account!,job!,p.account.session.sessionId,()=>{assertParticipation();jl.assertReserved(p,job!);});
          send(200,{state:'not_started'});return;
        }
        assertParticipation();send(200,{state:'pending'});return;
      }
      failureStage='parse_request';
      const type=req.headers['content-type']??'',audio=ctx.operation==='transcription',max=audio?ctx.safety.maxAudioBytes+16384:ctx.safety.maxJsonBytes;
      if(req.headers['content-encoding']||(audio?!/^multipart\/form-data(?:\s*;|$)/i.test(type):!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(type)))throw new GatewayError('UNSUPPORTED_MEDIA');
      if(req.headers['content-length']&&Number(req.headers['content-length'])>max)throw new GatewayError('REQUEST_TOO_LARGE');
      if(req.headers.expect?.toLowerCase()==='100-continue')res.writeContinue();
      const raw=await readBoundedBody(req,max,ctx.safety.bodyTimeoutMs),input=parseBetaRequest(ctx.operation,raw,type,ctx.safety);
      if(!id(input.submissionId))throw new GatewayError('INVALID_REQUEST');job=String(input.submissionId);
      const fingerprint=digest(input),flowFingerprint=digest([job,final]);
      failureStage='ledger_check';
      authority.assertCurrent();
      const jl=jobLedger(account,job,examSessionId);
      const existing=jl.jobInfo(p,job);
      if(!existing||!['reserved','committed'].includes(existing.state)){
        deps.admission?.store.assertAllowed(account,deps.admission.right(account));
        deps.allowances.enroll(p);
      }
      settlements.reconcileJob(account,job);
      const prior=jl.jobInfo(p,job);deps.results.check(account,job,p.account.session.sessionId,final as BetaOperation,prior?.state==='committed');
      if(!jl.isExam&&(prior?.state!=='committed'||!('model' in deps.allowances))&&prior?.purchaseRef&&deps.allowances.purchaseBlocked(prior.purchaseRef,prior.period_id))throw Error('PURCHASE_REVOKED');
      const stage=deps.results.stage(account,job,ctx.operation,fingerprint);
      if(stage==='expired')throw Error('ACCOUNT_RESULT_EXPIRED');
      if(stage==='failed'||prior?.state==='released')throw Error('ACCOUNT_RESULT_FAILED');
      if(stage==='dispatched')throw Error('ACCOUNT_RESULT_PENDING');
      if(stage==='retained'){
        const retained=deps.results.recover(account,job,ctx.operation);
        if(ctx.operation!=='transcription'&&prior?.state!=='committed'){
          await Promise.race([trackMaintenanceWork(()=>deps.refreshAllowance(authority!,job)),timeout]);if(!await Promise.race([trackMaintenanceWork(()=>authority!.revalidate()),timeout]))throw new GatewayError('AUTH_INVALID');authority.assertCurrent();
          if(settlements.reconcileJob(account,job)!=='committed')throw Error('ACCOUNT_RESULT_FAILED');
        }
        authority.assertCurrent();send(200,retained.output);return;
      }
      if(prior?.state==='committed')throw Error('ACCOUNT_RESULT_CONFLICT');
      // Quotes are synthetic server evidence, never duration/costTrace from a client.
      // No output recovery path above needs to open or resume the cost writer.
      const managed=deps.cost?.authority instanceof ManagedAiBudget;
      if(deps.cost&&!managed&&(process.env.NODE_ENV!=='test'||ctx.synthetic!==true))throw new GatewayError('SERVICE_NOT_READY');
      if(deps.cost){
        const key=deps.cost.authority.reference(account,job,ctx.operation);
        if(measuring.has(key))throw Error('ACCOUNT_RESULT_PENDING');
        measuring.add(key);measurementLock=key;
      }
      const asrInput=deps.cost&&audio?{...input,model:PRODUCT_AI_MODELS.transcription}:undefined;
      failureStage=asrInput?'asr_measure':'token_count';
      const asrMeasurement=asrInput?await measureAccountAsr(asrInput,deps.cost!.asrParser,controller.signal):undefined;
      const generationMeasurement=deps.cost&&!audio
        ?await Promise.race([trackMaintenanceWork(()=>Promise.resolve(deps.cost!.measure(ctx.operation,input,controller.signal))),timeout])
        :undefined;
      const assertMeasuredInput=()=>{
        if(asrMeasurement)assertAccountAsrBinding(asrInput,asrMeasurement);
        if(ctx.operation==='answer_generation')assertGenerationBinding(input,generationMeasurement);
      };
      const assertCostRequestCurrent=()=>{
        assertParticipation();
        ctx.assertDispatchReady?.();
        if(!prior||!['reserved','committed'].includes(prior.state))deps.admission?.store.assertAllowed(account!,deps.admission.right(account!));
      };
      failureStage='assert_binding';
      if(deps.cost)assertMeasuredInput();
      failureStage='cost_quote';
      const charge=deps.cost?.authority.quote(ctx.operation,asrMeasurement??generationMeasurement);
      failureStage='auth_revalidate';
      if(deps.cost){
        if(!await Promise.race([trackMaintenanceWork(()=>authority!.revalidate()),timeout]))throw new GatewayError('AUTH_INVALID');
        assertCostRequestCurrent();
      }
      failureStage='allowance_refresh';
      await Promise.race([trackMaintenanceWork(()=>deps.refreshAllowance(authority!,job)),timeout]);authority.assertCurrent();
      failureStage='auth_revalidate';
      if(deps.cost){
        assertCostRequestCurrent();
        if(controller.signal.aborted)throw new GatewayError('UPSTREAM_TIMEOUT');
        failureStage='assert_binding';
        assertMeasuredInput();
      }
      failureStage='allowance_reserve';
      deps.results.observeJob(account,job);
      const reservation=jl.reserve(p,job,flowFingerprint);
      if(reservation.kind==='replay')jl.assertReserved(p,job);
      failureStage='upstream_execute';
      const output=await Promise.race([trackMaintenanceWork(()=>ctx.execute(asrInput??input,controller.signal,safetyAdmission=>{
        failureStage='auth_revalidate';
        authority!.assertCurrent();jl.assertReserved(p,job!);
        if(deps.cost){
          ctx.assertDispatchReady?.();assertParticipation();
          failureStage='assert_binding';
          assertMeasuredInput();
          costRef=deps.cost.authority.reference(account!,job!,ctx.operation);
          try{
            if(deps.cost.authority instanceof ManagedAiBudget){
              failureStage='cost_context';
              const context=deps.cost.context?.(account!,job!,ctx.operation);
              if(!context)throw new GatewayError('SERVICE_NOT_READY');
              failureStage='cost_reserve';
              deps.cost.authority.reserve(costRef,fingerprint,charge!,context);
            }else{
              failureStage='cost_reserve';
              deps.cost.authority.reserve(costRef,fingerprint,charge!);
            }
            costReserved=true;
          }
          catch{
            if(failureStage==='cost_reserve'){
              const budgetStage=deps.cost.authority instanceof ManagedAiBudget?deps.cost.authority.lastReserveRejectStage():null;
              failureStage=budgetStage??'cost_reserve_denied';
            }
            // A denied *new* job can release its proven-undispatched customer
            // reservation. A previous ASR reservation/result stays recoverable.
            if(reservation.kind!=='replay')settlements.reconcileJob(account!,job!,{forceRelease:true,reason:'COST_ADMISSION_DENIED'});
            throw new GatewayError('SERVICE_NOT_READY');
          }
        }
        failureStage='claim_stage';
        if(!deps.results.claim(account!,job!,p.account.session.sessionId,final as BetaOperation,ctx.operation,fingerprint))throw Error('ACCOUNT_RESULT_PENDING');claimed=true;
        failureStage='safety_admission';
        safetyAdmission();dispatch=true;
        failureStage='upstream_execute';
      },assertParticipation,{accountId:account!,plan:deps.allowances.status(p).plan})),timeout]);
      failureStage='validate_output';
      const valid=ctx.operation==='transcription'?validateTranscriptionOutput(output):ctx.operation==='answer_generation'?validateAnswerGenerationOutput(output,input):validatePracticeAnalysisOutput(output,input);
      if(!valid.valid||output.status!=='ready'){
        deps.results.fail(account,job,ctx.operation);settlements.reconcileJob(account,job,{forceRelease:true,reason:'INVALID_OUTPUT'});throw new GatewayError('INVALID_UPSTREAM_OUTPUT');
      }
      if(costReserved){
        const usage=asrMeasurement&&!managed?compareMockAsrUsage(output[MOCK_ASR_USAGE],asrMeasurement):undefined;
        deps.cost!.authority.finish(costRef!,usage?.status==='INCONSISTENT'?'unknown':'success');
        costReserved=false;
        if(usage)try{ctx.reportMockAsrUsage?.(usage);}catch{/* Statistics must not affect settlement. */}
      }
      // A deletion/revocation while the provider was pending must never recreate content.
      failureStage='retain_result';
      try{authority.assertCurrent();}catch{throw new GatewayError('AUTH_INVALID');}
      deps.participation.assertActive(p);deps.results.retain(account,job,ctx.operation,output);retained=true;
      if(!await Promise.race([trackMaintenanceWork(()=>authority!.revalidate()),timeout]))throw new GatewayError('AUTH_INVALID');authority.assertCurrent();
      if(ctx.operation!=='transcription'){
        failureStage='settle_commit';
        await Promise.race([trackMaintenanceWork(()=>deps.refreshAllowance(authority!,job)),timeout]);authority.assertCurrent();
        deps.results.recover(account,job,ctx.operation);
        if(settlements.reconcileJob(account,job)!=='committed')throw Error('ACCOUNT_RESULT_FAILED');
      }
      assertParticipation();send(200,output);
    }catch(error){
      // Cross-store failure deliberately over-reserves; never refund unknown spend.
      if(costReserved)try{deps.cost!.authority.finish(costRef!,'unknown');}catch{/* The authority remains fail-closed. */}
      const rawStage=getServerFailureStage(error)??failureStage;
      const safeStage=/^[a-z0-9_]{1,64}$/.test(rawStage)?rawStage:'unknown';
      if(!res.destroyed&&!res.writableEnded&&sendAdmissionError(error,res)){
        ctx.reportError?.({status:res.statusCode||403,errorCode:'ADMISSION_DENIED',stage:safeStage});
        return;
      }
      // A complete allowlisted spend-limit rejection releases only the customer's
      // unconsumed hold. Prior ASR charges and the uncertain provider cost above
      // remain recorded/HOLD; unknown errors/timeouts keep the hold pending.
      if(account&&job&&claimed&&!retained&&error instanceof GatewayError&&((!dispatch&&['DAILY_QUOTA_EXCEEDED','RATE_LIMITED','SERVICE_NOT_READY','BETA_CONSENT_REQUIRED','AUTH_REVOKED','AUTH_EXPIRED'].includes(error.code))||error.code==='INVALID_UPSTREAM_OUTPUT'||isOpenAiSpendLimitError(error))){
        deps.results.fail(account,job,ctx.operation);settlements.reconcileJob(account,job,{forceRelease:true,reason:'PROVEN_FAILURE'});
      }
      const code=error instanceof Error?error.message:'';
      const mapped:Record<string,string>={ALLOWANCE_EXHAUSTED:'ACCOUNT_ALLOWANCE_EXHAUSTED',MOCK_EXAM_TICKET_REQUIRED:'ACCOUNT_ALLOWANCE_EXHAUSTED',MOCK_EXAM_QUOTA_EXCEEDED:'ACCOUNT_ALLOWANCE_EXHAUSTED',ACCOUNT_RESULT_PENDING:'ACCOUNT_RESULT_PENDING',ACCOUNT_RESULT_FAILED:'ACCOUNT_RESULT_FAILED',
        ACCOUNT_RESULT_CONFLICT:'ACCOUNT_RESULT_CONFLICT',IDEMPOTENCY_CONFLICT:'ACCOUNT_RESULT_CONFLICT',ACCOUNT_RESULT_EXPIRED:'ACCOUNT_RESULT_EXPIRED',PURCHASE_REVOKED:'ACCOUNT_PURCHASE_REVOKED'};
      const safe=error instanceof GatewayError?error:new GatewayError((mapped[code]??(dispatch&&!retained?'UPSTREAM_ERROR':'SERVICE_NOT_READY')) as any);
      ctx.reportError?.({status:safe.status,errorCode:safe.code,stage:safeStage});
      send(safe.status,safe.toJSON());
    }finally{if(measurementLock)measuring.delete(measurementLock);clearTimeout(timer);cancel();authority?.dispose();req.off('aborted',cancel);res.off('close',onClose);}
  };
}
