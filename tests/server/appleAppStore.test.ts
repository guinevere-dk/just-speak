import { createHash, generateKeyPairSync, KeyObject, randomBytes, sign, X509Certificate } from 'crypto';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import http from 'http';
import { APPLE_ROOT_CA_G3_PEM, APPLE_ROOT_CA_G3_SHA256 } from '../../src/server/certs/appleRootCaG3';
import {
  appleAccountTokenFromBinding,
  applePurchaseReference,
  createAppleNotificationHandler,
  verifyAppleTransactionJws,
} from '../../src/server/billing/appleAppStore';
import { SqliteCreditPackLedger } from '../../src/server/billing/creditPackLedger';
import { SqliteStoreEntitlements } from '../../src/server/billing/storeEntitlementsLedger';
import { CreditPackService } from '../../src/server/billing/creditPackService';
import { principal, binding } from '../helpers/billingFixtures';
import type { AccountRequestAuthority } from '../../src/server/accounts/accountSessionService';

function derLen(length: number): Buffer {
  if (length < 0x80) return Buffer.from([length]);
  const bytes: number[] = [];
  let v = length;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}
function der(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
}
const derSeq = (...items: Buffer[]) => der(0x30, Buffer.concat(items));
const derSet = (...items: Buffer[]) => der(0x31, Buffer.concat(items));
const derOid = (bytes: number[]) => der(0x06, Buffer.from(bytes));
const derInt = (value: number) => der(0x02, Buffer.from([value]));
const derUtf8 = (text: string) => der(0x0c, Buffer.from(text, 'utf8'));
const derBitString = (bytes: Buffer) => der(0x03, Buffer.concat([Buffer.from([0x00]), bytes]));
function derUtcTime(date: Date): Buffer {
  const pad = (n: number) => String(n).padStart(2, '0');
  return der(0x17, Buffer.from(
    `${pad(date.getUTCFullYear() % 100)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`,
    'ascii'
  ));
}
const derName = (cn: string) => derSeq(derSet(derSeq(derOid([0x55, 0x04, 0x03]), derUtf8(cn))));
const ecdsaAlgId = () => derSeq(derOid([0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02]));

function buildCertDer(params: {
  cn: string;
  issuerCn: string;
  subjectPublicKey: KeyObject;
  issuerPrivateKey: KeyObject;
  notBefore: Date;
  notAfter: Date;
}): Buffer {
  const serial = der(0x02, Buffer.concat([Buffer.from([0x01]), randomBytes(7)]));
  const version = der(0xa0, derInt(2));
  const alg = ecdsaAlgId();
  const validity = derSeq(derUtcTime(params.notBefore), derUtcTime(params.notAfter));
  const spki = params.subjectPublicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  const tbs = derSeq(version, serial, alg, derName(params.issuerCn), validity, derName(params.cn), spki);
  const sig = sign('sha256', tbs, params.issuerPrivateKey);
  return derSeq(tbs, alg, derBitString(sig));
}

function toPem(certDer: Buffer): string {
  return `-----BEGIN CERTIFICATE-----\n${certDer.toString('base64').match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`;
}

