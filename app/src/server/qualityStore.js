"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QualityStore = exports.QUALITY_TABLES = void 0;
const crypto_1 = require("crypto");
const qualitySignal_1 = require("../config/qualitySignal");
const closedBeta_1 = require("../config/closedBeta");
const gatewayError_1 = require("../ai/contracts/gatewayError");
exports.QUALITY_TABLES = ['quality_consents', 'quality_cases', 'quality_signals', 'quality_practice_summaries'];
const submittedId = (value) => typeof value === 'string' && /^[A-Za-z0-9_:-]{1,128}$/.test(value);
const iso = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const hash = (value) => (0, crypto_1.createHash)('sha256').update(value).digest('hex');
const hasForbiddenKey = (value) => Boolean(value && typeof value === 'object' && Object.entries(value)
    .some(([key, child]) => /(integrity_token|authorization|credential|api_key|audio_bytes|file_uri|recording_path)/i.test(key) || hasForbiddenKey(child)));
/** Separate, optional improvement dataset. It never stores credentials, Integrity tokens, or audio bytes. */
class QualityStore {
    db;
    now;
    retentionDays;
    constructor(db, now, retentionDays = 180) {
        this.db = db;
        this.now = now;
        this.retentionDays = retentionDays;
        db.exec(`CREATE TABLE IF NOT EXISTS quality_consents(
      participant_id TEXT PRIMARY KEY REFERENCES beta_participation(participant_id) ON DELETE CASCADE,
      text_allowed INTEGER NOT NULL DEFAULT 0 CHECK(text_allowed IN(0,1)),
      audio_allowed INTEGER NOT NULL DEFAULT 0 CHECK(audio_allowed IN(0,1)), updated_at TEXT NOT NULL,
      CHECK(audio_allowed<=text_allowed));
      CREATE TABLE IF NOT EXISTS quality_cases(
        participant_id TEXT NOT NULL, submitted_answer_id TEXT NOT NULL, case_id TEXT NOT NULL UNIQUE,
        payload TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        PRIMARY KEY(participant_id,submitted_answer_id),FOREIGN KEY(participant_id) REFERENCES quality_consents(participant_id) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS quality_signals(
        participant_id TEXT NOT NULL, submitted_answer_id TEXT NOT NULL, helpful INTEGER NOT NULL CHECK(helpful IN(0,1)),
        reason_code TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        PRIMARY KEY(participant_id,submitted_answer_id),
        FOREIGN KEY(participant_id,submitted_answer_id) REFERENCES quality_cases(participant_id,submitted_answer_id) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS quality_practice_summaries(
        participant_id TEXT NOT NULL, submitted_answer_id TEXT NOT NULL, reading_count INTEGER NOT NULL DEFAULT 0,
        speaking_count INTEGER NOT NULL DEFAULT 0, practice_attempt_count INTEGER NOT NULL DEFAULT 0, latest_practice_at TEXT,
        updated_at TEXT NOT NULL, PRIMARY KEY(participant_id,submitted_answer_id),
        FOREIGN KEY(participant_id,submitted_answer_id) REFERENCES quality_cases(participant_id,submitted_answer_id) ON DELETE CASCADE);`);
    }
    participant(tokenId) {
        const row = this.db.prepare(`SELECT p.participant_id FROM beta_participation p
      JOIN beta_tokens t ON t.id=p.token_id
      WHERE p.token_id=? AND p.withdrawn_at IS NULL AND p.terms_version=? AND t.revoked_at IS NULL`)
            .get(tokenId, closedBeta_1.BETA_TERMS_VERSION);
        if (!row)
            throw new gatewayError_1.GatewayError('BETA_CONSENT_REQUIRED');
        return row.participant_id;
    }
    status(tokenId) {
        const participant = this.participant(tokenId);
        const row = this.db.prepare('SELECT text_allowed,audio_allowed,updated_at FROM quality_consents WHERE participant_id=?').get(participant);
        return { text_allowed: Boolean(row?.text_allowed), audio_allowed: Boolean(row?.audio_allowed), updated_at: row?.updated_at ?? null };
    }
    consent(tokenId, textAllowed, audioAllowed) {
        if (typeof textAllowed !== 'boolean' || typeof audioAllowed !== 'boolean' || (audioAllowed && !textAllowed))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        const participant = this.participant(tokenId), now = this.now().toISOString();
        return this.db.transaction(() => {
            this.db.prepare(`INSERT INTO quality_consents VALUES(?,?,?,?) ON CONFLICT(participant_id) DO UPDATE SET
        text_allowed=excluded.text_allowed,audio_allowed=excluded.audio_allowed,updated_at=excluded.updated_at`)
                .run(participant, textAllowed ? 1 : 0, audioAllowed ? 1 : 0, now);
            if (!textAllowed) {
                this.db.prepare('DELETE FROM quality_cases WHERE participant_id=?').run(participant);
                // Legacy evaluation copies are not part of the quality export, but are removed on explicit improvement revocation too.
                this.db.prepare('DELETE FROM beta_evaluation_items WHERE participant_id=?').run(participant);
            }
            return this.status(tokenId);
        }).immediate();
    }
    assertAllowed(tokenId) {
        const participant = this.participant(tokenId), row = this.db.prepare('SELECT text_allowed FROM quality_consents WHERE participant_id=?').get(participant);
        if (row?.text_allowed !== 1)
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        return participant;
    }
    saveCase(tokenId, input) {
        const participant = this.assertAllowed(tokenId);
        if (!input || Object.keys(input).some(k => !['schema_version', 'submitted_answer_id', 'created_at', 'question', 'answer', 'ai_config', 'ai_output', 'operational'].includes(k)) ||
            input.schema_version !== '1.0' || !submittedId(input.submitted_answer_id) || !iso(input.created_at))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        const q = input.question, a = input.answer, c = input.ai_config, o = input.ai_output, op = input.operational;
        if (!q || !a || !c || !o || !op || typeof q.topic_id !== 'string' || typeof q.topic_display_name !== 'string' || typeof q.family_id !== 'string' ||
            typeof q.family_display_name !== 'string' || typeof q.variant_id !== 'string' || typeof q.text !== 'string' || typeof a.transcript !== 'string' ||
            !Number.isSafeInteger(a.recording_duration_ms) || a.recording_duration_ms < 0 || a.original_recording_local !== true ||
            typeof c.feedback_schema_version !== 'string' || typeof o.practice_script !== 'string' || !Array.isArray(o.feedback_cards) || !Array.isArray(o.takeaway_expressions) ||
            op.success_state !== 'success')
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        const serialized = JSON.stringify(input);
        if (Buffer.byteLength(serialized) > 64 * 1024 || hasForbiddenKey(input))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        const now = this.now().toISOString(), caseId = 'qc_' + hash(participant + '\0' + input.submitted_answer_id);
        this.db.prepare(`INSERT INTO quality_cases VALUES(?,?,?,?,?,?) ON CONFLICT(participant_id,submitted_answer_id) DO UPDATE SET
      payload=excluded.payload,updated_at=excluded.updated_at`).run(participant, input.submitted_answer_id, caseId, serialized, input.created_at, now);
        return { status: 'saved', case_id: caseId };
    }
    saveSignal(tokenId, input) {
        const participant = this.assertAllowed(tokenId);
        if (!submittedId(input?.submitted_answer_id) || typeof input.helpful !== 'boolean' ||
            (input.reason_code != null && !Object.hasOwn(qualitySignal_1.QUALITY_SIGNAL_REASONS, input.reason_code)) ||
            (input.helpful && input.reason_code != null))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        if (!this.db.prepare('SELECT 1 FROM quality_cases WHERE participant_id=? AND submitted_answer_id=?').get(participant, input.submitted_answer_id))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        const now = this.now().toISOString();
        this.db.prepare(`INSERT INTO quality_signals VALUES(?,?,?,?,?,?) ON CONFLICT(participant_id,submitted_answer_id) DO UPDATE SET
      helpful=excluded.helpful,reason_code=excluded.reason_code,updated_at=excluded.updated_at`)
            .run(participant, input.submitted_answer_id, input.helpful ? 1 : 0, input.helpful ? null : input.reason_code ?? null, now, now);
        return { status: 'saved' };
    }
    savePractice(tokenId, input) {
        const participant = this.assertAllowed(tokenId);
        if (!submittedId(input?.submitted_answer_id) || ![input.reading_count, input.speaking_count, input.practice_attempt_count].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000) ||
            (input.latest_practice_at != null && !iso(input.latest_practice_at)))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        if (!this.db.prepare('SELECT 1 FROM quality_cases WHERE participant_id=? AND submitted_answer_id=?').get(participant, input.submitted_answer_id))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        this.db.prepare(`INSERT INTO quality_practice_summaries VALUES(?,?,?,?,?,?,?) ON CONFLICT(participant_id,submitted_answer_id) DO UPDATE SET
      reading_count=MAX(reading_count,excluded.reading_count),speaking_count=MAX(speaking_count,excluded.speaking_count),
      practice_attempt_count=MAX(practice_attempt_count,excluded.practice_attempt_count),latest_practice_at=MAX(COALESCE(latest_practice_at,''),COALESCE(excluded.latest_practice_at,'')),updated_at=excluded.updated_at`)
            .run(participant, input.submitted_answer_id, input.reading_count, input.speaking_count, input.practice_attempt_count, input.latest_practice_at ?? null, this.now().toISOString());
        return { status: 'saved' };
    }
    deleteCase(tokenId, submittedAnswerId) {
        const participant = this.participant(tokenId);
        if (!submittedId(submittedAnswerId))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        this.db.prepare('DELETE FROM quality_cases WHERE participant_id=? AND submitted_answer_id=?').run(participant, submittedAnswerId);
        return { status: 'deleted' };
    }
    purge() {
        const cutoff = new Date(this.now().getTime() - this.retentionDays * 86400000).toISOString();
        return this.db.prepare('DELETE FROM quality_cases WHERE created_at<?').run(cutoff).changes;
    }
    export(limit = 1000) {
        this.purge();
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10000)
            throw new Error('Export limit 1–10000');
        const rows = this.db.prepare(`SELECT c.*,s.helpful,s.reason_code,p.reading_count,p.speaking_count,p.practice_attempt_count,p.latest_practice_at
      FROM quality_cases c JOIN quality_consents x ON x.participant_id=c.participant_id AND x.text_allowed=1
      JOIN beta_participation b ON b.participant_id=c.participant_id AND b.withdrawn_at IS NULL AND b.terms_version=?
      JOIN beta_tokens t ON t.id=b.token_id AND t.revoked_at IS NULL
      LEFT JOIN quality_signals s ON s.participant_id=c.participant_id AND s.submitted_answer_id=c.submitted_answer_id
      LEFT JOIN quality_practice_summaries p ON p.participant_id=c.participant_id AND p.submitted_answer_id=c.submitted_answer_id
      ORDER BY c.created_at,c.case_id LIMIT ?`).all(closedBeta_1.BETA_TERMS_VERSION, limit);
        return rows.map(row => ({ case_id: row.case_id, quality_subject_id: 'qs_' + hash(row.participant_id).slice(0, 32), ...JSON.parse(row.payload),
            helpful: row.helpful == null ? null : Boolean(row.helpful), feedback_reason: row.reason_code ?? null,
            reading_count: row.reading_count ?? 0, speaking_count: row.speaking_count ?? 0, practice_attempt_count: row.practice_attempt_count ?? 0,
            latest_practice_at: row.latest_practice_at || null, selected_for_review: null, reviewer_status: null, review_notes: null }));
    }
}
exports.QualityStore = QualityStore;
