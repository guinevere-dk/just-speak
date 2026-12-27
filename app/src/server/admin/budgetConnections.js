"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ManagedBudgetController = exports.GmailBudgetAlerts = exports.DEFAULT_BUDGET_ALERT_RECIPIENTS = exports.OpenAiProjectSpendCap = void 0;
exports.parseBudgetAlertRecipients = parseBudgetAlertRecipients;
const adminMonitor_1 = require("./adminMonitor");
const maintenanceWork_1 = require("../accounts/maintenanceWork");
const codes = ['budget_80_percent', 'budget_100_percent', 'ai_stopped', 'provider_sync_failed', 'infrastructure_stale', 'policy_changed', 'reconciliation_required'];
const integer = (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const unavailable = () => new adminMonitor_1.AdminBudgetCommandError('OPERATIONS_UNAVAILABLE');
const assertLive = (signal) => { if (signal.aborted)
    throw unavailable(); };
class ProviderRequestRejected extends Error {
    meta;
    constructor(meta = { errorType: null, errorCode: null, errorParam: null }) {
        super('PROVIDER_REJECTED');
        this.meta = meta;
    }
}
class ProviderHttpStatusError extends Error {
    status;
    constructor(status) {
        super('HTTP_' + status);
        this.status = status;
    }
}
const SAFE_ERR_TOKEN = /^[A-Za-z0-9_.-]{1,64}$/;
const safeErrorToken = (value) => typeof value === 'string' && SAFE_ERR_TOKEN.test(value) ? value : null;
/** Cancellation is not proof that a remote write stopped. Keep this instance unusable
 * after a deadline/cancellation, including when an injected transport ignores abort. */
class DeadlineTransport {
    timeoutMs;
    poisoned = false;
    active = false;
    constructor(timeoutMs = 7000) {
        this.timeoutMs = timeoutMs;
    }
    fence() { this.poisoned = true; }
    async run(action, signal, onTimeout) {
        if (this.poisoned || this.active || signal?.aborted)
            throw unavailable();
        this.active = true;
        const controller = new AbortController();
        let rejectDeadline;
        const deadline = new Promise((_resolve, reject) => { rejectDeadline = reject; });
        const cancel = (timedOut = false) => { this.poisoned = true; if (timedOut)
            try {
                onTimeout?.();
            }
            catch { } controller.abort(); rejectDeadline(unavailable()); };
        const onAbort = () => cancel(false);
        const timer = setTimeout(() => cancel(true), this.timeoutMs);
        signal?.addEventListener('abort', onAbort, { once: true });
        // Keep the actual transport alive in the writer inventory after the caller's
        // timeout/cancellation. Aborting a fetch is not proof a remote write stopped.
        const work = (0, maintenanceWork_1.trackMaintenanceWork)(() => Promise.resolve().then(() => { assertLive(controller.signal); return action(controller.signal); }).finally(() => { this.active = false; }));
        try {
            return await Promise.race([work, deadline]);
        }
        catch {
            throw unavailable();
        }
        finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
        }
    }
}
/** No provider error body reaches a caller; the enclosing operation owns its deadline. */
async function boundedJson(fetcher, url, options, signal) {
    assertLive(signal);
    const response = await fetcher(url, { ...options, redirect: 'error', signal });
    assertLive(signal);
    const length = response.headers.get('content-length');
    if (response.url !== url || response.redirected || length !== null && (!/^(0|[1-9][0-9]*)$/.test(length) || !Number.isSafeInteger(Number(length)) || Number(length) > 65536)) {
        void response.body?.cancel().catch(() => { });
        throw unavailable();
    }
    if (response.status !== 200) {
        if (response.status === 400) {
            let meta = { errorType: null, errorCode: null, errorParam: null };
            try {
                const errReader = response.body?.getReader();
                if (errReader) {
                    const errChunks = [];
                    let errBytes = 0;
                    try {
                        for (;;) {
                            const part = await errReader.read();
                            assertLive(signal);
                            if (part.done)
                                break;
                            errBytes += part.value.length;
                            if (errBytes > 4096) {
                                void errReader.cancel().catch(() => { });
                                break;
                            }
                            errChunks.push(part.value);
                        }
                    }
                    finally {
                        errReader.releaseLock();
                    }
                    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(errChunks)));
                    meta = { errorType: safeErrorToken(parsed?.error?.type), errorCode: safeErrorToken(parsed?.error?.code), errorParam: safeErrorToken(parsed?.error?.param) };
                }
            }
            catch {
                void response.body?.cancel().catch(() => { });
            }
            assertLive(signal);
            throw new ProviderRequestRejected(meta);
        }
        void response.body?.cancel().catch(() => { });
        throw new ProviderHttpStatusError(response.status);
    }
    const reader = response.body?.getReader();
    if (!reader)
        throw unavailable();
    const chunks = [];
    let bytes = 0;
    try {
        for (;;) {
            const part = await reader.read();
            assertLive(signal);
            if (part.done)
                break;
            bytes += part.value.length;
            if (bytes > 65536) {
                void reader.cancel().catch(() => { });
                throw unavailable();
            }
            chunks.push(part.value);
        }
    }
    finally {
        reader.releaseLock();
    }
    assertLive(signal);
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
}
class OpenAiProjectSpendCap {
    config;
    origin = 'https://api.openai.com/v1/organization';
    timeoutMs;
    transport;
    observed = { observedAtMs: null, thresholdMicros: null, enforcement: 'unknown' };
    constructor(config) {
        this.config = config;
        if (!/^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(config.key) || !/^proj_[A-Za-z0-9_-]{1,128}$/.test(config.projectId) || typeof config.fetch !== 'function' || config.now !== undefined && typeof config.now !== 'function' || config.capLinkedAlertId !== undefined && !/^[A-Za-z0-9_-]{1,128}$/.test(config.capLinkedAlertId) || config.timeoutMs !== undefined && (!integer(config.timeoutMs) || config.timeoutMs < 1000 || config.timeoutMs > 30000) || config.onDiagnostic !== undefined && typeof config.onDiagnostic !== 'function')
            throw unavailable();
        this.timeoutMs = config.timeoutMs ?? 7000;
        this.transport = new DeadlineTransport(this.timeoutMs);
    }
    diag(stage, started, extra = {}) {
        if (!this.config.onDiagnostic)
            return;
        try {
            const now = (this.config.now ?? Date.now)();
            this.config.onDiagnostic({ event: 'budget_sync_diagnostic', stage, elapsedMs: Math.max(0, now - started), ...extra });
        }
        catch { }
    }
    resetForOwnerResume() { this.transport.fence(); this.transport = new DeadlineTransport(this.timeoutMs); }
    /** A sanitized observation is diagnostic only; it never grants spending authority. */
    observation() { return { ...this.observed }; }
    clock() { const value = (this.config.now ?? Date.now)(); if (!integer(value) || !Number.isFinite(new Date(value).getTime()))
        throw unavailable(); return value; }
    receipt(raw, kind) {
        if (!raw || raw.object !== kind + '.spend_limit' || raw.currency !== 'USD' || raw.interval !== 'month' || !integer(raw.threshold_amount) || raw.threshold_amount < 1 || !integer(raw.threshold_amount * 10000) || !['inactive', 'enforcing'].includes(raw.enforcement?.status) || kind === 'project' && raw.project_id !== undefined && raw.project_id !== this.config.projectId)
            throw unavailable();
        return { amountCents: raw.threshold_amount, enforcement: raw.enforcement.status };
    }
    /** Official GET contracts return CONFIGURED hard limits; enforcement.status is
     * the current blocking state, not whether that configuration exists:
     * https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/spend_limit/methods/retrieve
     * https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/projects/subresources/spend_limit/methods/retrieve
     * An arbitrary inactive status or POST response cannot produce this proof. */
    async configuredLimit(kind, headers, signal, callStarted = this.clock()) {
        const started = this.clock(), url = this.origin + (kind === 'project' ? '/projects/' + this.config.projectId : '') + '/spend_limit';
        let raw;
        try {
            raw = await boundedJson(this.config.fetch, url, { method: 'GET', headers }, signal);
        }
        catch (error) {
            this.diag('provider_get_' + kind + '_failed', callStarted, { httpStatus: error instanceof ProviderHttpStatusError ? error.status : error instanceof ProviderRequestRejected ? 400 : null });
            throw error;
        }
        const data = this.receipt(raw, kind), observedAtMs = this.clock();
        const utcMonth = new Date(observedAtMs).toISOString().slice(0, 7);
        if (observedAtMs < started || observedAtMs - started >= this.timeoutMs || utcMonth !== new Date(started).toISOString().slice(0, 7))
            throw unavailable();
        assertLive(signal);
        return Object.freeze({ proof: 'official-hard-limit-get', scope: kind, projectId: kind === 'project' ? this.config.projectId : null,
            currency: 'USD', interval: 'month', ...data, observedAtMs, utcMonth, currentlyBlocking: data.enforcement === 'enforcing' });
    }
    acceptConfiguration(project, organization, cents, started, requestedCeiling = cents) {
        const now = this.clock(), month = new Date(now).toISOString().slice(0, 7);
        if (now < started || now - started >= this.timeoutMs || project.proof !== 'official-hard-limit-get' || project.scope !== 'project' || project.projectId !== this.config.projectId
            || organization.proof !== 'official-hard-limit-get' || organization.scope !== 'organization' || organization.projectId !== null
            || project.utcMonth !== month || organization.utcMonth !== month || project.observedAtMs > now || organization.observedAtMs > now
            || now - project.observedAtMs >= this.timeoutMs || now - organization.observedAtMs >= this.timeoutMs || project.amountCents !== cents || requestedCeiling > organization.amountCents)
            throw unavailable();
    }
    observe(receipt) {
        const observedAtMs = this.clock();
        this.observed = { observedAtMs, thresholdMicros: receipt.amountCents * 10000, enforcement: receipt.enforcement };
    }
    /** Explicit opt-in for one existing 100%-of-cap alert. No discovery, recipient
     * changes, percentage inference, deletion, or runtime enablement is implied. */
    async synchronizeLinkedAlert(cents, current, organization, started, headers, signal, allowTargetBaseline = false, expectedCents = null) {
        const baseline = current.amountCents;
        const capUrl = this.origin + '/projects/' + this.config.projectId + '/spend_limit';
        const listUrl = this.origin + '/projects/' + this.config.projectId + '/spend_alerts?limit=100';
        const alertUrl = this.origin + '/projects/' + this.config.projectId + '/spend_alerts/' + this.config.capLinkedAlertId;
        const parseAlert = (raw) => {
            const channel = raw?.notification_channel;
            if (raw?.object !== 'project.spend_alert' || raw.id !== this.config.capLinkedAlertId || raw.currency !== 'USD' || raw.interval !== 'month'
                || !integer(raw.threshold_amount) || !integer(raw.threshold_amount * 10000) || raw.project_id !== undefined && raw.project_id !== this.config.projectId
                || !channel || typeof channel !== 'object' || Array.isArray(channel) || Object.keys(channel).some(key => !['type', 'recipients', 'subject_prefix'].includes(key))
                || channel.type !== 'email' || !Array.isArray(channel.recipients) || channel.recipients.length > 100
                || channel.recipients.some((value) => typeof value !== 'string' || value.length < 3 || value.length > 254 || /[\s\x00-\x1f\x7f]/.test(value) || !value.includes('@'))
                || channel.subject_prefix !== undefined && channel.subject_prefix !== null && (typeof channel.subject_prefix !== 'string' || channel.subject_prefix.length > 256 || /[\x00-\x1f\x7f]/.test(channel.subject_prefix)))
                throw unavailable();
            // Reconstruct only documented fields, omitting null subject_prefix so POST accepts it.
            const rebuilt = { type: 'email', recipients: [...channel.recipients] };
            if (typeof channel.subject_prefix === 'string')
                rebuilt.subject_prefix = channel.subject_prefix;
            return { amount: raw.threshold_amount, channel: rebuilt, subjectPrefixWasNull: channel.subject_prefix === null };
        };
        const list = async () => {
            let raw;
            try {
                raw = await boundedJson(this.config.fetch, listUrl, { method: 'GET', headers }, signal);
            }
            catch (error) {
                this.diag('provider_get_alerts_failed', started, { httpStatus: error instanceof ProviderHttpStatusError ? error.status : error instanceof ProviderRequestRejected ? 400 : null });
                throw error;
            }
            if (raw?.object !== 'list' || raw.has_more !== false || !Array.isArray(raw.data) || raw.data.length !== 1)
                throw unavailable();
            return parseAlert(raw.data[0]);
        };
        const original = await list();
        const baselineValid = baseline >= 1 && (original.amount === baseline || allowTargetBaseline && (cents < baseline && original.amount === cents || baseline === cents && expectedCents !== null && cents > expectedCents && original.amount === expectedCents));
        if (!baselineValid) {
            this.diag('linked_alert_baseline_mismatch', started, { targetCents: cents, observedCents: baseline, alertCents: original.amount, expectedCents, reconciling: allowTargetBaseline });
            throw unavailable();
        }
        const channelMatches = (alert) => JSON.stringify(alert.channel) === JSON.stringify(original.channel);
        const readCap = async () => { const cap = await this.configuredLimit('project', headers, signal, started); this.observe(cap); return cap; };
        const allowed = allowTargetBaseline && expectedCents !== null ? [baseline, cents, expectedCents] : [baseline, cents];
        const inspect = async () => {
            const [cap, alert] = await Promise.all([readCap(), list()]);
            if (!channelMatches(alert) || !allowed.includes(cap.amountCents) || !allowed.includes(alert.amount))
                throw unavailable();
            return { cap: cap.amountCents, alert: alert.amount, capReceipt: cap, alertReceipt: alert };
        };
        let touched = false, uncertain = false;
        const write = async (kind, amount) => {
            assertLive(signal);
            touched = true;
            uncertain = true;
            this.observed = { observedAtMs: null, thresholdMicros: null, enforcement: 'unknown' };
            try {
                const alertPayload = { threshold_amount: amount, currency: 'USD', interval: 'month', ...(kind === 'alert' ? { notification_channel: original.channel } : {}) };
                const raw = await boundedJson(this.config.fetch, kind === 'cap' ? capUrl : alertUrl, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
                    body: JSON.stringify(alertPayload) }, signal);
                if (kind === 'cap') {
                    if (this.receipt(raw, 'project').amountCents !== amount)
                        throw unavailable();
                }
                else {
                    const alert = parseAlert(raw);
                    if (alert.amount !== amount || !channelMatches(alert))
                        throw unavailable();
                }
                assertLive(signal);
                uncertain = false;
            }
            catch (error) {
                if (error instanceof ProviderRequestRejected)
                    uncertain = false;
                this.diag('provider_post_' + kind + '_failed', started, { targetCents: amount, httpStatus: error instanceof ProviderHttpStatusError ? error.status : error instanceof ProviderRequestRejected ? 400 : null, errorType: error instanceof ProviderRequestRejected ? error.meta.errorType : null, errorCode: error instanceof ProviderRequestRejected ? error.meta.errorCode : null, errorParam: error instanceof ProviderRequestRejected ? error.meta.errorParam : null, recipientCount: original.channel.recipients.length, hasSubjectPrefix: typeof original.channel.subject_prefix === 'string', subjectPrefixWasNull: original.subjectPrefixWasNull });
                throw error;
            }
        };
        const change = async (kind, amount, expected, knownBefore) => {
            const before = knownBefore ?? await inspect();
            if (before.cap !== expected.cap || before.alert !== expected.alert)
                throw unavailable();
            await write(kind, amount);
            const after = await inspect();
            if (after.cap !== (kind === 'cap' ? amount : expected.cap) || after.alert !== (kind === 'alert' ? amount : expected.alert))
                throw unavailable();
            return after;
        };
        try {
            let finalState;
            if (cents < baseline) {
                if (original.amount === cents)
                    finalState = await change('cap', cents, { cap: baseline, alert: cents }, { cap: baseline, alert: cents });
                else {
                    const mid = await change('alert', cents, { cap: baseline, alert: baseline }, { cap: baseline, alert: baseline });
                    finalState = await change('cap', cents, { cap: baseline, alert: cents }, mid);
                }
            }
            else if (cents > baseline) {
                const mid = await change('cap', cents, { cap: baseline, alert: baseline }, { cap: baseline, alert: baseline });
                finalState = await change('alert', cents, { cap: cents, alert: baseline }, mid);
            }
            else if (allowTargetBaseline && expectedCents !== null && cents > expectedCents && original.amount === expectedCents) {
                finalState = await change('alert', cents, { cap: cents, alert: expectedCents }, { cap: cents, alert: expectedCents });
            }
            const [confirmed, alert] = finalState ? [finalState.capReceipt, finalState.alertReceipt] : await Promise.all([readCap(), list()]);
            this.acceptConfiguration(confirmed, organization, cents, started);
            if (alert.amount !== cents || !channelMatches(alert))
                throw unavailable();
        }
        catch (error) {
            // Unacknowledged writes may still land. Never overwrite a concurrent change
            // or turn a current GET into proof that a late remote write cannot occur.
            if (uncertain || signal.aborted) {
                this.transport.fence();
                throw error;
            }
            if (touched)
                try {
                    let state = await inspect();
                    const order = cents < baseline ? ['cap', 'alert'] : ['alert', 'cap'];
                    for (const kind of order) {
                        if (state[kind] !== baseline) {
                            await change(kind, baseline, state);
                            state = await inspect();
                        }
                    }
                    if (state.cap !== baseline || state.alert !== baseline)
                        throw unavailable();
                }
                catch {
                    this.transport.fence();
                }
            throw error;
        }
    }
    async synchronize(thresholdMicros, signal, expectedBaselineMicros, allowTargetBaseline = false) {
        if (!integer(thresholdMicros) || thresholdMicros < 10000 || thresholdMicros % 10000 !== 0
            || expectedBaselineMicros !== undefined && expectedBaselineMicros !== null && (!integer(expectedBaselineMicros) || expectedBaselineMicros < 10000 || expectedBaselineMicros % 10000 !== 0))
            throw unavailable();
        const outerStarted = this.clock();
        return this.transport.run(async (boundedSignal) => {
            this.observed = { observedAtMs: null, thresholdMicros: null, enforcement: 'unknown' };
            const started = this.clock(), cents = thresholdMicros / 10000, headers = { Authorization: 'Bearer ' + this.config.key };
            const expectedCents = expectedBaselineMicros !== undefined && expectedBaselineMicros !== null ? expectedBaselineMicros / 10000 : null;
            const organization = await this.configuredLimit('organization', headers, boundedSignal, started);
            // This is a ceiling check, not proof of the organization's remaining balance.
            // The documented API does not define a 404 as an absent/optional cap. Any
            // organization read error remains fail-closed; no organization setting is changed.
            const url = this.origin + '/projects/' + this.config.projectId + '/spend_limit';
            const current = await this.configuredLimit('project', headers, boundedSignal, started);
            assertLive(boundedSignal);
            this.observe(current);
            // A Console/operator change is not permission to overwrite the observed value.
            // This is a comparison guard, not an atomic conditional-write API guarantee.
            if (expectedCents !== null && current.amountCents !== expectedCents && !(allowTargetBaseline && current.amountCents === cents)) {
                this.diag('baseline_mismatch', started, { targetCents: cents, observedCents: current.amountCents, expectedCents, reconciling: allowTargetBaseline });
                throw unavailable();
            }
            // Keep project diagnostics visible even when the configured organization
            // ceiling blocks a write. Neither raw status nor a POST grants authority.
            this.acceptConfiguration(current, organization, current.amountCents, started, cents);
            if (cents > organization.amountCents) {
                this.diag('org_ceiling_exceeded', started, { targetCents: cents, orgCents: organization.amountCents });
                throw unavailable();
            }
            if (this.config.capLinkedAlertId !== undefined) {
                await this.synchronizeLinkedAlert(cents, current, organization, started, headers, boundedSignal, allowTargetBaseline, expectedCents);
                return thresholdMicros;
            }
            if (current.amountCents !== cents) {
                // A valid configured baseline can be updated. Only the separate, fresh GET
                // below can publish the exact configuration; a POST cannot substitute for it.
                this.observed = { observedAtMs: null, thresholdMicros: null, enforcement: 'unknown' };
                let updatedRaw;
                try {
                    updatedRaw = await boundedJson(this.config.fetch, url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ threshold_amount: cents, currency: 'USD', interval: 'month' }) }, boundedSignal);
                }
                catch (error) {
                    this.diag('provider_post_cap_failed', started, { targetCents: cents, httpStatus: error instanceof ProviderHttpStatusError ? error.status : error instanceof ProviderRequestRejected ? 400 : null });
                    throw error;
                }
                const updated = this.receipt(updatedRaw, 'project');
                if (updated.amountCents !== cents)
                    throw unavailable();
            }
            this.observed = { observedAtMs: null, thresholdMicros: null, enforcement: 'unknown' };
            const confirmed = await this.configuredLimit('project', headers, boundedSignal, started);
            assertLive(boundedSignal);
            this.observe(confirmed);
            this.acceptConfiguration(confirmed, organization, cents, started);
            return thresholdMicros;
        }, signal, () => this.diag('provider_deadline_timeout', outerStarted, { targetCents: thresholdMicros / 10000, timeoutMs: this.timeoutMs, reconciling: allowTargetBaseline }));
    }
}
exports.OpenAiProjectSpendCap = OpenAiProjectSpendCap;
const alertMailMeta = {
    budget_80_percent: {
        tag: '[주의]',
        category: '주의 (모니터링 권장)',
        title: '월 예산 또는 일일 무료 한도 80% 도달',
        cause: '이번 달 AI 예산 또는 오늘 무료 일일 사용량(200회)이 80%를 넘었습니다.',
        impact: '현재 AI 요청은 정상 처리되지만, 100% 도달 시 요청이 제한될 수 있습니다.',
        action: '앱의 운영 현황에서 오늘 사용량과 월 예산 추이를 확인해 주세요.',
    },
    budget_100_percent: {
        tag: '[조치 필요]',
        category: '조치 필요 (한도 도달)',
        title: '월 예산 또는 일일 무료 한도 100% 도달',
        cause: '설정한 월 예산 상한 또는 오늘 무료 일일 한도에 도달했습니다.',
        impact: '무료 AI 코칭 또는 전체 AI 요청이 차단될 수 있습니다.',
        action: '필요 시 앱의 운영 현황에서 예산 정책을 상향하거나 다음 날/다음 달 초기화를 기다려 주세요.',
    },
    ai_stopped: {
        tag: '[조치 필요]',
        category: '조치 필요 (서비스 중단)',
        title: 'AI 요청 중단됨',
        cause: '관리자 수동 중단 또는 예산/보호 조건으로 AI 운영이 중단되었습니다.',
        impact: '사용자의 AI 코칭 및 채점 요청이 처리되지 않습니다.',
        action: '앱의 운영 현황에서 중단 사유를 확인한 뒤 이상이 없으면 AI 재개를 눌러 주세요.',
    },
    provider_sync_failed: {
        tag: '[조치 필요]',
        category: '조치 필요 (외부 연동 오류)',
        title: 'OpenAI 예산 한도 동기화 실패',
        cause: 'OpenAI Project Spend Limit API 조회 또는 한도 반영 요청이 실패했습니다.',
        impact: 'OpenAI 적용 한도가 최신 정책과 다를 수 있습니다.',
        action: 'OpenAI Admin API 키와 프로젝트 한도 설정 상태를 확인하고 운영 현황에서 새로고침해 주세요.',
    },
    infrastructure_stale: {
        tag: '[조치 필요]',
        category: '조치 필요 (서버 비용 갱신)',
        title: '서버 비용 정보 만료 또는 조회 실패',
        cause: 'Render 서버 비용 추정치(VERORY_MANAGED_INFRASTRUCTURE_JSON)가 만료되었거나 Render API 조회에 실패했습니다.',
        impact: '운영 현황의 서버 월 예상이 "확인 불가"로 표시됩니다.',
        action: 'Render 읽기 전용 토큰(RENDER_READONLY_API_TOKEN)과 서버 비용 설정 상태를 확인해 주세요.',
    },
    policy_changed: {
        tag: '[안내]',
        category: '단순 안내 (변경 기록)',
        title: '예산 정책 변경됨',
        cause: '관리자가 무료/전체 월 예산 또는 안전 버퍼 정책을 변경했습니다.',
        impact: '변경된 한도가 OpenAI 프로젝트 한도에 반영됩니다.',
        action: '본인이 직접 변경한 내역이라면 별도 조치가 필요하지 않습니다.',
    },
    reconciliation_required: {
        tag: '[조치 필요]',
        category: '조치 필요 (운영 대기 가능)',
        title: '사용량·예산 대조 필요',
        cause: '요금 단가표 기간 만료, 미정산 AI 요청 존재, 또는 서버 재시작으로 사용량과 예산 대조가 필요합니다.',
        impact: '보호를 위해 AI 운영이 "보호를 위해 대기" 상태로 전환될 수 있습니다.',
        action: '앱의 운영 현황에서 AI 상태를 확인하고, 대기 중이면 원인 해결 후 AI 재개를 눌러 주세요.',
    },
};
const formatKst = (atMs) => {
    const kst = new Date(atMs + 9 * 60 * 60 * 1000);
    return kst.toISOString().slice(0, 10) + ' ' + kst.toISOString().slice(11, 16) + ' KST';
};
exports.DEFAULT_BUDGET_ALERT_RECIPIENTS = ['support.dksoft@gmail.com', 'dongkwon81@gmail.com'];
function parseBudgetAlertRecipients(raw = process.env.VERORY_BUDGET_ALERT_TO) {
    if (typeof raw !== 'string' || !raw.trim())
        return [...exports.DEFAULT_BUDGET_ALERT_RECIPIENTS];
    const out = [], seen = new Set();
    for (const part of raw.split(',')) {
        const v = part.trim();
        if (!v || v.length < 3 || v.length > 254 || /[\s\x00-\x1f\x7f]/.test(v) || !v.includes('@'))
            continue;
        const key = v.toLowerCase();
        if (seen.has(key))
            continue;
        seen.add(key);
        out.push(v);
    }
    return out.length ? out : [...exports.DEFAULT_BUDGET_ALERT_RECIPIENTS];
}
class GmailBudgetAlerts {
    config;
    transport = new DeadlineTransport();
    recipients;
    constructor(config) {
        this.config = config;
        if (typeof config.token !== 'function' || typeof config.fetch !== 'function')
            throw unavailable();
        this.recipients = config.recipients?.length ? [...config.recipients] : parseBudgetAlertRecipients();
    }
    async send(alert, signal) {
        if (!/^[a-f0-9]{64}$/.test(alert.id) || !codes.includes(alert.code) || !integer(alert.at_ms) || signal?.aborted)
            throw unavailable();
        return this.transport.run(async (boundedSignal) => {
            let token;
            try {
                token = await this.config.token();
            }
            catch {
                throw unavailable();
            }
            assertLive(boundedSignal);
            if (typeof token !== 'string' || token.length < 8 || token.length > 16384 || /[\s\x00-\x1f\x7f]/.test(token))
                throw unavailable();
            const meta = alertMailMeta[alert.code];
            const extra = this.config.summary ? this.config.summary() : '';
            const subject = Buffer.from(`[매일 오픽]${meta.tag} ${meta.title}`).toString('base64');
            const lines = [
                `구분: ${meta.category}`,
                `문제: ${meta.title}`,
                `원인: ${meta.cause}`,
                `영향: ${meta.impact}`,
                `필요 조치: ${meta.action}`,
                `발생 시각: ${formatKst(alert.at_ms)}`,
                ...(extra ? ['', extra] : []),
            ];
            const body = Buffer.from(lines.join('\n')).toString('base64');
            const mime = ['To: ' + this.recipients.join(', '), 'Subject: =?UTF-8?B?' + subject + '?=', 'Message-ID: <budget-' + alert.id + '@dksoft.invalid>', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body].join('\r\n');
            const result = await boundedJson(this.config.fetch, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: Buffer.from(mime).toString('base64url') }) }, boundedSignal);
            if (!result || typeof result.id !== 'string' || !result.id || result.id.length > 256)
                throw unavailable();
        }, signal);
    }
    async sendDailyDigest(digest, signal) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(digest.kstDate) || !digest.subject || digest.subject.length > 256 || !digest.body || digest.body.length > 16384 || signal?.aborted)
            throw unavailable();
        return this.transport.run(async (boundedSignal) => {
            let token;
            try {
                token = await this.config.token();
            }
            catch {
                throw unavailable();
            }
            assertLive(boundedSignal);
            if (typeof token !== 'string' || token.length < 8 || token.length > 16384 || /[\s\x00-\x1f\x7f]/.test(token))
                throw unavailable();
            const subject = Buffer.from(digest.subject).toString('base64');
            const body = Buffer.from(digest.body).toString('base64');
            const mime = ['To: ' + this.recipients.join(', '), 'Subject: =?UTF-8?B?' + subject + '?=', 'Message-ID: <daily-status-' + digest.kstDate + '@dksoft.invalid>', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body].join('\r\n');
            const result = await boundedJson(this.config.fetch, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: Buffer.from(mime).toString('base64url') }) }, boundedSignal);
            if (!result || typeof result.id !== 'string' || !result.id || result.id.length > 256)
                throw unavailable();
        }, signal);
    }
}
exports.GmailBudgetAlerts = GmailBudgetAlerts;
/** Runtime schedules sync explicitly. Construction and snapshots never invoke a provider. */
class ManagedBudgetController {
    config;
    lane = Promise.resolve();
    closed = false;
    armed = false;
    activeSync;
    abort = new AbortController();
    constructor(config) {
        this.config = config;
        if (config.ownerIdentitySha256 !== undefined && !/^[a-f0-9]{64}$/.test(config.ownerIdentitySha256))
            throw unavailable();
        if (config.autoPilot) {
            try {
                this.armed = config.budget.snapshot().control.reason !== 'manual_stop';
            }
            catch {
                this.armed = false;
            }
        }
    }
    snapshot() { if (this.closed)
        throw unavailable(); const snapshot = this.config.budget.snapshot(); return this.config.project.observation ? { ...snapshot, provider: this.config.project.observation() } : snapshot; }
    assert(actor) { if (this.closed || this.abort.signal.aborted || actor?.signal.aborted || actor && this.config.ownerIdentitySha256 !== undefined && actor.identitySha256 !== this.config.ownerIdentitySha256)
        throw unavailable(); actor?.assertCurrent(); }
    enqueue(action) { const work = (0, maintenanceWork_1.trackMaintenanceWork)(() => this.lane.then(action)); this.lane = work.catch(() => { }); return work; }
    async deliver(actor) {
        if (!this.config.alerts)
            return;
        let pending;
        try {
            this.assert(actor);
            pending = this.config.budget.pendingAlerts();
        }
        catch {
            return;
        }
        for (const alert of pending) {
            // Mail is secondary to an already durable budget transition. An expired
            // command must not dispatch another message or undo that transition.
            try {
                this.assert(actor);
            }
            catch {
                return;
            }
            const linked = new AbortController();
            let rejectCancelled;
            const cancelled = new Promise((_resolve, reject) => { rejectCancelled = reject; });
            const stop = () => { linked.abort(); rejectCancelled(unavailable()); };
            this.abort.signal.addEventListener('abort', stop, { once: true });
            actor?.signal.addEventListener('abort', stop, { once: true });
            let sent = false;
            try {
                await Promise.race([this.config.alerts.send(alert, linked.signal), cancelled]);
                sent = !linked.signal.aborted;
            }
            catch { /* One bounded attempt; no automatic retry. */ }
            finally {
                this.abort.signal.removeEventListener('abort', stop);
                actor?.signal.removeEventListener('abort', stop);
            }
            try {
                this.config.budget.finishAlert(alert.id, sent);
            }
            catch {
                return;
            }
        }
    }
    /** A scheduled tick cannot arm automation, write a cap, or send mail after
     * construction/restart. Only successful, owner-authorized resume can arm it. */
    sync(actor) {
        return this.enqueue(async () => {
            this.assert(actor);
            if (this.config.autoPilot) {
                try {
                    this.config.budget.checkCapacityAlerts?.();
                }
                catch { }
            }
            if (!actor && !this.armed)
                return;
            if (!actor) {
                const snap = this.config.budget.snapshot();
                if ((snap.usage.free.reserved ?? 0) > 0 || (snap.usage.paid.reserved ?? 0) > 0 || (snap.costs.reservedMicros ?? 0) > 0)
                    return;
            }
            await this.synchronize(actor);
        });
    }
    async synchronize(actor, afterReceipt, allowTargetBaseline = false) {
        this.assert(actor);
        let plan, refreshing = true, begun = false, remoteConfirmed = false;
        let stage = 'refresh_inputs';
        const started = Date.now();
        const linked = new AbortController(), stop = () => linked.abort();
        this.activeSync = linked;
        this.abort.signal.addEventListener('abort', stop, { once: true });
        actor?.signal.addEventListener('abort', stop, { once: true });
        const current = () => { this.assert(actor); assertLive(linked.signal); };
        try {
            await this.config.refreshInputs();
            refreshing = false;
            current();
            stage = 'plan';
            plan = this.config.budget.plan();
            stage = 'begin_sync';
            this.config.budget.beginProviderSync(plan);
            begun = true;
            stage = 'provider_sync';
            const synchronize = this.config.project.synchronize;
            const actual = allowTargetBaseline
                ? await synchronize.call(this.config.project, plan.thresholdMicros, linked.signal, plan.appliedThresholdMicros, true)
                : await this.config.project.synchronize(plan.thresholdMicros, linked.signal, plan.appliedThresholdMicros);
            if (actual === plan.thresholdMicros)
                remoteConfirmed = true;
            stage = 'apply_receipt';
            current();
            this.config.budget.applyProjectReceipt(plan, actual, current);
            afterReceipt?.();
            stage = 'deliver_alert';
        }
        catch {
            try {
                this.config.onDiagnostic?.({ event: 'budget_sync_diagnostic', stage, elapsedMs: Math.max(0, Date.now() - started), reconciling: allowTargetBaseline, actorPresent: !!actor, begun, remoteConfirmed, targetCents: plan ? plan.thresholdMicros / 10000 : null, appliedCents: plan?.appliedThresholdMicros != null ? plan.appliedThresholdMicros / 10000 : null });
            }
            catch { }
            if (!actor && begun && plan && remoteConfirmed && plan.appliedThresholdMicros !== null && plan.thresholdMicros === plan.appliedThresholdMicros && typeof this.config.budget.abortReadOnlySync === 'function') {
                try {
                    this.config.budget.abortReadOnlySync(plan);
                    return;
                }
                catch { }
            }
            if (!this.config.autoPilot)
                this.armed = false;
            try {
                if (begun && plan)
                    this.config.budget.failProviderSync(plan);
                else if (refreshing)
                    this.config.budget.diagnose('infrastructure_stale');
                else
                    this.config.budget.failProvider(plan?.revision);
            }
            finally {
                if (actor || this.config.autoPilot)
                    await this.deliver(actor);
            }
            throw unavailable();
        }
        finally {
            if (this.activeSync === linked)
                this.activeSync = undefined;
            this.abort.signal.removeEventListener('abort', stop);
            actor?.signal.removeEventListener('abort', stop);
        }
        await this.deliver(actor);
    }
    command(work, revision) { try {
        work();
    }
    catch {
        let current;
        try {
            current = this.config.budget.snapshot().policy.revision;
        }
        catch { }
        throw new adminMonitor_1.AdminBudgetCommandError(current !== undefined && current !== revision ? 'OPERATIONS_CONFLICT' : 'OPERATIONS_UNAVAILABLE');
    } }
    applied(change, payload) {
        let applied = false;
        this.command(() => { applied = this.config.budget.changeApplied(change.changeId, payload); }, change.expectedRevision);
        return applied;
    }
    async updatePolicy(change, actor) {
        return this.enqueue(async () => {
            this.assert(actor);
            if (this.applied(change, [change.freeMonthlyBudgetKrw, change.safetyBufferBps, change.totalMonthlyBudgetKrw]))
                return this.snapshot();
            this.command(() => this.config.budget.setPolicy(change.changeId, change.expectedRevision, change.freeMonthlyBudgetKrw, change.safetyBufferBps, () => this.assert(actor), change.totalMonthlyBudgetKrw), change.expectedRevision);
            this.armed = false;
            await this.synchronize(actor);
            this.assert(actor);
            return this.snapshot();
        });
    }
    async control(change, actor) {
        this.assert(actor);
        if (change.action === 'stop') {
            if (this.applied(change, [false]))
                return this.snapshot();
            // Emergency stop precedes a possibly slow provider call. The revision check
            // and abort prevent that older call from publishing or resuming afterwards.
            this.command(() => this.config.budget.setRunning(change.changeId, change.expectedRevision, false, () => this.assert(actor)), change.expectedRevision);
            this.armed = false;
            this.activeSync?.abort();
            return this.snapshot();
        }
        return this.enqueue(async () => {
            this.assert(actor);
            if (this.applied(change, [true]))
                return this.snapshot();
            const currentSnapshot = this.config.budget.snapshot();
            if (currentSnapshot.policy.revision !== change.expectedRevision)
                throw new adminMonitor_1.AdminBudgetCommandError('OPERATIONS_CONFLICT');
            const reconciling = currentSnapshot.automation?.syncState === 'uncertain';
            if (reconciling) {
                this.command(() => this.config.budget.clearUncertainSyncForOwner?.(change.expectedRevision, () => this.assert(actor)), change.expectedRevision);
                this.config.project.resetForOwnerResume?.();
            }
            await this.synchronize(actor, undefined, reconciling);
            this.assert(actor);
            this.command(() => this.config.budget.setRunning(change.changeId, change.expectedRevision, true, () => this.assert(actor)), change.expectedRevision);
            this.armed = true;
            return this.snapshot();
        });
    }
    async trial(change, actor) {
        return this.enqueue(async () => {
            this.assert(actor);
            if (typeof actor.accountId !== 'string' || !/^[A-Za-z0-9_:-]{1,160}$/.test(actor.accountId))
                throw unavailable();
            if (this.applied(change, [change.action, change.action === 'start' ? change.budgetKrw : null, change.action === 'start' ? change.durationMinutes : null, actor.accountId]))
                return this.snapshot();
            const wasArmed = this.armed;
            this.command(() => this.config.budget.setTrial(change, actor.accountId, () => this.assert(actor)), change.expectedRevision);
            this.armed = false;
            await this.synchronize(actor, () => { this.armed = wasArmed && this.snapshot().control.state === 'running'; });
            this.assert(actor);
            return this.snapshot();
        });
    }
    close() { this.closed = true; this.armed = false; this.activeSync?.abort(); this.abort.abort(); }
}
exports.ManagedBudgetController = ManagedBudgetController;
