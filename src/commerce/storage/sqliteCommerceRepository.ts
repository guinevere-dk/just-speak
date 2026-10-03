import Database from 'better-sqlite3';
import { lstatSync, realpathSync } from 'fs';
import { basename, dirname, isAbsolute, parse, resolve } from 'path';
import { AccountState, hasActiveAccountSession } from '../foundation/identity';
import { CreditJob, CreditStatus } from '../foundation/credits';
import { EntitlementPolicy, PurchaseVerifier, VerifiedPurchaseSnapshot } from '../foundation/entitlements';
import { COMMERCE_APPLICATION_ID, COMMERCE_SCHEMA_VERSION, COMMERCE_TABLE_SQL, COMMERCE_V1_TABLE_SQL } from './schema';
import type { ResultReceiptInput, ResultReceipt, ResultReconciliation } from './resultReceipt';

const id = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
const integer = (value: unknown, minimum = 0): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
const states = ['pending','active','canceled','grace','hold','paused','expired','revoked','unknown'];
const normalizedSql = (sql: string) => sql.replace(/\s+/g, ' ').trim();
type PurchaseRow = { purchase_ref: string; account_id: string; package_name: string; product_id: string; state: string;
  expires_at: number; verified_at: number; revision: number; verified: number; bound: number };
type AllocationRow = { allocation_id: string; account_id: string; purchase_ref: string; period_id: string; source_grant: string;
  total: number; available: number; starts_at: number; expires_at: number };
type JobRow = { account_id: string; job_id: string; allocation_id: string; fingerprint: string; credits: number; status: CreditStatus };
type ResultRow = { account_id:string; job_id:string; result_id:string; result_sha256:string;
  status:ResultReceipt['status']; processed_at:number; acknowledged_at:number|null };
const resultView = (row:ResultRow): ResultReceipt => ({ accountId:row.account_id,jobId:row.job_id,
  resultId:row.result_id,resultSha256:row.result_sha256,status:row.status,
  processedAtMs:row.processed_at,acknowledgedAtMs:row.acknowledged_at });
const captureResult = (raw:ResultReceiptInput): ResultReceiptInput => {
  const value = { resultId:raw.resultId,resultSha256:raw.resultSha256 };
  if (typeof value.resultId !== 'string' || value.resultId.length !== 36 || !/^res_[a-f0-9]{32}$/.test(value.resultId)
    || typeof value.resultSha256 !== 'string' || value.resultSha256.length !== 64 || !/^[a-f0-9]{64}$/.test(value.resultSha256)) throw Error('INVALID_RESULT_RECEIPT');
  return value;
};
export interface DurableAllocation {
  allocationId: string; accountId: string; purchaseRef: string; periodId: string; sourceGrant: string;
  credits: number; startsAtMs: number; expiresAtMs: number;
}
const jobView = (row: JobRow): CreditJob => ({ accountId: row.account_id, jobId: row.job_id, allocationId: row.allocation_id,
  fingerprint: row.fingerprint, credits: row.credits, status: row.status });

/** Unwired server foundation, using only a NEW dedicated DB. No auth/provider adapter, AI route or billing charge.
 * SQLite transactions support multiple connections/processes on ONE host/local disk, not multi-server/NFS.
 * AccountState must eventually come from authenticated server sessions, never client claims. */
