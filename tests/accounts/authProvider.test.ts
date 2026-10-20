import { AccountAuthError } from '../../src/accounts/authProvider';
import { AuthEvents, createFirebaseAuthProvider, NativeAccountAuth } from '../../src/accounts/firebaseAuthProvider';

// All identities, tokens and UI inputs below are synthetic. No Firebase project,
// user, provider network request or persisted credential is used by these tests.
const a = { issuer: 'https://securetoken.google.com/synthetic-project', subject: 'synthetic-a', email: 'a@example.invalid',emailVerified:true,providers:['password'] };
const b = { ...a, subject: 'synthetic-b', email: a.email };
const input = () => ['synthetic', 'input'].join('-');
function fixture() {
  let listener: ((account: unknown) => void) | undefined;
  const unsubscribe = jest.fn(() => { listener = undefined; });
  const events: AuthEvents = { subscribe: jest.fn(callback => { listener = callback; return unsubscribe; }) };
  const native: NativeAccountAuth = {
    configured: jest.fn(async () => true), current: jest.fn(async () => a),
    signInEmail: jest.fn(async () => a), signInGoogle: jest.fn(async () => a),
    signUpEmail:jest.fn(async()=>({...a,emailVerified:false})),sendEmailVerification:jest.fn(async()=>{}),reloadCurrent:jest.fn(async()=>a),
    sendPasswordResetEmail:jest.fn(async()=>{}),reauthenticateEmail:jest.fn(async()=>a),linkGoogle:jest.fn(async()=>({...a,providers:['password','google.com']})),
    signOut: jest.fn(async () => undefined), getIdToken: jest.fn(async () => 'synthetic-opaque-token'),
  };
  return { native, provider: createFirebaseAuthProvider(native, events), events, unsubscribe,
    emit: (value: unknown) => listener?.(value) };
}
const deferred = <T>() => {
  let resolve!: (value: T) => void, reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

describe('Firebase SDK auth adapter offline boundaries', () => {
  test('signup does not dispatch email automatically; verification refresh and reset use explicit SDK actions',async()=>{
    const {native,provider}=fixture();const created=await provider.signUpEmail(' a@example.invalid ',input());
    expect(created.emailVerified).toBe(false);expect(native.sendEmailVerification).not.toHaveBeenCalled();
    native.current=jest.fn(async()=>created);await expect(provider.getIdToken()).rejects.toMatchObject({code:'AUTH_EMAIL_UNVERIFIED'});expect(native.getIdToken).not.toHaveBeenCalled();
    await provider.sendEmailVerification();expect(native.sendEmailVerification).toHaveBeenCalledTimes(1);
    expect(await provider.reloadCurrent()).toEqual(a);await provider.sendPasswordResetEmail(' a@example.invalid ');expect(native.sendPasswordResetEmail).toHaveBeenCalledWith('a@example.invalid');
  });
  test.each([false,undefined,'true'])('a missing/false/nonboolean bridge verification bit denies protected credentials %s',async verified=>{
    const {native,provider}=fixture();native.current=jest.fn(async()=>({...a,emailVerified:verified}));await expect(provider.getIdToken()).rejects.toMatchObject({code:'AUTH_EMAIL_UNVERIFIED'});expect(native.getIdToken).not.toHaveBeenCalled();
  });
  test('explicit Google credential linking preserves UID; a collision never merges matching emails',async()=>{
    const {native,provider}=fixture();await provider.reauthenticateEmail(input());expect(native.reauthenticateEmail).toHaveBeenCalledWith(input());
    expect(await provider.linkGoogle()).toMatchObject({subject:a.subject,providers:['password','google.com']});
    native.linkGoogle=jest.fn(async()=>b);await expect(provider.linkGoogle()).rejects.toMatchObject({code:'AUTH_ACCOUNT_CONFLICT'});
    native.linkGoogle=jest.fn(async()=>{throw {code:'AUTH_ACCOUNT_CONFLICT',privateDiagnostic:input()};});await expect(provider.linkGoogle()).rejects.toEqual(new AccountAuthError('AUTH_ACCOUNT_CONFLICT'));
  });
  test('logout fences verification refresh and explicit credential linking results',async()=>{
    const {native,provider}=fixture();const pending=deferred<unknown>();native.reloadCurrent=jest.fn(()=>pending.promise);
    const refresh=provider.reloadCurrent(),denied=expect(refresh).rejects.toMatchObject({code:'AUTH_SESSION_STALE'});await tick();await provider.signOut();pending.resolve(a);await denied;
    const linkPending=deferred<unknown>();native.linkGoogle=jest.fn(()=>linkPending.promise);
    const linking=provider.linkGoogle(),linkDenied=expect(linking).rejects.toMatchObject({code:'AUTH_SESSION_STALE'});await tick();await provider.signOut();linkPending.resolve(a);await linkDenied;
  });
  test('weak signup and unverified Google linking stop before native account mutations',async()=>{
    const {native,provider}=fixture();await expect(provider.signUpEmail('a@example.invalid','short')).rejects.toMatchObject({code:'AUTH_WEAK_PASSWORD'});expect(native.signUpEmail).not.toHaveBeenCalled();
    native.current=jest.fn(async()=>({...a,emailVerified:false}));await expect(provider.linkGoogle()).rejects.toMatchObject({code:'AUTH_EMAIL_UNVERIFIED'});expect(native.linkGoogle).not.toHaveBeenCalled();
  });
  test('missing native module has no identity fallback', async () => {
    const provider = createFirebaseAuthProvider();
    expect(await provider.configured()).toBe(false);
    await expect(provider.current()).rejects.toMatchObject({ code: 'AUTH_NOT_CONFIGURED' });
    await expect(provider.signInEmail('a@example.invalid', input())).rejects.toMatchObject({ code: 'AUTH_NOT_CONFIGURED' });
    await expect(provider.signInGoogle()).rejects.toMatchObject({ code: 'AUTH_NOT_CONFIGURED' });
    await expect(provider.getIdToken()).rejects.toMatchObject({ code: 'AUTH_NOT_CONFIGURED' });
    await expect(provider.signOut()).resolves.toBeUndefined();
  });
  test('configured false prevents all SDK auth calls', async () => {
    const { native, provider } = fixture();
    native.configured = jest.fn(async () => false);
    expect(await provider.configured()).toBe(false);
    await expect(provider.current()).rejects.toMatchObject({ code: 'AUTH_NOT_CONFIGURED' });
    await expect(provider.signInEmail('a@example.invalid', input())).rejects.toMatchObject({ code: 'AUTH_NOT_CONFIGURED' });
    await expect(provider.signInGoogle()).rejects.toMatchObject({ code: 'AUTH_NOT_CONFIGURED' });
    expect(native.current).not.toHaveBeenCalled();
    expect(native.signInEmail).not.toHaveBeenCalled();
    expect(native.signInGoogle).not.toHaveBeenCalled();
  });
  test('identity is immutable project+UID; equal email does not merge accounts', async () => {
    const { native, provider } = fixture();
    const current = await provider.current();
    expect(Object.isFrozen(current)).toBe(true);
    native.current = jest.fn(async () => b);
    const next = await provider.current();
    expect(next?.email).toBe(current?.email);
    expect(next?.subject).not.toBe(current?.subject);
  });
  test.each([undefined, {}, { ...a, issuer: 'https://wrong-provider.invalid' }, { ...a, subject: '' },
    { ...a, subject: 'bad\nuid' }, { ...a, email: 7 }])('rejects malformed bridge identity %#', async value => {
    const { native, provider } = fixture();
    native.current = jest.fn(async () => value);
    await expect(provider.current()).rejects.toMatchObject({ code: 'AUTH_FAILED' });
  });
  test('SDK sign-in receives transient UI input and token refresh remains SDK-controlled', async () => {
    const { native, provider } = fixture();
    const transient = input();
    expect(await provider.signInEmail(' a@example.invalid ', transient)).toEqual(a);
    expect(native.signInEmail).toHaveBeenCalledWith('a@example.invalid', transient);
    expect(await provider.getIdToken(true)).toBe('synthetic-opaque-token');
    expect(native.getIdToken).toHaveBeenCalledWith(true);
    expect(await provider.getIdToken()).toBe('synthetic-opaque-token');
    expect(native.getIdToken).toHaveBeenLastCalledWith(false);
    expect(native.getIdToken).toHaveBeenCalledTimes(2);
  });
  test('Google follows native SDK and preserves separate unavailable configuration error', async () => {
    const { native, provider } = fixture();
    expect(await provider.signInGoogle()).toEqual(a);
    native.signInGoogle = jest.fn(async () => { throw { code: 'AUTH_GOOGLE_NOT_CONFIGURED' }; });
    await expect(provider.signInGoogle()).rejects.toMatchObject({ code: 'AUTH_GOOGLE_NOT_CONFIGURED' });
  });
  test.each(['resolve', 'reject'] as const)('logout immediately notifies null and rejects late login %s', async settle => {
    const { native, provider } = fixture();
    const pending = deferred<unknown>(), cleanup = deferred<void>(), observer = jest.fn();
    native.signInEmail = jest.fn(() => pending.promise);
    native.signOut = jest.fn(() => cleanup.promise);
    provider.onAuthChanged(observer);
    const login = provider.signInEmail('a@example.invalid', input());
    const rejected = expect(login).rejects.toMatchObject({ code: 'AUTH_SESSION_STALE' });
    await tick();
    const logout = provider.signOut();
    expect(observer).toHaveBeenLastCalledWith(null);
    if (settle === 'resolve') pending.resolve(a); else pending.reject(Error('synthetic diagnostic'));
    await rejected;
    cleanup.resolve(); await logout;
  });
  test('concurrent sign-in is blocked while previous SDK request remains pending', async () => {
    const { native, provider } = fixture();
    const pending = deferred<unknown>(); native.signInGoogle = jest.fn(() => pending.promise);
    const login = provider.signInGoogle(); await tick();
    await expect(provider.signInEmail('b@example.invalid', input())).rejects.toMatchObject({ code: 'AUTH_BUSY' });
    expect(native.signInEmail).not.toHaveBeenCalled();
    pending.resolve(a); await login;
  });
  test('SDK external logout invalidates in-flight token and current-user requests', async () => {
    const { native, provider, emit } = fixture();
    provider.onAuthChanged(jest.fn()); emit(a);
    const pendingToken = deferred<string>(), pendingCurrent = deferred<unknown>();
    native.getIdToken = jest.fn(() => pendingToken.promise);
    native.current = jest.fn(() => pendingCurrent.promise);
    const token = provider.getIdToken(), current = provider.current();
    const tokenRejected = expect(token).rejects.toMatchObject({ code: 'AUTH_SESSION_STALE' });
    const currentRejected = expect(current).rejects.toMatchObject({ code: 'AUTH_SESSION_STALE' });
    await tick(); emit(null);
    pendingToken.resolve('synthetic-opaque-token'); pendingCurrent.resolve(a);
    await Promise.all([tokenRejected, currentRejected]);
  });
  test('initial SDK restoration event does not invalidate matching current request', async () => {
    const { native, provider, emit } = fixture();
    provider.onAuthChanged(jest.fn());
    const pending = deferred<unknown>(); native.current = jest.fn(() => pending.promise);
    const restored = provider.current(); await tick(); emit(a); pending.resolve(a);
    await expect(restored).resolves.toEqual(a);
  });
  test('external account switch invalidates old requests and observers are released', async () => {
    const { native, provider, emit, events, unsubscribe } = fixture();
    const first = jest.fn(), second = jest.fn();
    const removeFirst = provider.onAuthChanged(first), removeSecond = provider.onAuthChanged(second);
    emit(a);
    const pending = deferred<string>(); native.getIdToken = jest.fn(() => pending.promise);
    const token = provider.getIdToken(), rejected = expect(token).rejects.toMatchObject({ code: 'AUTH_SESSION_STALE' });
    await tick(); emit(b); pending.resolve('synthetic-opaque-token'); await rejected;
    expect(first).toHaveBeenLastCalledWith(b);
    expect(events.subscribe).toHaveBeenCalledTimes(1);
    removeFirst(); expect(unsubscribe).not.toHaveBeenCalled();
    removeSecond(); expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
  test('unexpected errors expose only safe code and observer failure does not block other observers', async () => {
    const { native, provider, emit } = fixture();
    native.signInGoogle = jest.fn(async () => { throw Error('synthetic native diagnostic'); });
    await expect(provider.signInGoogle()).rejects.toEqual(new AccountAuthError('AUTH_FAILED'));
    provider.onAuthChanged(() => { throw Error('observer failed'); });
    const second = jest.fn(); provider.onAuthChanged(second); emit({ ...a, issuer: 'bad' });
    expect(second).toHaveBeenLastCalledWith(null);
    expect(await createFirebaseAuthProvider({ ...native, configured: async () => { throw Error('offline'); } }).configured()).toBe(false);
  });
});

test('cached native identity replaces redundant forced current calls around one explicit token refresh',async()=>{
 const {native,provider}=fixture();native.currentIdentity=jest.fn(async()=>a);
 expect(await provider.currentIdentity!()).toEqual(a);expect(await provider.getIdToken(true)).toBe('synthetic-opaque-token');
 expect(native.current).not.toHaveBeenCalled();expect(native.currentIdentity).toHaveBeenCalledTimes(3);expect(native.getIdToken).toHaveBeenCalledTimes(1);
});
test('account switch during explicit token refresh rejects token even without an observer',async()=>{
 const {native}=fixture();let identity=a;native.currentIdentity=jest.fn(async()=>identity);native.getIdToken=jest.fn(async()=>{identity=b;return 'synthetic-opaque-token';});
 await expect(createFirebaseAuthProvider(native).getIdToken(true)).rejects.toMatchObject({code:'AUTH_SESSION_STALE'});
});
test('authorized Google path never falls back to general Google selection or provider linking',async()=>{
 const {native,provider}=fixture();await expect(provider.signInGoogleAuthorized!()).rejects.toMatchObject({code:'AUTH_GOOGLE_NOT_CONFIGURED'});
 expect(native.signInGoogle).not.toHaveBeenCalled();expect(native.linkGoogle).not.toHaveBeenCalled();
 native.signInGoogleAuthorized=jest.fn(async()=>({...a,providers:['google.com']}));expect((await provider.signInGoogleAuthorized!()).providers).toEqual(['google.com']);expect(native.signInGoogleAuthorized).toHaveBeenCalledTimes(1);
});
test('authorized Google cancellation remains safe and does not initiate another selection',async()=>{
 const {native,provider}=fixture();native.signInGoogleAuthorized=jest.fn(async()=>{throw {code:'AUTH_CANCELLED',message:'synthetic-private-diagnostic'};});
 await expect(provider.signInGoogleAuthorized!()).rejects.toEqual(new AccountAuthError('AUTH_CANCELLED'));expect(native.signInGoogle).not.toHaveBeenCalled();
});

test('SDK display name is cosmetic, bounded and never substituted for provider identity',async()=>{
 const {native,provider}=fixture();native.current=jest.fn(async()=>({...a,displayName:'  테스트 닉네임  '}));
 const current=await provider.current();expect(current?.displayName).toBe('테스트 닉네임');expect(current?.issuer).toBe(a.issuer);expect(current?.subject).toBe(a.subject);
 native.current=jest.fn(async()=>({...a,displayName:'x'.repeat(100)+'\n'}));expect((await provider.current())?.displayName).toHaveLength(80);
 native.current=jest.fn(async()=>({...a,displayName:42}));expect((await provider.current())?.displayName).toBeUndefined();
});


test('native network failures remain sanitized retry errors without adapter sign-out',async()=>{
 const {native,provider}=fixture();native.current=jest.fn(async()=>{throw {code:'AUTH_NETWORK_ERROR',privateDiagnostic:'synthetic-private-detail'};});
 await expect(provider.current()).rejects.toEqual(new AccountAuthError('AUTH_NETWORK_ERROR'));expect(native.signOut).not.toHaveBeenCalled();
});

test.each([7,129])('signup length %s is rejected before any native account mutation',async length=>{
 const {native,provider}=fixture();await expect(provider.signUpEmail('a@example.invalid','x'.repeat(length))).rejects.toMatchObject({code:'AUTH_WEAK_PASSWORD'});expect(native.signUpEmail).not.toHaveBeenCalled();
});
test.each(['a! 12345','x'.repeat(128)])('signup keeps valid length boundaries and input characters unchanged',async password=>{
 const {native,provider}=fixture();await provider.signUpEmail('a@example.invalid',password);expect(native.signUpEmail).toHaveBeenCalledWith('a@example.invalid',password);
});
