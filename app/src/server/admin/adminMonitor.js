"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.operationsConfiguration = exports.AdminMonitor = exports.adminIdentityHash = exports.AdminBudgetCommandError = void 0;
const crypto_1 = require("crypto");
const adminMonitor_1 = require("../../config/adminMonitor");
class AdminBudgetCommandError extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
    }
}
exports.AdminBudgetCommandError = AdminBudgetCommandError;
const adminIdentityHash = (principal) => {
    const i = principal?.account?.identity;
    return i?.provider === 'firebase' && i.issuer === 'https://securetoken.google.com/verory' && typeof i.subject === 'string' && i.subject.length > 0
        ? (0, crypto_1.createHash)('sha256').update(JSON.stringify([i.issuer, i.subject])).digest('hex') : null;
};
exports.adminIdentityHash = adminIdentityHash;
class AdminMonitor {
    store;
    costs;
    now;
    budget;
    ownerIdentitySha256;
    identities;
    constructor(identities, store, costs, now = Date.now, budget, ownerIdentitySha256) {
        this.store = store;
        this.costs = costs;
        this.now = now;
        this.budget = budget;
        this.ownerIdentitySha256 = ownerIdentitySha256;
        if (identities.length < 1 || identities.length > 4 || new Set(identities).size !== identities.length || identities.some(v => !/^[a-f0-9]{64}$/.test(v)))
            throw Error('OPERATIONS_ADMIN_CONFIG_INVALID');
        this.identities = new Set(identities);
        if (ownerIdentitySha256 !== undefined && (!/^[a-f0-9]{64}$/.test(ownerIdentitySha256) || identities.length !== 1 || identities[0] !== ownerIdentitySha256) || budget && !ownerIdentitySha256)
            throw Error('OPERATIONS_OWNER_CONFIG_INVALID');
    }
    isAdmin(principal) { const hash = (0, exports.adminIdentityHash)(principal); return hash !== null && this.identities.has(hash); }
    isOwner(principal) { return !!this.budget && !!this.ownerIdentitySha256 && (0, exports.adminIdentityHash)(principal) === this.ownerIdentitySha256; }
    async read() { const costs = await this.costs.read(); return (0, adminMonitor_1.captureAdminMonitor)({ version: 1, generatedAtMs: this.now(), ...this.store.read(), costs }); }
    async readV2(snapshot) { if (!this.budget)
        throw new AdminBudgetCommandError('OPERATIONS_UNAVAILABLE'); const [view, budget] = await Promise.all([this.read(), snapshot ?? this.budget.snapshot()]); return (0, adminMonitor_1.captureAdminMonitorV2)({ ...view, version: 2, generatedAtMs: this.now(), budget }); }
    async updatePolicy(change, actor) { if (!this.budget || actor.identitySha256 !== this.ownerIdentitySha256)
        throw new AdminBudgetCommandError('OPERATIONS_UNAVAILABLE'); actor.assertCurrent(); return (0, adminMonitor_1.captureAdminBudgetSnapshot)(await this.budget.updatePolicy(change, actor), this.now()); }
    async control(change, actor) { if (!this.budget || actor.identitySha256 !== this.ownerIdentitySha256)
        throw new AdminBudgetCommandError('OPERATIONS_UNAVAILABLE'); actor.assertCurrent(); return (0, adminMonitor_1.captureAdminBudgetSnapshot)(await this.budget.control(change, actor), this.now()); }
    async trial(change, actor) {
        if (!this.budget?.trial || actor.identitySha256 !== this.ownerIdentitySha256 || typeof actor.accountId !== 'string' || !/^[A-Za-z0-9_:-]{1,160}$/.test(actor.accountId))
            throw new AdminBudgetCommandError('OPERATIONS_UNAVAILABLE');
        actor.assertCurrent();
        return (0, adminMonitor_1.captureAdminBudgetSnapshot)(await this.budget.trial(change, actor), this.now());
    }
}
exports.AdminMonitor = AdminMonitor;
var accountVerificationPreparation_1 = require("../accounts/accountVerificationPreparation");
Object.defineProperty(exports, "operationsConfiguration", { enumerable: true, get: function () { return accountVerificationPreparation_1.operationsConfiguration; } });
