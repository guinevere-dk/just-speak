import { generateKeyPairSync, verify } from 'crypto';
import http from 'http';
import { firebaseTokenVerifierFromEnv, FirebaseAdminSdk } from '../../src/server/accounts/firebaseTokenVerifier';
import {
  createAppleClientSecretJwt,
  createAppleTokenRevoker,
  createAppleTokenRevokerFromEnv,
} from '../../src/server/accounts/appleTokenRevoker';
import { createAccountRouteHandler } from '../../src/server/accounts/accountRoutes';
import type { AccountSessionService } from '../../src/server/accounts/accountSessionService';
import type { SqliteAccountDeletionRequests } from '../../src/server/accounts/accountDeletionRequests';

function makeSdk(signInProvider: string, nowSec: number): () => FirebaseAdminSdk {
  const auth = {
    verifyIdToken: async () => ({
      iss: 'https://securetoken.google.com/verory',
      aud: 'verory',
      uid: 'apple-user-123',
      sub: 'apple-user-123',
      iat: nowSec - 10,
      auth_time: nowSec - 10,
      exp: nowSec + 3600,
      email_verified: true,
      firebase: { sign_in_provider: signInProvider },
    }),
  };
  return () => ({
    getApps: () => [],
    applicationDefault: () => ({}),
    initializeApp: (_opts, name) => ({ name, options: { projectId: 'verory' } }),
    getAuth: () => auth,
  });
}

describe('Apple auth provider gating and token revocation', () => {
  test('firebaseTokenVerifier allows apple.com only when VERORY_APPLE_ACCOUNT_AUTH_ENABLED=1', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const disabled = firebaseTokenVerifierFromEnv(
      {
        VERORY_ACCOUNT_AUTH_ENABLED: '1',
        FIREBASE_PROJECT_ID: 'verory',
        VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED: '1',
      },
      makeSdk('apple.com', nowSec),
      () => nowSec * 1000
    )!;
    await expect(disabled.verify('tok-apple')).rejects.toMatchObject({ code: 'AUTH_INVALID' });

    const enabled = firebaseTokenVerifierFromEnv(
      {
        VERORY_ACCOUNT_AUTH_ENABLED: '1',
        FIREBASE_PROJECT_ID: 'verory',
        VERORY_APPLE_ACCOUNT_AUTH_ENABLED: '1',
      },
      makeSdk('apple.com', nowSec),
      () => nowSec * 1000
    )!;
    const identity = await enabled.verify('tok-apple');
    expect(identity.subject).toBe('apple-user-123');
    expect(identity.issuer).toBe('https://securetoken.google.com/verory');
  });

  test('appleTokenRevoker creates valid ES256 client_secret JWT and calls token+revoke', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    const config = {
      teamId: 'WS8J5JDJ4V',
      keyId: 'KEYID12345',
      bundleId: 'com.maeilopic.app',
      privateKeyPem,
    };
    const jwt = createAppleClientSecretJwt(config, 1_700_000_000_000);
    const [h, p, s] = jwt.split('.');
    expect(verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))).toBe(true);
    expect(JSON.parse(Buffer.from(h, 'base64url').toString('utf8'))).toMatchObject({
      alg: 'ES256',
      kid: 'KEYID12345',
    });
    expect(JSON.parse(Buffer.from(p, 'base64url').toString('utf8'))).toMatchObject({
      iss: 'WS8J5JDJ4V',
      aud: 'https://appleid.apple.com',
      sub: 'com.maeilopic.app',
    });

    const calls: Array<{ url: string; body: string }> = [];
    const revoker = createAppleTokenRevoker(
      config,
      async (url, init) => {
        calls.push({ url: String(url), body: String(init?.body ?? '') });
        if (String(url).endsWith('/auth/token')) {
          return new Response(JSON.stringify({ refresh_token: 'rt_test_123' }), { status: 200 });
        }
        return new Response('', { status: 200 });
      },
      () => 1_700_000_000_000
    );
    await revoker.revokeAuthorizationCode('auth_code_xyz');
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe('https://appleid.apple.com/auth/token');
    expect(calls[0].body).toContain('code=auth_code_xyz');
    expect(calls[1].url).toBe('https://appleid.apple.com/auth/revoke');
    expect(calls[1].body).toContain('token=rt_test_123');
    expect(calls[1].body).toContain('token_type_hint=refresh_token');

    expect(createAppleTokenRevokerFromEnv({})).toBeUndefined();
    expect(
      createAppleTokenRevokerFromEnv({
        VERORY_APPLE_TEAM_ID: 'WS8J5JDJ4V',
        VERORY_APPLE_KEY_ID: 'KEYID12345',
        VERORY_APPLE_PRIVATE_KEY: privateKeyPem.replace(/\n/g, '\\n'),
      })
    ).toBeDefined();
  });

  test('/api/v1/account/deletion/request handles optional appleAuthorizationCode and fails closed when unconfigured', async () => {
    const mockService = {
      authenticate: async () => ({
        principal: { account: { identity: { accountId: 'acc_1' } } },
        assertCurrent: () => {},
        dispose: () => {},
      }),
    } as unknown as AccountSessionService;
    const requested: string[] = [];
    const mockDeletions = {
      request: () => {
        requested.push('acc_1');
        return { requestId: 'adr_00000000-0000-4000-8000-000000000001', status: 'requested', requestedAtMs: Date.now() };
      },
    } as unknown as SqliteAccountDeletionRequests;

    const sendReq = async (handler: ReturnType<typeof createAccountRouteHandler>, body: unknown) => {
      const server = http.createServer((req, res) => void handler(req, res));
      await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
      const port = (server.address() as { port: number }).port;
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/account/deletion/request`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            authorization: 'Bearer jmb_test',
            'x-verory-account-session': 'sess',
            'x-verory-firebase-token': 'fb',
          },
          body: JSON.stringify(body),
        });
        return { status: res.status, json: await res.json() };
      } finally {
        await new Promise<void>(r => server.close(() => r()));
      }
    };

    // Without revoker configured: plain deletion succeeds, appleAuthorizationCode fails closed 503.
    const noRevoker = createAccountRouteHandler(mockService, undefined, mockDeletions);
    const plain = await sendReq(noRevoker, { confirmed: true });
    expect(plain.status).toBe(202);
    expect(requested).toHaveLength(1);

    const blocked = await sendReq(noRevoker, { confirmed: true, appleAuthorizationCode: 'code_123' });
    expect(blocked.status).toBe(503);
    expect(requested).toHaveLength(1);

    // With revoker configured: revokes before recording deletion.
    const revokedCodes: string[] = [];
    const withRevoker = createAccountRouteHandler(mockService, undefined, mockDeletions, undefined, undefined, {
      revokeAuthorizationCode: async code => {
        revokedCodes.push(code);
      },
    });
    const ok = await sendReq(withRevoker, { confirmed: true, appleAuthorizationCode: 'code_456' });
    expect(ok.status).toBe(202);
    expect(revokedCodes).toEqual(['code_456']);
    expect(requested).toHaveLength(2);
  });
});
