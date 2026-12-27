import { createHash, sign, verify, X509Certificate } from 'crypto';
import { readFileSync } from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import { isAccountBinding, isAppleAccountToken, isAppleJwsToken } from '../../commerce/billing/contracts';
import { storeProduct } from '../../commerce/billing/creditPacks';
import { APPLE_ROOT_CA_G3_PEM } from '../certs/appleRootCaG3';
import { readBoundedBody } from '../betaRequest';
import type { SqliteCreditPackLedger } from './creditPackLedger';
import type { SqliteStoreEntitlements } from './storeEntitlementsLedger';

export const APPLE_BUNDLE_ID = 'com.maeilopic.app';

export interface AppleVerifiedTransaction {
  readonly purchaseRef: string;
  readonly transactionId: string;
  readonly productId: string;
  readonly purchaseDate: number;
  readonly environment: 'Production' | 'Sandbox';
  readonly purchaseOrigin: 'real' | 'test';
  readonly consumable: boolean;
}

export interface AppleAppStoreApiConfig {
  readonly keyId: string;
  readonly issuerId: string;
  readonly privateKeyPem: string;
  readonly bundleId?: string;
}

export interface AppleAppStoreApiClient {
  getTransactionInfo(
    transactionId: string,
    environment: 'Production' | 'Sandbox'
  ): Promise<{ signedTransactionInfo: string }>;
}

export function applePurchaseReference(transactionId: string): string {
  if (typeof transactionId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(transactionId)) {
    throw Error('INVALID_PURCHASE_TOKEN');
  }
  return 'apple_' + createHash('sha256').update(transactionId, 'utf8').digest('hex');
}

