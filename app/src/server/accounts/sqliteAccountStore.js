"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteAccountStore = exports.ACCOUNT_STORE_INDEXES = exports.ACCOUNT_STORE_TABLES = exports.ACCOUNT_DELETION_FENCE_MS = exports.ACCOUNT_PURGE_BATCH_PER_TABLE = exports.ACCOUNT_HISTORY_RETENTION_MS = exports.ACCOUNT_REQUEST_LIMIT_PER_INSTALL = exports.ACCOUNT_STORE_SCHEMA_VERSION = exports.ACCOUNT_STORE_APPLICATION_ID = void 0;
exports.accountStorePathIsContained = accountStorePathIsContained;
const privateStoreCleanup_1 = require("./privateStoreCleanup");
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
exports.ACCOUNT_STORE_APPLICATION_ID = 0x56415331;
exports.ACCOUNT_STORE_SCHEMA_VERSION = 2;
exports.ACCOUNT_REQUEST_LIMIT_PER_INSTALL = 256;
exports.ACCOUNT_HISTORY_RETENTION_MS = 24 * 60 * 60_000;
exports.ACCOUNT_PURGE_BATCH_PER_TABLE = 128;
exports.ACCOUNT_DELETION_FENCE_MS = exports.ACCOUNT_HISTORY_RETENTION_MS;
exports.ACCOUNT_STORE_TABLES = {
    account_deletion_fences: `CREATE TABLE account_deletion_fences (identity_hash TEXT PRIMARY KEY NOT NULL CHECK(length(identity_hash)=64),expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms>0)) STRICT`,
    accounts: `CREATE TABLE accounts (
    account_id TEXT PRIMARY KEY NOT NULL,
    issuer TEXT NOT NULL CHECK(length(issuer) BETWEEN 1 AND 256),
    subject TEXT NOT NULL CHECK(length(subject) BETWEEN 1 AND 128),
    obfuscated_account_id TEXT NOT NULL UNIQUE CHECK(length(obfuscated_account_id)=64 AND obfuscated_account_id NOT GLOB '*[^0-9a-f]*'),
    disabled_at_ms INTEGER CHECK(disabled_at_ms IS NULL OR disabled_at_ms>=0),
    UNIQUE(issuer,subject)
  ) STRICT`,
    install_state: `CREATE TABLE install_state (
    install_token_id TEXT PRIMARY KEY NOT NULL,
    install_session_id TEXT NOT NULL,
    generation INTEGER NOT NULL CHECK(generation>=1),
    current_request_id TEXT NOT NULL UNIQUE REFERENCES exchange_requests(request_id) DEFERRABLE INITIALLY DEFERRED,
    expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms>0)
  ) STRICT`,
    exchange_requests: `CREATE TABLE exchange_requests (
    request_id TEXT PRIMARY KEY NOT NULL,
    install_token_id TEXT NOT NULL REFERENCES install_state(install_token_id) ON DELETE RESTRICT,
    install_session_id TEXT NOT NULL,
    generation INTEGER NOT NULL CHECK(generation>=1),
    install_expires_at_ms INTEGER NOT NULL CHECK(install_expires_at_ms>0),
    state TEXT NOT NULL CHECK(state IN ('pending','completed','failed','cancelled')),
    created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
    UNIQUE(request_id,install_token_id,install_session_id,generation)
  ) STRICT`,
    account_sessions: `CREATE TABLE account_sessions (
    session_id TEXT PRIMARY KEY NOT NULL,
    token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
    account_id TEXT NOT NULL REFERENCES accounts(account_id) ON DELETE RESTRICT,
    install_token_id TEXT NOT NULL REFERENCES install_state(install_token_id) ON DELETE RESTRICT,
    install_session_id TEXT NOT NULL,
    generation INTEGER NOT NULL CHECK(generation>=1),
    request_id TEXT NOT NULL UNIQUE,
    expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms>0),
    revoked_at_ms INTEGER CHECK(revoked_at_ms IS NULL OR revoked_at_ms>=0),
    FOREIGN KEY(request_id,install_token_id,install_session_id,generation)
      REFERENCES exchange_requests(request_id,install_token_id,install_session_id,generation) ON DELETE RESTRICT
  ) STRICT`,
};
exports.ACCOUNT_STORE_INDEXES = {
    account_sessions_by_install_revocation: 'CREATE INDEX account_sessions_by_install_revocation ON account_sessions(install_token_id,revoked_at_ms)',
    account_sessions_by_account_revocation: 'CREATE INDEX account_sessions_by_account_revocation ON account_sessions(account_id,revoked_at_ms)',
    account_sessions_by_expiry: 'CREATE INDEX account_sessions_by_expiry ON account_sessions(expires_at_ms)',
    exchange_requests_by_install_created: 'CREATE INDEX exchange_requests_by_install_created ON exchange_requests(install_token_id,created_at_ms)',
};
function invalid() { throw new gatewayError_1.GatewayError('AUTH_INVALID'); }
const integer = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const identifier = (v, min = 1) => typeof v === 'string' && new RegExp(`^[A-Za-z0-9_-]{${min},128}$`).test(v);
const requestNonce = (v) => typeof v === 'string' && /^areq_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const hash = (token) => (0, crypto_1.createHash)('sha256').update(token).digest('hex');
const normalize = (sql) => sql.replace(/\s+/g, ' ').trim();
const stringIdentity = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && v.trim() === v && !/[\x00-\x1f\x7f-\x9f]/.test(v);
function safeLeaf(path) {
    try {
        const stat = (0, fs_1.lstatSync)(path);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
            invalid();
        // Windows mode bits do not describe NTFS ACLs. Production runtime rejects
        // Windows rather than treating a successful chmod/open mode as privacy.
        if (process.platform !== 'win32' && ((stat.mode & 0o777) !== 0o600 ||
            (typeof process.getuid === 'function' && stat.uid !== process.getuid())))
            invalid();
    }
    catch (error) {
        if (error.code !== 'ENOENT')
            throw error;
    }
}
/** Lexical boundary used before ANY file creation. Explicit styles allow the
 * same production predicate to be tested with Windows paths on a POSIX host.
 * Only canonical local paths are accepted; UNC/device namespaces are excluded.
 */
