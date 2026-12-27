import {APPROVED_MONTHLY_SUBSCRIPTION,isApprovedMonthlyOffer} from '../commerce/billing/approvedProduct';
import type {SubscriptionOffer} from '../commerce/billing/subscriptionClient';
import {VERORY_LEGAL_BUSINESS_NAME,VERORY_BUSINESS_REGISTRATION_NUMBER,VERORY_BUSINESS_REPRESENTATIVE,VERORY_BUSINESS_PHONE,VERORY_BUSINESS_ADDRESS,VERORY_MAIL_ORDER_REGISTRATION_NUMBER,VERORY_MAIL_ORDER_AUTHORITY,VERORY_SUPPORT_CONTACT} from './support';
export {SUBSCRIPTION_TERMS_VERSION,PLAY_SUBSCRIPTIONS_URL,PLAY_REFUND_URL,PLAY_ORDERS_URL,SUBSCRIPTION_TERMS} from './subscriptionContract';
import {SUBSCRIPTION_TERMS_VERSION,PLAY_SUBSCRIPTIONS_URL,PLAY_REFUND_URL,PLAY_ORDERS_URL,SUBSCRIPTION_TERMS} from './subscriptionContract';
export interface SubscriptionSeller {name:string;representative:string;address:string;phone:string;email:string;businessRegistration:string;mailOrderRegistration:string;mailOrderAuthority:string;}
export interface SubscriptionSaleReadiness {seller:SubscriptionSeller;contractDeliveryReady:true;statutoryRetentionReady:true;}
/** Explicit release metadata only. No credentials, provisioning or automatic sale activation. */
export function captureSubscriptionSaleReadiness(value:unknown):Readonly<SubscriptionSeller>|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const r=value as SubscriptionSaleReadiness,s=r.seller;
 const keys=['name','representative','address','phone','email','businessRegistration','mailOrderRegistration','mailOrderAuthority'];
 if(r.contractDeliveryReady!==true||r.statutoryRetentionReady!==true||!s||typeof s!=='object'||Object.keys(s).sort().join(',')!==keys.sort().join(','))return null;
 if(!keys.every(k=>typeof s[k as keyof SubscriptionSeller]==='string'&&s[k as keyof SubscriptionSeller].trim().length>0&&s[k as keyof SubscriptionSeller].length<=256&&!/[\x00-\x1f\x7f]/.test(s[k as keyof SubscriptionSeller])))return null;
 if(s.name!==VERORY_LEGAL_BUSINESS_NAME||s.businessRegistration.replace(/-/g,'')!==VERORY_BUSINESS_REGISTRATION_NUMBER.replace(/-/g,'')||s.representative!==VERORY_BUSINESS_REPRESENTATIVE||s.phone.replace(/[\s-]/g,'')!==VERORY_BUSINESS_PHONE.replace(/-/g,'')||s.address!==VERORY_BUSINESS_ADDRESS||s.mailOrderRegistration!==VERORY_MAIL_ORDER_REGISTRATION_NUMBER||s.mailOrderAuthority!==VERORY_MAIL_ORDER_AUTHORITY||s.email!==VERORY_SUPPORT_CONTACT)return null;
 // Capture only the supplied registered seller; readiness flags remain separate release decisions.
 return Object.freeze({...s});
}
export interface PurchaseReviewTicket {readonly kind:'subscription_purchase_review';}
const offerFields=['productId','basePlanId','offerToken','formattedPrice','currencyCode','billingPeriod','priceAmountMicros'] as const;
export function sameReviewedOffer(a:SubscriptionOffer,b:SubscriptionOffer){return offerFields.every(k=>a[k]===b[k]);}
export const approvedSubscriptionPrice=APPROVED_MONTHLY_SUBSCRIPTION.priceKrw;
export {isApprovedMonthlyOffer};
import {getStorePlatformCopy} from './storePlatformCopy';
export function subscriptionSupportMailto(kind:'refund'|'guardian'|'records'='refund'){
 const subjects={refund:'매일 오픽 환불·청약철회 문의',guardian:'매일 오픽 미성년자 결제 문의',records:'매일 오픽 거래기록 열람 요청'};
 return 'mailto:'+VERORY_SUPPORT_CONTACT+'?subject='+encodeURIComponent(subjects[kind])+'&body='+encodeURIComponent(`문의 내용을 직접 입력해 주세요. 필요한 경우 ${getStorePlatformCopy().orderIdHint}를 함께 알려 주세요.\n비밀번호·인증번호·카드번호·신분증·녹음·백업 파일은 보내지 마세요.`);
}
