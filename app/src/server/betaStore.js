"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BetaStore = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const adaptiveAiLimits_1 = require("./adaptiveAiLimits");
const crypto_1 = require("crypto");
const path_1 = require("path");
const gatewayError_1 = require("../ai/contracts/gatewayError");
const closedBetaStore_1 = require("./closedBetaStore");
const qualityStore_1 = require("./qualityStore");
const tokenPattern = /^jmb_[A-Za-z0-9_-]{43}$/;
const digest = (token) => (0, crypto_1.createHash)('sha256').update(token).digest('hex');
/** Server operations only. Not the Android learning database. One service process. */
class BetaStore {
    now;
    path;
    db;
    participation;
    quality;
    constructor(path, now = () => new Date(), retentionDays = 180) {
        this.now = now;
        if (!path || path === ':memory:')
            throw new Error('Persistent beta store required');
        this.path = (0, path_1.resolve)(path);
        this.db = new better_sqlite3_1.default(this.path);
        const applicationId = this.db.pragma('application_id', { simple: true });
        const tables = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
        if ((applicationId !== 0 && applicationId !== 0x4a4d4247) || tables.some(t => !['beta_tokens', 'usage_windows', 'upstream_attempts', 'beta_activations', 'beta_install_sessions', 'play_integrity_challenges', 'beta_play_install_sessions', 'apple_attest_challenges', 'apple_install_sessions', ...closedBetaStore_1.CLOSED_BETA_TABLES, ...qualityStore_1.QUALITY_TABLES].includes(t.name))) {
            this.db.close();
            throw new Error('Not a beta operational database');
        }
        this.db.pragma('application_id = 1246577223');
        this.db.pragma('journal_mode = WAL');
        this.db.pragma('synchronous = FULL');
        this.db.pragma('foreign_keys = ON');
        this.db.pragma('busy_timeout = 5000');
        this.db.pragma('secure_delete = ON');
        this.db.exec(`CREATE TABLE IF NOT EXISTS beta_tokens (
      id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, label TEXT NOT NULL,
      created_at TEXT NOT NULL, revoked_at TEXT, asr_limit INTEGER, llm_limit INTEGER);
      CREATE TABLE IF NOT EXISTS usage_windows (
        day TEXT NOT NULL, owner TEXT NOT NULL, bucket TEXT NOT NULL, attempts INTEGER NOT NULL,
        PRIMARY KEY(day,owner,bucket));
      CREATE TABLE IF NOT EXISTS upstream_attempts (
        request_id TEXT PRIMARY KEY, token_id TEXT NOT NULL REFERENCES beta_tokens(id),
        operation TEXT NOT NULL, started_at TEXT NOT NULL, outcome TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS beta_activations (
        id TEXT PRIMARY KEY, reference_hash TEXT NOT NULL UNIQUE, label TEXT NOT NULL,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL, redeemed_at TEXT, revoked_at TEXT,
        session_lifetime_ms INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS beta_install_sessions (
        token_id TEXT PRIMARY KEY REFERENCES beta_tokens(id), session_id TEXT NOT NULL UNIQUE,
        activation_id TEXT NOT NULL UNIQUE REFERENCES beta_activations(id), expires_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS play_integrity_challenges (
        id TEXT PRIMARY KEY, nonce_hash TEXT NOT NULL UNIQUE, install_hash TEXT NOT NULL,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL, consumed_at TEXT);
      CREATE TABLE IF NOT EXISTS beta_play_install_sessions (
        install_hash TEXT PRIMARY KEY, token_id TEXT NOT NULL UNIQUE REFERENCES beta_tokens(id),
        session_id TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, verified_at TEXT NOT NULL,
        expires_at TEXT NOT NULL, package_name TEXT NOT NULL, certificate_sha256 TEXT NOT NULL,
        version_code INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS apple_attest_challenges (
        id TEXT PRIMARY KEY, nonce_hash TEXT NOT NULL UNIQUE, install_hash TEXT NOT NULL,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL, consumed_at TEXT);
      CREATE TABLE IF NOT EXISTS apple_install_sessions (
        install_hash TEXT PRIMARY KEY, token_id TEXT NOT NULL UNIQUE REFERENCES beta_tokens(id),
        session_id TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, verified_at TEXT NOT NULL,
        expires_at TEXT NOT NULL, bundle_id TEXT NOT NULL, key_id_hash TEXT NOT NULL,
        environment TEXT NOT NULL);`);
        this.participation = new closedBetaStore_1.ClosedBetaStore(this.db, now, retentionDays);
        this.quality = new qualityStore_1.QualityStore(this.db, now, retentionDays);
    }
    ready() {
        try {
            if (!this.db.open)
                return false;
            for (const table of ['beta_tokens', 'usage_windows', 'upstream_attempts'])
                this.db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get();
            return true;
        }
        catch {
            return false;
        }
    }
    create(label, asrLimit, llmLimit) {
        if (!/^[a-zA-Z0-9 _.-]{1,48}$/.test(label) || label.includes('jmb_'))
            throw new Error('Invalid tester label');
        for (const n of [asrLimit, llmLimit])
            if (n !== undefined && (!Number.isSafeInteger(n) || n <= 0))
                throw new Error('Invalid token limit');
        const token = 'jmb_' + (0, crypto_1.randomBytes)(32).toString('base64url');
        const record = { id: 'bt_' + (0, crypto_1.randomUUID)(), label, created_at: this.now().toISOString(), revoked_at: null, asr_limit: asrLimit ?? null, llm_limit: llmLimit ?? null };
        this.db.prepare('INSERT INTO beta_tokens VALUES (?, ?, ?, ?, ?, ?, ?)').run(record.id, digest(token), label, record.created_at, null, record.asr_limit, record.llm_limit);
        return { token, record };
    }
    rotateCredential(id) {
        const token = 'jmb_' + (0, crypto_1.randomBytes)(32).toString('base64url');
        if (this.db.prepare('UPDATE beta_tokens SET token_hash=? WHERE id=? AND revoked_at IS NULL').run(digest(token), id).changes !== 1)
            throw new gatewayError_1.GatewayError('AUTH_REVOKED');
        return token;
    }
    authenticate(header, allowRevokedStatus = false) {
        if (!header)
            throw new gatewayError_1.GatewayError('AUTH_REQUIRED');
        const match = /^Bearer (\S+)$/.exec(header);
        if (!match || !tokenPattern.test(match[1]))
            throw new gatewayError_1.GatewayError('AUTH_INVALID');
        const row = this.db.prepare('SELECT id,label,created_at,revoked_at,asr_limit,llm_limit FROM beta_tokens WHERE token_hash = ?').get(digest(match[1]));
        if (!row)
            throw new gatewayError_1.GatewayError('AUTH_INVALID');
        if (row.revoked_at && !allowRevokedStatus)
            throw new gatewayError_1.GatewayError('AUTH_REVOKED');
        if (!allowRevokedStatus)
            this.assertSessionActive(row.id);
        return row;
    }
    /** Account exchange requires an actual verified Play or Apple installation, rather
     * than a manual beta/invitation token. Read-only; no operating DB migration. */
    accountInstallProof(header) {
        const token = this.authenticate(header);
        const playRow = this.db.prepare('SELECT session_id,expires_at,package_name FROM beta_play_install_sessions WHERE token_id=?')
            .get(token.id);
        if (playRow && playRow.package_name === 'com.justspeak.app') {
            const expiresAtMs = Date.parse(playRow.expires_at);
            if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= this.now().getTime())
                throw new gatewayError_1.GatewayError('AUTH_EXPIRED');
            return Object.freeze({ tokenId: token.id, sessionId: playRow.session_id, expiresAtMs });
        }
        const appleRow = this.db.prepare('SELECT session_id,expires_at,bundle_id FROM apple_install_sessions WHERE token_id=?')
            .get(token.id);
        if (!appleRow || appleRow.bundle_id !== 'com.maeilopic.app')
            throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
        const expiresAtMs = Date.parse(appleRow.expires_at);
        if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= this.now().getTime())
            throw new gatewayError_1.GatewayError('AUTH_EXPIRED');
        return Object.freeze({ tokenId: token.id, sessionId: appleRow.session_id, expiresAtMs });
    }
    assertSessionActive(id) {
        const session = this.db.prepare('SELECT expires_at FROM beta_install_sessions WHERE token_id=?').get(id);
        if (session && session.expires_at <= this.now().toISOString())
            throw new gatewayError_1.GatewayError('AUTH_EXPIRED');
        const playSession = this.db.prepare('SELECT expires_at FROM beta_play_install_sessions WHERE token_id=?').get(id);
        if (playSession && playSession.expires_at <= this.now().toISOString())
            throw new gatewayError_1.GatewayError('AUTH_EXPIRED');
        const appleSession = this.db.prepare('SELECT expires_at FROM apple_install_sessions WHERE token_id=?').get(id);
        if (appleSession && appleSession.expires_at <= this.now().toISOString())
            throw new gatewayError_1.GatewayError('AUTH_EXPIRED');
    }
    /** Local operator only. The invitation is a short-lived capability, stored as a hash. */
    createActivation(label, lifetimeMs = 15 * 60_000, sessionLifetimeMs = 30 * 86400_000) {
        if (!/^[a-zA-Z0-9 _.-]{1,48}$/.test(label) || /jm[ab]_/.test(label))
            throw new Error('Invalid tester label');
        if (!Number.isSafeInteger(lifetimeMs) || lifetimeMs <= 0 || lifetimeMs > 86400_000 || !Number.isSafeInteger(sessionLifetimeMs) || sessionLifetimeMs <= 0 || sessionLifetimeMs > 30 * 86400_000)
            throw new Error('Invalid activation lifetime');
        const reference = 'jma_' + (0, crypto_1.randomBytes)(32).toString('base64url'), id = 'ba_' + (0, crypto_1.randomUUID)();
        const created = this.now(), expiresAt = new Date(created.getTime() + lifetimeMs).toISOString();
        this.db.prepare('INSERT INTO beta_activations VALUES (?,?,?,?,?,NULL,NULL,?)').run(id, digest(reference), label, created.toISOString(), expiresAt, sessionLifetimeMs);
        return { id, reference, expiresAt };
    }
    revokeActivation(id) {
        return this.db.prepare('UPDATE beta_activations SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').run(this.now().toISOString(), id).changes > 0;
    }
    redeemActivation(reference, termsVersion, accepted) {
        if (typeof reference !== 'string' || !/^jma_[A-Za-z0-9_-]{43}$/.test(reference))
            throw new gatewayError_1.GatewayError('ACTIVATION_INVALID');
        return this.db.transaction(() => {
            const row = this.db.prepare('SELECT * FROM beta_activations WHERE reference_hash=?').get(digest(reference));
            const now = this.now();
            if (!row || row.revoked_at || row.redeemed_at || row.expires_at <= now.toISOString())
                throw new gatewayError_1.GatewayError('ACTIVATION_INVALID');
            const issued = this.create(row.label), session_id = 'install_' + (0, crypto_1.randomUUID)();
            const expires_at = new Date(now.getTime() + row.session_lifetime_ms).toISOString();
            this.db.prepare('INSERT INTO beta_install_sessions VALUES (?,?,?,?)').run(issued.record.id, session_id, row.id, expires_at);
            this.db.prepare('UPDATE beta_activations SET redeemed_at=? WHERE id=?').run(now.toISOString(), row.id);
            this.participation.accept(issued.record.id, termsVersion, accepted);
            return { credential: issued.token, session_id, expires_at };
        }).immediate();
    }
    createPlayChallenge(installId, lifetimeMs = 5 * 60_000) {
        if (!/^jmi_[A-Za-z0-9_-]{43}$/.test(installId) || !Number.isSafeInteger(lifetimeMs) || lifetimeMs < 30_000 || lifetimeMs > 10 * 60_000)
            throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
        const now = this.now(), id = 'pic_' + (0, crypto_1.randomUUID)(), nonce = (0, crypto_1.randomBytes)(32).toString('base64url'), expiresAt = new Date(now.getTime() + lifetimeMs).toISOString();
        this.db.prepare('INSERT INTO play_integrity_challenges VALUES (?,?,?,?,?,NULL)').run(id, digest(nonce), digest(installId), now.toISOString(), expiresAt);
        this.db.prepare('DELETE FROM play_integrity_challenges WHERE expires_at<?').run(new Date(now.getTime() - 86400_000).toISOString());
        return { challenge_id: id, nonce, expires_at: expiresAt };
    }
    diagnosePlayChallenge(challengeId, installId, nonce) {
        if (!/^pic_[a-f0-9-]{36}$/.test(challengeId) || !/^jmi_[A-Za-z0-9_-]{43}$/.test(installId) || !/^[A-Za-z0-9_-]{43}$/.test(nonce))
            return { valid: false, code: 'CHALLENGE_FORMAT_INVALID', nonceMatch: false, bindingMatch: false };
        const row = this.db.prepare('SELECT expires_at,consumed_at,nonce_hash,install_hash FROM play_integrity_challenges WHERE id=?').get(challengeId);
        if (!row)
            return { valid: false, code: 'CHALLENGE_NOT_FOUND', nonceMatch: false, bindingMatch: false };
        const nonceMatch = row.nonce_hash === digest(nonce), bindingMatch = row.install_hash === digest(installId);
        if (row.consumed_at)
            return { valid: false, code: 'CHALLENGE_REPLAYED', nonceMatch, bindingMatch };
        if (row.expires_at <= this.now().toISOString())
            return { valid: false, code: 'CHALLENGE_EXPIRED', nonceMatch, bindingMatch };
        if (!nonceMatch)
            return { valid: false, code: 'NONCE_MISMATCH', nonceMatch, bindingMatch };
        if (!bindingMatch)
            return { valid: false, code: 'INSTALL_BINDING_MISMATCH', nonceMatch, bindingMatch };
        return { valid: true, code: 'CHALLENGE_VALID', nonceMatch, bindingMatch };
    }
    assertPlayChallenge(challengeId, installId, nonce) {
        if (!this.diagnosePlayChallenge(challengeId, installId, nonce).valid)
            throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
    }
    completePlayBootstrap(input) {
        return this.db.transaction(() => {
            this.assertPlayChallenge(input.challengeId, input.installId, input.nonce);
            const now = this.now(), nowIso = now.toISOString(), installHash = digest(input.installId);
            if (this.db.prepare('UPDATE play_integrity_challenges SET consumed_at=? WHERE id=? AND consumed_at IS NULL').run(nowIso, input.challengeId).changes !== 1)
                throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
            const existing = this.db.prepare(`SELECT s.*,t.revoked_at FROM beta_play_install_sessions s JOIN beta_tokens t ON t.id=s.token_id WHERE s.install_hash=?`).get(installHash);
            const lifetime = input.sessionLifetimeMs ?? 30 * 86400_000, expiresAt = new Date(now.getTime() + lifetime).toISOString();
            if (existing?.revoked_at)
                throw new gatewayError_1.GatewayError('AUTH_REVOKED');
            if (existing) {
                const credential = this.rotateCredential(existing.token_id);
                this.db.prepare('UPDATE beta_play_install_sessions SET verified_at=?,expires_at=?,package_name=?,certificate_sha256=?,version_code=? WHERE install_hash=?')
                    .run(nowIso, expiresAt, input.packageName, input.certificateSha256, input.versionCode, installHash);
                return { credential, session_id: existing.session_id, expires_at: expiresAt };
            }
            const issued = this.create('play-install-' + (0, crypto_1.randomBytes)(6).toString('hex')), sessionId = 'install_' + (0, crypto_1.randomUUID)();
            this.db.prepare('INSERT INTO beta_play_install_sessions VALUES (?,?,?,?,?,?,?,?,?)').run(installHash, issued.record.id, sessionId, nowIso, nowIso, expiresAt, input.packageName, input.certificateSha256, input.versionCode);
            return { credential: issued.token, session_id: sessionId, expires_at: expiresAt };
        }).immediate();
    }
    createAppleChallenge(installId, lifetimeMs = 5 * 60_000) {
        if (!/^jmi_[A-Za-z0-9_-]{43}$/.test(installId) || !Number.isSafeInteger(lifetimeMs) || lifetimeMs < 30_000 || lifetimeMs > 10 * 60_000)
            throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
        const now = this.now(), id = 'aac_' + (0, crypto_1.randomUUID)(), nonce = (0, crypto_1.randomBytes)(32).toString('base64url'), expiresAt = new Date(now.getTime() + lifetimeMs).toISOString();
        this.db.prepare('INSERT INTO apple_attest_challenges VALUES (?,?,?,?,?,NULL)').run(id, digest(nonce), digest(installId), now.toISOString(), expiresAt);
        this.db.prepare('DELETE FROM apple_attest_challenges WHERE expires_at<?').run(new Date(now.getTime() - 86400_000).toISOString());
        return { challenge_id: id, nonce, expires_at: expiresAt };
    }
    diagnoseAppleChallenge(challengeId, installId, nonce) {
        if (!/^aac_[a-f0-9-]{36}$/.test(challengeId) || !/^jmi_[A-Za-z0-9_-]{43}$/.test(installId) || !/^[A-Za-z0-9_-]{43}$/.test(nonce))
            return { valid: false, code: 'CHALLENGE_FORMAT_INVALID', nonceMatch: false, bindingMatch: false };
        const row = this.db.prepare('SELECT expires_at,consumed_at,nonce_hash,install_hash FROM apple_attest_challenges WHERE id=?').get(challengeId);
        if (!row)
            return { valid: false, code: 'CHALLENGE_NOT_FOUND', nonceMatch: false, bindingMatch: false };
        const nonceMatch = row.nonce_hash === digest(nonce), bindingMatch = row.install_hash === digest(installId);
        if (row.consumed_at)
            return { valid: false, code: 'CHALLENGE_REPLAYED', nonceMatch, bindingMatch };
        if (row.expires_at <= this.now().toISOString())
            return { valid: false, code: 'CHALLENGE_EXPIRED', nonceMatch, bindingMatch };
        if (!nonceMatch)
            return { valid: false, code: 'NONCE_MISMATCH', nonceMatch, bindingMatch };
        if (!bindingMatch)
            return { valid: false, code: 'INSTALL_BINDING_MISMATCH', nonceMatch, bindingMatch };
        return { valid: true, code: 'CHALLENGE_VALID', nonceMatch, bindingMatch };
    }
    completeAppleBootstrap(input) {
        return this.db.transaction(() => {
            if (!this.diagnoseAppleChallenge(input.challengeId, input.installId, input.nonce).valid)
                throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
            const now = this.now(), nowIso = now.toISOString(), installHash = digest(input.installId), keyIdHash = digest(input.keyId);
            if (this.db.prepare('UPDATE apple_attest_challenges SET consumed_at=? WHERE id=? AND consumed_at IS NULL').run(nowIso, input.challengeId).changes !== 1)
                throw new gatewayError_1.GatewayError('PLAY_VERIFICATION_FAILED');
            const existing = this.db.prepare(`SELECT s.*,t.revoked_at FROM apple_install_sessions s JOIN beta_tokens t ON t.id=s.token_id WHERE s.install_hash=?`).get(installHash);
            const lifetime = input.sessionLifetimeMs ?? 30 * 86400_000, expiresAt = new Date(now.getTime() + lifetime).toISOString();
            if (existing?.revoked_at)
                throw new gatewayError_1.GatewayError('AUTH_REVOKED');
            if (existing) {
                const credential = this.rotateCredential(existing.token_id);
                this.db.prepare('UPDATE apple_install_sessions SET verified_at=?,expires_at=?,bundle_id=?,key_id_hash=?,environment=? WHERE install_hash=?')
                    .run(nowIso, expiresAt, input.bundleId, keyIdHash, input.environment, installHash);
                return { credential, session_id: existing.session_id, expires_at: expiresAt };
            }
            const issued = this.create('apple-install-' + (0, crypto_1.randomBytes)(6).toString('hex')), sessionId = 'install_' + (0, crypto_1.randomUUID)();
            this.db.prepare('INSERT INTO apple_install_sessions VALUES (?,?,?,?,?,?,?,?,?)').run(installHash, issued.record.id, sessionId, nowIso, nowIso, expiresAt, input.bundleId, keyIdHash, input.environment);
            return { credential: issued.token, session_id: sessionId, expires_at: expiresAt };
        }).immediate();
    }
    revoke(id) {
        return this.db.prepare('UPDATE beta_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?').run(this.now().toISOString(), id).changes > 0;
    }
    list() {
        return this.db.prepare('SELECT id,label,created_at,revoked_at,asr_limit,llm_limit FROM beta_tokens ORDER BY created_at,id').all()
            .map(row => ({ ...row, usage: this.usage(row.id), participation: this.participation.status(row.id),
            activation_status: this.db.prepare('SELECT 1 FROM beta_install_sessions WHERE token_id=?').get(row.id) ? 'activated' : 'manual' }));
    }
    count(owner, bucket, day = this.now().toISOString().slice(0, 10)) {
        return this.db.prepare('SELECT attempts FROM usage_windows WHERE day=? AND owner=? AND bucket=?').get(day, owner, bucket)?.attempts ?? 0;
    }
    usage(id) { return { asr: this.count(id, 'asr'), llm: this.count(id, 'llm') }; }
    globalUsage() { return this.count('global', 'all'); }
    freeDailyUsage() { return this.count('adaptive:free', 'all'); }
    /** Commit synchronously immediately before dispatch. No await between admission and increment. */
    reserve(id, operation, requestId, config) {
        this.reserveWithParticipation(id, operation, requestId, config, () => this.participation.assertActive(id));
    }
    reserveAccount(id, operation, requestId, config, assertAccountParticipation, budget) {
        this.reserveWithParticipation(id, operation, requestId, config, assertAccountParticipation, budget);
    }
    reserveWithParticipation(id, operation, requestId, config, assertParticipation, budget) {
        this.db.transaction(() => {
            const startedAt = this.now().toISOString(), day = startedAt.slice(0, 10);
            const token = this.db.prepare('SELECT * FROM beta_tokens WHERE id = ?').get(id);
            if (!token)
                throw new gatewayError_1.GatewayError('AUTH_INVALID');
            if (token.revoked_at)
                throw new gatewayError_1.GatewayError('AUTH_REVOKED');
            this.assertSessionActive(id);
            assertParticipation();
            const bucket = operation === 'transcription' ? 'asr' : 'llm';
            const limit = bucket === 'asr' ? Math.min(config.perTokenDailyAsr, token.asr_limit ?? config.perTokenDailyAsr)
                : Math.min(config.perTokenDailyLlm, token.llm_limit ?? config.perTokenDailyLlm);
            if (this.count(id, bucket, day) >= limit || !budget && this.count('global', 'all', day) >= config.globalDailyAttempts)
                throw new gatewayError_1.GatewayError('DAILY_QUOTA_EXCEEDED');
            if (budget) {
                // Recompute fixed policy fields instead of trusting a caller-supplied ceiling.
                const expected = (0, adaptiveAiLimits_1.accountAttemptBudget)(budget, budget.activePaidAccounts);
                if (Object.keys(expected).some(k => expected[k] !== budget[k]))
                    throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
                const owner = 'account:' + digest(budget.accountId), stageOwner = owner + ':' + budget.plan;
                const minute = 'minute:' + Math.floor(Date.parse(startedAt) / 60000), pool = 'adaptive:' + budget.plan;
                if (this.count(stageOwner, bucket, day) >= budget.accountDailyStageAttempts)
                    throw new gatewayError_1.GatewayError('DAILY_QUOTA_EXCEEDED');
                if (this.count(owner, minute, day) >= budget.accountRequestsPerMinute)
                    throw new gatewayError_1.GatewayError('RATE_LIMITED');
                // UTC-day high-water prevents one expiration/refund from removing capacity
                // already consumed by its owner and blocking other paying subscribers.
                this.db.prepare(`INSERT INTO usage_windows VALUES (?,?,'ceiling',?) ON CONFLICT(day,owner,bucket)
          DO UPDATE SET attempts=MAX(attempts,excluded.attempts)`).run(day, 'adaptive:paid', budget.paidDailyAttempts);
                const poolLimit = budget.plan === 'paid' ? this.count('adaptive:paid', 'ceiling', day) : budget.freeDailyAttempts;
                if (this.count(pool, 'all', day) >= poolLimit)
                    throw new gatewayError_1.GatewayError('DAILY_QUOTA_EXCEEDED');
                const add = this.db.prepare('INSERT INTO usage_windows VALUES (?,?,?,1) ON CONFLICT(day,owner,bucket) DO UPDATE SET attempts=attempts+1');
                add.run(day, stageOwner, bucket);
                add.run(day, owner, minute);
                add.run(day, pool, 'all');
            }
            const increment = this.db.prepare('INSERT INTO usage_windows VALUES (?,?,?,1) ON CONFLICT(day,owner,bucket) DO UPDATE SET attempts=attempts+1');
            increment.run(day, id, bucket);
            increment.run(day, 'global', 'all');
            this.db.prepare('INSERT INTO upstream_attempts VALUES (?,?,?,?,?)').run(requestId, id, operation, startedAt, 'dispatch_started');
        }).immediate();
    }
    finish(requestId, outcome) {
        this.db.prepare('UPDATE upstream_attempts SET outcome=? WHERE request_id=?').run(outcome, requestId);
    }
    close() { this.db.close(); }
}
exports.BetaStore = BetaStore;
