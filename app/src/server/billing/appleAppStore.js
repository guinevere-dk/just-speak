"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.APPLE_BUNDLE_ID = void 0;
exports.applePurchaseReference = applePurchaseReference;
exports.appleAccountTokenFromBinding = appleAccountTokenFromBinding;
exports.verifyAppleSignedJws = verifyAppleSignedJws;
exports.verifyAppleTransactionJws = verifyAppleTransactionJws;
exports.createAppStoreServerApiJwt = createAppStoreServerApiJwt;
exports.createAppleAppStoreApiClient = createAppleAppStoreApiClient;
exports.createAppleAppStoreApiClientFromEnv = createAppleAppStoreApiClientFromEnv;
exports.createAppleNotificationHandler = createAppleNotificationHandler;
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const contracts_1 = require("../../commerce/billing/contracts");
const creditPacks_1 = require("../../commerce/billing/creditPacks");
const appleRootCaG3_1 = require("../certs/appleRootCaG3");
const betaRequest_1 = require("../betaRequest");
exports.APPLE_BUNDLE_ID = 'com.maeilopic.app';
function applePurchaseReference(transactionId) {
    if (typeof transactionId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(transactionId)) {
        throw Error('INVALID_PURCHASE_TOKEN');
    }
    return 'apple_' + (0, crypto_1.createHash)('sha256').update(transactionId, 'utf8').digest('hex');
}
/** Deterministic RFC 4122 UUID derived from the server-owned obfuscated account binding. */
function appleAccountTokenFromBinding(obfuscatedAccountId) {
    if (!(0, contracts_1.isAccountBinding)(obfuscatedAccountId)) {
        throw Error('BILLING_CONFIGURATION_INVALID');
    }
    const digest = (0, crypto_1.createHash)('sha256')
        .update(`verory:apple-account-token:v1:${obfuscatedAccountId}`, 'utf8')
        .digest();
    const bytes = Buffer.from(digest.subarray(0, 16));
    bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
    const hex = bytes.toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
function decodeBase64UrlJson(segment) {
    let text;
    try {
        text = Buffer.from(segment, 'base64url').toString('utf8');
    }
    catch {
        throw Error('APPLE_JWS_INVALID');
    }
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw Error('APPLE_JWS_INVALID');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw Error('APPLE_JWS_INVALID');
    }
    return parsed;
}
/** Verifies an Apple-signed JWS using its x5c chain anchored to Apple Root CA - G3 and ES256 ieee-p1363. */
function verifyAppleSignedJws(jws, options) {
    if (!(0, contracts_1.isAppleJwsToken)(jws)) {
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
    let rootCert;
    let certs;
    try {
        rootCert = new crypto_1.X509Certificate(options?.rootCaPem ?? appleRootCaG3_1.APPLE_ROOT_CA_G3_PEM);
        certs = x5c.map(b64 => new crypto_1.X509Certificate(Buffer.from(b64, 'base64')));
    }
    catch {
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
    let signature;
    try {
        signature = Buffer.from(sigB64, 'base64url');
    }
    catch {
        throw Error('APPLE_JWS_SIGNATURE_INVALID');
    }
    if (signature.length !== 64) {
        throw Error('APPLE_JWS_SIGNATURE_INVALID');
    }
    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'ascii');
    const signatureOk = (0, crypto_1.verify)('sha256', signingInput, { key: certs[0].publicKey, dsaEncoding: 'ieee-p1363' }, signature);
    if (!signatureOk) {
        throw Error('APPLE_JWS_SIGNATURE_INVALID');
    }
    return decodeBase64UrlJson(payloadB64);
}
function verifyAppleTransactionJws(jws, expectedAccountToken, options) {
    if (!(0, contracts_1.isAppleAccountToken)(expectedAccountToken)) {
        throw Error('BILLING_CONFIGURATION_INVALID');
    }
    const payload = verifyAppleSignedJws(jws, {
        rootCaPem: options.rootCaPem,
        now: options.now,
    });
    if (payload.bundleId !== exports.APPLE_BUNDLE_ID) {
        throw Error('PURCHASE_PRODUCT_MISMATCH');
    }
    const productId = typeof payload.productId === 'string' ? payload.productId : '';
    const pack = (0, creditPacks_1.storeProduct)(productId);
    if (!pack) {
        throw Error('PURCHASE_PRODUCT_MISMATCH');
    }
    if (payload.quantity !== 1) {
        throw Error('PURCHASE_PRODUCT_MISMATCH');
    }
    const transactionId = typeof payload.transactionId === 'string' ? payload.transactionId : '';
    const purchaseRef = applePurchaseReference(transactionId);
    const appAccountToken = typeof payload.appAccountToken === 'string' ? payload.appAccountToken : '';
    if (!(0, contracts_1.isAppleAccountToken)(appAccountToken) || appAccountToken.toLowerCase() !== expectedAccountToken.toLowerCase()) {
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
function base64UrlJson(value) {
    return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}
function createAppStoreServerApiJwt(config, nowMs = Date.now()) {
    const iat = Math.floor(nowMs / 1000);
    const header = { alg: 'ES256', kid: config.keyId, typ: 'JWT' };
    const payload = {
        iss: config.issuerId,
        iat,
        exp: iat + 300,
        aud: 'appstoreconnect-v1',
        bid: config.bundleId ?? exports.APPLE_BUNDLE_ID,
    };
    const signingInput = `${base64UrlJson(header)}.${base64UrlJson(payload)}`;
    const signature = (0, crypto_1.sign)('sha256', Buffer.from(signingInput, 'ascii'), {
        key: config.privateKeyPem,
        dsaEncoding: 'ieee-p1363',
    });
    return `${signingInput}.${signature.toString('base64url')}`;
}
function createAppleAppStoreApiClient(config, options) {
    const fetcher = options?.fetchImpl ?? fetch;
    const nowFn = options?.now ?? Date.now;
    const timeoutMs = options?.timeoutMs ?? 15_000;
    const allowSandboxFallback = options?.allowSandboxFallback ?? true;
    async function callEndpoint(baseUrl, transactionId, token) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetcher(`${baseUrl}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
                signal: controller.signal,
                redirect: 'error',
            });
        }
        finally {
            clearTimeout(timer);
        }
    }
    return Object.freeze({
        async getTransactionInfo(transactionId, environment) {
            if (!/^[A-Za-z0-9_-]{1,64}$/.test(transactionId)) {
                throw Error('INVALID_PURCHASE_TOKEN');
            }
            const token = createAppStoreServerApiJwt(config, nowFn());
            const primary = environment === 'Sandbox'
                ? 'https://api.storekit-sandbox.itunes.apple.com'
                : 'https://api.storekit.itunes.apple.com';
            let response = await callEndpoint(primary, transactionId, token);
            if (response.status === 404 && environment === 'Production' && allowSandboxFallback) {
                response = await callEndpoint('https://api.storekit-sandbox.itunes.apple.com', transactionId, token);
            }
            if (!response.ok) {
                throw Error('APPLE_VERIFICATION_UNAVAILABLE');
            }
            const data = (await response.json().catch(() => null));
            if (!data || typeof data.signedTransactionInfo !== 'string' || !(0, contracts_1.isAppleJwsToken)(data.signedTransactionInfo)) {
                throw Error('APPLE_RESPONSE_INVALID');
            }
            return { signedTransactionInfo: data.signedTransactionInfo };
        },
    });
}
function createAppleAppStoreApiClientFromEnv(env, fetchImpl = fetch, now = Date.now) {
    const keyId = (env.VERORY_APPLE_IAP_KEY_ID ?? '').trim();
    const issuerId = (env.VERORY_APPLE_IAP_ISSUER_ID ?? '').trim();
    if (!/^[A-Z0-9]{10}$/.test(keyId) || !/^[0-9a-f-]{36}$/i.test(issuerId)) {
        return undefined;
    }
    let privateKeyPem = (env.VERORY_APPLE_IAP_PRIVATE_KEY ?? '').replace(/\\n/g, '\n').trim();
    if (!privateKeyPem && env.VERORY_APPLE_IAP_PRIVATE_KEY_FILE) {
        try {
            privateKeyPem = (0, fs_1.readFileSync)(env.VERORY_APPLE_IAP_PRIVATE_KEY_FILE, 'utf8').trim();
        }
        catch {
            return undefined;
        }
    }
    if (!privateKeyPem.includes('BEGIN PRIVATE KEY')) {
        return undefined;
    }
    return createAppleAppStoreApiClient({ keyId, issuerId, privateKeyPem, bundleId: exports.APPLE_BUNDLE_ID }, { allowSandboxFallback: env.VERORY_PLAY_ALLOW_TEST_PURCHASES === '1', fetchImpl, now });
}
/** App Store Server Notifications V2 webhook handler (REFUND / REVOKE revocation). */
function createAppleNotificationHandler(deps) {
    return async (req, res) => {
        const send = (status, body) => {
            if (res.destroyed || res.writableEnded)
                return;
            res.writeHead(status, {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff',
            });
            res.end(JSON.stringify(body));
        };
        try {
            if (req.method !== 'POST' ||
                req.headers['content-encoding'] ||
                !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? '')) {
                send(400, { error_code: 'INVALID_REQUEST' });
                return;
            }
            if (req.headers['content-length'] && Number(req.headers['content-length']) > 64 * 1024) {
                send(400, { error_code: 'INVALID_REQUEST' });
                return;
            }
            const raw = await (0, betaRequest_1.readBoundedBody)(req, 64 * 1024, 10_000);
            let body;
            try {
                body = JSON.parse(raw.toString('utf8'));
            }
            catch {
                send(400, { error_code: 'INVALID_REQUEST' });
                return;
            }
            if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.signedPayload !== 'string') {
                send(400, { error_code: 'INVALID_REQUEST' });
                return;
            }
            const outer = verifyAppleSignedJws(body.signedPayload, { rootCaPem: deps.rootCaPem, now: deps.now });
            const data = outer.data;
            if (!data || typeof data !== 'object' || data.bundleId !== exports.APPLE_BUNDLE_ID) {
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
                const tx = verifyAppleSignedJws(data.signedTransactionInfo, { rootCaPem: deps.rootCaPem, now: deps.now });
                if (tx.bundleId !== exports.APPLE_BUNDLE_ID || typeof tx.transactionId !== 'string') {
                    send(400, { error_code: 'INVALID_REQUEST' });
                    return;
                }
                const ref = applePurchaseReference(tx.transactionId);
                deps.ledger.revokePurchase(ref);
                deps.entitlements?.revokePurchase(ref);
            }
            send(200, { ok: true });
        }
        catch {
            send(400, { error_code: 'INVALID_REQUEST' });
        }
    };
}
