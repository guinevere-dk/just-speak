import { GatewayError } from '../../src/ai/contracts/gatewayError';
import { FirebaseAdminApp, FirebaseAdminSdk, firebaseTokenVerifierFromEnv } from '../../src/server/accounts/firebaseTokenVerifier';

// Entirely offline synthetic SDK seam: no JWT decoding/signature implementation,
// real token, credential, file, ambient environment or provider request exists.
const project = 'synthetic-project';
const timestamp = 1801632000000;
const nowSeconds = timestamp / 1000;
const claims = () => ({ iss: `https://securetoken.google.com/${project}`, aud: project,
  uid: 'synthetic-uid', sub: 'synthetic-uid', exp: nowSeconds + 3600,email_verified:true,
  iat: nowSeconds - 10, auth_time: nowSeconds - 120, firebase: { sign_in_provider: 'password' } });
const configured = { VERORY_ACCOUNT_AUTH_ENABLED: '1', FIREBASE_PROJECT_ID: project };
function fixture(env: Record<string, string | undefined> = configured) {
  const verifyIdToken = jest.fn<Promise<unknown>, [string, true]>(async () => claims());
  const apps: FirebaseAdminApp[] = [];
  const sdk: FirebaseAdminSdk = {
    getApps: jest.fn(() => apps), applicationDefault: jest.fn(() => Object.freeze({ kind: 'synthetic-adc-seam' })),
    initializeApp: jest.fn((options, name) => { const app = { name, options: { projectId: options.projectId } }; apps.push(app); return app; }),
    getAuth: jest.fn(() => ({ verifyIdToken })),
  };
  const load = jest.fn(() => sdk);
  let clock = timestamp;
  const verifier = firebaseTokenVerifierFromEnv(env, load, () => clock);
  return { verifier, load, sdk, apps, verifyIdToken, setClock: (value: number) => { clock = value; } };
}
const syntheticToken = 'synthetic-opaque-sdk-input';
const code = (value: unknown) => expect(value).toBeInstanceOf(GatewayError);

