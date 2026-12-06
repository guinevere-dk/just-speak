import { captureGatewayEpoch, captureGatewaySession, assertGatewayAccountConfigured,accountGatewayHeaders } from '../../accounts/gatewaySession';
import { GatewayError, isGatewayErrorCode } from '../contracts/gatewayError';
import { requireCurrentDisclosure } from '../../services/aiDataDisclosure';
import { isDevelopmentLoopbackHost } from '../../config/networkHost';
import {assertCanaryAiUnavailable} from '../../config/accountCanaryBoundary';
export interface GatewayClientConfig {
  readonly session?:import('../../accounts/localVaultCoordinator').VaultSession;
  readonly gatewayBaseUrl: string;
  readonly getAccessToken?: () => Promise<string | null>;
  readonly onAccessRejected?: (status: 'invalid'|'revoked') => Promise<void>;
  readonly timeoutMs?: number;
  readonly getAcknowledgedDisclosureVersion?: () => Promise<number | null>;
  readonly mockExamSessionId?: string;
}
/** All three operations and access validation share credential/header/error handling. */
export class GatewayTransport {
  private readonly session:import('../../accounts/localVaultCoordinator').VaultSession|null;
  private readonly epoch=captureGatewayEpoch();
  constructor(private readonly config: GatewayClientConfig) {this.session=config.session??captureGatewaySession();}
  private assertScope() {
    assertCanaryAiUnavailable(accountGatewayHeaders(this.session)?.gatewayOrigin());
    if(this.epoch!==captureGatewayEpoch()||(!this.session&&captureGatewaySession()))throw Error('VAULT_SESSION_STALE');
    this.session?.assertActive();
    try{assertGatewayAccountConfigured(this.session);}catch{throw new GatewayError('SERVICE_NOT_READY');}
  }
  url(path: string) {
    this.assertScope();
    const base=(accountGatewayHeaders(this.session)?.gatewayOrigin()??this.config.gatewayBaseUrl).replace(/\/$/,'');
    const parsed=new URL(base);
    if (parsed.username || parsed.password || parsed.search || parsed.hash ||
        (parsed.protocol!=='https:' && !(parsed.protocol==='http:' && isDevelopmentLoopbackHost(parsed.hostname)))) {
      throw new GatewayError('SERVICE_NOT_READY');
    }
    return base+path;
  }
  async headers() {
    this.assertScope();
    const account=accountGatewayHeaders(this.session);
    if(account){const headers=await account.gatewayHeaders();this.assertScope();return headers;}
    const getToken=this.config.getAccessToken || (() => require('../../services/playAccessService').getOrBootstrapBetaAccess());
    const token=await getToken();
    this.assertScope();
    if (!token) throw new GatewayError('AUTH_REQUIRED');
    if (!/^jmb_[A-Za-z0-9_-]{43}$/.test(token)) throw new GatewayError('AUTH_INVALID');
    return { Authorization:`Bearer ${token}` };
  }
  async decode(status: number, body: string): Promise<any> {
    this.assertScope();
    let data: any;
    try { data=JSON.parse(body); } catch { throw new GatewayError(status>=200 && status<300?'INVALID_UPSTREAM_OUTPUT':'CONNECTION_ERROR'); }
    if (status<200 || status>=300) {
      const code=isGatewayErrorCode(data?.error_code)?data.error_code:'CONNECTION_ERROR';
      if (code==='AUTH_INVALID' || code==='AUTH_REVOKED' || code==='AUTH_EXPIRED') {
        const mark=this.config.onAccessRejected || ((state: 'invalid'|'revoked') => require('../../services/betaCredentialStore').betaCredentialStore.markInvalid(state));
        // Firebase/account rejection must not invalidate the independent installation credential.
        if(!accountGatewayHeaders(this.session))await mark(code==='AUTH_REVOKED'?'revoked':'invalid');
      }
      throw new GatewayError(code,typeof data?.request_id==='string' && /^gw_[a-f0-9-]{36}$/.test(data.request_id)?data.request_id:undefined);
    }
    this.assertScope();return data;
  }
  async json(path: string, request?: unknown): Promise<any> {
    this.assertScope();
    // Installation-only research/consent receipts cannot accept another account's data.
    // They need their own account-scoped authority before account collection is enabled.
    if(accountGatewayHeaders(this.session)&&!['/api/v1/access','/api/v1/generate-answer','/api/v1/analyze-practice','/api/v1/account/ai-result'].includes(path))throw new GatewayError('SERVICE_NOT_READY');
    // Only credential validation carries no learning data. All other/future paths fail closed.
    if(path==='/api/v1/account/ai-result'&&!accountGatewayHeaders(this.session))throw new GatewayError('SERVICE_NOT_READY');
    const controlOnly = path==='/api/v1/account/ai-result'||(path === '/api/v1/access' && request === undefined) ||
      ['/api/v1/beta/status','/api/v1/beta/consent','/api/v1/beta/withdraw','/api/v1/quality/status','/api/v1/quality/consent'].includes(path);
    if (!controlOnly) await requireCurrentDisclosure(this.config.getAcknowledgedDisclosureVersion,this.session);
    const url=this.url(path), headers=await this.headers();
    const workflow=accountGatewayHeaders(this.session)&&['/api/v1/generate-answer','/api/v1/account/ai-result'].includes(path)?'answer_generation':accountGatewayHeaders(this.session)&&path==='/api/v1/analyze-practice'?'practice_analysis':null;
    const controller=new AbortController(), timer=setTimeout(() => controller.abort(),this.config.timeoutMs??90000);
    const remove=this.session?.onInvalidate(()=>controller.abort());
    try {
      this.assertScope();
      const requestHeaders: Record<string, string> = {
        ...headers,
        'Content-Type': 'application/json',
        ...(workflow ? { 'X-Verory-AI-Workflow': workflow } : {}),
        ...(workflow === 'answer_generation' && this.config.mockExamSessionId ? { 'X-Verory-Mock-Exam-Session': this.config.mockExamSessionId } : {}),
      };
      const res=await fetch(url,{method:request===undefined?'GET':'POST',headers:requestHeaders,body:request===undefined?undefined:JSON.stringify(request),signal:controller.signal,redirect:'error'});
      this.assertScope();return await this.decode(res.status,await res.text());
    } catch (error) { this.session?.assertActive();if (error instanceof GatewayError) throw error; throw new GatewayError(controller.signal.aborted?'REQUEST_TIMEOUT':'CONNECTION_ERROR'); }
    finally { remove?.();clearTimeout(timer); }
  }
  async upload(path: string, uri: string, parameters: Record<string,string>, mimeType: string): Promise<any> {
    this.assertScope();
    if(accountGatewayHeaders(this.session)&&path!=='/api/v1/transcribe')throw new GatewayError('SERVICE_NOT_READY');
    await requireCurrentDisclosure(this.config.getAcknowledgedDisclosureVersion,this.session);
    const url=this.url(path), headers=await this.headers(); // Before opening native file/upload.
    const workflow=accountGatewayHeaders(this.session)&&path==='/api/v1/transcribe'?(parameters.submissionId?.startsWith('recall_')?'practice_analysis':'answer_generation'):null;
    let remove:(()=>void)|undefined;
    let task: any, timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const fs=require('expo-file-system/legacy');
      if (typeof fs.createUploadTask!=='function') throw new GatewayError('INTERNAL_ERROR');
      if(this.session)await this.session.learning.authorizeAudioUri(uri);
      this.assertScope();
      const uploadHeaders: Record<string, string> = {
        ...headers,
        ...(workflow ? { 'X-Verory-AI-Workflow': workflow } : {}),
        ...(workflow === 'answer_generation' && this.config.mockExamSessionId ? { 'X-Verory-Mock-Exam-Session': this.config.mockExamSessionId } : {}),
      };
      task=fs.createUploadTask(url,uri,{httpMethod:'POST',uploadType:1,fieldName:'file',mimeType,headers:uploadHeaders,parameters,sessionType:0});
      this.assertScope();
      remove=this.session?.onInvalidate(()=>task.cancelAsync());
      const result: any=await Promise.race([task.uploadAsync(),new Promise((_,reject) => {
        timer=setTimeout(() => { void task.cancelAsync().catch(() => {}); reject(new GatewayError('REQUEST_TIMEOUT')); },this.config.timeoutMs??90000);
      })]);
      this.assertScope();
      if (!result) throw new GatewayError('REQUEST_TIMEOUT');
      return await this.decode(result.status,result.body);
    } catch (error) { this.session?.assertActive();if (error instanceof GatewayError) throw error; throw new GatewayError('CONNECTION_ERROR'); }
    finally { remove?.();if (timer) clearTimeout(timer); }
  }
}
