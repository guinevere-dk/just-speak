import type {IncomingMessage, ServerResponse} from 'http';
import {readBoundedBody} from '../betaRequest';
import {GatewayError} from '../../ai/contracts/gatewayError';
import {trackMaintenanceWork} from './maintenanceWork';
import type {AccountRequestAuthority, AccountSessionService} from './accountSessionService';
import {AccountAdmissionGate, AdmissionError, ADMISSION_ADMIN_PATH, ADMISSION_CHECKOUT_PATH, ADMISSION_PENDING, ADMISSION_STATUS_PATH} from './accountAdmission';

export const isAdmissionRoute = (path: string) => [ADMISSION_ADMIN_PATH,ADMISSION_CHECKOUT_PATH,ADMISSION_STATUS_PATH].includes(path);
export function sendAdmissionError(error: unknown, res: ServerResponse): boolean {
  if (!(error instanceof AdmissionError)) return false;
  res.writeHead(error.status, {'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(error.message === 'ADMISSION_PENDING' ? ADMISSION_PENDING : {error_code:'SERVICE_NOT_READY'}));
  return true;
}
export function createAccountAdmissionRoutes(accounts: AccountSessionService, gate: AccountAdmissionGate, now = Date.now) {
  if (process.env.NODE_ENV !== 'test') throw Error('ADMISSION_NONPRODUCTION_ONLY');
  return async (req: IncomingMessage, res: ServerResponse) => {
    let authority: AccountRequestAuthority | undefined;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const onClose = () => { if (!res.writableEnded) cancel(); };
    const timeout = new Promise<never>((_, reject) => controller.signal.addEventListener('abort', () => reject(new AdmissionError(503)), {once:true}));
    void timeout.catch(() => {});
    const timer = setTimeout(cancel,10000);
    req.once('aborted',cancel);
    res.once('close',onClose);
    const send = (status: number, value: unknown) => {
      res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(value));
    };
    try {
      const session = req.headers['x-verory-account-session'], token = req.headers['x-verory-firebase-token'];
      if (typeof session !== 'string' || typeof token !== 'string' || token.length > 8192) throw new AdmissionError(401);
      authority = await Promise.race([trackMaintenanceWork(() => accounts.authenticate(req.headers.authorization,session,token,controller.signal)),timeout]);
      const account = authority.principal.account.identity.accountId;
      const assertAdmin = () => {
        if (!gate.isAdmin(account) || typeof authority!.authenticatedAtMs !== 'number' || !Number.isFinite(authority!.authenticatedAtMs) || now() - authority!.authenticatedAtMs > 5*60_000 || authority!.authenticatedAtMs > now()) throw new AdmissionError(403);
      };
      if (req.url === ADMISSION_ADMIN_PATH) {
        assertAdmin();
        if (req.method === 'GET') { authority.assertCurrent(); send(200,gate.store.read()); return; }
        if (req.method !== 'PATCH') throw new AdmissionError(405);
        if (req.headers['content-encoding'] || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? '')) throw new AdmissionError(400);
        const raw = await Promise.race([trackMaintenanceWork(() => readBoundedBody(req,2048,10000)),timeout]);
        const body = JSON.parse(raw.toString('utf8'));
        if (!await Promise.race([trackMaintenanceWork(() => authority!.revalidate()),timeout])) throw new AdmissionError(401);
        authority.assertCurrent();
        assertAdmin();
        if (controller.signal.aborted) throw new AdmissionError(503);
        send(200,gate.store.patch(body,account)); return;
      }
      if (req.method !== (req.url === ADMISSION_CHECKOUT_PATH ? 'POST' : 'GET')) throw new AdmissionError(405);
      if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0) !== 0) throw new AdmissionError(400);
      authority.assertCurrent();
      if (req.url === ADMISSION_CHECKOUT_PATH) {
        gate.store.assertAllowed(account,gate.right(account),true);
        send(200,{state:'SERVICE_APPROVED'}); return;
      }
      send(200,gate.store.state(account,gate.right(account)));
    } catch (error) {
      if (!res.destroyed && !res.writableEnded) {
        if (!sendAdmissionError(error,res)) send(error instanceof GatewayError ? error.status : 400,{error_code:'SERVICE_NOT_READY'});
      }
    } finally { clearTimeout(timer); cancel(); authority?.dispose(); req.off('aborted',cancel); res.off('close',onClose); }
  };
}
