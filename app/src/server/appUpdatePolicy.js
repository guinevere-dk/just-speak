"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.appUpdatePolicy = appUpdatePolicy;
const appUpdate_1 = require("../config/appUpdate");
/** Public release metadata only. Does not assert that a track/device can install it. */
function appUpdatePolicy(env) {
    const code = env.VERORY_UPDATE_IMPORTANT_VERSION_CODE ?? '0', all = env.VERORY_UPDATE_NOTIFY_ALL ?? '0';
    if (!/^(0|[1-9][0-9]{0,9})$/.test(code) || !['0', '1'].includes(all))
        throw Error('UPDATE_POLICY_CONFIGURATION_INVALID');
    return (0, appUpdate_1.parseUpdatePolicy)({ version: 1, importantVersionCode: Number(code), notifyAll: all === '1' });
}
