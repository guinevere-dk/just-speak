"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountDeletionExecutor = void 0;
exports.firebaseAccountIdentityEraser = firebaseAccountIdentityEraser;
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
/** Operator-invoked resumable fulfillment. Never auto-mounted as an HTTP worker.
 * Preflight must cover third parties, backups/exports and legal retention. Paid
 * records require the still-pending retention policy; no cancellation/refund is invented. */
class AccountDeletionExecutor {
    deps;
    constructor(deps) {
        this.deps = deps;
        if (deps.executionAuthorized !== true)
            throw Error('ACCOUNT_DELETION_AUTHORIZATION_REQUIRED');
    }
    async process(requestId) {
        const d = this.deps, ticket = d.requests.claim(requestId);
        if ('receipt' in ticket)
            return ticket.receipt;
        const { accountId, lease } = ticket, check = () => d.requests.assertLease(requestId, lease);
        try {
            check();
            d.assertExternalDeletionAndRetentionReady(accountId);
            check();
            if (d.allowances.hasPaidRecords(accountId) || d.creditPacks?.hasPaidRecords(accountId) || d.subscriptions?.hasAccountRecords(accountId))
                throw Error('ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED');
            const identity = d.accounts.deletionIdentity(accountId);
            if (!ticket.identityDeleted && !identity)
                throw Error('ACCOUNT_DELETION_IDENTITY_PENDING');
            d.accounts.revokeAccount(accountId);
            check();
            if (!ticket.identityDeleted) {
                await d.identity.erase(identity);
                check();
                d.requests.identityDeleted(requestId, lease);
            }
            // Same owner, idempotent stages. A failure leaves a retryable receipt and can
            // never publish completion. A revoked authority cannot recreate AI content.
            check();
            d.reports?.deleteAccount(accountId);
            d.results?.deleteAccount(accountId);
            d.participation.deleteAccount(accountId);
            d.allowances.deleteFreeAccount(accountId);
            d.creditPacks?.deleteFreeAccount(accountId);
            d.subscriptions?.deleteEmptyAccount(accountId);
            check();
            d.accounts.deleteAccountData(accountId);
            return d.requests.complete(requestId, lease);
        }
        catch (error) {
            d.requests.retry(requestId, lease);
            throw error;
        }
    }
}
exports.AccountDeletionExecutor = AccountDeletionExecutor;
