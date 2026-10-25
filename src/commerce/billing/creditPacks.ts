/** Local catalog metadata. Importing it never registers or activates a Play product. */
export const CREDIT_PACKS = Object.freeze([
  Object.freeze({productId:'verory_coaching_5',name:'스타터 5회권',credits:5,priceKrw:2900,priceAmountMicros:'2900000000',currencyCode:'KRW',unitPrice:'580원'}),
  Object.freeze({productId:'verory_coaching_15',name:'실전 15회권',credits:15,priceKrw:6900,priceAmountMicros:'6900000000',currencyCode:'KRW',unitPrice:'460원'}),
  Object.freeze({productId:'verory_coaching_30',name:'집중 30회권',credits:30,priceKrw:11900,priceAmountMicros:'11900000000',currencyCode:'KRW',unitPrice:'약 397원'}),
]);
export interface CreditPackOffer {productId:string;offerToken:string;formattedPrice:string;priceAmountMicros:string;currencyCode:string;purchaseOptionId:string;}
export interface CreditPackPurchase {purchaseRef:string;productId:string;state:'purchased'|'pending'|'canceled';consumptionPending:boolean;}
export interface CreditPackStatus {model:'credit-packs';available:boolean;obfuscatedAccountId:string|null;products:{productId:string}[];purchases:CreditPackPurchase[];}
export const creditPack=(id:string)=>CREDIT_PACKS.find(p=>p.productId===id);
export function approvedCreditOffer(o:CreditPackOffer){const p=creditPack(o.productId);return !!p&&o.currencyCode===p.currencyCode&&o.priceAmountMicros===p.priceAmountMicros&&typeof o.offerToken==='string'&&o.offerToken.length>0&&o.offerToken.length<=4096&&!/[\x00-\x1f]/.test(o.offerToken)&&typeof o.purchaseOptionId==='string'&&/^[a-z0-9][a-z0-9-]{0,62}$/.test(o.purchaseOptionId)&&typeof o.formattedPrice==='string'&&o.formattedPrice.length>0&&o.formattedPrice.length<=128&&!/[\x00-\x1f]/.test(o.formattedPrice);}
export function sameCreditOffer(a:CreditPackOffer,b:CreditPackOffer){return (['productId','offerToken','formattedPrice','priceAmountMicros','currencyCode','purchaseOptionId'] as const).every(k=>a[k]===b[k]);}
export const CREDIT_PACK_TERMS_VERSION=1;
export const CREDIT_PACK_TERMS=[
  '자동 결제 없이 선택한 횟수권만 한 번 결제해요.',
  '구매한 횟수는 사용하기 전까지 유지되며 로그인 계정에 연결돼요.',
  '매월 무료 AI 코칭 3회는 이월되지 않으며 무료 횟수부터 사용해요.',
  'AI 코칭 결과가 정상 생성·저장됐을 때만 1회 차감해요. 처리 중인 요청은 횟수를 임시 확보해요.',
  '답변노트·복습·기존 피드백 열람은 무료예요.',
] as const;
