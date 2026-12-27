import {trackMaintenanceWork} from './maintenanceWork';
import {ADMIN_MONITOR_ACCESS,ADMIN_MONITOR_STATUS,ADMIN_MONITOR_STATUS_V2,ADMIN_BUDGET_POLICY,ADMIN_AI_CONTROL,ADMIN_BUDGET_TRIAL,captureAdminBudgetChange} from '../../config/adminMonitor';
import {AdminBudgetCommandError,adminIdentityHash} from '../admin/adminMonitor';
import type {AdminMonitor,AdminBudgetActor} from '../admin/adminMonitor';
import type {AdminBudgetSnapshot} from '../../config/adminMonitor';
import {AI_REPORT_PATH,captureAiReport} from '../../config/aiSafety';
import type {SqliteAiReports} from './aiReports';
import type { IncomingMessage, ServerResponse } from 'http';
import { GatewayError } from '../../ai/contracts/gatewayError';
import { readBoundedBody } from '../betaRequest';
import { AccountSessionService } from './accountSessionService';
import type {SqliteAccountServiceParticipation} from './accountServiceParticipation';

import type {SqliteAccountDeletionRequests} from './accountDeletionRequests';
import type {AppleTokenRevoker} from './appleTokenRevoker';
export const ACCOUNT_ROUTE_PATHS = [ADMIN_MONITOR_ACCESS,ADMIN_MONITOR_STATUS,ADMIN_MONITOR_STATUS_V2,ADMIN_BUDGET_POLICY,ADMIN_AI_CONTROL,ADMIN_BUDGET_TRIAL,AI_REPORT_PATH, '/api/v1/account/challenge', '/api/v1/account/session', '/api/v1/account/status', '/api/v1/account/logout','/api/v1/account/service/status','/api/v1/account/service/consent','/api/v1/account/service/age','/api/v1/account/deletion/request','/api/v1/account/deletion/status'] as const;
export function isAccountRoute(path: string): boolean { return (ACCOUNT_ROUTE_PATHS as readonly string[]).includes(path); }
/** Gateway enforces existing readiness, install authentication, rate and
 * concurrency admission before invoking this optional mounted handler. */
