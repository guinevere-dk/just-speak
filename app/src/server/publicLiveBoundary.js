"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertPublicLiveBlocked = assertPublicLiveBlocked;
/** No verified live input metering or production single-budget binding exists.
 * CLOSED_TEST retains its existing approval gates; PUBLIC cannot use it as fallback.
 * Deliberately reads no key, files, billing account or remote API. */
function assertPublicLiveBlocked(env = process.env) {
    if (env.VERORY_PRODUCT_MODE !== undefined && env.VERORY_PRODUCT_MODE !== 'CLOSED_TEST')
        throw Error('PUBLIC_LIVE_NOT_READY');
}
