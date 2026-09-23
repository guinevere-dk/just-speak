import Database from 'better-sqlite3';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { resolve } from 'path';
import { GatewayError } from '../ai/contracts/gatewayError';
import { BetaSafetyConfig } from './betaConfig';

export type BetaOperation = 'transcription' | 'answer_generation' | 'practice_analysis';
export interface BetaToken { id: string; label: string; created_at: string; revoked_at: string | null; asr_limit: number | null; llm_limit: number | null }
const tokenPattern = /^jmb_[A-Za-z0-9_-]{43}$/;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

/** Server operations only. Not the Android learning database. One service process. */
export class BetaStore {
  readonly path: string;
  private db: Database.Database;
  constructor(path: string, private readonly now: () => Date = () => new Date()) {
    if (!path || path === ':memory:') throw new Error('Persistent beta store required');
    this.path = resolve(path);
    this.db = new Database(this.path);
    const applicationId = this.db.pragma('application_id', { simple: true });
    const tables = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[];
    if ((applicationId !== 0 && applicationId !== 0x4a4d4247) || tables.some(t => !['beta_tokens','usage_windows','upstream_attempts'].includes(t.name))) {
      this.db.close(); throw new Error('Not a beta operational database');
    }
    this.db.pragma('application_id = 1246577223');
    this.db.pragma('journal_mode = WAL'); this.db.pragma('synchronous = FULL');
    this.db.pragma('foreign_keys = ON'); this.db.pragma('busy_timeout = 5000');
    this.db.exec(`CREATE TABLE IF NOT EXISTS beta_tokens (
      id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, label TEXT NOT NULL,
      created_at TEXT NOT NULL, revoked_at TEXT, asr_limit INTEGER, llm_limit INTEGER);
      CREATE TABLE IF NOT EXISTS usage_windows (
        day TEXT NOT NULL, owner TEXT NOT NULL, bucket TEXT NOT NULL, attempts INTEGER NOT NULL,
        PRIMARY KEY(day,owner,bucket));
      CREATE TABLE IF NOT EXISTS upstream_attempts (
        request_id TEXT PRIMARY KEY, token_id TEXT NOT NULL REFERENCES beta_tokens(id),
        operation TEXT NOT NULL, started_at TEXT NOT NULL, outcome TEXT NOT NULL);`);
  }
  ready(): boolean {
    try {
      if (!this.db.open) return false;
      for (const table of ['beta_tokens','usage_windows','upstream_attempts']) this.db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get();
      return true;
    } catch { return false; }
  }
  create(label: string, asrLimit?: number, llmLimit?: number): { token: string; record: BetaToken } {
    if (!/^[a-zA-Z0-9 _.-]{1,48}$/.test(label) || label.includes('jmb_')) throw new Error('Invalid tester label');
    for (const n of [asrLimit,llmLimit]) if (n !== undefined && (!Number.isSafeInteger(n) || n <= 0)) throw new Error('Invalid token limit');
    const token = 'jmb_' + randomBytes(32).toString('base64url');
    const record: BetaToken = { id: 'bt_' + randomUUID(), label, created_at: this.now().toISOString(), revoked_at: null, asr_limit: asrLimit ?? null, llm_limit: llmLimit ?? null };
    this.db.prepare('INSERT INTO beta_tokens VALUES (?, ?, ?, ?, ?, ?, ?)').run(record.id,digest(token),label,record.created_at,null,record.asr_limit,record.llm_limit);
    return { token, record };
  }
  authenticate(header?: string): BetaToken {
    if (!header) throw new GatewayError('AUTH_REQUIRED');
    const match = /^Bearer (\S+)$/.exec(header);
    if (!match || !tokenPattern.test(match[1])) throw new GatewayError('AUTH_INVALID');
    const row = this.db.prepare('SELECT id,label,created_at,revoked_at,asr_limit,llm_limit FROM beta_tokens WHERE token_hash = ?').get(digest(match[1])) as BetaToken | undefined;
    if (!row) throw new GatewayError('AUTH_INVALID');
    if (row.revoked_at) throw new GatewayError('AUTH_REVOKED');
    return row;
  }
  revoke(id: string): boolean {
    return this.db.prepare('UPDATE beta_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?').run(this.now().toISOString(),id).changes > 0;
  }
  list(): Array<BetaToken & { usage: { asr: number; llm: number } }> {
    return (this.db.prepare('SELECT id,label,created_at,revoked_at,asr_limit,llm_limit FROM beta_tokens ORDER BY created_at,id').all() as BetaToken[])
      .map(row => ({ ...row, usage: this.usage(row.id) }));
  }
  private count(owner: string, bucket: string, day = this.now().toISOString().slice(0,10)): number {
    return (this.db.prepare('SELECT attempts FROM usage_windows WHERE day=? AND owner=? AND bucket=?').get(day,owner,bucket) as { attempts: number } | undefined)?.attempts ?? 0;
  }
  usage(id: string) { return { asr: this.count(id,'asr'), llm: this.count(id,'llm') }; }
  globalUsage() { return this.count('global','all'); }
  /** Commit synchronously immediately before dispatch. No await between admission and increment. */
  reserve(id: string, operation: BetaOperation, requestId: string, config: BetaSafetyConfig): void {
    this.db.transaction(() => {
      const startedAt = this.now().toISOString(), day = startedAt.slice(0,10);
      const token = this.db.prepare('SELECT * FROM beta_tokens WHERE id = ?').get(id) as BetaToken | undefined;
      if (!token) throw new GatewayError('AUTH_INVALID');
      if (token.revoked_at) throw new GatewayError('AUTH_REVOKED');
      const bucket = operation === 'transcription' ? 'asr' : 'llm';
      const limit = bucket === 'asr' ? Math.min(config.perTokenDailyAsr, token.asr_limit ?? config.perTokenDailyAsr)
        : Math.min(config.perTokenDailyLlm, token.llm_limit ?? config.perTokenDailyLlm);
      if (this.count(id,bucket,day) >= limit || this.count('global','all',day) >= config.globalDailyAttempts) throw new GatewayError('DAILY_QUOTA_EXCEEDED');
      const increment = this.db.prepare('INSERT INTO usage_windows VALUES (?,?,?,1) ON CONFLICT(day,owner,bucket) DO UPDATE SET attempts=attempts+1');
      increment.run(day,id,bucket); increment.run(day,'global','all');
      this.db.prepare('INSERT INTO upstream_attempts VALUES (?,?,?,?,?)').run(requestId,id,operation,startedAt,'dispatch_started');
    }).immediate();
  }
  finish(requestId: string, outcome: 'success' | 'UPSTREAM_TIMEOUT' | 'UPSTREAM_ERROR' | 'INVALID_UPSTREAM_OUTPUT' | 'INTERNAL_ERROR'): void {
    this.db.prepare('UPDATE upstream_attempts SET outcome=? WHERE request_id=?').run(outcome,requestId);
  }
  close() { this.db.close(); }
}
