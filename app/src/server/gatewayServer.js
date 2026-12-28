"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.mockBetaUpstream = mockBetaUpstream;
exports.createGatewayServer = createGatewayServer;
const publicLiveBoundary_1 = require("./publicLiveBoundary");
const appUpdate_1 = require("../config/appUpdate");
const adminMonitor_1 = require("../config/adminMonitor");
const privacyPolicyPage_1 = require("./accounts/privacyPolicyPage");
const http = __importStar(require("http"));
const crypto_1 = require("crypto");
const aiModels_1 = require("../config/aiModels");
const path_1 = require("path");
const betaConfig_1 = require("./betaConfig");
const gatewayError_1 = require("../ai/contracts/gatewayError");
const betaRequest_1 = require("./betaRequest");
const fakeAiQualityProvider_1 = require("../ai/adapters/fakeAiQualityProvider");
const mockRecallAnalysis_1 = require("./mockRecallAnalysis");
const contracts_1 = require("../ai/contracts");
const serverOpenAiAdapters_1 = require("./serverOpenAiAdapters");
const playIntegrity_1 = require("./playIntegrity");
const costTelemetry_1 = require("./costTelemetry");
const accountAdmissionRoutes_1 = require("./accounts/accountAdmissionRoutes");
const accountRoutes_1 = require("./accounts/accountRoutes");
const accountBillingRoutes_1 = require("./billing/accountBillingRoutes");
const maintenanceWork_1 = require("./accounts/maintenanceWork");
const accountDeletionPage_1 = require("./accounts/accountDeletionPage");
const supportPage_1 = require("./accounts/supportPage");
async function mockBetaUpstream(operation, request, signal) {
    if (signal.aborted)
        throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT');
    const fake = new fakeAiQualityProvider_1.FakeAiQualityProvider({ simulatedLatencyMs: 0, customTranscript: mockRecallAnalysis_1.MOCK_RECALL_TRANSCRIPT });
    const output = operation === 'transcription' ? await fake.transcribe(request)
        : operation === 'answer_generation' ? await fake.generateAnswer(request)
            : request.isRecallSpeaking ? (0, mockRecallAnalysis_1.mockRecallAnalysis)(request) : await fake.analyzePractice(request);
    if (operation === 'answer_generation')
        return { schema_version: '1.1', status: 'ready',
            answer: 'I enjoy spending time at home. It helps me relax.', question_alignment: 'on_question',
            feedback_cards: [{ type: 'next_practice', title_ko: '예시 피드백', message_ko: '연결 확인용 예시입니다. 실제 답변 분석 결과가 아닙니다.' }],
            expressions: [{ english_expression: 'spend time at home', meaning_ko: '집에서 시간을 보내다', usage_example: 'I enjoy spending time at home.', source_type: 'ai_suggested_expression' }],
            provider_metadata: { provider: 'gateway_mock', model: aiModels_1.PRODUCT_AI_MODELS.answerGeneration, style: request.requestedStyle } };
    return { ...output, provider_metadata: { ...output.provider_metadata, provider: 'gateway_mock' } };
}
const routes = { '/api/v1/transcribe': 'transcription', '/api/v1/generate-answer': 'answer_generation', '/api/v1/analyze-practice': 'practice_analysis' };
const ACCOUNT_READ_RATE_PATHS = new Set([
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
    adminMonitor_1.ADMIN_MONITOR_ACCESS,
    adminMonitor_1.ADMIN_MONITOR_STATUS,
]);
function createGatewayServer(options) {
    if (options.upstreamMode === 'live')
        (0, publicLiveBoundary_1.assertPublicLiveBlocked)();
    if (options.upstreamMode === 'live' && process.env.VERORY_MANAGED_AI_BUDGET_ENABLED === '1' && !options.accountManagedCost)
        throw Error('SINGLE_AI_AUTHORITY_REQUIRED');
    if (options.accountCostCandidate && (process.env.NODE_ENV !== 'test' || options.upstreamMode !== 'mock'))
        throw Error('COST_CANDIDATE_ONLY');
    if (options.accountAdmission && (process.env.NODE_ENV !== 'test' || options.upstreamMode !== 'mock'))
        throw Error('ADMISSION_NONPRODUCTION_ONLY');
    const { safety: config, store } = options;
    const budget = options.accountRequestBudget;
    if (budget && (!config || !Number.isSafeInteger(budget.maximumActive) || budget.maximumActive !== 1 || budget.reservedGlobalSlots !== 1
        || config.globalConcurrency <= budget.reservedGlobalSlots || !Number.isSafeInteger(budget.maximumRequestsPerMinute) || budget.maximumRequestsPerMinute < 1 || budget.maximumRequestsPerMinute > 12))
        throw Error('ACCOUNT_BUDGET_INVALID');
    const readLimit = options.accountReadRequestsPerMinute;
    if (readLimit !== undefined && (!config || !Number.isSafeInteger(readLimit) || readLimit < config.requestsPerMinute || readLimit > 60)) {
        throw Error('ACCOUNT_READ_LIMIT_INVALID');
    }
    const modeValid = options.upstreamMode === 'mock' || options.upstreamMode === 'live';
    const ready = () => (!options.quiescence || options.quiescence.snapshot().state === 'ACTIVE') && modeValid && (0, betaConfig_1.validSafetyConfig)(config) && store?.path === (0, path_1.resolve)(config.storePath) && store.ready() && (options.readinessCheck?.() ?? true)
        && (options.upstreamMode === 'mock' || (options.isLiveCallAuthorized === true && Boolean(options.openAiKey?.trim()) && !options.mockUpstream));
    const active = new Map();
    let globalActive = 0;
    const minuteCounts = new Map();
    const aiMinuteCounts = new Map();
    const accountReadMinuteCounts = new Map();
    const accountWriteMinuteCounts = new Map();
    let activationMinute = -1, activationCount = 0, activationActive = 0;
    let bootstrapMinute = -1, bootstrapCount = 0, bootstrapActive = 0;
    let notificationMinute = -1, notificationCount = 0;
    let accountActive = 0, accountMinute = -1, accountCount = 0;
    const accountHandler = options.accountSessions && (0, accountRoutes_1.createAccountRouteHandler)(options.accountSessions, options.accountParticipation, options.accountDeletions, options.accountReports, options.accountOperations, options.appleTokenRevoker);
    const handle = async (req, res) => {
        const requestId = 'gw_' + (0, crypto_1.randomUUID)(), started = Date.now();
        let tokenId, operation, acquired = false, acquiredAccount = false, dispatched = false, bytes = 0;
        let outcome = 'INTERNAL_ERROR';
        let accountError;
        const controller = new AbortController();
        const logPlay = (stage, details = {}) => { try {
            (options.onLog || console.log)(JSON.stringify({ event: 'play_integrity_bootstrap', requestId, stage, ...details }));
        }
        catch { /* Diagnostics cannot affect authorization. */ } };
        const send = (status, data) => {
            if (res.destroyed || res.writableEnded)
                return;
            res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close', 'X-Content-Type-Options': 'nosniff' });
            res.end(JSON.stringify(data));
        };
        res.on('finish', () => { if (!req.complete)
            req.destroy(); });
        res.on('close', () => { if (!res.writableEnded)
            controller.abort(); });
        try {
            const path = (req.url || '').split('?')[0];
            if (options.upstreamMode === 'live')
                (0, publicLiveBoundary_1.assertPublicLiveBlocked)();
            if (req.method === 'GET' && path === appUpdate_1.APP_UPDATE_POLICY_PATH) {
                send(200, options.appUpdatePolicy ?? appUpdate_1.DEFAULT_UPDATE_POLICY);
                return;
            }
            if (req.method === 'GET' && path === '/privacy-policy') {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'" });
                res.end((0, privacyPolicyPage_1.privacyPolicyPage)());
                return;
            }
            if (req.method === 'GET' && path === '/account-deletion') {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'" });
                res.end((0, accountDeletionPage_1.accountDeletionPage)());
                return;
            }
            if (req.method === 'GET' && path === '/support') {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'" });
                res.end((0, supportPage_1.supportPage)());
                return;
            }
            if (req.method === 'GET' && ['/health', '/api/v1/health'].includes(path)) {
                send(200, { status: 'healthy' });
                return;
            }
            if (req.method === 'GET' && ['/readiness', '/api/v1/readiness'].includes(path)) {
                const safe = ready();
                send(safe ? 200 : 503, { status: safe ? 'ready' : 'not_ready' });
                return;
            }
            if (req.method === 'GET' && path === '/.well-known/assetlinks.json') {
                const fingerprints = options.appLinkFingerprints || [];
                if (!fingerprints.length || fingerprints.some(f => !/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(f))) {
                    send(404, { error_code: 'NOT_FOUND' });
                    return;
                }
                send(200, [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'com.justspeak.app', sha256_cert_fingerprints: fingerprints } }]);
                return;
            }
            if (req.method === 'GET' && path === '/activate') {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
                    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'", 'X-Content-Type-Options': 'nosniff' });
                res.end('<!doctype html><html lang="ko"><meta name="viewport" content="width=device-width,initial-scale=1"><title>매일 오픽 베타 초대</title><h1>매일 오픽 베타 초대</h1><p>앱을 설치한 뒤 전달받은 초대 링크를 다시 눌러 주세요. 앱이 열리지 않으면 초대 담당자에게 알려 주세요.</p></html>');
                return;
            }
            if (path === '/api/v1/billing/rtdn') {
                if (!ready() || !options.billingNotifications)
                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                const minute = Math.floor(Date.now() / 60000);
                if (notificationMinute !== minute) {
                    notificationMinute = minute;
                    notificationCount = 0;
                }
                if (++notificationCount > 30)
                    throw new gatewayError_1.GatewayError('RATE_LIMITED');
                if (globalActive >= config.globalConcurrency)
                    throw new gatewayError_1.GatewayError('CONCURRENCY_LIMIT');
                globalActive++;
                acquired = true;
                await options.billingNotifications(req, res);
                outcome = res.statusCode < 400 ? 'success' : 'INTERNAL_ERROR';
                return;
            }
            if (path === '/api/v1/billing/apple-notifications') {
                if (!ready() || !options.appleBillingNotifications)
                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                const minute = Math.floor(Date.now() / 60000);
                if (notificationMinute !== minute) {
                    notificationMinute = minute;
                    notificationCount = 0;
                }
                if (++notificationCount > 30)
                    throw new gatewayError_1.GatewayError('RATE_LIMITED');
                if (globalActive >= config.globalConcurrency)
                    throw new gatewayError_1.GatewayError('CONCURRENCY_LIMIT');
                globalActive++;
                acquired = true;
                await options.appleBillingNotifications(req, res);
                outcome = res.statusCode < 400 ? 'success' : 'INTERNAL_ERROR';
                return;
            }
            if (req.method === 'POST' && (path === '/api/v1/play-bootstrap/challenge' || path === '/api/v1/play-bootstrap/verify')) {
                if (!ready())
                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                if (!options.playIntegrityVerifier)
                    throw new gatewayError_1.GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');
                const minute = Math.floor(Date.now() / 60000);
                if (bootstrapMinute !== minute) {
                    bootstrapMinute = minute;
                    bootstrapCount = 0;
                }
                if (++bootstrapCount > 30)
                    throw new gatewayError_1.GatewayError('RATE_LIMITED');
                if (bootstrapActive >= 3)
                    throw new gatewayError_1.GatewayError('CONCURRENCY_LIMIT');
                if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') || req.headers['content-encoding'])
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                if (req.headers['content-length'] && Number(req.headers['content-length']) > 24 * 1024)
                    throw new gatewayError_1.GatewayError('REQUEST_TOO_LARGE');
                bootstrapActive++;
                try {
                    if (req.headers.expect?.toLowerCase() === '100-continue')
                        res.writeContinue();
                    const raw = await (0, betaRequest_1.readBoundedBody)(req, 24 * 1024, config.bodyTimeoutMs);
                    let input;
                    try {
                        input = JSON.parse(raw.toString('utf8'));
                    }
                    catch {
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    }
                    if (!input || typeof input !== 'object' || Array.isArray(input))
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    if (path.endsWith('/challenge')) {
                        if (Object.keys(input).some(k => k !== 'install_id') || typeof input.install_id !== 'string')
                            throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                        const challenge = store.createPlayChallenge(input.install_id);
                        logPlay('challenge_issued', { internalFailureCode: null });
                        send(200, challenge);
                        outcome = 'success';
                        return;
                    }
                    if (Object.keys(input).some(k => !['challenge_id', 'install_id', 'nonce', 'integrity_token'].includes(k)) ||
                        !['challenge_id', 'install_id', 'nonce', 'integrity_token'].every(k => typeof input[k] === 'string'))
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    logPlay('token_received', { tokenPresent: input.integrity_token.length > 0, tokenLengthAccepted: input.integrity_token.length >= 100 && input.integrity_token.length <= 20_000 });
                    const challengeDiagnostic = store.diagnosePlayChallenge(input.challenge_id, input.install_id, input.nonce);
                    logPlay('challenge_validated', { nonceMatch: challengeDiagnostic.nonceMatch, bindingMatch: challengeDiagnostic.bindingMatch,
                        internalFailureCode: challengeDiagnostic.valid ? null : challengeDiagnostic.code });
                    if (!challengeDiagnostic.valid)
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    let verdict;
                    try {
                        verdict = await options.playIntegrityVerifier.decode(input.integrity_token);
                    }
                    catch (error) {
                        const diagnostic = error instanceof playIntegrity_1.PlayIntegrityDecodeError ? error : undefined;
                        logPlay('google_decode_failed', { googleHttpStatus: diagnostic?.httpStatus ?? null, googleErrorCode: diagnostic?.googleErrorCode ?? null,
                            internalFailureCode: diagnostic?.diagnosticCode || 'PLAY_DECODE_FAILED' });
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    }
                    logPlay('google_decode_succeeded', { internalFailureCode: null });
                    const policy = options.playIntegrityPolicy || (0, playIntegrity_1.defaultPlayIntegrityPolicy)();
                    const evaluation = (0, playIntegrity_1.evaluatePlayIntegrityVerdict)(verdict, input.nonce, policy);
                    logPlay('verdict_validated', { ...evaluation.sanitized, internalFailureCode: evaluation.valid ? null : evaluation.code });
                    if (!evaluation.valid)
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    let session;
                    try {
                        session = store.completePlayBootstrap({ challengeId: input.challenge_id, installId: input.install_id, nonce: input.nonce,
                            packageName: policy.packageName, certificateSha256: policy.certificateSha256, versionCode: Number(verdict.appIntegrity.versionCode) });
                    }
                    catch (error) {
                        logPlay('credential_issue_failed', { internalFailureCode: error instanceof gatewayError_1.GatewayError ? error.code : 'SESSION_ISSUE_FAILED' });
                        throw error;
                    }
                    logPlay('credential_issued', { internalFailureCode: null });
                    send(200, session);
                    outcome = 'success';
                    return;
                }
                finally {
                    bootstrapActive--;
                }
            }
            if (req.method === 'POST' && (path === '/api/v1/apple-bootstrap/challenge' || path === '/api/v1/apple-bootstrap/verify')) {
                if (!ready())
                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                if (!options.appleAppAttestVerifier)
                    throw new gatewayError_1.GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');
                const minute = Math.floor(Date.now() / 60000);
                if (bootstrapMinute !== minute) {
                    bootstrapMinute = minute;
                    bootstrapCount = 0;
                }
                if (++bootstrapCount > 30)
                    throw new gatewayError_1.GatewayError('RATE_LIMITED');
                if (bootstrapActive >= 3)
                    throw new gatewayError_1.GatewayError('CONCURRENCY_LIMIT');
                if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') || req.headers['content-encoding'])
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                if (req.headers['content-length'] && Number(req.headers['content-length']) > 32 * 1024)
                    throw new gatewayError_1.GatewayError('REQUEST_TOO_LARGE');
                bootstrapActive++;
                try {
                    if (req.headers.expect?.toLowerCase() === '100-continue')
                        res.writeContinue();
                    const raw = await (0, betaRequest_1.readBoundedBody)(req, 32 * 1024, config.bodyTimeoutMs);
                    let input;
                    try {
                        input = JSON.parse(raw.toString('utf8'));
                    }
                    catch {
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    }
                    if (!input || typeof input !== 'object' || Array.isArray(input))
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    if (path.endsWith('/challenge')) {
                        if (Object.keys(input).some(k => k !== 'install_id') || typeof input.install_id !== 'string')
                            throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                        const challenge = store.createAppleChallenge(input.install_id);
                        send(200, challenge);
                        outcome = 'success';
                        return;
                    }
                    if (Object.keys(input).some(k => !['challenge_id', 'install_id', 'nonce', 'key_id', 'attestation'].includes(k)) ||
                        !['challenge_id', 'install_id', 'nonce', 'key_id', 'attestation'].every(k => typeof input[k] === 'string'))
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    const challengeDiagnostic = store.diagnoseAppleChallenge(input.challenge_id, input.install_id, input.nonce);
                    if (!challengeDiagnostic.valid)
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    const verdict = options.appleAppAttestVerifier.verifyAttestation({ keyId: input.key_id, attestation: input.attestation, nonce: input.nonce });
                    if (!verdict.valid || !verdict.environment)
                        throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
                    const session = store.completeAppleBootstrap({ challengeId: input.challenge_id, installId: input.install_id, nonce: input.nonce,
                        bundleId: 'com.maeilopic.app', keyId: input.key_id, environment: verdict.environment });
                    send(200, session);
                    outcome = 'success';
                    return;
                }
                finally {
                    bootstrapActive--;
                }
            }
            const accountRecovery = path === '/api/v1/account/ai-result';
            const accountOperation = accountRecovery ? 'answer_generation' : Object.prototype.hasOwnProperty.call(routes, path) ? routes[path] : undefined;
            const accountAiRequest = accountRecovery || !!accountOperation && !!(req.headers['x-verory-account-session'] || req.headers['x-verory-firebase-token'] || req.headers['x-verory-ai-workflow']);
            if ((0, accountAdmissionRoutes_1.isAdmissionRoute)(path) || (0, accountRoutes_1.isAccountRoute)(path) || (0, accountBillingRoutes_1.isAccountCommerceRoute)(path) || accountAiRequest) {
                const handler = (0, accountAdmissionRoutes_1.isAdmissionRoute)(path) ? options.accountAdmission : accountAiRequest ? options.accountAi : (0, accountBillingRoutes_1.isAccountCommerceRoute)(path) ? options.accountBilling : accountHandler;
                if (!ready() || !handler)
                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                options.accountInstallAdmission?.(req.headers.authorization);
                tokenId = store.accountInstallProof(req.headers.authorization).tokenId;
                const minute = Math.floor(Date.now() / 60_000);
                if (budget) {
                    if (accountMinute !== minute) {
                        accountMinute = minute;
                        accountCount = 0;
                    }
                    if (accountCount >= budget.maximumRequestsPerMinute)
                        throw new gatewayError_1.GatewayError('RATE_LIMITED');
                    if (accountActive >= budget.maximumActive || globalActive >= config.globalConcurrency - budget.reservedGlobalSlots)
                        throw new gatewayError_1.GatewayError('CONCURRENCY_LIMIT');
                    accountCount++;
                }
                if (readLimit === undefined) {
                    for (const [id, value] of minuteCounts)
                        if (value.minute !== minute)
                            minuteCounts.delete(id);
                    const rate = minuteCounts.get(tokenId) || { minute, count: 0 };
                    if (rate.count >= config.requestsPerMinute)
                        throw new gatewayError_1.GatewayError('RATE_LIMITED');
                    rate.count++;
                    minuteCounts.set(tokenId, rate);
                }
                else {
                    const aiDispatchRequest = accountAiRequest && !accountRecovery;
                    const bucket = aiDispatchRequest
                        ? aiMinuteCounts
                        : ACCOUNT_READ_RATE_PATHS.has(path)
                            ? accountReadMinuteCounts
                            : accountWriteMinuteCounts;
                    const limit = !aiDispatchRequest && ACCOUNT_READ_RATE_PATHS.has(path)
                        ? readLimit
                        : config.requestsPerMinute;
                    for (const [id, value] of bucket)
                        if (value.minute !== minute)
                            bucket.delete(id);
                    const rate = bucket.get(tokenId) || { minute, count: 0 };
                    if (rate.count >= limit)
                        throw new gatewayError_1.GatewayError('RATE_LIMITED');
                    rate.count++;
                    bucket.set(tokenId, rate);
                }
                if (globalActive >= config.globalConcurrency || (active.get(tokenId) || 0) >= config.perTokenConcurrency)
                    throw new gatewayError_1.GatewayError('CONCURRENCY_LIMIT');
                globalActive++;
                active.set(tokenId, (active.get(tokenId) || 0) + 1);
                acquired = true;
                if (budget) {
                    accountActive++;
                    acquiredAccount = true;
                }
                if (accountAiRequest) {
                    operation = accountOperation;
                    await options.accountAi(req, res, { synthetic: options.upstreamMode === 'mock', assertDispatchReady: () => { if (!ready())
                            throw new gatewayError_1.GatewayError('SERVICE_NOT_READY'); },
                        reportMockAsrUsage: statistic => options.onLog?.(JSON.stringify({ event: 'account_mock_asr_usage', ...statistic })),
                        reportError: info => { accountError = info; },
                        operation: operation, safety: config, execute: async (input, signal, beforeDispatch, assertParticipation, identity) => {
                            input.requestId = requestId;
                            const admit = () => {
                                if (signal.aborted)
                                    throw new gatewayError_1.GatewayError('REQUEST_TIMEOUT');
                                beforeDispatch(() => {
                                    if (options.accountAttemptBudget && !identity)
                                        throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                                    let attemptBudget;
                                    try {
                                        attemptBudget = options.accountAttemptBudget?.(identity);
                                    }
                                    catch {
                                        throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                                    }
                                    store.reserveAccount(tokenId, operation, requestId, config, assertParticipation, attemptBudget);
                                    dispatched = true;
                                });
                            };
                            if (options.upstreamMode === 'mock') {
                                const timeout = new AbortController(), abort = () => timeout.abort();
                                signal.addEventListener('abort', abort, { once: true });
                                const timer = setTimeout(abort, operation === 'transcription' ? config.asrTimeoutMs : config.llmTimeoutMs);
                                try {
                                    admit();
                                    return await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => (options.mockUpstream || mockBetaUpstream)(operation, input, timeout.signal)),
                                        new Promise((_, reject) => timeout.signal.addEventListener('abort', () => reject(new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT')), { once: true }))]);
                                }
                                finally {
                                    clearTimeout(timer);
                                    signal.removeEventListener('abort', abort);
                                }
                            }
                            const cost = (0, costTelemetry_1.costContext)(tokenId, input.submissionId, input.costTrace, operation, operation === 'answer_generation' ? (0, crypto_1.createHash)('sha256').update(serverOpenAiAdapters_1.ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex') : null, operation === 'answer_generation' ? aiModels_1.ANSWER_PROMPT_REVISION : null);
                            const adapter = { apiKey: options.openAiKey, projectId: options.openAiProjectId, isLiveCallAuthorized: true, timeoutMs: operation === 'transcription' ? config.asrTimeoutMs : config.llmTimeoutMs,
                                signal, betaBeforeDispatch: admit, betaTelemetry: { context: cost, log: options.onLog || console.log } };
                            return operation === 'transcription' ? new serverOpenAiAdapters_1.ServerOpenAiGptTranscribeProvider(adapter).transcribe(input) : operation === 'answer_generation' ?
                                new serverOpenAiAdapters_1.ServerOpenAiTerraAnswerGenerationProvider(adapter).generateAnswer(input) : new serverOpenAiAdapters_1.ServerOpenAiLunaPracticeAnalysisProvider(adapter).analyzePractice(input);
                        } });
                }
                else
                    await handler(req, res);
                outcome = res.statusCode < 400 ? 'success' : (accountError?.errorCode ?? 'INTERNAL_ERROR');
                return;
            }
            if (req.method === 'POST' && path === '/api/v1/activate') {
                if (!ready())
                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                const minute = Math.floor(Date.now() / 60000);
                if (activationMinute !== minute) {
                    activationMinute = minute;
                    activationCount = 0;
                }
                // Global bound also works behind a proxy without trusting spoofable forwarded IPs.
                if (++activationCount > 20)
                    throw new gatewayError_1.GatewayError('RATE_LIMITED');
                if (activationActive >= 2)
                    throw new gatewayError_1.GatewayError('CONCURRENCY_LIMIT');
                if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') || req.headers['content-encoding'])
                    throw new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA');
                if (req.headers['content-length'] && Number(req.headers['content-length']) > 1024)
                    throw new gatewayError_1.GatewayError('REQUEST_TOO_LARGE');
                activationActive++;
                try {
                    if (req.headers.expect?.toLowerCase() === '100-continue')
                        res.writeContinue();
                    const raw = await (0, betaRequest_1.readBoundedBody)(req, 1024, config.bodyTimeoutMs);
                    let input;
                    try {
                        input = JSON.parse(raw.toString('utf8'));
                    }
                    catch {
                        throw new gatewayError_1.GatewayError('ACTIVATION_INVALID');
                    }
                    if (!input || Object.keys(input).some(k => !['reference', 'terms_version', 'accepted'].includes(k)) || typeof input.reference !== 'string')
                        throw new gatewayError_1.GatewayError('ACTIVATION_INVALID');
                    const session = store.redeemActivation(input.reference, input.terms_version, input.accepted);
                    send(200, session);
                    outcome = 'success';
                    return;
                }
                finally {
                    activationActive--;
                }
            }
            operation = Object.prototype.hasOwnProperty.call(routes, path) ? routes[path] : undefined;
            const access = path === '/api/v1/access' && req.method === 'GET';
            if ((options.accountCostCandidate || options.accountManagedCost) && operation)
                throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
            const betaRoute = ['/api/v1/beta/status', '/api/v1/beta/consent', '/api/v1/beta/withdraw', '/api/v1/beta/complete', '/api/v1/beta/signal', '/api/v1/beta/vote'].includes(path);
            const qualityRoute = ['/api/v1/quality/status', '/api/v1/quality/consent', '/api/v1/quality/case', '/api/v1/quality/signal', '/api/v1/quality/practice', '/api/v1/quality/case/delete'].includes(path);
            if (!access && !betaRoute && !qualityRoute && (!operation || req.method !== 'POST')) {
                send(404, { error_code: 'NOT_FOUND', request_id: requestId });
                return;
            }
            if (!ready())
                throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
            // Account data/consent cannot silently enter installation-only collection, even if a
            // direct client bypasses the transport fence. A separately scoped handler is required.
            if ((betaRoute || qualityRoute) && (req.headers['x-verory-account-session'] || req.headers['x-verory-firebase-token'] || req.headers['x-verory-ai-workflow']))
                throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
            const token = store.authenticate(req.headers.authorization, betaRoute && path === '/api/v1/beta/status');
            tokenId = token.id;
            if (access) {
                send(200, { status: 'configured', upstream_mode: options.upstreamMode });
                outcome = 'success';
                return;
            }
            const minute = Math.floor(Date.now() / 60000);
            for (const [id, value] of minuteCounts)
                if (value.minute !== minute)
                    minuteCounts.delete(id);
            const rate = minuteCounts.get(tokenId) || { minute, count: 0 };
            if (rate.count >= config.requestsPerMinute)
                throw new gatewayError_1.GatewayError('RATE_LIMITED');
            rate.count++;
            minuteCounts.set(tokenId, rate);
            if (qualityRoute) {
                store.participation.assertActive(tokenId);
                if (path === '/api/v1/quality/status' && req.method === 'GET') {
                    send(200, store.quality.status(tokenId));
                    outcome = 'success';
                    return;
                }
                if (req.method !== 'POST' || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') || req.headers['content-encoding'])
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                const raw = await (0, betaRequest_1.readBoundedBody)(req, config.maxJsonBytes, config.bodyTimeoutMs);
                bytes = raw.length;
                let data;
                try {
                    data = JSON.parse(raw.toString('utf8'));
                }
                catch {
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                }
                if (!data || typeof data !== 'object' || Array.isArray(data))
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                let result;
                if (path.endsWith('/consent'))
                    result = store.quality.consent(tokenId, data.text_allowed, data.audio_allowed);
                else if (path.endsWith('/signal'))
                    result = store.quality.saveSignal(tokenId, data);
                else if (path.endsWith('/practice'))
                    result = store.quality.savePractice(tokenId, data);
                else if (path.endsWith('/delete'))
                    result = store.quality.deleteCase(tokenId, data.submitted_answer_id);
                else
                    result = store.quality.saveCase(tokenId, data);
                send(200, result);
                outcome = 'success';
                return;
            }
            if (betaRoute) {
                if (path === '/api/v1/beta/status' && req.method === 'GET') {
                    send(200, store.participation.status(tokenId));
                    outcome = 'success';
                    return;
                }
                if (req.method !== 'POST' || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') || req.headers['content-encoding'])
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                const body = await (0, betaRequest_1.readBoundedBody)(req, 2048, config.bodyTimeoutMs);
                let data;
                try {
                    data = JSON.parse(body.toString('utf8'));
                }
                catch {
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                }
                if (!data || typeof data !== 'object' || Array.isArray(data))
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                let result = { status: 'saved' };
                if (path.endsWith('/consent'))
                    result = store.participation.accept(tokenId, data.terms_version, data.accepted);
                else if (path.endsWith('/withdraw')) {
                    if (data.confirmed !== true)
                        throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                    result = store.participation.withdraw(tokenId);
                }
                else {
                    if (!/^eval_[a-f0-9-]{36}$/.test(data.id || '') || typeof data.submission_id !== 'string' || data.submission_id.length > 128)
                        throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                    if (path.endsWith('/complete')) {
                        result = store.participation.complete(tokenId, data.id, data.submission_id);
                        (0, costTelemetry_1.logCostEvent)(options.onLog || console.log, 'beta_success_receipt', {
                            requestKey: (0, costTelemetry_1.costRequestKey)(tokenId, data.submission_id), gatewayRequestId: requestId,
                            upstreamMode: options.upstreamMode
                        });
                    }
                    else if (path.endsWith('/vote'))
                        result = store.participation.vote(tokenId, data.id, data.submission_id);
                    else
                        store.participation.signal(tokenId, data);
                }
                send(200, result);
                outcome = 'success';
                return;
            }
            store.participation.assertActive(tokenId);
            const type = req.headers['content-type'] || '', audio = operation === 'transcription';
            if (audio ? !/^multipart\/form-data(?:\s*;|$)/i.test(type) : !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(type))
                throw new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA');
            if (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity')
                throw new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA');
            const max = audio ? config.maxAudioBytes + 16384 : config.maxJsonBytes;
            if (req.headers['content-length'] && Number(req.headers['content-length']) > max)
                throw new gatewayError_1.GatewayError('REQUEST_TOO_LARGE');
            if ((active.get(tokenId) || 0) >= config.perTokenConcurrency || globalActive >= config.globalConcurrency)
                throw new gatewayError_1.GatewayError('CONCURRENCY_LIMIT');
            active.set(tokenId, (active.get(tokenId) || 0) + 1);
            globalActive++;
            acquired = true;
            if (req.headers.expect?.toLowerCase() === '100-continue')
                res.writeContinue();
            const raw = await (0, betaRequest_1.readBoundedBody)(req, max, config.bodyTimeoutMs);
            bytes = raw.length;
            const input = (0, betaRequest_1.parseBetaRequest)(operation, raw, type, config);
            input.requestId = requestId;
            const cost = (0, costTelemetry_1.costContext)(tokenId, input.submissionId, input.costTrace, operation, operation === 'answer_generation' ? (0, crypto_1.createHash)('sha256').update(serverOpenAiAdapters_1.ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex') : null, operation === 'answer_generation' ? aiModels_1.ANSWER_PROMPT_REVISION : null);
            const reused = () => (0, costTelemetry_1.logCostEvent)(options.onLog || console.log, 'beta_result_reused', {
                ...cost, gatewayRequestId: requestId, operation, upstreamMode: options.upstreamMode
            });
            store.participation.purge();
            if (operation === 'transcription') {
                const transcript = store.participation.cachedTranscript(tokenId, input.submissionId);
                if (transcript) {
                    reused();
                    send(200, { schema_version: '1.0', status: 'ready', transcript_raw: transcript,
                        provider_metadata: { provider: 'gateway_cached', model: aiModels_1.PRODUCT_AI_MODELS.transcription } });
                    outcome = 'success';
                    return;
                }
            }
            if (operation === 'answer_generation') {
                const cached = store.participation.cached(tokenId, input);
                if (cached) {
                    reused();
                    send(200, cached);
                    outcome = 'success';
                    return;
                }
            }
            store.participation.assertAllowance(tokenId, input.submissionId);
            if (controller.signal.aborted)
                throw new gatewayError_1.GatewayError('REQUEST_TIMEOUT');
            const beforeDispatch = () => { store.reserve(tokenId, operation, requestId, config); dispatched = true; };
            let output;
            const timeoutMs = audio ? config.asrTimeoutMs : config.llmTimeoutMs;
            if (options.upstreamMode === 'mock') {
                const timer = setTimeout(() => controller.abort(), timeoutMs);
                try {
                    beforeDispatch();
                    output = await Promise.race([(0, maintenanceWork_1.trackMaintenanceWork)(() => (options.mockUpstream || mockBetaUpstream)(operation, input, controller.signal)),
                        new Promise((_, reject) => controller.signal.addEventListener('abort', () => reject(new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT')), { once: true }))]);
                }
                finally {
                    clearTimeout(timer);
                }
            }
            else {
                const adapterConfig = { apiKey: options.openAiKey, projectId: options.openAiProjectId, isLiveCallAuthorized: true, timeoutMs, signal: controller.signal, betaBeforeDispatch: beforeDispatch,
                    betaTelemetry: { context: cost, log: options.onLog || console.log } };
                output = audio ? await new serverOpenAiAdapters_1.ServerOpenAiGptTranscribeProvider(adapterConfig).transcribe(input)
                    : operation === 'answer_generation' ? await new serverOpenAiAdapters_1.ServerOpenAiTerraAnswerGenerationProvider(adapterConfig).generateAnswer(input)
                        : await new serverOpenAiAdapters_1.ServerOpenAiLunaPracticeAnalysisProvider(adapterConfig).analyzePractice(input);
            }
            const validation = audio ? (0, contracts_1.validateTranscriptionOutput)(output) : operation === 'answer_generation' ? (0, contracts_1.validateAnswerGenerationOutput)(output, input) : (0, contracts_1.validatePracticeAnalysisOutput)(output, input);
            if (!validation.valid || output.status !== 'ready')
                throw new gatewayError_1.GatewayError('INVALID_UPSTREAM_OUTPUT');
            if (controller.signal.aborted)
                throw new gatewayError_1.GatewayError('REQUEST_TIMEOUT');
            if (operation === 'answer_generation')
                output = store.participation.prepare(tokenId, input, output, {
                    provider: options.upstreamMode === 'mock' ? 'gateway_mock' : aiModels_1.PRODUCT_AI_MODELS.provider, model: aiModels_1.PRODUCT_AI_MODELS.answerGeneration,
                    prompt_hash: (0, crypto_1.createHash)('sha256').update(serverOpenAiAdapters_1.ANSWER_GENERATION_SYSTEM_PROMPT).digest('hex'), prompt_revision: aiModels_1.ANSWER_PROMPT_REVISION,
                    schema_version: '1.1', latency_ms: Date.now() - started,
                    input_tokens: output.telemetry?.input_units_or_tokens, output_tokens: output.telemetry?.output_units_or_tokens,
                });
            outcome = 'success';
            send(200, output);
        }
        catch (error) {
            const safe = error instanceof gatewayError_1.GatewayError ? new gatewayError_1.GatewayError(error.code, requestId) : new gatewayError_1.GatewayError(dispatched ? 'UPSTREAM_ERROR' : 'INTERNAL_ERROR', requestId);
            outcome = safe.code;
            send(safe.status, safe.toJSON());
        }
        finally {
            if (acquiredAccount)
                accountActive--;
            if (acquired) {
                globalActive--;
                if (tokenId) {
                    const remaining = (active.get(tokenId) || 1) - 1;
                    if (remaining)
                        active.set(tokenId, remaining);
                    else
                        active.delete(tokenId);
                }
            }
            if (dispatched) {
                try {
                    store.finish(requestId, (['success', 'UPSTREAM_TIMEOUT', 'UPSTREAM_ERROR', 'INVALID_UPSTREAM_OUTPUT'].includes(outcome) ? outcome : 'INTERNAL_ERROR'));
                }
                catch { /* Never refund an uncertain dispatch. */ }
            }
            if (operation || tokenId) {
                try {
                    (options.onLog || console.log)(JSON.stringify({ requestId, operation, tokenId, outcome, latencyMs: Date.now() - started, bytes, ...(accountError ? { httpStatus: accountError.status, failureStage: accountError.stage } : {}) }));
                }
                catch { /* Logs cannot crash handling. */ }
            }
        }
    };
    // Do not release admission on response finish/close: raced provider work and
    // the handler's catch/finally can still commit after the socket has gone.
    const dispatch = (req, res) => {
        const readOnly = req.method === 'GET' && ['/health', '/readiness', '/privacy-policy', '/account-deletion', '/support', appUpdate_1.APP_UPDATE_POLICY_PATH].includes(req.url ?? '');
        if (!options.quiescence || readOnly) {
            void handle(req, res);
            return;
        }
        let writer;
        try {
            writer = options.quiescence.enter('http-request');
        }
        catch {
            res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close', 'X-Content-Type-Options': 'nosniff' });
            res.once('finish', () => { if (!req.complete)
                req.destroy(); });
            res.end(JSON.stringify({ error_code: 'SERVICE_NOT_READY' }));
            return;
        }
        void (0, maintenanceWork_1.withMaintenanceWriter)(writer, () => handle(req, res)).then(() => writer.finish(), () => { writer.finish(); res.destroy(); });
    };
    const server = http.createServer({ maxHeaderSize: 8192, headersTimeout: config?.headerTimeoutMs || 10000, requestTimeout: config?.bodyTimeoutMs || 30000, connectionsCheckingInterval: 1000 }, dispatch);
    server.on('checkContinue', dispatch);
    server.maxConnections = (config?.globalConcurrency || 3) * 4 + 8;
    server.keepAliveTimeout = 1000;
    server.on('clientError', (_error, socket) => { if (socket.writable)
        socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    else
        socket.destroy(); });
    return server;
}
