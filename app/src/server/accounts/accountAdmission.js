"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteAccountAdmission = exports.AdmissionError = exports.ADMISSION_PENDING = exports.ADMISSION_ADMIN_PATH = exports.ADMISSION_CHECKOUT_PATH = exports.ADMISSION_STATUS_PATH = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
exports.ADMISSION_STATUS_PATH = '/api/v1/account/admission';
exports.ADMISSION_CHECKOUT_PATH = '/api/v1/billing/checkout-intent';
exports.ADMISSION_ADMIN_PATH = '/internal/operations/admission-policy';
exports.ADMISSION_PENDING = Object.freeze({ state: 'PENDING', message: '현재 신규 이용 등록을 순차적으로 진행하고 있습니다.' });
const reference = (value) => (0, crypto_1.createHash)('sha256').update(value).digest('hex');
const validId = (value) => typeof value === 'string' && /^[A-Za-z0-9_:-]{1,160}$/.test(value);
class AdmissionError extends Error {
    status;
    constructor(status, message = 'ADMISSION_UNAVAILABLE') {
        super(message);
        this.status = status;
    }
}
exports.AdmissionError = AdmissionError;
/** Candidate-only writer. Every new owner boot fences previous owners and starts HOLD.
 * Two HTTP servers must share this writer; never create independent authority DBs.
 * No deployed runtime constructs this store. No account or billing DB is migrated. */
