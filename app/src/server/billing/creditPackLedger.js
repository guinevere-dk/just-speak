"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteCreditPackLedger = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const allowancePolicy_1 = require("../../commerce/billing/allowancePolicy");
const kstFreeAllowancePolicy_1 = require("../../commerce/billing/kstFreeAllowancePolicy");
const creditPacks_1 = require("../../commerce/billing/creditPacks");
const playPublisher_1 = require("./playPublisher");
const privateStoreCleanup_1 = require("../accounts/privateStoreCleanup");
const contracts_1 = require("../../commerce/billing/contracts");
const APP_ID = 0x5643504b;
const SQL = {
    credit_accounts: `CREATE TABLE credit_accounts(account_id TEXT PRIMARY KEY NOT NULL,enrolled_at INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0)`,
    credit_purchases: `CREATE TABLE credit_purchases(purchase_ref TEXT PRIMARY KEY NOT NULL,account_id TEXT NOT NULL REFERENCES credit_accounts(account_id),product_id TEXT NOT NULL,credits INTEGER NOT NULL CHECK(credits IN(5,15,30)),created_at INTEGER NOT NULL,encrypted_token BLOB NOT NULL,consumed INTEGER NOT NULL CHECK(consumed IN(0,1)),contract TEXT NOT NULL)`,
    credit_revocations: `CREATE TABLE credit_revocations(purchase_ref TEXT PRIMARY KEY NOT NULL,revoked_at INTEGER NOT NULL)`,
    credit_jobs: `CREATE TABLE credit_jobs(account_id TEXT NOT NULL REFERENCES credit_accounts(account_id),job_id TEXT NOT NULL,period_id TEXT NOT NULL,purchase_ref TEXT REFERENCES credit_purchases(purchase_ref),fingerprint TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN('reserved','committed','released')),result_id TEXT UNIQUE,result_sha256 TEXT,PRIMARY KEY(account_id,job_id),CHECK((state='committed' AND result_id IS NOT NULL AND result_sha256 IS NOT NULL) OR (state!='committed' AND result_id IS NULL AND result_sha256 IS NULL)))`,
};
const RECOVERY_SQL = `CREATE TABLE credit_recoveries(purchase_ref TEXT PRIMARY KEY NOT NULL,encrypted_token BLOB NOT NULL,state TEXT NOT NULL CHECK(state IN('retry','pending','blocked','purchased','canceled')),reason TEXT NOT NULL,last_attempt INTEGER NOT NULL)`;
const FREE_SQL = {
    credit_free_policy: `CREATE TABLE credit_free_policy(id INTEGER PRIMARY KEY CHECK(id=1),kind TEXT NOT NULL CHECK(kind='kst-calendar-v1'),cutover_at INTEGER NOT NULL,last_ms INTEGER NOT NULL)`,
    credit_free_windows: `CREATE TABLE credit_free_windows(account_id TEXT NOT NULL REFERENCES credit_accounts(account_id) ON DELETE CASCADE,period_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('bridge','calendar')),starts_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,credits INTEGER NOT NULL CHECK(credits=3),PRIMARY KEY(account_id,period_id),CHECK(expires_at>starts_at))`,
};
const validId = (v) => typeof v === 'string' && /^[A-Za-z0-9_:-]{1,160}$/.test(v);
const deletionHash = (value) => (0, crypto_1.createHash)('sha256').update(JSON.stringify(value)).digest('hex');
const CONTRACT_KEYS = 'catalogPriceKrw,credits,orderId,productId,purchaseCompletionTime,recordedAtMs,terms,version';
const ORIGIN_CONTRACT_KEYS = 'catalogPriceKrw,credits,orderId,productId,purchaseCompletionTime,purchaseOrigin,recordedAtMs,terms,version';
const contractShape = (contract) => !!contract && typeof contract === 'object' && !Array.isArray(contract)
    && (Object.keys(contract).sort().join(',') === CONTRACT_KEYS || Object.keys(contract).sort().join(',') === ORIGIN_CONTRACT_KEYS && ['real', 'test'].includes(contract.purchaseOrigin));
/** Only the server's complete verified contract records funding origin. Legacy
 * bytes stay unknown, including when the same purchase is verified again. */
function purchaseOrigin(p) {
    let c;
    try {
        c = JSON.parse(p.contract);
    }
    catch {
        return 'unknown';
    }
    if (!contractShape(c) || !['real', 'test'].includes(c.purchaseOrigin) || c.version !== creditPacks_1.CREDIT_PACK_TERMS_VERSION || JSON.stringify(c.terms) !== JSON.stringify(creditPacks_1.CREDIT_PACK_TERMS)
        || c.productId !== p.product_id || c.credits !== p.credits || c.catalogPriceKrw !== (0, creditPacks_1.storeProduct)(p.product_id)?.priceKrw
        || typeof c.orderId !== 'string' || !c.orderId.length || c.orderId.length > 256 || /[\x00-\x20\x7f]/.test(c.orderId)
        || typeof c.purchaseCompletionTime !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(c.purchaseCompletionTime)
        || !Number.isSafeInteger(Date.parse(c.purchaseCompletionTime)) || Date.parse(c.purchaseCompletionTime) < 0
        || !Number.isSafeInteger(c.recordedAtMs) || c.recordedAtMs < Date.parse(c.purchaseCompletionTime) || c.recordedAtMs > p.created_at)
        return 'unknown';
    return c.purchaseOrigin;
}
/** Separate durable server DB. Old allowance/token stores stay intact. The first
 * authenticated enrollment imports free history once; paid history requires an
 * explicit migration decision. Purchase grant + encrypted consume retry + terms
 * receipt commit atomically before the external consume call. */
