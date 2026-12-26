"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRenderInfrastructureMonitor = createRenderInfrastructureMonitor;
const ORIGIN = 'https://api.render.com/v1', MAX_BODY = 64 * 1024;
const integer = (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const fail = () => { throw Error('INFRASTRUCTURE_UNAVAILABLE'); };
const safe = (n) => { if (n < 0n || n > BigInt(Number.MAX_SAFE_INTEGER))
    return fail(); return Number(n); };
const unavailable = () => ({ status: 'unavailable', monthlyEstimateMicros: null,
    serviceComputeMicros: null, databaseComputeMicros: null, storageMicros: null, diskCapacityGb: null, diskUsedGb: null,
    cpuUtilizationBps: null, errorRateBps: null, observedAtMs: null, expiresAtMs: null, alerts: ['infrastructure_unknown'] });
function createRenderInfrastructureMonitor(config) {
    const now = config.now ?? Date.now, timeoutMs = config.timeoutMs ?? 5000, maxAgeMs = config.maxAgeMs ?? 300_000;
    const serviceIds = [...config.serviceIds], postgresIds = [...(config.postgresIds ?? [])], disks = config.disks.map(d => ({ ...d }));
    const tariff = { ...config.tariff, servicePlans: { ...config.tariff.servicePlans }, postgresPlans: { ...config.tariff.postgresPlans } };
    const ids = [...serviceIds, ...postgresIds, ...disks.map(d => d.id)];
    if (typeof config.fetch !== 'function' || typeof config.token !== 'string' || !/^[\x21-\x7e]{1,4096}$/.test(config.token)
        || !ids.length || ids.length > 8 || new Set(ids).size !== ids.length
        || serviceIds.some(id => !/^srv-[a-z0-9]{16,32}$/.test(id))
        || postgresIds.some(id => !/^dpg-[a-z0-9-]{16,40}$/.test(id))
        || disks.some(d => !/^dsk-[a-z0-9]{20}$/.test(d.id) || !serviceIds.includes(d.serviceId))
        || new Set(disks.map(d => d.serviceId)).size !== disks.length
        || !integer(timeoutMs) || timeoutMs < 1 || timeoutMs > 10_000 || !integer(maxAgeMs) || maxAgeMs < 1000 || maxAgeMs > 900_000)
        fail();
    if (!integer(tariff.observedAtMs) || !integer(tariff.expiresAtMs) || tariff.expiresAtMs <= tariff.observedAtMs
        || tariff.expiresAtMs - tariff.observedAtMs > 31 * 86400_000
        || ![tariff.diskMicrosPerGbMonth, tariff.postgresDiskMicrosPerGbMonth, tariff.additionalMonthlyMicros].every(integer))
        fail();
    for (const prices of [tariff.servicePlans, tariff.postgresPlans]) {
        if (Object.keys(prices).length > 100 || Object.entries(prices).some(([plan, price]) => !/^[a-z0-9_.-]{1,64}$/.test(plan) || !integer(price)))
            fail();
    }
    const token = config.token, transport = config.fetch;
    let state = unavailable(), running = null, busy = false;
    async function get(path, signal) {
        if (signal.aborted)
            fail();
        const url = ORIGIN + path;
        const response = await transport(url, { method: 'GET', redirect: 'error', signal,
            headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
        if (response.status !== 200 || response.redirected || response.url !== url || !response.body)
            return fail();
        const announced = response.headers.get('content-length');
        if (announced !== null && (!/^\d+$/.test(announced) || Number(announced) > MAX_BODY))
            fail();
        const reader = response.body.getReader(), chunks = [];
        let length = 0;
        try {
            for (;;) {
                const item = await reader.read();
                if (signal.aborted)
                    fail();
                if (item.done)
                    break;
                length += item.value.byteLength;
                if (length > MAX_BODY)
                    fail();
                chunks.push(item.value);
            }
        }
        finally {
            await reader.cancel().catch(() => { });
            reader.releaseLock();
        }
        return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    }
    function price(table, plan) {
        if (typeof plan !== 'string' || !Object.hasOwn(table, plan) || !integer(table[plan]))
            return fail();
        return table[plan];
    }
    async function diskUsage(resource, signal, at) {
        try {
            const query = new URLSearchParams({ resource, startTime: new Date(at - maxAgeMs).toISOString(), endTime: new Date(at).toISOString(), resolutionSeconds: '60' });
            const rows = await get('/metrics/disk-usage?' + query, signal);
            if (!Array.isArray(rows) || rows.length !== 1)
                return null;
            const row = rows[0];
            if (row.unit !== 'GB' || !Array.isArray(row.labels) || row.labels.length > 16
                || !row.labels.some((l) => ['resource', 'service'].includes(l?.field) && l.value === resource)
                || !Array.isArray(row.values) || !row.values.length || row.values.length > 32)
                return null;
            const points = row.values.map((p) => ({ at: Date.parse(p?.timestamp), value: p?.value }));
            if (points.some(p => !Number.isFinite(p.at) || p.at > at || p.at < at - maxAgeMs || typeof p.value !== 'number' || !Number.isFinite(p.value) || p.value < 0))
                return null;
            points.sort((a, b) => b.at - a.at);
            return points[0];
        }
        catch {
            return null;
        }
    }
    async function collect(signal) {
        const at = now();
        if (!integer(at) || tariff.observedAtMs > at || (!config.ignoreTariffExpiry && tariff.expiresAtMs <= at))
            fail();
        const results = await Promise.allSettled([...serviceIds.map(id => get('/services/' + id, signal)),
            ...postgresIds.map(id => get('/postgres/' + id, signal)), ...disks.map(d => get('/disks/' + d.id, signal))]);
        const values = results.map(result => result.status === 'fulfilled' ? result.value : fail());
        const services = values.slice(0, serviceIds.length), databases = values.slice(serviceIds.length, serviceIds.length + postgresIds.length), volumes = values.slice(serviceIds.length + postgresIds.length);
        let serviceCost = 0n, databaseCost = 0n, storageCost = 0n, capacity = 0n;
        const counts = new Map(), attached = new Map();
        services.forEach((service, i) => {
            if (service?.id !== serviceIds[i] || !['web_service', 'private_service', 'background_worker'].includes(service.type))
                fail();
            const d = service.serviceDetails;
            if (!d || !integer(d.numInstances) || d.numInstances < 1 || d.numInstances > 100)
                fail();
            let count = d.numInstances;
            if (d.autoscaling !== undefined && d.autoscaling !== null) {
                if (typeof d.autoscaling.enabled !== 'boolean')
                    fail();
                if (d.autoscaling.enabled) {
                    if (!integer(d.autoscaling.max) || d.autoscaling.max < 1 || d.autoscaling.max > 100)
                        fail();
                    count = d.autoscaling.max;
                }
            }
            counts.set(service.id, count);
            serviceCost += BigInt(price(tariff.servicePlans, d.plan)) * BigInt(count);
            const expected = disks.find(disk => disk.serviceId === service.id);
            if (d.disk) {
                if (!expected || d.disk.id !== expected.id || !integer(d.disk.sizeGB) || d.disk.sizeGB < 1)
                    return fail();
                attached.set(expected.id, d.disk.sizeGB);
            }
            else if (expected)
                fail();
        });
        databases.forEach((database, i) => {
            // Unsupported variable topology is UNKNOWN, never a low one-instance estimate.
            if (database?.id !== postgresIds[i] || database.highAvailabilityEnabled !== false || database.diskAutoscalingEnabled !== false
                || !Array.isArray(database.readReplicas) || database.readReplicas.length || database.role !== 'primary'
                || !integer(database.diskSizeGB) || database.diskSizeGB < 1)
                fail();
            databaseCost += BigInt(price(tariff.postgresPlans, database.plan));
            capacity += BigInt(database.diskSizeGB);
            storageCost += BigInt(database.diskSizeGB) * BigInt(tariff.postgresDiskMicrosPerGbMonth);
        });
        volumes.forEach((disk, i) => {
            const expected = disks[i];
            if (disk?.id !== expected.id || disk.serviceId !== expected.serviceId
                || !integer(disk.sizeGB) || disk.sizeGB < 1 || disk.sizeGB !== attached.get(expected.id))
                fail();
            const gb = BigInt(disk.sizeGB) * BigInt(counts.get(expected.serviceId));
            capacity += gb;
            storageCost += gb * BigInt(tariff.diskMicrosPerGbMonth);
        });
        const resources = [...disks.map(d => d.serviceId), ...postgresIds];
        const used = await Promise.all(resources.map(id => diskUsage(id, signal, at)));
        const hardExpiry = config.ignoreTariffExpiry ? at + maxAgeMs : Math.min(at + maxAgeMs, tariff.expiresAtMs);
        if (signal.aborted || now() < at || now() >= hardExpiry)
            fail();
        const diskCapacityGb = safe(capacity), diskUsedGb = resources.length && used.every(v => v !== null) ? used.reduce((a, b) => a + b.value, 0) : null;
        const expiresAtMs = Math.min(hardExpiry, ...used.flatMap(value => value ? [value.at + maxAgeMs] : []));
        return { status: 'fresh', monthlyEstimateMicros: safe(serviceCost + databaseCost + storageCost + BigInt(tariff.additionalMonthlyMicros)),
            serviceComputeMicros: safe(serviceCost), databaseComputeMicros: safe(databaseCost), storageMicros: safe(storageCost),
            diskCapacityGb: resources.length ? diskCapacityGb : null, diskUsedGb: diskUsedGb !== null && diskUsedGb <= diskCapacityGb ? diskUsedGb : null,
            cpuUtilizationBps: null, errorRateBps: null, observedAtMs: at, expiresAtMs,
            alerts: diskUsedGb !== null && diskCapacityGb > 0 && diskUsedGb <= diskCapacityGb && diskUsedGb / diskCapacityGb >= 0.9 ? ['disk_90_percent'] : [] };
    }
    function snapshot() {
        const result = { ...state, alerts: [...state.alerts] };
        if (result.observedAtMs !== null && (now() < result.observedAtMs || now() >= result.expiresAtMs)) {
            result.status = 'stale';
            result.alerts = ['infrastructure_unknown'];
        }
        return result;
    }
    function read() {
        const s = snapshot();
        return s.status === 'fresh' ? { monthlyEstimateMicros: s.monthlyEstimateMicros, observedAtMs: s.observedAtMs, expiresAtMs: s.expiresAtMs,
            diskCapacityGb: s.diskCapacityGb, diskUsedGb: s.diskUsedGb,
            diskAlert: s.diskUsedGb === null ? 'unknown' : s.alerts.includes('disk_90_percent') ? 'disk_90_percent' : 'none' } : null;
    }
    function refresh() {
        if (running)
            return running;
        if (busy)
            return Promise.resolve(unavailable());
        busy = true;
        const controller = new AbortController();
        let timer;
        const work = collect(controller.signal).finally(() => { busy = false; });
        const timeout = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(Error('INFRASTRUCTURE_UNAVAILABLE')); }, timeoutMs); });
        running = Promise.race([work, timeout]).then(value => { state = value; return snapshot(); }, () => { state = unavailable(); return snapshot(); })
            .finally(() => { clearTimeout(timer); controller.abort(); running = null; });
        return running;
    }
    return Object.freeze({ refresh, read, snapshot });
}
