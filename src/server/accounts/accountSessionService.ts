import { GatewayError } from '../../ai/contracts/gatewayError';
import type { AccountInstallProof, IssuedServerAccountSession, ServerAccountPrincipal } from './contracts';
import type { FirebaseTokenVerifier, VerifiedFirebaseIdentity } from './firebaseTokenVerifier';
import { SqliteAccountStore } from './sqliteAccountStore';

export interface AccountRequestAuthority {
  readonly principal: ServerAccountPrincipal;
  readonly authenticatedAtMs?: number;
  /** Accepts the billing service's captured provider-neutral principal too. */
  revalidate(candidate?: unknown): Promise<boolean>;
  /** Synchronous local authority fence after provider revalidation, before durable publication. */
  assertCurrent(candidate?: unknown): void;
  dispose(): void;
}
const sameInstall = (a: AccountInstallProof, b: AccountInstallProof) =>
  a.tokenId === b.tokenId && a.sessionId === b.sessionId;
function matchesPrincipal(value: unknown, original: ServerAccountPrincipal): boolean {
  if (!value || typeof value !== 'object') return false;
  const v = value as ServerAccountPrincipal, a = v.account, o = original.account;
  return a?.kind === 'signed_in' && a.identity?.provider === 'firebase' &&
    // Billing's captured provider-neutral shape omits issuer; its account ID
    // still maps to the verified issuer/UID. A supplied wrong issuer rejects.
    (a.identity.issuer === undefined || a.identity.issuer === o.identity.issuer) &&
    a.identity.accountId === o.identity.accountId && a.identity.subject === o.identity.subject &&
    a.session?.sessionId === o.session.sessionId && a.session.accountId === o.session.accountId &&
    a.session.expiresAtMs === o.session.expiresAtMs && a.session.revoked === false &&
    v.obfuscatedAccountId === original.obfuscatedAccountId;
}
function assertIdentity(identity: VerifiedFirebaseIdentity, principal: ServerAccountPrincipal) {
  if (identity.provider !== 'firebase' || identity.issuer !== principal.account.identity.issuer ||
      identity.subject !== principal.account.identity.subject) throw new GatewayError('AUTH_INVALID');
}

/** No password handling or grants. Synchronous storage stages surround SDK
 * awaits; every authority revalidation repeats install + SDK revocation +
 * server-session checks. Original request credentials exist only in its closure. */
export class AccountSessionService {
  constructor(
    private readonly store: SqliteAccountStore,
    private readonly verifier: FirebaseTokenVerifier,
    private readonly authorizeInstall: (header: string | undefined) => AccountInstallProof,
    private readonly now: () => number = Date.now,
  ) {}
  private active(signal?: AbortSignal) { if (signal?.aborted) throw new GatewayError('AUTH_INVALID'); }
  private install(header: string | undefined) {
    const proof = this.authorizeInstall(header);
    if (!Number.isSafeInteger(proof.expiresAtMs) || proof.expiresAtMs <= this.now()) throw new GatewayError('AUTH_EXPIRED');
    return Object.freeze({ ...proof });
  }
  challenge(header: string | undefined, requestId: string) {
    if (!/^areq_[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(requestId)) throw new GatewayError('INVALID_REQUEST');
    const install = this.install(header);
    return Object.freeze({ requestId, revision: this.store.installRevision(install), installSessionId: install.sessionId });
  }
  async exchange(header: string | undefined, requestId: string, token: string, expectedRevision: number, signal?: AbortSignal): Promise<IssuedServerAccountSession> {
    this.active(signal);
    const before = this.install(header), ticket = this.store.beginExchange(before, requestId, expectedRevision);
    const cancel = () => { try { this.store.failExchange(ticket); } catch { /* Cancellation remains fail-closed even while storage is unavailable. */ } };
    signal?.addEventListener('abort', cancel, { once: true });
    try {
      const identity = await this.verifier.verify(token);
      this.active(signal);
      const after = this.install(header);
      if (!sameInstall(before, after)) throw new GatewayError('AUTH_INVALID');
      const expiry = Math.min(before.expiresAtMs, after.expiresAtMs, identity.expiresAtMs, this.now() + 15 * 60_000);
      return this.store.finishExchange(ticket, identity, expiry);
    } catch (error) {
      try { this.store.failExchange(ticket); } catch { /* No session is published after an error. */ }
      throw error instanceof GatewayError ? error : new GatewayError('AUTH_INVALID');
    } finally { signal?.removeEventListener('abort', cancel); }
  }
  logout(header: string | undefined, requestId: string): void {
    this.store.logout(this.install(header), requestId);
  }
  /** Background reconciliation needs active identity, never a fabricated login. */
  isAccountActive(accountId:string):boolean {
    return this.store.isAccountActive(accountId);
  }
  async authenticate(header: string | undefined, sessionToken: string, token: string, signal?: AbortSignal): Promise<AccountRequestAuthority> {
    let installHeader = header, credential = sessionToken, idToken = token, disposed = false;
    let authenticatedAtMs = 0;
    const check = async (): Promise<ServerAccountPrincipal> => {
      if (disposed) throw new GatewayError('AUTH_INVALID');
      this.active(signal);
      const before = this.install(installHeader), first = this.store.authenticate(before, credential);
      const identity = await this.verifier.verify(idToken);
      if (disposed) throw new GatewayError('AUTH_INVALID');
      this.active(signal);
      const after = this.install(installHeader), latest = this.store.authenticate(after, credential);
      if (!sameInstall(before, after) || first.principal.account.session.sessionId !== latest.principal.account.session.sessionId)
        throw new GatewayError('AUTH_INVALID');
      assertIdentity(identity, latest.principal);
      authenticatedAtMs = identity.authenticatedAtMs;
      return latest.principal;
    };
    const principal = await check();
    const dispose = () => { disposed = true; installHeader = undefined; credential = ''; idToken = ''; };
    signal?.addEventListener('abort', dispose, { once: true });
    return Object.freeze({ principal, get authenticatedAtMs() { return authenticatedAtMs; },
      assertCurrent: (candidate:unknown=principal)=>{
        if(disposed||!matchesPrincipal(candidate,principal))throw new GatewayError('AUTH_INVALID');
        this.active(signal);
        const latest=this.store.authenticate(this.install(installHeader),credential).principal;
        if(!matchesPrincipal(latest,principal))throw new GatewayError('AUTH_INVALID');
      },
      revalidate: async (candidate: unknown = principal) => {
        if (disposed || !matchesPrincipal(candidate, principal)) return false;
        try { const latest = await check(); return matchesPrincipal(latest, principal); } catch { return false; }
      },
      dispose: () => { dispose(); signal?.removeEventListener('abort', dispose); },
    });
  }
}
