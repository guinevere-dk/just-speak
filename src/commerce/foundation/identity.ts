/** Unwired contracts only. Neither a local profile nor Play attestation authenticates an account. */
export interface AccountIdentity { accountId: string; provider: 'google'; subject: string }
export interface AccountSession {
  sessionId: string;
  accountId: string;
  expiresAtMs: number;
  revoked: boolean;
}
export type AccountState = { kind: 'guest' } | { kind: 'signed_in'; identity: AccountIdentity; session: AccountSession };

export function hasActiveAccountSession(state: AccountState, nowMs: number): boolean {
  return Number.isSafeInteger(nowMs) && nowMs >= 0 && state.kind === 'signed_in'
    && Boolean(state.identity.accountId && state.identity.subject && state.session.sessionId)
    && state.identity.provider === 'google' && state.session.accountId === state.identity.accountId
    && state.session.revoked === false && Number.isSafeInteger(state.session.expiresAtMs) && state.session.expiresAtMs > nowMs;
}

/** A plan, not executed effects: caller must revoke the server session and clear its account cache.
 * Account switching/local-workspace ownership remains undecided. Never rewrite a local profile here. */
export function planAccountLogout(state: AccountState) {
  return {
    nextState: { kind: 'guest' } as AccountState,
    revokeSessionId: state.kind === 'signed_in' ? state.session.sessionId : null,
    clearAccountCredentials: true,
    clearEntitlementCache: true,
    deleteLocalLearningData: false,
    cancelStoreSubscription: false,
    deleteRemoteAccount: false,
  } as const;
}
