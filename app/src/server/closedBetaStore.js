"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClosedBetaStore = exports.CLOSED_BETA_TABLES = void 0;
const crypto_1 = require("crypto");
const closedBeta_1 = require("../config/closedBeta");
const contracts_1 = require("../ai/contracts");
const gatewayError_1 = require("../ai/contracts/gatewayError");
exports.CLOSED_BETA_TABLES = ['beta_schema_migrations', 'beta_participation', 'beta_feedback_receipts', 'beta_prepared_feedback', 'beta_evaluation_items'];
const hash = (value) => (0, crypto_1.createHash)('sha256').update(JSON.stringify(value)).digest('hex');
/** Shares the existing operational SQLite connection; never opens the local learning DB. */
class ClosedBetaStore {
    db;
    now;
    retentionDays;
    constructor(db, now, retentionDays = 180) {
        this.db = db;
        this.now = now;
        this.retentionDays = retentionDays;
        if (!Number.isSafeInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650)
            throw new Error('Invalid beta evaluation retention');
        db.transaction(() => {
            db.exec(`CREATE TABLE IF NOT EXISTS beta_schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS beta_participation(
          token_id TEXT PRIMARY KEY REFERENCES beta_tokens(id), participant_id TEXT NOT NULL UNIQUE,
          terms_version TEXT NOT NULL, accepted_at TEXT NOT NULL, withdrawn_at TEXT,
          quota_limit INTEGER NOT NULL CHECK(quota_limit>0));
        CREATE TABLE IF NOT EXISTS beta_feedback_receipts(
          token_id TEXT NOT NULL REFERENCES beta_tokens(id), submission_id TEXT NOT NULL,
          evaluation_id TEXT NOT NULL UNIQUE, completed_at TEXT NOT NULL,
          PRIMARY KEY(token_id,submission_id));
        CREATE TABLE IF NOT EXISTS beta_prepared_feedback(
          token_id TEXT NOT NULL REFERENCES beta_tokens(id), submission_id TEXT NOT NULL,
          fingerprint TEXT NOT NULL, evaluation_id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL,
          prepared_at TEXT NOT NULL, PRIMARY KEY(token_id,submission_id));
        CREATE TABLE IF NOT EXISTS beta_evaluation_items(
          id TEXT PRIMARY KEY, participant_id TEXT NOT NULL, submission_id TEXT NOT NULL,
          payload TEXT NOT NULL, generated_at TEXT NOT NULL, helpful INTEGER,
          negative_reason TEXT, voted_at TEXT, reading_count INTEGER NOT NULL DEFAULT 0,
          speaking_count INTEGER NOT NULL DEFAULT 0, last_practiced_at TEXT,
          UNIQUE(participant_id,submission_id));`);
            db.prepare('INSERT OR IGNORE INTO beta_schema_migrations VALUES(1,?)').run(now().toISOString());
        }).immediate();
    }
    status(tokenId) {
        const row = this.db.prepare('SELECT * FROM beta_participation WHERE token_id=?').get(tokenId);
        const used = this.db.prepare('SELECT COUNT(*) n FROM beta_feedback_receipts WHERE token_id=?').get(tokenId).n;
        return { status: row?.withdrawn_at ? 'withdrawn' : row?.terms_version === closedBeta_1.BETA_TERMS_VERSION ? 'active' : 'consent_required',
            terms_version: row?.terms_version ?? null, current_terms_version: closedBeta_1.BETA_TERMS_VERSION,
            accepted_at: row?.accepted_at ?? null, withdrawn_at: row?.withdrawn_at ?? null,
            quota_limit: row?.quota_limit ?? closedBeta_1.BETA_FEEDBACK_LIMIT, used, remaining: Math.max(0, (row?.quota_limit ?? closedBeta_1.BETA_FEEDBACK_LIMIT) - used) };
    }
    accept(tokenId, version, accepted) {
        if (version !== closedBeta_1.BETA_TERMS_VERSION || accepted !== true)
            throw new gatewayError_1.GatewayError('BETA_CONSENT_REQUIRED');
        if (this.status(tokenId).status === 'withdrawn')
            throw new gatewayError_1.GatewayError('AUTH_REVOKED');
        this.db.prepare(`INSERT INTO beta_participation VALUES(?,?,?,?,NULL,?) ON CONFLICT(token_id)
      DO UPDATE SET terms_version=excluded.terms_version,accepted_at=excluded.accepted_at`).run(tokenId, 'bp_' + (0, crypto_1.randomUUID)(), version, this.now().toISOString(), closedBeta_1.BETA_FEEDBACK_LIMIT);
        return this.status(tokenId);
    }
    assertActive(tokenId) {
        const status = this.status(tokenId);
        if (status.status === 'withdrawn')
            throw new gatewayError_1.GatewayError('AUTH_REVOKED');
        if (status.status !== 'active')
            throw new gatewayError_1.GatewayError('BETA_CONSENT_REQUIRED');
        return status;
    }
    assertAllowance(tokenId, submissionId) {
        const status = this.assertActive(tokenId);
        if (submissionId && (this.db.prepare('SELECT 1 FROM beta_prepared_feedback WHERE token_id=? AND submission_id=?').get(tokenId, submissionId) ||
            this.db.prepare('SELECT 1 FROM beta_feedback_receipts WHERE token_id=? AND submission_id=?').get(tokenId, submissionId)))
            return;
        const pending = this.db.prepare(`SELECT COUNT(*) n FROM beta_prepared_feedback p WHERE token_id=? AND NOT EXISTS
      (SELECT 1 FROM beta_feedback_receipts r WHERE r.token_id=p.token_id AND r.submission_id=p.submission_id)`).get(tokenId).n;
        if (status.remaining <= 0)
            throw new gatewayError_1.GatewayError('BETA_QUOTA_EXHAUSTED');
        if (pending >= status.remaining)
            throw new gatewayError_1.GatewayError('BETA_COMPLETION_PENDING');
    }
    identity(request) {
        const goal = request.practiceGoal ? { version: request.practiceGoal.version, classId: request.practiceGoal.classId, seconds: request.practiceGoal.seconds, sentences: request.practiceGoal.sentences } : null;
        return { topic: request.topicId, family: request.questionFamilyId, variant: request.variantId, question: request.promptEn,
            transcript: request.originalStoryText, style: request.requestedStyle, ...(goal ? { practice_goal: goal } : {}),
            ...(request.includeAssessment === true ? { include_assessment: true } : {}) };
    }
    cachedTranscript(tokenId, submissionId) {
        if (!submissionId)
            return;
        this.assertActive(tokenId);
        const prepared = this.db.prepare('SELECT payload FROM beta_prepared_feedback WHERE token_id=? AND submission_id=?').get(tokenId, submissionId);
        if (prepared) {
            const payload = JSON.parse(prepared.payload);
            if (!payload.transcript)
                throw new gatewayError_1.GatewayError('BETA_RESULT_EXPIRED');
            return payload.transcript;
        }
        const receipt = this.db.prepare('SELECT evaluation_id FROM beta_feedback_receipts WHERE token_id=? AND submission_id=?').get(tokenId, submissionId);
        if (!receipt)
            return;
        const item = this.db.prepare('SELECT payload FROM beta_evaluation_items WHERE id=?').get(receipt.evaluation_id);
        if (!item)
            throw new gatewayError_1.GatewayError('BETA_RESULT_EXPIRED');
        return JSON.parse(item.payload).transcript;
    }
    cached(tokenId, request) {
        this.assertActive(tokenId);
        const row = this.db.prepare('SELECT * FROM beta_prepared_feedback WHERE token_id=? AND submission_id=?').get(tokenId, request.submissionId);
        if (!row) {
            const receipt = this.db.prepare('SELECT evaluation_id FROM beta_feedback_receipts WHERE token_id=? AND submission_id=?').get(tokenId, request.submissionId);
            if (!receipt)
                return;
            const item = this.db.prepare('SELECT payload FROM beta_evaluation_items WHERE id=?').get(receipt.evaluation_id);
            if (!item)
                throw new gatewayError_1.GatewayError('BETA_RESULT_EXPIRED');
            const payload = JSON.parse(item.payload), { output, metadata, ...identity } = payload;
            if (hash(identity) !== hash(this.identity(request)))
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            return { ...output, beta_evaluation: { id: receipt.evaluation_id, submission_id: request.submissionId, quality_metadata: {
                        prompt_hash: metadata.prompt_hash, prompt_version: metadata.prompt_revision, generation_latency_ms: metadata.latency_ms,
                        ...(metadata.input_tokens === undefined ? {} : { input_tokens: metadata.input_tokens }),
                        ...(metadata.output_tokens === undefined ? {} : { output_tokens: metadata.output_tokens }),
                    } } };
        }
        if (row.fingerprint !== hash(this.identity(request)))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        const output = JSON.parse(row.payload).output;
        if (!output)
            throw new gatewayError_1.GatewayError('BETA_RESULT_EXPIRED');
        return output;
    }
    prepare(tokenId, request, output, metadata) {
        return this.db.transaction(() => {
            const cached = this.cached(tokenId, request);
            if (cached)
                return cached;
            this.assertAllowance(tokenId);
            if (output.schema_version !== '1.1' || !(0, contracts_1.validateAnswerGenerationOutput)(output, request).valid)
                throw new gatewayError_1.GatewayError('INVALID_UPSTREAM_OUTPUT');
            const id = 'eval_' + (0, crypto_1.randomUUID)();
            // Explicit projection: no request headers, audio URI, token, or arbitrary provider fields.
            const cleanAssessment = output.assessment ? {
                estimatedGrade: output.assessment.estimatedGrade,
                gradeSummary: output.assessment.gradeSummary,
                nextGradeTarget: output.assessment.nextGradeTarget,
                nextStepAction: output.assessment.nextStepAction,
                isMixedKorean: output.assessment.isMixedKorean,
                metrics: {
                    volumeDetail: { score: output.assessment.metrics.volumeDetail.score, comment: output.assessment.metrics.volumeDetail.comment },
                    fluency: { score: output.assessment.metrics.fluency.score, comment: output.assessment.metrics.fluency.comment },
                    accuracy: { score: output.assessment.metrics.accuracy.score, comment: output.assessment.metrics.accuracy.comment },
                    taskCompletion: { score: output.assessment.metrics.taskCompletion.score, comment: output.assessment.metrics.taskCompletion.comment },
                },
            } : undefined;
            const clean = { schema_version: '1.1', status: 'ready', answer: output.answer,
                feedback_cards: output.feedback_cards.map(card => card.type === 'corrections'
                    ? { type: card.type, title_ko: card.title_ko, corrections: card.corrections.map(c => ({ original: c.original, improved: c.improved, reason_ko: c.reason_ko })) }
                    : { type: card.type, title_ko: card.title_ko, message_ko: card.message_ko }), question_alignment: output.question_alignment,
                expressions: output.expressions.map(e => ({ english_expression: e.english_expression, meaning_ko: e.meaning_ko, usage_example: e.usage_example, source_type: e.source_type })),
                ...(cleanAssessment ? { assessment: cleanAssessment } : {}),
                provider_metadata: { provider: metadata.provider, model: metadata.model, style: request.requestedStyle } };
            const clientOutput = { ...clean, beta_evaluation: { id, submission_id: request.submissionId, quality_metadata: {
                        prompt_hash: metadata.prompt_hash, prompt_version: metadata.prompt_revision, generation_latency_ms: metadata.latency_ms,
                        ...(metadata.input_tokens === undefined ? {} : { input_tokens: metadata.input_tokens }),
                        ...(metadata.output_tokens === undefined ? {} : { output_tokens: metadata.output_tokens }),
                    } } };
            const payload = { ...this.identity(request), output: clientOutput, metadata };
            this.db.prepare('INSERT INTO beta_prepared_feedback VALUES(?,?,?,?,?,?)').run(tokenId, request.submissionId, hash(this.identity(request)), id, JSON.stringify(payload), this.now().toISOString());
            return clientOutput;
        }).immediate();
    }
    /** Client acknowledges only after its local transaction commits. Unique receipt is quota authority. */
    complete(tokenId, id, submissionId) {
        return this.db.transaction(() => {
            this.assertActive(tokenId);
            const prior = this.db.prepare('SELECT evaluation_id FROM beta_feedback_receipts WHERE token_id=? AND submission_id=?').get(tokenId, submissionId);
            if (prior) {
                if (prior.evaluation_id !== id)
                    throw new gatewayError_1.GatewayError('INVALID_REQUEST');
                return this.status(tokenId);
            }
            const row = this.db.prepare('SELECT * FROM beta_prepared_feedback WHERE token_id=? AND submission_id=? AND evaluation_id=?').get(tokenId, submissionId, id);
            if (!row)
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            if (this.status(tokenId).remaining === 0)
                throw new gatewayError_1.GatewayError('BETA_QUOTA_EXHAUSTED');
            const participant = this.db.prepare('SELECT participant_id FROM beta_participation WHERE token_id=?').get(tokenId);
            this.db.prepare('INSERT INTO beta_feedback_receipts VALUES(?,?,?,?)').run(tokenId, submissionId, id, this.now().toISOString());
            const payload = JSON.parse(row.payload);
            const qualityAllowed = this.db.prepare('SELECT text_allowed FROM quality_consents WHERE participant_id=?').get(participant.participant_id)?.text_allowed === 1;
            // The receipt remains operational quota/idempotency data. A reviewable content copy requires separate opt-in.
            if (payload.output && qualityAllowed) {
                delete payload.output.beta_evaluation;
                this.db.prepare('INSERT INTO beta_evaluation_items(id,participant_id,submission_id,payload,generated_at) VALUES(?,?,?,?,?)').run(id, participant.participant_id, submissionId, JSON.stringify(payload), row.prepared_at);
            }
            this.db.prepare('DELETE FROM beta_prepared_feedback WHERE token_id=? AND submission_id=?').run(tokenId, submissionId);
            return this.status(tokenId);
        }).immediate();
    }
    owned(tokenId, id, submissionId) {
        this.assertActive(tokenId);
        const row = this.db.prepare(`SELECT e.* FROM beta_evaluation_items e JOIN beta_participation p ON p.participant_id=e.participant_id
      WHERE p.token_id=? AND e.id=? AND e.submission_id=?`).get(tokenId, id, submissionId);
        if (!row)
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        return row;
    }
    signal(tokenId, input) {
        this.purge();
        const row = this.owned(tokenId, input.id, input.submission_id);
        if (input.kind === 'vote') {
            if (typeof input.helpful !== 'boolean' || (input.reason != null && !Object.hasOwn(closedBeta_1.NEGATIVE_REASONS, input.reason)))
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            this.db.prepare('UPDATE beta_evaluation_items SET helpful=?,negative_reason=?,voted_at=? WHERE id=?').run(input.helpful ? 1 : 0, input.helpful ? null : input.reason ?? null, this.now().toISOString(), row.id);
        }
        else if (input.kind === 'practice') {
            if (![input.reading_count, input.speaking_count].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000) || !Number.isFinite(Date.parse(input.last_practiced_at)) || Date.parse(input.last_practiced_at) > this.now().getTime() + 300000)
                throw new gatewayError_1.GatewayError('INVALID_REQUEST');
            this.db.prepare(`UPDATE beta_evaluation_items SET reading_count=MAX(reading_count,?),speaking_count=MAX(speaking_count,?),
        last_practiced_at=MAX(COALESCE(last_practiced_at,''),?) WHERE id=?`).run(input.reading_count, input.speaking_count, input.last_practiced_at, row.id);
        }
        else
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
    }
    vote(tokenId, id, submissionId) {
        const row = this.owned(tokenId, id, submissionId);
        return { helpful: row.helpful === null ? null : Boolean(row.helpful), reason: row.negative_reason };
    }
    withdraw(tokenId) {
        return this.db.transaction(() => {
            const p = this.db.prepare('SELECT participant_id FROM beta_participation WHERE token_id=?').get(tokenId);
            this.db.prepare('UPDATE beta_participation SET withdrawn_at=COALESCE(withdrawn_at,?) WHERE token_id=?').run(this.now().toISOString(), tokenId);
            if (p) {
                // Delete the consent root so SQLite cascades to its cases, signals and
                // practice summaries in this same withdrawal/revocation transaction.
                this.db.prepare('DELETE FROM quality_consents WHERE participant_id=?').run(p.participant_id);
                this.db.prepare('DELETE FROM beta_evaluation_items WHERE participant_id=?').run(p.participant_id);
            }
            this.db.prepare('DELETE FROM beta_prepared_feedback WHERE token_id=?').run(tokenId);
            this.db.prepare('UPDATE beta_tokens SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').run(this.now().toISOString(), tokenId);
            return { status: 'withdrawn', evaluation_deletion: 'completed' };
        }).immediate();
    }
    purge() {
        const cutoff = new Date(this.now().getTime() - this.retentionDays * 86400000).toISOString();
        // Receipts contain no transcript/output and remain to prevent quota reset/reuse.
        return this.db.transaction(() => {
            const deleted = this.db.prepare('DELETE FROM beta_evaluation_items WHERE generated_at<?').run(cutoff).changes;
            // Keep receipt identity/reservation for delayed acknowledgements, never expired text.
            this.db.prepare("UPDATE beta_prepared_feedback SET payload='{}' WHERE prepared_at<?").run(cutoff);
            return deleted;
        }).immediate();
    }
    export(filter = {}) {
        this.purge();
        if (!Number.isSafeInteger(filter.limit ?? 100) || (filter.limit ?? 100) < 1 || (filter.limit ?? 100) > 1000)
            throw new Error('Export limit 1–1000');
        for (const date of [filter.since, filter.until])
            if (date && !Number.isFinite(Date.parse(date)))
                throw new Error('Invalid export date');
        const where = ['p.withdrawn_at IS NULL', 'p.terms_version=?', 't.revoked_at IS NULL', 'q.text_allowed=1'];
        const args = [closedBeta_1.BETA_TERMS_VERSION];
        for (const [clause, value] of [['e.generated_at>=?', filter.since], ['e.generated_at<=?', filter.until], ["json_extract(e.payload,'$.family')=?", filter.family], ["json_extract(e.payload,'$.topic')=?", filter.topic], ['e.negative_reason=?', filter.reason]])
            if (value) {
                where.push(clause);
                args.push(value);
            }
        if (filter.thumbsDown)
            where.push('e.helpful=0');
        const rows = this.db.prepare(`SELECT e.* FROM beta_evaluation_items e JOIN beta_participation p ON p.participant_id=e.participant_id
      JOIN beta_tokens t ON t.id=p.token_id JOIN quality_consents q ON q.participant_id=p.participant_id
      WHERE ${where.join(' AND ')} ORDER BY e.generated_at,e.id LIMIT ?`).all(...args, filter.limit ?? 100);
        return rows.map(r => ({ evaluation_item_id: r.id, participant_ref: r.participant_id, ...JSON.parse(r.payload), generated_at: r.generated_at,
            helpful: r.helpful === null ? null : Boolean(r.helpful), negative_reason: r.negative_reason, voted_at: r.voted_at,
            reading_count: r.reading_count, speaking_count: r.speaking_count, last_practiced_at: r.last_practiced_at }));
    }
}
exports.ClosedBetaStore = ClosedBetaStore;
