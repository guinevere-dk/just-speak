"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAccountAiRoutes = createAccountAiRoutes;
const crypto_1 = require("crypto");
const betaRequest_1 = require("../betaRequest");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const contracts_1 = require("../../ai/contracts");
const id = (v) => typeof v === 'string' && /^[A-Za-z0-9_:-]{1,128}$/.test(v);
const canonical = (v) => Buffer.isBuffer(v) ? (0, crypto_1.createHash)('sha256').update(v).digest('hex') : Array.isArray(v) ? v.map(canonical)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => !['requestId', 'costTrace'].includes(k)).map(k => [k, canonical(v[k])])) : v;
const digest = (v) => (0, crypto_1.createHash)('sha256').update(JSON.stringify(canonical(v))).digest('hex');
/** Mounted only with verified account/purchase authority and explicit encrypted result store.
 * ASR + one final generation/analysis share one reservation. No client success/grant authority. */
function createAccountAiRoutes(deps) {
    return async (req, res, ctx) => {
        const controller = new AbortController(), cancel = () => controller.abort(), onClose = () => { if (!res.writableEnded)
            cancel(); };
        req.once('aborted', cancel);
        res.once('close', onClose);
        const timeout = new Promise((_, reject) => controller.signal.addEventListener('abort', () => reject(new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT')), { once: true }));
        void timeout.catch(() => { });
        const timer = setTimeout(cancel, ctx.safety.bodyTimeoutMs + ctx.safety.asrTimeoutMs + ctx.safety.llmTimeoutMs + 30000);
        let authority, account, job, claimed = false, dispatch = false, retained = false;
        const send = (status, data) => { if (!res.destroyed && !res.writableEnded) {
            res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify(data));
        } };
        try {
            const session = req.headers['x-verory-account-session'], token = req.headers['x-verory-firebase-token'], final = req.headers['x-verory-ai-workflow'];
            if (req.method !== 'POST' || typeof session !== 'string' || typeof token !== 'string' || token.length > 8192)
                throw new gatewayError_1.GatewayError('AUTH_REQUIRED');
            if (!['answer_generation', 'practice_analysis'].includes(final) || (ctx.operation !== 'transcription' && ctx.operation !== final))
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            authority = await Promise.race([deps.accounts.authenticate(req.headers.authorization, session, token, controller.signal), timeout]);
            const p = authority.principal;
            account = p.account.identity.accountId;
            const assertParticipation = () => { authority.assertCurrent(); deps.participation.assertActive(p); };
            assertParticipation();
            if (req.url === '/api/v1/account/ai-result') {
                if (final !== 'answer_generation' || req.headers['content-encoding'] || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? ''))
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                let body;
                try {
                    body = JSON.parse((await (0, betaRequest_1.readBoundedBody)(req, 1024, 10000)).toString('utf8'));
                }
                catch {
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                }
                if (!body || Object.keys(body).sort().join(',') !== 'job_id,operation' || !id(body.job_id) || !['transcription', 'answer_generation'].includes(body.operation))
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                job = body.job_id;
                const operation = body.operation, prior = deps.allowances.jobInfo(p, job);
                const state = deps.results.recoveryStage(account, job, operation);
                if (!prior) {
                    send(200, { state: state.flow ? 'pending' : 'not_started' });
                    return;
                }
                if ((prior.state !== 'committed' || !('model' in deps.allowances)) && prior.purchaseRef && deps.allowances.purchaseBlocked(prior.purchaseRef, prior.period_id))
                    throw Error('PURCHASE_REVOKED');
                if (state.state === 'expired')
                    throw Error('ACCOUNT_RESULT_EXPIRED');
                if (prior.state === 'released' || state.state === 'failed') {
                    send(200, { state: 'failed' });
                    return;
                }
                const validateReservation = async () => {
                    await Promise.race([deps.refreshAllowance(authority), timeout]);
                    if (!await Promise.race([authority.revalidate(), timeout]))
                        throw new gatewayError_1.GatewayError('AUTH_INVALID');
                    assertParticipation();
                    deps.allowances.assertReserved(p, job);
                };
                if (state.state === 'retained') {
                    const result = deps.results.recover(account, job, operation);
                    if (operation === 'answer_generation' && prior.state === 'committed' && (prior.result_id !== result.resultId || prior.result_sha256 !== result.sha256))
                        throw Error('ACCOUNT_RESULT_CONFLICT');
                    if (prior.state !== 'committed') {
                        await validateReservation();
                        if (operation === 'answer_generation')
                            deps.allowances.complete(p, job, result.resultId, result.sha256);
                        else if (!deps.results.recoveryStage(account, job, 'answer_generation').state)
                            deps.results.resumeTranscribed(account, job, p.account.session.sessionId, () => { assertParticipation(); deps.allowances.assertReserved(p, job); });
                    }
                    assertParticipation();
                    send(200, { state: 'ready', output: result.output });
                    return;
                }
                if (!state.state && operation === 'answer_generation' && prior.state === 'reserved' && deps.results.recoveryStage(account, job, 'transcription').state === 'retained') {
                    await validateReservation();
                    deps.results.resumeTranscribed(account, job, p.account.session.sessionId, () => { assertParticipation(); deps.allowances.assertReserved(p, job); });
                    send(200, { state: 'not_started' });
                    return;
                }
                assertParticipation();
                send(200, { state: 'pending' });
                return;
            }
            const type = req.headers['content-type'] ?? '', audio = ctx.operation === 'transcription', max = audio ? ctx.safety.maxAudioBytes + 16384 : ctx.safety.maxJsonBytes;
            if (req.headers['content-encoding'] || (audio ? !/^multipart\/form-data(?:\s*;|$)/i.test(type) : !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(type)))
                throw new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA');
            if (req.headers['content-length'] && Number(req.headers['content-length']) > max)
                throw new gatewayError_1.GatewayError('REQUEST_TOO_LARGE');
            if (req.headers.expect?.toLowerCase() === '100-continue')
                res.writeContinue();
            const raw = await (0, betaRequest_1.readBoundedBody)(req, max, ctx.safety.bodyTimeoutMs), input = (0, betaRequest_1.parseBetaRequest)(ctx.operation, raw, type, ctx.safety);
            if (!id(input.submissionId))
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            job = String(input.submissionId);
            const fingerprint = digest(input), flowFingerprint = digest([job, final]);
            authority.assertCurrent();
            deps.allowances.enroll(p);
            const prior = deps.allowances.jobInfo(p, job);
            deps.results.check(account, job, p.account.session.sessionId, final, prior?.state === 'committed');
            if ((prior?.state !== 'committed' || !('model' in deps.allowances)) && prior?.purchaseRef && deps.allowances.purchaseBlocked(prior.purchaseRef, prior.period_id))
                throw Error('PURCHASE_REVOKED');
            const stage = deps.results.stage(account, job, ctx.operation, fingerprint);
            if (stage === 'expired')
                throw Error('ACCOUNT_RESULT_EXPIRED');
            if (stage === 'failed' || prior?.state === 'released')
                throw Error('ACCOUNT_RESULT_FAILED');
            if (stage === 'dispatched')
                throw Error('ACCOUNT_RESULT_PENDING');
            if (stage === 'retained') {
                const retained = deps.results.recover(account, job, ctx.operation);
                if (ctx.operation !== 'transcription' && prior?.state !== 'committed') {
                    await Promise.race([deps.refreshAllowance(authority), timeout]);
                    if (!await Promise.race([authority.revalidate(), timeout]))
                        throw new gatewayError_1.GatewayError('AUTH_INVALID');
                    authority.assertCurrent();
                    deps.allowances.complete(p, job, retained.resultId, retained.sha256);
                }
                authority.assertCurrent();
                send(200, retained.output);
                return;
            }
            if (prior?.state === 'committed')
                throw Error('ACCOUNT_RESULT_CONFLICT');
            await Promise.race([deps.refreshAllowance(authority), timeout]);
            authority.assertCurrent();
            const reservation = deps.allowances.reserve(p, job, flowFingerprint);
            if (reservation.kind === 'replay')
                deps.allowances.assertReserved(p, job);
            const output = await Promise.race([ctx.execute(input, controller.signal, safetyAdmission => {
                    authority.assertCurrent();
                    deps.allowances.assertReserved(p, job);
                    if (!deps.results.claim(account, job, p.account.session.sessionId, final, ctx.operation, fingerprint))
                        throw Error('ACCOUNT_RESULT_PENDING');
                    claimed = true;
                    safetyAdmission();
                    dispatch = true;
                }, assertParticipation, { accountId: account, plan: deps.allowances.status(p).plan }), timeout]);
            const valid = ctx.operation === 'transcription' ? (0, contracts_1.validateTranscriptionOutput)(output) : ctx.operation === 'answer_generation' ? (0, contracts_1.validateAnswerGenerationOutput)(output, input) : (0, contracts_1.validatePracticeAnalysisOutput)(output, input);
            if (!valid.valid || output.status !== 'ready') {
                deps.results.fail(account, job, ctx.operation);
                deps.allowances.releaseUndispatched(account, job);
                throw new gatewayError_1.GatewayError('INVALID_UPSTREAM_OUTPUT');
            }
            // A deletion/revocation while the provider was pending must never recreate content.
            try {
                authority.assertCurrent();
            }
            catch {
                throw new gatewayError_1.GatewayError('AUTH_INVALID');
            }
            deps.participation.assertActive(p);
            deps.results.retain(account, job, ctx.operation, output);
            retained = true;
            if (!await Promise.race([authority.revalidate(), timeout]))
                throw new gatewayError_1.GatewayError('AUTH_INVALID');
            authority.assertCurrent();
            if (ctx.operation !== 'transcription') {
                await Promise.race([deps.refreshAllowance(authority), timeout]);
                authority.assertCurrent();
                const retained = deps.results.recover(account, job, ctx.operation);
                deps.allowances.complete(p, job, retained.resultId, retained.sha256);
            }
            assertParticipation();
            send(200, output);
        }
        catch (error) {
            // Safety admission reports definite pre-dispatch failure; unknown provider errors/timeouts keep reservations pending.
            if (account && job && claimed && !retained && error instanceof gatewayError_1.GatewayError && ((!dispatch && ['DAILY_QUOTA_EXCEEDED', 'RATE_LIMITED', 'SERVICE_NOT_READY', 'BETA_CONSENT_REQUIRED', 'AUTH_REVOKED', 'AUTH_EXPIRED'].includes(error.code)) || error.code === 'INVALID_UPSTREAM_OUTPUT')) {
                deps.results.fail(account, job, ctx.operation);
                deps.allowances.releaseUndispatched(account, job);
            }
            const code = error instanceof Error ? error.message : '';
            const mapped = { ALLOWANCE_EXHAUSTED: 'ACCOUNT_ALLOWANCE_EXHAUSTED', ACCOUNT_RESULT_PENDING: 'ACCOUNT_RESULT_PENDING', ACCOUNT_RESULT_FAILED: 'ACCOUNT_RESULT_FAILED',
                ACCOUNT_RESULT_CONFLICT: 'ACCOUNT_RESULT_CONFLICT', IDEMPOTENCY_CONFLICT: 'ACCOUNT_RESULT_CONFLICT', ACCOUNT_RESULT_EXPIRED: 'ACCOUNT_RESULT_EXPIRED', PURCHASE_REVOKED: 'ACCOUNT_PURCHASE_REVOKED' };
            const safe = error instanceof gatewayError_1.GatewayError ? error : new gatewayError_1.GatewayError((mapped[code] ?? (dispatch && !retained ? 'UPSTREAM_ERROR' : 'SERVICE_NOT_READY')));
            send(safe.status, safe.toJSON());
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