/** Deterministic RFC 4122 UUID derived from the server-owned obfuscated account binding. */
export function appleAccountTokenFromBinding(obfuscatedAccountId: string): string {
  if (!isAccountBinding(obfuscatedAccountId)) {
    throw Error('BILLING_CONFIGURATION_INVALID');
  }
  const digest = createHash('sha256')
    .update(`verory:apple-account-token:v1:${obfuscatedAccountId}`, 'utf8')
    .digest();
  const bytes = Buffer.from(digest.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  let text: string;
  try {
    text = Buffer.from(segment, 'base64url').toString('utf8');
  } catch {
    throw Error('APPLE_JWS_INVALID');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw Error('APPLE_JWS_INVALID');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw Error('APPLE_JWS_INVALID');
  }
  return parsed as Record<string, unknown>;
}

/** Verifies an Apple-signed JWS using its x5c chain anchored to Apple Root CA - G3 and ES256 ieee-p1363. */
export function verifyAppleSignedJws<T = Record<string, unknown>>(
  jws: string,
  options?: { rootCaPem?: string; now?: () => number }
): T {
  if (!isAppleJwsToken(jws)) {
    throw Error('APPLE_JWS_INVALID');
  }
  const parts = jws.split('.');
  if (parts.length !== 3) {
    throw Error('APPLE_JWS_INVALID');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  if (header.alg !== 'ES256' || !Array.isArray(header.x5c)) {
    throw Error('APPLE_JWS_INVALID');
  }
  const x5c = header.x5c;
  if (x5c.length < 1 || x5c.length > 5 || !x5c.every(item => typeof item === 'string' && item.length > 0 && item.length <= 8192)) {
    throw Error('APPLE_CERT_CHAIN_INVALID');
  }

  let rootCert: X509Certificate;
  let certs: X509Certificate[];
  try {
    rootCert = new X509Certificate(options?.rootCaPem ?? APPLE_ROOT_CA_G3_PEM);
    certs = x5c.map(b64 => new X509Certificate(Buffer.from(b64, 'base64')));
  } catch {
    throw Error('APPLE_CERT_CHAIN_INVALID');
  }

  const nowMs = (options?.now ?? Date.now)();
  for (const cert of [...certs, rootCert]) {
    const from = Date.parse(cert.validFrom);
    const to = Date.parse(cert.validTo);
    if (!Number.isFinite(from) || !Number.isFinite(to) || nowMs < from || nowMs > to) {
      throw Error('APPLE_CERT_EXPIRED');
    }
  }

  for (let i = 0; i < certs.length - 1; i++) {
    if (!certs[i].verify(certs[i + 1].publicKey)) {
      throw Error('APPLE_CERT_CHAIN_INVALID');
    }
  }
  const top = certs[certs.length - 1];
  if (top.fingerprint256 !== rootCert.fingerprint256 && !top.verify(rootCert.publicKey)) {
    throw Error('APPLE_CERT_ROOT_MISMATCH');
  }

  let signature: Buffer;
  try {
    signature = Buffer.from(sigB64, 'base64url');
  } catch {
    throw Error('APPLE_JWS_SIGNATURE_INVALID');
  }
  if (signature.length !== 64) {
    throw Error('APPLE_JWS_SIGNATURE_INVALID');
  }
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'ascii');
  const signatureOk = verify(
    'sha256',
    signingInput,
    { key: certs[0].publicKey, dsaEncoding: 'ieee-p1363' },
    signature
  );
  if (!signatureOk) {
    throw Error('APPLE_JWS_SIGNATURE_INVALID');
  }

  return decodeBase64UrlJson(payloadB64) as T;
}

export function verifyAppleTransactionJws(
  jws: string,
  expectedAccountToken: string,
  options: { allowTestPurchases: boolean; rootCaPem?: string; now?: () => number }
): AppleVerifiedTransaction {
  if (!isAppleAccountToken(expectedAccountToken)) {
    throw Error('BILLING_CONFIGURATION_INVALID');
  }
  const payload = verifyAppleSignedJws<Record<string, unknown>>(jws, {
    rootCaPem: options.rootCaPem,
    now: options.now,
  });
  if (payload.bundleId !== APPLE_BUNDLE_ID) {
    throw Error('PURCHASE_PRODUCT_MISMATCH');
  }
  const productId = typeof payload.productId === 'string' ? payload.productId : '';
  const pack = storeProduct(productId);
  if (!pack) {
    throw Error('PURCHASE_PRODUCT_MISMATCH');
  }
  if (payload.quantity !== 1) {
    throw Error('PURCHASE_PRODUCT_MISMATCH');
  }
  const transactionId = typeof payload.transactionId === 'string' ? payload.transactionId : '';
  const purchaseRef = applePurchaseReference(transactionId);
  const appAccountToken = typeof payload.appAccountToken === 'string' ? payload.appAccountToken : '';
  if (!isAppleAccountToken(appAccountToken) || appAccountToken.toLowerCase() !== expectedAccountToken.toLowerCase()) {
    throw Error('PURCHASE_ACCOUNT_MISMATCH');
  }
  if (payload.revocationDate !== undefined && payload.revocationDate !== null) {
    throw Error('PURCHASE_REVOKED');
  }
  const env = payload.environment;
  if (env !== 'Production' && env !== 'Sandbox') {
    throw Error('APPLE_RESPONSE_INVALID');
  }
  if (env === 'Sandbox' && !options.allowTestPurchases) {
    throw Error('TEST_PURCHASE_NOT_ALLOWED');
  }
  const purchaseDate = payload.purchaseDate;
  if (typeof purchaseDate !== 'number' || !Number.isSafeInteger(purchaseDate) || purchaseDate < 0) {
    throw Error('APPLE_RESPONSE_INVALID');
  }
  return {
    purchaseRef,
    transactionId,
    productId: pack.productId,
    purchaseDate,
    environment: env,
    purchaseOrigin: env === 'Production' ? 'real' : 'test',
    consumable: pack.consumable,
  };
}

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

export function createAppStoreServerApiJwt(
  config: AppleAppStoreApiConfig,
  nowMs: number = Date.now()
): string {
  const iat = Math.floor(nowMs / 1000);
  const header = { alg: 'ES256', kid: config.keyId, typ: 'JWT' };
  const payload = {
    iss: config.issuerId,
    iat,
    exp: iat + 300,
    aud: 'appstoreconnect-v1',
    bid: config.bundleId ?? APPLE_BUNDLE_ID,
  };
  const signingInput = `${base64UrlJson(header)}.${base64UrlJson(payload)}`;
  const signature = sign('sha256', Buffer.from(signingInput, 'ascii'), {
    key: config.privateKeyPem,
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${signature.toString('base64url')}`;
}

export function createAppleAppStoreApiClient(
  config: AppleAppStoreApiConfig,
  options?: { allowSandboxFallback?: boolean; fetchImpl?: typeof fetch; now?: () => number; timeoutMs?: number }
): AppleAppStoreApiClient {
  const fetcher = options?.fetchImpl ?? fetch;
  const nowFn = options?.now ?? Date.now;
  const timeoutMs = options?.timeoutMs ?? 15_000;
  const allowSandboxFallback = options?.allowSandboxFallback ?? true;

  async function callEndpoint(baseUrl: string, transactionId: string, token: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetcher(
        `${baseUrl}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          signal: controller.signal,
          redirect: 'error',
        }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return Object.freeze({
    async getTransactionInfo(transactionId: string, environment: 'Production' | 'Sandbox') {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(transactionId)) {
        throw Error('INVALID_PURCHASE_TOKEN');
      }
      const token = createAppStoreServerApiJwt(config, nowFn());
      const primary =
        environment === 'Sandbox'
          ? 'https://api.storekit-sandbox.itunes.apple.com'
          : 'https://api.storekit.itunes.apple.com';
      let response = await callEndpoint(primary, transactionId, token);
      if (response.status === 404 && environment === 'Production' && allowSandboxFallback) {
        response = await callEndpoint('https://api.storekit-sandbox.itunes.apple.com', transactionId, token);
      }
      if (!response.ok) {
        throw Error('APPLE_VERIFICATION_UNAVAILABLE');
      }
      const data = (await response.json().catch(() => null)) as { signedTransactionInfo?: unknown } | null;
      if (!data || typeof data.signedTransactionInfo !== 'string' || !isAppleJwsToken(data.signedTransactionInfo)) {
        throw Error('APPLE_RESPONSE_INVALID');
      }
      return { signedTransactionInfo: data.signedTransactionInfo };
    },
  });
}

export function createAppleAppStoreApiClientFromEnv(
  env: Readonly<Record<string, string | undefined>>,
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now
): AppleAppStoreApiClient | undefined {
  const keyId = (env.VERORY_APPLE_IAP_KEY_ID ?? '').trim();
  const issuerId = (env.VERORY_APPLE_IAP_ISSUER_ID ?? '').trim();
  if (!/^[A-Z0-9]{10}$/.test(keyId) || !/^[0-9a-f-]{36}$/i.test(issuerId)) {
    return undefined;
  }
  let privateKeyPem = (env.VERORY_APPLE_IAP_PRIVATE_KEY ?? '').replace(/\\n/g, '\n').trim();
  if (!privateKeyPem && env.VERORY_APPLE_IAP_PRIVATE_KEY_FILE) {
    try {
      privateKeyPem = readFileSync(env.VERORY_APPLE_IAP_PRIVATE_KEY_FILE, 'utf8').trim();
    } catch {
      return undefined;
    }
  }
  if (!privateKeyPem.includes('BEGIN PRIVATE KEY')) {
    return undefined;
  }
  return createAppleAppStoreApiClient(
    { keyId, issuerId, privateKeyPem, bundleId: APPLE_BUNDLE_ID },
    { allowSandboxFallback: env.VERORY_PLAY_ALLOW_TEST_PURCHASES === '1', fetchImpl, now }
  );
}

/** App Store Server Notifications V2 webhook handler (REFUND / REVOKE revocation). */
export function createAppleNotificationHandler(deps: {
  ledger: SqliteCreditPackLedger;
  entitlements?: SqliteStoreEntitlements;
  allowTestPurchases: boolean;
  rootCaPem?: string;
  now?: () => number;
}) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const send = (status: number, body: unknown) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify(body));
    };
    try {
      if (
        req.method !== 'POST' ||
        req.headers['content-encoding'] ||
        !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? '')
      ) {
        send(400, { error_code: 'INVALID_REQUEST' });
        return;
      }
      if (req.headers['content-length'] && Number(req.headers['content-length']) > 64 * 1024) {
        send(400, { error_code: 'INVALID_REQUEST' });
        return;
      }
      const raw = await readBoundedBody(req, 64 * 1024, 10_000);
      let body: Record<string, unknown>;
      try {
        body = JSON.parse(raw.toString('utf8'));
      } catch {
        send(400, { error_code: 'INVALID_REQUEST' });
        return;
      }
      if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.signedPayload !== 'string') {
        send(400, { error_code: 'INVALID_REQUEST' });
        return;
      }
      const outer = verifyAppleSignedJws<{
        notificationType?: unknown;
        data?: { bundleId?: unknown; environment?: unknown; signedTransactionInfo?: unknown };
      }>(body.signedPayload, { rootCaPem: deps.rootCaPem, now: deps.now });

      const data = outer.data;
      if (!data || typeof data !== 'object' || data.bundleId !== APPLE_BUNDLE_ID) {
        send(400, { error_code: 'INVALID_REQUEST' });
        return;
      }
      const env = data.environment;
      if (env !== 'Production' && !(deps.allowTestPurchases && env === 'Sandbox')) {
        send(400, { error_code: 'INVALID_REQUEST' });
        return;
      }
      if (outer.notificationType === 'REFUND' || outer.notificationType === 'REVOKE') {
        if (typeof data.signedTransactionInfo !== 'string') {
          send(400, { error_code: 'INVALID_REQUEST' });
          return;
        }
        const tx = verifyAppleSignedJws<{ bundleId?: unknown; transactionId?: unknown }>(
          data.signedTransactionInfo,
          { rootCaPem: deps.rootCaPem, now: deps.now }
        );
        if (tx.bundleId !== APPLE_BUNDLE_ID || typeof tx.transactionId !== 'string') {
          send(400, { error_code: 'INVALID_REQUEST' });
          return;
        }
        const ref = applePurchaseReference(tx.transactionId);
        deps.ledger.revokePurchase(ref);
        deps.entitlements?.revokePurchase(ref);
      }
      send(200, { ok: true });
    } catch {
      send(400, { error_code: 'INVALID_REQUEST' });
    }
  };
}
