"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAppleClientSecretJwt = createAppleClientSecretJwt;
exports.createAppleTokenRevoker = createAppleTokenRevoker;
exports.createAppleTokenRevokerFromEnv = createAppleTokenRevokerFromEnv;
const crypto_1 = require("crypto");
const fs_1 = require("fs");
function base64UrlJson(value) {
    return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}
function createAppleClientSecretJwt(config, nowMs = Date.now()) {
    const iat = Math.floor(nowMs / 1000);
    const header = { alg: 'ES256', kid: config.keyId, typ: 'JWT' };
    const payload = {
        iss: config.teamId,
        iat,
        exp: iat + 300,
        aud: 'https://appleid.apple.com',
        sub: config.bundleId,
    };
    const signingInput = `${base64UrlJson(header)}.${base64UrlJson(payload)}`;
    const signature = (0, crypto_1.sign)('sha256', Buffer.from(signingInput, 'utf8'), {
        key: config.privateKeyPem,
        dsaEncoding: 'ieee-p1363',
    });
    return `${signingInput}.${signature.toString('base64url')}`;
}
function createAppleTokenRevoker(config, fetchImpl = fetch, now = Date.now) {
    return Object.freeze({
        async revokeAuthorizationCode(authorizationCode) {
            const code = typeof authorizationCode === 'string' ? authorizationCode.trim() : '';
            if (!code || code.length > 2048 || /\s/.test(code)) {
                throw new Error('APPLE_AUTH_CODE_INVALID');
            }
            const clientSecret = createAppleClientSecretJwt(config, now());
            const tokenBody = new URLSearchParams({
                client_id: config.bundleId,
                client_secret: clientSecret,
                code,
                grant_type: 'authorization_code',
            });
            const tokenResponse = await fetchImpl('https://appleid.apple.com/auth/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: tokenBody.toString(),
            });
            if (!tokenResponse.ok) {
                throw new Error('APPLE_TOKEN_EXCHANGE_FAILED');
            }
            const tokenJson = (await tokenResponse.json().catch(() => null));
            const tokenToRevoke = typeof tokenJson?.refresh_token === 'string' && tokenJson.refresh_token.length > 0
                ? { value: tokenJson.refresh_token, hint: 'refresh_token' }
                : typeof tokenJson?.access_token === 'string' && tokenJson.access_token.length > 0
                    ? { value: tokenJson.access_token, hint: 'access_token' }
                    : null;
            if (!tokenToRevoke) {
                throw new Error('APPLE_TOKEN_RESPONSE_INVALID');
            }
            const revokeBody = new URLSearchParams({
                client_id: config.bundleId,
                client_secret: clientSecret,
                token: tokenToRevoke.value,
                token_type_hint: tokenToRevoke.hint,
            });
            const revokeResponse = await fetchImpl('https://appleid.apple.com/auth/revoke', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: revokeBody.toString(),
            });
            if (!revokeResponse.ok) {
                throw new Error('APPLE_TOKEN_REVOKE_FAILED');
            }
        },
    });
}
function createAppleTokenRevokerFromEnv(env, fetchImpl = fetch, now = Date.now) {
    const teamId = (env.VERORY_APPLE_TEAM_ID ?? '').trim();
    const keyId = (env.VERORY_APPLE_KEY_ID ?? '').trim();
    const bundleId = (env.VERORY_APPLE_BUNDLE_ID ?? 'com.maeilopic.app').trim();
    if (!/^[A-Z0-9]{10}$/.test(teamId) || !/^[A-Z0-9]{10}$/.test(keyId) || !/^[A-Za-z0-9.-]{3,128}$/.test(bundleId)) {
        return undefined;
    }
    let privateKeyPem = (env.VERORY_APPLE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n').trim();
    if (!privateKeyPem && env.VERORY_APPLE_PRIVATE_KEY_FILE) {
        try {
            privateKeyPem = (0, fs_1.readFileSync)(env.VERORY_APPLE_PRIVATE_KEY_FILE, 'utf8').trim();
        }
        catch {
            return undefined;
        }
    }
    if (!privateKeyPem.includes('BEGIN PRIVATE KEY')) {
        return undefined;
    }
    return createAppleTokenRevoker({ teamId, keyId, bundleId, privateKeyPem }, fetchImpl, now);
}
