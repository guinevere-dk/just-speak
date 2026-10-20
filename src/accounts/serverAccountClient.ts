import type { AuthenticatedAccount } from './authProvider';
import type { VaultSession } from './localVaultCoordinator';
import type { IssuedServerAccountSession, ServerAccountPrincipal } from '../server/accounts/contracts';
import {GatewayError,isGatewayErrorCode} from '../ai/contracts/gatewayError';

export interface ServerAccountClientDependencies {
  baseUrl: string;
  getInstallToken(): Promise<string | null>;
  /** Only the same strict proof provider may renew a server-rejected credential. */
  refreshInstallToken?(rejected:string):Promise<string>;
  /** Must use the originating controller's captured SDK account/session checks. */
  getIdToken(): Promise<string>;
  newRequestId(): string | Promise<string>;
  fetch?: typeof fetch;
  now?: () => number;
  requestTimeoutMs?: number;
}
function fail(): never { throw Error('ACCOUNT_AUTHORIZATION_INVALID'); }
const requestId = (value: unknown): value is string => typeof value === 'string' && /^areq_[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
const stringId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);

/** Optional account exchange client. Construction performs no network work.
 * Only a verified HTTPS server response can produce billing metadata. Account
 * learning dispatch stays independently gated until entitlement integration.
 * Server bearers are memory-only; invalidation clears them synchronously. */
