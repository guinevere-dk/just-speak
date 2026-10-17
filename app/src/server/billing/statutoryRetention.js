"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteStatutoryRetention = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const privateStoreCleanup_1 = require("../accounts/privateStoreCleanup");
const statutoryRetention_1 = require("../../config/statutoryRetention");
const APP_ID = 0x56545254;
const SQL = 'CREATE TABLE statutory_records (record_id TEXT PRIMARY KEY NOT NULL,owner_ref TEXT NOT NULL,category TEXT NOT NULL,event_at INTEGER NOT NULL,start_at INTEGER NOT NULL CHECK(start_at>=event_at),expires_at INTEGER NOT NULL CHECK(expires_at>start_at),policy_version INTEGER NOT NULL,payload BLOB NOT NULL)';
const KEY_SQL = 'CREATE TABLE retention_key_check (id INTEGER PRIMARY KEY CHECK(id=1),verifier BLOB NOT NULL)';
/** Explicit operator/server capability for curated, verified transaction evidence only.
 * Only finalized evidence with a reviewed statutory start (contract/performance end or complaint closure as applicable).
 * Unresolved matters stay with the source system; never infer closure or unlock paid-account deletion from this store.
 * No HTTP ingestion, ambient key, purchase/AI authority or automatic existing-data import.
 * Document minimization, complete inventory and external backup/support-system deletion
 * must be verified before production wiring or a paid-account erasure is released. */
