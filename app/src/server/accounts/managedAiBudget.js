"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ManagedAiBudget = exports.ManagedBudgetMigrationRequiredError = exports.krwToMicros = void 0;
exports.managedBaselineApprovalDigest = managedBaselineApprovalDigest;
exports.managedProviderCostsDigest = managedProviderCostsDigest;
exports.validateManagedPolicy = validateManagedPolicy;
const accountVerificationPreparation_1 = require("./accountVerificationPreparation");
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const kstFreeAllowancePolicy_1 = require("../../commerce/billing/kstFreeAllowancePolicy");
const aiModels_1 = require("../../config/aiModels");
const adminMonitor_1 = require("../../config/adminMonitor");
const accountCostAuthority_1 = require("./accountCostAuthority");
const accountInputTokenCounter_1 = require("./accountInputTokenCounter");
const accountAsrEvidence_1 = require("./accountAsrEvidence");
const FUNDING_FIELDS = ['paidRealAvailable', 'paidRealReserved', 'paidTestAvailable', 'paidTestReserved', 'paidUnknownAvailable', 'paidUnknownReserved'];
const hasFunding = (l) => FUNDING_FIELDS.some(key => Object.hasOwn(l, key));
const SHA = /^[a-f0-9]{64}$/, integer = (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const boundedId = (v) => typeof v === 'string' && /^[A-Za-z0-9_:-]{1,160}$/.test(v);
const hash = (v) => (0, crypto_1.createHash)('sha256').update(JSON.stringify(v)).digest('hex');
const BASELINE_PROJECT_ID = 'managed-provider-project-binding-v1';
function managedBaselineApprovalDigest(a) {
    return hash(['managed-provider-baseline-v1', a.version, a.changeId, a.generation, a.expectedRevision, a.projectId, a.ownerIdentitySha256, a.utcMonth,
        a.expectedMonthlyMicros, a.minimumMonthlyMicros, a.providerObservationSha256, a.approvedAtMs, a.expiresAtMs]);
}
/** Canonical digest of the very same bounded Costs reader observation used by
 * the writer. No project is inferred from this aggregate; runtime binds it. */
function managedProviderCostsDigest(value) {
    if (!value || value.status !== 'available' || value.currency !== 'usd' || !integer(value.periodStartMs) || !integer(value.periodEndMs) || !integer(value.syncedAtMs)
        || value.periodStartMs >= value.periodEndMs || value.periodEndMs > value.syncedAtMs || typeof value.total !== 'number' || !Number.isFinite(value.total) || value.total < 0 || value.total > 1e6 || !Array.isArray(value.days) || value.days.length > 32)
        fail();
    const days = value.days.map(day => {
        if (!day || typeof day.dateUtc !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day.dateUtc) || !Number.isFinite(Date.parse(day.dateUtc + 'T00:00:00Z'))
            || new Date(Date.parse(day.dateUtc + 'T00:00:00Z')).toISOString().slice(0, 10) !== day.dateUtc || Date.parse(day.dateUtc + 'T00:00:00Z') < value.periodStartMs || Date.parse(day.dateUtc + 'T00:00:00Z') > value.periodEndMs
            || typeof day.amount !== 'number' || !Number.isFinite(day.amount) || Math.abs(day.amount) > 1e6)
            fail();
        return { dateUtc: day.dateUtc, amount: day.amount };
    }).sort((a, b) => a.dateUtc < b.dateUtc ? -1 : a.dateUtc > b.dateUtc ? 1 : 0);
    if (new Set(days.map(d => d.dateUtc)).size !== days.length || days.reduce((sum, day) => sum + BigInt(Math.round(day.amount * 1e9)), 0n) !== BigInt(Math.round(value.total * 1e9)))
        fail();
    return hash(['managed-provider-costs-v1', { status: value.status, currency: value.currency, periodStartMs: value.periodStartMs, periodEndMs: value.periodEndMs, syncedAtMs: value.syncedAtMs, total: value.total, days }]);
}
const safe = (n) => { if (n < 0n || n > BigInt(Number.MAX_SAFE_INTEGER))
    throw new accountCostAuthority_1.AccountCostError(); return Number(n); };
const ceil = (a, b, d) => { if (!integer(a) || !integer(b) || !integer(d) || d === 0)
    throw new accountCostAuthority_1.AccountCostError(); return safe((BigInt(a) * BigInt(b) + BigInt(d) - 1n) / BigInt(d)); };
const krwToMicros = (krw, fx) => ceil(krw, 1e12, fx);
exports.krwToMicros = krwToMicros;
function fail() { throw new accountCostAuthority_1.AccountCostError(); }
class ManagedBudgetMigrationRequiredError extends Error {
    code = 'MANAGED_BUDGET_MIGRATION_REQUIRED';
    constructor() { super('MANAGED_BUDGET_MIGRATION_REQUIRED'); }
}
exports.ManagedBudgetMigrationRequiredError = ManagedBudgetMigrationRequiredError;
const V2_SQL = {
    control: 'CREATE TABLE control(id INTEGER PRIMARY KEY CHECK(id=1),generation TEXT NOT NULL,revision INTEGER NOT NULL,held INTEGER NOT NULL,reason TEXT NOT NULL,changed INTEGER NOT NULL,last_ms INTEGER NOT NULL,policy TEXT NOT NULL,project_limit INTEGER,project_at INTEGER,project_month TEXT,desired_limit INTEGER NOT NULL,server_at INTEGER)',
    attempts: "CREATE TABLE attempts(ref TEXT PRIMARY KEY,fingerprint TEXT NOT NULL,amount INTEGER NOT NULL,at_ms INTEGER NOT NULL,kst_period TEXT NOT NULL,utc_month TEXT NOT NULL,utc_day TEXT NOT NULL,state TEXT NOT NULL,account_id TEXT NOT NULL,job_id TEXT NOT NULL,pool TEXT NOT NULL,operation TEXT NOT NULL,funding TEXT NOT NULL)",
    audit: 'CREATE TABLE audit(change_id TEXT PRIMARY KEY,payload TEXT NOT NULL,revision INTEGER NOT NULL)',
    alerts: 'CREATE TABLE alerts(id TEXT PRIMARY KEY,code TEXT NOT NULL,at_ms INTEGER NOT NULL,delivery TEXT NOT NULL)',
    sync_journal: "CREATE TABLE sync_journal(id INTEGER PRIMARY KEY CHECK(id=1),state TEXT NOT NULL,plan_sha TEXT,started INTEGER)",
    trial_sessions: "CREATE TABLE trial_sessions(id TEXT PRIMARY KEY,account_id TEXT NOT NULL,started INTEGER NOT NULL,expires INTEGER NOT NULL,utc_month TEXT NOT NULL,budget_krw INTEGER NOT NULL,state TEXT NOT NULL)",
};
const ERASURE_SQL = {
    settled_totals: "CREATE TABLE settled_totals(kst_period TEXT NOT NULL,utc_month TEXT NOT NULL,utc_day TEXT NOT NULL,pool TEXT NOT NULL,operation TEXT NOT NULL,funding TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0),attempt_count INTEGER NOT NULL CHECK(attempt_count>=0),PRIMARY KEY(kst_period,utc_month,utc_day,pool,operation,funding))",
    signup_windows: "CREATE TABLE signup_windows(expires_ms INTEGER PRIMARY KEY,account_count INTEGER NOT NULL CHECK(account_count>0))",
    erasure_receipts: "CREATE TABLE erasure_receipts(operation_id TEXT PRIMARY KEY,source_digest TEXT NOT NULL,receipt_sha256 TEXT NOT NULL,removed_rows INTEGER NOT NULL,archived_micros INTEGER NOT NULL)",
};
const SQL = { ...V2_SQL, ...ERASURE_SQL };
function validateManagedPolicy(p) { try {
    return (0, accountVerificationPreparation_1.captureManagedPolicy)(p);
}
catch {
    return fail();
} }
/** One durable writer shared by every AI route. No env default, in-memory fallback,
 * automatic resume or inference of cloud settings. All money is integer USD micros.
 * Completed/failed attempts retain their full upper-bound estimate, never a refund.
 */
