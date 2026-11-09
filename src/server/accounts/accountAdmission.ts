import Database from 'better-sqlite3';
import {createHash, randomUUID} from 'crypto';
import {closeSync, constants, lstatSync, openSync, realpathSync} from 'fs';
import {dirname, resolve} from 'path';

export const ADMISSION_STATUS_PATH = '/api/v1/account/admission';
export const ADMISSION_CHECKOUT_PATH = '/api/v1/billing/checkout-intent';
export const ADMISSION_ADMIN_PATH = '/internal/operations/admission-policy';
export const ADMISSION_PENDING = Object.freeze({state: 'PENDING', message: '현재 신규 이용 등록을 순차적으로 진행하고 있습니다.'});
export type AdmissionRight = 'verified' | 'new' | 'unknown';
export type AdmissionChange = {limit: number; expectedRevision: number; changeId: string; approvalId: string; generation: string; resume: boolean};
type Policy = {limit: number; revision: number; held: number; generation: string};
const reference = (value: string) => createHash('sha256').update(value).digest('hex');
const validId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_:-]{1,160}$/.test(value);
export class AdmissionError extends Error {
  constructor(readonly status: number, message = 'ADMISSION_UNAVAILABLE') { super(message); }
}

/** Candidate-only writer. Every new owner boot fences previous owners and starts HOLD.
 * Two HTTP servers must share this writer; never create independent authority DBs.
 * No deployed runtime constructs this store. No account or billing DB is migrated. */
