"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteSubscriptionStore = void 0;
const privateStoreCleanup_1 = require("../accounts/privateStoreCleanup");
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const contracts_1 = require("../../commerce/billing/contracts");
const playPublisher_1 = require("./playPublisher");
const APP_ID = 0x56534259;
const SQL = {
    billing_accounts: `CREATE TABLE billing_accounts (account_id TEXT PRIMARY KEY NOT NULL,
    revision INTEGER NOT NULL CHECK(revision BETWEEN 0 AND 9007199254740991))`,
    billing_subscriptions: `CREATE TABLE billing_subscriptions (
    purchase_ref TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES billing_accounts(account_id),
    revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991), bound INTEGER NOT NULL CHECK(bound IN(0,1)),
    verified INTEGER NOT NULL CHECK(verified IN(0,1)), encrypted_token BLOB, snapshot TEXT,
    CHECK((bound=0 AND encrypted_token IS NULL AND snapshot IS NULL) OR (bound=1 AND encrypted_token IS NOT NULL AND snapshot IS NOT NULL)))`,
};
const REVOCATIONS = 'CREATE TABLE billing_revocations (purchase_ref TEXT PRIMARY KEY NOT NULL)';
const normalized = (sql) => sql.replace(/\s+/g, ' ').trim();
const deletionHash = (value) => (0, crypto_1.createHash)('sha256').update(JSON.stringify(value)).digest('hex');
const accountIdValid = (id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 256;
/** Dedicated server DB. No learning/beta/commerce migrations. Tokens are encrypted at rest, never returned to clients.
 * Supply an approved, persistent 32-byte encryption key. Key creation, rotation and infrastructure setup are external.
 * Protected directory and one host/local disk are required, as with SqliteCommerceRepository. */
class SqliteSubscriptionStore {
    now;
    db;
    key;
    closed = false;
    constructor(path, persistentRoot, encryptionKey, now = Date.now) {
        this.now = now;
        if (!Buffer.isBuffer(encryptionKey) || encryptionKey.length !== 32)
            throw Error('BILLING_KEY_REQUIRED');
        const root = (0, path_1.resolve)(persistentRoot), file = (0, path_1.resolve)(path);
        const unsafe = (candidate) => {
            try {
                const stat = (0, fs_1.lstatSync)(candidate);
                return !stat.isFile() || stat.isSymbolicLink() || stat.nlink > 1;
            }
            catch (error) {
                if (error.code !== 'ENOENT')
                    throw error;
                return false;
            }
        };
        if (!(0, path_1.isAbsolute)(path) || !(0, path_1.isAbsolute)(persistentRoot) || root === (0, path_1.parse)(root).root || (0, path_1.basename)(file) !== 'subscriptions.sqlite'
            || (0, path_1.dirname)(file) !== root || (0, fs_1.realpathSync)(root) !== root || ['', '-wal', '-shm', '-journal'].some(suffix => unsafe(file + suffix)))
            throw Error('INVALID_SUBSCRIPTION_PATH');
        this.key = Buffer.from(encryptionKey);
        this.db = new better_sqlite3_1.default(file);
        try {
            this.db.pragma('busy_timeout = 5000');
            this.db.pragma('foreign_keys = ON');
            this.db.transaction(() => {
                const appId = this.db.pragma('application_id', { simple: true }), version = this.db.pragma('user_version', { simple: true });
                const objects = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                if ((appId === 0 || appId === APP_ID) && version === 0 && !objects.length) {
                    Object.values(SQL).forEach(sql => this.db.exec(sql));
                    this.db.exec(REVOCATIONS);
                    this.db.pragma(`application_id = ${APP_ID}`);
                    this.db.pragma('user_version = 2');
                }
                else {
                    const expected = version === 1 ? SQL : { ...SQL, billing_revocations: REVOCATIONS };
                    if (appId !== APP_ID || ![1, 2].includes(Number(version)) || objects.length !== Object.keys(expected).length
                        || !objects.every(row => row.type === 'table' && Object.hasOwn(expected, row.name) && normalized(row.sql) === normalized(expected[row.name])))
                        throw Error('NOT_SUBSCRIPTION_DATABASE');
                }
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok' || this.db.pragma('foreign_key_check').length)
                    throw Error('SUBSCRIPTION_INTEGRITY_FAILED');
                if (this.db.pragma('user_version', { simple: true }) === 1) {
                    this.db.exec(REVOCATIONS);
                    this.db.pragma('user_version = 2');
                }
            }).immediate();
            this.db.pragma('journal_mode = WAL');
            this.db.pragma('synchronous = FULL');
            this.db.pragma('secure_delete = ON');
        }
        catch (error) {
            this.db.close();
            this.key.fill(0);
            throw error;
        }
    }
    row(ref) { return this.db.prepare('SELECT * FROM billing_subscriptions WHERE purchase_ref=?').get(ref); }
    boundOwner(token) { if (!(0, contracts_1.isPurchaseToken)(token))
        throw Error('INVALID_PURCHASE_TOKEN'); const r = this.row((0, playPublisher_1.purchaseReference)(token)); return r?.bound ? r.account_id : null; }
    accountRevision(accountId) {
        const row = this.db.prepare('SELECT revision FROM billing_accounts WHERE account_id=?').get(accountId);
        if (!row)
            throw Error('ACCOUNT_REQUIRED');
        return row.revision;
    }
    /** Called only after server account authentication. Session revocation is owned by the account provider. */
    registerAccount(accountId) {
        if (!accountIdValid(accountId))
            throw Error('ACCOUNT_REQUIRED');
        this.db.prepare('INSERT OR IGNORE INTO billing_accounts VALUES(?,0)').run(accountId);
    }
    /** Call synchronously on account logout/revocation to fence pending responses on all connections. Keeps durable ownership. */
    invalidateAccount(accountId) {
        if (!accountIdValid(accountId))
            throw Error('ACCOUNT_REQUIRED');
        this.db.transaction(() => {
            this.db.prepare('UPDATE billing_accounts SET revision=revision+1 WHERE account_id=?').run(accountId);
            this.db.prepare('DELETE FROM billing_subscriptions WHERE account_id=? AND bound=0').run(accountId);
            this.db.prepare('UPDATE billing_subscriptions SET revision=revision+1,verified=0 WHERE account_id=?').run(accountId);
        }).immediate();
    }
    begin(accountId, token) {
        if (!accountIdValid(accountId))
            throw Error('ACCOUNT_REQUIRED');
        const ref = (0, playPublisher_1.purchaseReference)(token);
        return this.db.transaction(() => {
            if (this.purchaseBlocked(ref))
                throw Error('PURCHASE_REVOKED');
            const accountRevision = this.accountRevision(accountId), previous = this.row(ref);
            if (previous?.bound && previous.account_id !== accountId)
                throw Error('PURCHASE_ACCOUNT_MISMATCH');
            if (!previous) {
                // An account can hold at most eight claims; anonymous/failed claims cannot grow the DB without bound per account.
                const count = this.db.prepare('SELECT COUNT(*) n FROM billing_subscriptions WHERE account_id=?').get(accountId);
                if (count.n >= 8)
                    throw Error('PURCHASE_LIMIT');
                this.db.prepare('INSERT INTO billing_subscriptions VALUES(?,?,1,0,0,NULL,NULL)').run(ref, accountId);
            }
            else
                this.db.prepare('UPDATE billing_subscriptions SET account_id=?,revision=revision+1,verified=0 WHERE purchase_ref=?').run(accountId, ref);
            return { purchaseRef: ref, accountId, revision: this.row(ref).revision, accountRevision };
        }).immediate();
    }
    current(ticket) {
        const row = this.row(ticket.purchaseRef);
        return row && !this.purchaseBlocked(ticket.purchaseRef) && row.account_id === ticket.accountId && row.revision === ticket.revision
            && this.accountRevision(ticket.accountId) === ticket.accountRevision ? row : undefined;
    }
    verified(ticket) { return !this.closed && this.current(ticket)?.verified === 1; }
    /** Source guard and trusted synchronous local projection publication have no asynchronous gap.
     * Every integration path must acquire locks in source-store -> commerce-store order. */
    reconcile(ticket, publish) {
        if (this.closed)
            return false;
        return this.db.transaction(() => {
            if (this.current(ticket)?.verified !== 1)
                return false;
            if (publish() !== undefined)
                throw Error('ASYNC_RECONCILIATION_NOT_ALLOWED');
            return this.current(ticket)?.verified === 1;
        }).immediate();
    }
    matchesVerified(accountId, snapshot) {
        if (this.closed)
            return false;
        const row = this.row(snapshot.purchaseRef);
        if (!row || row.account_id !== accountId || !row.bound || !row.verified || !row.snapshot)
            return false;
        const current = JSON.parse(row.snapshot);
        return current.productId === snapshot.productId && current.basePlanId === snapshot.basePlanId && current.state === snapshot.state
            && current.expiresAtMs === snapshot.expiresAtMs && current.verifiedAtMs === snapshot.verifiedAtMs;
    }
    discardUnbound(ticket) {
        if (this.closed)
            return;
        this.db.prepare('DELETE FROM billing_subscriptions WHERE purchase_ref=? AND account_id=? AND revision=? AND bound=0')
            .run(ticket.purchaseRef, ticket.accountId, ticket.revision);
    }
    publish(ticket, token, binding, raw) {
        if (this.closed)
            return false;
        if (!(0, contracts_1.isPurchaseToken)(token) || !(0, contracts_1.isAccountBinding)(binding) || (0, playPublisher_1.purchaseReference)(token) !== ticket.purchaseRef || raw.purchaseRef !== ticket.purchaseRef)
            throw Error('PLAY_RESPONSE_INVALID');
        // Store only selected, already verified fields. No provider profile/receipt metadata.
        const snapshot = { purchaseRef: raw.purchaseRef, productId: raw.productId, basePlanId: raw.basePlanId, state: raw.state,
            expiresAtMs: raw.expiresAtMs, verifiedAtMs: raw.verifiedAtMs, eligible: raw.eligible, acknowledgementPending: raw.acknowledgementPending,
            ...(raw.allowancePeriodKey ? { allowancePeriodKey: raw.allowancePeriodKey } : {}) };
        return this.db.transaction(() => {
            if (!this.current(ticket))
                return false;
            const nonce = (0, crypto_1.randomBytes)(12), cipher = (0, crypto_1.createCipheriv)('aes-256-gcm', this.key, nonce);
            cipher.setAAD(Buffer.from(JSON.stringify([ticket.accountId, ticket.purchaseRef])));
            const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
            const encrypted = Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]);
            this.db.prepare('UPDATE billing_subscriptions SET bound=1,verified=1,encrypted_token=?,snapshot=? WHERE purchase_ref=?')
                .run(encrypted, JSON.stringify(snapshot), ticket.purchaseRef);
            return true;
        }).immediate();
    }
    /** Ack retry outcome is metadata only. It never creates an entitlement or changes credits. */
    acknowledged(ticket) {
        if (this.closed)
            return;
        this.db.transaction(() => {
            const row = this.current(ticket);
            if (!row?.snapshot || !row.verified)
                return;
            const snapshot = JSON.parse(row.snapshot);
            snapshot.acknowledgementPending = false;
            this.db.prepare('UPDATE billing_subscriptions SET snapshot=? WHERE purchase_ref=?').run(JSON.stringify(snapshot), ticket.purchaseRef);
        }).immediate();
    }
    /** Raw tokens stay in server memory and are queried again on status; no cached entitlement fallback. */
    tokensForAccount(accountId) {
        if (!accountIdValid(accountId))
            throw Error('ACCOUNT_REQUIRED');
        const rows = this.db.prepare('SELECT * FROM billing_subscriptions WHERE account_id=? AND bound=1 ORDER BY purchase_ref').all(accountId);
        return rows.map(row => {
            try {
                const encrypted = row.encrypted_token;
                const cipher = (0, crypto_1.createDecipheriv)('aes-256-gcm', this.key, encrypted.subarray(0, 12));
                cipher.setAuthTag(encrypted.subarray(12, 28));
                cipher.setAAD(Buffer.from(JSON.stringify([accountId, row.purchase_ref])));
                const token = Buffer.concat([cipher.update(encrypted.subarray(28)), cipher.final()]).toString('utf8');
                if ((0, playPublisher_1.purchaseReference)(token) !== row.purchase_ref)
                    throw Error();
                return token;
            }
            catch {
                throw Error('BILLING_TOKEN_UNAVAILABLE');
            }
        });
    }
    /** Bounded server-memory inventory; never emits raw tokens to a client/log. */
    pendingAcknowledgements(now, limit = 16) {
        if (this.closed || !Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 16)
            throw Error('BILLING_UNAVAILABLE');
        const rows = this.db.prepare("SELECT account_id,purchase_ref,snapshot FROM billing_subscriptions WHERE bound=1 AND verified=1 AND json_extract(snapshot,'$.acknowledgementPending')=1 AND json_extract(snapshot,'$.eligible')=1 AND json_extract(snapshot,'$.expiresAtMs')>? ORDER BY json_extract(snapshot,'$.verifiedAtMs'),purchase_ref LIMIT ?").all(now, limit);
        return rows.flatMap(row => {
            const value = JSON.parse(row.snapshot);
            if (!value.allowancePeriodKey)
                return [];
            const token = this.tokensForAccount(row.account_id).find(token => (0, playPublisher_1.purchaseReference)(token) === row.purchase_ref);
            if (!token)
                throw Error('BILLING_UNAVAILABLE');
            return [{ accountId: row.account_id, token, purchaseRef: row.purchase_ref, periodKey: value.allowancePeriodKey }];
        });
    }
    /** Capacity inventory only: latest provider-verified, unexpired paid owners.
     * A transient re-verification flag/logout does not erase a paid subscription.
     * This snapshot NEVER authorizes a dispatch or grants an allowance. */
    activePaidAccountCount(now, productId, basePlanId) {
        if (this.closed || !Number.isSafeInteger(now) || now < 0 || !productId || !basePlanId)
            throw Error('BILLING_UNAVAILABLE');
        const row = this.db.prepare(`SELECT COUNT(DISTINCT account_id) n FROM billing_subscriptions WHERE bound=1
      AND json_extract(snapshot,'$.eligible')=1
      AND json_extract(snapshot,'$.state') IN('active','canceled','grace')
      AND json_extract(snapshot,'$.expiresAtMs')>?
      AND json_extract(snapshot,'$.verifiedAtMs')<=?
      AND json_extract(snapshot,'$.productId')=? AND json_extract(snapshot,'$.basePlanId')=?`).get(now, now, productId, basePlanId);
        if (!Number.isSafeInteger(row.n) || row.n < 0)
            throw Error('BILLING_UNAVAILABLE');
        return row.n;
    }
    hasAccountRecords(accountId) { if (!/^[A-Za-z0-9_:-]{1,160}$/.test(accountId))
        throw Error('ACCOUNT_REQUIRED'); return !!this.db.prepare('SELECT 1 FROM billing_subscriptions WHERE account_id=? LIMIT 1').get(accountId); }
    purchaseBlocked(ref) { return !!this.db.prepare('SELECT 1 FROM billing_revocations WHERE purchase_ref=?').get(ref); }
    deletionInventory(accountId) {
        if (!accountIdValid(accountId))
            throw Error('ACCOUNT_REQUIRED');
        const now = this.now();
        if (!Number.isSafeInteger(now) || now < 0)
            throw Error('BILLING_UNAVAILABLE');
        return this.db.transaction(() => {
            const accounts = this.db.prepare('SELECT * FROM billing_accounts WHERE account_id=?').all(accountId);
            const subscriptions = this.db.prepare('SELECT * FROM billing_subscriptions WHERE account_id=? ORDER BY purchase_ref').all(accountId);
            const groups = [['billing_accounts', accounts], ['billing_subscriptions', subscriptions]];
            const scopes = groups.map(([scope, rows]) => ({ scope, count: rows.length, digest: deletionHash(rows) }));
            const blockers = [], transactions = [];
            for (const row of subscriptions) {
                if (!row.bound || !row.verified || !row.snapshot) {
                    blockers.push('SUBSCRIPTION_VERIFICATION_PENDING');
                    continue;
                }
                let snapshot;
                try {
                    snapshot = JSON.parse(row.snapshot);
                }
                catch {
                    blockers.push('SUBSCRIPTION_EVIDENCE_INVALID');
                    continue;
                }
                if (snapshot.purchaseRef !== row.purchase_ref || !Number.isSafeInteger(snapshot.verifiedAtMs) || snapshot.verifiedAtMs > now
                    || !Number.isSafeInteger(snapshot.expiresAtMs) || snapshot.expiresAtMs < 0) {
                    blockers.push('SUBSCRIPTION_EVIDENCE_INVALID');
                    continue;
                }
                if (!['expired', 'revoked'].includes(snapshot.state) || snapshot.eligible !== false || snapshot.expiresAtMs > now)
                    blockers.push('SUBSCRIPTION_STATE_UNRESOLVED');
                if (snapshot.acknowledgementPending !== false)
                    blockers.push('SUBSCRIPTION_ACKNOWLEDGEMENT_PENDING');
                transactions.push({ source: 'billing_subscriptions', id: deletionHash(['billing_subscriptions', row.purchase_ref]), purchaseRef: row.purchase_ref,
                    document: JSON.stringify({ purchaseRef: row.purchase_ref, productId: snapshot.productId, basePlanId: snapshot.basePlanId, state: snapshot.state,
                        expiresAtMs: snapshot.expiresAtMs, verifiedAtMs: snapshot.verifiedAtMs, acknowledgementPending: snapshot.acknowledgementPending,
                        ...(snapshot.allowancePeriodKey ? { allowancePeriodKey: snapshot.allowancePeriodKey } : {}) }) });
            }
            return { scope: 'subscriptions', digest: deletionHash(scopes), rowCount: accounts.length + subscriptions.length, scopes, blockers: [...new Set(blockers)], transactions };
        }).immediate();
    }
    eraseRetainedAccount(accountId, expectedDigest) {
        if (!accountIdValid(accountId) || !/^[a-f0-9]{64}$/.test(expectedDigest))
            throw Error('ACCOUNT_DELETION_INVENTORY_INVALID');
        this.db.transaction(() => {
            const inventory = this.deletionInventory(accountId);
            if (inventory.rowCount === 0)
                return;
            if (inventory.digest !== expectedDigest)
                throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
            if (inventory.blockers.length)
                throw Error('ACCOUNT_DELETION_UNRESOLVED_BILLING');
            const rows = this.db.prepare('SELECT purchase_ref FROM billing_subscriptions WHERE account_id=?').all(accountId);
            for (const row of rows)
                this.db.prepare('INSERT OR IGNORE INTO billing_revocations VALUES(?)').run(row.purchase_ref);
            this.db.prepare('DELETE FROM billing_subscriptions WHERE account_id=?').run(accountId);
            this.db.prepare('DELETE FROM billing_accounts WHERE account_id=?').run(accountId);
        }).immediate();
        (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db);
    }
    deleteEmptyAccount(accountId) { if (this.hasAccountRecords(accountId))
        throw Error('ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED'); this.db.prepare('DELETE FROM billing_accounts WHERE account_id=?').run(accountId); (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db); }
    close() { if (!this.closed) {
        this.closed = true;
        this.db.close();
        this.key.fill(0);
    } }
}
exports.SqliteSubscriptionStore = SqliteSubscriptionStore;