class ManagedAiBudget {
    path;
    liability;
    infrastructure;
    now;
    reservationForCost;
    trialLiability;
    providerCosts;
    kind = 'managed-ai-budget-v1';
    generation = (0, crypto_1.randomUUID)();
    db;
    tariff;
    funding;
    baselineBinding;
    poisoned = false;
    lastRejectStage = null;
    autoPilot;
    capacity;
    constructor(path, root, tariff, initial, liability, infrastructure, now = Date.now, reservationForCost, funding = { trialMonthlyBudgetKrw: 0 }, trialLiability, providerCosts, baselineBinding, options) {
        this.path = path;
        this.liability = liability;
        this.infrastructure = infrastructure;
        this.now = now;
        this.reservationForCost = reservationForCost;
        this.trialLiability = trialLiability;
        this.providerCosts = providerCosts;
        this.autoPilot = Boolean(options?.autoPilot);
        this.capacity = options?.capacity;
        validateManagedPolicy(initial);
        if (baselineBinding && (!/^proj_[A-Za-z0-9_-]{1,128}$/.test(baselineBinding.projectId) || !SHA.test(baselineBinding.ownerIdentitySha256) || Object.keys(baselineBinding).sort().join(',') !== 'ownerIdentitySha256,projectId'))
            fail();
        this.baselineBinding = baselineBinding ? Object.freeze({ ...baselineBinding }) : undefined;
        if (!funding || Object.keys(funding).join(',') !== 'trialMonthlyBudgetKrw' || !integer(funding.trialMonthlyBudgetKrw) || funding.trialMonthlyBudgetKrw > initial.totalMonthlyBudgetKrw)
            fail();
        this.funding = Object.freeze({ ...funding });
        if (!tariff || !Object.values(tariff).every(n => integer(n) && n > 0) || Object.keys(tariff).sort().join(',') !== 'asrMicrosPerMinute,fxKrwPerUsdMicros,inputMicrosPerMillion,outputMicrosPerMillion,validFromMs,validUntilMs' || tariff.validUntilMs <= tariff.validFromMs)
            fail();
        this.tariff = Object.freeze({ ...tariff });
        if ((0, path_1.resolve)(path) !== path || (0, path_1.resolve)(root) !== root || (0, path_1.dirname)(path) !== root || (0, fs_1.realpathSync)(root) !== root || (0, fs_1.lstatSync)(root).isSymbolicLink())
            fail();
        this.files(false);
        if (!(0, fs_1.lstatSync)(path, { throwIfNoEntry: false }))
            (0, fs_1.closeSync)((0, fs_1.openSync)(path, fs_1.constants.O_CREAT | fs_1.constants.O_EXCL | fs_1.constants.O_RDWR, 0o600));
        this.db = new better_sqlite3_1.default(path, { fileMustExist: true, timeout: 250 });
        try {
            this.db.pragma('synchronous=FULL');
            this.db.pragma('secure_delete=ON');
            this.db.transaction(() => {
                const rows = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                if (this.db.pragma('application_id', { simple: true }) === 1447252790 && this.db.pragma('user_version', { simple: true }) === 1)
                    throw new ManagedBudgetMigrationRequiredError();
                if (!rows.length && this.db.pragma('application_id', { simple: true }) === 0 && this.db.pragma('user_version', { simple: true }) === 0) {
                    Object.values(SQL).forEach(sql => this.db.exec(sql));
                    this.db.exec('PRAGMA application_id=1447252790;PRAGMA user_version=3;');
                    if (this.autoPilot) {
                        this.db.prepare("INSERT INTO control VALUES(1,?,0,0,'none',?,?,?,NULL,NULL,NULL,0,NULL)").run(this.generation, this.now(), this.now(), JSON.stringify(initial));
                    }
                    else {
                        this.db.prepare("INSERT INTO control VALUES(1,?,0,1,'reconciliation_required',?,?,?,NULL,NULL,NULL,0,NULL)").run(this.generation, this.now(), this.now(), JSON.stringify(initial));
                    }
                    this.db.prepare("INSERT INTO sync_journal VALUES(1,'idle',NULL,NULL)").run();
                }
                else {
                    const version = this.db.pragma('user_version', { simple: true }), expected = version === 2 ? V2_SQL : SQL;
                    if (this.db.pragma('application_id', { simple: true }) !== 1447252790 || ![2, 3].includes(Number(version)) || rows.length !== Object.keys(expected).length
                        || rows.some(r => r.type !== 'table' || !Object.hasOwn(expected, r.name) || r.sql !== expected[r.name]))
                        fail();
                    // Exact v2 sources only; SQLite DDL and version change share the transaction.
                    if (version === 2) {
                        Object.values(ERASURE_SQL).forEach(sql => this.db.exec(sql));
                        this.db.pragma('user_version=3');
                    }
                }
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok')
                    fail();
                if (this.autoPilot) {
                    const prev = this.db.prepare('SELECT reason FROM control WHERE id=1').get();
                    if (prev?.reason === 'manual_stop') {
                        this.db.prepare("UPDATE control SET generation=?,held=1,reason='manual_stop',revision=revision+1,changed=? WHERE id=1").run(this.generation, this.now());
                    }
                    else {
                        this.db.prepare("UPDATE control SET generation=?,held=0,reason='none',revision=revision+1,changed=? WHERE id=1").run(this.generation, this.now());
                    }
                    this.db.prepare("UPDATE sync_journal SET state='idle',plan_sha=NULL,started=NULL WHERE state IN ('syncing','uncertain')").run();
                    this.db.prepare("UPDATE trial_sessions SET state='stopped' WHERE state='active'").run();
                    this.readControl();
                    this.syncState();
                }
                else {
                    // Reopening a restored or restarted DB always invalidates any applied receipt.
                    this.db.prepare("UPDATE control SET generation=?,held=1,reason='reconciliation_required',revision=revision+1,project_at=NULL,project_month=NULL,changed=? WHERE id=1").run(this.generation, this.now());
                    this.db.prepare("UPDATE sync_journal SET state='uncertain' WHERE state='syncing'").run();
                    this.db.prepare("UPDATE trial_sessions SET state='stopped' WHERE state='active'").run();
                    this.readControl();
                    this.syncState();
                    this.alert('reconciliation_required');
                }
            }).immediate();
        }
        catch (error) {
            this.db.close();
            if (error instanceof ManagedBudgetMigrationRequiredError)
                throw error;
            fail();
        }
    }
    files(required = true) { for (const suffix of ['', '-wal', '-shm', '-journal']) {
        const s = (0, fs_1.lstatSync)(this.path + suffix, { throwIfNoEntry: false });
        if (required && !suffix && !s || s && (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1))
            fail();
    } }
    readControl() {
        if (this.poisoned)
            fail();
        this.files();
        const c = this.db.prepare('SELECT * FROM control WHERE id=1').get(), n = this.now();
        if (!c || c.generation !== this.generation || !integer(c.revision) || ![0, 1].includes(c.held) || !integer(n) || !integer(c.last_ms) || n < c.last_ms) {
            this.poisoned = true;
            fail();
        }
        const binding = this.db.prepare('SELECT payload,revision FROM audit WHERE change_id=?').get(BASELINE_PROJECT_ID);
        if (binding && (!this.baselineBinding || binding.revision !== 0 || binding.payload !== hash(['managed-provider-project-v1', this.baselineBinding.projectId])))
            fail();
        const policy = validateManagedPolicy(JSON.parse(c.policy));
        if (policy.totalMonthlyBudgetKrw < this.funding.trialMonthlyBudgetKrw)
            fail();
        return c;
    }
    tx(fn) { try {
        return this.db.transaction(fn).immediate();
    }
    catch (e) {
        if (!(e instanceof accountCostAuthority_1.AccountCostError))
            this.poisoned = true;
        throw new accountCostAuthority_1.AccountCostError();
    } }
    tariffCurrent() { if (this.autoPilot)
        return true; const n = this.now(); return n >= this.tariff.validFromMs && n < this.tariff.validUntilMs; }
    /** Diagnostic access does not authorize spend; corrupt/rolled-back control still fails. */
    diagnose(code, expectedRevision) {
        this.tx(() => {
            const c = this.readControl();
            if (expectedRevision !== undefined && c.revision !== expectedRevision)
                return;
            if (!this.tariffCurrent())
                code = 'reconciliation_required';
            const reason = code === 'provider_sync_failed' ? 'provider_unavailable' : code;
            if (this.autoPilot) {
                if (!this.tariffCurrent() && c.reason !== 'manual_stop') {
                    this.db.prepare('UPDATE control SET held=1,reason=?,changed=?,last_ms=? WHERE id=1').run(reason, this.now(), this.now());
                }
                else {
                    this.db.prepare('UPDATE control SET last_ms=? WHERE id=1').run(this.now());
                }
            }
            else {
                if (c.reason !== 'manual_stop' && (c.held !== 1 || c.reason !== reason))
                    this.db.prepare('UPDATE control SET held=1,reason=?,changed=?,last_ms=? WHERE id=1').run(reason, this.now(), this.now());
                else
                    this.db.prepare('UPDATE control SET last_ms=? WHERE id=1').run(this.now());
            }
            this.alert(code, !this.tariffCurrent() ? 'tariff:' + this.tariff.validFromMs + ':' + this.tariff.validUntilMs : undefined);
        });
    }
    activeTariff(work) {
        if (!this.tariffCurrent()) {
            this.diagnose('reconciliation_required');
            fail();
        }
        try {
            return work();
        }
        catch (error) {
            if (!this.tariffCurrent())
                this.diagnose('reconciliation_required');
            else {
                const infra = this.infrastructure();
                if (!infra || ![infra.monthlyEstimateMicros, infra.observedAtMs, infra.expiresAtMs].every(integer) || infra.observedAtMs > this.now() || infra.expiresAtMs <= this.now())
                    this.diagnose('infrastructure_stale');
            }
            throw error;
        }
    }
    period(n) { const p = (0, kstFreeAllowancePolicy_1.kstFreeAllowancePeriod)(n); return { key: String(p.startsAtMs), start: p.startsAtMs, end: p.expiresAtMs }; }
    settledSum(column, where, ...args) { const value = this.db.prepare(`SELECT COALESCE(SUM(${column}),0) n FROM settled_totals WHERE ${where}`).get(...args).n; if (!integer(value))
        fail(); return value; }
    usage() {
        const n = this.now(), period = this.period(n), iso = new Date(n).toISOString();
        const sum = (where, ...args) => { const n = Number(this.db.prepare('SELECT COALESCE(SUM(amount),0) n FROM attempts WHERE ' + where).get(...args).n); if (!integer(n))
            fail(); return n; };
        const both = (where, ...args) => safe(BigInt(sum(where, ...args)) + BigInt(this.settledSum('amount', where, ...args)));
        return { period, month: iso.slice(0, 7), day: iso.slice(0, 10), monthly: both('utc_month=?', iso.slice(0, 7)), carry: sum("utc_month!=? AND state!='success'", iso.slice(0, 7)), daily: both('utc_day=?', iso.slice(0, 10)), free: both("kst_period=? AND pool='free'", period.key), trial: both("utc_month=? AND funding='test'", iso.slice(0, 7)), pending: sum("state='pending'"), pendingCount: Number(this.db.prepare("SELECT COUNT(*) n FROM attempts WHERE state='pending'").get().n), unsettled: Number(this.db.prepare("SELECT COUNT(*) n FROM attempts WHERE state!='success'").get().n) };
    }
    validateInputs(l) {
        const n = this.now();
        if (!l || !integer(l.asOfMs) || l.asOfMs > n || n - l.asOfMs > 5000 || [l.accounts, l.freeAvailable, l.freeReserved, l.paidAvailable, l.paidReserved, l.refundDebt].some(v => !integer(v)) || l.nextRenewalAtMs !== null && (!integer(l.nextRenewalAtMs) || l.nextRenewalAtMs <= l.asOfMs))
            fail();
        if (hasFunding(l) && (FUNDING_FIELDS.some(key => !integer(l[key]))
            || BigInt(l.paidRealAvailable) + BigInt(l.paidTestAvailable) + BigInt(l.paidUnknownAvailable) !== BigInt(l.paidAvailable)
            || BigInt(l.paidRealReserved) + BigInt(l.paidTestReserved) + BigInt(l.paidUnknownReserved) !== BigInt(l.paidReserved)))
            fail();
        return l;
    }
    inputs() { return this.validateInputs(this.liability()); }
    // Terra cache writes may cost 1.25x uncached input. Do not assume a cache discount.
    workflowMaximum() { return safe(BigInt(ceil(185, this.tariff.asrMicrosPerMinute, 60)) + BigInt(ceil(32768, this.tariff.inputMicrosPerMillion, 800000)) + BigInt(ceil(1200, this.tariff.outputMicrosPerMillion, 1e6))); }
    /** A matching live customer hold is the only evidence that a charged stage is
     * already part of its remaining workflow estimate. The charge itself never moves
     * or disappears from attempts, including failures and previous UTC months. */
    coveredReservations(unit, l, accountFilter) {
        const covered = { free: 0n, real: 0n, test: 0n };
        if (!this.reservationForCost)
            return covered;
        const jobs = new Map();
        const rows = this.db.prepare('SELECT account_id,job_id,pool,operation,state,amount,funding FROM attempts').all();
        for (const row of rows) {
            if (accountFilter !== undefined && row.account_id !== accountFilter)
                continue;
            if (!boundedId(row.account_id) || !boundedId(row.job_id) || !['free', 'paid'].includes(row.pool) || !['transcription', 'answer_generation'].includes(row.operation) || !['pending', 'success', 'unknown'].includes(row.state) || !integer(row.amount) || row.amount < 1 || !['free', 'real', 'test'].includes(row.funding) || (row.pool === 'free') !== (row.funding === 'free'))
                fail();
            const key = JSON.stringify([row.account_id, row.job_id, row.pool, row.funding]), job = jobs.get(key) ?? { account: row.account_id, job: row.job_id, pool: row.pool, funding: row.funding, amount: 0n };
            job.amount += BigInt(row.amount);
            jobs.set(key, job);
        }
        for (const job of jobs.values()) {
            const reservation = this.reservationForCost(job.account, job.job);
            if (reservation !== null && (!reservation || !['free', 'paid'].includes(reservation.pool) || typeof reservation.reserved !== 'boolean'))
                fail();
            if (reservation?.reserved && reservation.pool === job.pool) {
                if (job.funding === 'free')
                    covered.free += job.amount > BigInt(unit) ? BigInt(unit) : job.amount;
                else if (job.funding === 'real' && (reservation.origin === 'real' || !hasFunding(l) && reservation.origin === undefined))
                    covered.real += job.amount > BigInt(unit) ? BigInt(unit) : job.amount;
                else if (job.funding === 'test' && reservation.origin === 'test')
                    covered.test += job.amount > BigInt(unit) ? BigInt(unit) : job.amount;
            }
        }
        // A snapshot cannot lose available credits just because a concurrent hold was
        // observed by the lookup. Subtraction is capped to its reserved portion only.
        const freeCap = BigInt(l.freeReserved) * BigInt(unit), paidCap = BigInt(hasFunding(l) ? l.paidRealReserved : l.paidReserved) * BigInt(unit), testCap = BigInt(hasFunding(l) ? l.paidTestReserved : 0) * BigInt(unit);
        return { free: covered.free > freeCap ? freeCap : covered.free, real: covered.real > paidCap ? paidCap : covered.real, test: covered.test > testCap ? testCap : covered.test };
    }
    syncState() {
        const row = this.db.prepare('SELECT state,plan_sha,started FROM sync_journal WHERE id=1').get();
        if (!row || !['idle', 'syncing', 'uncertain'].includes(row.state) || row.state !== 'idle' && (!SHA.test(row.plan_sha ?? '') || !integer(row.started)))
            fail();
        return row;
    }
    trial() {
        const rows = this.db.prepare("SELECT * FROM trial_sessions WHERE state='active' ORDER BY started DESC").all();
        if (rows.length > 1)
            fail();
        const row = rows[0] ?? this.db.prepare('SELECT * FROM trial_sessions ORDER BY started DESC,rowid DESC LIMIT 1').get();
        if (row && (!boundedId(row.account_id) || !/^[A-Za-z0-9_-]{16,128}$/.test(row.id) || !integer(row.started) || !integer(row.expires) || row.expires <= row.started || row.expires - row.started > 3600000 || !integer(row.budget_krw) || row.budget_krw < 1 || !['active', 'stopped'].includes(row.state) || !/^\d{4}-\d{2}$/.test(row.utc_month)))
            fail();
        const active = !!row && row.state === 'active' && row.started <= this.now() && this.now() < row.expires && row.utc_month === new Date(this.now()).toISOString().slice(0, 7);
        return { row, active, state: !row ? 'inactive' : row.state === 'stopped' ? 'stopped' : active ? 'active' : 'expired' };
    }
    costsObservation(month, monthly) {
        let v;
        try {
            v = this.providerCosts?.();
        }
        catch {
            return { fresh: false, unreconciled: false };
        }
        const start = Date.parse(month + '-01T00:00:00.000Z'), n = this.now();
        if (!v || v.status !== 'available' || v.currency !== 'usd' || v.periodStartMs !== start || !integer(v.periodEndMs) || v.periodEndMs < start || v.periodEndMs > n || n - v.periodEndMs > 900000 || !integer(v.syncedAtMs) || v.syncedAtMs < v.periodEndMs || v.syncedAtMs > n || n - v.syncedAtMs > 900000 || typeof v.total !== 'number' || !Number.isFinite(v.total) || v.total < 0 || v.total > Number.MAX_SAFE_INTEGER / 1e6)
            return { fresh: false, unreconciled: false };
        const total = Math.ceil(v.total * 1e6);
        return { fresh: true, unreconciled: total > monthly };
    }
    /** One explicit, additive reconciliation. It never sends a provider request,
     * clears an unknown attempt, modifies entitlements or resumes the writer.
     * The whole added floor is charged to today's UTC daily budget conservatively;
     * it can temporarily exhaust that daily budget even for older provider costs. */
    reconcileProviderBaseline(approval, actor) {
        return this.activeTariff(() => this.tx(() => {
            const a = structuredClone(approval), binding = this.baselineBinding, n = this.now();
            if (!a || Object.keys(a).sort().join(',') !== 'approvedAtMs,changeId,expectedMonthlyMicros,expectedRevision,expiresAtMs,generation,minimumMonthlyMicros,ownerIdentitySha256,projectId,providerObservationSha256,utcMonth,version'
                || a.version !== 1 || !binding || !actor || typeof actor.assertCurrent !== 'function' || actor.identitySha256 !== binding.ownerIdentitySha256 || a.ownerIdentitySha256 !== binding.ownerIdentitySha256
                || a.projectId !== binding.projectId || a.generation !== this.generation || a.utcMonth !== new Date(n).toISOString().slice(0, 7)
                || !/^[A-Za-z0-9_-]{16,128}$/.test(a.changeId) || a.changeId === BASELINE_PROJECT_ID || !SHA.test(a.providerObservationSha256)
                || ![a.expectedRevision, a.expectedMonthlyMicros, a.minimumMonthlyMicros, a.approvedAtMs, a.expiresAtMs].every(integer) || a.minimumMonthlyMicros < a.expectedMonthlyMicros
                || a.approvedAtMs > n || a.expiresAtMs <= n || a.expiresAtMs > a.approvedAtMs + 300000)
                fail();
            const currentApprovalTime = () => {
                const at = this.now();
                if (!integer(at) || at < a.approvedAtMs || at >= a.expiresAtMs || new Date(at).toISOString().slice(0, 7) !== a.utcMonth
                    || at < this.tariff.validFromMs || at >= this.tariff.validUntilMs)
                    fail();
                return at;
            };
            const digest = managedBaselineApprovalDigest(a), readObservation = (at) => {
                const observed = this.providerCosts?.();
                if (!observed || managedProviderCostsDigest(observed) !== a.providerObservationSha256
                    || observed.periodStartMs !== Date.parse(a.utcMonth + '-01T00:00:00.000Z') || observed.syncedAtMs > a.approvedAtMs || observed.syncedAtMs > at || at - observed.syncedAtMs > 900000 || at - observed.periodEndMs > 900000)
                    fail();
                return Math.ceil(observed.total * 1e6);
            };
            const official = readObservation(currentApprovalTime());
            if (a.minimumMonthlyMicros < official)
                fail();
            const current = this.readControl(), prior = this.db.prepare('SELECT payload,revision FROM audit WHERE change_id=?').get(a.changeId);
            // Callback must synchronously verify live owner authority and this exact
            // digest; an async callback cannot accidentally authorize a write.
            const authorize = () => { if (actor.assertCurrent(digest) !== undefined)
                fail(); };
            if (prior) {
                if (prior.payload !== digest || prior.revision !== a.expectedRevision + 1)
                    fail();
                authorize();
                const at = currentApprovalTime(), control = this.readControl(), u = this.usage();
                if (!control.held || u.month !== a.utcMonth || u.monthly < a.minimumMonthlyMicros || readObservation(at) !== official)
                    fail();
                currentApprovalTime();
                return { approvalSha256: digest, addedMicros: a.minimumMonthlyMicros - a.expectedMonthlyMicros, monthlyBaselineMicros: a.minimumMonthlyMicros, revision: prior.revision, state: 'HOLD' };
            }
            const checkCurrent = (at) => {
                const control = this.readControl(), u = this.usage(), p = validateManagedPolicy(JSON.parse(control.policy));
                const ceiling = Math.floor(safe(BigInt(p.totalMonthlyBudgetKrw) * 1000000000000n / BigInt(this.tariff.fxKrwPerUsdMicros)) / 10000) * 10000;
                if (control.generation !== a.generation || control.revision !== a.expectedRevision || !control.held || this.syncState().state !== 'idle' || u.unsettled !== 0 || u.monthly !== a.expectedMonthlyMicros
                    || u.month !== a.utcMonth || u.day !== new Date(at).toISOString().slice(0, 10) || u.period.key !== this.period(at).key
                    || safe(BigInt(a.minimumMonthlyMicros) + BigInt(u.carry)) > ceiling)
                    fail();
                return { control, u };
            };
            checkCurrent(currentApprovalTime());
            authorize();
            // A callback may observe concurrent operator changes. Recheck after it and
            // immediately before the durable writes; every check shares this transaction.
            const at = currentApprovalTime(), { u } = checkCurrent(at);
            if (readObservation(at) !== official)
                fail();
            // Synchronous authorization can still cross a clock/expiry/month boundary.
            // Bind the final write's UTC/KST buckets and timestamp to a fresh check.
            const writeTime = currentApprovalTime();
            if (u.day !== new Date(writeTime).toISOString().slice(0, 10) || u.period.key !== this.period(writeTime).key || readObservation(writeTime) !== official)
                fail();
            const added = a.minimumMonthlyMicros - a.expectedMonthlyMicros;
            if (added) {
                const keys = [u.period.key, u.month, u.day, 'external', 'baseline', 'external'];
                const row = this.db.prepare('SELECT amount,attempt_count FROM settled_totals WHERE kst_period=? AND utc_month=? AND utc_day=? AND pool=? AND operation=? AND funding=?').get(...keys);
                if (row && (!integer(row.amount) || row.attempt_count !== 0))
                    fail();
                this.db.prepare('INSERT OR REPLACE INTO settled_totals VALUES(?,?,?,?,?,?,?,0)').run(...keys, safe(BigInt(row?.amount ?? 0) + BigInt(added)));
            }
            this.db.prepare('INSERT OR IGNORE INTO audit VALUES(?,?,0)').run(BASELINE_PROJECT_ID, hash(['managed-provider-project-v1', binding.projectId]));
            this.db.prepare('INSERT INTO audit VALUES(?,?,?)').run(a.changeId, digest, current.revision + 1);
            this.db.prepare("UPDATE control SET held=1,reason='reconciliation_required',revision=revision+1,project_limit=NULL,project_at=NULL,project_month=NULL,desired_limit=0,server_at=NULL,changed=?,last_ms=? WHERE id=1").run(writeTime, writeTime);
            this.alert('reconciliation_required');
            return { approvalSha256: digest, addedMicros: added, monthlyBaselineMicros: a.minimumMonthlyMicros, revision: current.revision + 1, state: 'HOLD' };
        }));
    }
    calculate(c) {
        const p = validateManagedPolicy(JSON.parse(c.policy)), u = this.usage(), l = this.inputs(), unit = this.workflowMaximum();
        const toCap = (krw) => safe(BigInt(krw) * 1000000000000n / BigInt(this.tariff.fxKrwPerUsdMicros));
        const maximum = toCap(p.totalMonthlyBudgetKrw), freeCap = toCap(p.freeMonthlyBudgetKrw), freeBase = safe(BigInt(freeCap) * 10000n / BigInt(10000 + p.safetyBufferBps));
        const trialMonthlyCap = toCap(this.funding.trialMonthlyBudgetKrw), trialMonthlyBase = safe(BigInt(trialMonthlyCap) * 10000n / BigInt(10000 + p.safetyBufferBps));
        const covered = this.coveredReservations(unit, l);
        const freeLiability = safe((BigInt(l.freeAvailable) + BigInt(l.freeReserved)) * BigInt(unit) - covered.free), paidLiability = safe((hasFunding(l) ? BigInt(l.paidRealAvailable) + BigInt(l.paidRealReserved) : BigInt(l.paidAvailable) + BigInt(l.paidReserved)) * BigInt(unit) - covered.real);
        const freeRemaining = Math.max(0, Math.min(freeLiability, freeBase - u.free));
        const t = this.trial();
        let trialCap = 0, trialBase = 0, trialSpent = 0, trialRemaining = 0, trialLiability = 0;
        if (t.row) {
            trialCap = toCap(t.row.budget_krw);
            trialBase = safe(BigInt(trialCap) * 10000n / BigInt(10000 + p.safetyBufferBps));
            trialSpent = Number(this.db.prepare("SELECT COALESCE(SUM(amount),0) n FROM attempts WHERE funding='test' AND account_id=? AND at_ms>=?").get(t.row.account_id, t.row.started).n);
            if (!integer(trialSpent))
                fail();
        }
        if (t.active) {
            if (!this.trialLiability || !t.row || t.row.budget_krw > this.funding.trialMonthlyBudgetKrw)
                fail();
            const own = this.validateInputs(this.trialLiability(t.row.account_id));
            if (!hasFunding(own))
                fail();
            const ownCovered = this.coveredReservations(unit, own, t.row.account_id);
            trialLiability = safe((BigInt(own.paidTestAvailable) + BigInt(own.paidTestReserved)) * BigInt(unit) - ownCovered.test);
            trialRemaining = Math.max(0, Math.min(trialLiability, trialBase - trialSpent, trialMonthlyBase - u.trial));
        }
        const floor = safe(BigInt(u.monthly) + BigInt(u.carry));
        const future = ceil(safe(BigInt(freeRemaining) + BigInt(trialRemaining) + BigInt(paidLiability)), 10000 + p.safetyBufferBps, 10000);
        const required = safe(BigInt(floor) + BigInt(future)), ceiling = Math.floor(maximum / 10000) * 10000;
        let target = Math.min(ceiling, Math.max(10000, ceil(required, 1, 10000) * 10000));
        const observation = this.costsObservation(u.month, u.monthly);
        const reduction = c.project_limit !== null && target < c.project_limit;
        const reductionBlocked = reduction && !observation.fresh;
        if (reductionBlocked && c.project_limit !== null && c.project_limit <= ceiling)
            target = c.project_limit;
        const projected = hasFunding(l) ? (((BigInt(l.paidTestAvailable) + BigInt(l.paidTestReserved)) * BigInt(unit) - covered.test) * BigInt(10000 + p.safetyBufferBps) + 9999n) / 10000n : null;
        const testPurchaseProjectedMicros = projected !== null && projected <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(projected) : null;
        return { p, u, l, unit, freeCap, freeBase, trialCap, trialBase, trialMonthlyBase, trialSpent, trialRemaining, trialLiability, t, paidLiability, freeLiability, target, required, maximum, ceiling, floor, observation, reductionBlocked, testPurchaseProjectedMicros, buffer: future - freeRemaining - trialRemaining - paidLiability };
    }
    /** Plans retain cost floors; they never authorize a provider write by themselves. */
    plan() {
        return this.activeTariff(() => this.tx(() => {
            const c = this.readControl(), v = this.calculate(c);
            if (v.ceiling < 10000 || v.floor > v.ceiling || v.observation.unreconciled || v.reductionBlocked && c.project_limit > v.ceiling || c.project_month !== v.u.month && !v.observation.fresh)
                fail();
            const { asOfMs, ...balances } = v.l;
            const fingerprint = hash([v.u.month, v.p, balances, v.u.monthly, v.u.carry, v.required, v.target, v.t.row ?? null, v.t.active, v.trialRemaining]);
            return { generation: c.generation, revision: c.revision, month: v.u.month, thresholdMicros: v.target, fingerprint, appliedThresholdMicros: c.project_limit, reduction: c.project_limit !== null && v.target < c.project_limit };
        }));
    }
    beginProviderSync(plan) {
        this.tx(() => {
            const fresh = this.plan(), state = this.syncState();
            if (state.state !== 'idle' || hash(plan) !== hash(fresh))
                fail();
            this.db.prepare("UPDATE sync_journal SET state='syncing',plan_sha=?,started=? WHERE id=1").run(hash(plan), this.now());
        });
    }
    failProviderSync(plan) {
        this.tx(() => {
            const c = this.readControl(), state = this.syncState();
            if (this.autoPilot) {
                if (state.state === 'syncing' && state.plan_sha === hash(plan))
                    this.db.prepare("UPDATE sync_journal SET state='idle',plan_sha=NULL,started=NULL WHERE id=1").run();
                if (c.reason !== 'manual_stop')
                    this.alert('provider_sync_failed');
                return;
            }
            if (state.state === 'syncing' && state.plan_sha === hash(plan))
                this.db.prepare("UPDATE sync_journal SET state='uncertain' WHERE id=1").run();
            if (c.reason !== 'manual_stop')
                this.db.prepare("UPDATE control SET held=1,reason='provider_unavailable',project_at=NULL,changed=? WHERE id=1").run(this.now());
            if (c.reason !== 'manual_stop')
                this.alert('provider_sync_failed');
        });
    }
    applyProjectReceipt(plan, actualMicros, assertCurrent) {
        this.activeTariff(() => this.tx(() => {
            const c = this.readControl(), fresh = this.plan(), state = this.syncState();
            if (state.state !== 'syncing' || state.plan_sha !== hash(plan) || hash(plan) !== hash(fresh) || actualMicros !== plan.thresholdMicros)
                fail();
            assertCurrent();
            this.db.prepare('UPDATE control SET project_limit=?,project_at=?,project_month=?,desired_limit=?,server_at=? WHERE id=1').run(actualMicros, this.now(), fresh.month, actualMicros, this.now());
            this.db.prepare("UPDATE sync_journal SET state='idle',plan_sha=NULL,started=NULL WHERE id=1").run();
        }));
    }
    abortReadOnlySync(plan) {
        this.tx(() => {
            this.readControl();
            const state = this.syncState();
            if (plan.appliedThresholdMicros === null || plan.thresholdMicros !== plan.appliedThresholdMicros || state.state !== 'syncing' || state.plan_sha !== hash(plan))
                fail();
            this.db.prepare("UPDATE sync_journal SET state='idle',plan_sha=NULL,started=NULL WHERE id=1").run();
        });
    }
    clearUncertainSyncForOwner(expectedRevision, assertCurrent) {
        this.tx(() => {
            const c = this.readControl(), state = this.syncState(), u = this.usage();
            if (c.held !== 1 || c.revision !== expectedRevision || state.state !== 'uncertain' || u.unsettled !== 0)
                fail();
            assertCurrent();
            this.db.prepare("UPDATE sync_journal SET state='idle',plan_sha=NULL,started=NULL WHERE id=1").run();
        });
    }
    alert(code, incident) { const id = hash([code, this.period(this.now()).key, ...(incident ? [incident] : [])]); this.db.prepare("INSERT OR IGNORE INTO alerts VALUES(?,?,?,'pending')").run(id, code, this.now()); }
    failProvider(expectedRevision) { this.diagnose('provider_sync_failed', expectedRevision); }
    changeApplied(changeId, payload) { return this.tx(() => { this.readControl(); if (!/^[A-Za-z0-9_-]{16,128}$/.test(changeId))
        fail(); const row = this.db.prepare('SELECT payload FROM audit WHERE change_id=?').get(changeId); if (!row)
        return false; if (row.payload !== hash([this.generation, payload]))
        fail(); return true; }); }
    change(changeId, expectedRevision, payload, assertCurrent, patch) {
        return this.tx(() => {
            const c = this.readControl(), digest = hash([this.generation, payload]), prior = this.db.prepare('SELECT * FROM audit WHERE change_id=?').get(changeId);
            if (!/^[A-Za-z0-9_-]{16,128}$/.test(changeId) || !integer(expectedRevision))
                fail();
            if (prior) {
                if (prior.payload !== digest)
                    fail();
                return;
            }
            if (c.revision !== expectedRevision)
                fail();
            assertCurrent();
            patch();
            this.db.prepare('UPDATE control SET revision=revision+1,changed=?,last_ms=? WHERE id=1').run(this.now(), this.now());
            this.db.prepare('INSERT INTO audit VALUES(?,?,?)').run(changeId, digest, c.revision + 1);
        });
    }
    setPolicy(changeId, revision, freeMonthlyBudgetKrw, safetyBufferBps, assertCurrent, totalMonthlyBudgetKrw) {
        this.change(changeId, revision, [freeMonthlyBudgetKrw, safetyBufferBps, totalMonthlyBudgetKrw], assertCurrent, () => {
            const control = this.readControl(), previous = validateManagedPolicy(JSON.parse(control.policy));
            const policy = validateManagedPolicy({ ...previous, freeMonthlyBudgetKrw, safetyBufferBps, totalMonthlyBudgetKrw });
            if (policy.totalMonthlyBudgetKrw < this.funding.trialMonthlyBudgetKrw)
                fail();
            const maximum = safe(BigInt(totalMonthlyBudgetKrw) * 1000000000000n / BigInt(this.tariff.fxKrwPerUsdMicros)), u = this.usage();
            if (u.monthly + u.carry > Math.floor(maximum / 10000) * 10000)
                fail();
            this.db.prepare("UPDATE control SET policy=?,held=1,reason='policy_pending',project_at=NULL,desired_limit=0 WHERE id=1").run(JSON.stringify(policy));
            this.alert('policy_changed');
        });
    }
    setTrial(change, accountId, assertCurrent) {
        if (!boundedId(accountId) || !change || !['start', 'stop'].includes(change.action))
            fail();
        this.change(change.changeId, change.expectedRevision, [change.action, change.action === 'start' ? change.budgetKrw : null, change.action === 'start' ? change.durationMinutes : null, accountId], assertCurrent, () => {
            const c = this.readControl(), p = validateManagedPolicy(JSON.parse(c.policy)), t = this.trial();
            if (change.action === 'stop') {
                if (t.row && t.row.account_id !== accountId)
                    fail();
                this.db.prepare("UPDATE trial_sessions SET state='stopped' WHERE state='active'").run();
            }
            else {
                if (t.active || !integer(change.budgetKrw) || change.budgetKrw < 1 || change.budgetKrw > this.funding.trialMonthlyBudgetKrw || change.budgetKrw > p.totalMonthlyBudgetKrw || !integer(change.durationMinutes) || change.durationMinutes < 1 || change.durationMinutes > 60 || !this.trialLiability)
                    fail();
                const own = this.validateInputs(this.trialLiability(accountId));
                if (!hasFunding(own))
                    fail();
                this.db.prepare("UPDATE trial_sessions SET state='stopped' WHERE state='active'").run();
                this.db.prepare("INSERT INTO trial_sessions VALUES(?,?,?,?,?,?,'active')").run(change.changeId, accountId, this.now(), Math.min(this.now() + change.durationMinutes * 60000, Date.UTC(new Date(this.now()).getUTCFullYear(), new Date(this.now()).getUTCMonth() + 1, 1)), new Date(this.now()).toISOString().slice(0, 7), change.budgetKrw);
            }
            this.db.prepare('UPDATE control SET project_at=NULL WHERE id=1').run();
        });
    }
    setRunning(changeId, revision, running, assertCurrent) { const change = () => this.change(changeId, revision, [running], assertCurrent, () => { const c = this.readControl(); if (running)
        this.ready(c, true); this.db.prepare('UPDATE control SET held=?,reason=? WHERE id=1').run(running ? 0 : 1, running ? 'none' : 'manual_stop'); if (!running)
        this.alert('ai_stopped'); }); if (running)
        this.activeTariff(change);
    else
        change(); }
    ready(c, resuming = false) {
        const v = this.calculate(c), infra = this.infrastructure();
        if (this.autoPilot) {
            if (!this.tariffCurrent() || v.floor > v.ceiling || c.reason === 'manual_stop' || (!resuming && c.held))
                fail();
            return v;
        }
        if (this.syncState().state !== 'idle' || !this.tariffCurrent() || v.observation.unreconciled || resuming && !v.observation.fresh || v.floor > v.ceiling || !resuming && c.held || c.project_month !== v.u.month || c.project_limit === null || c.project_at === null || this.now() - c.project_at > 900000 || c.project_at > this.now() || c.project_limit > v.ceiling || !infra || ![infra.monthlyEstimateMicros, infra.observedAtMs, infra.expiresAtMs].every(integer) || infra.observedAtMs > this.now() || infra.expiresAtMs <= this.now() || resuming && v.u.unsettled > 0 || this.db.prepare("SELECT 1 FROM attempts WHERE state='unknown' LIMIT 1").get())
            fail();
        return v;
    }
    quote(operation, m) {
        return this.activeTariff(() => {
            this.readControl();
            if (!m || !m.complete)
                fail();
            let amount;
            if (operation === 'transcription') {
                if (!(0, accountAsrEvidence_1.isVerifiedDecodedAsrMeasurement)(m) || m.model !== aiModels_1.PRODUCT_AI_MODELS.transcription || m.audioSeconds <= 0 || m.audioSeconds > 185 || m.inputTokens !== 0 || m.outputTokens !== 0)
                    fail();
                amount = ceil(185, this.tariff.asrMicrosPerMinute, 60);
            }
            else if (operation === 'answer_generation') {
                if (!(0, accountInputTokenCounter_1.isVerifiedTokenMeasurement)(m) || m.model !== aiModels_1.PRODUCT_AI_MODELS.answerGeneration || !integer(m.inputTokens) || m.inputTokens < 1 || m.inputTokens > 32768 || m.outputTokens !== 1200 || m.audioSeconds !== 0)
                    fail();
                amount = safe(BigInt(ceil(m.inputTokens, this.tariff.inputMicrosPerMillion, 800000)) + BigInt(ceil(1200, this.tariff.outputMicrosPerMillion, 1e6)));
            }
            else
                return fail();
            return amount;
        });
    }
    reference(account, job, operation) { if (!boundedId(account) || !boundedId(job) || !['transcription', 'answer_generation'].includes(operation))
        fail(); return hash([account, job, operation]); }
    lastReserveRejectStage() { return this.lastRejectStage; }
    reserve(ref, fingerprint, amount, context) {
        this.lastRejectStage = null;
        const reject = (stage) => { this.lastRejectStage = stage; fail(); };
        let accepted;
        try {
            accepted = this.activeTariff(() => this.tx(() => {
                const c = this.readControl();
                let v;
                try {
                    v = this.ready(c);
                }
                catch (error) {
                    this.lastRejectStage = this.tariffCurrent() ? 'budget_not_ready' : 'budget_tariff_expired';
                    throw error;
                }
                const n = this.now();
                if (!context)
                    reject('budget_invalid_context');
                const captured = { accountId: context.accountId, jobId: context.jobId, pool: context.pool, operation: context.operation, origin: context.origin };
                if (!boundedId(captured.accountId) || !boundedId(captured.jobId) || !['free', 'paid'].includes(captured.pool) || !['transcription', 'answer_generation'].includes(captured.operation) || this.reference(captured.accountId, captured.jobId, captured.operation) !== ref || !SHA.test(ref) || !SHA.test(fingerprint) || !integer(amount) || amount < 1 || amount > v.unit)
                    reject('budget_invalid_context');
                context = captured;
                let funding = context.pool === 'free' ? 'free' : 'real';
                const reservation = this.reservationForCost?.(context.accountId, context.jobId);
                if (context.pool === 'free') {
                    if (context.origin !== undefined || hasFunding(v.l) && this.reservationForCost && (!reservation || reservation.pool !== 'free' || reservation.reserved !== true)) {
                        this.lastRejectStage = 'budget_free_origin_mismatch';
                        this.alert('reconciliation_required');
                        return false;
                    }
                }
                else {
                    if (hasFunding(v.l) || context.origin !== undefined || reservation?.origin !== undefined) {
                        if (!reservation || reservation.pool !== 'paid' || reservation.reserved !== true || !['real', 'test'].includes(reservation.origin ?? '')
                            || hasFunding(v.l) && context.origin !== reservation.origin || context.origin !== undefined && context.origin !== reservation.origin) {
                            this.lastRejectStage = reservation?.origin === 'unknown' ? 'budget_paid_origin_unknown' : 'budget_paid_origin_mismatch';
                            this.alert('reconciliation_required');
                            return false;
                        }
                        funding = reservation.origin;
                    }
                }
                if (this.db.prepare('SELECT 1 FROM attempts WHERE ref=?').get(ref))
                    reject('budget_duplicate_ref');
                const activeConcurrency = this.autoPilot ? v.u.pendingCount : v.u.unsettled;
                if (activeConcurrency >= v.p.maxConcurrent)
                    reject('budget_concurrency');
                const realProtection = Math.min(v.paidLiability, Math.max(0, v.ceiling - v.floor));
                const capLimit = this.autoPilot ? (c.project_limit !== null ? Math.min(c.project_limit, v.ceiling) : v.ceiling) : Math.min(c.project_limit, v.ceiling);
                if (v.u.daily + amount > v.p.dailyLimitMicros) {
                    this.lastRejectStage = 'budget_daily_cap';
                    this.alert('budget_100_percent');
                    return false;
                }
                if (v.floor + amount > capLimit) {
                    this.lastRejectStage = 'budget_monthly_cap';
                    this.alert('budget_100_percent');
                    return false;
                }
                if (funding !== 'real' && v.floor + amount + realProtection > capLimit) {
                    this.lastRejectStage = 'budget_real_protection';
                    this.alert('budget_100_percent');
                    return false;
                }
                if (funding === 'free' && v.u.free + amount > v.freeBase) {
                    this.lastRejectStage = 'budget_free_cap';
                    this.alert('budget_100_percent');
                    return false;
                }
                if (funding === 'test' && (!v.t.active || v.t.row?.account_id !== context.accountId || v.trialSpent + amount > v.trialBase || v.u.trial + amount > v.trialMonthlyBase)) {
                    this.lastRejectStage = 'budget_test_trial';
                    this.alert('budget_100_percent');
                    return false;
                }
                if (context.pool === 'free' && !this.db.prepare("SELECT 1 FROM attempts WHERE account_id=? AND pool='free' LIMIT 1").get(context.accountId)) {
                    const live = this.db.prepare("SELECT COUNT(*) n FROM (SELECT account_id,MIN(at_ms) first_ms FROM attempts WHERE pool='free' GROUP BY account_id HAVING first_ms>? AND first_ms<=?)").get(n - 3600000, n).n;
                    const erased = this.db.prepare('SELECT COALESCE(SUM(account_count),0) n FROM signup_windows WHERE expires_ms>?').get(n).n;
                    if (!integer(live) || !integer(erased))
                        reject('budget_free_signup_rate');
                    const newAccounts = safe(BigInt(live) + BigInt(erased));
                    if (!integer(newAccounts) || newAccounts >= 20)
                        reject('budget_free_signup_rate');
                }
                this.db.prepare("INSERT INTO attempts VALUES(?,?,?,?,?,?,?,'pending',?,?,?,?,?)").run(ref, fingerprint, amount, n, v.u.period.key, v.u.month, v.u.day, context.accountId, context.jobId, context.pool, context.operation, funding);
                this.db.prepare('UPDATE control SET last_ms=? WHERE id=1').run(n);
                if (context.pool === 'free' && (v.u.free + amount) * 100 >= v.freeBase * 80)
                    this.alert((v.u.free + amount) >= v.freeBase ? 'budget_100_percent' : 'budget_80_percent');
                if ((v.floor + amount) * 100 >= v.ceiling * 80)
                    this.alert('budget_80_percent', 'monthly-cap-80');
                this.recordPreWarnings(v);
                return true;
            }));
        }
        catch (error) {
            this.lastRejectStage ??= this.tariffCurrent() ? 'budget_not_ready' : 'budget_tariff_expired';
            throw error;
        }
        if (!accepted) {
            this.lastRejectStage ??= 'budget_reserve_denied';
            fail();
        }
    }
    recordPreWarnings(v) {
        if (v.required * 100 >= v.ceiling * 80)
            this.alert('budget_80_percent', 'required-cap-80');
        if (this.capacity) {
            const cap = this.capacity();
            if (cap.freeDailyLimit > 0 && cap.freeDailyUsed * 100 >= cap.freeDailyLimit * 80)
                this.alert('budget_80_percent', 'free-daily-80:' + v.u.day);
        }
    }
    checkCapacityAlerts() { this.tx(() => { const c = this.readControl(); this.recordPreWarnings(this.calculate(c)); }); }
    alertSummary() {
        try {
            const s = this.snapshot();
            const fx = s.costs.fxKrwPerUsdMicros;
            const fmt = (micros) => micros === null ? '확인 불가' : fx !== null ? Math.round(micros / 1e6 * fx / 1e6).toLocaleString('ko-KR') + '원 ($' + (micros / 1e6).toFixed(2) + ')' : '$' + (micros / 1e6).toFixed(2);
            const pct = (num, den) => num !== null && den !== null && den > 0 ? Math.round(num / den * 100) + '%' : '-';
            const maxMicros = s.automation?.monthlyMaximumMicros ?? null;
            const lines = [
                `적용 한도: ${fmt(s.limits.appliedServerLimitMicros)}`,
                `월 사용액 / 최대액: ${fmt(s.costs.estimatedMicros)} / ${fmt(maxMicros)} (${pct(s.costs.estimatedMicros, maxMicros)})`,
                `필요 예산 / 최대액: ${fmt(s.automation?.requiredMicros ?? null)} / ${fmt(maxMicros)} (${pct(s.automation?.requiredMicros ?? null, maxMicros)})`,
                `무료 잔여 횟수: ${s.usage.free.remaining ?? '-'}회 (사용 ${s.usage.free.used ?? 0}회) · 유료 잔여: ${s.usage.paid.remaining ?? '-'}회`,
            ];
            if (s.capacity) {
                lines.push(`오늘 무료 일일 풀: ${s.capacity.freeDailyUsed} / ${s.capacity.freeDailyLimit}회 (${pct(s.capacity.freeDailyUsed, s.capacity.freeDailyLimit)}) · 동시 한도: ${s.capacity.globalConcurrencyLimit}건`);
            }
            return lines.join('\n');
        }
        catch {
            return '';
        }
    }
    finish(ref, outcome) { this.tx(() => { this.readControl(); if (!SHA.test(ref) || !['success', 'unknown'].includes(outcome))
        fail(); const row = this.db.prepare('SELECT state FROM attempts WHERE ref=?').get(ref); if (!row)
        fail(); if (row.state === 'pending')
        this.db.prepare('UPDATE attempts SET state=? WHERE ref=?').run(outcome, ref); if (!this.autoPilot && (outcome === 'unknown' || row.state === 'unknown')) {
        this.db.prepare("UPDATE control SET held=1,reason='reconciliation_required',changed=? WHERE id=1").run(this.now());
        this.alert('reconciliation_required');
    } }); }
    erasureRows(accountId) {
        if (!boundedId(accountId))
            fail();
        const attempts = this.db.prepare('SELECT * FROM attempts WHERE account_id=? ORDER BY ref').all(accountId);
        for (const row of attempts) {
            if (!integer(row.amount) || row.amount < 1 || !integer(row.at_ms) || row.at_ms > this.now() || !SHA.test(row.fingerprint) || !['pending', 'success', 'unknown'].includes(row.state)
                || !['free', 'paid'].includes(row.pool) || !['free', 'real', 'test'].includes(row.funding) || (row.pool === 'free') !== (row.funding === 'free')
                || this.reference(accountId, row.job_id, row.operation) !== row.ref || row.kst_period !== this.period(row.at_ms).key || row.utc_month !== new Date(row.at_ms).toISOString().slice(0, 7) || row.utc_day !== new Date(row.at_ms).toISOString().slice(0, 10))
                fail();
        }
        const trials = this.db.prepare('SELECT * FROM trial_sessions WHERE account_id=? ORDER BY id').all(accountId);
        const audit = this.db.prepare('SELECT * FROM audit WHERE change_id IN (SELECT id FROM trial_sessions WHERE account_id=?) ORDER BY change_id').all(accountId);
        return { attempts, trials, audit };
    }
    /** Maintenance dry-run: no provider calls, identity fields, raw records or erasure. */
    deletionInventory(accountId) {
        return this.tx(() => {
            const c = this.readControl(), rows = this.erasureRows(accountId), blockers = [];
            if (rows.attempts.some(r => r.state === 'pending'))
                blockers.push('managed-budget-pending');
            if (rows.attempts.some(r => r.state === 'unknown'))
                blockers.push('managed-budget-unknown');
            if (rows.trials.some(r => r.state === 'active' && r.expires > this.now()))
                blockers.push('managed-budget-active-trial');
            if (!c.held)
                blockers.push('managed-budget-maintenance-hold-required');
            if (this.syncState().state !== 'idle')
                blockers.push('managed-budget-provider-sync-unresolved');
            return { scope: 'managed-ai-budget', count: rows.attempts.length + rows.trials.length + rows.audit.length, digest: hash([accountId, rows]), blockers };
        });
    }
    readErasure(operationId, expectedDigest) {
        if (!boundedId(operationId) || operationId.length < 16 || !SHA.test(expectedDigest))
            fail();
        const row = this.db.prepare('SELECT * FROM erasure_receipts WHERE operation_id=?').get(operationId);
        if (!row || row.source_digest !== expectedDigest || !integer(row.removed_rows) || !integer(row.archived_micros) || row.receipt_sha256 !== hash(['managed-budget-erasure-v1', operationId, expectedDigest, row.removed_rows, row.archived_micros]))
            fail();
        return { sourceDigest: row.source_digest, receiptSha256: row.receipt_sha256, removedRows: row.removed_rows, archivedMicros: row.archived_micros };
    }
    verifyErasure(operationId, expectedDigest) { return this.tx(() => { this.readControl(); return this.readErasure(operationId, expectedDigest); }); }
    /** Exact inventory under the operator's exclusive writer lease. Numerical costs
     * and rate windows survive; account/job/ref/fingerprint/trial rows do not. The
     * opaque receipt is for the erasure journal, not a persistent account tombstone. */
    eraseAccount(accountId, expectedDigest, operationId) {
        return this.tx(() => {
            this.readControl();
            if (!boundedId(operationId) || operationId.length < 16 || !SHA.test(expectedDigest))
                fail();
            const inventory = this.deletionInventory(accountId);
            if (this.db.prepare('SELECT 1 FROM erasure_receipts WHERE operation_id=?').get(operationId)) {
                if (inventory.count !== 0)
                    fail();
                return this.readErasure(operationId, expectedDigest);
            }
            if (inventory.blockers.length || inventory.digest !== expectedDigest)
                fail();
            const rows = this.erasureRows(accountId), total = safe(rows.attempts.reduce((sum, r) => sum + BigInt(r.amount), 0n));
            const groups = this.db.prepare('SELECT kst_period,utc_month,utc_day,pool,operation,funding,SUM(amount) amount,COUNT(*) attempt_count FROM attempts WHERE account_id=? GROUP BY kst_period,utc_month,utc_day,pool,operation,funding').all(accountId);
            for (const group of groups) {
                const keys = [group.kst_period, group.utc_month, group.utc_day, group.pool, group.operation, group.funding];
                const old = this.db.prepare('SELECT amount,attempt_count FROM settled_totals WHERE kst_period=? AND utc_month=? AND utc_day=? AND pool=? AND operation=? AND funding=?').get(...keys);
                if (!integer(group.amount) || !integer(group.attempt_count) || old && (!integer(old.amount) || !integer(old.attempt_count)))
                    fail();
                const amount = safe(BigInt(group.amount) + BigInt(old?.amount ?? 0)), count = safe(BigInt(group.attempt_count) + BigInt(old?.attempt_count ?? 0));
                this.db.prepare('INSERT OR REPLACE INTO settled_totals VALUES(?,?,?,?,?,?,?,?)').run(...keys, amount, count);
            }
            const first = rows.attempts.filter(r => r.pool === 'free').reduce((min, r) => Math.min(min, r.at_ms), Infinity);
            if (first > this.now() - 3600000 && first <= this.now()) {
                // Round expiry up to a minute: no per-account timestamp, at most 59.999 s
                // extra protection. Deletion can never free a signup slot early.
                const expiry = Math.ceil((first + 3600000) / 60000) * 60000;
                const old = this.db.prepare('SELECT account_count FROM signup_windows WHERE expires_ms=?').get(expiry)?.account_count ?? 0;
                if (!integer(old))
                    fail();
                this.db.prepare('INSERT OR REPLACE INTO signup_windows VALUES(?,?)').run(expiry, safe(BigInt(old) + 1n));
            }
            this.db.prepare('DELETE FROM audit WHERE change_id IN (SELECT id FROM trial_sessions WHERE account_id=?)').run(accountId);
            this.db.prepare('DELETE FROM trial_sessions WHERE account_id=?').run(accountId);
            this.db.prepare('DELETE FROM attempts WHERE account_id=?').run(accountId);
            const receipt = hash(['managed-budget-erasure-v1', operationId, expectedDigest, inventory.count, total]);
            this.db.prepare('INSERT INTO erasure_receipts VALUES(?,?,?,?,?)').run(operationId, expectedDigest, receipt, inventory.count, total);
            this.db.prepare("UPDATE control SET held=1,reason='reconciliation_required',revision=revision+1,project_at=NULL,changed=?,last_ms=? WHERE id=1").run(this.now(), this.now());
            return this.readErasure(operationId, expectedDigest);
        });
    }
    pendingAlerts() { return this.tx(() => { this.readControl(); return this.db.prepare("SELECT id,code,at_ms FROM alerts WHERE delivery='pending' ORDER BY at_ms LIMIT 20").all(); }); }
    finishAlert(id, sent) { this.tx(() => { this.readControl(); this.db.prepare("UPDATE alerts SET delivery=? WHERE id=? AND delivery='pending'").run(sent ? 'sent' : 'failed', id); }); }
    snapshot() {
        return this.tx(() => {
            const c = this.readControl(), v = this.calculate(c), n = this.now(), infra = this.infrastructure(), fresh = !!infra && infra.observedAtMs <= n && infra.expiresAtMs > n, currentTariff = this.tariffCurrent();
            let disk = { diskCapacityGb: null, diskUsedGb: null, diskAlert: 'unknown' };
            if (fresh)
                try {
                    disk = (0, adminMonitor_1.captureAdminDiskObservation)(infra, true);
                }
                catch { /* Optional display metrics do not authorize spending. */ }
            const count = (op) => safe(BigInt(this.db.prepare('SELECT COUNT(*) n FROM attempts WHERE kst_period=? AND operation=?').get(v.u.period.key, op).n) + BigInt(this.settledSum('attempt_count', 'kst_period=? AND operation=?', v.u.period.key, op)));
            const used = (pool) => safe(BigInt(this.db.prepare("SELECT COUNT(*) n FROM (SELECT DISTINCT account_id,job_id FROM attempts WHERE kst_period=? AND pool=? AND operation='answer_generation' AND state='success')").get(v.u.period.key, pool).n) + BigInt(this.settledSum('attempt_count', "kst_period=? AND pool=? AND operation='answer_generation'", v.u.period.key, pool)));
            const paidUsed = used('paid'), freeUsed = used('free');
            let ready = false;
            try {
                this.ready(c);
                ready = true;
            }
            catch { }
            return { policy: { revision: c.revision, totalMonthlyBudgetKrw: v.p.totalMonthlyBudgetKrw, freeMonthlyBudgetKrw: v.p.freeMonthlyBudgetKrw, safetyBufferBps: v.p.safetyBufferBps }, periodStartMs: v.u.period.start, periodEndMs: v.u.period.end, observedAtMs: n,
                limits: { expectedRevenueMicros: null, freeBudgetMicros: currentTariff ? v.freeCap : null, infrastructureMicros: infra?.monthlyEstimateMicros ?? null, safetyReserveMicros: currentTariff ? v.buffer : null, effectiveLimitMicros: currentTariff ? v.target : null, appliedServerLimitMicros: c.project_limit, appliedProjectLimitMicros: c.project_limit, serverAppliedAtMs: c.server_at, projectAppliedAtMs: c.project_at, projectStatus: currentTariff && c.project_at !== null && c.project_at <= n && n - c.project_at <= 900000 && c.project_month === v.u.month && c.project_limit !== null && c.project_limit >= v.target ? 'applied' : 'pending' },
                usage: { asrAttempts: count('transcription'), generationAttempts: count('answer_generation'), free: { used: freeUsed, remaining: v.l.freeAvailable, reserved: v.l.freeReserved }, paid: { used: paidUsed, remaining: v.l.paidAvailable, reserved: v.l.paidReserved }, ...(hasFunding(v.l) ? { paidReal: { used: null, remaining: v.l.paidRealAvailable + v.l.paidRealReserved, reserved: v.l.paidRealReserved }, paidTest: { used: null, remaining: v.l.paidTestAvailable + v.l.paidTestReserved, reserved: v.l.paidTestReserved }, paidUnknown: { used: null, remaining: v.l.paidUnknownAvailable + v.l.paidUnknownReserved, reserved: v.l.paidUnknownReserved } } : {}) },
                ...(this.capacity ? { capacity: this.capacity() } : {}),
                automation: { monthlyMaximumMicros: currentTariff ? v.ceiling : null, requiredMicros: currentTariff ? v.required : null, shortfallMicros: currentTariff ? Math.max(0, v.required - v.ceiling) : null, syncState: this.syncState().state,
                    trial: { state: v.t.state, budgetMicros: currentTariff ? v.trialCap : null, remainingMicros: currentTariff && v.t.active ? ceil(Math.max(0, Math.min(v.trialBase - v.trialSpent, v.trialMonthlyBase - v.u.trial)), 10000 + v.p.safetyBufferBps, 10000) : currentTariff ? 0 : null, expiresAtMs: v.t.row?.expires ?? null, projectedMicros: currentTariff ? ceil(v.trialRemaining, 10000 + v.p.safetyBufferBps, 10000) : null } },
                costs: { estimatedMicros: v.u.monthly, reservedMicros: v.u.pending, paidLiabilityMicros: currentTariff ? v.paidLiability : null, fxKrwPerUsdMicros: currentTariff ? this.tariff.fxKrwPerUsdMicros : null, testPurchaseProjectedMicros: currentTariff ? v.testPurchaseProjectedMicros : null }, infrastructure: { status: !infra ? 'unavailable' : fresh ? 'fresh' : 'stale', monthlyEstimateMicros: infra?.monthlyEstimateMicros ?? null, observedAtMs: infra?.observedAtMs ?? null, expiresAtMs: infra?.expiresAtMs ?? null, ...disk },
                control: { state: ready ? 'running' : c.reason === 'manual_stop' ? 'stopped' : 'held', reason: ready ? 'none' : c.reason === 'manual_stop' ? 'manual_stop' : !currentTariff ? 'reconciliation_required' : !fresh ? 'infrastructure_stale' : c.reason === 'none' ? 'provider_unavailable' : c.reason, changedAtMs: c.changed },
                alerts: this.db.prepare('SELECT code,delivery,at_ms FROM alerts ORDER BY at_ms DESC LIMIT 20').all().map(a => ({ code: a.code, delivery: a.delivery, occurredAtMs: a.at_ms })) };
        });
    }
    close() { this.db.close(); this.poisoned = true; }
}
exports.ManagedAiBudget = ManagedAiBudget;
