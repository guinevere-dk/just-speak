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
const creditPacks_1 = require("../../commerce/billing/creditPacks");
const playPublisher_1 = require("./playPublisher");
const privateStoreCleanup_1 = require("../accounts/privateStoreCleanup");
const APP_ID = 0x5643504b;
const SQL = {
    credit_accounts: `CREATE TABLE credit_accounts(account_id TEXT PRIMARY KEY NOT NULL,enrolled_at INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0)`,
    credit_purchases: `CREATE TABLE credit_purchases(purchase_ref TEXT PRIMARY KEY NOT NULL,account_id TEXT NOT NULL REFERENCES credit_accounts(account_id),product_id TEXT NOT NULL,credits INTEGER NOT NULL CHECK(credits IN(5,15,30)),created_at INTEGER NOT NULL,encrypted_token BLOB NOT NULL,consumed INTEGER NOT NULL CHECK(consumed IN(0,1)),contract TEXT NOT NULL)`,
    credit_revocations: `CREATE TABLE credit_revocations(purchase_ref TEXT PRIMARY KEY NOT NULL,revoked_at INTEGER NOT NULL)`,
    credit_jobs: `CREATE TABLE credit_jobs(account_id TEXT NOT NULL REFERENCES credit_accounts(account_id),job_id TEXT NOT NULL,period_id TEXT NOT NULL,purchase_ref TEXT REFERENCES credit_purchases(purchase_ref),fingerprint TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN('reserved','committed','released')),result_id TEXT UNIQUE,result_sha256 TEXT,PRIMARY KEY(account_id,job_id),CHECK((state='committed' AND result_id IS NOT NULL AND result_sha256 IS NOT NULL) OR (state!='committed' AND result_id IS NULL AND result_sha256 IS NULL)))`,
};
const validId = (v) => typeof v === 'string' && /^[A-Za-z0-9_:-]{1,160}$/.test(v);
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
    constructor(path, rootPath, encryptionKey, now = Date.now, legacy, allowExpiredPaidHistory = false) {
        this.now = now;
        this.legacy = legacy;
        this.allowExpiredPaidHistory = allowExpiredPaidHistory;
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
                else if (app !== APP_ID || version !== 1 || rows.length !== Object.keys(SQL).length || !rows.every(r => r.type === 'table' && Object.hasOwn(SQL, r.name) && r.sql.replace(/\s+/g, ' ').trim() === SQL[r.name].replace(/\s+/g, ' ').trim()))
                    throw Error('NOT_CREDIT_PACK_DATABASE');
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok' || this.db.pragma('foreign_key_check').length)
                    throw Error('CREDIT_PACK_INTEGRITY_FAILED');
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
    time() { const n = this.now(); if (!Number.isSafeInteger(n) || n < 0)
        throw Error('ALLOWANCE_CLOCK_INVALID'); return n; }
    account(p) { const a = p.account, n = this.time(); if (a.kind !== 'signed_in' || !validId(a.identity.accountId) || !a.identity.subject || !['firebase', 'google'].includes(a.identity.provider) || !validId(a.session.sessionId) || a.session.accountId !== a.identity.accountId || a.session.revoked !== false || !Number.isSafeInteger(a.session.expiresAtMs) || a.session.expiresAtMs <= n)
        throw Error('ACCOUNT_REQUIRED'); return a.identity.accountId; }
    owner(account) { const r = this.db.prepare('SELECT * FROM credit_accounts WHERE account_id=?').get(account); if (!r)
        throw Error('ACCOUNT_REQUIRED'); return r; }
    job(account, id) { return this.db.prepare('SELECT * FROM credit_jobs WHERE account_id=? AND job_id=?').get(account, id); }
    count(sql, ...args) { return this.db.prepare(sql).get(...args).n; }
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
    balances(account) {
        const period = (0, allowancePolicy_1.freeAllowancePeriod)(this.owner(account).enrolled_at, this.time());
        const freeUsed = this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NULL AND period_id=? AND state='committed'", account, period.periodId);
        const freeReserved = this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NULL AND period_id=? AND state='reserved'", account, period.periodId);
        const purchased = this.count('SELECT COALESCE(SUM(credits),0) n FROM credit_purchases WHERE account_id=? AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations)', account);
        const paidUsed = this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NOT NULL AND state='committed'", account);
        const paidReserved = this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NOT NULL AND state='reserved' AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations)", account);
        return { period, purchased, free: Math.max(0, 3 - freeUsed), paid: Math.max(0, purchased - paidUsed), debt: Math.max(0, paidUsed - purchased), freeReserved, paidReserved };
    }
    status(p) { return this.db.transaction(() => { const b = this.balances(this.account(p)), remaining = b.free + b.paid, available = Math.max(0, b.free - b.freeReserved) + Math.max(0, b.paid - b.paidReserved); return { model: this.model, plan: b.paid > 0 ? 'paid' : 'free', total: 3 + b.purchased, remaining, renewsAtMs: b.period.expiresAtMs, exhausted: available === 0, freeRemaining: b.free, purchasedRemaining: b.paid, reserved: b.freeReserved + b.paidReserved, available, refundDebt: b.debt }; }).immediate(); }
    grant(p, token, productId, contract) {
        const account = this.account(p), ref = (0, playPublisher_1.purchaseReference)(token), pack = (0, creditPacks_1.creditPack)(productId);
        if (!pack || typeof contract !== 'string' || contract.length > 16384)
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
            this.db.prepare('INSERT INTO credit_purchases VALUES(?,?,?,?,?,?,0,?)').run(ref, account, productId, pack.credits, this.time(), this.crypt(token, ref, account), contract);
            return true;
        }).immediate();
    }
    boundOwner(token) { return this.db.prepare('SELECT account_id FROM credit_purchases WHERE purchase_ref=?').get((0, playPublisher_1.purchaseReference)(token))?.account_id ?? null; }
    hasPurchase(ref) { return !!this.db.prepare('SELECT 1 FROM credit_purchases WHERE purchase_ref=?').get(ref); }
    isConsumed(ref) { return this.db.prepare('SELECT consumed FROM credit_purchases WHERE purchase_ref=?').get(ref)?.consumed === 1; }
    activePaidAccountCount() { return this.count("SELECT COUNT(*) n FROM credit_accounts a WHERE (SELECT COALESCE(SUM(credits),0) FROM credit_purchases p WHERE p.account_id=a.account_id AND p.purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations))>(SELECT COUNT(*) FROM credit_jobs j WHERE j.account_id=a.account_id AND j.purchase_ref IS NOT NULL AND j.state='committed')"); }
    purchaseBlocked(ref, _period) { return !!this.db.prepare('SELECT 1 FROM credit_revocations WHERE purchase_ref=?').get(ref); }
    consumed(ref) { this.db.prepare('UPDATE credit_purchases SET consumed=1 WHERE purchase_ref=?').run(ref); }
    pendingConsumptions() { return this.db.prepare('SELECT * FROM credit_purchases WHERE consumed=0 AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations) ORDER BY created_at LIMIT 100').all().map(r => ({ purchaseRef: r.purchase_ref, accountId: r.account_id, productId: r.product_id, token: this.decrypt(r) })); }
    purchases(p) { return this.db.prepare('SELECT * FROM credit_purchases WHERE account_id=? ORDER BY created_at DESC LIMIT 100').all(this.account(p)).map(r => ({ purchaseRef: r.purchase_ref, productId: r.product_id, state: this.purchaseBlocked(r.purchase_ref) ? 'canceled' : 'purchased', consumptionPending: r.consumed === 0 && !this.purchaseBlocked(r.purchase_ref) })); }
    receipts(p) { return this.db.prepare('SELECT purchase_ref AS purchaseRef,product_id AS productId,credits,created_at AS purchasedAtMs,contract FROM credit_purchases WHERE account_id=? ORDER BY created_at DESC LIMIT 100').all(this.account(p)); }
    revokePurchase(ref, _period) { if (!/^play_[a-f0-9]{64}$/.test(ref))
        throw Error('ALLOWANCE_EVIDENCE_INVALID'); this.db.transaction(() => { this.db.prepare('INSERT OR IGNORE INTO credit_revocations VALUES(?,?)').run(ref, this.time()); this.db.prepare("UPDATE credit_jobs SET state='released' WHERE purchase_ref=? AND state='reserved'").run(ref); }).immediate(); }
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
            let ref = null, period = b.period.periodId;
            if (b.free - b.freeReserved <= 0) {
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
    assertReserved(p, jobId) { const account = this.account(p), j = this.job(account, jobId); if (!j || j.state !== 'reserved' || j.revision !== this.owner(account).revision || j.purchase_ref && this.purchaseBlocked(j.purchase_ref))
        throw Error('ALLOWANCE_ADMISSION_STALE'); }
    complete(p, jobId, resultId, sha256) { if (!/^res_[a-f0-9]{32}$/.test(resultId) || !/^[a-f0-9]{64}$/.test(sha256))
        throw Error('INVALID_RESULT_RECEIPT'); return this.db.transaction(() => { const account = this.account(p), j = this.job(account, jobId); if (!j)
        throw Error('UNKNOWN_JOB'); if (j.state === 'committed') {
        if (j.result_id !== resultId || j.result_sha256 !== sha256)
            throw Error('RESULT_IDEMPOTENCY_CONFLICT');
        return { resultId };
    } this.assertReserved(p, jobId); this.db.prepare("UPDATE credit_jobs SET state='committed',result_id=?,result_sha256=? WHERE account_id=? AND job_id=?").run(resultId, sha256, account, jobId); return { resultId }; }).immediate(); }
    releaseUndispatched(account, jobId) { this.db.prepare("UPDATE credit_jobs SET state='released' WHERE account_id=? AND job_id=? AND state='reserved'").run(account, jobId); }
    invalidateAccount(account) { if (!validId(account))
        throw Error('ACCOUNT_REQUIRED'); this.db.prepare('UPDATE credit_accounts SET revision=revision+1 WHERE account_id=?').run(account); }
    withholdPaid(_p) { }
    withholdAccount(_account) { }
    hasPaidRecords(account) { return !!this.db.prepare('SELECT 1 FROM credit_purchases WHERE account_id=? LIMIT 1').get(account); }
    deleteFreeAccount(account) { if (!validId(account))
        throw Error('ACCOUNT_REQUIRED'); this.db.transaction(() => { if (this.hasPaidRecords(account))
        throw Error('ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED'); this.db.prepare('DELETE FROM credit_jobs WHERE account_id=?').run(account); this.db.prepare('DELETE FROM credit_accounts WHERE account_id=?').run(account); }).immediate(); (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db); }
    close() { this.db.close(); this.key.fill(0); }
}
exports.SqliteCreditPackLedger = SqliteCreditPackLedger;
