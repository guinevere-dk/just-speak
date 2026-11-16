"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteAccountServiceParticipation = void 0;
const accountAge_1 = require("../../config/accountAge");
const privateStoreCleanup_1 = require("./privateStoreCleanup");
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const accountService_1 = require("../../config/accountService");
const APP_ID = 0x56415350;
const LEGACY_AGE_SQL = "CREATE TABLE account_age_declarations (account_id TEXT PRIMARY KEY NOT NULL REFERENCES account_service_acceptance(account_id) ON DELETE CASCADE, band TEXT NOT NULL CHECK(band IN('14_18','19_plus')), guardian_permission INTEGER NOT NULL CHECK(guardian_permission IN(0,1)), policy_version INTEGER NOT NULL CHECK(policy_version>0), recorded_at_ms INTEGER NOT NULL CHECK(recorded_at_ms>=0), CHECK((band='14_18' AND guardian_permission=1) OR (band='19_plus' AND guardian_permission=0)))";
const AGE_SQL = "CREATE TABLE account_age_declarations (account_id TEXT PRIMARY KEY NOT NULL REFERENCES account_service_acceptance(account_id) ON DELETE CASCADE, band TEXT NOT NULL CHECK(band IN('14_18','16_18','19_plus')), guardian_permission INTEGER NOT NULL CHECK(guardian_permission IN(0,1)), policy_version INTEGER NOT NULL CHECK(policy_version>0), recorded_at_ms INTEGER NOT NULL CHECK(recorded_at_ms>=0), CHECK((band IN('14_18','16_18') AND guardian_permission=1) OR (band='19_plus' AND guardian_permission=0)))";
const SQL = 'CREATE TABLE account_service_acceptance (account_id TEXT PRIMARY KEY NOT NULL, version INTEGER NOT NULL CHECK(version>0), accepted_at_ms INTEGER NOT NULL CHECK(accepted_at_ms>=0))';
/** Explicit independent store. Never reads/migrates a learning, beta or account database.
 * Inputs are verified server principals. Acceptance grants no credits or research consent. */