function accountStorePathIsContained(path, root, style = process.platform === 'win32' ? 'win32' : 'posix') {
    const api = style === 'win32' ? path_1.win32 : path_1.posix;
    const canonical = (value) => {
        if (typeof value !== 'string' || !api.isAbsolute(value) || api.resolve(value) !== value || /[\x00-\x1f\x7f]/.test(value))
            return false;
        if (style === 'win32' ? !/^[A-Za-z]:\\/.test(value) : value.includes('\\'))
            return false;
        const parts = value.slice(style === 'win32' ? 3 : 1).split(/[\\/]/);
        return parts.every(part => !!part && part !== '.' && part !== '..' && !part.includes(':') &&
            (style !== 'win32' || (!/[. ]$/.test(part) && !/^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9쨔짼쨀]|LPT[1-9쨔짼쨀])(?:\.|$)/i.test(part))));
    };
    if (!canonical(root) || !canonical(path) || root === api.parse(root).root)
        return false;
    const inside = api.relative(root, path);
    return !!inside && !api.isAbsolute(inside) && !inside.split(/[\\/]/).some(part => part === '..');
}
function safePath(path, root) {
    if (!accountStorePathIsContained(path, root))
        invalid();
    if ((0, fs_1.realpathSync)(root) !== root || !(0, fs_1.lstatSync)(root).isDirectory() || (0, fs_1.realpathSync)((0, path_1.dirname)(path)) !== (0, path_1.dirname)(path))
        invalid();
    for (const suffix of ['', '-wal', '-shm', '-journal'])
        safeLeaf(path + suffix);
}
function createPrivateFileIfAbsent(path) {
    try {
        (0, fs_1.lstatSync)(path);
    }
    catch (error) {
        if (error.code !== 'ENOENT')
            throw error;
        const fd = (0, fs_1.openSync)(path, fs_1.constants.O_WRONLY | fs_1.constants.O_CREAT | fs_1.constants.O_EXCL | fs_1.constants.O_NOFOLLOW, 0o600);
        (0, fs_1.closeSync)(fd);
    }
}
/** Dedicated server identity store. Callers verify the Firebase SDK and live
 * installation proof before/after asynchronous work. No learning/beta DB,
 * password/email/JWT storage, provider calls, product grants or reset/migration.
 */
