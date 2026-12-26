"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAccountAiRoutes = createAccountAiRoutes;
const managedAiBudget_1 = require("./managedAiBudget");
const accountInputTokenCounter_1 = require("./accountInputTokenCounter");
const accountAsrEvidence_1 = require("./accountAsrEvidence");
const verifiedFfmpegDecoder_1 = require("./verifiedFfmpegDecoder");
const aiModels_1 = require("../../config/aiModels");
const accountAdmissionRoutes_1 = require("./accountAdmissionRoutes");
const maintenanceWork_1 = require("./maintenanceWork");
const crypto_1 = require("crypto");
const betaRequest_1 = require("../betaRequest");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const openAiSpendLimitError_1 = require("../openAiSpendLimitError");
const contracts_1 = require("../../ai/contracts");
const accountAiSettlement_1 = require("./accountAiSettlement");
const id = (v) => typeof v === 'string' && /^[A-Za-z0-9_:-]{1,128}$/.test(v);
const canonical = (v) => Buffer.isBuffer(v) ? (0, crypto_1.createHash)('sha256').update(v).digest('hex') : Array.isArray(v) ? v.map(canonical)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => !['requestId', 'costTrace'].includes(k)).map(k => [k, canonical(v[k])])) : v;
const digest = (v) => (0, crypto_1.createHash)('sha256').update(JSON.stringify(canonical(v))).digest('hex');
// Multiple HTTP facades sharing the same isolated authority share the in-flight
// fence. This is not a distributed lease or an approval for multiple writers.
const costMeasurements = new WeakMap();
/** Mounted only with verified account/purchase authority and explicit encrypted result store.
 * ASR + one final generation/analysis share one reservation. No client success/grant authority. */
