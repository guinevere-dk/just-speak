"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.APPROVED_MONTHLY_SUBSCRIPTION = void 0;
exports.isApprovedMonthlyOffer = isApprovedMonthlyOffer;
/** User-approved product and Korea monthly price. Metadata only: importing this
 * never activates a Play product, sale, test purchase, or server configuration. */
exports.APPROVED_MONTHLY_SUBSCRIPTION = Object.freeze({ productId: 'verory_monthly_33', basePlanId: 'monthly-33', currencyCode: 'KRW', billingPeriod: 'P1M', priceAmountMicros: '12900000000', priceKrw: 12900, paidTotal: 33, freeTotal: 3 });
function isApprovedMonthlyOffer(value) {
    const approved = exports.APPROVED_MONTHLY_SUBSCRIPTION;
    return value.productId === approved.productId && value.basePlanId === approved.basePlanId && value.currencyCode === approved.currencyCode && value.billingPeriod === approved.billingPeriod && value.priceAmountMicros === approved.priceAmountMicros;
}
