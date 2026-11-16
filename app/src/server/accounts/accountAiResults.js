"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteAccountAiResults = exports.AI_SETTLEMENT_REVIEW_MS = exports.AI_SETTLEMENT_GRACE_MS = void 0;
const privateStoreCleanup_1 = require("./privateStoreCleanup");
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const contracts_1 = require("../../ai/contracts");
const APP_ID = 0x56415259;
const SQL = {
    ai_flows: `CREATE TABLE ai_flows (account_id TEXT NOT NULL,job_id TEXT NOT NULL,session_id TEXT NOT NULL,final_operation TEXT NOT NULL,PRIMARY KEY(account_id,job_id))`,
    ai_stages: `CREATE TABLE ai_stages (account_id TEXT NOT NULL,job_id TEXT NOT NULL,operation TEXT NOT NULL,fingerprint TEXT NOT NULL,
    state TEXT NOT NULL CHECK(state IN('dispatched','retained','failed')),result_id TEXT,sha256 TEXT,payload BLOB,expires_at INTEGER,
    PRIMARY KEY(account_id,job_id,operation),FOREIGN KEY(account_id,job_id) REFERENCES ai_flows(account_id,job_id),
    CHECK((state='retained' AND result_id IS NOT NULL AND sha256 IS NOT NULL AND payload IS NOT NULL AND expires_at IS NOT NULL)
      OR(state!='retained' AND result_id IS NULL AND sha256 IS NULL AND payload IS NULL AND expires_at IS NULL)))`,
};
const EXPIRATIONS = `CREATE TABLE ai_expired_stages (account_id TEXT NOT NULL,job_id TEXT NOT NULL,operation TEXT NOT NULL,expired_at_ms INTEGER NOT NULL,PRIMARY KEY(account_id,job_id,operation),FOREIGN KEY(account_id,job_id) REFERENCES ai_flows(account_id,job_id))`;
const SETTLEMENTS = `CREATE TABLE ai_settlements (account_id TEXT NOT NULL,job_id TEXT NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,decision TEXT NOT NULL CHECK(decision IN('open','commit','release','review')),reason TEXT NOT NULL,result_id TEXT,sha256 TEXT,applied INTEGER NOT NULL CHECK(applied IN(0,1)),outcome TEXT CHECK(outcome IN('committed','released','missing')),PRIMARY KEY(account_id,job_id),CHECK((decision='commit' AND result_id IS NOT NULL AND sha256 IS NOT NULL) OR(decision!='commit' AND result_id IS NULL AND sha256 IS NULL)))`;
exports.AI_SETTLEMENT_GRACE_MS = 24 * 60 * 60 * 1000;
exports.AI_SETTLEMENT_REVIEW_MS = 7 * 24 * 60 * 60 * 1000;
/** Encrypted account-owned result/dispatch journal. No raw audio or request bodies.
 * Transcription/generation outputs are encrypted and cleared at their TTL.
 * Runtime key and retention policy MUST be explicitly approved/provisioned; no env/default activation. */
