"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenAiCosts = void 0;
exports.utcMonthStart = utcMonthStart;
const adminMonitor_1 = require("../../config/adminMonitor");
const maintenanceWork_1 = require("../accounts/maintenanceWork");
const DAY = 86400000;
function utcMonthStart(now) { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }
/** Billing read only. Fixed vendor origin, explicit project, no model calls, no raw error/body logs. */
class OpenAiCosts {
    config;
    now;
    pending = null;
    cached = null;
    attemptedAt = null;
    constructor(config, now = Date.now) {
        this.config = config;
        this.now = now;
        if (config && (!/^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(config.key) || !/^proj_[A-Za-z0-9_-]{1,128}$/.test(config.projectId)))
            throw Error('OPERATIONS_COST_CONFIG_INVALID');
    }
    async read() {
        const now = (this.config?.now ?? this.now)(), start = utcMonthStart(now), empty = (status) => ({ status, currency: 'usd', periodStartMs: start, periodEndMs: now, syncedAtMs: null, total: null, days: [] });
        if (!this.config)
            return empty('unconfigured');
        if (now - start < 1000)
            return empty('unavailable');
        if (this.pending)
            return this.pending;
        if (!this.cached) {
            try {
                const loaded = this.config.load?.();
                if (loaded) {
                    const checked = (0, adminMonitor_1.captureAdminMonitor)({ version: 1, generatedAtMs: now, collectionStartedAtMs: now, operationsUpdatedAtMs: null, operationsDegraded: false, days: [], costs: loaded }).costs;
                    const sum = checked.days.reduce((n, d) => n + Math.round(d.amount * 1e9), 0);
                    if (checked.periodStartMs !== start || checked.total === null || checked.syncedAtMs === null || checked.periodEndMs > checked.syncedAtMs
                        || !Number.isSafeInteger(sum) || sum !== Math.round(checked.total * 1e9) || checked.days.some(d => Date.parse(d.dateUtc + 'T00:00:00Z') < start || Date.parse(d.dateUtc + 'T00:00:00Z') > now))
                        throw Error('COSTS_CACHE_INVALID');
                    // A disk cache is diagnostic data. A new process must obtain a live read
                    // before that observation can authorize an automatic cap reduction.
                    this.cached = { ...checked, status: 'stale' };
                }
            }
            catch {
                this.cached = null; /* Corrupt cache is not a zero balance. */
            }
        }
        if (this.cached && (this.cached.periodStartMs !== start || this.cached.syncedAtMs === null || this.cached.syncedAtMs > now))
            this.cached = null;
        if (this.cached?.status === 'available' && now - this.cached.syncedAtMs < 15 * 60000)
            return { ...this.cached, days: this.cached.days.map(d => ({ ...d })) };
        if (this.attemptedAt !== null && now >= this.attemptedAt && now - this.attemptedAt < 60000)
            return this.cached ? { ...this.cached, status: 'stale', days: this.cached.days.map(d => ({ ...d })) } : empty('unavailable');
        this.attemptedAt = now;
        const controller = new AbortController();
        const fallback = () => this.cached ? { ...this.cached, status: 'stale', days: this.cached.days.map(d => ({ ...d })) } : empty('unavailable');
        const live = () => { if (controller.signal.aborted)
            throw Error('COSTS_DEADLINE'); };
        let timer;
        const timeout = new Promise(resolve => { timer = setTimeout(() => { controller.abort(); resolve(fallback()); }, 7000); });
        // The deadline only bounds the reader response. Track the underlying fetch,
        // body consumption and possible cache save until they actually settle.
        const work = (0, maintenanceWork_1.trackMaintenanceWork)(async () => {
            try {
                const fetcher = this.config.fetch ?? fetch, totals = new Map(), cursors = new Set();
                let page;
                for (let index = 0; index < 4; index++) {
                    const url = new URL('https://api.openai.com/v1/organization/costs');
                    url.searchParams.set('start_time', String(start / 1000));
                    url.searchParams.set('end_time', String(Math.floor(now / 1000)));
                    url.searchParams.set('bucket_width', '1d');
                    url.searchParams.set('limit', '31');
                    url.searchParams.append('project_ids', this.config.projectId);
                    url.searchParams.append('group_by', 'project_id');
                    url.searchParams.append('group_by', 'line_item');
                    if (page)
                        url.searchParams.set('page', page);
                    const response = await fetcher(url.toString(), { method: 'GET', headers: { Authorization: 'Bearer ' + this.config.key }, signal: controller.signal, redirect: 'error' });
                    live();
                    const length = response.headers.get('content-length');
                    if (response.status !== 200 || response.redirected || response.url !== url.toString()
                        || !/^application\/json(?:\s*;.*)?$/i.test(response.headers.get('content-type') ?? '')
                        || length !== null && (!/^(?:0|[1-9][0-9]*)$/.test(length) || !Number.isSafeInteger(Number(length)) || Number(length) > 1048576))
                        throw Error('COSTS_UNAVAILABLE');
                    const reader = response.body?.getReader();
                    if (!reader)
                        throw Error('COSTS_UNAVAILABLE');
                    const chunks = [];
                    let size = 0;
                    try {
                        for (;;) {
                            const part = await reader.read();
                            live();
                            if (part.done)
                                break;
                            size += part.value.length;
                            if (size > 1048576) {
                                void reader.cancel().catch(() => { });
                                throw Error('COSTS_UNAVAILABLE');
                            }
                            chunks.push(part.value);
                        }
                    }
                    finally {
                        reader.releaseLock();
                    }
                    if (length !== null && size !== Number(length))
                        throw Error('COSTS_UNAVAILABLE');
                    const raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
                    if (raw?.object !== 'page' || !Array.isArray(raw.data) || raw.data.length > 31 || typeof raw.has_more !== 'boolean')
                        throw Error('COSTS_UNAVAILABLE');
                    for (const bucket of raw.data) {
                        if (bucket?.object !== 'bucket' || !Number.isSafeInteger(bucket.start_time) || bucket.start_time * 1000 < start || bucket.start_time * 1000 > now || bucket.start_time * 1000 % DAY !== 0 || !Number.isSafeInteger(bucket.end_time) || bucket.end_time <= bucket.start_time || bucket.end_time > bucket.start_time + 86400 || !Array.isArray(bucket.results) || bucket.results.length > 1000)
                            throw Error('COSTS_UNAVAILABLE');
                        const date = new Date(bucket.start_time * 1000).toISOString().slice(0, 10);
                        let nano = 0;
                        if (totals.has(date))
                            throw Error('COSTS_UNAVAILABLE');
                        for (const row of bucket.results) {
                            const amount = row?.amount;
                            if (row?.object !== 'organization.costs.result' || row.project_id !== this.config.projectId || amount?.currency !== 'usd' || typeof amount.value !== 'number' || !Number.isFinite(amount.value) || Math.abs(amount.value) > 1e6)
                                throw Error('COSTS_UNAVAILABLE');
                            nano += Math.round(amount.value * 1e9);
                            if (!Number.isSafeInteger(nano))
                                throw Error('COSTS_UNAVAILABLE');
                        }
                        totals.set(date, nano);
                    }
                    if (!raw.has_more) {
                        const days = [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([dateUtc, nano]) => ({ dateUtc, amount: nano / 1e9 }));
                        const nano = [...totals.values()].reduce((a, b) => a + b, 0);
                        if (!Number.isSafeInteger(nano) || Math.abs(nano) > 1e15)
                            throw Error('COSTS_UNAVAILABLE');
                        const result = { status: 'available', currency: 'usd', periodStartMs: start, periodEndMs: Math.max(start + 1, now), syncedAtMs: now, total: nano / 1e9, days };
                        live();
                        this.config.save?.(result);
                        live();
                        this.cached = result;
                        return { ...result, days: days.map(d => ({ ...d })) };
                    }
                    if (typeof raw.next_page !== 'string' || !raw.next_page || raw.next_page.length > 512 || cursors.has(raw.next_page))
                        throw Error('COSTS_UNAVAILABLE');
                    page = raw.next_page;
                    cursors.add(raw.next_page);
                }
                throw Error('COSTS_UNAVAILABLE');
            }
            catch {
                return fallback();
            }
        });
        const bounded = Promise.race([work, timeout]);
        this.pending = bounded;
        try {
            return await bounded;
        }
        finally {
            clearTimeout(timer);
            if (this.pending === bounded)
                this.pending = null;
        }
    }
}
exports.OpenAiCosts = OpenAiCosts;
