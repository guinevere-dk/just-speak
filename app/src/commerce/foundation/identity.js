"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasActiveAccountSession = hasActiveAccountSession;
exports.planAccountLogout = planAccountLogout;
function hasActiveAccountSession(state, nowMs) {
    return Number.isSafeInteger(nowMs) && nowMs >= 0 && state.kind === 'signed_in'
        && Boolean(state.identity.accountId && state.identity.subject && state.session.sessionId)
        && state.identity.provider === 'google' && state.session.accountId === state.identity.accountId
        && state.session.revoked === false && Number.isSafeInteger(state.session.expiresAtMs) && state.session.expiresAtMs > nowMs;
}
/** A plan, not executed effects: caller must revoke the server session and clear its account cache.
 * Account switching/local-workspace ownership remains undecided. Never rewrite a local profile here. */
function planAccountLogout(state) {
    return {
        nextState: { kind: 'guest' },
        revokeSessionId: state.kind === 'signed_in' ? state.session.sessionId : null,
        clearAccountCredentials: true,
        clearEntitlementCache: true,
        deleteLocalLearningData: false,
        cancelStoreSubscription: false,
        deleteRemoteAccount: false,
    };
}
