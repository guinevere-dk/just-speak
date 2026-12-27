import { createHash, generateKeyPairSync, KeyObject, randomBytes, sign, X509Certificate } from 'crypto';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import http from 'http';
import {
  APP_ATTEST_DEVELOPMENT_AAGUID,
  APP_ATTEST_PRODUCTION_AAGUID,
  appleAppAttestVerifierFromEnv,
  createAppleAppAttestVerifier,
} from '../../src/server/appleAppAttest';
import {
  APPLE_APP_ATTEST_ROOT_CA_PEM,
  APPLE_APP_ATTEST_ROOT_CA_SHA256,
} from '../../src/server/certs/appleAppAttestRootCa';
import { BetaStore } from '../../src/server/betaStore';
import { createGatewayServer } from '../../src/server/gatewayServer';
import { mockSafetyConfig } from '../../src/server/betaConfig';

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
function derSeq(...items: Buffer[]): Buffer {
  return der(0x30, Buffer.concat(items));
}
function derSet(...items: Buffer[]): Buffer {
  return der(0x31, Buffer.concat(items));
}
function derOid(bytes: number[]): Buffer {
  return der(0x06, Buffer.from(bytes));
}
function derInt(value: number): Buffer {
  return der(0x02, Buffer.from([value]));
}
function derUtf8(text: string): Buffer {
  return der(0x0c, Buffer.from(text, 'utf8'));
}
function derBitString(bytes: Buffer): Buffer {
  return der(0x03, Buffer.concat([Buffer.from([0x00]), bytes]));
}
function derUtcTime(date: Date): Buffer {
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = `${pad(date.getUTCFullYear() % 100)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
  return der(0x17, Buffer.from(text, 'ascii'));
}
function derName(cn: string): Buffer {
  return derSeq(derSet(derSeq(derOid([0x55, 0x04, 0x03]), derUtf8(cn))));
}
function derSpkiFromKey(publicKey: KeyObject): Buffer {
  return publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
}
function ecdsaAlgId(): Buffer {
  // ecdsa-with-SHA256: 1.2.840.10045.4.3.2
  return derSeq(derOid([0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02]));
}
function buildCertDer(params: {
  cn: string;
  issuerCn: string;
  subjectPublicKey: KeyObject;
  issuerPrivateKey: KeyObject;
  notBefore: Date;
  notAfter: Date;
  nonce?: Buffer;
}): Buffer {
  const serial = der(0x02, Buffer.concat([Buffer.from([0x01]), randomBytes(7)]));
  const version = der(0xa0, derInt(2));
  const alg = ecdsaAlgId();
  const validity = derSeq(derUtcTime(params.notBefore), derUtcTime(params.notAfter));
  const parts = [
    version,
    serial,
    alg,
    derName(params.issuerCn),
    validity,
    derName(params.cn),
    derSpkiFromKey(params.subjectPublicKey),
  ];
  if (params.nonce) {
    // 1.2.840.113635.100.8.2 -> SEQUENCE { [1] EXPLICIT OCTET STRING }
    const extValue = der(0x04, derSeq(der(0xa1, der(0x04, params.nonce))));
    const ext = derSeq(derOid([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x63, 0x64, 0x08, 0x02]), extValue);
    parts.push(der(0xa3, derSeq(ext)));
  }
  const tbs = derSeq(...parts);
  const sig = sign('sha256', tbs, params.issuerPrivateKey);
  return derSeq(tbs, alg, derBitString(sig));
}
function toPem(certDer: Buffer): string {
  const b64 = certDer.toString('base64').match(/.{1,64}/g)!.join('\n');
  return `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`;
}

function encodeCborHeader(major: number, length: number): Buffer {
  const prefix = major << 5;
  if (length < 24) return Buffer.from([prefix | length]);
  if (length <= 0xff) return Buffer.from([prefix | 24, length]);
  if (length <= 0xffff) {
    const b = Buffer.alloc(3);
    b[0] = prefix | 25;
    b.writeUInt16BE(length, 1);
    return b;
  }
  const b = Buffer.alloc(5);
  b[0] = prefix | 26;
  b.writeUInt32BE(length, 1);
  return b;
}
function cborEncode(value: unknown): Buffer {
  if (typeof value === 'string') {
    const data = Buffer.from(value, 'utf8');
    return Buffer.concat([encodeCborHeader(3, data.length), data]);
  }
  if (Buffer.isBuffer(value)) {
    return Buffer.concat([encodeCborHeader(2, value.length), value]);
  }
  if (Array.isArray(value)) {
    return Buffer.concat([encodeCborHeader(4, value.length), ...value.map(cborEncode)]);
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    return Buffer.concat([
      encodeCborHeader(5, entries.length),
      ...entries.flatMap(([k, v]) => [cborEncode(k), cborEncode(v)]),
    ]);
  }
  throw new Error('Unsupported test CBOR value');
}

function keyIdFromPublicKey(publicKey: KeyObject): Buffer {
  const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
  const point = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(jwk.x, 'base64url'),
    Buffer.from(jwk.y, 'base64url'),
  ]);
  return createHash('sha256').update(point).digest();
}

function makeSyntheticAttestation(options: {
  rootKeys: { publicKey: KeyObject; privateKey: KeyObject };
  teamId?: string;
  bundleId?: string;
  nonce: string;
  aaguid?: Buffer;
  signCount?: number;
  credId?: Buffer;
  nonceOverride?: Buffer;
  notBefore?: Date;
  notAfter?: Date;
  fmt?: string;
}) {
  const credKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const keyIdBytes = keyIdFromPublicKey(credKeys.publicKey);
  const rpIdHash = createHash('sha256')
    .update(`${options.teamId ?? 'ABCDE12345'}.${options.bundleId ?? 'com.justspeak.app'}`)
    .digest();
  const flags = Buffer.from([0x40]);
  const signCount = Buffer.alloc(4);
  signCount.writeUInt32BE(options.signCount ?? 0, 0);
  const aaguid = options.aaguid ?? APP_ATTEST_PRODUCTION_AAGUID;
  const credId = options.credId ?? keyIdBytes;
  const credIdLen = Buffer.alloc(2);
  credIdLen.writeUInt16BE(credId.length, 0);
  const authData = Buffer.concat([rpIdHash, flags, signCount, aaguid, credIdLen, credId]);
  const clientDataHash = createHash('sha256').update(options.nonce, 'utf8').digest();
  const expectedNonce = createHash('sha256').update(Buffer.concat([authData, clientDataHash])).digest();

  const now = new Date();
  const notBefore = options.notBefore ?? new Date(now.getTime() - 60_000);
  const notAfter = options.notAfter ?? new Date(now.getTime() + 86_400_000);
  const leafDer = buildCertDer({
    cn: 'Synthetic App Attest Leaf',
    issuerCn: 'Synthetic Root CA',
    subjectPublicKey: credKeys.publicKey,
    issuerPrivateKey: options.rootKeys.privateKey,
    notBefore,
    notAfter,
    nonce: options.nonceOverride ?? expectedNonce,
  });

  const cbor = cborEncode({
    fmt: options.fmt ?? 'apple-appattest',
    attStmt: { x5c: [leafDer] },
    authData,
  });
  return { keyId: keyIdBytes.toString('base64'), attestation: cbor.toString('base64') };
}

function postJson(url: string, body: unknown): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const data = JSON.stringify(body);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      res => {
        const chunks: Buffer[] = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({ status: res.statusCode ?? 0, json: JSON.parse(text) });
        });
      }
    );
    req.on('error', reject);
    req.end(data);
  });
}

describe('Apple App Attest verification', () => {
  const rootKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const now = new Date();
  const rootCertDer = buildCertDer({
    cn: 'Synthetic Root CA',
    issuerCn: 'Synthetic Root CA',
    subjectPublicKey: rootKeys.publicKey,
    issuerPrivateKey: rootKeys.privateKey,
    notBefore: new Date(now.getTime() - 3600_000),
    notAfter: new Date(now.getTime() + 365 * 86_400_000),
  });
  const rootCaPem = toPem(rootCertDer);
  const nonce = randomBytes(32).toString('base64url');

  test('pinned Apple App Attestation Root CA matches official SHA-256 fingerprint', () => {
    const cert = new X509Certificate(APPLE_APP_ATTEST_ROOT_CA_PEM);
    const actual = cert.fingerprint256.replace(/:/g, '').toLowerCase();
    expect(APPLE_APP_ATTEST_ROOT_CA_SHA256).toBe(
      '1cb9823ba28ba6ad2d33a006941de2ae4f513ef1d4e831b9f7e0fa7b6242c932'
    );
    expect(actual).toBe(APPLE_APP_ATTEST_ROOT_CA_SHA256);
    expect(cert.subject).toContain('Apple App Attestation Root CA');
  });

  test('accepts valid production attestation and rejects untrusted root', () => {
    const sample = makeSyntheticAttestation({ rootKeys, nonce });
    const verifier = createAppleAppAttestVerifier({
      teamId: 'ABCDE12345',
      bundleId: 'com.justspeak.app',
      allowDevelopment: false,
      rootCaPem,
    });
    expect(verifier.verifyAttestation({ ...sample, nonce })).toEqual({
      valid: true,
      code: 'ATTESTATION_VALID',
      environment: 'production',
    });

    const pinnedVerifier = createAppleAppAttestVerifier({
      teamId: 'ABCDE12345',
      bundleId: 'com.justspeak.app',
      allowDevelopment: false,
    });
    expect(pinnedVerifier.verifyAttestation({ ...sample, nonce })).toEqual({
      valid: false,
      code: 'CERT_ROOT_MISMATCH',
    });
  });

  test('gates development AAGUID behind allowDevelopment', () => {
    const sample = makeSyntheticAttestation({
      rootKeys,
      nonce,
      aaguid: APP_ATTEST_DEVELOPMENT_AAGUID,
    });
    const strict = createAppleAppAttestVerifier({
      teamId: 'ABCDE12345',
      bundleId: 'com.justspeak.app',
      allowDevelopment: false,
      rootCaPem,
    });
    expect(strict.verifyAttestation({ ...sample, nonce }).valid).toBe(false);
    expect(strict.verifyAttestation({ ...sample, nonce }).code).toBe('DEVELOPMENT_ATTESTATION_REJECTED');

    const devAllowed = createAppleAppAttestVerifier({
      teamId: 'ABCDE12345',
      bundleId: 'com.justspeak.app',
      allowDevelopment: true,
      rootCaPem,
    });
    expect(devAllowed.verifyAttestation({ ...sample, nonce })).toEqual({
      valid: true,
      code: 'ATTESTATION_VALID',
      environment: 'development',
    });
  });

  test('rejects wrong nonce, rpIdHash, nonzero signCount, credentialId mismatch, expiry, and malformed CBOR', () => {
    const verifier = createAppleAppAttestVerifier({
      teamId: 'ABCDE12345',
      bundleId: 'com.justspeak.app',
      allowDevelopment: false,
      rootCaPem,
    });

    const wrongNonce = makeSyntheticAttestation({ rootKeys, nonce, nonceOverride: randomBytes(32) });
    expect(verifier.verifyAttestation({ ...wrongNonce, nonce }).code).toBe('NONCE_MISMATCH');

    const wrongRp = makeSyntheticAttestation({ rootKeys, nonce, teamId: 'ZZZZZ99999' });
    expect(verifier.verifyAttestation({ ...wrongRp, nonce }).code).toBe('RP_ID_HASH_MISMATCH');

    const nonZeroCount = makeSyntheticAttestation({ rootKeys, nonce, signCount: 1 });
    expect(verifier.verifyAttestation({ ...nonZeroCount, nonce }).code).toBe('SIGN_COUNT_NONZERO');

    const wrongCred = makeSyntheticAttestation({ rootKeys, nonce, credId: randomBytes(32) });
    expect(verifier.verifyAttestation({ ...wrongCred, nonce }).code).toBe('CREDENTIAL_ID_MISMATCH');

    const expired = makeSyntheticAttestation({
      rootKeys,
      nonce,
      notBefore: new Date(now.getTime() - 86_400_000 * 2),
      notAfter: new Date(now.getTime() - 86_400_000),
    });
    expect(verifier.verifyAttestation({ ...expired, nonce }).code).toBe('CERT_EXPIRED_OR_NOT_YET_VALID');

    const badFmt = makeSyntheticAttestation({ rootKeys, nonce, fmt: 'none' });
    expect(verifier.verifyAttestation({ ...badFmt, nonce }).code).toBe('FORMAT_INVALID');

    expect(
      verifier.verifyAttestation({
        keyId: randomBytes(32).toString('base64'),
        attestation: Buffer.from([0xbf, 0xff, ...Array(32).fill(0)]).toString('base64'),
        nonce,
      }).code
    ).toBe('CBOR_INVALID');
  });

  test('env factory returns undefined when disabled or missing teamId', () => {
    expect(appleAppAttestVerifierFromEnv({})).toBeUndefined();
    expect(appleAppAttestVerifierFromEnv({ VERORY_APPLE_APP_ATTEST_ENABLED: '1' })).toBeUndefined();
    expect(
      appleAppAttestVerifierFromEnv({
        VERORY_APPLE_APP_ATTEST_ENABLED: '1',
        VERORY_APPLE_TEAM_ID: 'ABCDE12345',
      })
    ).toBeDefined();
  });

  test('gateway E2E /api/v1/apple-bootstrap/{challenge,verify} issues accountInstallProof', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'verory-apple-attest-'));
    const storePath = join(dir, 'beta.sqlite');
    const store = new BetaStore(storePath);
    const verifier = createAppleAppAttestVerifier({
      teamId: 'ABCDE12345',
      bundleId: 'com.justspeak.app',
      allowDevelopment: false,
      rootCaPem,
    });
    const safety = mockSafetyConfig(storePath);
    const server = createGatewayServer({
      upstreamMode: 'mock',
      store,
      safety,
      appleAppAttestVerifier: verifier,
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    const base = `http://127.0.0.1:${port}`;
    try {
      const installId = 'jmi_' + randomBytes(32).toString('base64url');
      const challengeRes = await postJson(`${base}/api/v1/apple-bootstrap/challenge`, { install_id: installId });
      expect(challengeRes.status).toBe(200);
      expect(challengeRes.json.challenge_id).toMatch(/^aac_[a-f0-9-]{36}$/);

      const sample = makeSyntheticAttestation({ rootKeys, nonce: challengeRes.json.nonce });
      const verifyRes = await postJson(`${base}/api/v1/apple-bootstrap/verify`, {
        challenge_id: challengeRes.json.challenge_id,
        install_id: installId,
        nonce: challengeRes.json.nonce,
        key_id: sample.keyId,
        attestation: sample.attestation,
      });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.json.credential).toMatch(/^jmb_[A-Za-z0-9_-]{43}$/);
      expect(verifyRes.json.session_id).toMatch(/^install_[a-f0-9-]{36}$/);

      // Account install proof accepts verified Apple session.
      const proof = store.accountInstallProof(`Bearer ${verifyRes.json.credential}`);
      expect(proof.sessionId).toBe(verifyRes.json.session_id);

      // Replayed challenge is rejected.
      const replayRes = await postJson(`${base}/api/v1/apple-bootstrap/verify`, {
        challenge_id: challengeRes.json.challenge_id,
        install_id: installId,
        nonce: challengeRes.json.nonce,
        key_id: sample.keyId,
        attestation: sample.attestation,
      });
      expect(replayRes.status).toBe(403);
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
