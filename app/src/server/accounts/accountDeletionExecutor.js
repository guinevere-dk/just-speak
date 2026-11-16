"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountDeletionExecutor = void 0;
exports.firebaseAccountIdentityEraser = firebaseAccountIdentityEraser;
const crypto_1 = require("crypto");
const accountDeletionEvidence_1 = require("./accountDeletionEvidence");
const digest = (value) => (0, crypto_1.createHash)('sha256').update(JSON.stringify(value)).digest('hex');
function reviewSummary(scopes) {
    const expected = ['account-ai', 'account-service', 'accounts', 'ai-reports', 'allowances', 'credit-packs', 'managed-ai-budget', 'subscription-sales', 'subscriptions'];
    if (scopes.length !== expected.length || new Set(scopes.map(s => s.scope)).size !== expected.length || scopes.some(s => !expected.includes(s.scope) || !Number.isSafeInteger(s.count) || s.count < 0 || !/^[a-f0-9]{64}$/.test(s.digest) || !Array.isArray(s.blockers) || s.blockers.some(b => !/^[A-Za-z_-]{1,80}$/.test(b))))
        throw Error('ACCOUNT_DELETION_SCOPE_REVIEW_REQUIRED');
    const bounded = scopes.map(s => ({ scope: s.scope, count: s.count, digest: s.digest, blockers: [...s.blockers] })).sort((a, b) => a.scope.localeCompare(b.scope));
    const blockers = [...new Set(bounded.flatMap(s => s.blockers))].sort();
    const preserved = ['operations-numerical-aggregates', 'managed-budget-anonymous-costs', 'purchase-replay-guards', 'reviewed-legal-evidence', 'local-phone-data'];
    const plan = { version: 1, scopes: bounded, preserved, blockers };
    return { ...plan, planSha256: digest(plan) };
}
function journalReview(j) {
    if (!Array.isArray(j.personalInventory) || !Array.isArray(j.manifest?.inventory))
        throw Error('ACCOUNT_DELETION_SCOPE_REVIEW_REQUIRED');
    const summary = reviewSummary([...j.personalInventory, ...j.manifest.inventory.map(i => ({ scope: i.scope, count: i.rowCount, digest: i.digest, blockers: [] }))]);
    if (summary.blockers.length || summary.planSha256 !== j.reviewSha256)
        throw Error('ACCOUNT_DELETION_SCOPE_REVIEW_REQUIRED');
    return summary;
}
/** Explicit capability only. No SDK initialization, credentials, IAM or ambient env access. */
function firebaseAccountIdentityEraser(auth, executionAuthorized) {
    if (executionAuthorized !== true || auth.app.options.projectId !== 'verory')
        throw Error('ACCOUNT_DELETION_AUTHORIZATION_REQUIRED');
    return { async erase(identity) {
            if (identity.issuer !== 'https://securetoken.google.com/verory' || !identity.subject || identity.subject.length > 128 || /[\x00-\x1f]/.test(identity.subject))
                throw Error('ACCOUNT_DELETION_IDENTITY_INVALID');
            try {
                await auth.deleteUser(identity.subject);
            }
            catch (e) {
                if (e?.code !== 'auth/user-not-found')
                    throw Error('ACCOUNT_DELETION_PROVIDER_PENDING');
            }
        } };
}
/** Maintenance-only capability. All service/RTDN/settlement writers must be
 * stopped and drained under an exclusive operator lease until verification ends.
 * No production adapter, HTTP route, credentials or automatic worker is wired. */
