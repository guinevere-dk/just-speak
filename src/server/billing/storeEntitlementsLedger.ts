import Database from 'better-sqlite3';
import { createCipheriv, createDecipheriv, randomBytes, CipherGCM } from 'crypto';
import { lstatSync, realpathSync, openSync, closeSync, constants, Stats } from 'fs';
import { basename, dirname, isAbsolute, resolve, parse } from 'path';
import { CreditPackPurchase, StoreEntitlements, storeProduct } from '../../commerce/billing/creditPacks';
import { isPurchaseToken } from '../../commerce/billing/contracts';
import { purchaseReference } from './playPublisher';
import { checkpointPrivateStore } from '../accounts/privateStoreCleanup';

const APP_ID = 0x56534531; // VSE1
const SQL = {
  store_purchases: `CREATE TABLE store_purchases(
    purchase_ref TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    cram_boost INTEGER NOT NULL CHECK(cram_boost IN(0,1)),
    half_exams INTEGER NOT NULL CHECK(half_exams>=0),
    full_exams INTEGER NOT NULL CHECK(full_exams>=0),
    ai_credits INTEGER NOT NULL CHECK(ai_credits>=0),
    consumable INTEGER NOT NULL CHECK(consumable IN(0,1)),
    finalized INTEGER NOT NULL CHECK(finalized IN(0,1)),
    created_at INTEGER NOT NULL,
    encrypted_token BLOB NOT NULL,
    contract TEXT NOT NULL
  )`,
  store_revocations: `CREATE TABLE store_revocations(
    purchase_ref TEXT PRIMARY KEY NOT NULL,
    revoked_at INTEGER NOT NULL
  )`,
  mock_exam_tickets: `CREATE TABLE mock_exam_tickets(
    session_id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL,
    mode TEXT NOT NULL CHECK(mode IN('half','full')),
    max_items INTEGER NOT NULL CHECK(max_items IN(6,15)),
    status TEXT NOT NULL CHECK(status IN('active','completed','canceled')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  mock_exam_ai_jobs: `CREATE TABLE mock_exam_ai_jobs(
    account_id TEXT NOT NULL,
    job_id TEXT NOT NULL,
    session_id TEXT NOT NULL REFERENCES mock_exam_tickets(session_id),
    fingerprint TEXT NOT NULL,
    state TEXT NOT NULL CHECK(state IN('reserved','committed','released')),
    result_id TEXT UNIQUE,
    result_sha256 TEXT,
    PRIMARY KEY(account_id, job_id),
    CHECK((state='committed' AND result_id IS NOT NULL AND result_sha256 IS NOT NULL) OR (state!='committed' AND result_id IS NULL AND result_sha256 IS NULL))
  )`,
};

type StorePurchaseRow = {
  purchase_ref: string;
  account_id: string;
  product_id: string;
  cram_boost: number;
  half_exams: number;
  full_exams: number;
  ai_credits: number;
  consumable: number;
  finalized: number;
  created_at: number;
  encrypted_token: Buffer;
  contract: string;
};

type TicketRow = {
  session_id: string;
  account_id: string;
  mode: 'half' | 'full';
  max_items: number;
  status: 'active' | 'completed' | 'canceled';
  created_at: number;
  updated_at: number;
};

type ExamJobRow = {
  account_id: string;
  job_id: string;
  session_id: string;
  fingerprint: string;
  state: 'reserved' | 'committed' | 'released';
  result_id: string | null;
  result_sha256: string | null;
};

const validId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_:-]{1,160}$/.test(v);

/**
 * Dedicated SQLite store for store-wide entitlements (Cram Boost guide unlock,
 * Half/Full Mock Exam tickets) and Mock Exam AI coaching job quotas so that
 * credit-packs.sqlite (user_version=3) stays 100% schema-identical.
 */
export class SqliteStoreEntitlements {
  private readonly db: Database.Database;
  private readonly key: Buffer;

  constructor(path: string, rootPath: string, encryptionKey: Buffer, private readonly now: () => number = Date.now) {
    const root = resolve(rootPath), file = resolve(path);
    const privateMode = (s: Stats) => process.platform !== 'win32' && ((s.mode & 0o077) !== 0 || (typeof process.getuid === 'function' && s.uid !== process.getuid()));
    const unsafe = (p: string) => {
      try { const s = lstatSync(p); return !s.isFile() || s.isSymbolicLink() || s.nlink !== 1 || privateMode(s); }
      catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return false; }
    };
    if (!isAbsolute(path) || !isAbsolute(rootPath) || root === parse(root).root || basename(file) !== 'store-entitlements.sqlite' || dirname(file) !== root || realpathSync(root) !== root || ['', '-wal', '-shm', '-journal'].some(s => unsafe(file + s))) {
      throw Error('INVALID_ENTITLEMENTS_PATH');
    }
    if (privateMode(lstatSync(root))) throw Error('INVALID_ENTITLEMENTS_PATH');
    if (!Buffer.isBuffer(encryptionKey) || encryptionKey.length !== 32) throw Error('BILLING_KEY_REQUIRED');
    try { const fd = openSync(file, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600); closeSync(fd); }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
    if (unsafe(file)) throw Error('INVALID_ENTITLEMENTS_PATH');

    this.key = Buffer.from(encryptionKey);
    this.db = new Database(file);
    try {
      this.db.pragma('busy_timeout=5000');
      this.db.pragma('foreign_keys=ON');
      this.db.transaction(() => {
        const rows = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as { name: string; type: string; sql: string }[];
        const app = this.db.pragma('application_id', { simple: true }), version = this.db.pragma('user_version', { simple: true });
        if (app === 0 && version === 0 && !rows.length) {
          Object.values(SQL).forEach(s => this.db.exec(s));
          this.db.pragma(`application_id=${APP_ID}`);
          this.db.pragma('user_version=1');
        } else {
          if (app !== APP_ID || Number(version) !== 1 || rows.length !== Object.keys(SQL).length || !rows.every(r => r.type === 'table' && Object.hasOwn(SQL, r.name) && r.sql.replace(/\s+/g, ' ').trim() === (SQL as Record<string, string>)[r.name].replace(/\s+/g, ' ').trim())) {
            throw Error('NOT_ENTITLEMENTS_DATABASE');
          }
        }
        if (this.db.pragma('integrity_check', { simple: true }) !== 'ok' || (this.db.pragma('foreign_key_check') as unknown[]).length) {
          throw Error('ENTITLEMENTS_INTEGRITY_FAILED');
        }
      }).immediate();
      this.db.pragma('journal_mode=WAL');
      this.db.pragma('synchronous=FULL');
      this.db.pragma('secure_delete=ON');
    } catch (e) {
      this.db.close();
      this.key.fill(0);
      throw e;
    }
  }

  private crypt(token: string, ref: string, account: string): Buffer {
    const iv = randomBytes(12);
    const cipher: CipherGCM = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(JSON.stringify([ref, account])));
    const body = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  }

  private decrypt(row: StorePurchaseRow): string {
    try {
      const d = createDecipheriv('aes-256-gcm', this.key, row.encrypted_token.subarray(0, 12));
      d.setAAD(Buffer.from(JSON.stringify([row.purchase_ref, row.account_id])));
      d.setAuthTag(row.encrypted_token.subarray(12, 28));
      return Buffer.concat([d.update(row.encrypted_token.subarray(28)), d.final()]).toString('utf8');
    } catch {
      throw Error('BILLING_STORAGE_UNAVAILABLE');
    }
  }

  grantForAccount(account: string, token: string, productId: string, contract: string): boolean {
    if (!validId(account) || !isPurchaseToken(token)) throw Error('ACCOUNT_REQUIRED');
    const ref = purchaseReference(token);
    const prod = storeProduct(productId);
    if (!prod || prod.isLegacyCreditPack || typeof contract !== 'string' || contract.length > 16384) throw Error('PURCHASE_PRODUCT_MISMATCH');
    return this.db.transaction(() => {
      if (this.purchaseBlocked(ref)) throw Error('PURCHASE_REVOKED');
      const existing = this.db.prepare('SELECT * FROM store_purchases WHERE purchase_ref=?').get(ref) as StorePurchaseRow | undefined;
      if (existing) {
        if (existing.account_id !== account) throw Error('PURCHASE_ACCOUNT_MISMATCH');
        if (existing.product_id !== productId) throw Error('PURCHASE_PRODUCT_MISMATCH');
        return false;
      }
      this.db.prepare('INSERT INTO store_purchases VALUES(?,?,?,?,?,?,?,?,0,?,?,?)').run(
        ref,
        account,
        productId,
        prod.grants.cramBoost ? 1 : 0,
        prod.grants.halfExams,
        prod.grants.fullExams,
        prod.grants.aiCredits,
        prod.consumable ? 1 : 0,
        this.now(),
        this.crypt(token, ref, account),
        contract,
      );
      return true;
    }).immediate();
  }

  hasPurchase(ref: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM store_purchases WHERE purchase_ref=?').get(ref);
  }

  boundOwner(token: string): string | null {
    return (this.db.prepare('SELECT account_id FROM store_purchases WHERE purchase_ref=?').get(purchaseReference(token)) as { account_id: string } | undefined)?.account_id ?? null;
  }

  boundOwnerByRef(ref: string): string | null {
    return (this.db.prepare('SELECT account_id FROM store_purchases WHERE purchase_ref=?').get(ref) as { account_id: string } | undefined)?.account_id ?? null;
  }

  grantAppleForAccount(account: string, ref: string, transactionId: string, productId: string, contract: string): boolean {
    if (!validId(account) || !/^apple_[a-f0-9]{64}$/.test(ref) || typeof transactionId !== 'string' || !transactionId.length || transactionId.length > 128) throw Error('ACCOUNT_REQUIRED');
    const prod = storeProduct(productId);
    if (!prod || prod.isLegacyCreditPack || typeof contract !== 'string' || contract.length > 16384) throw Error('PURCHASE_PRODUCT_MISMATCH');
    return this.db.transaction(() => {
      if (this.purchaseBlocked(ref)) throw Error('PURCHASE_REVOKED');
      const existing = this.db.prepare('SELECT * FROM store_purchases WHERE purchase_ref=?').get(ref) as StorePurchaseRow | undefined;
      if (existing) {
        if (existing.account_id !== account) throw Error('PURCHASE_ACCOUNT_MISMATCH');
        if (existing.product_id !== productId) throw Error('PURCHASE_PRODUCT_MISMATCH');
        return false;
      }
      this.db.prepare('INSERT INTO store_purchases VALUES(?,?,?,?,?,?,?,?,1,?,?,?)').run(
        ref,
        account,
        productId,
        prod.grants.cramBoost ? 1 : 0,
        prod.grants.halfExams,
        prod.grants.fullExams,
        prod.grants.aiCredits,
        prod.consumable ? 1 : 0,
        this.now(),
        this.crypt(transactionId, ref, account),
        contract,
      );
      return true;
    }).immediate();
  }

  purchaseBlocked(ref: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM store_revocations WHERE purchase_ref=?').get(ref);
  }

  isFinalized(ref: string): boolean {
    return (this.db.prepare('SELECT finalized FROM store_purchases WHERE purchase_ref=?').get(ref) as { finalized: number } | undefined)?.finalized === 1;
  }

  markFinalized(ref: string): void {
    this.db.prepare('UPDATE store_purchases SET finalized=1 WHERE purchase_ref=?').run(ref);
  }

  revokePurchase(ref: string): void {
    if (!/^(?:play|apple)_[a-f0-9]{64}$/.test(ref)) throw Error('ALLOWANCE_EVIDENCE_INVALID');
    this.db.prepare('INSERT OR IGNORE INTO store_revocations VALUES(?,?)').run(ref, this.now());
  }

  pendingFinalizations(): { purchaseRef: string; accountId: string; productId: string; consumable: boolean; token: string }[] {
    const rows = this.db.prepare(
      "SELECT * FROM store_purchases WHERE purchase_ref LIKE 'play_%' AND finalized=0 AND purchase_ref NOT IN (SELECT purchase_ref FROM store_revocations) ORDER BY created_at, purchase_ref LIMIT 100",
    ).all() as StorePurchaseRow[];
    return rows.map(r => ({
      purchaseRef: r.purchase_ref,
      accountId: r.account_id,
      productId: r.product_id,
      consumable: r.consumable === 1,
      token: this.decrypt(r),
    }));
  }

  purchases(account: string): CreditPackPurchase[] {
    if (!validId(account)) throw Error('ACCOUNT_REQUIRED');
    const rows = this.db.prepare('SELECT * FROM store_purchases WHERE account_id=? ORDER BY created_at DESC LIMIT 100').all(account) as StorePurchaseRow[];
    return rows.map(r => {
      const revoked = this.purchaseBlocked(r.purchase_ref);
      return {
        purchaseRef: r.purchase_ref,
        productId: r.product_id,
        state: revoked ? 'canceled' : 'purchased',
        consumptionPending: r.finalized === 0 && !revoked,
      };
    });
  }

  entitlements(account: string): StoreEntitlements {
    if (!validId(account)) throw Error('ACCOUNT_REQUIRED');
    const row = this.db.prepare(`
      SELECT
        COALESCE(MAX(cram_boost), 0) AS cramBoost,
        COALESCE(SUM(half_exams), 0) AS halfTotal,
        COALESCE(SUM(full_exams), 0) AS fullTotal
      FROM store_purchases
      WHERE account_id=? AND purchase_ref NOT IN (SELECT purchase_ref FROM store_revocations)
    `).get(account) as { cramBoost: number; halfTotal: number; fullTotal: number };

    const halfUsed = (this.db.prepare("SELECT COUNT(*) AS n FROM mock_exam_tickets WHERE account_id=? AND mode='half' AND status!='canceled'").get(account) as { n: number }).n;
    const fullUsed = (this.db.prepare("SELECT COUNT(*) AS n FROM mock_exam_tickets WHERE account_id=? AND mode='full' AND status!='canceled'").get(account) as { n: number }).n;

    return {
      cramBoostUnlocked: row.cramBoost > 0,
      halfExamCredits: Math.max(0, row.halfTotal - halfUsed),
      fullExamCredits: Math.max(0, row.fullTotal - fullUsed),
    };
  }

  startExamTicket(account: string, sessionId: string, mode: 'half' | 'full'): { sessionId: string; mode: 'half' | 'full'; entitlements: StoreEntitlements } {
    if (!validId(account) || !validId(sessionId) || !['half', 'full'].includes(mode)) throw Error('INVALID_REQUEST');
    return this.db.transaction(() => {
      const existing = this.db.prepare('SELECT * FROM mock_exam_tickets WHERE session_id=?').get(sessionId) as TicketRow | undefined;
      if (existing) {
        if (existing.account_id !== account) throw Error('PURCHASE_ACCOUNT_MISMATCH');
        if (existing.mode !== mode) throw Error('INVALID_REQUEST');
        if (existing.status !== 'active') throw Error('MOCK_EXAM_TICKET_CLOSED');
        return { sessionId, mode, entitlements: this.entitlements(account) };
      }
      const current = this.entitlements(account);
      const balance = mode === 'half' ? current.halfExamCredits : current.fullExamCredits;
      if (balance <= 0) throw Error('MOCK_EXAM_TICKET_REQUIRED');
      const now = this.now();
      this.db.prepare("INSERT INTO mock_exam_tickets VALUES(?,?,?,?,'active',?,?)").run(
        sessionId, account, mode, mode === 'half' ? 6 : 15, now, now,
      );
      return { sessionId, mode, entitlements: this.entitlements(account) };
    }).immediate();
  }

  cancelExamTicket(account: string, sessionId: string): { refunded: boolean; entitlements: StoreEntitlements } {
    if (!validId(account) || !validId(sessionId)) throw Error('INVALID_REQUEST');
    return this.db.transaction(() => {
      const existing = this.db.prepare('SELECT * FROM mock_exam_tickets WHERE session_id=?').get(sessionId) as TicketRow | undefined;
      if (!existing || existing.account_id !== account || existing.status !== 'active') {
        return { refunded: false, entitlements: this.entitlements(account) };
      }
      const jobs = (this.db.prepare("SELECT COUNT(*) AS n FROM mock_exam_ai_jobs WHERE account_id=? AND session_id=? AND state IN ('reserved','committed')").get(account, sessionId) as { n: number }).n;
      if (jobs > 0) {
        return { refunded: false, entitlements: this.entitlements(account) };
      }
      this.db.prepare("UPDATE mock_exam_tickets SET status='canceled', updated_at=? WHERE session_id=?").run(this.now(), sessionId);
      return { refunded: true, entitlements: this.entitlements(account) };
    }).immediate();
  }

  reserveExamJob(account: string, sessionId: string, jobId: string, fingerprint: string): { kind: 'admitted' | 'replay'; state: 'reserved' | 'committed' | 'released'; resultId: string | null } {
    if (!validId(account) || !validId(sessionId) || !validId(jobId) || !/^[a-f0-9]{64}$/.test(fingerprint)) {
      throw Error('INVALID_ALLOWANCE_JOB');
    }
    return this.db.transaction(() => {
      const old = this.db.prepare('SELECT * FROM mock_exam_ai_jobs WHERE account_id=? AND job_id=?').get(account, jobId) as ExamJobRow | undefined;
      if (old) {
        if (old.fingerprint !== fingerprint) throw Error('IDEMPOTENCY_CONFLICT');
        return { kind: 'replay' as const, state: old.state, resultId: old.result_id };
      }
      const ticket = this.db.prepare('SELECT * FROM mock_exam_tickets WHERE session_id=? AND account_id=?').get(sessionId, account) as TicketRow | undefined;
      if (!ticket || ticket.status === 'canceled') throw Error('MOCK_EXAM_TICKET_REQUIRED');
      const used = (this.db.prepare("SELECT COUNT(*) AS n FROM mock_exam_ai_jobs WHERE account_id=? AND session_id=? AND state IN ('reserved','committed')").get(account, sessionId) as { n: number }).n;
      if (used >= ticket.max_items) throw Error('MOCK_EXAM_QUOTA_EXCEEDED');
      this.db.prepare("INSERT INTO mock_exam_ai_jobs VALUES(?,?,?,?,'reserved',NULL,NULL)").run(account, jobId, sessionId, fingerprint);
      return { kind: 'admitted' as const, state: 'reserved' as const, resultId: null };
    }).immediate();
  }

  jobInfo(account: string, jobId: string) {
    if (!validId(account) || !validId(jobId)) return null;
    const j = this.db.prepare('SELECT * FROM mock_exam_ai_jobs WHERE account_id=? AND job_id=?').get(account, jobId) as ExamJobRow | undefined;
    return j ? { ...j, period_id: 'mock_exam:' + j.session_id, purchaseRef: null as string | null } : null;
  }

  reservationForCost(account: string, jobId: string): { reserved: boolean; pool: 'paid'; origin: 'real' | 'test' } | null {
    if (!validId(account) || !validId(jobId)) return null;
    const j = this.db.prepare('SELECT state FROM mock_exam_ai_jobs WHERE account_id=? AND job_id=?').get(account, jobId) as { state: string } | undefined;
    if (!j || j.state !== 'reserved') return null;
    const row = this.db.prepare(
      'SELECT contract FROM store_purchases WHERE account_id=? AND purchase_ref NOT IN (SELECT purchase_ref FROM store_revocations) ORDER BY created_at DESC LIMIT 1',
    ).get(account) as { contract: string } | undefined;
    let origin: 'real' | 'test' = 'real';
    if (row?.contract) {
      try {
        if (JSON.parse(row.contract)?.purchaseOrigin === 'test') origin = 'test';
      } catch {}
    }
    return { reserved: true, pool: 'paid', origin };
  }

  assertReserved(account: string, jobId: string): void {
    const j = this.db.prepare('SELECT * FROM mock_exam_ai_jobs WHERE account_id=? AND job_id=?').get(account, jobId) as ExamJobRow | undefined;
    if (!j || j.state !== 'reserved') throw Error('ALLOWANCE_ADMISSION_STALE');
  }

  settleJob(account: string, jobId: string, decision: 'commit' | 'release', resultId?: string, sha256?: string): 'committed' | 'released' | 'missing' {
    if (!validId(account) || !validId(jobId) || !['commit', 'release'].includes(decision)) throw Error('INVALID_ALLOWANCE_JOB');
    return this.db.transaction(() => {
      const j = this.db.prepare('SELECT * FROM mock_exam_ai_jobs WHERE account_id=? AND job_id=?').get(account, jobId) as ExamJobRow | undefined;
      if (!j) return 'missing';
      if (j.state === 'released') return 'released';
      if (decision === 'commit' && (!/^res_[a-f0-9]{32}$/.test(resultId ?? '') || !/^[a-f0-9]{64}$/.test(sha256 ?? ''))) {
        throw Error('INVALID_RESULT_RECEIPT');
      }
      if (j.state === 'committed') {
        if (decision === 'commit' && (j.result_id !== resultId || j.result_sha256 !== sha256)) throw Error('RESULT_IDEMPOTENCY_CONFLICT');
        return 'committed';
      }
      if (decision === 'release') {
        this.db.prepare("UPDATE mock_exam_ai_jobs SET state='released' WHERE account_id=? AND job_id=? AND state='reserved'").run(account, jobId);
        return 'released';
      }
      this.db.prepare("UPDATE mock_exam_ai_jobs SET state='committed', result_id=?, result_sha256=? WHERE account_id=? AND job_id=? AND state='reserved'").run(
        resultId, sha256, account, jobId,
      );
      return 'committed';
    }).immediate();
  }

  reservedJobs(after?: string, limit = 100): { accountId: string; jobId: string }[] {
    return this.db.prepare("SELECT account_id AS accountId, job_id AS jobId FROM mock_exam_ai_jobs WHERE state='reserved' AND (account_id || '|' || job_id)>? ORDER BY account_id || '|' || job_id LIMIT ?").all(after ?? '', limit) as { accountId: string; jobId: string }[];
  }

  close(): void {
    checkpointPrivateStore(this.db);
    this.db.close();
    this.key.fill(0);
  }
}