describe('official Firebase Admin token verifier offline contract', () => {
  test.each([false,undefined,'true',1])('server requires the SDK-verified boolean email claim %s',async verified=>{
    const {verifier,verifyIdToken}=fixture();verifyIdToken.mockResolvedValue({...claims(),email_verified:verified});
    await expect(verifier!.verify(syntheticToken)).rejects.toMatchObject({code:'AUTH_EMAIL_UNVERIFIED',status:403});
    expect(verifyIdToken).toHaveBeenCalledWith(syntheticToken,true);
  });
  test('verification revocation after a valid request cannot reuse an earlier verified result',async()=>{
    const {verifier,verifyIdToken}=fixture();await verifier!.verify(syntheticToken);
    verifyIdToken.mockResolvedValue({...claims(),email_verified:false});await expect(verifier!.verify(syntheticToken)).rejects.toMatchObject({code:'AUTH_EMAIL_UNVERIFIED'});
    verifyIdToken.mockResolvedValue(claims());await expect(verifier!.verify(syntheticToken)).resolves.toMatchObject({subject:'synthetic-uid'});expect(verifyIdToken).toHaveBeenCalledTimes(3);
  });
  test.each([{}, { FIREBASE_PROJECT_ID: project }, { ...configured, VERORY_ACCOUNT_AUTH_ENABLED: '0' },
    { ...configured, VERORY_ACCOUNT_AUTH_ENABLED: 'true' }, { VERORY_ACCOUNT_AUTH_ENABLED: '1' },
    { ...configured, FIREBASE_PROJECT_ID: '' }, { ...configured, FIREBASE_PROJECT_ID: ' bad-project' },
    { ...configured, FIREBASE_PROJECT_ID: 'project/url' }, { ...configured, FIREBASE_PROJECT_ID: 'CAPITAL-project' },
    { ...configured, FIREBASE_AUTH_EMULATOR_HOST: 'synthetic-emulator.invalid:9099' },
    { ...configured, FIREBASE_AUTH_EMULATOR_HOST: '' }])('disabled/incomplete/emulator config %# never loads SDK', env => {
    const { verifier, load, sdk } = fixture(env);
    expect(verifier).toBeUndefined(); expect(load).not.toHaveBeenCalled();
    expect(sdk.applicationDefault).not.toHaveBeenCalled(); expect(sdk.initializeApp).not.toHaveBeenCalled();
  });
  test('factory is lazy and initializes named project with runtime ADC only on valid input', async () => {
    const { verifier, load, sdk } = fixture();
    expect(load).not.toHaveBeenCalled();
    await expect(verifier!.verify('')).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    await expect(verifier!.verify(' leading-space')).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    await expect(verifier!.verify('x'.repeat(16385))).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    expect(load).not.toHaveBeenCalled();
    const identity = await verifier!.verify(syntheticToken);
    expect(sdk.applicationDefault).toHaveBeenCalledTimes(1);
    expect(sdk.initializeApp).toHaveBeenCalledWith({ projectId: project, credential: { kind: 'synthetic-adc-seam' } },
      `verory-account-auth-${project}`);
    expect(identity).toEqual({ issuer: claims().iss, subject: 'synthetic-uid', provider: 'firebase',
      expiresAtMs: (nowSeconds + 3600) * 1000, authenticatedAtMs: (nowSeconds - 120) * 1000 });
    expect(Object.isFrozen(identity)).toBe(true);
  });
  test('every repeated/concurrent verification calls SDK revocation checking, without token cache', async () => {
    const { verifier, verifyIdToken, load } = fixture();
    await Promise.all([verifier!.verify(syntheticToken), verifier!.verify(syntheticToken)]);
    await verifier!.verify(syntheticToken);
    expect(verifyIdToken.mock.calls).toEqual([[syntheticToken, true], [syntheticToken, true], [syntheticToken, true]]);
    expect(load).toHaveBeenCalledTimes(1);
  });
  test('deleted/disabled/revoked users cannot reuse a previously accepted token', async () => {
    const { verifier, verifyIdToken } = fixture();
    await verifier!.verify(syntheticToken);
    for (const sdkCode of ['auth/id-token-revoked', 'auth/user-disabled', 'auth/user-not-found']) {
      verifyIdToken.mockRejectedValueOnce({ code: sdkCode, message: 'synthetic diagnostic never exposed' });
      await expect(verifier!.verify(syntheticToken)).rejects.toMatchObject({ code: 'AUTH_REVOKED' });
    }
    expect(verifyIdToken).toHaveBeenCalledTimes(4);
  });
  test.each([['auth/id-token-expired', 'AUTH_EXPIRED'], ['auth/invalid-id-token', 'AUTH_INVALID'],
    ['auth/invalid-credential', 'AUTH_INVALID'], ['auth/internal-error', 'AUTH_INVALID'], ['unknown', 'AUTH_INVALID']])(
    'SDK %s becomes safe %s without diagnostic/error cause', async (sdkCode, expected) => {
      const { verifier, verifyIdToken } = fixture();
      verifyIdToken.mockRejectedValueOnce({ code: sdkCode, message: 'synthetic diagnostic never exposed', extra: syntheticToken });
      try { await verifier!.verify(syntheticToken); throw Error('Unexpected acceptance'); }
      catch (error) {
        code(error); expect(error).toMatchObject({ code: expected });
        expect(JSON.stringify(error)).not.toContain('synthetic');
        expect((error as Error).message).not.toContain(syntheticToken);
      }
    });
  test.each([
    undefined, null, [], {}, { ...claims(), iss: 'https://wrong-issuer.invalid' },
    { ...claims(), aud: 'other-project' }, { ...claims(), uid: 'other-uid' },
    { ...claims(), uid: '', sub: '' }, { ...claims(), uid: 'x'.repeat(129), sub: 'x'.repeat(129) },
    { ...claims(), uid: 'synthetic\nuid', sub: 'synthetic\nuid' },
    { ...claims(), uid: 'synthetic\u0085uid', sub: 'synthetic\u0085uid' },
    { ...claims(), uid: ' synthetic', sub: ' synthetic' },
    { ...claims(), uid: 7, sub: 7 }, { ...claims(), exp: Infinity }, { ...claims(), exp: 'later' },
    { ...claims(), exp: Number.MAX_SAFE_INTEGER }, { ...claims(), iat: nowSeconds + 1 },
    { ...claims(), iat: nowSeconds - 0.5 }, { ...claims(), auth_time: nowSeconds + 1 },
    { ...claims(), auth_time: nowSeconds - 1 }, { ...claims(), auth_time: 0 },
    { ...claims(), iat: -10 }, { ...claims(), exp: nowSeconds - 100 },
    { ...claims(), firebase: null }, { ...claims(), firebase: [] },
    { ...claims(), firebase: { sign_in_provider: 'anonymous' } },
    { ...claims(), firebase: { sign_in_provider: 'custom' } },
    { ...claims(), firebase: { sign_in_provider: 'phone' } },
    { ...claims(), firebase: { sign_in_provider: 'password', tenant: 'synthetic-tenant' } },
    { ...claims(), firebase: { sign_in_provider: 'password', tenant: null } },
    { ...claims(), firebase: { sign_in_provider: 'password', tenant_id: 'synthetic-tenant' } },
    { ...claims(), tenant_id: 'synthetic-tenant' },
  ])('rejects malformed/wrong-policy verified SDK claims %#', async decoded => {
    const { verifier, verifyIdToken } = fixture(); verifyIdToken.mockResolvedValueOnce(decoded);
    await expect(verifier!.verify(syntheticToken)).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    expect(verifyIdToken).toHaveBeenCalledWith(syntheticToken, true);
  });
  test('Google is denied by default and accepted only with explicit public flag', async () => {
    const google = { ...claims(), firebase: { sign_in_provider: 'google.com' } };
    const disabled = fixture(); disabled.verifyIdToken.mockResolvedValueOnce(google);
    await expect(disabled.verifier!.verify(syntheticToken)).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    const enabled = fixture({ ...configured, VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED: '1' });
    enabled.verifyIdToken.mockResolvedValueOnce(google);
    await expect(enabled.verifier!.verify(syntheticToken)).resolves.toMatchObject({ subject: google.uid, provider: 'firebase' });
  });
  test('project/provider policy is captured; mutation of public env cannot enable Google/change issuer', async () => {
    const env = { ...configured, VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED: '0' };
    const { verifier, verifyIdToken } = fixture(env);
    env.FIREBASE_PROJECT_ID = 'different-project'; env.VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED = '1';
    verifyIdToken.mockResolvedValueOnce({ ...claims(), firebase: { sign_in_provider: 'google.com' } });
    await expect(verifier!.verify(syntheticToken)).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    await expect(verifier!.verify(syntheticToken)).resolves.toMatchObject({ issuer: claims().iss });
  });
  test('expiry is evaluated after SDK await and exact expiry boundary is rejected', async () => {
    const { verifier, verifyIdToken, setClock } = fixture();
    verifyIdToken.mockImplementationOnce(async () => { setClock((nowSeconds + 3600) * 1000); return claims(); });
    await expect(verifier!.verify(syntheticToken)).rejects.toMatchObject({ code: 'AUTH_EXPIRED' });
  });
  test('invalid clock fails closed', async () => {
    const { verifier, setClock } = fixture(); setClock(NaN);
    await expect(verifier!.verify(syntheticToken)).rejects.toMatchObject({ code: 'AUTH_INVALID' });
  });
  test('existing correct named app is reused without ADC creation', async () => {
    const { verifier, sdk, apps } = fixture();
    apps.push({ name: `verory-account-auth-${project}`, options: { projectId: project } });
    await verifier!.verify(syntheticToken);
    expect(sdk.applicationDefault).not.toHaveBeenCalled(); expect(sdk.initializeApp).not.toHaveBeenCalled();
  });
  test('same-name wrong project cannot supply account verifier', async () => {
    const { verifier, sdk, apps } = fixture();
    apps.push({ name: `verory-account-auth-${project}`, options: { projectId: 'other-project' } });
    await expect(verifier!.verify(syntheticToken)).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    expect(sdk.getAuth).not.toHaveBeenCalled(); expect(sdk.applicationDefault).not.toHaveBeenCalled();
  });
  test('SDK loader/ADC failure is safe and initialization retries without accepting identity', async () => {
    const { verifier, sdk, verifyIdToken } = fixture();
    (sdk.applicationDefault as jest.Mock).mockImplementationOnce(() => { throw Error('synthetic credential diagnostic'); });
    await expect(verifier!.verify(syntheticToken)).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    expect(verifyIdToken).not.toHaveBeenCalled();
    await expect(verifier!.verify(syntheticToken)).resolves.toMatchObject({ subject: 'synthetic-uid' });
  });
  test('email and grant-like claims have no effect on verified account identity', async () => {
    const { verifier, verifyIdToken } = fixture();
    verifyIdToken.mockResolvedValueOnce({ ...claims(), email: 'reviewer@example.invalid', reviewer: true, admin: true });
    const identity = await verifier!.verify(syntheticToken);
    expect(identity).toEqual({ issuer: claims().iss, subject: claims().uid, provider: 'firebase',
      expiresAtMs: claims().exp * 1000, authenticatedAtMs: claims().auth_time * 1000 });
    expect(Object.keys(identity)).toEqual(['issuer', 'subject', 'provider', 'expiresAtMs', 'authenticatedAtMs']);
  });
});
