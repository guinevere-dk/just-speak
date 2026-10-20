"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUBSCRIPTION_RECEIPTS_PATH = void 0;
exports.captureSubscriptionReceipts = captureSubscriptionReceipts;
exports.SUBSCRIPTION_RECEIPTS_PATH = '/api/v1/billing/receipts';
function captureSubscriptionReceipts(raw) {
    if (!raw || !Array.isArray(raw.receipts) || raw.receipts.length > 12)
        throw Error('BILLING_UNAVAILABLE');
    return raw.receipts.map((r) => {
        if (!r || !/^sale_[a-f0-9]{64}$/.test(r.id) || !Number.isSafeInteger(r.recordedAtMs) || r.recordedAtMs < 0 || !Number.isSafeInteger(r.serviceUntilMs) || r.serviceUntilMs < 0 || typeof r.document !== 'string' || r.document.length < 1 || r.document.length > 8000 || r.document.includes('\0'))
            throw Error('BILLING_UNAVAILABLE');
        return { id: r.id, recordedAtMs: r.recordedAtMs, serviceUntilMs: r.serviceUntilMs, document: r.document };
    });
}
