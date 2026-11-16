"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionSales = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const approvedProduct_1 = require("../../commerce/billing/approvedProduct");
const subscriptionContract_1 = require("../../config/subscriptionContract");
const support_1 = require("../../config/support");
const statutoryRetention_1 = require("../../config/statutoryRetention");
const privateStoreCleanup_1 = require("../accounts/privateStoreCleanup");
const APP_ID = 0x5653414c;
const SQL = 'CREATE TABLE sale_records (id TEXT PRIMARY KEY NOT NULL,owner TEXT NOT NULL,retain_until INTEGER NOT NULL,payload BLOB NOT NULL)';
const KEY_SQL = 'CREATE TABLE sale_key_check (id INTEGER PRIMARY KEY CHECK(id=1),verifier BLOB NOT NULL)';
/** Server-verified purchases only. A domain-separated derived key protects a
 * dedicated journal; no audio, Firebase identity, email or purchase token.
 * Keep necessary contract/supply evidence until five years after service end.
 * Existing paid-account deletion continues to require operator review. */
class SubscriptionSales {
    now;
    db;
    key;
    constructor(path, rootPath, subscriptionKey, now = Date.now) {
        this.now = now;
        if (!Buffer.isBuffer(subscriptionKey) || subscriptionKey.length !== 32)
            throw Error('SALES_KEY_REQUIRED');
        const root = (0, path_1.resolve)(rootPath), file = (0, path_1.resolve)(path);
        if (path !== file || rootPath !== root || (0, path_1.dirname)(file) !== root || (0, path_1.basename)(file) !== 'subscription-sales.sqlite' || (0, fs_1.realpathSync)(root) !== root)
            throw Error('SALES_PATH_INVALID');
        for (const suffix of ['', '-wal', '-shm', '-journal'])
            try {
                const s = (0, fs_1.lstatSync)(file + suffix);
                if (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1)
                    throw Error('SALES_PATH_INVALID');
            }
            catch (e) {
                if (e.code !== 'ENOENT')
                    throw e;
            }
        this.key = (0, crypto_1.createHmac)('sha256', subscriptionKey).update('maeil-opic-subscription-sales-v1').digest();
        this.db = new better_sqlite3_1.default(file);
        try {
            this.db.pragma('busy_timeout=5000');
            this.db.pragma('synchronous=FULL');
            this.db.pragma('secure_delete=ON');
            this.db.transaction(() => {
                const id = this.db.pragma('application_id', { simple: true }), version = this.db.pragma('user_version', { simple: true });
                const objects = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                const verifier = (0, crypto_1.createHmac)('sha256', this.key).update('sales-key-check-v1').digest();
                if (id === 0 && version === 0 && !objects.length) {
                    this.db.exec(SQL);
                    this.db.exec(KEY_SQL);
                    this.db.prepare('INSERT INTO sale_key_check VALUES(1,?)').run(verifier);
                    this.db.pragma('application_id=' + APP_ID);
                    this.db.pragma('user_version=1');
                }
                else if (id !== APP_ID || version !== 1 || objects.length !== 2 || objects.some(o => o.type !== 'table' || o.sql !== { sale_records: SQL, sale_key_check: KEY_SQL }[o.name]))
                    throw Error('SALES_DATABASE_INVALID');
                const check = this.db.prepare('SELECT verifier FROM sale_key_check WHERE id=1').get();
                if (!check || check.verifier.length !== verifier.length || !(0, crypto_1.timingSafeEqual)(check.verifier, verifier) || this.db.pragma('integrity_check', { simple: true }) !== 'ok')
                    throw Error('SALES_DATABASE_INVALID');
            }).immediate();
            this.db.pragma('journal_mode=WAL');
        }
        catch (e) {
            this.db.close();
            this.key.fill(0);
            throw e;
        }
    }
    owner(account) { if (!/^va_[a-f0-9-]{36}$/.test(account))
        throw Error('ACCOUNT_REQUIRED'); return (0, crypto_1.createHmac)('sha256', this.key).update(account).digest('hex'); }
    decode(row) {
        try {
            const d = (0, crypto_1.createDecipheriv)('aes-256-gcm', this.key, row.payload.subarray(0, 12));
            d.setAuthTag(row.payload.subarray(12, 28));
            d.setAAD(Buffer.from(JSON.stringify([row.id, row.owner, row.retain_until])));
            return JSON.parse(Buffer.concat([d.update(row.payload.subarray(28)), d.final()]).toString('utf8'));
        }
        catch {
            throw Error('SALES_EVIDENCE_UNAVAILABLE');
        }
    }
    record(account, s) {
        const owner = this.owner(account), time = this.now();
        if (!Number.isSafeInteger(time) || time < 0 || s.productId !== approvedProduct_1.APPROVED_MONTHLY_SUBSCRIPTION.productId || s.basePlanId !== approvedProduct_1.APPROVED_MONTHLY_SUBSCRIPTION.basePlanId || !/^play_[a-f0-9]{64}$/.test(s.purchaseRef) || !Number.isSafeInteger(s.expiresAtMs) || s.expiresAtMs < 0 || !Number.isSafeInteger(s.verifiedAtMs) || s.verifiedAtMs > time || time - s.verifiedAtMs > 30000)
            throw Error('SALES_EVIDENCE_INVALID');
        if (!s.allowancePeriodKey)
            return;
        if (!/^[a-f0-9]{64}$/.test(s.allowancePeriodKey))
            throw Error('SALES_EVIDENCE_INVALID');
        const id = 'sale_' + (0, crypto_1.createHash)('sha256').update(JSON.stringify([s.purchaseRef, s.allowancePeriodKey])).digest('hex');
        this.db.transaction(() => {
            const prior = this.db.prepare('SELECT * FROM sale_records WHERE id=?').get(id);
            if (prior && prior.owner !== owner)
                throw Error('PURCHASE_ACCOUNT_MISMATCH');
            if (!prior && !s.eligible)
                return;
            const seller = support_1.VERORY_REGISTERED_BUSINESS;
            const receipt = prior ? this.decode(prior) : { id, recordedAtMs: time, serviceUntilMs: s.expiresAtMs, document: [
                    '매일 오픽 구독 계약 · 조건 버전 ' + subscriptionContract_1.SUBSCRIPTION_TERMS_VERSION,
                    '월 ' + approvedProduct_1.APPROVED_MONTHLY_SUBSCRIPTION.priceKrw.toLocaleString('ko-KR') + '원 · 매월 자동 갱신 · AI 답변 총 33회',
                    ...['benefit', 'supply', 'renewal', 'cancel', 'refund', 'withdrawal', 'rights', 'minor', 'retention'].map(k => subscriptionContract_1.SUBSCRIPTION_TERMS[k]),
                    seller.name + ' · 대표 ' + seller.representative, seller.address, seller.phone + ' · ' + seller.email,
                    '사업자등록 ' + seller.businessRegistration + ' · 통신판매업 ' + seller.mailOrderRegistration + ' · ' + seller.mailOrderAuthority,
                ].join('\n\n') };
            // A repeated read neither changes the contract nor extends retention.
            if (prior && s.expiresAtMs <= receipt.serviceUntilMs)
                return;
            receipt.serviceUntilMs = Math.max(receipt.serviceUntilMs, s.expiresAtMs);
            const until = (0, statutoryRetention_1.statutoryRetentionDeadline)('payment_supply', receipt.serviceUntilMs), nonce = (0, crypto_1.randomBytes)(12), cipher = (0, crypto_1.createCipheriv)('aes-256-gcm', this.key, nonce);
            cipher.setAAD(Buffer.from(JSON.stringify([id, owner, until])));
            const body = Buffer.concat([cipher.update(JSON.stringify(receipt), 'utf8'), cipher.final()]);
            this.db.prepare('INSERT INTO sale_records VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET retain_until=excluded.retain_until,payload=excluded.payload').run(id, owner, until, Buffer.concat([nonce, cipher.getAuthTag(), body]));
        }).immediate();
    }
    list(account) {
        const owner = this.owner(account);
        this.purgeExpired();
        return this.db.prepare('SELECT * FROM sale_records WHERE owner=? ORDER BY retain_until DESC,id LIMIT 12').all(owner).map(r => this.decode(r));
    }
    /** Read-only deletion coverage, including expired rows. A contract is never
     * silently erased, TTL-purged, or declared anonymous by this inspection. The
     * separately reviewed legal-retention adapter is not installed yet. */
    deletionInventory(account) {
        const rows = this.db.prepare('SELECT id,owner,retain_until,payload FROM sale_records WHERE owner=? ORDER BY id').all(this.owner(account));
        const blockers = rows.length ? ['SUBSCRIPTION_SALES_RETENTION_REVIEW_REQUIRED'] : [];
        for (const row of rows)
            try {
                this.decode(row);
            }
            catch {
                if (!blockers.includes('SUBSCRIPTION_SALES_EVIDENCE_UNAVAILABLE'))
                    blockers.push('SUBSCRIPTION_SALES_EVIDENCE_UNAVAILABLE');
            }
        return { scope: 'subscription-sales', count: rows.length, digest: (0, crypto_1.createHash)('sha256').update(JSON.stringify(rows)).digest('hex'), blockers };
    }
    purgeExpired() { this.db.prepare('DELETE FROM sale_records WHERE retain_until<=?').run(this.now()); (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db, 'SALES_STORAGE_PENDING'); }
    close() { if (this.db.open) {
        this.db.close();
        this.key.fill(0);
    } }
}
exports.SubscriptionSales = SubscriptionSales;
