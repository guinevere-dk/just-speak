"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminMonitor = void 0;
exports.operationsConfiguration = operationsConfiguration;
const crypto_1 = require("crypto");
const adminMonitor_1 = require("../../config/adminMonitor");
class AdminMonitor {
    store;
    costs;
    now;
    identities;
    constructor(identities, store, costs, now = Date.now) {
        this.store = store;
        this.costs = costs;
        this.now = now;
        if (identities.length < 1 || identities.length > 4 || new Set(identities).size !== identities.length || identities.some(v => !/^[a-f0-9]{64}$/.test(v)))
            throw Error('OPERATIONS_ADMIN_CONFIG_INVALID');
        this.identities = new Set(identities);
    }
    isAdmin(principal) { const i = principal.account.identity; return i.provider === 'firebase' && i.issuer === 'https://securetoken.google.com/verory' && this.identities.has((0, crypto_1.createHash)('sha256').update(JSON.stringify([i.issuer, i.subject])).digest('hex')); }
    async read() { const costs = await this.costs.read(); return (0, adminMonitor_1.captureAdminMonitor)({ version: 1, generatedAtMs: this.now(), ...this.store.read(), costs }); }
}
exports.AdminMonitor = AdminMonitor;
function operationsConfiguration(env) {
    if (env.VERORY_OPERATIONS_ENABLED === undefined || env.VERORY_OPERATIONS_ENABLED === '0')
        return null;
    if (env.VERORY_OPERATIONS_ENABLED !== '1')
        throw Error('OPERATIONS_CONFIG_INVALID');
    let identities;
    try {
        identities = JSON.parse(env.VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON ?? '[]');
    }
    catch {
        throw Error('OPERATIONS_CONFIG_INVALID');
    }
    if (!Array.isArray(identities) || identities.length < 1 || identities.length > 4 || new Set(identities).size !== identities.length || identities.some(v => typeof v !== 'string' || !/^[a-f0-9]{64}$/.test(v)))
        throw Error('OPERATIONS_CONFIG_INVALID');
    const key = env.OPENAI_COSTS_ADMIN_KEY, projectId = env.OPENAI_COSTS_PROJECT_ID;
    if (!!key !== !!projectId || key && (!/^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(key) || !/^proj_[A-Za-z0-9_-]{1,128}$/.test(projectId)))
        throw Error('OPERATIONS_CONFIG_INVALID');
    return { identities: identities, costs: key ? { key, projectId: projectId } : null };
}
