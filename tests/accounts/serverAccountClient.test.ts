import { randomUUID } from 'crypto';
import { vaultFixture, accountA, accountB } from './fixture';
import { ServerAccountClient } from '../../src/accounts/serverAccountClient';
import type { ServerAccountPrincipal } from '../../src/server/accounts/contracts';
import type { VaultSession } from '../../src/accounts/localVaultCoordinator';

let f: Awaited<ReturnType<typeof vaultFixture>>, session: VaultSession, client: ServerAccountClient | undefined;
let principal: ServerAccountPrincipal, fetcher: jest.Mock, token: jest.Mock, currentNonce: string;
const install = 'jmb_' + 's'.repeat(43), bearer = 'vas_' + 'b'.repeat(43);
const response = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });
beforeEach(async () => {
  f = await vaultFixture(); const guest = await f.storage.registry.guest();
  session = await f.coordinator.login(accountA, { kind: 'separate', expectedGuestProfileId: guest.profileId,
    expectedRevision: guest.revision, expectedRecordCount: await f.storage.registry.guestRecordCount() });
  principal = { account: { kind: 'signed_in', identity: { ...accountA, provider: 'firebase', accountId: 'va_synthetic' },
    session: { sessionId: 'vasn_synthetic', accountId: 'va_synthetic', expiresAtMs: Date.now() + 15 * 60_000, revoked: false } }, obfuscatedAccountId: 'b'.repeat(64) };
  token = jest.fn(async () => 'synthetic-id-token');
  fetcher = jest.fn(async (url: string, options: RequestInit) => {
    const body = JSON.parse(options.body as string);
    if (url.endsWith('/challenge')) return response({ requestId: body.request_id, revision: 0, installSessionId: 'install_synthetic' });
    if (url.endsWith('/session')) return response({ principal, requestId: body.request_id, sessionToken: bearer });
    if (url.endsWith('/status')) return response({ principal });
    return response({ status: 'signed_out' });
  });
});
afterEach(() => { client?.dispose(); client = undefined; f.close(); });
function start() {
  return client = new ServerAccountClient(session, { ...accountA, email: 'synthetic@example.invalid' }, {
    baseUrl: 'https://gateway.example.invalid', getInstallToken: async () => install, getIdToken: token,
    newRequestId: () => currentNonce = 'areq_' + randomUUID(), fetch: fetcher,
  });
}
test('construction does not dispatch; challenge/CAS exchange mints only matching server principal and memory headers', async () => {
  start(); expect(fetcher).not.toHaveBeenCalled();
  const p = await client!.exchange(); expect(p.account.identity.provider).toBe('firebase');
  const bodies = fetcher.mock.calls.map(([, opts]) => JSON.parse(opts.body));
  expect(bodies[0]).toEqual({ request_id: currentNonce });
  expect(bodies[1]).toEqual({ request_id: currentNonce, expected_revision: 0, id_token: 'synthetic-id-token' });
  expect(fetcher.mock.calls[1][1].headers.Authorization).toBe('Bearer ' + install);
  expect(fetcher.mock.calls.every(([, opts]) => opts.redirect === 'error')).toBe(true);
  expect(await client!.headers()).toEqual({ Authorization: 'Bearer ' + install, 'X-Verory-Account-Session': bearer, 'X-Verory-Firebase-Token': 'synthetic-id-token' });
  expect(await client!.revalidate()).toBe(true); expect(token).toHaveBeenCalledTimes(3);
  client!.dispose(); expect(fetcher.mock.calls.every(([, opts]) => opts.redirect === 'error')).toBe(true);
});
test.each(['issuer', 'subject', 'provider', 'expired', 'revoked', 'binding'])('rejects forged/mismatched server response: %s', async kind => {
  start();
  if (kind === 'issuer') principal.account.identity.issuer = 'https://wrong.invalid';
  if (kind === 'subject') principal.account.identity.subject = accountB.subject;
  if (kind === 'provider') (principal.account.identity as any).provider = 'google';
  if (kind === 'expired') principal.account.session.expiresAtMs = 1;
  if (kind === 'revoked') (principal.account.session as any).revoked = true;
  if (kind === 'binding') principal.obfuscatedAccountId = 'client-supplied';
  await expect(client!.exchange()).rejects.toThrow('ACCOUNT_AUTHORIZATION_INVALID'); expect(await client!.revalidate()).toBe(false);
});
test('foreign local scope and insecure URL cannot create an account client', () => {
  const deps = { baseUrl: 'https://gateway.example.invalid', getInstallToken: async () => install, getIdToken: token, newRequestId: () => 'areq_' + randomUUID(), fetch: fetcher };
  expect(() => new ServerAccountClient(session, { ...accountB, email: null }, deps)).toThrow('ACCOUNT_AUTHORIZATION_INVALID');
  expect(() => new ServerAccountClient(session, { ...accountA, email: null }, { ...deps, baseUrl: 'http://gateway.example.invalid' })).toThrow('ACCOUNT_AUTHORIZATION_INVALID');
});
test('invalidation before challenge response cannot send a late A exchange and sends exact cancellation nonce', async () => {
  start(); let release!: (value: Response) => void;
  fetcher.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  const pending = client!.exchange(), denied = expect(pending).rejects.toThrow('VAULT_SESSION_STALE');
  await new Promise(resolve => setTimeout(resolve, 0)); const oldNonce = currentNonce;
  session.invalidate(); release(response({ requestId: oldNonce, revision: 0, installSessionId: 'install_synthetic' })); await denied;
  expect(fetcher.mock.calls.map(([url]) => url)).not.toContain('https://gateway.example.invalid/api/v1/account/session');
  const [, opts] = fetcher.mock.calls.find(([url]) => url.endsWith('/logout'))!; expect(JSON.parse(opts.body)).toEqual({ request_id: oldNonce });
  await expect(client!.headers()).rejects.toThrow();
});
test('invalidation after POST sends abort and rejects late server success', async () => {
  start(); let release!: (value: Response) => void, signal!: AbortSignal;
  fetcher.mockImplementationOnce(async (_url: string, options: RequestInit) => response({ requestId: JSON.parse(options.body as string).request_id, revision: 0, installSessionId: 'install_synthetic' }));
  fetcher.mockImplementationOnce((_url: string, options: RequestInit) => { signal = options.signal as AbortSignal; return new Promise(resolve => { release = resolve; }); });
  const pending = client!.exchange(), denied = expect(pending).rejects.toThrow('VAULT_SESSION_STALE');
  await new Promise(resolve => setTimeout(resolve, 0)); const oldNonce = currentNonce; session.invalidate(); expect(signal.aborted).toBe(true);
  release(response({ principal, requestId: oldNonce, sessionToken: bearer })); await denied; expect(await client!.revalidate()).toBe(false);
});
test('server principal extra fields are discarded and provider-neutral billing capture revalidates', async () => {
  (principal.account.identity as any).email = 'must-not-cache@example.invalid';
  (principal.account.session as any).token = 'must-not-cache-secret';
  start(); const p = await client!.exchange(); expect(p.account.identity).not.toHaveProperty('email'); expect(p.account.session).not.toHaveProperty('token');
  const captured = JSON.parse(JSON.stringify(p)); delete captured.account.identity.issuer;
  expect(await client!.revalidate(captured)).toBe(true);
  captured.account.identity.subject = accountB.subject; expect(await client!.revalidate(captured)).toBe(false);
});
test('an offline/hanging challenge is bounded, aborted and retryable without publishing late authority',async()=>{
  let signal!:AbortSignal;
  fetcher.mockImplementationOnce((_url:string,options:RequestInit)=>{signal=options.signal!;return new Promise(()=>{});});
  client=new ServerAccountClient(session,{...accountA,email:null},{baseUrl:'https://gateway.example.invalid',getInstallToken:async()=>install,getIdToken:token,
    newRequestId:()=> 'areq_'+randomUUID(),fetch:fetcher,requestTimeoutMs:20});
  await expect(client.exchange()).rejects.toThrow('ACCOUNT_AUTHORIZATION_INVALID');expect(signal.aborted).toBe(true);expect(await client.revalidate()).toBe(false);
  expect((await client.exchange()).account.identity.subject).toBe(accountA.subject);
});
test('a hanging SDK token is bounded and its late completion cannot send an account exchange',async()=>{
  let release!:(value:string)=>void;token.mockImplementationOnce(()=>new Promise<string>(r=>release=r));
  client=new ServerAccountClient(session,{...accountA,email:null},{baseUrl:'https://gateway.example.invalid',getInstallToken:async()=>install,getIdToken:token,
    newRequestId:()=> 'areq_'+randomUUID(),fetch:fetcher,requestTimeoutMs:20});
  await expect(client.exchange()).rejects.toThrow('ACCOUNT_AUTHORIZATION_INVALID');release('synthetic-late-token');await new Promise(r=>setTimeout(r,0));
  expect(fetcher.mock.calls.some(([url])=>url.endsWith('/account/session'))).toBe(false);expect(await client.revalidate()).toBe(false);
});
