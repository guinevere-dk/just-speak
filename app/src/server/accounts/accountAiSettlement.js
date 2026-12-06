"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountAiSettlement = void 0;
/** Results and balances are separate SQLite databases. The result-store fence
 * is committed first; replay applies its immutable decision to the ledger and
 * only then marks it applied. No external calls, fabricated sessions or refunds. */
class AccountAiSettlement {
    deps;
    cursor;
    constructor(deps) {
        this.deps = deps;
    }
    ledgerFor(accountId, jobId) {
        const examJob = this.deps.entitlements?.jobInfo(accountId, jobId);
        if (examJob) {
            return {
                job: { ...examJob, accountId, jobId },
                settle: (decision, resultId, sha256) => this.deps.entitlements.settleJob(accountId, jobId, decision, resultId, sha256),
            };
        }
        const job = this.deps.allowances.jobForSettlement(accountId, jobId);
        return {
            job,
            settle: (decision, resultId, sha256) => this.deps.allowances.settleJob(accountId, jobId, decision, resultId, sha256),
        };
    }
    reconcileJob(accountId, jobId, options = {}) {
        const { results } = this.deps, { job, settle } = this.ledgerFor(accountId, jobId);
        if (!job)
            return 'missing';
        if (job.state === 'committed') {
            results.adoptCommittedReceipt(accountId, jobId, job.result_id, job.result_sha256);
            return 'committed';
        }
        results.observeJob(accountId, jobId);
        const inactive = this.deps.isAccountActive?.(accountId) === false;
        const decision = results.settleDecision(accountId, jobId, job.state === 'released' ? { forceRelease: true, reason: 'LEDGER_RELEASED' } : inactive ? { forceRelease: true, reason: 'ACCOUNT_INACTIVE' } : options);
        if (decision.decision === 'open' || decision.decision === 'review')
            return job.state === 'released' ? 'released' : decision.decision;
        const outcome = settle(inactive ? 'release' : decision.decision, decision.resultId, decision.sha256);
        results.markSettlementApplied(accountId, jobId, outcome);
        return outcome;
    }
    resolveReview(accountId, jobId) {
        this.deps.results.resolveReview(accountId, jobId);
        return this.reconcileJob(accountId, jobId);
    }
    run(limit = 100) {
        if (!Number.isInteger(limit) || limit < 1 || limit > 100)
            throw Error('INVALID_SETTLEMENT_LIMIT');
        const { results } = this.deps;
        let failed = false;
        for (const row of results.pendingSettlements(limit)) {
            if (row.decision !== 'commit' && row.decision !== 'release')
                continue;
            try {
                const inactive = this.deps.isAccountActive?.(row.accountId) === false;
                const { job: prior, settle } = this.ledgerFor(row.accountId, row.jobId);
                if (prior?.state === 'committed') {
                    results.adoptCommittedReceipt(row.accountId, row.jobId, prior.result_id, prior.result_sha256);
                    continue;
                }
                const outcome = settle(inactive ? 'release' : row.decision, row.resultId, row.sha256);
                results.markSettlementApplied(row.accountId, row.jobId, outcome);
            }
            catch {
                failed = true;
            }
        }
        const rows = this.deps.allowances.reservedJobs(this.cursor, limit);
        this.cursor = rows.length ? rows[rows.length - 1].accountId + '|' + rows[rows.length - 1].jobId : undefined;
        for (const row of rows) {
            try {
                this.reconcileJob(row.accountId, row.jobId);
            }
            catch {
                failed = true;
            }
        }
        for (const row of this.deps.entitlements?.reservedJobs(undefined, limit) ?? []) {
            try {
                this.reconcileJob(row.accountId, row.jobId);
            }
            catch {
                failed = true;
            }
        }
        if (failed)
            throw Error('ACCOUNT_SETTLEMENT_RETRY');
    }
}
exports.AccountAiSettlement = AccountAiSettlement;
