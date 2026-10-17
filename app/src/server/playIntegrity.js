"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GooglePlayIntegrityVerifier = exports.PlayIntegrityDecodeError = exports.defaultPlayIntegrityPolicy = exports.PLAY_MIN_VERSION_CODE = exports.PLAY_APP_SIGNING_SHA256 = exports.PLAY_PACKAGE_NAME = void 0;
exports.evaluatePlayIntegrityVerdict = evaluatePlayIntegrityVerdict;
exports.validatePlayIntegrityVerdict = validatePlayIntegrityVerdict;
exports.playIntegrityVerifierFromEnv = playIntegrityVerifierFromEnv;
const crypto_1 = require("crypto");
exports.PLAY_PACKAGE_NAME = 'com.justspeak.app';
exports.PLAY_APP_SIGNING_SHA256 = 'CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B';
exports.PLAY_MIN_VERSION_CODE = 15;
const defaultPlayIntegrityPolicy = () => ({ packageName: exports.PLAY_PACKAGE_NAME,
    certificateSha256: exports.PLAY_APP_SIGNING_SHA256, minimumVersionCode: exports.PLAY_MIN_VERSION_CODE, maximumVerdictAgeMs: 2 * 60_000 });
exports.defaultPlayIntegrityPolicy = defaultPlayIntegrityPolicy;
const base64url = (value) => Buffer.from(value).toString('base64url');
const certificateBase64url = (hex) => Buffer.from(hex, 'hex').toString('base64url');
const safeLabel = (value) => typeof value === 'string' && /^[A-Z0-9_]{1,64}$/.test(value) ? value : null;
const safePackage = (value) => typeof value === 'string' && /^[A-Za-z0-9._]{1,255}$/.test(value) ? value : null;
const safeVersion = (value) => typeof value === 'string' && /^\d{1,10}$/.test(value) ? value : null;
const canonicalBase64url = (value) => {
    if (typeof value !== 'string' || !/^[-_A-Za-z0-9]+={0,2}$/.test(value))
        return undefined;
    const unpadded = value.replace(/=+$/, '');
    try {
        const canonical = Buffer.from(value, 'base64url').toString('base64url');
        return canonical === unpadded ? canonical : undefined;
    }
    catch {
        return undefined;
    }
};
const nonceRelation = (actual, expected) => {
    if (typeof actual !== 'string')
        return 'MISSING';
    if (actual === expected)
        return 'EXACT';
    if (actual === Buffer.from(expected, 'utf8').toString('base64url'))
        return 'DOUBLE_ENCODED';
    const actualCanonical = canonicalBase64url(actual), expectedCanonical = canonicalBase64url(expected);
    if (actualCanonical && actualCanonical === expectedCanonical)
        return 'EQUIVALENT_BASE64URL';
    return 'DIFFERENT';
};
function evaluatePlayIntegrityVerdict(verdict, expectedNonce, policy, now = Date.now()) {
    const details = verdict.requestDetails, app = verdict.appIntegrity, timestamp = Number(details?.timestampMillis), version = Number(app?.versionCode);
    const timestampAgeMs = Number.isFinite(timestamp) ? now - timestamp : null;
    const timestampFresh = timestampAgeMs !== null && timestampAgeMs >= -30_000 && timestampAgeMs <= policy.maximumVerdictAgeMs;
    const relation = nonceRelation(details?.nonce, expectedNonce);
    const nonceMatch = relation === 'EXACT' || relation === 'EQUIVALENT_BASE64URL', requestPackageMatch = details?.requestPackageName === policy.packageName;
    const appPackageMatch = app?.packageName === policy.packageName;
    const certificateMatch = (app?.certificateSha256Digest || []).includes(certificateBase64url(policy.certificateSha256));
    const deviceRecognitionVerdict = (verdict.deviceIntegrity?.deviceRecognitionVerdict || []).map(safeLabel).filter((v) => Boolean(v));
    const noncePresence = typeof details?.nonce === 'string' ? 'PRESENT' : 'MISSING';
    const requestHashPresent = typeof details?.requestHash === 'string';
    const sanitized = { packageName: safePackage(app?.packageName) || safePackage(details?.requestPackageName), versionCode: safeVersion(app?.versionCode),
        appRecognitionVerdict: safeLabel(app?.appRecognitionVerdict), appLicensingVerdict: safeLabel(verdict.accountDetails?.appLicensingVerdict),
        deviceRecognitionVerdict, timestampAgeMs, timestampFresh, nonceMatch, requestPackageMatch, appPackageMatch, certificateMatch,
        noncePresence, requestHashPresent, nonceRelation: relation };
    let code = 'VERDICT_VALID';
    if (!requestPackageMatch || !appPackageMatch)
        code = 'PACKAGE_MISMATCH';
    else if (!nonceMatch)
        code = 'NONCE_MISMATCH';
    else if (timestampAgeMs === null)
        code = 'TIMESTAMP_INVALID';
    else if (!timestampFresh)
        code = 'TIMESTAMP_STALE';
    else if (app?.appRecognitionVerdict !== 'PLAY_RECOGNIZED')
        code = 'APP_NOT_RECOGNIZED';
    else if (!Number.isSafeInteger(version) || version < policy.minimumVersionCode)
        code = 'VERSION_TOO_OLD';
    else if (!certificateMatch)
        code = 'SIGNING_IDENTITY_MISMATCH';
    else if (verdict.accountDetails?.appLicensingVerdict !== 'LICENSED')
        code = 'UNLICENSED';
    else if (!deviceRecognitionVerdict.includes('MEETS_DEVICE_INTEGRITY'))
        code = 'DEVICE_INTEGRITY_FAILED';
    return { valid: code === 'VERDICT_VALID', code, sanitized };
}
function validatePlayIntegrityVerdict(verdict, expectedNonce, policy, now = Date.now()) {
    return evaluatePlayIntegrityVerdict(verdict, expectedNonce, policy, now).valid;
}
const safeGoogleCode = (value) => {
    const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value : undefined;
    return text && /^[A-Za-z0-9_.-]{1,80}$/.test(text) ? text : undefined;
};
class PlayIntegrityDecodeError extends Error {
    diagnosticCode;
    httpStatus;
    googleErrorCode;
    constructor(diagnosticCode, httpStatus, googleErrorCode) {
        super(diagnosticCode);
        this.diagnosticCode = diagnosticCode;
        this.httpStatus = httpStatus;
        this.googleErrorCode = googleErrorCode;
    }
}
exports.PlayIntegrityDecodeError = PlayIntegrityDecodeError;
/** Server-only Google decoder. Host credentials and Google responses are never logged. */
class GooglePlayIntegrityVerifier {
    credentials;
    packageName;
    access;
    constructor(credentials, packageName = exports.PLAY_PACKAGE_NAME) {
        this.credentials = credentials;
        this.packageName = packageName;
    }
    async accessToken() {
        if (this.access && this.access.expiresAt - Date.now() > 60_000)
            return this.access.token;
        const now = Math.floor(Date.now() / 1000), endpoint = this.credentials.token_uri || 'https://oauth2.googleapis.com/token';
        const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
        const payload = base64url(JSON.stringify({ iss: this.credentials.client_email, scope: 'https://www.googleapis.com/auth/playintegrity', aud: endpoint, iat: now, exp: now + 3600 }));
        const unsigned = `${header}.${payload}`, signer = (0, crypto_1.createSign)('RSA-SHA256');
        signer.update(unsigned);
        signer.end();
        const assertion = `${unsigned}.${signer.sign(this.credentials.private_key).toString('base64url')}`;
        const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(), redirect: 'error' });
        const body = await response.json().catch(() => ({}));
        if (!response.ok || typeof body.access_token !== 'string' || !Number.isFinite(body.expires_in))
            throw new PlayIntegrityDecodeError('PLAY_DECODER_AUTH_FAILED', response.status, safeGoogleCode(body?.error));
        this.access = { token: body.access_token, expiresAt: Date.now() + Number(body.expires_in) * 1000 };
        return this.access.token;
    }
    async decode(integrityToken) {
        if (typeof integrityToken !== 'string' || integrityToken.length < 100 || integrityToken.length > 20_000)
            throw new PlayIntegrityDecodeError('PLAY_TOKEN_INVALID');
        const token = await this.accessToken();
        const response = await fetch(`https://playintegrity.googleapis.com/v1/${encodeURIComponent(this.packageName)}:decodeIntegrityToken`, {
            method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ integrity_token: integrityToken }), redirect: 'error'
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok || !body.tokenPayloadExternal || typeof body.tokenPayloadExternal !== 'object')
            throw new PlayIntegrityDecodeError('PLAY_TOKEN_DECODE_FAILED', response.status, safeGoogleCode(body?.error?.status) || safeGoogleCode(body?.error?.code));
        return body.tokenPayloadExternal;
    }
}
exports.GooglePlayIntegrityVerifier = GooglePlayIntegrityVerifier;
function playIntegrityVerifierFromEnv(env) {
    const raw = env.GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON;
    if (!raw)
        return undefined;
    try {
        const value = JSON.parse(raw);
        if (typeof value.client_email !== 'string' || !value.client_email.endsWith('.gserviceaccount.com') || typeof value.private_key !== 'string' || !value.private_key.includes('BEGIN PRIVATE KEY'))
            return undefined;
        return new GooglePlayIntegrityVerifier(value);
    }
    catch {
        return undefined;
    }
}