export class SqliteCommerceRepository {
  private db: Database.Database;
  private policy: EntitlementPolicy;
  private closed = false;
  constructor(path: string, persistentRoot: string, policy: EntitlementPolicy, private now: () => number = Date.now) {
    const captured = { packageName: policy.packageName, productIds: [...policy.productIds], maxVerificationAgeMs: policy.maxVerificationAgeMs };
    if (!id(captured.packageName) || !captured.productIds.length || !captured.productIds.every(id)
      || !integer(captured.maxVerificationAgeMs, 1)) throw Error('INVALID_POLICY');
    const root = resolve(persistentRoot), file = resolve(path);
    const unsafeFile = (candidate: string) => {
      try { const info = lstatSync(candidate); return !info.isFile() || info.isSymbolicLink() || info.nlink > 1; }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; return false; }
    };
    if (!isAbsolute(path) || !isAbsolute(persistentRoot) || root === parse(root).root || basename(file) !== 'commerce.sqlite'
      || dirname(file) !== root || realpathSync(root) !== root
      || ['', '-wal', '-shm', '-journal'].some(suffix => unsafeFile(file + suffix)))
      throw Error('INVALID_COMMERCE_PATH');
    this.policy = captured;
    this.db = new Database(file);
    try {
      this.db.pragma('busy_timeout = 5000');
      this.db.pragma('foreign_keys = ON');
      this.db.transaction(() => {
        const appId = this.db.pragma('application_id', { simple: true });
        const version = this.db.pragma('user_version', { simple: true });
        const objects = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
        const exactSchema = (tables:Record<string,string>) => objects.length === Object.keys(tables).length
          && objects.every(o => o.type === 'table' && Object.prototype.hasOwnProperty.call(tables,o.name)
            && normalizedSql(o.sql) === normalizedSql(tables[o.name]));
        if ((appId === 0 || appId === COMMERCE_APPLICATION_ID) && version === 0 && objects.length === 0) {
          for (const sql of Object.values(COMMERCE_TABLE_SQL)) this.db.exec(sql);
          this.db.pragma(`application_id = ${COMMERCE_APPLICATION_ID}`);
          this.db.pragma(`user_version = ${COMMERCE_SCHEMA_VERSION}`);
        } else if (appId === COMMERCE_APPLICATION_ID && version === 1 && exactSchema(COMMERCE_V1_TABLE_SQL)) {
          this.assertIntegrity();
          for (const [name,sql] of Object.entries(COMMERCE_TABLE_SQL))
            if (!Object.prototype.hasOwnProperty.call(COMMERCE_V1_TABLE_SQL,name)) this.db.exec(sql);
          // Legacy jobs gain no invented admission or completion evidence.
          this.db.pragma(`user_version = ${COMMERCE_SCHEMA_VERSION}`);
        } else if (appId !== COMMERCE_APPLICATION_ID || version !== COMMERCE_SCHEMA_VERSION || !exactSchema(COMMERCE_TABLE_SQL))
          throw Error('NOT_COMMERCE_DATABASE');
        this.assertIntegrity();
      }).immediate();
      this.db.pragma('journal_mode = WAL'); this.db.pragma('synchronous = FULL'); this.db.pragma('foreign_keys = ON');
      this.db.pragma('secure_delete = ON');
    } catch (error) { this.db.close(); throw error; }
  }
  private assertIntegrity() {
    if (this.db.pragma('integrity_check', { simple:true }) !== 'ok' || (this.db.pragma('foreign_key_check') as unknown[]).length)
      throw Error('COMMERCE_INTEGRITY_FAILED');
  }
  private accountRevision(accountId:string): number {
    const row = this.db.prepare('SELECT revision FROM commerce_accounts WHERE account_id=?').get(accountId) as {revision:number}|undefined;
    if (!row) throw Error('UNKNOWN_ACCOUNT'); return row.revision;
  }
  private time() { const value = this.now(); if (!integer(value)) throw Error('INVALID_CLOCK'); return value; }
  private account(state: AccountState, time: number): string {
    // Capture once; this models session metadata validation, NOT cryptographic authentication.
    if (state.kind !== 'signed_in') throw Error('ACCOUNT_REQUIRED');
    const identity = { accountId: state.identity.accountId, provider: state.identity.provider, subject: state.identity.subject };
    const session = { sessionId: state.session.sessionId, accountId: state.session.accountId,
      expiresAtMs: state.session.expiresAtMs, revoked: state.session.revoked };
    if (!id(identity.accountId) || !id(identity.subject) || !id(session.sessionId)
      || !hasActiveAccountSession({ kind: 'signed_in', identity, session }, time)) throw Error('ACCOUNT_REQUIRED');
    return identity.accountId;
  }
  /** Trusted account-registration hook only; does not verify a provider identity or issue a session. */
  registerAccount(accountId: string) {
    if (!id(accountId)) throw Error('INVALID_ACCOUNT');
    this.db.prepare('INSERT OR IGNORE INTO commerce_accounts(account_id) VALUES(?)').run(accountId);
  }
  /** Logout/cache invalidation hook; actual server-session revocation remains a separate integration gate. */
  invalidateAccount(accountId: string) {
    if (!id(accountId)) throw Error('INVALID_ACCOUNT');
    this.db.transaction(() => {
      if (this.db.prepare('UPDATE commerce_accounts SET revision=revision+1 WHERE account_id=?').run(accountId).changes !== 1) throw Error('UNKNOWN_ACCOUNT');
      this.db.prepare('UPDATE commerce_purchases SET verified=0,revision=revision+1 WHERE account_id=?').run(accountId);
    }).immediate();
  }
  private purchase(ref: string) { return this.db.prepare('SELECT * FROM commerce_purchases WHERE purchase_ref=?').get(ref) as PurchaseRow | undefined; }
  private eligible(row: PurchaseRow | undefined, accountId: string, time: number) {
    return Boolean(row && row.account_id === accountId && row.verified === 1 && row.package_name === this.policy.packageName
      && this.policy.productIds.includes(row.product_id) && row.verified_at <= time
      && time - row.verified_at <= this.policy.maxVerificationAgeMs && row.expires_at > time && ['active','canceled','grace'].includes(row.state));
  }
  eligibleInModel(account: AccountState, purchaseRef: string): boolean {
    const time = this.time();
    try { return id(purchaseRef) && this.eligible(this.purchase(purchaseRef), this.account(account, time), time); }
    catch { return false; }
  }
  async refreshPurchase(account: AccountState, purchaseRef: string, verifier: PurchaseVerifier): Promise<boolean> {
    const time = this.time(), accountId = this.account(account, time);
    if (!id(purchaseRef)) throw Error('INVALID_PURCHASE');
    const reservation = this.db.transaction(() => {
      const owner = this.db.prepare('SELECT revision FROM commerce_accounts WHERE account_id=?').get(accountId) as {revision:number}|undefined;
      if (!owner) throw Error('UNKNOWN_ACCOUNT');
      const previous = this.purchase(purchaseRef);
      if (previous?.bound === 1 && previous.account_id !== accountId) throw Error('PURCHASE_OWNER_MISMATCH');
      // Unverified claims cannot permanently bind another account's purchase reference.
      // Confirmed bindings remain immutable even while revalidation is pending/fails.
      if (!previous) this.db.prepare('INSERT INTO commerce_purchases VALUES(?,?,?,?,?,?,?,?,?,?)')
        .run(purchaseRef,accountId,'','','unknown',0,0,1,0,0);
      else this.db.prepare('UPDATE commerce_purchases SET account_id=?,revision=revision+1,verified=0 WHERE purchase_ref=?').run(accountId,purchaseRef);
      return { accountRevision: owner.revision, purchaseRevision: this.purchase(purchaseRef)!.revision };
    }).immediate();
    const raw = await verifier.query(purchaseRef); // Errors leave this reference unverified, including after restart.
    if (this.closed) return false;
    const value: VerifiedPurchaseSnapshot = { purchaseRef: raw.purchaseRef, accountId: raw.accountId, packageName: raw.packageName,
      productId: raw.productId, state: raw.state, expiresAtMs: raw.expiresAtMs, verifiedAtMs: raw.verifiedAtMs };
    return this.db.transaction(() => {
      const current = this.purchase(purchaseRef);
      const owner = this.db.prepare('SELECT revision FROM commerce_accounts WHERE account_id=?').get(accountId) as {revision:number}|undefined;
      if (!current || current.account_id !== accountId || current.revision !== reservation.purchaseRevision
        || owner?.revision !== reservation.accountRevision) return false;
      const completedAt = this.time();
      if (this.account(account, completedAt) !== accountId) throw Error('ACCOUNT_CHANGED');
      if (value.purchaseRef !== purchaseRef || value.accountId !== accountId || value.packageName !== this.policy.packageName
        || !this.policy.productIds.includes(value.productId) || !states.includes(value.state) || !integer(value.expiresAtMs)
        || !integer(value.verifiedAtMs) || value.verifiedAtMs > completedAt
        || completedAt - value.verifiedAtMs > this.policy.maxVerificationAgeMs) throw Error('VERIFICATION_MISMATCH');
      this.db.prepare('UPDATE commerce_purchases SET package_name=?,product_id=?,state=?,expires_at=?,verified_at=?,verified=1,bound=1 WHERE purchase_ref=?')
        .run(value.packageName,value.productId,value.state,value.expiresAtMs,value.verifiedAtMs,purchaseRef);
      return true;
    }).immediate();
  }
  /** Explicit server-policy grant hook, never a client API. Purchase/period totals remain unfinalized. */
  grantAllocation(account: AccountState, raw: DurableAllocation) {
    const value: DurableAllocation = { allocationId: raw.allocationId, accountId: raw.accountId, purchaseRef: raw.purchaseRef,
      periodId: raw.periodId, sourceGrant: raw.sourceGrant, credits: raw.credits, startsAtMs: raw.startsAtMs, expiresAtMs: raw.expiresAtMs };
    if (![value.allocationId,value.accountId,value.purchaseRef,value.periodId,value.sourceGrant].every(id)
      || !integer(value.credits,1) || !integer(value.startsAtMs) || !integer(value.expiresAtMs) || value.expiresAtMs <= value.startsAtMs) throw Error('INVALID_ALLOCATION');
    this.db.transaction(() => {
      const time = this.time(), accountId = this.account(account, time);
      if (value.accountId !== accountId) throw Error('ALLOCATION_OWNER_MISMATCH');
      const existing = this.allocation(value.allocationId);
      if (existing) {
        if (existing.account_id !== accountId || existing.purchase_ref !== value.purchaseRef || existing.period_id !== value.periodId
          || existing.source_grant !== value.sourceGrant || existing.total !== value.credits || existing.starts_at !== value.startsAtMs
          || existing.expires_at !== value.expiresAtMs) throw Error('GRANT_CONFLICT');
        return;
      }
      const purchase = this.purchase(value.purchaseRef);
      if (!this.eligible(purchase, accountId, time) || value.expiresAtMs > purchase!.expires_at || value.expiresAtMs <= time) throw Error('ENTITLEMENT_REQUIRED');
      this.db.prepare('INSERT INTO commerce_allocations VALUES(?,?,?,?,?,?,?,?,?)').run(value.allocationId,accountId,value.purchaseRef,
        value.periodId,value.sourceGrant,value.credits,value.credits,value.startsAtMs,value.expiresAtMs);
    }).immediate();
  }
  private allocation(ref: string) { return this.db.prepare('SELECT * FROM commerce_allocations WHERE allocation_id=?').get(ref) as AllocationRow|undefined; }
  private job(accountId: string, jobId: string) { return this.db.prepare('SELECT * FROM commerce_jobs WHERE account_id=? AND job_id=?').get(accountId,jobId) as JobRow|undefined; }
  private assertAllocation(row: AllocationRow | undefined, accountId: string, time: number) {
    if (!row || row.account_id !== accountId) throw Error('ALLOCATION_OWNER_MISMATCH');
    if (row.starts_at > time || row.expires_at <= time) throw Error('ALLOCATION_EXPIRED');
    if (!this.eligible(this.purchase(row.purchase_ref), accountId, time)) throw Error('ENTITLEMENT_REQUIRED');
  }
  balance(accountId: string, allocationId: string) {
    if (!id(accountId) || !id(allocationId)) throw Error('INVALID_IDENTITY');
    const row = this.allocation(allocationId);
    if (!row || row.account_id !== accountId) throw Error('ALLOCATION_OWNER_MISMATCH');
    const time = this.time();
    return { total: row.total, ledgerAvailable: row.available,
      spendableInModel: row.starts_at <= time && row.expires_at > time && this.eligible(this.purchase(row.purchase_ref), accountId, time) ? row.available : 0 };
  }
  reserve(account: AccountState, raw: Omit<CreditJob,'status'>): CreditJob {
    const value = { accountId: raw.accountId, allocationId: raw.allocationId, jobId: raw.jobId, fingerprint: raw.fingerprint, credits: raw.credits };
    if (![value.accountId,value.allocationId,value.jobId,value.fingerprint].every(id) || !integer(value.credits,1)) throw Error('INVALID_JOB');
    return this.db.transaction(() => {
      const time = this.time(), accountId = this.account(account,time);
      if (accountId !== value.accountId) throw Error('ALLOCATION_OWNER_MISMATCH');
      const existing = this.job(accountId,value.jobId);
      if (existing) {
        if (existing.allocation_id !== value.allocationId || existing.fingerprint !== value.fingerprint || existing.credits !== value.credits) throw Error('IDEMPOTENCY_CONFLICT');
        return jobView(existing); // Receipt replay is not permission to redispatch AI.
      }
      this.assertAllocation(this.allocation(value.allocationId),accountId,time);
      if (this.db.prepare('UPDATE commerce_allocations SET available=available-? WHERE allocation_id=? AND available>=?').run(value.credits,value.allocationId,value.credits).changes !== 1) throw Error('INSUFFICIENT_CREDITS');
      this.db.prepare('INSERT INTO commerce_jobs VALUES(?,?,?,?,?,?)').run(accountId,value.jobId,value.allocationId,value.fingerprint,value.credits,'reserved');
      this.db.prepare('INSERT INTO commerce_job_admissions VALUES(?,?,?)').run(accountId,value.jobId,this.accountRevision(accountId));
      this.event(accountId,value.jobId,'reserved',time);
      return jobView(this.job(accountId,value.jobId)!);
    }).immediate();
  }
  /** Compatibility lookup for an already committed job. First commit requires completeResult; never backfill legacy evidence. */
  commit(account: AccountState, jobId: string): CreditJob {
    if (!id(jobId)) throw Error('INVALID_IDENTITY');
    return this.db.transaction(() => {
      const accountId = this.account(account,this.time()), current = this.job(accountId,jobId);
      if (!current) throw Error('UNKNOWN_JOB');
      if (current.status === 'committed') return jobView(current);
      throw Error(current.status === 'reserved' ? 'RESULT_RECEIPT_REQUIRED' : 'INVALID_CREDIT_TRANSITION');
    }).immediate();
  }
  release(accountId: string, jobId: string) { return this.transition(accountId,jobId,'released'); }
  refund(accountId: string, jobId: string) { return this.transition(accountId,jobId,'refunded'); }
  private result(accountId:string,jobId:string) {
    return this.db.prepare('SELECT * FROM commerce_result_receipts WHERE account_id=? AND job_id=?').get(accountId,jobId) as ResultRow|undefined;
  }
  private admission(accountId:string,jobId:string) {
    return this.db.prepare('SELECT account_revision FROM commerce_job_admissions WHERE account_id=? AND job_id=?')
      .get(accountId,jobId) as {account_revision:number}|undefined;
  }
  /** Only call after the trusted result owner has retained the result. This transaction stores metadata, not that payload. */
  completeResult(account:AccountState,jobId:string,raw:ResultReceiptInput): ResultReceipt {
    const value = captureResult(raw);
    if (!id(jobId)) throw Error('INVALID_IDENTITY');
    return this.db.transaction(() => {
      const time = this.time(), accountId = this.account(account,time), current = this.job(accountId,jobId);
      if (!current) throw Error('UNKNOWN_JOB');
      const existing = this.result(accountId,jobId);
      if (existing) {
        if (existing.result_id !== value.resultId || existing.result_sha256 !== value.resultSha256) throw Error('RESULT_IDEMPOTENCY_CONFLICT');
        if (current.status !== 'committed' || existing.status === 'withdrawn') throw Error('RESULT_WITHDRAWN');
        return resultView(existing); // Paid result recovery needs ownership/session, not a new entitlement or charge.
      }
      if (current.status !== 'reserved') throw Error('RESULT_RECEIPT_REQUIRED');
      const admission = this.admission(accountId,jobId);
      if (!admission) throw Error('RESULT_ADMISSION_REQUIRED');
      if (admission.account_revision !== this.accountRevision(accountId)) throw Error('ACCOUNT_CHANGED');
      this.assertAllocation(this.allocation(current.allocation_id),accountId,time);
      this.db.prepare('INSERT INTO commerce_result_receipts VALUES(?,?,?,?,?,?,?)')
        .run(accountId,jobId,value.resultId,value.resultSha256,'processed',time,null);
      this.transition(accountId,jobId,'committed');
      return resultView(this.result(accountId,jobId)!);
    }).immediate();
  }
  /** Explicit client acknowledgement. Replaying it never commits or charges credits. */
  acknowledgeResult(account:AccountState,jobId:string,raw:ResultReceiptInput): ResultReceipt {
    const value = captureResult(raw);
    if (!id(jobId)) throw Error('INVALID_IDENTITY');
    return this.db.transaction(() => {
      const time = this.time(), accountId = this.account(account,time), receipt = this.result(accountId,jobId);
      if (!receipt) throw Error('RESULT_RECEIPT_REQUIRED');
      if (receipt.result_id !== value.resultId || receipt.result_sha256 !== value.resultSha256) throw Error('RESULT_IDEMPOTENCY_CONFLICT');
      if (this.job(accountId,jobId)?.status !== 'committed' || receipt.status === 'withdrawn') throw Error('RESULT_WITHDRAWN');
      if (receipt.status === 'processed') {
        if (time < receipt.processed_at) throw Error('INVALID_RESULT_CLOCK');
        this.db.prepare("UPDATE commerce_result_receipts SET status='acknowledged',acknowledged_at=? WHERE account_id=? AND job_id=?")
          .run(time,accountId,jobId);
      }
      return resultView(this.result(accountId,jobId)!);
    }).immediate();
  }
  /** Owned restart lookup. Stale pending reservations are released; unresolved provider work is never redispatched here. */
  reconcileResult(account:AccountState,jobId:string): ResultReconciliation {
    if (!id(jobId)) throw Error('INVALID_IDENTITY');
    return this.db.transaction(() => {
      const time = this.time(), accountId = this.account(account,time);
      let current = this.job(accountId,jobId);
      if (!current) throw Error('UNKNOWN_JOB');
      const receipt = this.result(accountId,jobId), admission = this.admission(accountId,jobId);
      if (current.status === 'reserved') {
        const allocation = this.allocation(current.allocation_id);
        const stale = admission && (admission.account_revision !== this.accountRevision(accountId)
          || !allocation || allocation.starts_at > time || allocation.expires_at <= time
          || !this.eligible(this.purchase(allocation.purchase_ref),accountId,time));
        if (stale) { this.transition(accountId,jobId,'released'); current = this.job(accountId,jobId)!; }
      }
      const state:ResultReconciliation['state'] = current.status === 'released' ? 'released'
        : current.status === 'refunded' ? 'refunded'
        : current.status === 'committed' && receipt && receipt.status !== 'withdrawn'
          ? receipt.status === 'acknowledged' ? 'acknowledged' : 'recover_processed'
          : current.status === 'reserved' && admission ? 'pending_result' : 'legacy_reconciliation';
      return { job:jobView(current),receipt:receipt ? resultView(receipt) : null,state };
    }).immediate();
  }
  private transition(accountId: string, jobId: string, next: CreditStatus, before?: () => void): CreditJob {
    if (!id(accountId) || !id(jobId)) throw Error('INVALID_IDENTITY');
    return this.db.transaction(() => {
      const current = this.job(accountId,jobId);
      if (!current) throw Error('UNKNOWN_JOB');
      if (current.status === next) return jobView(current);
      if (!((current.status === 'reserved' && ['committed','released'].includes(next)) || (current.status === 'committed' && next === 'refunded'))) throw Error('INVALID_CREDIT_TRANSITION');
      before?.();
      if (next === 'released' || next === 'refunded') this.db.prepare('UPDATE commerce_allocations SET available=available+? WHERE allocation_id=?').run(current.credits,current.allocation_id);
      this.db.prepare('UPDATE commerce_jobs SET status=? WHERE account_id=? AND job_id=?').run(next,accountId,jobId);
      if (next === 'refunded') this.db.prepare("UPDATE commerce_result_receipts SET status='withdrawn' WHERE account_id=? AND job_id=?").run(accountId,jobId);
      this.event(accountId,jobId,next,this.time());
      return jobView(this.job(accountId,jobId)!);
    }).immediate();
  }
  private event(accountId: string, jobId: string, status: CreditStatus, time: number) {
    this.db.prepare('INSERT INTO commerce_credit_events VALUES(?,?,?,?)').run(accountId,jobId,status,time);
  }
  close() { if (!this.closed) { this.closed = true; this.db.close(); } }
}