class SqliteCreditPackLedger {
    now;
    legacy;
    allowExpiredPaidHistory;
    model = 'credit-packs';
    db;
    key;
    freePolicy;
    constructor(path, rootPath, encryptionKey, now = Date.now, legacy, allowExpiredPaidHistory = false, freePolicy) {
        this.now = now;
        this.legacy = legacy;
        this.allowExpiredPaidHistory = allowExpiredPaidHistory;
        this.freePolicy = freePolicy === undefined ? undefined : (0, kstFreeAllowancePolicy_1.captureKstFreeAllowancePolicy)(freePolicy);
        const root = (0, path_1.resolve)(rootPath), file = (0, path_1.resolve)(path);
        const privateMode = (s) => process.platform !== 'win32' && ((s.mode & 0o077) !== 0 || typeof process.getuid === 'function' && s.uid !== process.getuid());
        const unsafe = (p) => { try {
            const s = (0, fs_1.lstatSync)(p);
            return !s.isFile() || s.isSymbolicLink() || s.nlink !== 1 || privateMode(s);
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
            return false;
        } };
        if (!(0, path_1.isAbsolute)(path) || !(0, path_1.isAbsolute)(rootPath) || root === (0, path_1.parse)(root).root || (0, path_1.basename)(file) !== 'credit-packs.sqlite' || (0, path_1.dirname)(file) !== root || (0, fs_1.realpathSync)(root) !== root || ['', '-wal', '-shm', '-journal'].some(s => unsafe(file + s)))
            throw Error('INVALID_CREDIT_PACK_PATH');
        if (privateMode((0, fs_1.lstatSync)(root)))
            throw Error('INVALID_CREDIT_PACK_PATH');
        if (!Buffer.isBuffer(encryptionKey) || encryptionKey.length !== 32)
            throw Error('BILLING_KEY_REQUIRED');
        try {
            const fd = (0, fs_1.openSync)(file, fs_1.constants.O_CREAT | fs_1.constants.O_EXCL | fs_1.constants.O_WRONLY | fs_1.constants.O_NOFOLLOW, 0o600);
            (0, fs_1.closeSync)(fd);
        }
        catch (e) {
            if (e.code !== 'EEXIST')
                throw e;
        }
        if (unsafe(file))
            throw Error('INVALID_CREDIT_PACK_PATH');
        this.key = Buffer.from(encryptionKey);
        this.db = new better_sqlite3_1.default(file);
        try {
            this.db.pragma('busy_timeout=5000');
            this.db.pragma('foreign_keys=ON');
            this.db.transaction(() => {
                const rows = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                const app = this.db.pragma('application_id', { simple: true }), version = this.db.pragma('user_version', { simple: true });
                if (app === 0 && version === 0 && !rows.length) {
                    Object.values(SQL).forEach(s => this.db.exec(s));
                    this.db.pragma(`application_id=${APP_ID}`);
                    this.db.pragma('user_version=1');
                }
                else {
                    const expected = version === 3 ? { ...SQL, credit_recoveries: RECOVERY_SQL, ...FREE_SQL } : version === 2 ? { ...SQL, credit_recoveries: RECOVERY_SQL } : SQL;
                    if (app !== APP_ID || ![1, 2, 3].includes(Number(version)) || rows.length !== Object.keys(expected).length || !rows.every(r => r.type === 'table' && Object.hasOwn(expected, r.name) && r.sql.replace(/\s+/g, ' ').trim() === expected[r.name].replace(/\s+/g, ' ').trim()))
                        throw Error('NOT_CREDIT_PACK_DATABASE');
                }
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok' || this.db.pragma('foreign_key_check').length)
                    throw Error('CREDIT_PACK_INTEGRITY_FAILED');
                if (this.db.pragma('user_version', { simple: true }) === 1) {
                    this.db.exec(RECOVERY_SQL);
                    this.db.pragma('user_version=2');
                }
                if (this.freePolicy && this.db.pragma('user_version', { simple: true }) === 2) {
                    const n = this.now();
                    if (this.freePolicy.cutoverAtMs !== (0, kstFreeAllowancePolicy_1.nextKstMonthStart)(n))
                        throw Error('CREDIT_FREE_CUTOVER_MUST_BE_NEXT_MONTH');
                    Object.values(FREE_SQL).forEach(sql => this.db.exec(sql));
                    this.db.prepare('INSERT INTO credit_free_policy VALUES(1,?,?,?)').run(this.freePolicy.kind, this.freePolicy.cutoverAtMs, n);
                    this.db.pragma('user_version=3');
                }
                this.assertFreePolicy();
            }).immediate();
            this.db.pragma('journal_mode=WAL');
            this.db.pragma('synchronous=FULL');
            this.db.pragma('secure_delete=ON');
        }
        catch (e) {
            this.db.close();
            this.key.fill(0);
            throw e;
        }
    }
    assertFreePolicy() {
        const version = this.db.pragma('user_version', { simple: true });
        if (version !== (this.freePolicy ? 3 : 2))
            throw Error('CREDIT_FREE_POLICY_REQUIRED');
        if (this.freePolicy) {
            const row = this.db.prepare('SELECT kind,cutover_at,last_ms FROM credit_free_policy WHERE id=1').get();
            if (!row || row.kind !== this.freePolicy.kind || row.cutover_at !== this.freePolicy.cutoverAtMs || !Number.isSafeInteger(row.last_ms) || row.last_ms < 0)
                throw Error('CREDIT_FREE_POLICY_MISMATCH');
            return row.last_ms;
        }
        return 0;
    }
    time() { const n = this.now(), last = this.assertFreePolicy(); if (!Number.isSafeInteger(n) || n < last)
        throw Error('ALLOWANCE_CLOCK_INVALID'); return n; }
    account(p) { const a = p.account, n = this.time(); if (a.kind !== 'signed_in' || !validId(a.identity.accountId) || !a.identity.subject || !['firebase', 'google'].includes(a.identity.provider) || !validId(a.session.sessionId) || a.session.accountId !== a.identity.accountId || a.session.revoked !== false || !Number.isSafeInteger(a.session.expiresAtMs) || a.session.expiresAtMs <= n)
        throw Error('ACCOUNT_REQUIRED'); return a.identity.accountId; }
    owner(account) { this.assertFreePolicy(); const r = this.db.prepare('SELECT * FROM credit_accounts WHERE account_id=?').get(account); if (!r)
        throw Error('ACCOUNT_REQUIRED'); return r; }
    job(account, id) { this.assertFreePolicy(); return this.db.prepare('SELECT * FROM credit_jobs WHERE account_id=? AND job_id=?').get(account, id); }
    count(sql, ...args) { this.assertFreePolicy(); return this.db.prepare(sql).get(...args).n; }
    crypt(token, ref, account) { const iv = (0, crypto_1.randomBytes)(12), cipher = (0, crypto_1.createCipheriv)('aes-256-gcm', this.key, iv); cipher.setAAD(Buffer.from(JSON.stringify([ref, account]))); return Buffer.concat([iv, ...this.encryptParts(cipher, token)]); }
    encryptParts(cipher, token) { const body = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]); return [cipher.getAuthTag(), body]; }
    decrypt(r) { try {
        const d = (0, crypto_1.createDecipheriv)('aes-256-gcm', this.key, r.encrypted_token.subarray(0, 12));
        d.setAAD(Buffer.from(JSON.stringify([r.purchase_ref, r.account_id])));
        d.setAuthTag(r.encrypted_token.subarray(12, 28));
        return Buffer.concat([d.update(r.encrypted_token.subarray(28)), d.final()]).toString('utf8');
    }
    catch {
        throw Error('BILLING_STORAGE_UNAVAILABLE');
    } }
    enroll(p) {
        const account = this.account(p);
        if (this.db.prepare('SELECT 1 FROM credit_accounts WHERE account_id=?').get(account))
            return;
        const source = this.legacy?.creditMigration(p, this.allowExpiredPaidHistory);
        this.db.transaction(() => {
            if (this.db.prepare('SELECT 1 FROM credit_accounts WHERE account_id=?').get(account))
                return;
            this.db.prepare('INSERT INTO credit_accounts VALUES(?,?,0)').run(account, source?.enrolledAtMs ?? this.time());
            for (const j of source?.jobs ?? [])
                this.db.prepare('INSERT INTO credit_jobs VALUES(?,?,?,?,?,?,?,?,?)').run(account, j.job_id, j.period_id, null, j.fingerprint, 0, j.state, j.result_id, j.result_sha256);
        }).immediate();
    }
    freeWindows(account, n) {
        const enrolled = this.owner(account).enrolled_at, policy = this.freePolicy;
        const period = policy && n >= policy.cutoverAtMs ? (0, kstFreeAllowancePolicy_1.kstFreeAllowancePeriod)(n) : (0, allowancePolicy_1.freeAllowancePeriod)(enrolled, n);
        let windows = [{ ...period, credits: 3 }];
        if (policy) {
            this.db.prepare('UPDATE credit_free_policy SET last_ms=? WHERE id=1').run(n);
            if (n >= policy.cutoverAtMs) {
                if (enrolled < policy.cutoverAtMs) {
                    const old = (0, allowancePolicy_1.freeAllowancePeriod)(enrolled, policy.cutoverAtMs - 1);
                    // The original quota and original jobs describe the actual old balance.
                    // Never mint three extra credits or rewrite a running job's period.
                    if (old.expiresAtMs > n)
                        this.db.prepare("INSERT OR IGNORE INTO credit_free_windows VALUES(?,?,'bridge',?,?,3)").run(account, old.periodId, old.startsAtMs, old.expiresAtMs);
                }
                this.db.prepare("INSERT OR IGNORE INTO credit_free_windows VALUES(?,?,'calendar',?,?,3)").run(account, period.periodId, period.startsAtMs, period.expiresAtMs);
                windows = this.db.prepare('SELECT period_id AS periodId,starts_at AS startsAtMs,expires_at AS expiresAtMs,credits FROM credit_free_windows WHERE account_id=? AND starts_at<=? AND expires_at>? ORDER BY expires_at,period_id').all(account, n, n);
            }
        }
        const measured = windows.map(w => {
            const used = this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NULL AND period_id=? AND state='committed'", account, w.periodId);
            const reserved = this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NULL AND period_id=? AND state='reserved'", account, w.periodId);
            return { ...w, remaining: Math.max(0, w.credits - used), reserved, available: Math.max(0, w.credits - used - reserved) };
        });
        return { period, windows: measured, nextRenewalAtMs: policy && n < policy.cutoverAtMs ? Math.min(period.expiresAtMs, policy.cutoverAtMs) : period.expiresAtMs };
    }
    balances(account, n = this.time()) {
        const { period, windows, nextRenewalAtMs } = this.freeWindows(account, n);
        const freeReserved = windows.reduce((sum, w) => sum + w.reserved, 0), freeAvailable = windows.reduce((sum, w) => sum + w.available, 0);
        const purchased = this.count('SELECT COALESCE(SUM(credits),0) n FROM credit_purchases WHERE account_id=? AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations)', account);
        const paidUsed = this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NOT NULL AND state='committed'", account);
        const paidReserved = this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NOT NULL AND state='reserved' AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations)", account);
        return { period, windows, nextRenewalAtMs, purchased, free: windows.reduce((sum, w) => sum + w.remaining, 0), freeAvailable, freeTotal: windows.reduce((sum, w) => sum + w.credits, 0), paid: Math.max(0, purchased - paidUsed), debt: Math.max(0, paidUsed - purchased), freeReserved, paidReserved };
    }
    status(p) { return this.db.transaction(() => { const b = this.balances(this.account(p)), remaining = b.free + b.paid, available = b.freeAvailable + Math.max(0, b.paid - b.paidReserved); return { model: this.model, plan: b.paid > 0 ? 'paid' : 'free', total: b.freeTotal + b.purchased, remaining, renewsAtMs: b.nextRenewalAtMs, exhausted: available === 0, freeRemaining: b.free, purchasedRemaining: b.paid, reserved: b.freeReserved + b.paidReserved, available, refundDebt: b.debt }; }).immediate(); }
    /** Internal aggregate only. No subject, token, contract or result identity leaves it.
     * The optional filter is trusted server admission state, never request input. */
    liabilitySnapshot(eligible) { return this.liabilities(eligible, false); }
    /** Funding is server-only operational attribution, not revenue or a client
     * balance. All three buckets sum to the unchanged customer paid liability. */
    fundingSnapshot(eligible) { return this.liabilities(eligible, true); }
    liabilities(eligible, funding) {
        return this.db.transaction(() => {
            const n = this.time(), rows = this.db.prepare('SELECT account_id FROM credit_accounts ORDER BY account_id').all();
            const accounts = rows.filter(r => eligible === undefined || (typeof eligible === 'function' ? eligible(r.account_id) : eligible.has(r.account_id)));
            const result = { asOfMs: n, accounts: accounts.length, freeAvailable: 0, freeReserved: 0, paidAvailable: 0, paidReserved: 0, refundDebt: 0, nextRenewalAtMs: null };
            const sources = { paidRealAvailable: 0, paidRealReserved: 0, paidTestAvailable: 0, paidTestReserved: 0, paidUnknownAvailable: 0, paidUnknownReserved: 0 };
            for (const { account_id: account } of accounts) {
                const b = this.balances(account, n);
                result.freeAvailable += b.freeAvailable;
                result.freeReserved += this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NULL AND state='reserved'", account);
                result.paidAvailable += Math.max(0, b.paid - b.paidReserved);
                result.paidReserved += b.paidReserved;
                result.refundDebt += b.debt;
                result.nextRenewalAtMs = result.nextRenewalAtMs === null ? b.nextRenewalAtMs : Math.min(result.nextRenewalAtMs, b.nextRenewalAtMs);
                if (funding) {
                    const split = this.fundingForAccount(account, Math.max(0, b.paid - b.paidReserved), b.paidReserved);
                    for (const k of Object.keys(sources))
                        sources[k] += split[k];
                }
            }
            if ([...Object.values(result), ...Object.values(sources)].some(v => v !== null && (!Number.isSafeInteger(v) || v < 0)))
                throw Error('CREDIT_LIABILITY_OVERFLOW');
            return funding ? { ...result, ...sources } : result;
        }).immediate();
    }
    fundingForAccount(account, available, reserved) {
        const buckets = { real: { available: 0, reserved: 0 }, test: { available: 0, reserved: 0 }, unknown: { available: 0, reserved: 0 } };
        const purchases = this.db.prepare(`SELECT p.product_id,p.credits,p.created_at,p.contract,
      (SELECT COUNT(*) FROM credit_jobs j WHERE j.purchase_ref=p.purchase_ref AND j.state='committed') used,
      (SELECT COUNT(*) FROM credit_jobs j WHERE j.purchase_ref=p.purchase_ref AND j.state='reserved') reserved
      FROM credit_purchases p WHERE p.account_id=? AND p.purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations)`).all(account);
        for (const p of purchases) {
            const bucket = buckets[purchaseOrigin(p)];
            bucket.available += Math.max(0, p.credits - p.used - p.reserved);
            bucket.reserved += p.reserved;
        }
        const gross = Object.values(buckets).reduce((sum, b) => sum + b.available, 0), held = Object.values(buckets).reduce((sum, b) => sum + b.reserved, 0);
        if (gross < available || held !== reserved)
            throw Error('CREDIT_FUNDING_INCONSISTENT');
        let offset = gross - available;
        // Refund offsets reduce real funding first. Adding test/unknown purchases
        // cannot restore real funding displaced by previously consumed refunds.
        for (const origin of ['real', 'unknown', 'test']) {
            const take = Math.min(offset, buckets[origin].available);
            buckets[origin].available -= take;
            offset -= take;
        }
        if (offset !== 0)
            throw Error('CREDIT_FUNDING_INCONSISTENT');
        return { paidRealAvailable: buckets.real.available, paidRealReserved: buckets.real.reserved, paidTestAvailable: buckets.test.available, paidTestReserved: buckets.test.reserved, paidUnknownAvailable: buckets.unknown.available, paidUnknownReserved: buckets.unknown.reserved };
    }
    /** Server-only cost attribution; no principal/session fabrication or key access. */
    reservationForCost(accountId, jobId) {
        this.time();
        if (!validId(accountId) || !validId(jobId))
            throw Error('INVALID_ALLOWANCE_JOB');
        const row = this.job(accountId, jobId);
        if (!row)
            return null;
        if (row.purchase_ref === null)
            return { pool: 'free', reserved: row.state === 'reserved' };
        const purchase = this.db.prepare('SELECT product_id,credits,created_at,contract FROM credit_purchases WHERE purchase_ref=?').get(row.purchase_ref);
        if (!purchase)
            throw Error('CREDIT_FUNDING_INCONSISTENT');
        return { pool: 'paid', reserved: row.state === 'reserved', origin: purchaseOrigin(purchase) };
    }
    grant(p, token, productId, contract) { return this.grantForAccount(this.account(p), token, productId, contract); }
    /** Server-resolved active identity only; never invent a session or enroll here. */
    grantForAccount(account, token, productId, contract) {
        if (!validId(account) || !(0, contracts_1.isPurchaseToken)(token))
            throw Error('ACCOUNT_REQUIRED');
        const ref = (0, playPublisher_1.purchaseReference)(token), prod = (0, creditPacks_1.storeProduct)(productId), grantCredits = (0, creditPacks_1.creditPack)(productId)?.credits ?? prod?.grants.aiCredits ?? 0;
        if (!prod || !grantCredits || typeof contract !== 'string' || contract.length > 16384)
            throw Error('PURCHASE_PRODUCT_MISMATCH');
        return this.db.transaction(() => {
            this.owner(account);
            if (this.purchaseBlocked(ref))
                throw Error('PURCHASE_REVOKED');
            const old = this.db.prepare('SELECT * FROM credit_purchases WHERE purchase_ref=?').get(ref);
            if (old) {
                if (old.account_id !== account)
                    throw Error('PURCHASE_ACCOUNT_MISMATCH');
                if (old.product_id !== productId)
                    throw Error('PURCHASE_PRODUCT_MISMATCH');
                return false;
            }
            this.db.prepare('INSERT INTO credit_purchases VALUES(?,?,?,?,?,?,0,?)').run(ref, account, productId, grantCredits, this.time(), this.crypt(token, ref, account), contract);
            return true;
        }).immediate();
    }
    boundOwner(token) { return this.db.prepare('SELECT account_id FROM credit_purchases WHERE purchase_ref=?').get((0, playPublisher_1.purchaseReference)(token))?.account_id ?? null; }
    boundOwnerByRef(ref) { return this.db.prepare('SELECT account_id FROM credit_purchases WHERE purchase_ref=?').get(ref)?.account_id ?? null; }
    grantAppleForAccount(account, ref, transactionId, productId, contract) {
        if (!validId(account) || !/^apple_[a-f0-9]{64}$/.test(ref) || typeof transactionId !== 'string' || !transactionId.length || transactionId.length > 128)
            throw Error('ACCOUNT_REQUIRED');
        const prod = (0, creditPacks_1.storeProduct)(productId), grantCredits = (0, creditPacks_1.creditPack)(productId)?.credits ?? prod?.grants.aiCredits ?? 0;
        if (!prod || !grantCredits || typeof contract !== 'string' || contract.length > 16384)
            throw Error('PURCHASE_PRODUCT_MISMATCH');
        return this.db.transaction(() => {
            this.owner(account);
            if (this.purchaseBlocked(ref))
                throw Error('PURCHASE_REVOKED');
            const old = this.db.prepare('SELECT * FROM credit_purchases WHERE purchase_ref=?').get(ref);
            if (old) {
                if (old.account_id !== account)
                    throw Error('PURCHASE_ACCOUNT_MISMATCH');
                if (old.product_id !== productId)
                    throw Error('PURCHASE_PRODUCT_MISMATCH');
                return false;
            }
            this.db.prepare('INSERT INTO credit_purchases VALUES(?,?,?,?,?,?,1,?)').run(ref, account, productId, grantCredits, this.time(), this.crypt(transactionId, ref, account), contract);
            return true;
        }).immediate();
    }
    isEnrolled(account) { this.assertFreePolicy(); return !!this.db.prepare('SELECT 1 FROM credit_accounts WHERE account_id=?').get(account); }
    discoverPurchase(token) {
        if (!(0, contracts_1.isPurchaseToken)(token))
            throw Error('INVALID_PURCHASE_TOKEN');
        const ref = (0, playPublisher_1.purchaseReference)(token);
        this.db.transaction(() => {
            // A deleted/refunded token must never reintroduce encrypted personal input.
            if (this.purchaseBlocked(ref))
                return;
            this.db.prepare("INSERT OR IGNORE INTO credit_recoveries VALUES(?,?,'retry','DISCOVERED',0)").run(ref, this.crypt(token, ref, 'recovery-inbox'));
        }).immediate();
    }
    recordRecovery(ref, state, reason) {
        if (!/^[A-Z_]{1,80}$/.test(reason))
            throw Error('INVALID_RECOVERY_REASON');
        if (this.purchaseBlocked(ref)) {
            state = 'canceled';
            reason = 'PURCHASE_REVOKED';
        }
        // Monotonic queue position prevents unresolved entries starving later purchases.
        this.db.prepare('UPDATE credit_recoveries SET state=?,reason=?,last_attempt=(SELECT COALESCE(MAX(last_attempt),0)+1 FROM credit_recoveries) WHERE purchase_ref=?').run(state, reason, ref);
    }
    pendingRecoveries() { return this.db.prepare("SELECT purchase_ref,encrypted_token FROM credit_recoveries WHERE purchase_ref LIKE 'play_%' AND state IN('retry','pending','blocked') ORDER BY last_attempt,purchase_ref LIMIT 100").all().map(r => ({ purchaseRef: r.purchase_ref, token: this.decrypt({ ...r, account_id: 'recovery-inbox' }) })); }
    recoveryDiagnostics() { return this.db.prepare('SELECT purchase_ref AS purchaseRef,state,reason FROM credit_recoveries ORDER BY last_attempt,purchase_ref').all(); }
    hasPurchase(ref) { return !!this.db.prepare('SELECT 1 FROM credit_purchases WHERE purchase_ref=?').get(ref); }
    isConsumed(ref) { return this.db.prepare('SELECT consumed FROM credit_purchases WHERE purchase_ref=?').get(ref)?.consumed === 1; }
    activePaidAccountCount() { return this.count("SELECT COUNT(*) n FROM credit_accounts a WHERE (SELECT COALESCE(SUM(credits),0) FROM credit_purchases p WHERE p.account_id=a.account_id AND p.purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations))>(SELECT COUNT(*) FROM credit_jobs j WHERE j.account_id=a.account_id AND j.purchase_ref IS NOT NULL AND j.state='committed')"); }
    purchaseBlocked(ref, _period) { this.assertFreePolicy(); return !!this.db.prepare('SELECT 1 FROM credit_revocations WHERE purchase_ref=?').get(ref); }
    consumed(ref) { this.assertFreePolicy(); this.db.prepare('UPDATE credit_purchases SET consumed=1 WHERE purchase_ref=?').run(ref); }
    pendingConsumptions(undiscoveredOnly = false) { return this.db.prepare(`SELECT * FROM credit_purchases WHERE purchase_ref LIKE 'play_%' AND consumed=0 AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations) ${undiscoveredOnly ? 'AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_recoveries)' : ''} ORDER BY created_at,purchase_ref LIMIT 100`).all().map(r => ({ purchaseRef: r.purchase_ref, accountId: r.account_id, productId: r.product_id, token: this.decrypt(r) })); }
    purchases(p) { return this.db.prepare('SELECT * FROM credit_purchases WHERE account_id=? ORDER BY created_at DESC LIMIT 100').all(this.account(p)).map(r => ({ purchaseRef: r.purchase_ref, productId: r.product_id, state: this.purchaseBlocked(r.purchase_ref) ? 'canceled' : 'purchased', consumptionPending: r.consumed === 0 && !this.purchaseBlocked(r.purchase_ref) })); }
    receipts(p) { return this.db.prepare('SELECT purchase_ref AS purchaseRef,product_id AS productId,credits,created_at AS purchasedAtMs,contract FROM credit_purchases WHERE account_id=? ORDER BY created_at DESC LIMIT 100').all(this.account(p)); }
    revokePurchase(ref, _period) { if (!/^(?:play|apple)_[a-f0-9]{64}$/.test(ref))
        throw Error('ALLOWANCE_EVIDENCE_INVALID'); this.db.transaction(() => { this.db.prepare('INSERT OR IGNORE INTO credit_revocations VALUES(?,?)').run(ref, this.time()); this.db.prepare("UPDATE credit_jobs SET state='released' WHERE purchase_ref=? AND state='reserved'").run(ref); this.recordRecovery(ref, 'canceled', 'PURCHASE_REVOKED'); }).immediate(); }
    reserve(p, jobId, fingerprint) {
        if (!validId(jobId) || !/^[a-f0-9]{64}$/.test(fingerprint))
            throw Error('INVALID_ALLOWANCE_JOB');
        return this.db.transaction(() => {
            const account = this.account(p), old = this.job(account, jobId);
            if (old) {
                if (old.fingerprint !== fingerprint)
                    throw Error('IDEMPOTENCY_CONFLICT');
                return { kind: 'replay', state: old.state, resultId: old.result_id };
            }
            const b = this.balances(account);
            let ref = null, period = b.windows.find(w => w.available > 0)?.periodId ?? b.period.periodId;
            if (b.freeAvailable <= 0) {
                if (b.paid - b.paidReserved <= 0)
                    throw Error('ALLOWANCE_EXHAUSTED');
                const r = this.db.prepare("SELECT p.purchase_ref FROM credit_purchases p WHERE p.account_id=? AND p.purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations) AND p.credits>(SELECT COUNT(*) FROM credit_jobs j WHERE j.purchase_ref=p.purchase_ref AND j.state!='released') ORDER BY p.created_at,p.purchase_ref LIMIT 1").get(account);
                if (!r)
                    throw Error('ALLOWANCE_EXHAUSTED');
                ref = r.purchase_ref;
                period = 'pack:' + ref;
            }
            this.db.prepare('INSERT INTO credit_jobs VALUES(?,?,?,?,?,?,\'reserved\',NULL,NULL)').run(account, jobId, period, ref, fingerprint, this.owner(account).revision);
            return { kind: 'admitted', state: 'reserved', resultId: null };
        }).immediate();
    }
    jobInfo(p, jobId) { const j = this.job(this.account(p), jobId); return j ? { ...j, purchaseRef: j.purchase_ref } : null; }
    /** Internal reconciliation only: callers first persist an immutable result-store decision. */
    jobForSettlement(accountId, jobId) {
        if (!validId(accountId) || !validId(jobId))
            throw Error('INVALID_ALLOWANCE_JOB');
        const j = this.job(accountId, jobId);
        return j ? { ...j, accountId, jobId, purchaseRef: j.purchase_ref } : null;
    }
    reservedJobs(after, limit = 100) {
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || after !== undefined && !/^[A-Za-z0-9_:-]{1,160}\|[A-Za-z0-9_:-]{1,160}$/.test(after))
            throw Error('INVALID_ALLOWANCE_JOB');
        return this.db.prepare("SELECT account_id AS accountId,job_id AS jobId FROM credit_jobs WHERE state='reserved' AND (account_id || '|' || job_id)>? ORDER BY account_id || '|' || job_id LIMIT ?").all(after ?? '', limit);
    }
    /** No session fabrication and no new credit: settle the original reservation once.
     * A tombstone/revision fence wins over a late successful result. Existing terminal
     * states are immutable even when two workers replay opposite decisions. */
    settleJob(accountId, jobId, decision, resultId, sha256) {
        if (!validId(accountId) || !validId(jobId) || !['commit', 'release'].includes(decision))
            throw Error('INVALID_ALLOWANCE_JOB');
        return this.db.transaction(() => {
            const j = this.job(accountId, jobId);
            if (!j)
                return 'missing';
            if (j.state === 'released')
                return 'released';
            if (decision === 'commit' && (!/^res_[a-f0-9]{32}$/.test(resultId ?? '') || !/^[a-f0-9]{64}$/.test(sha256 ?? '')))
                throw Error('INVALID_RESULT_RECEIPT');
            if (j.state === 'committed') {
                if (decision === 'commit' && (j.result_id !== resultId || j.result_sha256 !== sha256))
                    throw Error('RESULT_IDEMPOTENCY_CONFLICT');
                return 'committed';
            }
            const revoked = j.purchase_ref !== null && this.purchaseBlocked(j.purchase_ref);
            if (decision === 'release' || revoked || j.revision !== this.owner(accountId).revision) {
                this.db.prepare("UPDATE credit_jobs SET state='released' WHERE account_id=? AND job_id=? AND state='reserved'").run(accountId, jobId);
                return 'released';
            }
            this.db.prepare("UPDATE credit_jobs SET state='committed',result_id=?,result_sha256=? WHERE account_id=? AND job_id=? AND state='reserved'").run(resultId, sha256, accountId, jobId);
            return 'committed';
        }).immediate();
    }
    assertReserved(p, jobId) { const account = this.account(p), j = this.job(account, jobId); if (!j || j.state !== 'reserved' || j.revision !== this.owner(account).revision || j.purchase_ref && this.purchaseBlocked(j.purchase_ref))
        throw Error('ALLOWANCE_ADMISSION_STALE'); }
    complete(p, jobId, resultId, sha256) { if (!/^res_[a-f0-9]{32}$/.test(resultId) || !/^[a-f0-9]{64}$/.test(sha256))
        throw Error('INVALID_RESULT_RECEIPT'); return this.db.transaction(() => { const account = this.account(p), j = this.job(account, jobId); if (!j)
        throw Error('UNKNOWN_JOB'); if (j.state === 'committed') {
        if (j.result_id !== resultId || j.result_sha256 !== sha256)
            throw Error('RESULT_IDEMPOTENCY_CONFLICT');
        return { resultId };
    } this.assertReserved(p, jobId); this.db.prepare("UPDATE credit_jobs SET state='committed',result_id=?,result_sha256=? WHERE account_id=? AND job_id=?").run(resultId, sha256, account, jobId); return { resultId }; }).immediate(); }
    releaseUndispatched(account, jobId) { this.assertFreePolicy(); this.db.prepare("UPDATE credit_jobs SET state='released' WHERE account_id=? AND job_id=? AND state='reserved'").run(account, jobId); }
    invalidateAccount(account) { this.assertFreePolicy(); if (!validId(account))
        throw Error('ACCOUNT_REQUIRED'); this.db.prepare('UPDATE credit_accounts SET revision=revision+1 WHERE account_id=?').run(account); }
    withholdPaid(_p) { }
    withholdAccount(_account) { }
    hasRemainingPaid(account) { return this.db.transaction(() => this.isEnrolled(account) && this.balances(account).paid > 0).immediate(); }
    hasPaidRecords(account) { return !!this.db.prepare('SELECT 1 FROM credit_purchases WHERE account_id=? LIMIT 1').get(account); }
    /** Internal operator inventory. Hashes cover exact source rows, including ciphertext;
     * raw tokens, contract text, account subjects and AI receipts never leave this method.
     * A purchase timestamp is evidence of purchase, never proof of contract closure. */
    deletionInventory(account) {
        this.assertFreePolicy();
        if (!validId(account))
            throw Error('ACCOUNT_REQUIRED');
        return this.db.transaction(() => {
            const accounts = this.db.prepare('SELECT * FROM credit_accounts WHERE account_id=?').all(account);
            const purchases = this.db.prepare('SELECT * FROM credit_purchases WHERE account_id=? ORDER BY purchase_ref').all(account);
            const jobs = this.db.prepare('SELECT * FROM credit_jobs WHERE account_id=? ORDER BY job_id').all(account);
            const recoveries = this.db.prepare('SELECT * FROM credit_recoveries WHERE purchase_ref IN(SELECT purchase_ref FROM credit_purchases WHERE account_id=?) ORDER BY purchase_ref').all(account);
            // The inbox has no owner until a verified grant. An unattributed row cannot
            // safely be declared unrelated to this deletion, even if canceled.
            const unattributed = this.db.prepare('SELECT * FROM credit_recoveries WHERE purchase_ref NOT IN(SELECT purchase_ref FROM credit_purchases) ORDER BY purchase_ref').all();
            const revocations = this.db.prepare('SELECT * FROM credit_revocations WHERE purchase_ref IN(SELECT purchase_ref FROM credit_purchases WHERE account_id=?) ORDER BY purchase_ref').all(account);
            const freeWindows = this.freePolicy ? this.db.prepare('SELECT * FROM credit_free_windows WHERE account_id=? ORDER BY period_id').all(account) : [];
            const groups = [['credit_accounts', accounts], ['credit_purchases', purchases], ['credit_jobs', jobs], ['credit_recoveries', recoveries], ['credit_revocations', revocations], ['credit_recoveries_unattributed', unattributed]];
            if (this.freePolicy)
                groups.push(['credit_free_windows', freeWindows]);
            const scopes = groups.map(([scope, rows]) => ({ scope, count: rows.length, digest: deletionHash(rows) }));
            const blockers = [];
            if (jobs.some(j => j.state === 'reserved'))
                blockers.push('CREDIT_JOBS_PENDING');
            if (purchases.some(p => p.consumed !== 1))
                blockers.push('CREDIT_CONSUMPTION_PENDING');
            if (recoveries.some(r => !['purchased', 'canceled'].includes(r.state)))
                blockers.push('CREDIT_RECOVERY_PENDING');
            if (unattributed.length)
                blockers.push('CREDIT_RECOVERY_OWNER_UNRESOLVED');
            const purchased = purchases.filter(p => !revocations.some(r => r.purchase_ref === p.purchase_ref)).reduce((sum, p) => sum + p.credits, 0);
            const used = jobs.filter(j => j.purchase_ref !== null && j.state === 'committed').length;
            if (purchased > used)
                blockers.push('CREDIT_PURCHASED_BALANCE_REMAINING');
            if (used > purchased)
                blockers.push('CREDIT_REFUND_DEBT_UNRESOLVED');
            const transactions = [];
            for (const p of purchases) {
                let contract;
                try {
                    contract = JSON.parse(p.contract);
                }
                catch {
                    blockers.push('CREDIT_CONTRACT_EVIDENCE_INCOMPLETE');
                    continue;
                }
                // Only a recognized server contract may supply retained contract facts.
                // Unknown/old formats need review, never a guessed replacement receipt.
                if (!contractShape(contract)
                    || contract.version !== creditPacks_1.CREDIT_PACK_TERMS_VERSION || JSON.stringify(contract.terms) !== JSON.stringify(creditPacks_1.CREDIT_PACK_TERMS)
                    || contract.productId !== p.product_id || contract.credits !== p.credits || !Number.isSafeInteger(contract.catalogPriceKrw) || contract.catalogPriceKrw <= 0
                    || typeof contract.orderId !== 'string' || !(p.purchase_ref.startsWith('apple_') ? /^APPLE\.[A-Za-z0-9_-]{1,64}$/.test(contract.orderId) : /^GPA\.\d{4}-\d{4}-\d{4}-\d{5}(?:\.\.\d+)?$/.test(contract.orderId))
                    || typeof contract.purchaseCompletionTime !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(contract.purchaseCompletionTime)
                    || !Number.isSafeInteger(Date.parse(contract.purchaseCompletionTime)) || Date.parse(contract.purchaseCompletionTime) < 0
                    || !Number.isSafeInteger(contract.recordedAtMs) || contract.recordedAtMs < Date.parse(contract.purchaseCompletionTime)
                    || contract.recordedAtMs > p.created_at || p.created_at > this.time()) {
                    blockers.push('CREDIT_CONTRACT_EVIDENCE_INCOMPLETE');
                    continue;
                }
                transactions.push({ source: 'credit_purchases', id: deletionHash(['credit_purchases', p.purchase_ref]), purchaseRef: p.purchase_ref,
                    document: JSON.stringify({ purchaseRef: p.purchase_ref, productId: p.product_id, credits: p.credits, purchasedAtMs: p.created_at, consumed: p.consumed === 1,
                        revoked: revocations.some(r => r.purchase_ref === p.purchase_ref), committedUses: jobs.filter(j => j.purchase_ref === p.purchase_ref && j.state === 'committed').length,
                        contractSha256: deletionHash(p.contract), termsVersion: contract.version, termsSha256: deletionHash(contract.terms), catalogPriceKrw: contract.catalogPriceKrw,
                        orderId: contract.orderId, purchaseCompletionTime: contract.purchaseCompletionTime, recordedAtMs: contract.recordedAtMs, ...(contract.purchaseOrigin === undefined ? {} : { purchaseOrigin: contract.purchaseOrigin }) }) });
            }
            return { scope: 'credit-packs', digest: deletionHash(scopes), rowCount: accounts.length + purchases.length + jobs.length + recoveries.length + freeWindows.length, scopes, blockers: [...new Set(blockers)], transactions };
        }).immediate();
    }
    /** Archive verification and durable cross-store journaling are coordinator duties.
     * This guard prevents a stale archive snapshot from erasing newer source records. */
    eraseRetainedAccount(account, expectedDigest) {
        if (!validId(account) || !/^[a-f0-9]{64}$/.test(expectedDigest))
            throw Error('ACCOUNT_DELETION_INVENTORY_INVALID');
        this.db.transaction(() => {
            const inventory = this.deletionInventory(account);
            if (inventory.rowCount === 0)
                return;
            if (inventory.digest !== expectedDigest)
                throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
            if (inventory.blockers.length)
                throw Error('ACCOUNT_DELETION_UNRESOLVED_BILLING');
            const refs = this.db.prepare('SELECT purchase_ref FROM credit_purchases WHERE account_id=?').all(account);
            for (const row of refs)
                this.db.prepare('INSERT OR IGNORE INTO credit_revocations VALUES(?,?)').run(row.purchase_ref, this.time());
            this.db.prepare('DELETE FROM credit_recoveries WHERE purchase_ref IN(SELECT purchase_ref FROM credit_purchases WHERE account_id=?)').run(account);
            this.db.prepare('DELETE FROM credit_jobs WHERE account_id=?').run(account);
            this.db.prepare('DELETE FROM credit_purchases WHERE account_id=?').run(account);
            this.db.prepare('DELETE FROM credit_accounts WHERE account_id=?').run(account);
        }).immediate();
        (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db);
    }
    deleteFreeAccount(account) { this.assertFreePolicy(); if (!validId(account))
        throw Error('ACCOUNT_REQUIRED'); this.db.transaction(() => { if (this.hasPaidRecords(account))
        throw Error('ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED'); this.db.prepare('DELETE FROM credit_jobs WHERE account_id=?').run(account); this.db.prepare('DELETE FROM credit_accounts WHERE account_id=?').run(account); }).immediate(); (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db); }
    close() { this.db.close(); this.key.fill(0); }
}
exports.SqliteCreditPackLedger = SqliteCreditPackLedger;
