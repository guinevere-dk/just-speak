"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACTIVATION_PATH = exports.ACTIVATION_ORIGIN = void 0;
exports.parseActivationReference = parseActivationReference;
// Public routing information only. Invitation references are one-time server capabilities.
exports.ACTIVATION_ORIGIN = 'https://just-speak-beta-gateway.onrender.com';
exports.ACTIVATION_PATH = '/activate';
function parseActivationReference(value) {
    try {
        const url = new URL(value);
        if (url.origin !== exports.ACTIVATION_ORIGIN || url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.pathname !== exports.ACTIVATION_PATH)
            return null;
        const match = /^#ref=(jma_[A-Za-z0-9_-]{43})$/.exec(url.hash);
        return match?.[1] || null;
    }
    catch {
        return null;
    }
}
