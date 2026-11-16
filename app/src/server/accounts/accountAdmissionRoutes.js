"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAdmissionRoute = void 0;
exports.sendAdmissionError = sendAdmissionError;
exports.createAccountAdmissionRoutes = createAccountAdmissionRoutes;
const betaRequest_1 = require("../betaRequest");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const maintenanceWork_1 = require("./maintenanceWork");
const accountAdmission_1 = require("./accountAdmission");
const isAdmissionRoute = (path) => [accountAdmission_1.ADMISSION_ADMIN_PATH, accountAdmission_1.ADMISSION_CHECKOUT_PATH, accountAdmission_1.ADMISSION_STATUS_PATH].includes(path);
exports.isAdmissionRoute = isAdmissionRoute;
function sendAdmissionError(error, res) {
    if (!(error instanceof accountAdmission_1.AdmissionError))
        return false;
    res.writeHead(error.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(error.message === 'ADMISSION_PENDING' ? accountAdmission_1.ADMISSION_PENDING : { error_code: 'SERVICE_NOT_READY' }));
    return true;
}
function createAccountAdmissionRoutes(accounts, gate, now = Date.now) {
    if (process.env.NODE_ENV !== 'test')
        throw Error('ADMISSION_NONPRODUCTION_ONLY');
    return async (req, res) => {
        let authority;
        const controller = new AbortController();
        const cancel = () => controller.abort();
        const onClose = () => { if (!res.writableEnded)
            cancel(); };
        const timeout = new Promise((_, reject) => controller.signal.addEventListener('abort', () => reject(new accountAdmission_1.AdmissionError(503)), { once: true }));
        void timeout.catch(() => { });
        const timer = setTimeout(cancel, 10000);
        req.once('aborted', cancel);
        res.once('close', onClose);
        const send = (status, value) => {
            res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify(value));
        };
        try {
            const session = req.headers['x-verory-account-session'], token = req.headers['x-verory-firebase-token'];
            if (typeof session !== 'string' || typeof token !== 'string' || token.length > 8192)
                throw new accountAdmission_1.AdmissionError(401);
            authority = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => accounts.authenticate(req.headers.authorization, session, token, controller.signal)), timeout]);
            const account = authority.principal.account.identity.accountId;
            const assertAdmin = () => {
                if (!gate.isAdmin(account) || typeof authority.authenticatedAtMs !== 'number' || !Number.isFinite(authority.authenticatedAtMs) || now() - authority.authenticatedAtMs > 5 * 60_000 || authority.authenticatedAtMs > now())
                    throw new accountAdmission_1.AdmissionError(403);
            };
            if (req.url === accountAdmission_1.ADMISSION_ADMIN_PATH) {
                assertAdmin();
                if (req.method === 'GET') {
                    authority.assertCurrent();
                    send(200, gate.store.read());
                    return;
                }
                if (req.method !== 'PATCH')
                    throw new accountAdmission_1.AdmissionError(405);
                if (req.headers['content-encoding'] || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? ''))
                    throw new accountAdmission_1.AdmissionError(400);
                const raw = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => (0, betaRequest_1.readBoundedBody)(req, 2048, 10000)), timeout]);
                const body = JSON.parse(raw.toString('utf8'));
                if (!await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => authority.revalidate()), timeout]))
                    throw new accountAdmission_1.AdmissionError(401);
                authority.assertCurrent();
                assertAdmin();
                if (controller.signal.aborted)
                    throw new accountAdmission_1.AdmissionError(503);
                send(200, gate.store.patch(body, account));
                return;
            }
            if (req.method !== (req.url === accountAdmission_1.ADMISSION_CHECKOUT_PATH ? 'POST' : 'GET'))
                throw new accountAdmission_1.AdmissionError(405);
            if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0) !== 0)
                throw new accountAdmission_1.AdmissionError(400);
            authority.assertCurrent();
            if (req.url === accountAdmission_1.ADMISSION_CHECKOUT_PATH) {
                gate.store.assertAllowed(account, gate.right(account), true);
                send(200, { state: 'SERVICE_APPROVED' });
                return;
            }
            send(200, gate.store.state(account, gate.right(account)));
        }
        catch (error) {
            if (!res.destroyed && !res.writableEnded) {
                if (!sendAdmissionError(error, res))
                    send(error instanceof gatewayError_1.GatewayError ? error.status : 400, { error_code: 'SERVICE_NOT_READY' });
            }
        }
        finally {
            clearTimeout(timer);
            cancel();
            authority?.dispose();
            req.off('aborted', cancel);
            res.off('close', onClose);
        }
    };
}