function createAccountAiRoutes(deps) {
    const settlements = new accountAiSettlement_1.AccountAiSettlement({ ...deps, isAccountActive: accountId => deps.accounts.isAccountActive(accountId) });
    let measuring = new Set();
    if (deps.cost) {
        measuring = costMeasurements.get(deps.cost.authority) ?? measuring;
        costMeasurements.set(deps.cost.authority, measuring);
    }
    return async (req, res, ctx) => {
        const controller = new AbortController(), cancel = () => controller.abort(), onClose = () => { if (!res.writableEnded)
            cancel(); };
        req.once('aborted', cancel);
        res.once('close', onClose);
        const timeout = new Promise((_, reject) => controller.signal.addEventListener('abort', () => reject(new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT')), { once: true }));
        void timeout.catch(() => { });
        const timer = setTimeout(cancel, ctx.safety.bodyTimeoutMs + ctx.safety.asrTimeoutMs + ctx.safety.llmTimeoutMs + 30000);
        let authority, account, job, claimed = false, dispatch = false, retained = false;
        let costRef, costReserved = false, measurementLock;
        let failureStage = 'auth';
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
            authority = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => deps.accounts.authenticate(req.headers.authorization, session, token, controller.signal)), timeout]);
            const p = authority.principal;
            account = p.account.identity.accountId;
            const assertParticipation = () => { authority.assertCurrent(); deps.participation.assertActive(p); };
            assertParticipation();
            const jobLedger = (accountId, jobId, examSessionId) => {
                const useExam = !!(deps.entitlements && (deps.entitlements.jobInfo(accountId, jobId) || examSessionId));
                return {
                    isExam: useExam,
                    jobInfo: (principal, idVal) => useExam ? deps.entitlements.jobInfo(accountId, idVal) : deps.allowances.jobInfo(principal, idVal),
                    assertReserved: (principal, idVal) => useExam ? deps.entitlements.assertReserved(accountId, idVal) : deps.allowances.assertReserved(principal, idVal),
                    reserve: (principal, idVal, fp) => useExam ? deps.entitlements.reserveExamJob(accountId, examSessionId, idVal, fp) : deps.allowances.reserve(principal, idVal, fp),
                };
            };
            const rawExamHeader = req.headers['x-verory-mock-exam-session'];
            const examSessionId = typeof rawExamHeader === 'string' && /^[A-Za-z0-9_:-]{1,128}$/.test(rawExamHeader) ? rawExamHeader : undefined;
            if (req.url === '/api/v1/account/ai-result') {
                failureStage = 'ai_result_recovery';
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
                settlements.reconcileJob(account, job);
                const jl = jobLedger(account, job);
                const operation = body.operation, prior = jl.jobInfo(p, job);
                const state = deps.results.recoveryStage(account, job, operation);
                if (!prior) {
                    send(200, { state: state.flow ? 'pending' : 'not_started' });
                    return;
                }
                if (!jl.isExam && (prior.state !== 'committed' || !('model' in deps.allowances)) && prior.purchaseRef && deps.allowances.purchaseBlocked(prior.purchaseRef, prior.period_id))
                    throw Error('PURCHASE_REVOKED');
                if (state.state === 'expired')
                    throw Error('ACCOUNT_RESULT_EXPIRED');
                if (prior.state === 'released' || state.state === 'failed') {
                    send(200, { state: 'failed' });
                    return;
                }
                const validateReservation = async () => {
                    await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => deps.refreshAllowance(authority, job)), timeout]);
                    if (!await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => authority.revalidate()), timeout]))
                        throw new gatewayError_1.GatewayError('AUTH_INVALID');
                    assertParticipation();
                    jl.assertReserved(p, job);
                };
                if (state.state === 'retained') {
                    const result = deps.results.recover(account, job, operation);
                    if (operation === 'answer_generation' && prior.state === 'committed' && (prior.result_id !== result.resultId || prior.result_sha256 !== result.sha256))
                        throw Error('ACCOUNT_RESULT_CONFLICT');
                    if (prior.state !== 'committed') {
                        await validateReservation();
                        if (operation === 'answer_generation') {
                            if (settlements.reconcileJob(account, job) !== 'committed')
                                throw Error('ACCOUNT_RESULT_FAILED');
                        }
                        else if (!deps.results.recoveryStage(account, job, 'answer_generation').state)
                            deps.results.resumeTranscribed(account, job, p.account.session.sessionId, () => { assertParticipation(); jl.assertReserved(p, job); });
                    }
                    assertParticipation();
                    send(200, { state: 'ready', output: result.output });
                    return;
                }
                if (!state.state && operation === 'answer_generation' && prior.state === 'reserved' && deps.results.recoveryStage(account, job, 'transcription').state === 'retained') {
                    await validateReservation();
                    deps.results.resumeTranscribed(account, job, p.account.session.sessionId, () => { assertParticipation(); jl.assertReserved(p, job); });
                    send(200, { state: 'not_started' });
                    return;
                }
                assertParticipation();
                send(200, { state: 'pending' });
                return;
            }
            failureStage = 'parse_request';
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
            failureStage = 'ledger_check';
            authority.assertCurrent();
            const jl = jobLedger(account, job, examSessionId);
            const existing = jl.jobInfo(p, job);
            if (!existing || !['reserved', 'committed'].includes(existing.state)) {
                deps.admission?.store.assertAllowed(account, deps.admission.right(account));
                deps.allowances.enroll(p);
            }
            settlements.reconcileJob(account, job);
            const prior = jl.jobInfo(p, job);
            deps.results.check(account, job, p.account.session.sessionId, final, prior?.state === 'committed');
            if (!jl.isExam && (prior?.state !== 'committed' || !('model' in deps.allowances)) && prior?.purchaseRef && deps.allowances.purchaseBlocked(prior.purchaseRef, prior.period_id))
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
                    await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => deps.refreshAllowance(authority, job)), timeout]);
                    if (!await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => authority.revalidate()), timeout]))
                        throw new gatewayError_1.GatewayError('AUTH_INVALID');
                    authority.assertCurrent();
                    if (settlements.reconcileJob(account, job) !== 'committed')
                        throw Error('ACCOUNT_RESULT_FAILED');
                }
                authority.assertCurrent();
                send(200, retained.output);
                return;
            }
            if (prior?.state === 'committed')
                throw Error('ACCOUNT_RESULT_CONFLICT');
            // Quotes are synthetic server evidence, never duration/costTrace from a client.
            // No output recovery path above needs to open or resume the cost writer.
            const managed = deps.cost?.authority instanceof managedAiBudget_1.ManagedAiBudget;
            if (deps.cost && !managed && (process.env.NODE_ENV !== 'test' || ctx.synthetic !== true))
                throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
            if (deps.cost) {
                const key = deps.cost.authority.reference(account, job, ctx.operation);
                if (measuring.has(key))
                    throw Error('ACCOUNT_RESULT_PENDING');
                measuring.add(key);
                measurementLock = key;
            }
            const asrInput = deps.cost && audio ? { ...input, model: aiModels_1.PRODUCT_AI_MODELS.transcription } : undefined;
            failureStage = asrInput ? 'asr_measure' : 'token_count';
            const asrMeasurement = asrInput ? await (0, accountAsrEvidence_1.measureAccountAsr)(asrInput, deps.cost.asrParser, controller.signal) : undefined;
            const generationMeasurement = deps.cost && !audio
                ? await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => Promise.resolve(deps.cost.measure(ctx.operation, input, controller.signal))), timeout])
                : undefined;
            const assertMeasuredInput = () => {
                if (asrMeasurement)
                    (0, accountAsrEvidence_1.assertAccountAsrBinding)(asrInput, asrMeasurement);
                if (ctx.operation === 'answer_generation')
                    (0, accountInputTokenCounter_1.assertGenerationBinding)(input, generationMeasurement);
            };
            const assertCostRequestCurrent = () => {
                assertParticipation();
                ctx.assertDispatchReady?.();
                if (!prior || !['reserved', 'committed'].includes(prior.state))
                    deps.admission?.store.assertAllowed(account, deps.admission.right(account));
            };
            failureStage = 'assert_binding';
            if (deps.cost)
                assertMeasuredInput();
            failureStage = 'cost_quote';
            const charge = deps.cost?.authority.quote(ctx.operation, asrMeasurement ?? generationMeasurement);
            failureStage = 'auth_revalidate';
            if (deps.cost) {
                if (!await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => authority.revalidate()), timeout]))
                    throw new gatewayError_1.GatewayError('AUTH_INVALID');
                assertCostRequestCurrent();
            }
            failureStage = 'allowance_refresh';
            await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => deps.refreshAllowance(authority, job)), timeout]);
            authority.assertCurrent();
            failureStage = 'auth_revalidate';
            if (deps.cost) {
                assertCostRequestCurrent();
                if (controller.signal.aborted)
                    throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT');
                failureStage = 'assert_binding';
                assertMeasuredInput();
            }
            failureStage = 'allowance_reserve';
            deps.results.observeJob(account, job);
            const reservation = jl.reserve(p, job, flowFingerprint);
            if (reservation.kind === 'replay')
                jl.assertReserved(p, job);
            failureStage = 'upstream_execute';
            const output = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => ctx.execute(asrInput ?? input, controller.signal, safetyAdmission => {
                    failureStage = 'auth_revalidate';
                    authority.assertCurrent();
                    jl.assertReserved(p, job);
                    if (deps.cost) {
                        ctx.assertDispatchReady?.();
                        assertParticipation();
                        failureStage = 'assert_binding';
                        assertMeasuredInput();
                        costRef = deps.cost.authority.reference(account, job, ctx.operation);
                        try {
                            if (deps.cost.authority instanceof managedAiBudget_1.ManagedAiBudget) {
                                failureStage = 'cost_context';
                                const context = deps.cost.context?.(account, job, ctx.operation);
                                if (!context)
                                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                                failureStage = 'cost_reserve';
                                deps.cost.authority.reserve(costRef, fingerprint, charge, context);
                            }
                            else {
                                failureStage = 'cost_reserve';
                                deps.cost.authority.reserve(costRef, fingerprint, charge);
                            }
                            costReserved = true;
                        }
                        catch {
                            if (failureStage === 'cost_reserve') {
                                const budgetStage = deps.cost.authority instanceof managedAiBudget_1.ManagedAiBudget ? deps.cost.authority.lastReserveRejectStage() : null;
                                failureStage = budgetStage ?? 'cost_reserve_denied';
                            }
                            // A denied *new* job can release its proven-undispatched customer
                            // reservation. A previous ASR reservation/result stays recoverable.
                            if (reservation.kind !== 'replay')
                                settlements.reconcileJob(account, job, { forceRelease: true, reason: 'COST_ADMISSION_DENIED' });
                            throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                        }
                    }
                    failureStage = 'claim_stage';
                    if (!deps.results.claim(account, job, p.account.session.sessionId, final, ctx.operation, fingerprint))
                        throw Error('ACCOUNT_RESULT_PENDING');
                    claimed = true;
                    failureStage = 'safety_admission';
                    safetyAdmission();
                    dispatch = true;
                    failureStage = 'upstream_execute';
                }, assertParticipation, { accountId: account, plan: deps.allowances.status(p).plan })), timeout]);
            failureStage = 'validate_output';
            const valid = ctx.operation === 'transcription' ? (0, contracts_1.validateTranscriptionOutput)(output) : ctx.operation === 'answer_generation' ? (0, contracts_1.validateAnswerGenerationOutput)(output, input) : (0, contracts_1.validatePracticeAnalysisOutput)(output, input);
            if (!valid.valid || output.status !== 'ready') {
                deps.results.fail(account, job, ctx.operation);
                settlements.reconcileJob(account, job, { forceRelease: true, reason: 'INVALID_OUTPUT' });
                throw new gatewayError_1.GatewayError('INVALID_UPSTREAM_OUTPUT');
            }
            if (costReserved) {
                const usage = asrMeasurement && !managed ? (0, accountAsrEvidence_1.compareMockAsrUsage)(output[accountAsrEvidence_1.MOCK_ASR_USAGE], asrMeasurement) : undefined;
                deps.cost.authority.finish(costRef, usage?.status === 'INCONSISTENT' ? 'unknown' : 'success');
                costReserved = false;
                if (usage)
                    try {
                        ctx.reportMockAsrUsage?.(usage);
                    }
                    catch { /* Statistics must not affect settlement. */ }
            }
            // A deletion/revocation while the provider was pending must never recreate content.
            failureStage = 'retain_result';
            try {
                authority.assertCurrent();
            }
            catch {
                throw new gatewayError_1.GatewayError('AUTH_INVALID');
            }
            deps.participation.assertActive(p);
            deps.results.retain(account, job, ctx.operation, output);
            retained = true;
            if (!await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => authority.revalidate()), timeout]))
                throw new gatewayError_1.GatewayError('AUTH_INVALID');
            authority.assertCurrent();
            if (ctx.operation !== 'transcription') {
                failureStage = 'settle_commit';
                await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => deps.refreshAllowance(authority, job)), timeout]);
                authority.assertCurrent();
                deps.results.recover(account, job, ctx.operation);
                if (settlements.reconcileJob(account, job) !== 'committed')
                    throw Error('ACCOUNT_RESULT_FAILED');
            }
            assertParticipation();
            send(200, output);
        }
        catch (error) {
            // Cross-store failure deliberately over-reserves; never refund unknown spend.
            if (costReserved)
                try {
                    deps.cost.authority.finish(costRef, 'unknown');
                }
                catch { /* The authority remains fail-closed. */ }
            const rawStage = (0, verifiedFfmpegDecoder_1.getServerFailureStage)(error) ?? failureStage;
            const safeStage = /^[a-z0-9_]{1,64}$/.test(rawStage) ? rawStage : 'unknown';
            if (!res.destroyed && !res.writableEnded && (0, accountAdmissionRoutes_1.sendAdmissionError)(error, res)) {
                ctx.reportError?.({ status: res.statusCode || 403, errorCode: 'ADMISSION_DENIED', stage: safeStage });
                return;
            }
            // A complete allowlisted spend-limit rejection releases only the customer's
            // unconsumed hold. Prior ASR charges and the uncertain provider cost above
            // remain recorded/HOLD; unknown errors/timeouts keep the hold pending.
            if (account && job && claimed && !retained && error instanceof gatewayError_1.GatewayError && ((!dispatch && ['DAILY_QUOTA_EXCEEDED', 'RATE_LIMITED', 'SERVICE_NOT_READY', 'BETA_CONSENT_REQUIRED', 'AUTH_REVOKED', 'AUTH_EXPIRED'].includes(error.code)) || error.code === 'INVALID_UPSTREAM_OUTPUT' || (0, openAiSpendLimitError_1.isOpenAiSpendLimitError)(error))) {
                deps.results.fail(account, job, ctx.operation);
                settlements.reconcileJob(account, job, { forceRelease: true, reason: 'PROVEN_FAILURE' });
            }
            const code = error instanceof Error ? error.message : '';
            const mapped = { ALLOWANCE_EXHAUSTED: 'ACCOUNT_ALLOWANCE_EXHAUSTED', MOCK_EXAM_TICKET_REQUIRED: 'ACCOUNT_ALLOWANCE_EXHAUSTED', MOCK_EXAM_QUOTA_EXCEEDED: 'ACCOUNT_ALLOWANCE_EXHAUSTED', ACCOUNT_RESULT_PENDING: 'ACCOUNT_RESULT_PENDING', ACCOUNT_RESULT_FAILED: 'ACCOUNT_RESULT_FAILED',
                ACCOUNT_RESULT_CONFLICT: 'ACCOUNT_RESULT_CONFLICT', IDEMPOTENCY_CONFLICT: 'ACCOUNT_RESULT_CONFLICT', ACCOUNT_RESULT_EXPIRED: 'ACCOUNT_RESULT_EXPIRED', PURCHASE_REVOKED: 'ACCOUNT_PURCHASE_REVOKED' };
            const safe = error instanceof gatewayError_1.GatewayError ? error : new gatewayError_1.GatewayError((mapped[code] ?? (dispatch && !retained ? 'UPSTREAM_ERROR' : 'SERVICE_NOT_READY')));
            ctx.reportError?.({ status: safe.status, errorCode: safe.code, stage: safeStage });
            send(safe.status, safe.toJSON());
        }
        finally {
            if (measurementLock)
                measuring.delete(measurementLock);
            clearTimeout(timer);
            cancel();
            authority?.dispose();
            req.off('aborted', cancel);
            res.off('close', onClose);
        }
    };
}
