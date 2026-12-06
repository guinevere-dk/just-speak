"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_UPDATE_POLICY = exports.SERVER_MIN_IMPORTANT_VERSION_CODE = exports.APP_UPDATE_POLICY_PATH = void 0;
exports.parseUpdatePolicy = parseUpdatePolicy;
exports.APP_UPDATE_POLICY_PATH = '/api/v1/app/update-policy';
exports.SERVER_MIN_IMPORTANT_VERSION_CODE = 101;
exports.DEFAULT_UPDATE_POLICY = Object.freeze({ version: 1, importantVersionCode: 0, notifyAll: false });
function parseUpdatePolicy(value) {
    const v = value;
    if (!v || v.version !== 1 || !Number.isSafeInteger(v.importantVersionCode) || v.importantVersionCode < 0 || v.importantVersionCode > 2100000000 || typeof v.notifyAll !== 'boolean')
        throw Error('UPDATE_POLICY_INVALID');
    return { version: 1, importantVersionCode: v.importantVersionCode, notifyAll: v.notifyAll };
}