class SqliteAccountAiResults {
    retentionMs;
    now;
    db;
    key;
    cleanupPending = true;
    timers = new Set();
    constructor(path, rootPath, key, retentionMs, now = Date.now) {
        this.retentionMs = retentionMs;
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
        if (!Buffer.isBuffer(key) || key.length !== 32 || !Number.isSafeInteger(retentionMs) || retentionMs < 1 || retentionMs > 86400000)
            throw Error('ACCOUNT_RESULT_CONFIGURATION_REQUIRED');
        if (!(0, path_1.isAbsolute)(path) || !(0, path_1.isAbsolute)(rootPath) || root === (0, path_1.parse)(root).root || (0, path_1.basename)(file) !== 'account-ai.sqlite' || (0, path_1.dirname)(file) !== root || (0, fs_1.realpathSync)(root) !== root
            || ['', '-wal', '-shm', '-journal'].some(s => unsafe(file + s)))
            throw Error('INVALID_ACCOUNT_RESULT_PATH');
        this.key = Buffer.from(key);
        this.db = new better_sqlite3_1.default(file);
        try {
            this.db.pragma('busy_timeout=5000');
            this.db.pragma('foreign_keys=ON');
            this.db.transaction(() => {
                const rows = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                const app = this.db.pragma('application_id', { simple: true }), version = this.db.pragma('user_version', { simple: true });
                const matches = (definitions) => rows.length === Object.keys(definitions).length && rows.every(r => r.type === 'table' && Object.hasOwn(definitions, r.name) && r.sql.replace(/\s+/g, ' ').trim() === definitions[r.name].replace(/\s+/g, ' ').trim());
                if (app === 0 && version === 0 && !rows.length) {
                    Object.values(SQL).forEach(s => this.db.exec(s));
                    this.db.exec(EXPIRATIONS);
                    this.db.exec(SETTLEMENTS);
                    this.db.pragma(`application_id=${APP_ID}`);
                    this.db.pragma('user_version=3');
                }
                else if (app === APP_ID && version === 1 && matches(SQL)) {
                    this.db.exec(EXPIRATIONS);
                    this.db.exec(SETTLEMENTS);
                    this.db.pragma('user_version=3');
                }
                else if (app === APP_ID && version === 2 && matches({ ...SQL, ai_expired_stages: EXPIRATIONS })) {
                    this.db.exec(SETTLEMENTS);
                    this.db.pragma('user_version=3');
                }
                else if (app !== APP_ID || version !== 3 || !matches({ ...SQL, ai_expired_stages: EXPIRATIONS, ai_settlements: SETTLEMENTS }))
                    throw Error('NOT_ACCOUNT_RESULT_DATABASE');
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok' || this.db.pragma('foreign_key_check').length)
                    throw Error('ACCOUNT_RESULT_INTEGRITY_FAILED');
                // Old journals have no trustworthy dispatch timestamp. Start their grace at observation.
                const observed = this.time();
                this.db.prepare("INSERT OR IGNORE INTO ai_settlements SELECT account_id,job_id,?,?,'open','OBSERVED',NULL,NULL,0,NULL FROM ai_flows").run(observed, observed);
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
    /** Remove content, hash and recovery ID, retaining only a non-redispatch marker. */
    purgeExpired() {
        const removed = this.db.transaction(() => {
            const now = this.now();
            if (!Number.isSafeInteger(now) || now < 0)
                throw Error('ACCOUNT_RESULT_CONFIGURATION_REQUIRED');
            // Preserve validated success evidence BEFORE TTL removes content and recovery identifiers.
            const expiring = this.db.prepare("SELECT s.account_id,s.job_id,s.operation FROM ai_stages s JOIN ai_flows f USING(account_id,job_id) WHERE s.state='retained' AND s.expires_at<=? AND s.operation=f.final_operation").all(now);
            for (const row of expiring)
                this.captureFinalEvidence(row.account_id, row.job_id, row.operation);
            this.db.prepare("INSERT OR IGNORE INTO ai_expired_stages SELECT account_id,job_id,operation,expires_at FROM ai_stages WHERE state='retained' AND expires_at<=?").run(now);
            return this.db.prepare("UPDATE ai_stages SET state='failed',fingerprint='',result_id=NULL,sha256=NULL,payload=NULL,expires_at=NULL WHERE state='retained' AND expires_at<=?").run(now).changes;
        }).immediate();
        if (removed)
            this.cleanupPending = true;
        if (this.cleanupPending && !this.db.inTransaction) {
            (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db, 'ACCOUNT_RESULT_CLEANUP_PENDING');
            this.cleanupPending = false;
        }
        return removed;
    }
    startExpiryCleanup(intervalMs = 60000, onFailure = () => { }, admit) {
        if (!Number.isSafeInteger(intervalMs) || intervalMs < 1 || intervalMs > 60000)
            throw Error('ACCOUNT_RESULT_CONFIGURATION_REQUIRED');
        const cleanup = () => { try {
            this.purgeExpired();
        }
        catch {
            try {
                onFailure();
            }
            catch { /* Never leak content or crash from diagnostics. */ }
        } };
        const run = () => { if (admit)
            admit(cleanup);
        else
            cleanup(); };
        run();
        const timer = setInterval(run, intervalMs);
        timer.unref();
        this.timers.add(timer);
        return () => { clearInterval(timer); this.timers.delete(timer); };
    }
    /** Snapshot all account-owned rows without advancing settlement or TTL. The
     * digest includes encrypted bytes but diagnostics contain no AI content/IDs.
     * Writers must be quiescent before deletion; an inventory does not lock them. */
    deletionInventory(accountId) {
        if (typeof accountId !== 'string' || !/^[A-Za-z0-9_:-]{1,160}$/.test(accountId))
            throw Error('ACCOUNT_REQUIRED');
        return this.db.transaction(() => {
            const scope = 'account-ai', tables = {
                ai_flows: this.db.prepare('SELECT * FROM ai_flows WHERE account_id=? ORDER BY job_id').all(accountId),
                ai_stages: this.db.prepare('SELECT * FROM ai_stages WHERE account_id=? ORDER BY job_id,operation').all(accountId),
                ai_expired_stages: this.db.prepare('SELECT * FROM ai_expired_stages WHERE account_id=? ORDER BY job_id,operation').all(accountId),
                ai_settlements: this.db.prepare('SELECT * FROM ai_settlements WHERE account_id=? ORDER BY job_id').all(accountId),
            }, blockers = [];
            const settled = (s) => ['commit', 'release'].includes(s.decision) && s.applied === 1 && ['committed', 'released'].includes(s.outcome ?? '');
            if (tables.ai_settlements.some(s => s.decision === 'open'))
                blockers.push('AI_SETTLEMENT_OPEN');
            if (tables.ai_settlements.some(s => s.decision === 'review'))
                blockers.push('AI_SETTLEMENT_REVIEW');
            if (tables.ai_settlements.some(s => s.applied !== 1))
                blockers.push('AI_SETTLEMENT_UNAPPLIED');
            if (tables.ai_settlements.some(s => s.applied === 1 && !settled(s)))
                blockers.push('AI_SETTLEMENT_INCOMPLETE');
            const terminal = new Set(tables.ai_settlements.filter(settled).map(s => s.job_id));
            if (tables.ai_flows.some(f => !terminal.has(f.job_id)))
                blockers.push('AI_FLOW_UNSETTLED');
            for (const s of tables.ai_stages) {
                if (s.state !== 'retained')
                    continue;
                try {
                    this.decode(accountId, s.job_id, s.operation, s);
                }
                catch {
                    blockers.push('AI_RESULT_EVIDENCE_UNAVAILABLE');
                    break;
                }
            }
            return { scope, count: Object.values(tables).reduce((n, rows) => n + rows.length, 0), digest: (0, crypto_1.createHash)('sha256').update(JSON.stringify({ scope, tables })).digest('hex'), blockers };
        }).deferred();
    }
    /** Internal cross-database deletion check only; never expose in HTTP or logs.
     * Returns receipt identifiers, not retained AI content, and does not settle jobs. */
    deletionSettlements(accountId) {
        if (typeof accountId !== 'string' || !/^[A-Za-z0-9_:-]{1,160}$/.test(accountId))
            throw Error('ACCOUNT_REQUIRED');
        return this.db.prepare('SELECT job_id AS jobId,decision,outcome,result_id AS resultId,sha256 FROM ai_settlements WHERE account_id=? ORDER BY job_id').all(accountId);
    }
    deleteAccount(accountId) {
        if (!/^[A-Za-z0-9_:-]{1,160}$/.test(accountId))
            throw Error('ACCOUNT_REQUIRED');
        const removed = this.db.transaction(() => {
            this.db.prepare('DELETE FROM ai_expired_stages WHERE account_id=?').run(accountId);
            this.db.prepare('DELETE FROM ai_settlements WHERE account_id=?').run(accountId);
            const removed = this.db.prepare('DELETE FROM ai_stages WHERE account_id=?').run(accountId).changes;
            this.db.prepare('DELETE FROM ai_flows WHERE account_id=?').run(accountId);
            return removed;
        }).immediate();
        this.cleanupPending = true;
        (0, privateStoreCleanup_1.checkpointPrivateStore)(this.db);
        this.cleanupPending = false;
        return removed;
    }
    expired(a, j, o) { return !!this.db.prepare('SELECT 1 FROM ai_expired_stages WHERE account_id=? AND job_id=? AND operation=?').get(a, j, o); }
    row(a, j, o) { return this.db.prepare('SELECT * FROM ai_stages WHERE account_id=? AND job_id=? AND operation=?').get(a, j, o); }
    time() { const n = this.now(); if (!Number.isSafeInteger(n) || n < 0 || n > Number.MAX_SAFE_INTEGER - exports.AI_SETTLEMENT_REVIEW_MS)
        throw Error('ACCOUNT_RESULT_CONFIGURATION_REQUIRED'); return n; }
    ids(a, j) { if (typeof a !== 'string' || typeof j !== 'string' || !/^[A-Za-z0-9_:-]{1,160}$/.test(a) || !/^[A-Za-z0-9_:-]{1,160}$/.test(j))
        throw Error('ACCOUNT_RESULT_INVALID'); }
    settlement(a, j) { return this.db.prepare('SELECT * FROM ai_settlements WHERE account_id=? AND job_id=?').get(a, j); }
    decisionOf(row) { return { decision: row.decision, reason: row.reason, ...(row.decision === 'commit' ? { resultId: row.result_id, sha256: row.sha256 } : {}) }; }
    observeJob(a, j) {
        this.ids(a, j);
        const n = this.time();
        this.db.prepare("INSERT OR IGNORE INTO ai_settlements VALUES(?,?,?,?,'open','OBSERVED',NULL,NULL,0,NULL)").run(a, j, n, n);
        const row = this.settlement(a, j);
        return { createdAtMs: row.created_at, deadlineAtMs: row.updated_at + exports.AI_SETTLEMENT_GRACE_MS };
    }
    writable(a, j) { const r = this.settlement(a, j); if (r?.decision === 'release' || r?.decision === 'review' || r?.outcome === 'released')
        throw Error('ACCOUNT_RESULT_FAILED'); }
    decide(a, j, decision, reason, result) {
        this.db.prepare('UPDATE ai_settlements SET decision=?,reason=?,result_id=?,sha256=?,applied=0,outcome=NULL,updated_at=? WHERE account_id=? AND job_id=?').run(decision, reason, result?.resultId ?? null, result?.sha256 ?? null, this.time(), a, j);
        return this.decisionOf(this.settlement(a, j));
    }
    decode(a, j, o, r) {
        try {
            const p = r.payload, cipher = (0, crypto_1.createDecipheriv)('aes-256-gcm', this.key, p.subarray(0, 12));
            cipher.setAuthTag(p.subarray(12, 28));
            cipher.setAAD(Buffer.from(JSON.stringify([a, j, o, r.result_id])));
            const text = Buffer.concat([cipher.update(p.subarray(28)), cipher.final()]).toString('utf8');
            if ((0, crypto_1.createHash)('sha256').update(text).digest('hex') !== r.sha256)
                throw Error();
            return { output: JSON.parse(text), resultId: r.result_id, sha256: r.sha256 };
        }
        catch {
            throw Error('ACCOUNT_RESULT_UNAVAILABLE');
        }
    }
    validFinal(o, output) { return output?.status === 'ready' && (o === 'answer_generation' ? (0, contracts_1.validateAnswerGenerationOutput)(output).valid : o === 'practice_analysis' ? (0, contracts_1.validatePracticeAnalysisOutput)(output).valid : false); }
    captureFinalEvidence(a, j, o, allowReview = false) {
        this.observeJob(a, j);
        const prior = this.settlement(a, j);
        if (prior.decision === 'commit' || prior.decision === 'release' || prior.decision === 'review' && !allowReview)
            return this.decisionOf(prior);
        const r = this.row(a, j, o);
        if (!r || r.state !== 'retained')
            return this.decisionOf(prior);
        let result;
        try {
            result = this.decode(a, j, o, r);
        }
        catch {
            return this.decide(a, j, 'review', 'FINAL_RESULT_UNAVAILABLE');
        }
        if (!this.validFinal(o, result.output))
            return this.decide(a, j, 'review', 'FINAL_RESULT_INVALID');
        return this.decide(a, j, 'commit', 'VALIDATED_FINAL', result);
    }
    /** Decision and late-output fence share this DB transaction. Ledger application is replayable. */
    settleDecision(a, j, options = {}) {
        return this.db.transaction(() => {
            this.observeJob(a, j);
            let row = this.settlement(a, j);
            if (row.decision === 'review' && this.time() >= row.updated_at + exports.AI_SETTLEMENT_REVIEW_MS) {
                const reviewedFlow = this.db.prepare('SELECT final_operation FROM ai_flows WHERE account_id=? AND job_id=?').get(a, j);
                if (reviewedFlow) {
                    const evidence = this.captureFinalEvidence(a, j, reviewedFlow.final_operation, true);
                    if (evidence.decision === 'commit')
                        return evidence;
                }
                // This cancels an undeliverable, uncommitted job after the fixed review window.
                // It does not infer provider failure, and never overrides a validated commit intent.
                return this.decide(a, j, 'release', 'REVIEW_EXPIRED_UNDELIVERABLE');
            }
            if (row.decision !== 'open')
                return this.decisionOf(row);
            const flow = this.db.prepare('SELECT final_operation FROM ai_flows WHERE account_id=? AND job_id=?').get(a, j);
            if (flow) {
                const evidence = this.captureFinalEvidence(a, j, flow.final_operation);
                if (evidence.decision !== 'open')
                    return evidence;
            }
            row = this.settlement(a, j);
            if (options.forceRelease) {
                const reason = options.reason ?? 'PROVEN_FAILURE';
                if (!/^[A-Z_]{1,80}$/.test(reason))
                    throw Error('ACCOUNT_RESULT_INVALID');
                return this.decide(a, j, 'release', reason);
            }
            const transcript = this.row(a, j, 'transcription');
            const finalStage = flow ? this.row(a, j, flow.final_operation) : undefined;
            if (flow && (finalStage?.state === 'failed' && !this.expired(a, j, flow.final_operation) || !finalStage && transcript?.state === 'failed' && !this.expired(a, j, 'transcription')))
                return this.decide(a, j, 'release', 'PROVEN_STAGE_FAILURE');
            if (flow && !finalStage && (this.expired(a, j, 'transcription') || transcript?.state === 'retained' && transcript.expires_at <= this.time()))
                return this.decide(a, j, 'release', 'ASR_EXPIRED');
            if (transcript?.state === 'retained' && transcript.expires_at > this.time())
                return this.decisionOf(row);
            if (this.time() < row.updated_at + exports.AI_SETTLEMENT_GRACE_MS)
                return this.decisionOf(row);
            return this.decide(a, j, 'release', flow ? 'GRACE_ENDED_NO_FINAL' : 'ORPHAN_GRACE_ENDED');
        }).immediate();
    }
    /** Explicit operator capability: inspect retained evidence again before choosing a terminal outcome. */
    resolveReview(a, j) {
        return this.db.transaction(() => {
            this.ids(a, j);
            const row = this.settlement(a, j);
            if (!row || row.decision !== 'review')
                throw Error('ACCOUNT_RESULT_REVIEW_REQUIRED');
            const flow = this.db.prepare('SELECT final_operation FROM ai_flows WHERE account_id=? AND job_id=?').get(a, j);
            if (flow) {
                const evidence = this.captureFinalEvidence(a, j, flow.final_operation, true);
                if (evidence.decision === 'commit')
                    return evidence;
            }
            return this.decide(a, j, 'release', 'OPERATOR_NO_VALID_FINAL');
        }).immediate();
    }
    /** Trusted ledger receipt only: synchronize an ALREADY committed charge, never authorize a new one. */
    adoptCommittedReceipt(a, j, resultId, sha256) {
        return this.db.transaction(() => {
            this.ids(a, j);
            if (typeof resultId !== 'string' || !/^res_[a-f0-9]{32}$/.test(resultId) || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256))
                throw Error('ACCOUNT_RESULT_INVALID');
            this.observeJob(a, j);
            const prior = this.settlement(a, j);
            if (prior.decision === 'commit' && (prior.result_id !== resultId || prior.sha256 !== sha256))
                throw Error('ACCOUNT_RESULT_CONFLICT');
            if (prior.decision === 'commit' && prior.applied === 1 && prior.outcome === 'committed')
                return this.decisionOf(prior);
            const decision = this.decide(a, j, 'commit', 'EXISTING_COMMITTED_RECEIPT', { resultId, sha256 });
            this.db.prepare("UPDATE ai_settlements SET applied=1,outcome='committed' WHERE account_id=? AND job_id=?").run(a, j);
            return decision;
        }).immediate();
    }
    markSettlementApplied(a, j, outcome) {
        return this.db.transaction(() => {
            this.ids(a, j);
            if (!['committed', 'released', 'missing'].includes(outcome))
                throw Error('ACCOUNT_RESULT_INVALID');
            const row = this.settlement(a, j);
            if (!row || !['commit', 'release'].includes(row.decision))
                throw Error('ACCOUNT_RESULT_CONFLICT');
            // A refund/revocation can have terminally released the ledger before a valid result intent is applied.
            if (outcome === 'committed' && row.decision !== 'commit')
                throw Error('ACCOUNT_RESULT_CONFLICT');
            if (row.applied && row.outcome !== outcome)
                throw Error('ACCOUNT_RESULT_CONFLICT');
            this.db.prepare('UPDATE ai_settlements SET applied=1,outcome=?,updated_at=? WHERE account_id=? AND job_id=?').run(outcome, this.time(), a, j);
        }).immediate();
    }
    pendingSettlements(limit = 100) {
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000)
            throw Error('ACCOUNT_RESULT_INVALID');
        return this.db.transaction(() => {
            const rows = this.db.prepare("SELECT * FROM ai_settlements WHERE decision IN('commit','release') AND applied=0 ORDER BY updated_at,account_id,job_id LIMIT ?").all(limit);
            let order = Math.max(this.time(), this.db.prepare('SELECT COALESCE(MAX(updated_at),0) n FROM ai_settlements').get().n);
            for (const row of rows)
                this.db.prepare('UPDATE ai_settlements SET updated_at=? WHERE account_id=? AND job_id=?').run(++order, row.account_id, row.job_id);
            return rows.map(r => ({ accountId: r.account_id, jobId: r.job_id, ...this.decisionOf(r) }));
        }).immediate();
    }
    settlementDiagnostics() {
        const n = this.time();
        return this.db.prepare('SELECT * FROM ai_settlements ORDER BY created_at,account_id,job_id').all().map(r => ({ reference: 'ais_' + (0, crypto_1.createHash)('sha256').update(JSON.stringify([r.account_id, r.job_id])).digest('hex'), ageMs: Math.max(0, n - r.created_at), deadlineAtMs: (r.decision === 'open' ? r.updated_at : r.created_at) + exports.AI_SETTLEMENT_GRACE_MS, state: r.decision, reason: r.reason, applied: r.applied === 1, outcome: r.outcome,
            ...(r.decision === 'review' ? { reviewDeadlineAtMs: r.updated_at + exports.AI_SETTLEMENT_REVIEW_MS, overdue: n >= r.updated_at + exports.AI_SETTLEMENT_REVIEW_MS } : {}) }));
    }
    reviewJob(reference) {
        if (!/^ais_[a-f0-9]{64}$/.test(reference))
            return null;
        const rows = this.db.prepare("SELECT account_id,job_id FROM ai_settlements WHERE decision='review'").all();
        const row = rows.find(r => 'ais_' + (0, crypto_1.createHash)('sha256').update(JSON.stringify([r.account_id, r.job_id])).digest('hex') === reference);
        return row ? { accountId: row.account_id, jobId: row.job_id } : null;
    }
    check(a, j, session, final, committed) {
        this.writable(a, j);
        const flow = this.db.prepare('SELECT * FROM ai_flows WHERE account_id=? AND job_id=?').get(a, j);
        if (flow && (flow.final_operation !== final || (!committed && flow.session_id !== session)))
            throw Error('ACCOUNT_RESULT_CONFLICT');
    }
    stage(a, j, o, fingerprint) { this.purgeExpired(); if (this.expired(a, j, o))
        return 'expired'; const r = this.row(a, j, o); if (r && r.fingerprint !== fingerprint)
        throw Error('ACCOUNT_RESULT_CONFLICT'); return r?.state ?? null; }
    /** The durable dispatch marker is written BEFORE provider invocation. A crash leaves pending, never redispatch permission. */
    claim(a, j, session, final, o, fingerprint) {
        return this.db.transaction(() => {
            if (this.row(a, j, o))
                return false;
            if (this.settlement(a, j)?.decision === 'commit')
                throw Error('ACCOUNT_RESULT_CONFLICT');
            this.check(a, j, session, final, false);
            this.observeJob(a, j);
            this.db.prepare('INSERT OR IGNORE INTO ai_flows VALUES(?,?,?,?)').run(a, j, session, final);
            this.db.prepare("INSERT INTO ai_stages VALUES(?,?,?,?,'dispatched',NULL,NULL,NULL,NULL)").run(a, j, o, fingerprint);
            // Every genuinely new stage gets its own full uncertainty grace. Replays do not extend it.
            this.db.prepare("UPDATE ai_settlements SET updated_at=? WHERE account_id=? AND job_id=? AND decision='open'").run(this.time(), a, j);
            return true;
        }).immediate();
    }
    retain(a, j, o, output) {
        const text = JSON.stringify(output);
        if (!text || Buffer.byteLength(text) > 262144)
            throw Error('ACCOUNT_RESULT_INVALID');
        const resultId = 'res_' + (0, crypto_1.randomBytes)(16).toString('hex'), sha256 = (0, crypto_1.createHash)('sha256').update(text).digest('hex');
        const nonce = (0, crypto_1.randomBytes)(12), cipher = (0, crypto_1.createCipheriv)('aes-256-gcm', this.key, nonce);
        cipher.setAAD(Buffer.from(JSON.stringify([a, j, o, resultId])));
        const payload = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]), encrypted = Buffer.concat([nonce, cipher.getAuthTag(), payload]);
        this.db.transaction(() => {
            this.writable(a, j);
            if (this.settlement(a, j)?.decision === 'commit')
                throw Error('ACCOUNT_RESULT_CONFLICT');
            if (this.db.prepare("UPDATE ai_stages SET state='retained',result_id=?,sha256=?,payload=?,expires_at=? WHERE account_id=? AND job_id=? AND operation=? AND state='dispatched'")
                .run(resultId, sha256, encrypted, this.time() + this.retentionMs, a, j, o).changes !== 1)
                throw Error('ACCOUNT_RESULT_CONFLICT');
            const flow = this.db.prepare('SELECT final_operation FROM ai_flows WHERE account_id=? AND job_id=?').get(a, j);
            // Retain remains a generic encrypted store for historical callers. Only validated final output creates a charge intent.
            if (flow.final_operation === o && this.validFinal(o, output))
                this.captureFinalEvidence(a, j, o);
        }).immediate();
        return { resultId, sha256 };
    }
    recover(a, j, o) {
        this.purgeExpired();
        if (this.expired(a, j, o))
            throw Error('ACCOUNT_RESULT_EXPIRED');
        this.writable(a, j);
        const r = this.row(a, j, o);
        if (!r || r.state !== 'retained')
            throw Error('ACCOUNT_RESULT_PENDING');
        if (r.expires_at <= this.now())
            throw Error('ACCOUNT_RESULT_EXPIRED');
        return this.decode(a, j, o, r);
    }
    recoveryStage(a, j, o) {
        this.purgeExpired();
        const flow = this.db.prepare('SELECT final_operation FROM ai_flows WHERE account_id=? AND job_id=?').get(a, j);
        if (flow && flow.final_operation !== 'answer_generation')
            throw Error('ACCOUNT_RESULT_CONFLICT');
        const settled = this.settlement(a, j);
        if (settled?.decision === 'release' || settled?.outcome === 'released')
            return { flow: !!flow, state: 'failed' };
        return { flow: !!flow, state: this.expired(a, j, o) ? 'expired' : settled?.decision === 'review' ? 'failed' : this.row(a, j, o)?.state ?? null };
    }
    /** An authenticated same-owner continuation may hand off an ASR-only flow.
     * Never rebind a dispatched final operation or grant redispatch permission. */
    resumeTranscribed(a, j, session, assertCurrent) {
        this.purgeExpired();
        this.db.transaction(() => {
            assertCurrent();
            this.writable(a, j);
            const final = this.row(a, j, 'answer_generation');
            if (final)
                throw Error('ACCOUNT_RESULT_PENDING');
            this.recover(a, j, 'transcription');
            assertCurrent();
            if (this.db.prepare("UPDATE ai_flows SET session_id=? WHERE account_id=? AND job_id=? AND final_operation='answer_generation'").run(session, a, j).changes !== 1)
                throw Error('ACCOUNT_RESULT_CONFLICT');
            assertCurrent();
        }).immediate();
    }
    /** Terminal validated failure, or proof that safety admission failed before dispatch. No timeout inference. */
    fail(a, j, o) { this.db.prepare("UPDATE ai_stages SET state='failed' WHERE account_id=? AND job_id=? AND operation=? AND state='dispatched'").run(a, j, o); }
    close() { for (const timer of this.timers)
        clearInterval(timer); this.timers.clear(); this.db.close(); this.key.fill(0); }
}
exports.SqliteAccountAiResults = SqliteAccountAiResults;
