import type { IncomingMessage, ServerResponse } from 'http';
import { GatewayError } from '../../ai/contracts/gatewayError';
import { readBoundedBody } from '../betaRequest';
import { AccountSessionService } from './accountSessionService';
import type {SqliteAccountServiceParticipation} from './accountServiceParticipation';

export const ACCOUNT_ROUTE_PATHS = ['/api/v1/account/challenge', '/api/v1/account/session', '/api/v1/account/status', '/api/v1/account/logout','/api/v1/account/service/status','/api/v1/account/service/consent'] as const;
export function isAccountRoute(path: string): boolean { return (ACCOUNT_ROUTE_PATHS as readonly string[]).includes(path); }
/** Gateway enforces existing readiness, install authentication, rate and
 * concurrency admission before invoking this optional mounted handler. */
export function createAccountRouteHandler(service: AccountSessionService,participation?:SqliteAccountServiceParticipation) {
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
      if(req.url==='/api/v1/account/service/status'||req.url==='/api/v1/account/service/consent'){
        if(!participation)throw new GatewayError('SERVICE_NOT_READY');
        const status=req.url.endsWith('/status');
        if(req.method!==(status?'GET':'POST')||req.headers['content-encoding'])throw new GatewayError('INVALID_REQUEST');
        if(!status&&req.headers['content-length']&&Number(req.headers['content-length'])>1024)throw new GatewayError('REQUEST_TOO_LARGE');
        const session=req.headers['x-verory-account-session'],token=req.headers['x-verory-firebase-token'];
        if(typeof session!=='string'||typeof token!=='string'||token.length>8192)throw new GatewayError('AUTH_REQUIRED');
        const timeout=new Promise<never>((_,reject)=>{timeoutReject=reject;});
        timer=setTimeout(()=>{cancel();timeoutReject!(new GatewayError('REQUEST_TIMEOUT'));},10000);
        const authority=await Promise.race([service.authenticate(req.headers.authorization,session,token,controller.signal),timeout]);
        try{
          if(controller.signal.aborted)throw new GatewayError('AUTH_INVALID');
          if(status){authority.assertCurrent();send(200,participation.status(authority.principal));return;}
          if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||''))throw new GatewayError('INVALID_REQUEST');
          if(req.headers.expect?.toLowerCase()==='100-continue')res.writeContinue();
          const bytes=await Promise.race([readBoundedBody(req,1024,10000),timeout]);
          let body:any;try{body=JSON.parse(bytes.toString('utf8'));}catch{throw new GatewayError('INVALID_REQUEST');}
          if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='accepted,terms_version')throw new GatewayError('INVALID_REQUEST');
          authority.assertCurrent();if(controller.signal.aborted)throw new GatewayError('AUTH_INVALID');
          send(200,participation.accept(authority.principal,body.terms_version,body.accepted));return;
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
        const issued = await Promise.race([service.exchange(req.headers.authorization, body.request_id, body.id_token, body.expected_revision, controller.signal), timeout]);
        if (controller.signal.aborted) throw new GatewayError('AUTH_INVALID');
        send(200, issued);
      } else {
        if (keys !== 'id_token,session_token' || typeof body.session_token !== 'string') throw new GatewayError('INVALID_REQUEST');
        const authority = await Promise.race([service.authenticate(req.headers.authorization, body.session_token, body.id_token, controller.signal), timeout]);
        try { if (controller.signal.aborted) throw new GatewayError('AUTH_INVALID'); send(200, { principal: authority.principal }); }
        finally { authority.dispose(); }
      }
    } catch (error) {
      const safe = error instanceof GatewayError ? error : new GatewayError('AUTH_INVALID');
      send(safe.status, safe.toJSON());
    } finally {
      if (timer) clearTimeout(timer);
      cancel(); req.off('aborted', cancel); res.off('close', closed);
    }
  };
}
