"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteAiReports = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const aiSafety_1 = require("../../config/aiSafety");
const privateStoreCleanup_1 = require("./privateStoreCleanup");
const APP_ID = 0x56415250;
const SQL = 'CREATE TABLE ai_reports (id TEXT PRIMARY KEY NOT NULL,owner TEXT NOT NULL,received INTEGER NOT NULL,expires INTEGER NOT NULL,payload BLOB NOT NULL)';
const KEY_SQL = 'CREATE TABLE report_key_check (id INTEGER PRIMARY KEY CHECK(id=1),verifier BLOB NOT NULL)';
/** Explicit encrypted moderation inbox. No ambient credentials, AI calls, raw audio or automatic uploads. */
class SqliteAiReports {
    retentionMs;
    now;
    db;
    key;
    closed = false;
    constructor(path, rootPath, key, retentionMs, now = Date.now) {
        this.retentionMs = retentionMs;
        this.now = now;
        if (!Buffer.isBuffer(key) || key.length !== 32 || !Number.isSafeInteger(retentionMs) || retentionMs < 1 || retentionMs > 90 * 86400000)
            throw Error('AI_REPORT_CONFIGURATION_REQUIRED');
        const root = (0, path_1.resolve)(rootPath), file = (0, path_1.resolve)(path), unsafe = (p) => { try {
            const s = (0, fs_1.lstatSync)(p);
            return !s.isFile() || s.isSymbolicLink() || s.nlink !== 1;
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
            return false;
        } };
        if (!(0, path_1.isAbsolute)(path) || !(0, path_1.isAbsolute)(rootPath) || root === (0, path_1.parse)(root).root || (0, path_1.basename)(file) !== 'ai-reports.sqlite' || (0, path_1.dirname)(file) !== root || (0, fs_1.realpathSync)(root) !== root || ['', '-wal', '-shm', '-journal'].some(s => unsafe(file + s)))
            throw Error('INVALID_AI_REPORT_PATH');
        this.key = Buffer.from(key);
        this.db = new better_sqlite3_1.default(file);
        try {
            this.db.pragma('busy_timeout=5000');
            this.db.transaction(() => {
                const objects = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                const id = this.db.pragma('application_id', { simple: true }), v = this.db.pragma('user_version', { simple: true }), proof = this.mac('key-check');
                if (id === 0 && v === 0 && !objects.length) {
                    this.db.exec(SQL);
                    this.db.exec(KEY_SQL);
                    this.db.prepare('INSERT INTO report_key_check VALUES(1,?)').run(proof);
                    this.db.pragma('application_id=' + APP_ID);
                    this.db.pragma('user_version=1');
                }
                else if (id !== APP_ID || v !== 1 || objects.length !== 2 || objects.some(o => o.type !== 'table' || !Object.hasOwn({ ai_reports: SQL, report_key_check: KEY_SQL }, o.name) || o.sql !== { ai_reports: SQL, report_key_check: KEY_SQL }[o.name]))
                    throw Error('NOT_AI_REPORT_DATABASE');
                const check = this.db.prepare('SELECT verifier FROM report_key_check WHERE id=1').get();
                if (!check || !Buffer.isBuffer(check.verifier) || check.verifier.length !== proof.length || !(0, crypto_1.timingSafeEqual)(check.verifier, proof))
                    throw Error('AI_REPORT_KEY_MISMATCH');
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok')
                    throw Error('AI_REPORT_INTEGRITY_FAILED');
            }).immediate();
            this.db.pragma('journal_mode=WAL');
            this.db.pragma('synchronous=FULL');
            this.db.pragma('secure_delete=ON');
            this.purgeExpired();
        }
        catch (e) {
            this.db.close();
            this.key.fill(0);
            throw e;
        }
    }
    mac(text) { return (0, crypto_1.createHmac)('sha256', this.key).update('VERORY-ai-report-v1:' + text).digest(); }
    time() { if (this.closed)
        throw Error('AI_REPORT_CLOSED'); const n = this.now(); if (!Number.isSafeInteger(n) || n < 0)
        throw Error('AI_REPORT_CLOCK_INVALID'); return n; }
    owner(accountId) { if (!/^va_[a-f0-9-]{36}$/.test(accountId))
        throw Error('AI_REPORT_ACCOUNT_REQUIRED'); return this.mac('owner:' + accountId).toString('hex'); }
    aad(row) { return Buffer.from(JSON.stringify([row.id, row.owner, row.received, row.expires])); }
    decode(row) { try {
        const d = (0, crypto_1.createDecipheriv)('aes-256-gcm', this.key, row.payload.subarray(0, 12));
        d.setAuthTag(row.payload.subarray(12, 28));
        d.setAAD(this.aad(row));
        return (0, aiSafety_1.captureAiReport)(JSON.parse(Buffer.concat([d.update(row.payload.subarray(28)), d.final()]).toString('utf8')));
    }
    catch {
        throw Error('AI_REPORT_EVIDENCE_UNAVAILABLE');
    } }
    receive(accountId, value) {
        const request = (0, aiSafety_1.captureAiReport)(value), owner = this.owner(accountId), now = this.time(), id = 'air_' + this.mac('id:' + owner + ':' + request.requestId).toString('hex');
        this.purgeExpired();
        return this.db.transaction(() => {
            const old = this.db.prepare('SELECT * FROM ai_reports WHERE id=? AND owner=?').get(id, owner);
            if (old) {
                if (JSON.stringify(this.decode(old)) !== JSON.stringify(request))
                    throw Error('AI_REPORT_CONFLICT');
                return { requestId: request.requestId, receiptId: id, status: 'received', receivedAtMs: old.received };
            }
            const counts = this.db.prepare('SELECT COUNT(*) total,SUM(CASE WHEN received>? THEN 1 ELSE 0 END) recent FROM ai_reports WHERE owner=?').get(now - 86400000, owner);
            if (counts.total >= 100 || (counts.recent ?? 0) >= 10)
                throw Error('AI_REPORT_LIMIT');
            const row = { id, owner, received: now, expires: now + this.retentionMs };
            if (!Number.isSafeInteger(row.expires))
                throw Error('AI_REPORT_CLOCK_INVALID');
            const nonce = (0, crypto_1.randomBytes)(12), c = (0, crypto_1.createCipheriv)('aes-256-gcm', this.key, nonce);
            c.setAAD(this.aad(row));
            const body = Buffer.concat([c.update(JSON.stringify(request), 'utf8'), c.final()]);
            this.db.prepare('INSERT INTO ai_reports VALUES(?,?,?,?,?)').run(id, owner, now, row.expires, Buffer.concat([nonce, c.getAuthTag(), body]));
            return { requestId: request.requestId, receiptId: id, status: 'received', receivedAtMs: now };
        }).immediate();
    }
    /** Already-authorized operator capability; no public inbox endpoint. User content is untrusted evidence. */
    readForReview(receiptId) { this.time(); this.purgeExpired(); if (!/^air_[a-f0-9]{64}$/.test(receiptId))
        throw Error('AI_REPORT_INVALID'); const r = this.db.prepare('SELECT * FROM ai_reports WHERE id=?').get(receiptId); return r ? { receiptId: r.id, receivedAtMs: r.received, expiresAtMs: r.expires, report: this.decode(r) } : null; }
    listForReview(limit = 50) { this.time(); this.purgeExpired(); if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
        throw Error('AI_REPORT_INVALID'); return this.db.prepare('SELECT id,received,expires FROM ai_reports ORDER BY received,id LIMIT ?').all(limit); }
    /** Includes expired rows until actual removal; inventory reads do not trigger cleanup. */
    deletionInventory(accountId) {
        this.time();
        const owner = this.owner(accountId);
        return this.db.transaction(() => {
            const scope = 'ai-reports', tables = { ai_reports: this.db.prepare('SELECT * FROM ai_reports WHERE owner=? ORDER BY id').all(owner) };
            return { scope, count: tables.ai_reports.length, digest: (0, crypto_1.createHash)('sha256').update(JSON.stringify({ scope, tables })).digest('hex'), blockers: [] };
        }).deferred();
    }
    deleteAccount(accountId) { this.time(); const n = this.db.prepare('DELETE FROM ai_reports WHERE owner=?').run(this.owner(accountId)).changes; (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db, 'AI_REPORT_CLEANUP_PENDING'); return n; }
    purgeExpired() { const n = this.db.prepare('DELETE FROM ai_reports WHERE expires<=?').run(this.time()).changes; (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db, 'AI_REPORT_CLEANUP_PENDING'); return n; }
    startExpiryCleanup(onFailure = () => { }, admit) { const cleanup = () => { try {
        this.purgeExpired();
    }
    catch {
        onFailure();
    } }; const timer = setInterval(() => { if (admit)
        admit(cleanup);
    else
        cleanup(); }, 60000); timer.unref(); return () => clearInterval(timer); }
    close() { if (!this.closed) {
        this.closed = true;
        this.db.close();
        this.key.fill(0);
    } }
}
exports.SqliteAiReports = SqliteAiReports;