class AccountDeletionExecutor {
    deps;
    constructor(deps) {
        this.deps = deps;
        if (deps.executionAuthorized !== true)
            throw Error('ACCOUNT_DELETION_AUTHORIZATION_REQUIRED');
        if (!deps.exclusiveWriterLease || !deps.evidence || !deps.external || !deps.results || !deps.reports || !deps.creditPacks || !deps.subscriptions)
            throw Error('ACCOUNT_DELETION_CAPABILITIES_REQUIRED');
        if (!deps.additionalStores || !Object.hasOwn(deps.additionalStores, 'managedBudget') || !Object.hasOwn(deps.additionalStores, 'subscriptionSales') || deps.additionalStores.managedBudget === undefined || deps.additionalStores.subscriptionSales === undefined || !deps.operatorReview)
            throw Error('ACCOUNT_DELETION_SCOPE_REVIEW_REQUIRED');
    }
    /** Bounded operator-only summary. Reads no external services, writes no journal,
     * purges nothing, and contains no identity, token, plaintext or filesystem path.
     * Empty blockers mean local review eligibility, never deletion authorization. */
    dryRun(accountId) {
        const d = this.deps;
        const scopes = [...[d.allowances, d.creditPacks, d.subscriptions].map(s => { const i = s.deletionInventory(accountId); return { scope: i.scope, count: i.rowCount, digest: i.digest, blockers: i.blockers }; }),
            ...[d.reports, d.results, d.participation].map(s => s.deletionInventory(accountId)),
            { ...d.accounts.deletionInventory(accountId), digest: d.accounts.deletionSourceDigest(accountId) },
            ...this.additionalInventory(accountId)].sort((a, b) => a.scope.localeCompare(b.scope));
        return reviewSummary(scopes);
    }
    additionalInventory(accountId) {
        return [
            this.deps.additionalStores.managedBudget?.deletionInventory(accountId) ?? { scope: 'managed-ai-budget', count: 0, digest: digest(['explicitly-disabled', 'managed-ai-budget']), blockers: [] },
            this.deps.additionalStores.subscriptionSales?.deletionInventory(accountId) ?? { scope: 'subscription-sales', count: 0, digest: digest(['explicitly-disabled', 'subscription-sales']), blockers: [] },
        ];
    }
    async process(requestId) {
        const d = this.deps, ticket = d.requests.claim(requestId);
        if ('receipt' in ticket)
            return ticket.receipt;
        const { accountId, lease } = ticket, check = () => { d.requests.assertLease(requestId, lease); d.exclusiveWriterLease.assertHeld(); };
        const ledgers = [d.allowances, d.creditPacks, d.subscriptions];
        const personal = [d.reports, d.results, d.participation];
        const identityHash = (identity) => (0, crypto_1.createHash)('sha256').update(JSON.stringify(identity)).digest('hex');
        const verifySettlements = () => {
            for (const receipt of d.results.deletionSettlements(accountId)) {
                const jobs = [d.allowances.jobForSettlement(accountId, receipt.jobId), d.creditPacks.jobForSettlement(accountId, receipt.jobId)].filter(j => j !== null);
                if (!jobs.length || jobs.some(j => j.state !== receipt.outcome || j.state === 'committed' && (j.result_id !== receipt.resultId || j.result_sha256 !== receipt.sha256)))
                    throw Error('ACCOUNT_DELETION_SETTLEMENT_CONFLICT');
            }
        };
        try {
            check();
            let journal = d.requests.executionJournal(requestId);
            // The operator explicitly reviews this exact scope/digest. On retry, approval
            // remains pinned to the original summary; verifySources checks resumed state.
            const review = journal ? journalReview(journal) : this.dryRun(accountId);
            const reviewSha256 = journal?.reviewSha256 ?? review?.planSha256;
            if (!reviewSha256 || !/^[a-f0-9]{64}$/.test(reviewSha256))
                throw Error('ACCOUNT_DELETION_SCOPE_REVIEW_REQUIRED');
            d.operatorReview.assertApproved({ requestId, planSha256: reviewSha256 });
            check();
            const inventory = ledgers.map(l => l.deletionInventory(accountId));
            const sourceDigest = journal?.manifest.sourceDigest ?? (0, accountDeletionEvidence_1.deletionSourceDigest)(inventory);
            const approval = await d.external.preflight({ requestId, accountId, sourceDigest });
            check();
            if (!journal) {
                const personalInventory = [...[...personal, d.accounts].map(s => s.deletionInventory(accountId)), ...this.additionalInventory(accountId)];
                personalInventory.find(s => s.scope === 'accounts').digest = d.accounts.deletionSourceDigest(accountId);
                if (inventory.some(i => i.blockers.length) || personalInventory.some(i => i.blockers.length))
                    throw Error('ACCOUNT_DELETION_UNRESOLVED_RECORDS');
                verifySettlements();
                const identity = d.accounts.deletionIdentity(accountId);
                if (!identity)
                    throw Error('ACCOUNT_DELETION_IDENTITY_PENDING');
                const manifest = d.evidence.prepare(requestId, accountId, inventory, approval);
                check();
                const replayGuards = inventory.flatMap(i => [...new Set(i.transactions.map(t => t.purchaseRef))].map(purchaseRef => ({ scope: i.scope, purchaseRef })));
                if (this.dryRun(accountId).planSha256 !== reviewSha256)
                    throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
                journal = { manifest, identitySha256: identityHash(identity), personalInventory, reviewSha256, replayGuards, externalReceipts: { preflight: approval.externalProofs }, steps: {} };
                d.requests.prepareExecution(requestId, lease, journal);
            }
            else {
                d.evidence.verifyApproval(requestId, accountId, journal.manifest, approval);
                d.requests.externalReceipt(requestId, lease, 'preflight', approval.externalProofs);
            }
            d.evidence.verifyArchived(accountId, journal.manifest);
            check();
            const step = (name, action) => {
                check();
                if (journal.steps[name] === 'done')
                    return;
                d.requests.executionStep(requestId, lease, name, 'started');
                journal.steps[name] = 'started';
                action();
                check();
                d.requests.executionStep(requestId, lease, name, 'done');
                journal.steps[name] = 'done';
            };
            // Recheck *all* original scopes before any further irreversible boundary.
            // Only a durably started erasure may resume from its already-empty source.
            const verifySources = () => {
                if (!journal.steps['account-ai'])
                    verifySettlements();
                for (const ledger of ledgers) {
                    const i = ledger.deletionInventory(accountId), old = journal.manifest.inventory.find(s => s.scope === i.scope);
                    if (!old || i.blockers.length || !(i.digest === old.digest || journal.steps[i.scope] && i.rowCount === 0))
                        throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
                }
                for (const store of personal) {
                    const i = store.deletionInventory(accountId), old = journal.personalInventory.find(s => s.scope === i.scope);
                    if (!old || i.blockers.length || !(i.digest === old.digest || journal.steps[i.scope] && i.count === 0))
                        throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
                }
                for (const i of this.additionalInventory(accountId)) {
                    const old = journal.personalInventory.find(s => s.scope === i.scope);
                    if (!old || i.blockers.length)
                        throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
                    if (i.scope === 'managed-ai-budget' && d.additionalStores.managedBudget && journal.steps[i.scope]) {
                        if (i.count !== 0 && i.digest !== old.digest)
                            throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
                        if (i.count === 0 && (i.digest !== old.digest || journal.steps[i.scope] === 'done'))
                            d.additionalStores.managedBudget.verifyErasure(requestId, old.digest);
                    }
                    else if (i.digest !== old.digest)
                        throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
                }
                const identity = d.accounts.deletionIdentity(accountId);
                if (identity && identityHash(identity) !== journal.identitySha256)
                    throw Error('ACCOUNT_DELETION_IDENTITY_CHANGED');
                const accountsSnapshot = d.accounts.deletionInventory(accountId), originalAccounts = journal.personalInventory.find(s => s.scope === 'accounts');
                if (!originalAccounts || !(d.accounts.deletionSourceDigest(accountId) === originalAccounts.digest || journal.steps.accounts && accountsSnapshot.count === 0))
                    throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
                if (!identity && !journal.steps.accounts)
                    throw Error('ACCOUNT_DELETION_IDENTITY_PENDING');
            };
            verifySources();
            step('fenced', () => d.accounts.revokeAccount(accountId));
            // Reassert an idempotent fence on every resume, including restored disabled
            // timestamps; its intentional fields are excluded from the source digest.
            d.accounts.revokeAccount(accountId);
            check();
            if (!ticket.identityDeleted) {
                const identity = d.accounts.deletionIdentity(accountId);
                if (!identity || identityHash(identity) !== journal.identitySha256)
                    throw Error('ACCOUNT_DELETION_IDENTITY_CHANGED');
                check();
                await d.identity.erase(identity);
                check();
                verifySources();
                d.requests.identityDeleted(requestId, lease);
            }
            verifySources();
            if (d.accounts.isAccountActive(accountId))
                throw Error('ACCOUNT_DELETION_FENCE_LOST');
            d.evidence.verifyArchived(accountId, journal.manifest);
            for (const store of personal) {
                const scope = store.deletionInventory(accountId).scope;
                step(scope, () => store.deleteAccount(accountId));
            }
            for (const ledger of ledgers) {
                const i = ledger.deletionInventory(accountId), old = journal.manifest.inventory.find(s => s.scope === i.scope);
                step(i.scope, () => ledger.eraseRetainedAccount(accountId, old.digest));
            }
            step('managed-ai-budget', () => { const store = d.additionalStores.managedBudget; if (store)
                store.eraseAccount(accountId, journal.personalInventory.find(s => s.scope === 'managed-ai-budget').digest, requestId); });
            step('subscription-sales', () => { if (d.additionalStores.subscriptionSales?.deletionInventory(accountId).count)
                throw Error('SUBSCRIPTION_SALES_RETENTION_REVIEW_REQUIRED'); });
            step('accounts', () => d.accounts.deleteAccountData(accountId));
            const verifyLocal = () => {
                check();
                if ([...personal, d.accounts].some(s => s.deletionInventory(accountId).count !== 0) || ledgers.some(l => { const i = l.deletionInventory(accountId); return i.rowCount !== 0 || i.blockers.length > 0; }))
                    throw Error('ACCOUNT_DELETION_LOCAL_PENDING');
                if (this.additionalInventory(accountId).some(i => i.count !== 0 || i.blockers.length))
                    throw Error('ACCOUNT_DELETION_LOCAL_PENDING');
                if (d.additionalStores.managedBudget)
                    d.additionalStores.managedBudget.verifyErasure(requestId, journal.personalInventory.find(s => s.scope === 'managed-ai-budget').digest);
                d.evidence.verifyArchived(accountId, journal.manifest);
                for (const guard of journal.replayGuards) {
                    const ledger = guard.scope === 'allowances' ? d.allowances : guard.scope === 'credit-packs' ? d.creditPacks : guard.scope === 'subscriptions' ? d.subscriptions : null;
                    if (!ledger || !ledger.purchaseBlocked(guard.purchaseRef))
                        throw Error('ACCOUNT_DELETION_REPLAY_GUARD_PENDING');
                }
            };
            verifyLocal();
            const external = await d.external.verify({ requestId, accountId, sourceDigest, manifest: journal.manifest });
            check();
            d.evidence.verifyExternal(requestId, accountId, sourceDigest, external);
            verifyLocal();
            d.requests.externalReceipt(requestId, lease, 'verified', external.externalProofs);
            d.requests.executionStep(requestId, lease, 'verified', 'done');
            return d.requests.complete(requestId, lease);
        }
        catch (error) {
            d.requests.retry(requestId, lease);
            throw error;
        }
    }
}
exports.AccountDeletionExecutor = AccountDeletionExecutor;
