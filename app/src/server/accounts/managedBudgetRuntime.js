"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.managedBudgetConfiguration = void 0;
exports.managedBaselinePrepareDigest = managedBaselinePrepareDigest;
exports.gmailSendToken = gmailSendToken;
exports.openManagedBudgetRuntime = openManagedBudgetRuntime;
const path_1 = require("path");
const fs_1 = require("fs");
const crypto_1 = require("crypto");
const google_auth_library_1 = require("google-auth-library");
const managedAiBudget_1 = require("./managedAiBudget");
const accountInputTokenCounter_1 = require("./accountInputTokenCounter");
const verifiedFfmpegDecoder_1 = require("./verifiedFfmpegDecoder");
const budgetConnections_1 = require("../admin/budgetConnections");
const maintenanceWork_1 = require("./maintenanceWork");
var accountVerificationPreparation_1 = require("./accountVerificationPreparation");
Object.defineProperty(exports, "managedBudgetConfiguration", { enumerable: true, get: function () { return accountVerificationPreparation_1.managedBudgetConfiguration; } });
function managedBaselinePrepareDigest(value) {
    return (0, crypto_1.createHash)('sha256').update(JSON.stringify([
        'managed-provider-baseline-prepare-v1', value.version, value.requestId, value.projectId, value.ownerIdentitySha256, value.generation,
        value.expectedRevision, value.requestedAtMs, value.expiresAtMs
    ])).digest('hex');
}
const preparationDigest = (value) => (0, crypto_1.createHash)('sha256').update(JSON.stringify([
    value.version, value.receiptId, value.projectId, value.ownerIdentitySha256, value.generation, value.expectedRevision, value.utcMonth,
    value.expectedMonthlyMicros, value.minimumMonthlyMicros, value.providerObservationSha256, value.preparedAtMs, value.expiresAtMs
])).digest('hex');
function gmailSendToken(serialized) {
    try {
        if (serialized.length > 16384)
            throw Error();
        const v = JSON.parse(serialized);
        if (Object.keys(v).sort().join(',') !== 'clientId,clientSecret,refreshToken,scope' || v.scope !== 'https://www.googleapis.com/auth/gmail.send' || [v.clientId, v.clientSecret, v.refreshToken].some(s => typeof s !== 'string' || s.length < 8 || s.length > 4096 || /[\s\x00-\x1f]/.test(s)))
            throw Error();
        const client = new google_auth_library_1.OAuth2Client({ clientId: v.clientId, clientSecret: v.clientSecret });
        client.setCredentials({ refresh_token: v.refreshToken });
        return async () => { try {
            const { token } = await client.getAccessToken();
            if (!token)
                throw Error();
            return token;
        }
        catch {
            throw Error('ALERT_AUTH_UNAVAILABLE');
        } };
    }
    catch {
        throw Error('ALERT_AUTH_CONFIG_INVALID');
    }
}
/** One runtime instance owns the shared writer. Starting its scheduler never
 * authorizes external writes: owner resume must first arm this process.
 * PUBLIC remains blocked by the separate release boundary until deployment review.
 */