function signEs256Jws(payload: unknown, leafPrivateKey: KeyObject, x5c: Buffer[]): string {
  const headerB64 = Buffer.from(
    JSON.stringify({ alg: 'ES256', x5c: x5c.map(c => c.toString('base64')) }),
    'utf8'
  ).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = sign('sha256', Buffer.from(`${headerB64}.${payloadB64}`, 'ascii'), {
    key: leafPrivateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${headerB64}.${payloadB64}.${sig.toString('base64url')}`;
}

describe('Apple App Store JWS verification, webhook, and ledger isolation', () => {
  const rootKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const interKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const leafKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const nowMs = Date.UTC(2026, 5, 1, 12);
  const notBefore = new Date(nowMs - 86_400_000);
  const notAfter = new Date(nowMs + 365 * 86_400_000);

  const rootDer = buildCertDer({
    cn: 'Test Root CA G3',
    issuerCn: 'Test Root CA G3',
    subjectPublicKey: rootKeys.publicKey,
    issuerPrivateKey: rootKeys.privateKey,
    notBefore,
    notAfter,
  });
  const interDer = buildCertDer({
    cn: 'Test WWDR Intermediate',
    issuerCn: 'Test Root CA G3',
    subjectPublicKey: interKeys.publicKey,
    issuerPrivateKey: rootKeys.privateKey,
    notBefore,
    notAfter,
  });
  const leafDer = buildCertDer({
    cn: 'Test StoreKit Leaf',
    issuerCn: 'Test WWDR Intermediate',
    subjectPublicKey: leafKeys.publicKey,
    issuerPrivateKey: interKeys.privateKey,
    notBefore,
    notAfter,
  });
  const rootCaPem = toPem(rootDer);
  const chain = [leafDer, interDer];
  const accountToken = appleAccountTokenFromBinding(binding);

  const makeTxPayload = (overrides: Record<string, unknown> = {}) => ({
    transactionId: '2000000123456789',
    bundleId: 'com.maeilopic.app',
    productId: 'verory_coaching_5',
    quantity: 1,
    appAccountToken: accountToken,
    environment: 'Production',
    purchaseDate: nowMs - 1000,
    ...overrides,
  });

  test('pinned AppleRootCA-G3 PEM matches official SHA-256 fingerprint', () => {
    const cert = new X509Certificate(APPLE_ROOT_CA_G3_PEM);
    const actual = cert.fingerprint256.replace(/:/g, '').toLowerCase();
    expect(APPLE_ROOT_CA_G3_SHA256).toBe(
      '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179'
    );
    expect(actual).toBe(APPLE_ROOT_CA_G3_SHA256);
    expect(cert.subject).toContain('Apple Root CA - G3');
  });

  test('verifies Production & Sandbox JWS, enforces case-insensitive appAccountToken, and rejects untrusted root', () => {
    const prodJws = signEs256Jws(
      makeTxPayload({ appAccountToken: accountToken.toUpperCase() }),
      leafKeys.privateKey,
      chain
    );
    const verified = verifyAppleTransactionJws(prodJws, accountToken.toLowerCase(), {
      allowTestPurchases: false,
      rootCaPem,
      now: () => nowMs,
    });
    expect(verified).toMatchObject({
      purchaseRef: applePurchaseReference('2000000123456789'),
      productId: 'verory_coaching_5',
      environment: 'Production',
      purchaseOrigin: 'real',
    });

    // Untrusted root must reject when pinned AppleRootCA-G3 is used.
    expect(() =>
      verifyAppleTransactionJws(prodJws, accountToken, {
        allowTestPurchases: false,
        now: () => nowMs,
      })
    ).toThrow('APPLE_CERT_ROOT_MISMATCH');

    // Sandbox requires allowTestPurchases.
    const sandboxJws = signEs256Jws(makeTxPayload({ environment: 'Sandbox' }), leafKeys.privateKey, chain);
    expect(() =>
      verifyAppleTransactionJws(sandboxJws, accountToken, { allowTestPurchases: false, rootCaPem, now: () => nowMs })
    ).toThrow('TEST_PURCHASE_NOT_ALLOWED');
    expect(
      verifyAppleTransactionJws(sandboxJws, accountToken, { allowTestPurchases: true, rootCaPem, now: () => nowMs })
    ).toMatchObject({ environment: 'Sandbox', purchaseOrigin: 'test' });

    // Mismatched appAccountToken rejected.
    const wrongToken = signEs256Jws(
      makeTxPayload({ appAccountToken: '00000000-0000-4000-8000-000000000000' }),
      leafKeys.privateKey,
      chain
    );
    expect(() =>
      verifyAppleTransactionJws(wrongToken, accountToken, { allowTestPurchases: false, rootCaPem, now: () => nowMs })
    ).toThrow('PURCHASE_ACCOUNT_MISMATCH');
  });

  test('idempotent grant, cross-account guard, Play retry isolation, status header gate, and REFUND/REVOKE webhook', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'verory-apple-iap-'));
    const key = Buffer.alloc(32, 77);
    const ledger = new SqliteCreditPackLedger(join(dir, 'credit-packs.sqlite'), dir, key, () => nowMs);
    const entitlements = new SqliteStoreEntitlements(join(dir, 'store-entitlements.sqlite'), dir, key, () => nowMs);
    const makeAuth = (id = 'acct-a'): AccountRequestAuthority => {
      const p = principal(id);
      if (p.account.kind === 'signed_in') p.account.session.expiresAtMs = nowMs + 3_600_000;
      return {
        principal: p,
        assertCurrent: jest.fn(),
        revalidate: jest.fn(async () => true),
        dispose: jest.fn(),
      } as unknown as AccountRequestAuthority;
    };
    const authA = makeAuth('acct-a');
    const authB = makeAuth('acct-b');
    const publisher: any = {
      getProductPurchase: jest.fn(),
      consumeProduct: jest.fn(),
      listVoidedPurchases: jest.fn(async () => ({ voidedPurchases: [] })),
    };
    const service = new CreditPackService({
      ledger,
      entitlements,
      publisher,
      salesEnabled: true,
      allowTestPurchases: true,
      now: () => nowMs,
      appleAppStore: { rootCaPem },
    });

    try {
      // Android status omits appleAccountToken; iOS status includes deterministic UUID.
      const androidStatus = service.status(authA);
      expect('appleAccountToken' in androidStatus).toBe(false);
      const iosStatus = service.status(authA, { ios: true });
      expect(iosStatus.appleAccountToken).toBe(accountToken);

      // Verify bundle SKU granting BOTH AI credits + Cram Boost guide + Mock exam ticket.
      const bundleTxId = '2000000999888777';
      const bundleJws = signEs256Jws(
        makeTxPayload({ transactionId: bundleTxId, productId: 'verory_beginner_focus', environment: 'Sandbox' }),
        leafKeys.privateKey,
        chain
      );
      const res1 = await service.verifyApple(authA, bundleJws);
      const res2 = await service.verifyApple(authA, bundleJws);
      expect(res1).toEqual({
        purchaseRef: applePurchaseReference(bundleTxId),
        productId: 'verory_beginner_focus',
        state: 'purchased',
        consumptionPending: false,
      });
      expect(res2).toEqual(res1);
      expect(ledger.status(authA.principal).purchasedRemaining).toBe(15);
      expect(entitlements.entitlements('acct-a')).toMatchObject({
        cramBoostUnlocked: true,
        halfExamCredits: 1,
        fullExamCredits: 0,
      });

      // Another account cannot claim the same transaction.
      ledger.enroll(authB.principal);
      await expect(service.verifyApple(authB, bundleJws)).rejects.toThrow('PURCHASE_ACCOUNT_MISMATCH');

      // Play retry SQL queries MUST exclude apple_ rows even if a recovery entry exists.
      expect(ledger.pendingConsumptions()).toHaveLength(0);
      expect(ledger.pendingRecoveries()).toHaveLength(0);
      expect(entitlements.pendingFinalizations()).toHaveLength(0);

      // Deletion inventory accepts APPLE.* order IDs without blocker for contract shape.
      const inv = ledger.deletionInventory('acct-a');
      expect(inv.blockers).not.toContain('CREDIT_CONTRACT_EVIDENCE_INCOMPLETE');
      expect(inv.blockers).not.toContain('CREDIT_CONSUMPTION_PENDING');

      // REFUND notification webhook revokes both ledgers.
      const handler = createAppleNotificationHandler({
        ledger,
        entitlements,
        allowTestPurchases: true,
        rootCaPem,
        now: () => nowMs,
      });
      const server = http.createServer((req, res) => void handler(req, res));
      await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
      const port = (server.address() as { port: number }).port;
      try {
        const innerTx = signEs256Jws(
          { bundleId: 'com.maeilopic.app', transactionId: bundleTxId },
          leafKeys.privateKey,
          chain
        );
        const outerRefund = signEs256Jws(
          {
            notificationType: 'REFUND',
            data: { bundleId: 'com.maeilopic.app', environment: 'Sandbox', signedTransactionInfo: innerTx },
          },
          leafKeys.privateKey,
          chain
        );
        const webhookRes = await fetch(`http://127.0.0.1:${port}/api/v1/billing/apple-notifications`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ signedPayload: outerRefund }),
        });
        expect(webhookRes.status).toBe(200);
        expect(ledger.status(authA.principal).purchasedRemaining).toBe(0);
        expect(entitlements.entitlements('acct-a')).toMatchObject({
          cramBoostUnlocked: false,
          halfExamCredits: 0,
        });

        // REVOKE webhook also revokes another Apple transaction.
        const secondTxId = '2000000111222333';
        const secondRef = applePurchaseReference(secondTxId);
        const secondJws = signEs256Jws(
          makeTxPayload({ transactionId: secondTxId, productId: 'verory_coaching_5' }),
          leafKeys.privateKey,
          chain
        );
        await service.verifyApple(authA, secondJws);
        expect(ledger.status(authA.principal).purchasedRemaining).toBe(5);
        const outerRevoke = signEs256Jws(
          {
            notificationType: 'REVOKE',
            data: {
              bundleId: 'com.maeilopic.app',
              environment: 'Production',
              signedTransactionInfo: signEs256Jws(
                { bundleId: 'com.maeilopic.app', transactionId: secondTxId },
                leafKeys.privateKey,
                chain
              ),
            },
          },
          leafKeys.privateKey,
          chain
        );
        const revokeRes = await fetch(`http://127.0.0.1:${port}/api/v1/billing/apple-notifications`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ signedPayload: outerRevoke }),
        });
        expect(revokeRes.status).toBe(200);
        expect(ledger.purchaseBlocked(secondRef)).toBe(true);
        expect(ledger.status(authA.principal).purchasedRemaining).toBe(0);
      } finally {
        await new Promise<void>(r => server.close(() => r()));
      }
    } finally {
      ledger.close();
      entitlements.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