class SqliteAccountAdmission {
    approveChange;
    db;
    generation = (0, crypto_1.randomUUID)();
    constructor(path, root, approveChange) {
        this.approveChange = approveChange;
        if (process.env.NODE_ENV !== 'test')
            throw Error('ADMISSION_NONPRODUCTION_ONLY');
        const target = (0, path_1.resolve)(path), parent = (0, path_1.resolve)(root);
        if ((0, path_1.dirname)(target) !== parent || (0, fs_1.realpathSync)(parent) !== parent || (0, fs_1.lstatSync)(parent).isSymbolicLink())
            throw Error('ADMISSION_PATH_INVALID');
        for (const suffix of ['', '-wal', '-shm', '-journal']) {
            const item = (0, fs_1.lstatSync)(target + suffix, { throwIfNoEntry: false });
            if (item && (!item.isFile() || item.isSymbolicLink() || item.nlink !== 1))
                throw Error('ADMISSION_PATH_INVALID');
        }
        if (!(0, fs_1.lstatSync)(target, { throwIfNoEntry: false })) {
            (0, fs_1.closeSync)((0, fs_1.openSync)(target, fs_1.constants.O_CREAT | fs_1.constants.O_EXCL | fs_1.constants.O_RDWR, 0o600));
        }
        this.db = new better_sqlite3_1.default(target, { fileMustExist: true, timeout: 250 });
        try {
            this.db.transaction(() => {
                const version = this.db.pragma('user_version', { simple: true });
                if (version === 0) {
                    const tables = this.db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table'").get();
                    if (tables.n)
                        throw Error('ADMISSION_SCHEMA_INVALID');
                    this.db.exec(`CREATE TABLE admission_policy (id INTEGER PRIMARY KEY CHECK(id=1), capacity INTEGER NOT NULL CHECK(capacity>=0), revision INTEGER NOT NULL, held INTEGER NOT NULL CHECK(held IN(0,1)), generation TEXT NOT NULL);
            CREATE TABLE admission_members (account_ref TEXT PRIMARY KEY, state TEXT NOT NULL CHECK(state IN('SERVICE_APPROVED','PENDING')), basis TEXT NOT NULL);
            CREATE TABLE admission_audit (change_id TEXT PRIMARY KEY, payload TEXT NOT NULL, result TEXT NOT NULL, actor_ref TEXT NOT NULL);
            INSERT INTO admission_policy VALUES(1,500,0,1,''); PRAGMA user_version=1;`);
                }
                else if (version !== 1)
                    throw Error('ADMISSION_SCHEMA_INVALID');
                this.db.prepare('UPDATE admission_policy SET held=1,generation=?,revision=revision+1 WHERE id=1').run(this.generation);
                this.policy();
            }).immediate();
        }
        catch (error) {
            this.db.close();
            throw error;
        }
    }
    policy() {
        const policy = this.db.prepare('SELECT capacity AS "limit",revision,held,generation FROM admission_policy WHERE id=1').get();
        if (!policy || policy.generation !== this.generation || !Number.isSafeInteger(policy.limit) || policy.limit < 0 || !Number.isSafeInteger(policy.revision) || policy.revision < 0 || ![0, 1].includes(policy.held))
            throw new AdmissionError(503);
        return policy;
    }
    approved() { return this.db.prepare("SELECT COUNT(*) n FROM admission_members WHERE state='SERVICE_APPROVED'").get().n; }
    read() { return this.db.transaction(() => ({ ...this.policy(), approved: this.approved() })).deferred(); }
    state(accountId, right) {
        if (!validId(accountId) || !['verified', 'new', 'unknown'].includes(right))
            throw new AdmissionError(503);
        return this.db.transaction(() => {
            const policy = this.policy(), key = reference(accountId);
            const prior = this.db.prepare('SELECT state FROM admission_members WHERE account_ref=?').get(key);
            if (prior?.state === 'SERVICE_APPROVED')
                return { state: 'SERVICE_APPROVED' };
            // Verified prior rights survive full capacity and HOLD. Unknown rights cannot seed seats.
            const granted = right === 'verified' || (right === 'new' && !policy.held && this.approved() < policy.limit);
            const state = granted ? 'SERVICE_APPROVED' : 'PENDING';
            this.db.prepare('INSERT INTO admission_members VALUES(?,?,?) ON CONFLICT(account_ref) DO UPDATE SET state=excluded.state,basis=excluded.basis').run(key, state, right);
            return granted ? { state } : exports.ADMISSION_PENDING;
        }).immediate();
    }
    assertAllowed(accountId, right, checkout = false) {
        const view = this.state(accountId, right);
        if (view.state !== 'SERVICE_APPROVED')
            throw new AdmissionError(403, 'ADMISSION_PENDING');
        if (checkout && this.read().held)
            throw new AdmissionError(503);
    }
    patch(change, actor) {
        if (!validId(actor))
            throw new AdmissionError(403);
        if (!change || Object.keys(change).sort().join(',') !== 'approvalId,changeId,expectedRevision,generation,limit,resume'
            || !Number.isSafeInteger(change.limit) || change.limit < 0 || !Number.isSafeInteger(change.expectedRevision)
            || !validId(change.changeId) || !validId(change.approvalId) || typeof change.resume !== 'boolean')
            throw new AdmissionError(400);
        return this.db.transaction(() => {
            const policy = this.policy();
            if (change.generation !== policy.generation)
                throw new AdmissionError(409);
            const payload = JSON.stringify([change.limit, change.expectedRevision, change.approvalId, change.generation, change.resume, reference(actor)]);
            const previous = this.db.prepare('SELECT payload,result FROM admission_audit WHERE change_id=?').get(change.changeId);
            if (previous) {
                if (previous.payload !== payload)
                    throw new AdmissionError(409);
                return JSON.parse(previous.result);
            }
            if (change.expectedRevision !== policy.revision || change.limit < this.approved())
                throw new AdmissionError(409);
            // Trusted operator evidence includes budget, reserve, capacity and recovery review.
            if (!this.approveChange(change))
                throw new AdmissionError(403);
            this.db.prepare('UPDATE admission_policy SET capacity=?,revision=revision+1,held=? WHERE id=1').run(change.limit, change.resume ? 0 : policy.held);
            const result = { ...this.policy(), approved: this.approved() };
            this.db.prepare('INSERT INTO admission_audit VALUES(?,?,?,?)').run(change.changeId, payload, JSON.stringify(result), reference(actor));
            return result;
        }).immediate();
    }
    close() { this.db.close(); }
}
exports.SqliteAccountAdmission = SqliteAccountAdmission;