function openManagedBudgetRuntime(options) {
    if (!/^[a-f0-9]{64}$/.test(options.ownerIdentitySha256))
        throw Error('MANAGED_BUDGET_OWNER_REQUIRED');
    const now = options.now ?? Date.now, project = new budgetConnections_1.OpenAiProjectSpendCap({ key: options.adminKey, projectId: options.projectId, fetch: options.fetchImpl, now, capLinkedAlertId: options.config.capLinkedAlertId, timeoutMs: 15000, onDiagnostic: options.onDiagnostic });
    const counter = new accountInputTokenCounter_1.VerifiedInputTokenCounter({ credential: options.inferenceKey, projectId: options.projectId, fetchImpl: options.fetchImpl });
    const parser = (0, verifiedFfmpegDecoder_1.createVerifiedFfmpegDecoder)(options.config.ffmpeg);
    let costs = null, costsEpoch = 0;
    let prepared, preparing = false;
    const owner = options.ownerIdentitySha256, projectId = options.projectId, tariffUntilMs = options.config.tariff.validUntilMs;
    const integer = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    const unavailable = () => Error('MANAGED_BASELINE_PREPARATION_UNAVAILABLE');
    const invalidateCosts = () => { costs = null; prepared = undefined; return ++costsEpoch; };
    const immutableCosts = (value) => {
        const result = structuredClone(value);
        (0, managedAiBudget_1.managedProviderCostsDigest)(result);
        result.days.forEach(day => Object.freeze(day));
        Object.freeze(result.days);
        return Object.freeze(result);
    };
    const assertOperator = (actor, digest) => {
        if (closed || actor?.identitySha256 !== owner || typeof actor.assertCurrent !== 'function')
            throw Error('MANAGED_BASELINE_OPERATOR_REQUIRED');
        let result;
        try {
            result = actor.assertCurrent(digest);
        }
        catch {
            throw Error('MANAGED_BASELINE_OPERATOR_REQUIRED');
        }
        if (result !== undefined) {
            if (result && typeof result.then === 'function')
                void Promise.resolve(result).catch(() => { });
            throw Error('MANAGED_BASELINE_OPERATOR_REQUIRED');
        }
    };
    // Callers supplying a tracker must bind both named surfaces BEFORE opening
    // stores. This covers this constructor only, not other stores/processes.
    const openBudget = () => new managedAiBudget_1.ManagedAiBudget((0, path_1.join)(options.root, 'managed-ai-budget.sqlite'), options.root, options.config.tariff, options.config.policy, () => options.ledger.fundingSnapshot(), () => options.infrastructure.read(), now, (account, job) => options.ledger.reservationForCost(account, job) ?? options.entitlements?.reservationForCost(account, job) ?? null, { trialMonthlyBudgetKrw: options.config.trialMonthlyBudgetKrw }, accountId => options.ledger.fundingSnapshot(new Set([accountId])), () => costs, { projectId: options.projectId, ownerIdentitySha256: options.ownerIdentitySha256 }, { autoPilot: options.autoPilot, capacity: options.capacity });
    const budget = options.quiescence ? options.quiescence.runSync('managed-budget-startup', openBudget) : openBudget();
    const controller = new budgetConnections_1.ManagedBudgetController({ budget, project, ownerIdentitySha256: options.ownerIdentitySha256, onDiagnostic: options.onDiagnostic, autoPilot: options.autoPilot, alerts: new budgetConnections_1.GmailBudgetAlerts({ token: options.gmailToken, fetch: options.fetchImpl, summary: () => budget.alertSummary() }), refreshInputs: async () => {
            // Absence/failure is never converted into a zero invoice. The core decides
            // whether existing authority can be retained or a fresh receipt is required.
            const epoch = invalidateCosts();
            await options.infrastructure.refresh();
            if (!options.infrastructure.read()) {
                try {
                    options.onDiagnostic?.({ event: 'budget_sync_diagnostic', stage: 'refresh_infra_empty', infraStatus: 'unavailable' });
                }
                catch { }
                if (!options.autoPilot)
                    throw Error('INFRASTRUCTURE_UNAVAILABLE');
            }
            if (epoch !== costsEpoch)
                throw unavailable();
            let observed;
            if (options.providerCosts)
                try {
                    observed = structuredClone(await options.providerCosts());
                }
                catch { /* UNKNOWN remains null. */ }
            if (epoch !== costsEpoch)
                throw unavailable();
            if (observed)
                costs = observed;
        } });
    const dailyDigestHourKst = typeof options.dailyDigestHourKst === 'number' && Number.isSafeInteger(options.dailyDigestHourKst) && options.dailyDigestHourKst >= 0 && options.dailyDigestHourKst <= 23 ? options.dailyDigestHourKst : undefined;
    const dailyAlerts = dailyDigestHourKst !== undefined ? new budgetConnections_1.GmailBudgetAlerts({ token: options.gmailToken, fetch: options.fetchImpl }) : undefined;
    const digestPath = (0, path_1.join)(options.root, 'daily-status-mail.json'), digestTmpPath = (0, path_1.join)(options.root, 'daily-status-mail.json.tmp');
    let digestStateLoaded = false, lastDigestDate = null, lastDigestFailAtMs = null, digestInFlight = false;
    const readLastDigestDate = () => {
        try {
            const parsed = JSON.parse((0, fs_1.readFileSync)(digestPath, 'utf8'));
            return typeof parsed?.lastSentKstDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastSentKstDate) ? parsed.lastSentKstDate : null;
        }
        catch {
            return null;
        }
    };
    const writeLastDigestDate = (kstDate, atMs) => {
        try {
            (0, fs_1.writeFileSync)(digestTmpPath, JSON.stringify({ lastSentKstDate: kstDate, lastSentAtMs: atMs }), { encoding: 'utf8', mode: 0o600 });
            (0, fs_1.renameSync)(digestTmpPath, digestPath);
        }
        catch { }
    };
    const formatKstDateTime = (atMs) => {
        const kst = new Date(atMs + 9 * 60 * 60 * 1000);
        return kst.toISOString().slice(0, 10) + ' ' + kst.toISOString().slice(11, 16) + ' KST';
    };
    const buildDailyDigest = (atMs, kstDate) => {
        const snap = budget.snapshot(), summary = budget.alertSummary();
        const needsAction = snap.control.state !== 'running';
        const stateLabel = snap.control.state === 'running' ? '정상 운영 (running)' : snap.control.state === 'stopped' ? '수동 중단 (stopped)' : snap.control.state === 'held' ? `보호를 위해 대기 (held: ${snap.control.reason})` : `${snap.control.state} (${snap.control.reason})`;
        const openAiTotal = costs?.total != null ? '$' + costs.total.toFixed(6) : '확인 불가';
        const infraText = snap.infrastructure.monthlyEstimateMicros != null ? `$${(snap.infrastructure.monthlyEstimateMicros / 1e6).toFixed(2)} (${snap.infrastructure.status})` : `확인 불가 (${snap.infrastructure.status})`;
        const recentAlerts = snap.alerts.filter(a => atMs - a.occurredAtMs <= 86400000);
        const alertsText = recentAlerts.length ? recentAlerts.slice(0, 5).map(a => `- ${a.code} (${a.delivery}, ${formatKstDateTime(a.occurredAtMs)})`).join('\n') : '없음';
        const reasonGuide = {
            manual_stop: '관리자가 수동으로 AI 운영을 중단했습니다. 운영 현황에서 AI 재개를 눌러야 복구됩니다.',
            budget_exhausted: '월 예산 한도가 소진되어 AI 요청이 대기 중입니다. 예산 정책을 확인해 주세요.',
            provider_unavailable: 'OpenAI 프로젝트 한도 연결이 실패해 대기 중입니다. API 키 및 OpenAI 상태를 확인해 주세요.',
            infrastructure_stale: '서버 비용 정보가 만료되어 대기 중입니다. Render 설정을 확인해 주세요.',
            reconciliation_required: '사용량·예산 대조가 필요해 대기 중입니다. 운영 현황에서 원인을 확인한 뒤 AI 재개를 눌러 주세요.',
            not_configured: '예산 설정이 완료되지 않았습니다.',
            policy_pending: '예산 정책 변경이 아직 OpenAI 한도에 반영되지 않았습니다.',
        };
        const subject = needsAction
            ? `[매일 오픽][조치 필요] 일일 운영 현황 (${kstDate}) - ${snap.control.state === 'stopped' ? 'AI 중단' : '운영 대기'}`
            : `[매일 오픽][정기 리포트] 일일 운영 현황 (${kstDate}) - 정상`;
        const headerLines = needsAction
            ? [
                `구분: 조치 필요 (현재 AI가 ${stateLabel} 상태입니다)`,
                `원인·조치: ${reasonGuide[snap.control.reason] ?? '앱의 운영 현황에서 상태를 확인해 주세요.'}`,
            ]
            : [
                '구분: 단순 정기 리포트 (별도 조치 불필요)',
            ];
        const body = [
            ...headerLines,
            '',
            `기준 시각: ${formatKstDateTime(atMs)}`,
            `AI 운영 상태: ${stateLabel}`,
            `OpenAI 월 청구액: ${openAiTotal}`,
            `서버 월 예상: ${infraText}`,
            '',
            summary || '(예산 요약 없음)',
            '',
            '최근 24시간 알림:',
            alertsText,
            '',
            '앱의 운영 현황에서 상세 내역을 확인할 수 있습니다.',
        ].join('\n');
        return { subject, body };
    };
    const maybeSendDailyDigest = async () => {
        if (closed || !dailyAlerts || dailyDigestHourKst === undefined || digestInFlight)
            return;
        const atMs = now(), kst = new Date(atMs + 9 * 60 * 60 * 1000), kstDate = kst.toISOString().slice(0, 10), kstHour = kst.getUTCHours();
        if (kstHour < dailyDigestHourKst)
            return;
        if (!digestStateLoaded) {
            lastDigestDate = readLastDigestDate();
            digestStateLoaded = true;
        }
        if (lastDigestDate === kstDate)
            return;
        if (lastDigestFailAtMs !== null && atMs - lastDigestFailAtMs < 15 * 60 * 1000)
            return;
        digestInFlight = true;
        try {
            const digest = buildDailyDigest(atMs, kstDate);
            await dailyAlerts.sendDailyDigest({ kstDate, subject: digest.subject, body: digest.body });
            lastDigestDate = kstDate;
            lastDigestFailAtMs = null;
            writeLastDigestDate(kstDate, atMs);
            try {
                options.onDiagnostic?.({ event: 'daily_status_mail_sent', kstDate });
            }
            catch { }
        }
        catch {
            lastDigestFailAtMs = atMs;
            try {
                options.onDiagnostic?.({ event: 'daily_status_mail_failed', kstDate });
            }
            catch { }
        }
        finally {
            digestInFlight = false;
        }
    };
    const gate = { authority: budget, asrParser: parser,
        context: (accountId, jobId, operation) => { const r = options.ledger.reservationForCost(accountId, jobId) ?? options.entitlements?.reservationForCost(accountId, jobId); if (!r?.reserved)
            throw Error('COST_RESERVATION_REQUIRED'); return { accountId, jobId, operation, pool: r.pool, ...(r.origin ? { origin: r.origin } : {}) }; },
        measure: (operation, input, signal) => operation === 'answer_generation' ? counter.measure(input, signal) : undefined };
    let timer, closed = false, started = false, inFlight;
    const schedule = () => { if (!closed) {
        timer = setTimeout(tick, 60000);
        timer.unref();
    } };
    const tick = () => {
        if (closed)
            return;
        // A closed admission skips the tick; it does not downgrade to untracked work.
        if (options.quiescence && !options.quiescence.isAdmitting()) {
            schedule();
            return;
        }
        let work;
        try {
            work = options.quiescence ? (0, maintenanceWork_1.runMaintenanceAsync)(options.quiescence, 'managed-budget-sync', () => controller.sync()) : controller.sync();
        }
        catch {
            schedule();
            return;
        }
        inFlight = work.catch(() => { }).then(() => maybeSendDailyDigest()).finally(() => { inFlight = undefined; schedule(); });
    };
    /** Trusted local read/prepare only. The exact request is authorized before
     * Costs is read and after the await. One immutable observation is retained in
     * this process; the receipt is not authorization to change money or resume. */
    const prepareProviderBaseline = async (request, actor) => {
        const work = async () => {
            if (!request || typeof request !== 'object')
                throw unavailable();
            const requested = structuredClone(request), digest = managedBaselinePrepareDigest(requested);
            assertOperator(actor, digest);
            if (!requested || Object.keys(requested).sort().join(',') !== 'expectedRevision,expiresAtMs,generation,ownerIdentitySha256,projectId,requestId,requestedAtMs,version'
                || requested.version !== 1 || !/^[A-Za-z0-9_-]{16,128}$/.test(requested.requestId) || requested.projectId !== projectId || requested.ownerIdentitySha256 !== owner
                || requested.generation !== budget.generation || ![requested.expectedRevision, requested.requestedAtMs, requested.expiresAtMs].every(integer)
                || requested.expiresAtMs <= requested.requestedAtMs || requested.expiresAtMs > requested.requestedAtMs + 300000 || !options.providerCosts || preparing)
                throw unavailable();
            const checkRequest = () => {
                const at = now(), snapshot = budget.snapshot();
                if (closed || !integer(at) || at < requested.requestedAtMs || at >= requested.expiresAtMs || at >= tariffUntilMs
                    || snapshot.policy.revision !== requested.expectedRevision || snapshot.control.state === 'running')
                    throw unavailable();
                return { at, snapshot };
            };
            checkRequest();
            preparing = true;
            const epoch = invalidateCosts();
            try {
                let observation;
                try {
                    observation = immutableCosts(await options.providerCosts());
                }
                catch {
                    throw Error('MANAGED_COSTS_READER_UNAVAILABLE');
                }
                assertOperator(actor, digest);
                const { at, snapshot } = checkRequest();
                if (epoch !== costsEpoch)
                    throw unavailable();
                const utcMonth = new Date(at).toISOString().slice(0, 7), monthStart = Date.parse(utcMonth + '-01T00:00:00.000Z');
                if (observation.periodStartMs !== monthStart || observation.syncedAtMs > at || observation.periodEndMs > at || !integer(snapshot.costs.estimatedMicros))
                    throw unavailable();
                const monthEnd = Date.UTC(new Date(at).getUTCFullYear(), new Date(at).getUTCMonth() + 1, 1);
                const expiresAtMs = Math.min(at + 300000, requested.expiresAtMs, observation.syncedAtMs + 900000, observation.periodEndMs + 900000, monthEnd, tariffUntilMs);
                if (expiresAtMs <= at)
                    throw unavailable();
                const receipt = Object.freeze({ version: 1, receiptId: (0, crypto_1.randomUUID)(), projectId, ownerIdentitySha256: owner,
                    generation: budget.generation, expectedRevision: requested.expectedRevision, utcMonth, expectedMonthlyMicros: snapshot.costs.estimatedMicros,
                    minimumMonthlyMicros: Math.max(snapshot.costs.estimatedMicros, Math.ceil(observation.total * 1e6)),
                    providerObservationSha256: (0, managedAiBudget_1.managedProviderCostsDigest)(observation), preparedAtMs: at, expiresAtMs });
                costs = observation;
                prepared = { receipt, epoch };
                return receipt;
            }
            finally {
                preparing = false;
            }
        };
        return options.quiescence ? (0, maintenanceWork_1.runMaintenanceAsync)(options.quiescence, 'managed-budget-sync', work) : work();
    };
    /** Commit consumes the exact prepared observation without another Costs read.
     * New observations, another preparation, restart or expiry invalidate it. No
     * old cache is restored on failure, and no public operator route is added. */
    const reconcileProviderBaseline = async (approval, actor, preparation) => {
        const work = async () => {
            if (!approval || typeof approval !== 'object')
                throw unavailable();
            const approved = structuredClone(approval), digest = (0, managedAiBudget_1.managedBaselineApprovalDigest)(approved);
            assertOperator(actor, digest);
            const entry = prepared;
            const check = () => {
                const at = now(), snapshot = budget.snapshot(), receipt = entry?.receipt;
                if (!entry || prepared !== entry || entry.epoch !== costsEpoch || !receipt || !preparation
                    || Object.keys(preparation).sort().join(',') !== Object.keys(receipt).sort().join(',') || preparationDigest(preparation) !== preparationDigest(receipt)
                    || !integer(at) || at < receipt.preparedAtMs || at >= receipt.expiresAtMs || at >= tariffUntilMs || new Date(at).toISOString().slice(0, 7) !== receipt.utcMonth
                    || approved.projectId !== projectId || approved.ownerIdentitySha256 !== owner || approved.generation !== budget.generation
                    || approved.expectedRevision !== receipt.expectedRevision || approved.expectedMonthlyMicros !== receipt.expectedMonthlyMicros
                    || approved.utcMonth !== receipt.utcMonth || approved.providerObservationSha256 !== receipt.providerObservationSha256
                    || approved.minimumMonthlyMicros < receipt.minimumMonthlyMicros || approved.approvedAtMs < receipt.preparedAtMs || approved.expiresAtMs > receipt.expiresAtMs
                    || entry.committedApprovalSha256 && entry.committedApprovalSha256 !== digest
                    || snapshot.policy.revision !== receipt.expectedRevision + (entry.committedApprovalSha256 ? 1 : 0) || snapshot.control.state === 'running'
                    || !costs || (0, managedAiBudget_1.managedProviderCostsDigest)(costs) !== receipt.providerObservationSha256)
                    throw unavailable();
            };
            try {
                check();
                const result = budget.reconcileProviderBaseline(approved, { identitySha256: actor.identitySha256, assertCurrent: current => { assertOperator(actor, current); check(); } });
                entry.committedApprovalSha256 = digest;
                return result;
            }
            catch (error) {
                if (prepared === entry)
                    prepared = undefined;
                throw error;
            }
        };
        return options.quiescence ? (0, maintenanceWork_1.runMaintenanceAsync)(options.quiescence, 'managed-budget-sync', work) : work();
    };
    return { gate, controller, budget, prepareProviderBaseline, reconcileProviderBaseline, start() { if (started || closed)
            return; started = true; if (options.autoPilot) {
            timer = setTimeout(tick, 3000);
            timer.unref();
        }
        else
            tick(); },
        close() { if (closed)
            return; closed = true; prepared = undefined; ++costsEpoch; if (timer)
            clearTimeout(timer); controller.close(); if (inFlight)
            void inFlight.finally(() => budget.close());
        else
            budget.close(); } };
}