class SqliteStatutoryRetention {
    now;
    db;
    key;
    closed = false;
    constructor(path, rootPath, key, now = Date.now) {
        this.now = now;
        if (!Buffer.isBuffer(key) || key.length !== 32)
            throw Error('RETENTION_KEY_REQUIRED');
        const root = (0, path_1.resolve)(rootPath), file = (0, path_1.resolve)(path), unsafe = (p) => { try {
            const s = (0, fs_1.lstatSync)(p);
            return !s.isFile() || s.isSymbolicLink() || s.nlink > 1;
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
            return false;
        } };
        if (!(0, path_1.isAbsolute)(path) || !(0, path_1.isAbsolute)(rootPath) || root === (0, path_1.parse)(root).root || (0, path_1.basename)(file) !== 'legal-records.sqlite' || (0, path_1.dirname)(file) !== root || (0, fs_1.realpathSync)(root) !== root || ['', '-wal', '-shm', '-journal'].some(s => unsafe(file + s)))
            throw Error('INVALID_RETENTION_PATH');
        this.key = Buffer.from(key);
        this.db = new better_sqlite3_1.default(file);
        try {
            this.db.pragma('busy_timeout=5000');
            this.db.transaction(() => {
                const objects = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                const id = this.db.pragma('application_id', { simple: true }), v = this.db.pragma('user_version', { simple: true });
                const expected = { statutory_records: SQL, retention_key_check: KEY_SQL };
                if (id === 0 && v === 0 && !objects.length) {
                    this.db.exec(SQL);
                    this.db.exec(KEY_SQL);
                    this.db.prepare('INSERT INTO retention_key_check VALUES(1,?)').run((0, crypto_1.createHmac)('sha256', this.key).update('VERORY-statutory-key-v1').digest());
                    this.db.pragma('application_id=' + APP_ID);
                    this.db.pragma('user_version=1');
                }
                else if (id !== APP_ID || v !== 1 || objects.length !== 2 || objects.some(o => o.type !== 'table' || !Object.hasOwn(expected, o.name) || o.sql !== expected[o.name]))
                    throw Error('NOT_RETENTION_DATABASE');
                const check = this.db.prepare('SELECT verifier FROM retention_key_check WHERE id=1').get(), proof = (0, crypto_1.createHmac)('sha256', this.key).update('VERORY-statutory-key-v1').digest();
                if (!check || !Buffer.isBuffer(check.verifier) || check.verifier.length !== proof.length || !(0, crypto_1.timingSafeEqual)(check.verifier, proof))
                    throw Error('RETENTION_KEY_MISMATCH');
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok')
                    throw Error('RETENTION_INTEGRITY_FAILED');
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
    time() { if (this.closed)
        throw Error('RETENTION_CLOSED'); const n = this.now(); if (!Number.isSafeInteger(n) || n < 0)
        throw Error('RETENTION_CLOCK_INVALID'); return n; }
    owner(id) {
        if (id !== null && (typeof id !== 'string' || !/^va_[a-f0-9-]{36}$/.test(id)))
            throw Error('RETENTION_OWNER_INVALID');
        return (0, crypto_1.createHmac)('sha256', this.key).update('VERORY-statutory-owner-v1:' + String(id)).digest('hex');
    }
    aad(r) { return Buffer.from(JSON.stringify([r.record_id, r.owner_ref, r.category, r.event_at, r.start_at, r.expires_at, r.policy_version])); }
    decode(r) {
        try {
            const d = (0, crypto_1.createDecipheriv)('aes-256-gcm', this.key, r.payload.subarray(0, 12));
            d.setAuthTag(r.payload.subarray(12, 28));
            d.setAAD(this.aad(r));
            return JSON.parse(Buffer.concat([d.update(r.payload.subarray(28)), d.final()]).toString('utf8'));
        }
        catch {
            throw Error('RETENTION_EVIDENCE_UNAVAILABLE');
        }
    }
    archive(record) {
        const now = this.time();
        if (!record || typeof record !== 'object' || Array.isArray(record) || Object.keys(record).sort().join(',') !== 'accountId,category,document,id,occurredAtMs,retentionStartAtMs'
            || typeof record.id !== 'string' || !(/^[a-f0-9]{64}$/).test(record.id) || typeof record.document !== 'string' || !record.document.trim() || Buffer.byteLength(record.document, 'utf8') > 65536 || record.document.includes(String.fromCharCode(0))
            || !Number.isSafeInteger(record.occurredAtMs) || record.occurredAtMs < 0 || record.occurredAtMs > now || !Number.isSafeInteger(record.retentionStartAtMs) || record.retentionStartAtMs < record.occurredAtMs || record.retentionStartAtMs > now || (record.category === 'advertisement' ? record.accountId !== null : record.accountId === null))
            throw Error('RETENTION_RECORD_INVALID');
        const expires = (0, statutoryRetention_1.statutoryRetentionDeadline)(record.category, record.retentionStartAtMs);
        if (expires <= now)
            throw Error('RETENTION_RECORD_EXPIRED');
        const value = { id: record.id, accountId: record.accountId, category: record.category, occurredAtMs: record.occurredAtMs, retentionStartAtMs: record.retentionStartAtMs, document: record.document };
        const row = { record_id: value.id, owner_ref: this.owner(value.accountId), category: value.category, event_at: value.occurredAtMs, start_at: value.retentionStartAtMs, expires_at: expires, policy_version: statutoryRetention_1.STATUTORY_RETENTION_VERSION };
        this.purgeExpired();
        return this.db.transaction(() => {
            const prior = this.db.prepare('SELECT * FROM statutory_records WHERE record_id=?').get(value.id);
            if (prior) {
                if (JSON.stringify(this.decode(prior)) !== JSON.stringify(value))
                    throw Error('RETENTION_RECORD_CONFLICT');
                return { recordId: value.id, expiresAtMs: prior.expires_at };
            }
            const nonce = (0, crypto_1.randomBytes)(12), c = (0, crypto_1.createCipheriv)('aes-256-gcm', this.key, nonce);
            c.setAAD(this.aad(row));
            const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]), payload = Buffer.concat([nonce, c.getAuthTag(), body]);
            this.db.prepare('INSERT INTO statutory_records VALUES(?,?,?,?,?,?,?,?)').run(row.record_id, row.owner_ref, row.category, row.event_at, row.start_at, row.expires_at, row.policy_version, payload);
            return { recordId: value.id, expiresAtMs: expires };
        }).immediate();
    }
    /** Caller is an already-authorized operator; no public lookup by an account/order ID. */
    readForAccount(accountId, id) {
        this.time();
        if (!/^[a-f0-9]{64}$/.test(id))
            throw Error('RETENTION_RECORD_INVALID');
        const owner = this.owner(accountId);
        this.purgeExpired();
        const row = this.db.prepare('SELECT * FROM statutory_records WHERE record_id=? AND owner_ref=?').get(id, owner);
        return row ? this.decode(row) : null;
    }
    /** Dedicated records only. Busy WAL cleanup remains pending, never reported as physical deletion success. */
    purgeExpired() { const n = this.time(), removed = this.db.prepare('DELETE FROM statutory_records WHERE expires_at<=?').run(n).changes; (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db, 'RETENTION_STORAGE_PENDING'); return removed; }
    close() { if (!this.closed) {
        this.closed = true;
        this.db.close();
        this.key.fill(0);
    } }
}
exports.SqliteStatutoryRetention = SqliteStatutoryRetention;