export class ServerAccountClient {
  #issued: IssuedServerAccountSession | null = null;
  #pending: { requestId: string; install: string } | null = null;
  #generation = 0;
  #active = true;
  #remove: () => void;
  readonly #base: string;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  readonly #identity: Readonly<AuthenticatedAccount>;
  readonly #timeoutMs:number;
  constructor(private readonly session: VaultSession, identity: AuthenticatedAccount, private readonly deps: ServerAccountClientDependencies) {
    const url = new URL(deps.baseUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') fail();
    this.#base = url.origin; this.#fetch = deps.fetch ?? fetch; this.#now = deps.now ?? Date.now;
    this.#timeoutMs=deps.requestTimeoutMs??15000;
    if(!Number.isInteger(this.#timeoutMs)||this.#timeoutMs<1||this.#timeoutMs>30000)fail();
    this.#identity = Object.freeze({ ...identity });
    if (session.snapshot.ownerKey !== JSON.stringify([identity.issuer, identity.subject])) fail();
    this.#remove = session.onInvalidate(() => this.dispose());
  }
  #assert(generation?: number) {
    this.session.assertActive();
    if (!this.#active || (generation !== undefined && generation !== this.#generation)) fail();
  }
  #principal(raw: unknown): ServerAccountPrincipal {
    if (!raw || typeof raw !== 'object') return fail();
    const p = raw as ServerAccountPrincipal, a = p.account, id = a?.identity, s = a?.session;
    if (a?.kind !== 'signed_in' || id?.provider !== 'firebase' || id.issuer !== this.#identity.issuer ||
        id.subject !== this.#identity.subject || !stringId(id.accountId) || !stringId(s?.sessionId) ||
        s.accountId !== id.accountId || s.revoked !== false || !Number.isSafeInteger(s.expiresAtMs) || s.expiresAtMs <= this.#now() ||
        typeof p.obfuscatedAccountId !== 'string' || !/^[a-f0-9]{64}$/.test(p.obfuscatedAccountId)) return fail();
    return Object.freeze({ account: Object.freeze({ kind: 'signed_in',
      identity: Object.freeze({ accountId: id.accountId, provider: 'firebase', issuer: id.issuer, subject: id.subject }),
      session: Object.freeze({ sessionId: s.sessionId, accountId: s.accountId, expiresAtMs: s.expiresAtMs, revoked: false }) }),
      obfuscatedAccountId: p.obfuscatedAccountId });
  }
  async #value<T>(work:Promise<T>,signal?:AbortSignal):Promise<T>{
    if(signal?.aborted)fail();let reject!:(error:Error)=>void;
    const stopped=new Promise<never>((_,stop)=>{reject=stop;}),cancel=()=>reject(Error('ACCOUNT_AUTHORIZATION_INVALID'));
    signal?.addEventListener('abort',cancel,{once:true});const timer=setTimeout(cancel,this.#timeoutMs);
    try{return await Promise.race([work,stopped]);}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
  }
  async #json(path: string, body: unknown, install: string, signal: AbortSignal) {
    if(signal.aborted)fail();
    const controller=new AbortController(),cancel=()=>controller.abort();signal.addEventListener('abort',cancel,{once:true});
    const stopped=new Promise<never>((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('ACCOUNT_AUTHORIZATION_INVALID')),{once:true}));
    const timer=setTimeout(cancel,this.#timeoutMs);
    try{return await Promise.race([stopped,(async()=>{
      const response = await this.#fetch(this.#base + path, { method: 'POST', signal:controller.signal, redirect: 'error',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + install }, body: JSON.stringify(body) });
      const text = await response.text();
      if (text.length > 16_384) fail();
      let data:any;try { data=JSON.parse(text); } catch { return fail(); }
      if(!response.ok){
        if(isGatewayErrorCode(data?.error_code)&&new GatewayError(data.error_code).status===response.status){const error=new GatewayError(data.error_code);error.message='ACCOUNT_AUTHORIZATION_INVALID';throw error;}
        fail();
      }
      return data;
    })()]);}finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
  }
  async exchange(): Promise<ServerAccountPrincipal> {
    this.#assert(); const generation = ++this.#generation; this.#issued = null;
    const nonce = await this.#value(Promise.resolve(this.deps.newRequestId())); this.#assert(generation); if (!requestId(nonce)) fail();
    return this.session.request(async signal => {
      let install = await this.#value(this.deps.getInstallToken(),signal); this.#assert(generation);
      if (!install || !/^jmb_[A-Za-z0-9_-]{43}$/.test(install)) fail();
      this.#pending = { requestId: nonce, install };
      let challenge:any;
      try{challenge=await this.#json('/api/v1/account/challenge',{request_id:nonce},install,signal);}
      catch(error){
        this.#assert(generation);
        if(!(error instanceof GatewayError)||!['AUTH_INVALID','AUTH_EXPIRED'].includes(error.code)||!this.deps.refreshInstallToken)throw error;
        // Only the read-only challenge is repeated, once. Never replay session
        // exchange, consent, purchases or feedback after an uncertain response.
        install=await this.#value(this.deps.refreshInstallToken(install),signal);this.#assert(generation);
        if(!/^jmb_[A-Za-z0-9_-]{43}$/.test(install))fail();
        this.#pending={requestId:nonce,install};
        challenge=await this.#json('/api/v1/account/challenge',{request_id:nonce},install,signal);
      }
      this.#assert(generation);
      if (challenge?.requestId !== nonce || !Number.isSafeInteger(challenge.revision) || challenge.revision < 0 || !stringId(challenge.installSessionId)) fail();
      const token = await this.#value(this.deps.getIdToken(),signal); this.#assert(generation);
      const result = await this.#json('/api/v1/account/session', { request_id: nonce, expected_revision: challenge.revision, id_token: token }, install, signal);
      this.#assert(generation);
      if (!result || result.requestId !== nonce || typeof result.sessionToken !== 'string' || !/^vas_[A-Za-z0-9_-]{43}$/.test(result.sessionToken)) fail();
      const principal = this.#principal(result.principal);
      this.#issued = Object.freeze({ principal, requestId: nonce, sessionToken: result.sessionToken });
      return principal;
    });
  }
  async headers(): Promise<Readonly<Record<string, string>>> {
    this.#assert(); const issued = this.#issued, pending = this.#pending;
    if (!issued || !pending) return fail();
    this.#principal(issued.principal);
    return this.session.request(async signal => {
      const token = await this.#value(this.deps.getIdToken(),signal); this.#assert();
      if (this.#issued !== issued || this.#pending !== pending) fail();
      return Object.freeze({ Authorization: 'Bearer ' + pending.install,
        'X-Verory-Account-Session': issued.sessionToken, 'X-Verory-Firebase-Token': token });
    });
  }
  async revalidate(candidate?: unknown): Promise<boolean> {
    try {
      this.#assert(); const issued = this.#issued, pending = this.#pending;
      if (!issued || !pending) return false;
      const p = candidate ?? issued.principal;
      // Billing clients may capture only provider-neutral fields, so compare
      // the complete contracted session/account primitives rather than JSON.
      const c = p as ServerAccountPrincipal, o = issued.principal;
      if (c?.account?.kind !== 'signed_in' || c.account.identity.accountId !== o.account.identity.accountId ||
          c.account.identity.provider !== 'firebase' || c.account.identity.subject !== o.account.identity.subject ||
          (c.account.identity.issuer !== undefined && c.account.identity.issuer !== o.account.identity.issuer) ||
          c.account.session.sessionId !== o.account.session.sessionId || c.account.session.accountId !== o.account.session.accountId ||
          c.account.session.expiresAtMs !== o.account.session.expiresAtMs || c.account.session.revoked !== false ||
          c.obfuscatedAccountId !== o.obfuscatedAccountId) return false;
      return await this.session.request(async signal => {
        const token = await this.#value(this.deps.getIdToken(),signal); this.#assert();
        const result = await this.#json('/api/v1/account/status', { session_token: issued.sessionToken, id_token: token }, pending.install, signal);
        this.#assert(); if (this.#issued !== issued || this.#pending !== pending) return false;
        const latest = this.#principal(result?.principal);
        return latest.account.session.sessionId === o.account.session.sessionId && latest.account.identity.accountId === o.account.identity.accountId &&
          latest.account.session.expiresAtMs === o.account.session.expiresAtMs && latest.obfuscatedAccountId === o.obfuscatedAccountId;
      });
    } catch { return false; }
  }
  dispose() {
    if (!this.#active) return;
    this.#active = false; ++this.#generation; this.#issued = null;
    const pending = this.#pending; this.#pending = null; this.#remove?.();
    if (!pending) return;
    // Exact nonce makes an old A cleanup harmless after B starts. Offline
    // cleanup is best-effort; server expiry/new exchange still fences access.
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 3000);
    void this.#json('/api/v1/account/logout', { request_id: pending.requestId }, pending.install, controller.signal)
      .catch(() => {}).finally(() => clearTimeout(timer));
  }
}
