"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.APP_ATTEST_DEVELOPMENT_AAGUID = exports.APP_ATTEST_PRODUCTION_AAGUID = void 0;
exports.createAppleAppAttestVerifier = createAppleAppAttestVerifier;
exports.appleAppAttestVerifierFromEnv = appleAppAttestVerifierFromEnv;
const crypto_1 = require("crypto");
const appleAppAttestRootCa_1 = require("./certs/appleAppAttestRootCa");
exports.APP_ATTEST_PRODUCTION_AAGUID = Buffer.from('appattest\0\0\0\0\0\0\0', 'ascii');
exports.APP_ATTEST_DEVELOPMENT_AAGUID = Buffer.from('appattestdevelop', 'ascii');
const NONCE_EXT_OID_DER = Buffer.from([0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x63, 0x64, 0x08, 0x02]);
const MAX_CBOR_DEPTH = 12;
const MAX_ATTESTATION_BYTES = 16 * 1024;
/** Strict bounded CBOR decoder supporting only types needed by App Attest objects. */
function decodeCbor(buffer) {
    let offset = 0;
    function readLength(additional) {
        if (additional < 24)
            return additional;
        if (additional === 24) {
            if (offset + 1 > buffer.length)
                throw new Error('CBOR_TRUNCATED');
            const v = buffer[offset++];
            return v;
        }
        if (additional === 25) {
            if (offset + 2 > buffer.length)
                throw new Error('CBOR_TRUNCATED');
            const v = buffer.readUInt16BE(offset);
            offset += 2;
            return v;
        }
        if (additional === 26) {
            if (offset + 4 > buffer.length)
                throw new Error('CBOR_TRUNCATED');
            const v = buffer.readUInt32BE(offset);
            offset += 4;
            return v;
        }
        throw new Error('CBOR_UNSUPPORTED_LENGTH');
    }
    function readItem(depth) {
        if (depth > MAX_CBOR_DEPTH)
            throw new Error('CBOR_DEPTH_EXCEEDED');
        if (offset >= buffer.length)
            throw new Error('CBOR_TRUNCATED');
        const initial = buffer[offset++];
        const major = initial >> 5;
        const additional = initial & 0x1f;
        if (additional === 31)
            throw new Error('CBOR_INDEFINITE_UNSUPPORTED');
        if (major === 0)
            return readLength(additional);
        if (major === 1)
            return -1 - readLength(additional);
        if (major === 2) {
            const len = readLength(additional);
            if (len < 0 || offset + len > buffer.length)
                throw new Error('CBOR_TRUNCATED');
            const bytes = buffer.subarray(offset, offset + len);
            offset += len;
            return bytes;
        }
        if (major === 3) {
            const len = readLength(additional);
            if (len < 0 || offset + len > buffer.length)
                throw new Error('CBOR_TRUNCATED');
            const text = buffer.subarray(offset, offset + len).toString('utf8');
            offset += len;
            return text;
        }
        if (major === 4) {
            const len = readLength(additional);
            if (len > 256)
                throw new Error('CBOR_ARRAY_TOO_LARGE');
            const arr = [];
            for (let i = 0; i < len; i++)
                arr.push(readItem(depth + 1));
            return arr;
        }
        if (major === 5) {
            const len = readLength(additional);
            if (len > 64)
                throw new Error('CBOR_MAP_TOO_LARGE');
            const map = Object.create(null);
            for (let i = 0; i < len; i++) {
                const key = readItem(depth + 1);
                if (typeof key !== 'string' || Object.prototype.hasOwnProperty.call(map, key)) {
                    throw new Error('CBOR_INVALID_MAP_KEY');
                }
                map[key] = readItem(depth + 1);
            }
            return map;
        }
        if (major === 7) {
            if (additional === 20)
                return false;
            if (additional === 21)
                return true;
            if (additional === 22)
                return null;
            throw new Error('CBOR_UNSUPPORTED_SIMPLE');
        }
        throw new Error('CBOR_UNSUPPORTED_MAJOR');
    }
    const value = readItem(0);
    if (offset !== buffer.length)
        throw new Error('CBOR_TRAILING_BYTES');
    return value;
}
function readDerElement(buf, offset, limit) {
    if (offset >= limit)
        throw new Error('DER_TRUNCATED');
    const tag = buf[offset];
    let cursor = offset + 1;
    if (cursor >= limit)
        throw new Error('DER_TRUNCATED');
    let len = buf[cursor++];
    if (len & 0x80) {
        const count = len & 0x7f;
        if (count === 0 || count > 4 || cursor + count > limit)
            throw new Error('DER_INVALID_LENGTH');
        len = 0;
        for (let i = 0; i < count; i++) {
            len = (len << 8) | buf[cursor++];
        }
    }
    const end = cursor + len;
    if (len < 0 || end > limit)
        throw new Error('DER_TRUNCATED');
    return { tag, start: offset, contentStart: cursor, end };
}
/** Extracts the 32-byte Apple App Attest nonce from X.509 extension 1.2.840.113635.100.8.2. */
function extractNonceExtension(certDer) {
    const certSeq = readDerElement(certDer, 0, certDer.length);
    if (certSeq.tag !== 0x30)
        return null;
    const tbs = readDerElement(certDer, certSeq.contentStart, certSeq.end);
    if (tbs.tag !== 0x30)
        return null;
    let cursor = tbs.contentStart;
    while (cursor < tbs.end) {
        const elem = readDerElement(certDer, cursor, tbs.end);
        if (elem.tag === 0xa3) {
            // [3] EXPLICIT Extensions ::= SEQUENCE OF Extension
            const extsSeq = readDerElement(certDer, elem.contentStart, elem.end);
            if (extsSeq.tag !== 0x30)
                return null;
            let extCursor = extsSeq.contentStart;
            while (extCursor < extsSeq.end) {
                const ext = readDerElement(certDer, extCursor, extsSeq.end);
                if (ext.tag !== 0x30)
                    return null;
                const oid = readDerElement(certDer, ext.contentStart, ext.end);
                const rawOid = certDer.subarray(oid.start, oid.end);
                if (rawOid.equals(NONCE_EXT_OID_DER)) {
                    let next = readDerElement(certDer, oid.end, ext.end);
                    if (next.tag === 0x01) {
                        // Optional critical BOOLEAN
                        next = readDerElement(certDer, next.end, ext.end);
                    }
                    if (next.tag !== 0x04)
                        return null; // extnValue OCTET STRING
                    const innerSeq = readDerElement(certDer, next.contentStart, next.end);
                    if (innerSeq.tag !== 0x30)
                        return null;
                    const tagged = readDerElement(certDer, innerSeq.contentStart, innerSeq.end);
                    if (tagged.tag !== 0xa1)
                        return null; // [1] EXPLICIT
                    const octet = readDerElement(certDer, tagged.contentStart, tagged.end);
                    if (octet.tag !== 0x04)
                        return null;
                    return certDer.subarray(octet.contentStart, octet.end);
                }
                extCursor = ext.end;
            }
            return null;
        }
        cursor = elem.end;
    }
    return null;
}
function safeEqual(a, b) {
    return a.length === b.length && (0, crypto_1.timingSafeEqual)(a, b);
}
function publicKeyUncompressedPoint(cert) {
    try {
        const jwk = cert.publicKey.export({ format: 'jwk' });
        if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y)
            return null;
        const x = Buffer.from(jwk.x, 'base64url');
        const y = Buffer.from(jwk.y, 'base64url');
        if (x.length !== 32 || y.length !== 32)
            return null;
        return Buffer.concat([Buffer.from([0x04]), x, y]);
    }
    catch {
        return null;
    }
}
function createAppleAppAttestVerifier(policy, now = Date.now) {
    const rootPem = policy.rootCaPem ?? appleAppAttestRootCa_1.APPLE_APP_ATTEST_ROOT_CA_PEM;
    const rootCert = new crypto_1.X509Certificate(rootPem);
    const expectedRpIdHash = (0, crypto_1.createHash)('sha256')
        .update(`${policy.teamId}.${policy.bundleId}`)
        .digest();
    const verifier = {
        verifyAttestation({ keyId, attestation, nonce }) {
            if (!/^[A-Za-z0-9+/=]{40,64}$/.test(keyId)) {
                return { valid: false, code: 'KEY_ID_INVALID' };
            }
            if (!/^[A-Za-z0-9_-]{43}$/.test(nonce)) {
                return { valid: false, code: 'NONCE_INVALID' };
            }
            if (typeof attestation !== 'string' || attestation.length < 32 || attestation.length > 24 * 1024) {
                return { valid: false, code: 'ATTESTATION_INVALID' };
            }
            const keyIdBytes = Buffer.from(keyId, 'base64');
            if (keyIdBytes.length !== 32) {
                return { valid: false, code: 'KEY_ID_INVALID' };
            }
            let attBuffer;
            try {
                attBuffer = Buffer.from(attestation, 'base64');
            }
            catch {
                return { valid: false, code: 'ATTESTATION_BASE64_INVALID' };
            }
            if (attBuffer.length === 0 || attBuffer.length > MAX_ATTESTATION_BYTES) {
                return { valid: false, code: 'ATTESTATION_SIZE_INVALID' };
            }
            let decoded;
            try {
                const raw = decodeCbor(attBuffer);
                if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
                    return { valid: false, code: 'CBOR_ROOT_INVALID' };
                }
                decoded = raw;
            }
            catch {
                return { valid: false, code: 'CBOR_INVALID' };
            }
            if (decoded.fmt !== 'apple-appattest') {
                return { valid: false, code: 'FORMAT_INVALID' };
            }
            const authData = decoded.authData;
            const attStmt = decoded.attStmt;
            if (!Buffer.isBuffer(authData) || !attStmt || typeof attStmt !== 'object' || !Array.isArray(attStmt.x5c)) {
                return { valid: false, code: 'ATTESTATION_FIELDS_INVALID' };
            }
            const x5c = attStmt.x5c;
            if (x5c.length < 1 || x5c.length > 5 || !x5c.every(c => Buffer.isBuffer(c) && c.length > 0)) {
                return { valid: false, code: 'CERT_CHAIN_INVALID' };
            }
            let certs;
            try {
                certs = x5c.map(der => new crypto_1.X509Certificate(der));
            }
            catch {
                return { valid: false, code: 'CERT_PARSE_FAILED' };
            }
            const nowMs = now();
            for (const cert of certs) {
                const from = Date.parse(cert.validFrom);
                const to = Date.parse(cert.validTo);
                if (!Number.isFinite(from) || !Number.isFinite(to) || nowMs < from || nowMs > to) {
                    return { valid: false, code: 'CERT_EXPIRED_OR_NOT_YET_VALID' };
                }
            }
            const rootFrom = Date.parse(rootCert.validFrom);
            const rootTo = Date.parse(rootCert.validTo);
            if (!Number.isFinite(rootFrom) || !Number.isFinite(rootTo) || nowMs < rootFrom || nowMs > rootTo) {
                return { valid: false, code: 'ROOT_CERT_EXPIRED' };
            }
            // Verify leaf -> intermediates -> pinned Apple App Attestation Root CA.
            for (let i = 0; i < certs.length - 1; i++) {
                if (!certs[i].verify(certs[i + 1].publicKey)) {
                    return { valid: false, code: 'CERT_CHAIN_SIGNATURE_INVALID' };
                }
            }
            const top = certs[certs.length - 1];
            const anchoredToRoot = top.fingerprint256 === rootCert.fingerprint256 || top.verify(rootCert.publicKey);
            if (!anchoredToRoot) {
                return { valid: false, code: 'CERT_ROOT_MISMATCH' };
            }
            const credCert = certs[0];
            const clientDataHash = (0, crypto_1.createHash)('sha256').update(nonce, 'utf8').digest();
            const expectedNonce = (0, crypto_1.createHash)('sha256')
                .update(Buffer.concat([authData, clientDataHash]))
                .digest();
            let certNonce;
            try {
                certNonce = extractNonceExtension(credCert.raw);
            }
            catch {
                return { valid: false, code: 'NONCE_EXTENSION_INVALID' };
            }
            if (!certNonce || !safeEqual(certNonce, expectedNonce)) {
                return { valid: false, code: 'NONCE_MISMATCH' };
            }
            const point = publicKeyUncompressedPoint(credCert);
            if (!point) {
                return { valid: false, code: 'PUBLIC_KEY_INVALID' };
            }
            const keyHash = (0, crypto_1.createHash)('sha256').update(point).digest();
            if (!safeEqual(keyHash, keyIdBytes)) {
                return { valid: false, code: 'KEY_ID_MISMATCH' };
            }
            // authData layout: rpIdHash(32) | flags(1) | signCount(4) | aaguid(16) | credIdLen(2) | credId(credIdLen)
            if (authData.length < 55) {
                return { valid: false, code: 'AUTH_DATA_TOO_SHORT' };
            }
            const rpIdHash = authData.subarray(0, 32);
            if (!safeEqual(rpIdHash, expectedRpIdHash)) {
                return { valid: false, code: 'RP_ID_HASH_MISMATCH' };
            }
            const flags = authData[32];
            if ((flags & 0x40) === 0) {
                return { valid: false, code: 'AUTH_DATA_FLAGS_INVALID' };
            }
            const signCount = authData.readUInt32BE(33);
            if (signCount !== 0) {
                return { valid: false, code: 'SIGN_COUNT_NONZERO' };
            }
            const aaguid = authData.subarray(37, 53);
            let environment;
            if (safeEqual(aaguid, exports.APP_ATTEST_PRODUCTION_AAGUID)) {
                environment = 'production';
            }
            else if (safeEqual(aaguid, exports.APP_ATTEST_DEVELOPMENT_AAGUID)) {
                if (!policy.allowDevelopment) {
                    return { valid: false, code: 'DEVELOPMENT_ATTESTATION_REJECTED' };
                }
                environment = 'development';
            }
            else {
                return { valid: false, code: 'AAGUID_INVALID' };
            }
            const credIdLen = authData.readUInt16BE(53);
            if (credIdLen !== 32 || authData.length < 55 + credIdLen) {
                return { valid: false, code: 'CREDENTIAL_ID_INVALID' };
            }
            const credentialId = authData.subarray(55, 55 + credIdLen);
            if (!safeEqual(credentialId, keyIdBytes)) {
                return { valid: false, code: 'CREDENTIAL_ID_MISMATCH' };
            }
            return { valid: true, code: 'ATTESTATION_VALID', environment };
        },
    };
    return Object.freeze(verifier);
}
function appleAppAttestVerifierFromEnv(env, now = Date.now) {
    if (env.VERORY_APPLE_APP_ATTEST_ENABLED !== '1')
        return undefined;
    const teamId = (env.VERORY_APPLE_TEAM_ID ?? '').trim();
    const bundleId = (env.VERORY_APPLE_BUNDLE_ID ?? 'com.maeilopic.app').trim();
    if (!/^[A-Z0-9]{10}$/.test(teamId) || !/^[A-Za-z0-9.-]{3,128}$/.test(bundleId)) {
        return undefined;
    }
    return createAppleAppAttestVerifier({
        teamId,
        bundleId,
        allowDevelopment: env.VERORY_APPLE_APP_ATTEST_ALLOW_DEV === '1',
    }, now);
}