export function createAccountRouteHandler(service: AccountSessionService,participation?:SqliteAccountServiceParticipation,deletions?:SqliteAccountDeletionRequests,reports?:SqliteAiReports,monitor?:AdminMonitor,appleTokenRevoker?:AppleTokenRevoker) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const send = (status: number, value: unknown) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(value));
    };
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const closed = () => { if (!res.writableEnded) cancel(); };
    req.on('aborted', cancel); res.on('close', closed);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timeoutReject: ((error: GatewayError) => void) | undefined;
    try {
      if([ADMIN_MONITOR_ACCESS,ADMIN_MONITOR_STATUS,ADMIN_MONITOR_STATUS_V2,ADMIN_BUDGET_POLICY,ADMIN_AI_CONTROL,ADMIN_BUDGET_TRIAL].includes(req.url??'')){
        if(!monitor)throw new GatewayError('SERVICE_NOT_READY');
         const mutation=req.url===ADMIN_BUDGET_POLICY||req.url===ADMIN_AI_CONTROL||req.url===ADMIN_BUDGET_TRIAL;
         if(req.method!==(req.url===ADMIN_BUDGET_POLICY?'PATCH':mutation?'POST':'GET')||req.headers['content-encoding']||(!mutation&&(Number(req.headers['content-length']??0)!==0||req.headers['transfer-encoding']))||mutation&&(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')||Number(req.headers['content-length']??0)>1024))throw new GatewayError('INVALID_REQUEST');
        const session=req.headers['x-verory-account-session'],token=req.headers['x-verory-firebase-token'];
        if(typeof session!=='string'||typeof token!=='string'||token.length>8192)throw new GatewayError('AUTH_REQUIRED');
        const timeout=new Promise<never>((_,reject)=>{timeoutReject=reject;});
        timer=setTimeout(()=>{cancel();timeoutReject!(new GatewayError('REQUEST_TIMEOUT'));},mutation?25000:10000);
        const authenticating=trackMaintenanceWork(()=>service.authenticate(req.headers.authorization,session,token,controller.signal));
        void authenticating.then(a=>{if(controller.signal.aborted)a.dispose();},()=>{});
        const authority=await Promise.race([authenticating,timeout]);
        try{
          authority.assertCurrent();const admin=monitor.isAdmin(authority.principal);
           if(req.url===ADMIN_MONITOR_ACCESS){send(200,{admin,...(admin&&typeof monitor.isOwner==='function'?{budgetAdmin:monitor.isOwner(authority.principal)}:{})});return;}
          if(!admin){send(403,{error_code:'NOT_FOUND'});return;}
           const v2=req.url===ADMIN_MONITOR_STATUS_V2||mutation;
           if(v2&&!monitor.isOwner(authority.principal)){send(403,{error_code:'NOT_FOUND'});return;}
           let changed:AdminBudgetSnapshot|undefined;
           if(mutation){
             const recent=()=>typeof authority.authenticatedAtMs==='number'&&Number.isSafeInteger(authority.authenticatedAtMs)&&authority.authenticatedAtMs<=Date.now()&&Date.now()-authority.authenticatedAtMs<=5*60000;
             if(!recent()){send(403,{error_code:'OPERATIONS_REAUTH_REQUIRED'});return;}
             if(req.headers.expect?.toLowerCase()==='100-continue')res.writeContinue();
             const bytes=await Promise.race([trackMaintenanceWork(()=>readBoundedBody(req,1024,10000)),timeout]);
             let body:unknown;try{body=JSON.parse(bytes.toString('utf8'));}catch{throw new GatewayError('INVALID_REQUEST');}
             let command;try{command=req.url===ADMIN_BUDGET_POLICY?captureAdminBudgetChange(body,'policy'):req.url===ADMIN_BUDGET_TRIAL?captureAdminBudgetChange(body,'trial'):captureAdminBudgetChange(body,'control');}catch{throw new GatewayError('INVALID_REQUEST');}
             if(!await Promise.race([trackMaintenanceWork(()=>authority.revalidate()),timeout]))throw new GatewayError('AUTH_INVALID');
             if(!recent()){send(403,{error_code:'OPERATIONS_REAUTH_REQUIRED'});return;}
             const actor:AdminBudgetActor={identitySha256:adminIdentityHash(authority.principal)!,accountId:authority.principal.account.identity.accountId,authenticatedAtMs:authority.authenticatedAtMs!,signal:controller.signal,
               assertCurrent:()=>{authority.assertCurrent();if(controller.signal.aborted||!recent()||!monitor.isOwner(authority.principal))throw new GatewayError('AUTH_INVALID');}};
             actor.assertCurrent();
             changed=await Promise.race([trackMaintenanceWork(()=>req.url===ADMIN_BUDGET_POLICY?monitor.updatePolicy(command as import('../../config/adminMonitor').AdminBudgetPolicyChange,actor):req.url===ADMIN_BUDGET_TRIAL?monitor.trial(command as import('../../config/adminMonitor').AdminBudgetTrialChange,actor):monitor.control(command as import('../../config/adminMonitor').AdminAiControlChange,actor)),timeout]);
           }
           const view=await Promise.race([trackMaintenanceWork(async()=>v2?await monitor.readV2(changed):await monitor.read()),timeout]);
          if(!await Promise.race([trackMaintenanceWork(()=>authority.revalidate()),timeout]))throw new GatewayError('AUTH_INVALID');
          authority.assertCurrent();if(controller.signal.aborted)throw new GatewayError('AUTH_INVALID');send(200,view);return;
        }finally{authority.dispose();}
      }
      const report=req.url===AI_REPORT_PATH;
      const deletion=req.url==='/api/v1/account/deletion/status'||req.url==='/api/v1/account/deletion/request';
      if(report||deletion||req.url==='/api/v1/account/service/status'||req.url==='/api/v1/account/service/consent'||req.url==='/api/v1/account/service/age'){
        if(report?!reports:deletion?!deletions:!participation)throw new GatewayError('SERVICE_NOT_READY');
        const status=req.url!.endsWith('/status'),limit=report?12000:deletion?4096:1024;
        if(req.method!==(status?'GET':'POST')||req.headers['content-encoding'])throw new GatewayError('INVALID_REQUEST');
        if(!status&&req.headers['content-length']&&Number(req.headers['content-length'])>limit)throw new GatewayError('REQUEST_TOO_LARGE');
        const session=req.headers['x-verory-account-session'],token=req.headers['x-verory-firebase-token'];
        if(typeof session!=='string'||typeof token!=='string'||token.length>8192)throw new GatewayError('AUTH_REQUIRED');
        const timeout=new Promise<never>((_,reject)=>{timeoutReject=reject;});
        timer=setTimeout(()=>{cancel();timeoutReject!(new GatewayError('REQUEST_TIMEOUT'));},10000);
        const authority=await Promise.race([trackMaintenanceWork(()=>service.authenticate(req.headers.authorization,session,token,controller.signal)),timeout]);
        try{
          if(controller.signal.aborted)throw new GatewayError('AUTH_INVALID');
          if(status){authority.assertCurrent();send(200,deletion?{request:deletions!.status(authority.principal)}:participation!.status(authority.principal));return;}
          if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||''))throw new GatewayError('INVALID_REQUEST');
          if(req.headers.expect?.toLowerCase()==='100-continue')res.writeContinue();
          const bytes=await Promise.race([trackMaintenanceWork(()=>readBoundedBody(req,limit,10000)),timeout]);
          let body:any;try{body=JSON.parse(bytes.toString('utf8'));}catch{throw new GatewayError('INVALID_REQUEST');}
          if(report){let value;try{value=captureAiReport(body);}catch{throw new GatewayError('INVALID_REQUEST');}authority.assertCurrent();if(controller.signal.aborted)throw new GatewayError('AUTH_INVALID');send(202,reports!.receive(authority.principal.account.identity.accountId,value));return;}
          if(deletion){
            const keys=body&&typeof body==='object'&&!Array.isArray(body)?Object.keys(body).sort().join(','):'';
            const hasAppleCode=keys==='appleAuthorizationCode,confirmed';
            if((keys!=='confirmed'&&!hasAppleCode)||body.confirmed!==true)throw new GatewayError('INVALID_REQUEST');
            if(hasAppleCode){
              if(typeof body.appleAuthorizationCode!=='string'||!body.appleAuthorizationCode.trim()||body.appleAuthorizationCode.length>2048)throw new GatewayError('INVALID_REQUEST');
              if(!appleTokenRevoker)throw new GatewayError('SERVICE_NOT_READY');
              authority.assertCurrent();if(controller.signal.aborted)throw new GatewayError('AUTH_INVALID');
              try{await Promise.race([appleTokenRevoker.revokeAuthorizationCode(body.appleAuthorizationCode.trim()),timeout]);}
              catch{throw new GatewayError('SERVICE_NOT_READY');}
            }
            authority.assertCurrent();if(controller.signal.aborted)throw new GatewayError('AUTH_INVALID');
            send(202,{request:deletions!.request(authority.principal)});return;
          }
          if(req.url==='/api/v1/account/service/age'){
            if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='age_declaration,confirmed,expected_recorded_at_ms,terms_version')throw new GatewayError('INVALID_REQUEST');
            authority.assertCurrent();if(controller.signal.aborted)throw new GatewayError('AUTH_INVALID');
            send(200,participation!.updateAge(authority.principal,body.terms_version,body.expected_recorded_at_ms,body.confirmed,body.age_declaration));return;
          }
          if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='accepted,age_declaration,terms_version')throw new GatewayError('INVALID_REQUEST');
          authority.assertCurrent();if(controller.signal.aborted)throw new GatewayError('AUTH_INVALID');
          send(200,participation!.accept(authority.principal,body.terms_version,body.accepted,body.age_declaration));return;
        }finally{authority.dispose();}
      }
      if (req.method !== 'POST' || !isAccountRoute(req.url || '') || req.headers['content-encoding'] ||
          !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '')) throw new GatewayError('INVALID_REQUEST');
      if (req.headers['content-length'] && Number(req.headers['content-length']) > 16_384) throw new GatewayError('REQUEST_TOO_LARGE');
      if (req.headers.expect?.toLowerCase() === '100-continue') res.writeContinue();
      const bytes = await readBoundedBody(req, 16_384, 10_000);
      let body: any; try { body = JSON.parse(bytes.toString('utf8')); } catch { throw new GatewayError('INVALID_REQUEST'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new GatewayError('INVALID_REQUEST');
      const path = req.url!, keys = Object.keys(body).sort().join(',');
      if (path.endsWith('/challenge')) {
        if (keys !== 'request_id' || typeof body.request_id !== 'string') throw new GatewayError('INVALID_REQUEST');
        send(200, service.challenge(req.headers.authorization, body.request_id)); return;
      }
      if (path.endsWith('/logout')) {
        if (keys !== 'request_id' || typeof body.request_id !== 'string') throw new GatewayError('INVALID_REQUEST');
        service.logout(req.headers.authorization, body.request_id); send(200, { status: 'signed_out' }); return;
      }
      if (typeof body.id_token !== 'string' || !body.id_token || body.id_token.length > 8192) throw new GatewayError('INVALID_REQUEST');
      const timeout = new Promise<never>((_, reject) => { timeoutReject = reject; });
      timer = setTimeout(() => { cancel(); timeoutReject!(new GatewayError('REQUEST_TIMEOUT')); }, 10_000);
      if (path.endsWith('/session')) {
        if (keys !== 'expected_revision,id_token,request_id' || typeof body.request_id !== 'string' ||
            !Number.isSafeInteger(body.expected_revision) || body.expected_revision < 0) throw new GatewayError('INVALID_REQUEST');
        const issued = await Promise.race([trackMaintenanceWork(()=>service.exchange(req.headers.authorization, body.request_id, body.id_token, body.expected_revision, controller.signal)), timeout]);
        if (controller.signal.aborted) throw new GatewayError('AUTH_INVALID');
        send(200, issued);
      } else {
        if (keys !== 'id_token,session_token' || typeof body.session_token !== 'string') throw new GatewayError('INVALID_REQUEST');
        const authority = await Promise.race([trackMaintenanceWork(()=>service.authenticate(req.headers.authorization, body.session_token, body.id_token, controller.signal)), timeout]);
        try { if (controller.signal.aborted) throw new GatewayError('AUTH_INVALID'); send(200, { principal: authority.principal }); }
        finally { authority.dispose(); }
      }
    } catch (error) {
      if(error instanceof AdminBudgetCommandError){send(error.code==='OPERATIONS_CONFLICT'?409:503,{error_code:error.code});return;}
      const safe = error instanceof GatewayError ? error : new GatewayError('AUTH_INVALID');
      send(safe.status, safe.toJSON());
    } finally {
      if (timer) clearTimeout(timer);
      cancel(); req.off('aborted', cancel); res.off('close', closed);
    }
  };
}
