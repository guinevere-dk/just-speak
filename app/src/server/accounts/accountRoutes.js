"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACCOUNT_ROUTE_PATHS = void 0;
exports.isAccountRoute = isAccountRoute;
exports.createAccountRouteHandler = createAccountRouteHandler;
const maintenanceWork_1 = require("./maintenanceWork");
const adminMonitor_1 = require("../../config/adminMonitor");
const adminMonitor_2 = require("../admin/adminMonitor");
const aiSafety_1 = require("../../config/aiSafety");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const betaRequest_1 = require("../betaRequest");
exports.ACCOUNT_ROUTE_PATHS = [adminMonitor_1.ADMIN_MONITOR_ACCESS, adminMonitor_1.ADMIN_MONITOR_STATUS, adminMonitor_1.ADMIN_MONITOR_STATUS_V2, adminMonitor_1.ADMIN_BUDGET_POLICY, adminMonitor_1.ADMIN_AI_CONTROL, adminMonitor_1.ADMIN_BUDGET_TRIAL, aiSafety_1.AI_REPORT_PATH, '/api/v1/account/challenge', '/api/v1/account/session', '/api/v1/account/status', '/api/v1/account/logout', '/api/v1/account/service/status', '/api/v1/account/service/consent', '/api/v1/account/service/age', '/api/v1/account/deletion/request', '/api/v1/account/deletion/status'];
function isAccountRoute(path) { return exports.ACCOUNT_ROUTE_PATHS.includes(path); }
/** Gateway enforces existing readiness, install authentication, rate and
 * concurrency admission before invoking this optional mounted handler. */
