import {VERORY_REGISTERED_BUSINESS} from '../../src/config/support';
import type {SubscriptionSaleReadiness} from '../../src/config/subscriptionTerms';
/** Offline fixture: seller details come from the operator and supplied images; readiness flags are synthetic, never production authorization. */
export const syntheticSubscriptionSale:SubscriptionSaleReadiness={
 seller:{...VERORY_REGISTERED_BUSINESS},
 contractDeliveryReady:true,statutoryRetentionReady:true,
};