export class SqliteAccountAdmission {
  private readonly db: Database.Database;
  readonly generation = randomUUID();
  constructor(path: string, root: string, private readonly approveChange: (change: AdmissionChange) => boolean) {
    if (process.env.NODE_ENV !== 'test') throw Error('ADMISSION_NONPRODUCTION_ONLY');
    const target = resolve(path), parent = resolve(root);
    if (dirname(target) !== parent || realpathSync(parent) !== parent || lstatSync(parent).isSymbolicLink()) throw Error('ADMISSION_PATH_INVALID');
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      const item = lstatSync(target + suffix, {throwIfNoEntry: false});
      if (item && (!item.isFile() || item.isSymbolicLink() || item.nlink !== 1)) throw Error('ADMISSION_PATH_INVALID');
    }
    if (!lstatSync(target, {throwIfNoEntry: false})) {
      closeSync(openSync(target, constants.O_CREAT | constants.O_EXCL | constants.O_RDWR, 0o600));
    }
    this.db = new Database(target, {fileMustExist: true, timeout: 250});
    try {
      this.db.transaction(() => {
        const version = this.db.pragma('user_version', {simple: true});
        if (version === 0) {
          const tables = this.db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table'").get() as {n: number};
          if (tables.n) throw Error('ADMISSION_SCHEMA_INVALID');
          this.db.exec(`CREATE TABLE admission_policy (id INTEGER PRIMARY KEY CHECK(id=1), capacity INTEGER NOT NULL CHECK(capacity>=0), revision INTEGER NOT NULL, held INTEGER NOT NULL CHECK(held IN(0,1)), generation TEXT NOT NULL);
            CREATE TABLE admission_members (account_ref TEXT PRIMARY KEY, state TEXT NOT NULL CHECK(state IN('SERVICE_APPROVED','PENDING')), basis TEXT NOT NULL);
            CREATE TABLE admission_audit (change_id TEXT PRIMARY KEY, payload TEXT NOT NULL, result TEXT NOT NULL, actor_ref TEXT NOT NULL);
            INSERT INTO admission_policy VALUES(1,500,0,1,''); PRAGMA user_version=1;`);
        } else if (version !== 1) throw Error('ADMISSION_SCHEMA_INVALID');
        this.db.prepare('UPDATE admission_policy SET held=1,generation=?,revision=revision+1 WHERE id=1').run(this.generation);
        this.policy();
      }).immediate();
    } catch (error) { this.db.close(); throw error; }
  }
  private policy(): Policy {
    const policy = this.db.prepare('SELECT capacity AS "limit",revision,held,generation FROM admission_policy WHERE id=1').get() as Policy;
    if (!policy || policy.generation !== this.generation || !Number.isSafeInteger(policy.limit) || policy.limit < 0 || !Number.isSafeInteger(policy.revision) || policy.revision < 0 || ![0,1].includes(policy.held)) throw new AdmissionError(503);
    return policy;
  }
  private approved() { return (this.db.prepare("SELECT COUNT(*) n FROM admission_members WHERE state='SERVICE_APPROVED'").get() as {n: number}).n; }
  read() { return this.db.transaction(() => ({...this.policy(), approved: this.approved()})).deferred(); }
  state(accountId: string, right: AdmissionRight) {
    if (!validId(accountId) || !['verified','new','unknown'].includes(right)) throw new AdmissionError(503);
    return this.db.transaction(() => {
      const policy = this.policy(), key = reference(accountId);
      const prior = this.db.prepare('SELECT state FROM admission_members WHERE account_ref=?').get(key) as {state: string} | undefined;
      if (prior?.state === 'SERVICE_APPROVED') return {state: 'SERVICE_APPROVED'};
      // Verified prior rights survive full capacity and HOLD. Unknown rights cannot seed seats.
      const granted = right === 'verified' || (right === 'new' && !policy.held && this.approved() < policy.limit);
      const state = granted ? 'SERVICE_APPROVED' : 'PENDING';
      this.db.prepare('INSERT INTO admission_members VALUES(?,?,?) ON CONFLICT(account_ref) DO UPDATE SET state=excluded.state,basis=excluded.basis').run(key,state,right);
      return granted ? {state} : ADMISSION_PENDING;
    }).immediate();
  }
  assertAllowed(accountId: string, right: AdmissionRight, checkout = false) {
    const view = this.state(accountId, right);
    if (view.state !== 'SERVICE_APPROVED') throw new AdmissionError(403, 'ADMISSION_PENDING');
    if (checkout && this.read().held) throw new AdmissionError(503);
  }
  patch(change: AdmissionChange, actor: string) {
    if (!validId(actor)) throw new AdmissionError(403);
    if (!change || Object.keys(change).sort().join(',') !== 'approvalId,changeId,expectedRevision,generation,limit,resume'
      || !Number.isSafeInteger(change.limit) || change.limit < 0 || !Number.isSafeInteger(change.expectedRevision)
      || !validId(change.changeId) || !validId(change.approvalId) || typeof change.resume !== 'boolean') throw new AdmissionError(400);
    return this.db.transaction(() => {
      const policy = this.policy();
      if (change.generation !== policy.generation) throw new AdmissionError(409);
      const payload = JSON.stringify([change.limit,change.expectedRevision,change.approvalId,change.generation,change.resume,reference(actor)]);
      const previous = this.db.prepare('SELECT payload,result FROM admission_audit WHERE change_id=?').get(change.changeId) as {payload: string; result: string} | undefined;
      if (previous) {
        if (previous.payload !== payload) throw new AdmissionError(409);
        return JSON.parse(previous.result) as ReturnType<SqliteAccountAdmission['read']>;
      }
      if (change.expectedRevision !== policy.revision || change.limit < this.approved()) throw new AdmissionError(409);
      // Trusted operator evidence includes budget, reserve, capacity and recovery review.
      if (!this.approveChange(change)) throw new AdmissionError(403);
      this.db.prepare('UPDATE admission_policy SET capacity=?,revision=revision+1,held=? WHERE id=1').run(change.limit,change.resume ? 0 : policy.held);
      const result = {...this.policy(), approved: this.approved()};
      this.db.prepare('INSERT INTO admission_audit VALUES(?,?,?,?)').run(change.changeId,payload,JSON.stringify(result),reference(actor));
      return result;
    }).immediate();
  }
  close() { this.db.close(); }
}

/** Rights are resolved from trusted server state, never from request fields. */
export interface AccountAdmissionGate {
  store: SqliteAccountAdmission;
  right(accountId: string): AdmissionRight;
  isAdmin(accountId: string): boolean;
}
