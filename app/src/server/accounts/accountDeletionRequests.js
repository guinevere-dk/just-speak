"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteAccountDeletionRequests = void 0;
const privateStoreCleanup_1 = require("./privateStoreCleanup");
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const APP_ID = 0x56414451;
const SQL = `CREATE TABLE account_deletion_requests (request_id TEXT PRIMARY KEY NOT NULL,account_id TEXT NOT NULL UNIQUE,requested_at_ms INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN('requested','processing','completed')),identity_deleted_at_ms INTEGER,lease TEXT,lease_until_ms INTEGER,completed_at_ms INTEGER)`;
const receipt = (r) => ({ requestId: r.request_id, status: r.state, requestedAtMs: r.requested_at_ms });
const account = (p, now) => {
    const a = p?.account;
    if (a?.kind !== 'signed_in' || a.identity?.provider !== 'firebase' || !a.identity.subject || !a.identity.issuer || !/^va_[a-f0-9-]{36}$/.test(a.identity.accountId)
        || a.session?.accountId !== a.identity.accountId || a.session.revoked !== false || !Number.isSafeInteger(a.session.expiresAtMs) || a.session.expiresAtMs <= now)
        throw Error('ACCOUNT_REQUIRED');
    return a.identity.accountId;
};
/** Request metadata only: never stores email, UID, credentials, learning content or purchase tokens. */
class SqliteAccountDeletionRequests {
    now;
    db;
    constructor(path, rootPath, now = Date.now) {
        this.now = now;
        const root = (0, path_1.resolve)(rootPath), file = (0, path_1.resolve)(path), unsafe = (p) => { try {
            const s = (0, fs_1.lstatSync)(p);
            return !s.isFile() || s.isSymbolicLink() || s.nlink > 1;
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
            return false;
        } };
        if (!(0, path_1.isAbsolute)(path) || !(0, path_1.isAbsolute)(rootPath) || root === (0, path_1.parse)(root).root || (0, path_1.basename)(file) !== 'account-deletions.sqlite' || (0, path_1.dirname)(file) !== root || (0, fs_1.realpathSync)(root) !== root || ['', '-wal', '-shm', '-journal'].some(s => unsafe(file + s)))
            throw Error('INVALID_DELETION_STORE_PATH');
        this.db = new better_sqlite3_1.default(file);
        try {
            this.db.pragma('busy_timeout=5000');
            this.db.transaction(() => {
                const objects = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                const id = this.db.pragma('application_id', { simple: true }), v = this.db.pragma('user_version', { simple: true });
                if (id === 0 && v === 0 && !objects.length) {
                    this.db.exec(SQL);
                    this.db.pragma(`application_id=${APP_ID}`);
                    this.db.pragma('user_version=1');
                }
                else if (id !== APP_ID || v !== 1 || objects.length !== 1 || objects[0].type !== 'table' || objects[0].sql !== SQL)
                    throw Error('NOT_DELETION_DATABASE');
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok')
                    throw Error('DELETION_STORE_INTEGRITY_FAILED');
            }).immediate();
            this.db.pragma('journal_mode=WAL');
            this.db.pragma('synchronous=FULL');
            this.db.pragma('secure_delete=ON');
            this.purgeCompleted();
        }
        catch (e) {
            this.db.close();
            throw e;
        }
    }
    time() { const n = this.now(); if (!Number.isSafeInteger(n) || n < 0)
        throw Error('DELETION_CLOCK_INVALID'); return n; }
    row(requestId) { if (!/^adr_[a-f0-9-]{36}$/.test(requestId))
        throw Error('DELETION_REQUEST_INVALID'); return this.db.prepare('SELECT * FROM account_deletion_requests WHERE request_id=?').get(requestId); }
    request(p) {
        return this.db.transaction(() => {
            const n = this.time(), a = account(p, n), prior = this.db.prepare('SELECT * FROM account_deletion_requests WHERE account_id=?').get(a);
            if (prior)
                return receipt(prior);
            const requestId = 'adr_' + (0, crypto_1.randomUUID)();
            this.db.prepare("INSERT INTO account_deletion_requests VALUES(?,?,?,'requested',NULL,NULL,NULL,NULL)").run(requestId, a, n);
            return receipt(this.row(requestId));
        }).immediate();
    }
    status(p) { const r = this.db.prepare('SELECT * FROM account_deletion_requests WHERE account_id=?').get(account(p, this.time())); return r ? receipt(r) : null; }
    /** Server operator only. Not an HTTP administrative surface. A lease fences concurrent processors. */
    claim(requestId) {
        return this.db.transaction(() => {
            const r = this.row(requestId);
            if (!r)
                throw Error('DELETION_REQUEST_INVALID');
            if (r.state === 'completed')
                return { receipt: receipt(r) };
            const n = this.time();
            if (r.lease && r.lease_until_ms > n)
                throw Error('DELETION_REQUEST_BUSY');
            const lease = (0, crypto_1.randomUUID)();
            this.db.prepare("UPDATE account_deletion_requests SET state='processing',lease=?,lease_until_ms=? WHERE request_id=?").run(lease, n + 60000, requestId);
            return { accountId: r.account_id, identityDeleted: r.identity_deleted_at_ms !== null, lease };
        }).immediate();
    }
    assertLease(requestId, lease) { const r = this.row(requestId); if (!r || r.state !== 'processing' || r.lease !== lease || r.lease_until_ms <= this.time())
        throw Error('DELETION_LEASE_CHANGED'); }
    identityDeleted(requestId, lease) { this.assertLease(requestId, lease); this.db.prepare('UPDATE account_deletion_requests SET identity_deleted_at_ms=COALESCE(identity_deleted_at_ms,?) WHERE request_id=? AND lease=?').run(this.time(), requestId, lease); }
    complete(requestId, lease) { this.assertLease(requestId, lease); if (this.row(requestId)?.identity_deleted_at_ms == null)
        throw Error('DELETION_IDENTITY_PENDING'); this.db.prepare("UPDATE account_deletion_requests SET state='completed',completed_at_ms=?,lease=NULL,lease_until_ms=NULL WHERE request_id=? AND lease=?").run(this.time(), requestId, lease); return receipt(this.row(requestId)); }
    retry(requestId, lease) { this.db.prepare("UPDATE account_deletion_requests SET state='requested',lease=NULL,lease_until_ms=NULL WHERE request_id=? AND lease=? AND state='processing'").run(requestId, lease); }
    /** Completed request metadata follows the existing 24-hour security-history horizon. Pending requests are never silently dropped. */
    purgeCompleted() { const removed = this.db.prepare("DELETE FROM account_deletion_requests WHERE state='completed' AND completed_at_ms<=?").run(this.time() - 24 * 60 * 60_000).changes; (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db); return removed; }
    close() { this.db.close(); }
}
exports.SqliteAccountDeletionRequests = SqliteAccountDeletionRequests;