function createAccountRouteHandler(service, participation, deletions, reports, monitor, appleTokenRevoker) {
    return async (req, res) => {
        const send = (status, value) => {
            if (res.destroyed || res.writableEnded)
                return;
            res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
            res.end(JSON.stringify(value));
        };
        const controller = new AbortController();
        const cancel = () => controller.abort();
        const closed = () => { if (!res.writableEnded)
            cancel(); };
        req.on('aborted', cancel);
        res.on('close', closed);
        let timer;
        let timeoutReject;
        try {
            if ([adminMonitor_1.ADMIN_MONITOR_ACCESS, adminMonitor_1.ADMIN_MONITOR_STATUS, adminMonitor_1.ADMIN_MONITOR_STATUS_V2, adminMonitor_1.ADMIN_BUDGET_POLICY, adminMonitor_1.ADMIN_AI_CONTROL, adminMonitor_1.ADMIN_BUDGET_TRIAL].includes(req.url ?? '')) {
                if (!monitor)
                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                const mutation = req.url === adminMonitor_1.ADMIN_BUDGET_POLICY || req.url === adminMonitor_1.ADMIN_AI_CONTROL || req.url === adminMonitor_1.ADMIN_BUDGET_TRIAL;
                if (req.method !== (req.url === adminMonitor_1.ADMIN_BUDGET_POLICY ? 'PATCH' : mutation ? 'POST' : 'GET') || req.headers['content-encoding'] || (!mutation && (Number(req.headers['content-length'] ?? 0) !== 0 || req.headers['transfer-encoding'])) || mutation && (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') || Number(req.headers['content-length'] ?? 0) > 1024))
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                const session = req.headers['x-verory-account-session'], token = req.headers['x-verory-firebase-token'];
                if (typeof session !== 'string' || typeof token !== 'string' || token.length > 8192)
                    throw new gatewayError_1.GatewayError('AUTH_REQUIRED');
                const timeout = new Promise((_, reject) => { timeoutReject = reject; });
                timer = setTimeout(() => { cancel(); timeoutReject(new gatewayError_1.GatewayError('REQUEST_TIMEOUT')); }, mutation ? 25000 : 10000);
                const authenticating = (0, maintenanceWork_1.trackMaintenanceWork)(() => service.authenticate(req.headers.authorization, session, token, controller.signal));
                void authenticating.then(a => { if (controller.signal.aborted)
                    a.dispose(); }, () => { });
                const authority = await Promise.race([authenticating, timeout]);
                try {
                    authority.assertCurrent();
                    const admin = monitor.isAdmin(authority.principal);
                    if (req.url === adminMonitor_1.ADMIN_MONITOR_ACCESS) {
                        send(200, { admin, ...(admin && typeof monitor.isOwner === 'function' ? { budgetAdmin: monitor.isOwner(authority.principal) } : {}) });
                        return;
                    }
                    if (!admin) {
                        send(403, { error_code: 'NOT_FOUND' });
                        return;
                    }
                    const v2 = req.url === adminMonitor_1.ADMIN_MONITOR_STATUS_V2 || mutation;
                    if (v2 && !monitor.isOwner(authority.principal)) {
                        send(403, { error_code: 'NOT_FOUND' });
                        return;
                    }
                    let changed;
                    if (mutation) {
                        const recent = () => typeof authority.authenticatedAtMs === 'number' && Number.isSafeInteger(authority.authenticatedAtMs) && authority.authenticatedAtMs <= Date.now() && Date.now() - authority.authenticatedAtMs <= 5 * 60000;
                        if (!recent()) {
                            send(403, { error_code: 'OPERATIONS_REAUTH_REQUIRED' });
                            return;
                        }
                        if (req.headers.expect?.toLowerCase() === '100-continue')
                            res.writeContinue();
                        const bytes = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => (0, betaRequest_1.readBoundedBody)(req, 1024, 10000)), timeout]);
                        let body;
                        try {
                            body = JSON.parse(bytes.toString('utf8'));
                        }
                        catch {
                            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                        }
                        let command;
                        try {
                            command = req.url === adminMonitor_1.ADMIN_BUDGET_POLICY ? (0, adminMonitor_1.captureAdminBudgetChange)(body, 'policy') : req.url === adminMonitor_1.ADMIN_BUDGET_TRIAL ? (0, adminMonitor_1.captureAdminBudgetChange)(body, 'trial') : (0, adminMonitor_1.captureAdminBudgetChange)(body, 'control');
                        }
                        catch {
                            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                        }
                        if (!await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => authority.revalidate()), timeout]))
                            throw new gatewayError_1.GatewayError('AUTH_INVALID');
                        if (!recent()) {
                            send(403, { error_code: 'OPERATIONS_REAUTH_REQUIRED' });
                            return;
                        }
                        const actor = { identitySha256: (0, adminMonitor_2.adminIdentityHash)(authority.principal), accountId: authority.principal.account.identity.accountId, authenticatedAtMs: authority.authenticatedAtMs, signal: controller.signal,
                            assertCurrent: () => { authority.assertCurrent(); if (controller.signal.aborted || !recent() || !monitor.isOwner(authority.principal))
                                throw new gatewayError_1.GatewayError('AUTH_INVALID'); } };
                        actor.assertCurrent();
                        changed = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => req.url === adminMonitor_1.ADMIN_BUDGET_POLICY ? monitor.updatePolicy(command, actor) : req.url === adminMonitor_1.ADMIN_BUDGET_TRIAL ? monitor.trial(command, actor) : monitor.control(command, actor)), timeout]);
                    }
                    const view = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(async () => v2 ? await monitor.readV2(changed) : await monitor.read()), timeout]);
                    if (!await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => authority.revalidate()), timeout]))
                        throw new gatewayError_1.GatewayError('AUTH_INVALID');
                    authority.assertCurrent();
                    if (controller.signal.aborted)
                        throw new gatewayError_1.GatewayError('AUTH_INVALID');
                    send(200, view);
                    return;
                }
                finally {
                    authority.dispose();
                }
            }
            const report = req.url === aiSafety_1.AI_REPORT_PATH;
            const deletion = req.url === '/api/v1/account/deletion/status' || req.url === '/api/v1/account/deletion/request';
            if (report || deletion || req.url === '/api/v1/account/service/status' || req.url === '/api/v1/account/service/consent' || req.url === '/api/v1/account/service/age') {
                if (report ? !reports : deletion ? !deletions : !participation)
                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                const status = req.url.endsWith('/status'), limit = report ? 12000 : deletion ? 4096 : 1024;
                if (req.method !== (status ? 'GET' : 'POST') || req.headers['content-encoding'])
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                if (!status && req.headers['content-length'] && Number(req.headers['content-length']) > limit)
                    throw new gatewayError_1.GatewayError('REQUEST_TOO_LARGE');
                const session = req.headers['x-verory-account-session'], token = req.headers['x-verory-firebase-token'];
                if (typeof session !== 'string' || typeof token !== 'string' || token.length > 8192)
                    throw new gatewayError_1.GatewayError('AUTH_REQUIRED');
                const timeout = new Promise((_, reject) => { timeoutReject = reject; });
                timer = setTimeout(() => { cancel(); timeoutReject(new gatewayError_1.GatewayError('REQUEST_TIMEOUT')); }, 10000);
                const authority = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => service.authenticate(req.headers.authorization, session, token, controller.signal)), timeout]);
                try {
                    if (controller.signal.aborted)
                        throw new gatewayError_1.GatewayError('AUTH_INVALID');
                    if (status) {
                        authority.assertCurrent();
                        send(200, deletion ? { request: deletions.status(authority.principal) } : participation.status(authority.principal));
                        return;
                    }
                    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || ''))
                        throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                    if (req.headers.expect?.toLowerCase() === '100-continue')
                        res.writeContinue();
                    const bytes = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => (0, betaRequest_1.readBoundedBody)(req, limit, 10000)), timeout]);
                    let body;
                    try {
                        body = JSON.parse(bytes.toString('utf8'));
                    }
                    catch {
                        throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                    }
                    if (report) {
                        let value;
                        try {
                            value = (0, aiSafety_1.captureAiReport)(body);
                        }
                        catch {
                            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                        }
                        authority.assertCurrent();
                        if (controller.signal.aborted)
                            throw new gatewayError_1.GatewayError('AUTH_INVALID');
                        send(202, reports.receive(authority.principal.account.identity.accountId, value));
                        return;
                    }
                    if (deletion) {
                        const keys = body && typeof body === 'object' && !Array.isArray(body) ? Object.keys(body).sort().join(',') : '';
                        const hasAppleCode = keys === 'appleAuthorizationCode,confirmed';
                        if ((keys !== 'confirmed' && !hasAppleCode) || body.confirmed !== true)
                            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                        if (hasAppleCode) {
                            if (typeof body.appleAuthorizationCode !== 'string' || !body.appleAuthorizationCode.trim() || body.appleAuthorizationCode.length > 2048)
                                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                            if (!appleTokenRevoker)
                                throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                            authority.assertCurrent();
                            if (controller.signal.aborted)
                                throw new gatewayError_1.GatewayError('AUTH_INVALID');
                            try {
                                await Promise.race([appleTokenRevoker.revokeAuthorizationCode(body.appleAuthorizationCode.trim()), timeout]);
                            }
                            catch {
                                throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                            }
                        }
                        authority.assertCurrent();
                        if (controller.signal.aborted)
                            throw new gatewayError_1.GatewayError('AUTH_INVALID');
                        send(202, { request: deletions.request(authority.principal) });
                        return;
                    }
                    if (req.url === '/api/v1/account/service/age') {
                        if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).sort().join(',') !== 'age_declaration,confirmed,expected_recorded_at_ms,terms_version')
                            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                        authority.assertCurrent();
                        if (controller.signal.aborted)
                            throw new gatewayError_1.GatewayError('AUTH_INVALID');
                        send(200, participation.updateAge(authority.principal, body.terms_version, body.expected_recorded_at_ms, body.confirmed, body.age_declaration));
                        return;
                    }
                    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).sort().join(',') !== 'accepted,age_declaration,terms_version')
                        throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                    authority.assertCurrent();
                    if (controller.signal.aborted)
                        throw new gatewayError_1.GatewayError('AUTH_INVALID');
                    send(200, participation.accept(authority.principal, body.terms_version, body.accepted, body.age_declaration));
                    return;
                }
                finally {
                    authority.dispose();
                }
            }
            if (req.method !== 'POST' || !isAccountRoute(req.url || '') || req.headers['content-encoding'] ||
                !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || ''))
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            if (req.headers['content-length'] && Number(req.headers['content-length']) > 16_384)
                throw new gatewayError_1.GatewayError('REQUEST_TOO_LARGE');
            if (req.headers.expect?.toLowerCase() === '100-continue')
                res.writeContinue();
            const bytes = await (0, betaRequest_1.readBoundedBody)(req, 16_384, 10_000);
            let body;
            try {
                body = JSON.parse(bytes.toString('utf8'));
            }
            catch {
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            }
            if (!body || typeof body !== 'object' || Array.isArray(body))
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            const path = req.url, keys = Object.keys(body).sort().join(',');
            if (path.endsWith('/challenge')) {
                if (keys !== 'request_id' || typeof body.request_id !== 'string')
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                send(200, service.challenge(req.headers.authorization, body.request_id));
                return;
            }
            if (path.endsWith('/logout')) {
                if (keys !== 'request_id' || typeof body.request_id !== 'string')
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                service.logout(req.headers.authorization, body.request_id);
                send(200, { status: 'signed_out' });
                return;
            }
            if (typeof body.id_token !== 'string' || !body.id_token || body.id_token.length > 8192)
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            const timeout = new Promise((_, reject) => { timeoutReject = reject; });
            timer = setTimeout(() => { cancel(); timeoutReject(new gatewayError_1.GatewayError('REQUEST_TIMEOUT')); }, 10_000);
            if (path.endsWith('/session')) {
                if (keys !== 'expected_revision,id_token,request_id' || typeof body.request_id !== 'string' ||
                    !Number.isSafeInteger(body.expected_revision) || body.expected_revision < 0)
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                const issued = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => service.exchange(req.headers.authorization, body.request_id, body.id_token, body.expected_revision, controller.signal)), timeout]);
                if (controller.signal.aborted)
                    throw new gatewayError_1.GatewayError('AUTH_INVALID');
                send(200, issued);
            }
            else {
                if (keys !== 'id_token,session_token' || typeof body.session_token !== 'string')
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                const authority = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => service.authenticate(req.headers.authorization, body.session_token, body.id_token, controller.signal)), timeout]);
                try {
                    if (controller.signal.aborted)
                        throw new gatewayError_1.GatewayError('AUTH_INVALID');
                    send(200, { principal: authority.principal });
                }
                finally {
                    authority.dispose();
                }
            }
        }
        catch (error) {
            if (error instanceof adminMonitor_2.AdminBudgetCommandError) {
                send(error.code === 'OPERATIONS_CONFLICT' ? 409 : 503, { error_code: error.code });
                return;
            }
            const safe = error instanceof gatewayError_1.GatewayError ? error : new gatewayError_1.GatewayError('AUTH_INVALID');
            send(safe.status, safe.toJSON());
        }
        finally {
            if (timer)
                clearTimeout(timer);
            cancel();
            req.off('aborted', cancel);
            res.off('close', closed);
        }
    };
}