class SqliteAccountStore {
    path;
    now;
    db;
    constructor(path, persistentRoot, now = Date.now) {
        this.path = path;
        this.now = now;
        let opened;
        try {
            safePath(path, persistentRoot);
            createPrivateFileIfAbsent(path);
            opened = new better_sqlite3_1.default(path);
            this.db = opened;
            const app = opened.pragma('application_id', { simple: true }), version = opened.pragma('user_version', { simple: true });
            const objects = opened.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all();
            const fresh = app === 0 && version === 0 && objects.length === 0;
            const definitions = { ...exports.ACCOUNT_STORE_TABLES, ...exports.ACCOUNT_STORE_INDEXES };
            const legacyDefinitions = Object.fromEntries(Object.entries(definitions).filter(([name]) => name !== 'account_deletion_fences'));
            const expected = version === 1 ? legacyDefinitions : definitions;
            if (!fresh && (app !== exports.ACCOUNT_STORE_APPLICATION_ID || ![1, 2].includes(version) || objects.length !== Object.keys(expected).length || objects.some(row => !['table', 'index'].includes(row.type) || !Object.hasOwn(expected, row.name) || normalize(row.sql) !== normalize(expected[row.name]))))
                invalid();
            if (opened.pragma('quick_check').some(row => row.quick_check !== 'ok'))
                invalid();
            opened.pragma('foreign_keys=ON');
            opened.pragma('synchronous=FULL');
            opened.pragma('busy_timeout=5000');
            if (fresh)
                opened.transaction(() => {
                    for (const sql of Object.values(exports.ACCOUNT_STORE_TABLES))
                        opened.exec(sql);
                    for (const sql of Object.values(exports.ACCOUNT_STORE_INDEXES))
                        opened.exec(sql);
                    opened.pragma(`application_id=${exports.ACCOUNT_STORE_APPLICATION_ID}`);
                    opened.pragma('user_version=2');
                }).immediate();
            if (!fresh && version === 1)
                opened.transaction(() => { opened.exec(exports.ACCOUNT_STORE_TABLES.account_deletion_fences); opened.pragma('user_version=2'); }).immediate();
            opened.pragma('secure_delete=ON');
            if (opened.pragma('foreign_key_check').length)
                invalid();
            opened.pragma('journal_mode=WAL');
            safePath(path, persistentRoot);
        }
        catch (error) {
            if (opened?.open)
                opened.close();
            if (error instanceof gatewayError_1.GatewayError)
                throw error;
            throw new gatewayError_1.GatewayError('AUTH_INVALID');
        }
    }
    timestamp() { const value = this.now(); if (!integer(value))
        invalid(); return value; }
    proof(value, time) {
        if (!value || !identifier(value.tokenId) || !identifier(value.sessionId) || !integer(value.expiresAtMs))
            invalid();
        if (value.expiresAtMs <= time)
            throw new gatewayError_1.GatewayError('AUTH_EXPIRED');
        return { tokenId: value.tokenId, sessionId: value.sessionId, expiresAtMs: value.expiresAtMs };
    }
    ticket(value) {
        if (!value || !identifier(value.installTokenId) || !identifier(value.installSessionId) || !requestNonce(value.requestId) || !integer(value.generation) || value.generation < 1)
            invalid();
        return { ...value };
    }
    current(ticket, state = 'pending') {
        return this.db.prepare(`SELECT r.* FROM exchange_requests r JOIN install_state i ON i.install_token_id=r.install_token_id
      WHERE r.request_id=? AND r.install_token_id=? AND r.install_session_id=? AND r.generation=? AND r.state=?
      AND i.install_session_id=r.install_session_id AND i.generation=r.generation AND i.current_request_id=r.request_id`).get(ticket.requestId, ticket.installTokenId, ticket.installSessionId, ticket.generation, state) ?? null;
    }
    revokeInstall(tokenId, time) { this.db.prepare('UPDATE account_sessions SET revoked_at_ms=? WHERE install_token_id=? AND revoked_at_ms IS NULL').run(time, tokenId); }
    /** Read-only challenge. A live installation proof gives ordering, never an account grant. */
    installRevision(raw) {
        const proof = this.proof(raw, this.timestamp());
        const current = this.db.prepare('SELECT * FROM install_state WHERE install_token_id=?').get(proof.tokenId);
        if (!current)
            return 0;
        if (current.install_session_id !== proof.sessionId)
            invalid();
        return current.generation;
    }
    purgeRows(time, installTokenId) {
        this.db.prepare(`DELETE FROM account_deletion_fences WHERE identity_hash IN (SELECT identity_hash FROM account_deletion_fences WHERE expires_at_ms<=? ORDER BY expires_at_ms LIMIT ${exports.ACCOUNT_PURGE_BATCH_PER_TABLE})`).run(time);
        const cutoff = time - exports.ACCOUNT_HISTORY_RETENTION_MS;
        const scope = installTokenId === undefined ? '' : ' AND install_token_id=?';
        const sessionParameters = installTokenId === undefined ? [cutoff] : [cutoff, installTokenId];
        const sessions = this.db.prepare(`DELETE FROM account_sessions WHERE session_id IN (
      SELECT session_id FROM account_sessions WHERE expires_at_ms<=?${scope}
      ORDER BY expires_at_ms,session_id LIMIT ${exports.ACCOUNT_PURGE_BATCH_PER_TABLE})`).run(...sessionParameters).changes;
        const requestScope = installTokenId === undefined ? '' : ' AND r.install_token_id=?';
        const requests = this.db.prepare(`DELETE FROM exchange_requests WHERE request_id IN (
      SELECT r.request_id FROM exchange_requests r JOIN install_state i ON i.install_token_id=r.install_token_id
      WHERE r.created_at_ms<=?${requestScope} AND r.state IN ('completed','failed','cancelled')
      AND r.request_id<>i.current_request_id AND NOT EXISTS(SELECT 1 FROM account_sessions s WHERE s.request_id=r.request_id)
      ORDER BY r.created_at_ms,r.request_id LIMIT ${exports.ACCOUNT_PURGE_BATCH_PER_TABLE})`).run(...sessionParameters).changes;
        return { sessions, requests };
    }
    /** Hourly-runtime seam; at most 128 sessions + 128 requests per invocation.
     * Current nonce/generation and pending/unexpired data are never reset or removed.
     */
    purge() { const removed = this.db.transaction(() => this.purgeRows(this.timestamp())).immediate(); (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db); return removed; }
    admit(installTokenId, time) {
        this.purgeRows(time, installTokenId);
        const count = this.db.prepare('SELECT count(*) AS count FROM exchange_requests WHERE install_token_id=?').get(installTokenId).count;
        if (count >= exports.ACCOUNT_REQUEST_LIMIT_PER_INSTALL)
            throw new gatewayError_1.GatewayError('RATE_LIMITED');
    }
    beginExchange(raw, requestId, expectedRevision) {
        const proof = this.proof(raw, this.timestamp());
        if (!requestNonce(requestId) || !integer(expectedRevision))
            invalid();
        return this.db.transaction(() => {
            const time = this.timestamp();
            this.proof(proof, time);
            if (this.db.prepare('SELECT 1 FROM exchange_requests WHERE request_id=?').get(requestId))
                invalid();
            const previous = this.db.prepare('SELECT * FROM install_state WHERE install_token_id=?').get(proof.tokenId);
            if ((previous?.generation ?? 0) !== expectedRevision || (previous && previous.install_session_id !== proof.sessionId))
                invalid();
            this.admit(proof.tokenId, time);
            const generation = (previous?.generation ?? 0) + 1;
            if (!Number.isSafeInteger(generation))
                invalid();
            this.revokeInstall(proof.tokenId, time);
            this.db.prepare("UPDATE exchange_requests SET state='cancelled' WHERE install_token_id=? AND state='pending'").run(proof.tokenId);
            this.db.prepare(`INSERT INTO install_state VALUES(?,?,?,?,?) ON CONFLICT(install_token_id) DO UPDATE SET
        install_session_id=excluded.install_session_id,generation=excluded.generation,current_request_id=excluded.current_request_id,expires_at_ms=excluded.expires_at_ms`).run(proof.tokenId, proof.sessionId, generation, requestId, proof.expiresAtMs);
            this.db.prepare("INSERT INTO exchange_requests VALUES(?,?,?,?,?,'pending',?)").run(requestId, proof.tokenId, proof.sessionId, generation, proof.expiresAtMs, time);
            return Object.freeze({ installTokenId: proof.tokenId, installSessionId: proof.sessionId, requestId, generation });
        }).immediate();
    }
    finishExchange(rawTicket, raw, expiresAtMs) {
        const ticket = this.ticket(rawTicket);
        const identity = { issuer: raw?.issuer, subject: raw?.subject, provider: raw?.provider, expiresAtMs: raw?.expiresAtMs, authenticatedAtMs: raw?.authenticatedAtMs };
        return this.db.transaction(() => {
            const time = this.timestamp(), request = this.current(ticket);
            if (!request)
                invalid();
            if (identity.provider !== 'firebase' || !stringIdentity(identity.issuer, 256) || !stringIdentity(identity.subject, 128) || !integer(identity.expiresAtMs) || !integer(identity.authenticatedAtMs) || identity.authenticatedAtMs > time)
                invalid();
            if (identity.expiresAtMs <= time || request.install_expires_at_ms <= time)
                throw new gatewayError_1.GatewayError('AUTH_EXPIRED');
            if (!integer(expiresAtMs) || expiresAtMs <= time || expiresAtMs > Math.min(identity.expiresAtMs, request.install_expires_at_ms, time + 15 * 60_000))
                invalid();
            if (this.db.prepare('SELECT 1 FROM account_deletion_fences WHERE identity_hash=? AND expires_at_ms>?').get(hash(JSON.stringify([identity.issuer, identity.subject])), time))
                throw new gatewayError_1.GatewayError('AUTH_REVOKED');
            let account = this.db.prepare('SELECT * FROM accounts WHERE issuer=? AND subject=?').get(identity.issuer, identity.subject);
            if (account?.disabled_at_ms !== undefined && account.disabled_at_ms !== null)
                throw new gatewayError_1.GatewayError('AUTH_REVOKED');
            if (!account) {
                account = { account_id: 'va_' + (0, crypto_1.randomUUID)(), issuer: identity.issuer, subject: identity.subject, obfuscated_account_id: (0, crypto_1.randomBytes)(32).toString('hex'), disabled_at_ms: null };
                this.db.prepare('INSERT INTO accounts VALUES(?,?,?,?,NULL)').run(account.account_id, account.issuer, account.subject, account.obfuscated_account_id);
            }
            const sessionId = 'vasn_' + (0, crypto_1.randomUUID)(), sessionToken = 'vas_' + (0, crypto_1.randomBytes)(32).toString('base64url');
            this.db.prepare('INSERT INTO account_sessions VALUES(?,?,?,?,?,?,?,?,NULL)').run(sessionId, hash(sessionToken), account.account_id, ticket.installTokenId, ticket.installSessionId, ticket.generation, ticket.requestId, expiresAtMs);
            this.db.prepare("UPDATE exchange_requests SET state='completed' WHERE request_id=?").run(ticket.requestId);
            return { principal: this.principal(account, sessionId, expiresAtMs), sessionToken, requestId: ticket.requestId };
        }).immediate();
    }
    failExchange(raw) {
        const ticket = this.ticket(raw);
        return this.db.transaction(() => {
            const time = this.timestamp();
            if (!this.current(ticket))
                return false;
            this.db.prepare("UPDATE exchange_requests SET state='failed' WHERE request_id=?").run(ticket.requestId);
            this.revokeInstall(ticket.installTokenId, time);
            return true;
        }).immediate();
    }
    logout(raw, requestId) {
        const proof = this.proof(raw, this.timestamp());
        if (!requestNonce(requestId))
            invalid();
        return this.db.transaction(() => {
            const time = this.timestamp();
            this.proof(proof, time);
            const current = this.db.prepare('SELECT * FROM install_state WHERE install_token_id=?').get(proof.tokenId);
            const request = this.db.prepare('SELECT state FROM exchange_requests WHERE request_id=?').get(requestId);
            if (!request) {
                // Logout can arrive before its session HTTP packet. Keep a durable tombstone.
                // A different current account/nonce is never changed by this cancellation.
                this.admit(proof.tokenId, time);
                const generation = current?.generation ?? 1;
                if (!current)
                    this.db.prepare('INSERT INTO install_state VALUES(?,?,?,?,?)').run(proof.tokenId, proof.sessionId, generation, requestId, proof.expiresAtMs);
                this.db.prepare("INSERT INTO exchange_requests VALUES(?,?,?,?,?,'cancelled',?)").run(requestId, proof.tokenId, proof.sessionId, generation, proof.expiresAtMs, time);
                return true;
            }
            if (!current || current.install_session_id !== proof.sessionId || current.current_request_id !== requestId || !['pending', 'completed'].includes(request.state))
                return false;
            if (!Number.isSafeInteger(current.generation + 1))
                invalid();
            this.revokeInstall(proof.tokenId, time);
            this.db.prepare("UPDATE exchange_requests SET state='cancelled' WHERE request_id=?").run(requestId);
            this.db.prepare('UPDATE install_state SET generation=generation+1 WHERE install_token_id=?').run(proof.tokenId);
            return true;
        }).immediate();
    }
    authenticate(raw, sessionToken) {
        return this.db.transaction(() => {
            const time = this.timestamp(), proof = this.proof(raw, time);
            if (typeof sessionToken !== 'string' || !/^vas_[A-Za-z0-9_-]{43}$/.test(sessionToken))
                invalid();
            const session = this.db.prepare(`SELECT s.*,a.issuer,a.subject,a.obfuscated_account_id,a.disabled_at_ms FROM account_sessions s
      JOIN accounts a ON a.account_id=s.account_id WHERE s.token_hash=?`).get(hash(sessionToken));
            if (!session)
                invalid();
            if (session.revoked_at_ms !== null || session.disabled_at_ms !== null)
                throw new gatewayError_1.GatewayError('AUTH_REVOKED');
            if (session.expires_at_ms <= time)
                throw new gatewayError_1.GatewayError('AUTH_EXPIRED');
            const current = this.db.prepare('SELECT * FROM install_state WHERE install_token_id=?').get(proof.tokenId);
            if (!current || session.install_token_id !== proof.tokenId || session.install_session_id !== proof.sessionId || current.install_session_id !== proof.sessionId || current.generation !== session.generation || current.current_request_id !== session.request_id)
                invalid();
            if (!this.current({ installTokenId: proof.tokenId, installSessionId: proof.sessionId, requestId: session.request_id, generation: session.generation }, 'completed'))
                invalid();
            const expiresAtMs = Math.min(session.expires_at_ms, proof.expiresAtMs, current.expires_at_ms);
            if (expiresAtMs <= time)
                throw new gatewayError_1.GatewayError('AUTH_EXPIRED');
            return { principal: this.principal(session, session.session_id, expiresAtMs), requestId: session.request_id, installTokenId: proof.tokenId, installSessionId: proof.sessionId, generation: session.generation, expiresAtMs };
        }).deferred();
    }
    principal(account, sessionId, expiresAtMs) {
        const identity = Object.freeze({ accountId: account.account_id, provider: 'firebase', issuer: account.issuer, subject: account.subject });
        const session = Object.freeze({ sessionId, accountId: account.account_id, expiresAtMs, revoked: false });
        return Object.freeze({ account: Object.freeze({ kind: 'signed_in', identity, session }), obfuscatedAccountId: account.obfuscated_account_id });
    }
    /** Worker uses only the existing server-owned pseudonymous Play binding; no interactive session is invented. */
    billingBinding(accountId) {
        if (!identifier(accountId))
            invalid();
        const row = this.db.prepare('SELECT obfuscated_account_id,disabled_at_ms FROM accounts WHERE account_id=?').get(accountId);
        if (!row || row.disabled_at_ms !== null)
            invalid();
        return row.obfuscated_account_id;
    }
    /** Resolve a Publisher binding against existing server-owned identities only.
     * Session expiry/logout does not disable an account. Missing, revoked or
     * ambiguous ownership must never create an account or authorize a grant.
     */
    accountForBillingBinding(binding) {
        if (typeof binding !== 'string' || binding.length !== 64 || !/^[0-9a-f]{64}$/.test(binding))
            return null;
        const rows = this.db.prepare('SELECT account_id,disabled_at_ms FROM accounts WHERE obfuscated_account_id=? LIMIT 2').all(binding);
        if (rows.length !== 1 || rows[0].disabled_at_ms !== null || !identifier(rows[0].account_id))
            return null;
        return rows[0].account_id;
    }
    isAccountActive(accountId) {
        if (!identifier(accountId))
            invalid();
        return !!this.db.prepare('SELECT 1 FROM accounts WHERE account_id=? AND disabled_at_ms IS NULL').get(accountId);
    }
    revokeAccount(accountId) {
        if (!identifier(accountId))
            invalid();
        this.db.transaction(() => { const time = this.timestamp(); this.db.prepare('UPDATE accounts SET disabled_at_ms=COALESCE(disabled_at_ms,?) WHERE account_id=?').run(time, accountId); this.db.prepare('UPDATE account_sessions SET revoked_at_ms=COALESCE(revoked_at_ms,?) WHERE account_id=?').run(time, accountId); }).immediate();
    }
    deletionIdentity(accountId) {
        if (!identifier(accountId))
            invalid();
        const row = this.db.prepare('SELECT issuer,subject FROM accounts WHERE account_id=?').get(accountId);
        return row ? Object.freeze({ ...row }) : null;
    }
    /** Account-owned rows only. Shared install/exchange history and bounded login
     * fences require their own scope; this digest is not a global erasure claim. */
    deletionInventory(accountId) {
        if (!identifier(accountId))
            invalid();
        return this.db.transaction(() => {
            const scope = 'accounts', tables = {
                accounts: this.db.prepare('SELECT * FROM accounts WHERE account_id=? ORDER BY account_id').all(accountId),
                account_sessions: this.db.prepare('SELECT * FROM account_sessions WHERE account_id=? ORDER BY session_id').all(accountId),
            };
            return { scope, count: Object.values(tables).reduce((n, rows) => n + rows.length, 0), digest: hash(JSON.stringify({ scope, tables })), blockers: [] };
        }).deferred();
    }
    /** Pins identity, billing binding and every session field except the two
     * intentional revocation timestamps changed by revokeAccount(). */
    deletionSourceDigest(accountId) {
        if (!identifier(accountId))
            invalid();
        return this.db.transaction(() => {
            const accounts = this.db.prepare('SELECT * FROM accounts WHERE account_id=? ORDER BY account_id').all(accountId)
                .map(({ disabled_at_ms, ...row }) => row);
            const account_sessions = this.db.prepare('SELECT * FROM account_sessions WHERE account_id=? ORDER BY session_id').all(accountId)
                .map(({ revoked_at_ms, ...row }) => row);
            return hash(JSON.stringify({ scope: 'accounts-source', tables: { accounts, account_sessions } }));
        }).deferred();
    }
    deleteAccountData(accountId) {
        if (!identifier(accountId))
            invalid();
        this.db.transaction(() => {
            const row = this.db.prepare('SELECT issuer,subject,disabled_at_ms FROM accounts WHERE account_id=?').get(accountId);
            if (!row)
                return;
            if (row.disabled_at_ms === null)
                throw Error('ACCOUNT_DELETION_NOT_REVOKED');
            // Scoped, bounded fence: no other account's login exchange is cancelled.
            this.db.prepare('INSERT INTO account_deletion_fences VALUES(?,?) ON CONFLICT(identity_hash) DO UPDATE SET expires_at_ms=MAX(expires_at_ms,excluded.expires_at_ms)').run(hash(JSON.stringify([row.issuer, row.subject])), this.timestamp() + exports.ACCOUNT_DELETION_FENCE_MS);
            this.db.prepare('DELETE FROM account_sessions WHERE account_id=?').run(accountId);
            this.db.prepare('DELETE FROM accounts WHERE account_id=?').run(accountId);
        }).immediate();
        (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db);
    }
    close() { this.db.close(); }
}
exports.SqliteAccountStore = SqliteAccountStore;
