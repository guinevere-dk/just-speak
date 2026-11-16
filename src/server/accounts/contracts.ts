/** Server-minted identity/session metadata. Neither client claims nor Play
 * installation attestation alone establish an account. No product grant here. */
export interface AccountInstallProof {
  tokenId: string;
  sessionId: string;
  expiresAtMs: number;
}
export interface ServerAccountPrincipal {
  account: {
    kind: 'signed_in';
    identity: { accountId: string; provider: 'firebase'; issuer: string; subject: string };
    session: { sessionId: string; accountId: string; expiresAtMs: number; revoked: false };
  };
  obfuscatedAccountId: string;
}
export interface ExchangeTicket {
  installTokenId: string;
  installSessionId: string;
  requestId: string;
  generation: number;
}
export interface AccountSessionView {
  principal: ServerAccountPrincipal;
  requestId: string;
  installTokenId: string;
  installSessionId: string;
  generation: number;
  expiresAtMs: number;
}
export interface IssuedServerAccountSession {
  principal: ServerAccountPrincipal;
  sessionToken: string;
  requestId: string;
}