class SqliteAccountServiceParticipation {
    now;
    version;
    db;
    constructor(path, rootPath, now = Date.now, version = accountService_1.ACCOUNT_SERVICE_VERSION) {
        this.now = now;
        this.version = version;
        const root = (0, path_1.resolve)(rootPath), file = (0, path_1.resolve)(path);
        const unsafe = (p) => { try {
            const s = (0, fs_1.lstatSync)(p);
            return !s.isFile() || s.isSymbolicLink() || s.nlink > 1;
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
            return false;
        } };
        if (!Number.isSafeInteger(version) || version < 1 || !(0, path_1.isAbsolute)(path) || !(0, path_1.isAbsolute)(rootPath) || root === (0, path_1.parse)(root).root || (0, path_1.basename)(file) !== 'account-service.sqlite' || (0, path_1.dirname)(file) !== root
            || (0, fs_1.realpathSync)(root) !== root || ['', '-wal', '-shm', '-journal'].some(s => unsafe(file + s)))
            throw Error('INVALID_ACCOUNT_SERVICE_PATH');
        this.db = new better_sqlite3_1.default(file);
        try {
            this.db.pragma('busy_timeout=5000');
            this.db.pragma('foreign_keys=ON');
            this.db.transaction(() => {
                const objects = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                const app = this.db.pragma('application_id', { simple: true }), schema = this.db.pragma('user_version', { simple: true });
                if (app === 0 && schema === 0 && !objects.length) {
                    this.db.exec(SQL);
                    this.db.exec(AGE_SQL);
                    this.db.pragma(`application_id=${APP_ID}`);
                    this.db.pragma('user_version=3');
                }
                else {
                    const expected = schema === 1 ? { account_service_acceptance: SQL } : { account_service_acceptance: SQL, account_age_declarations: schema === 2 ? LEGACY_AGE_SQL : AGE_SQL };
                    if (app !== APP_ID || ![1, 2, 3].includes(schema) || objects.length !== Object.keys(expected).length || objects.some(o => o.type !== 'table' || !Object.hasOwn(expected, o.name) || o.sql !== expected[o.name]))
                        throw Error('NOT_ACCOUNT_SERVICE_DATABASE');
                    if (schema === 1) {
                        this.db.exec(AGE_SQL);
                        this.db.pragma('user_version=3');
                    }
                    if (schema === 2) {
                        // Preserve the original self-declarations verbatim. A 14–18 receipt cannot prove 16+.
                        this.db.exec('ALTER TABLE account_age_declarations RENAME TO account_age_declarations_legacy');
                        this.db.exec(AGE_SQL);
                        this.db.exec('INSERT INTO account_age_declarations SELECT * FROM account_age_declarations_legacy');
                        this.db.exec('DROP TABLE account_age_declarations_legacy');
                        this.db.pragma('user_version=3');
                    }
                }
                if (this.db.pragma('foreign_key_check').length)
                    throw Error('ACCOUNT_SERVICE_INTEGRITY_FAILED');
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok')
                    throw Error('ACCOUNT_SERVICE_INTEGRITY_FAILED');
            }).immediate();
            this.db.pragma('journal_mode=WAL');
            this.db.pragma('synchronous=FULL');
            this.db.pragma('secure_delete=ON');
        }
        catch (error) {
            this.db.close();
            throw error;
        }
    }
    account(p) {
        const n = this.now(), a = p.account;
        if (!Number.isSafeInteger(n) || n < 0 || a.kind !== 'signed_in' || a.identity.provider !== 'firebase' || !a.identity.subject
            || !/^[A-Za-z0-9_:-]{1,160}$/.test(a.identity.accountId) || a.session.accountId !== a.identity.accountId || a.session.revoked !== false
            || !Number.isSafeInteger(a.session.expiresAtMs) || a.session.expiresAtMs <= n)
            throw new gatewayError_1.GatewayError('AUTH_INVALID');
        return a.identity.accountId;
    }
    age(owner) {
        const row = this.db.prepare('SELECT band,guardian_permission,policy_version,recorded_at_ms FROM account_age_declarations WHERE account_id=?').get(owner);
        if (!row)
            return null;
        const value = { band: row.band, guardianPermission: row.guardian_permission === 1, assurance: 'self_declared', policyVersion: row.policy_version, recordedAtMs: row.recorded_at_ms };
        return (0, accountAge_1.validAgeReceipt)(value, this.now()) ? value : null;
    }
    status(p) {
        const owner = this.account(p), row = this.db.prepare('SELECT version,accepted_at_ms FROM account_service_acceptance WHERE account_id=?').get(owner);
        const age = this.age(owner), accepted = row?.version === this.version && !!age;
        return { version: this.version, accepted, acceptedAtMs: accepted ? row.accepted_at_ms : null, researchRequired: false, ageDeclaration: accepted ? age : null };
    }
    accept(p, version, accepted, declaration) {
        if (version !== this.version || accepted !== true || !(0, accountAge_1.eligibleAgeDeclaration)(declaration))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        const owner = this.account(p), now = this.now(), choice = { band: declaration.band, guardianPermission: declaration.guardianPermission };
        return this.db.transaction(() => {
            const prior = this.db.prepare('SELECT version,accepted_at_ms FROM account_service_acceptance WHERE account_id=?').get(owner), age = this.age(owner);
            if (prior?.version === this.version && age) {
                if (age.band !== choice.band || age.guardianPermission !== choice.guardianPermission)
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                return this.status(p);
            }
            this.db.prepare('INSERT INTO account_service_acceptance VALUES(?,?,?) ON CONFLICT(account_id) DO UPDATE SET version=excluded.version,accepted_at_ms=excluded.accepted_at_ms').run(owner, this.version, prior?.version === this.version ? prior.accepted_at_ms : now);
            this.db.prepare('INSERT INTO account_age_declarations VALUES(?,?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET band=excluded.band,guardian_permission=excluded.guardian_permission,policy_version=excluded.policy_version,recorded_at_ms=excluded.recorded_at_ms').run(owner, choice.band, choice.guardianPermission ? 1 : 0, accountAge_1.ACCOUNT_AGE_POLICY_VERSION, now);
            return this.status(p);
        }).immediate();
    }
    updateAge(p, version, expectedRecordedAtMs, confirmed, declaration) {
        if (version !== this.version || confirmed !== true || !Number.isSafeInteger(expectedRecordedAtMs) || expectedRecordedAtMs < 0 || !(0, accountAge_1.eligibleAgeDeclaration)(declaration))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        const owner = this.account(p), choice = { band: declaration.band, guardianPermission: declaration.guardianPermission };
        return this.db.transaction(() => {
            const prior = this.status(p), age = prior.ageDeclaration;
            if (!prior.accepted || !age)
                throw new gatewayError_1.GatewayError('ACCOUNT_SERVICE_CONSENT_REQUIRED');
            if (age.band === choice.band && age.guardianPermission === choice.guardianPermission)
                return prior;
            if (age.recordedAtMs !== expectedRecordedAtMs)
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            this.db.prepare('UPDATE account_age_declarations SET band=?,guardian_permission=?,policy_version=?,recorded_at_ms=? WHERE account_id=?').run(choice.band, choice.guardianPermission ? 1 : 0, accountAge_1.ACCOUNT_AGE_POLICY_VERSION, this.now(), owner);
            return this.status(p);
        }).immediate();
    }
    assertActive(p) { if (!this.status(p).accepted)
        throw new gatewayError_1.GatewayError('ACCOUNT_SERVICE_CONSENT_REQUIRED'); }
    /** A stable, read-only scope proof; never returns age declarations or account IDs. */
    deletionInventory(accountId) {
        if (typeof accountId !== 'string' || !/^[A-Za-z0-9_:-]{1,160}$/.test(accountId))
            throw Error('ACCOUNT_REQUIRED');
        return this.db.transaction(() => {
            const scope = 'account-service', tables = {
                account_service_acceptance: this.db.prepare('SELECT * FROM account_service_acceptance WHERE account_id=? ORDER BY account_id').all(accountId),
                account_age_declarations: this.db.prepare('SELECT * FROM account_age_declarations WHERE account_id=? ORDER BY account_id').all(accountId),
            };
            return { scope, count: Object.values(tables).reduce((n, rows) => n + rows.length, 0), digest: (0, crypto_1.createHash)('sha256').update(JSON.stringify({ scope, tables })).digest('hex'), blockers: [] };
        }).deferred();
    }
    deleteAccount(accountId) { if (!/^[A-Za-z0-9_:-]{1,160}$/.test(accountId))
        throw Error('ACCOUNT_REQUIRED'); const removed = this.db.prepare('DELETE FROM account_service_acceptance WHERE account_id=?').run(accountId).changes; (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db); return removed; }
    close() { this.db.close(); }
}
exports.SqliteAccountServiceParticipation = SqliteAccountServiceParticipation;
