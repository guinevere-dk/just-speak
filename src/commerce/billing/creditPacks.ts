/** Local catalog metadata. Importing it never registers or activates a Play product. */
export const CREDIT_PACKS = Object.freeze([
  Object.freeze({productId:'verory_coaching_5',name:'스타터 5회권',credits:5,priceKrw:2900,priceAmountMicros:'2900000000',currencyCode:'KRW',unitPrice:'580원'}),
  Object.freeze({productId:'verory_coaching_15',name:'실전 15회권',credits:15,priceKrw:6900,priceAmountMicros:'6900000000',currencyCode:'KRW',unitPrice:'460원'}),
  Object.freeze({productId:'verory_coaching_30',name:'집중 30회권',credits:30,priceKrw:11900,priceAmountMicros:'11900000000',currencyCode:'KRW',unitPrice:'약 397원'}),
]);
export interface StoreEntitlements {cramBoostUnlocked:boolean;halfExamCredits:number;fullExamCredits:number;}
export interface CreditPackOffer {productId:string;offerToken:string;formattedPrice:string;priceAmountMicros:string;currencyCode:string;purchaseOptionId:string;}
export interface CreditPackPurchase {purchaseRef:string;productId:string;state:'purchased'|'pending'|'canceled';consumptionPending:boolean;}
export interface CreditPackStatus {model:'credit-packs';available:boolean;obfuscatedAccountId:string|null;appleAccountToken?:string|null;products:{productId:string}[];purchases:CreditPackPurchase[];storeProducts?:{productId:string}[];storePurchases?:CreditPackPurchase[];entitlements?:StoreEntitlements;}
export const creditPack=(id:string)=>CREDIT_PACKS.find(p=>p.productId===id);
export function sameCreditOffer(a:CreditPackOffer,b:CreditPackOffer){return (['productId','offerToken','formattedPrice','priceAmountMicros','currencyCode','purchaseOptionId'] as const).every(k=>a[k]===b[k]);}
export const CREDIT_PACK_TERMS_VERSION=1;
export const CREDIT_PACK_TERMS=[
  '자동 결제 없이 선택한 횟수권만 한 번 결제해요.',
  '구매한 횟수는 사용하기 전까지 유지되며 로그인 계정에 연결돼요.',
  '매월 무료 AI 코칭 3회는 이월되지 않으며 무료 횟수부터 사용해요.',
  'AI 코칭 결과가 정상 생성·저장됐을 때만 1회 차감해요. 처리 중인 요청은 횟수를 임시 확보해요.',
  '답변노트·복습·기존 피드백 열람은 무료예요.',
] as const;

export type StoreCategoryId = 'single' | 'beginner' | 'exam';
export const STORE_CATEGORIES: readonly { readonly id: StoreCategoryId; readonly label: string }[] = Object.freeze([
  Object.freeze({ id: 'single', label: '단품 구매' }),
  Object.freeze({ id: 'beginner', label: '초보팩' }),
  Object.freeze({ id: 'exam', label: '시험팩' }),
]);

export interface StoreProductGrants {
  readonly aiCredits: number;
  readonly cramBoost: boolean;
  readonly halfExams: number;
  readonly fullExams: number;
}

export interface PlannedStoreProduct {
  readonly productId: string;
  readonly category: StoreCategoryId;
  readonly title: string;
  readonly subtitle: string;
  readonly priceKrw: number;
  readonly priceAmountMicros: string;
  readonly currencyCode: 'KRW';
  readonly consumable: boolean;
  readonly grants: StoreProductGrants;
  readonly badge?: string;
}

export const PLANNED_STORE_PRODUCTS: readonly PlannedStoreProduct[] = Object.freeze([
  Object.freeze({
    productId: 'verory_cram_boost_pack',
    category: 'single',
    title: '벼락치기 초보 가이드',
    subtitle: '9개 전 유형 4단계 뼈대 + 단계별 쉬운 표현 · 평생 소장',
    priceKrw: 3900,
    priceAmountMicros: '3900000000',
    currencyCode: 'KRW' as const,
    consumable: false,
    grants: Object.freeze({ aiCredits: 0, cramBoost: true, halfExams: 0, fullExams: 0 }),
    badge: '가이드',
  }),
  Object.freeze({
    productId: 'verory_mock_half_1',
    category: 'single',
    title: '하프 모의시험 1회',
    subtitle: '6문항(15분) · 전 문항 AI 코칭 + 흐름 리포트',
    priceKrw: 2900,
    priceAmountMicros: '2900000000',
    currencyCode: 'KRW' as const,
    consumable: true,
    grants: Object.freeze({ aiCredits: 0, cramBoost: false, halfExams: 1, fullExams: 0 }),
    badge: '하프 1회',
  }),
  Object.freeze({
    productId: 'verory_mock_half_3',
    category: 'single',
    title: '하프 모의시험 3회',
    subtitle: '6문항 × 3회 · 회당 2,500원',
    priceKrw: 7500,
    priceAmountMicros: '7500000000',
    currencyCode: 'KRW' as const,
    consumable: true,
    grants: Object.freeze({ aiCredits: 0, cramBoost: false, halfExams: 3, fullExams: 0 }),
    badge: '하프 3회',
  }),
  Object.freeze({
    productId: 'verory_mock_full_1',
    category: 'single',
    title: '실전 모의시험 1회',
    subtitle: '12·15문항(40분) · 전 문항 AI 코칭 + 종합 리포트',
    priceKrw: 4900,
    priceAmountMicros: '4900000000',
    currencyCode: 'KRW' as const,
    consumable: true,
    grants: Object.freeze({ aiCredits: 0, cramBoost: false, halfExams: 0, fullExams: 1 }),
    badge: '실전 1회',
  }),
  Object.freeze({
    productId: 'verory_mock_full_3',
    category: 'single',
    title: '실전 모의시험 3회',
    subtitle: '12·15문항 × 3회 · 회당 4,300원',
    priceKrw: 12900,
    priceAmountMicros: '12900000000',
    currencyCode: 'KRW' as const,
    consumable: true,
    grants: Object.freeze({ aiCredits: 0, cramBoost: false, halfExams: 0, fullExams: 3 }),
    badge: '실전 3회',
  }),
  Object.freeze({
    productId: 'verory_beginner_starter',
    category: 'beginner',
    title: '초보 스타터팩',
    subtitle: '벼락치기 초보 가이드 + AI 코칭 5회',
    priceKrw: 5900,
    priceAmountMicros: '5900000000',
    currencyCode: 'KRW' as const,
    consumable: true,
    grants: Object.freeze({ aiCredits: 5, cramBoost: true, halfExams: 0, fullExams: 0 }),
    badge: '입문 추천',
  }),
  Object.freeze({
    productId: 'verory_beginner_focus',
    category: 'beginner',
    title: '초보 집중팩',
    subtitle: '벼락치기 가이드 + AI 코칭 15회 + 하프 모의시험 1회',
    priceKrw: 10900,
    priceAmountMicros: '10900000000',
    currencyCode: 'KRW' as const,
    consumable: true,
    grants: Object.freeze({ aiCredits: 15, cramBoost: true, halfExams: 1, fullExams: 0 }),
    badge: '초보 베스트',
  }),
  Object.freeze({
    productId: 'verory_exam_half_pack',
    category: 'exam',
    title: '하프 시험팩',
    subtitle: '하프 모의시험 3회 + AI 코칭 5회',
    priceKrw: 7900,
    priceAmountMicros: '7900000000',
    currencyCode: 'KRW' as const,
    consumable: true,
    grants: Object.freeze({ aiCredits: 5, cramBoost: false, halfExams: 3, fullExams: 0 }),
    badge: '단기 정리',
  }),
  Object.freeze({
    productId: 'verory_exam_master_pack',
    category: 'exam',
    title: '실전 마스터팩',
    subtitle: '실전 모의시험 1회 + 하프 모의시험 2회 + AI 코칭 5회',
    priceKrw: 9900,
    priceAmountMicros: '9900000000',
    currencyCode: 'KRW' as const,
    consumable: true,
    grants: Object.freeze({ aiCredits: 5, cramBoost: false, halfExams: 2, fullExams: 1 }),
    badge: '실전 대비',
  }),
  Object.freeze({
    productId: 'verory_exam_all_in_one',
    category: 'exam',
    title: '실전 올인원팩',
    subtitle: '벼락치기 가이드 + 실전 모의시험 3회 + AI 코칭 15회',
    priceKrw: 17900,
    priceAmountMicros: '17900000000',
    currencyCode: 'KRW' as const,
    consumable: true,
    grants: Object.freeze({ aiCredits: 15, cramBoost: true, halfExams: 0, fullExams: 3 }),
    badge: '올인원 할인',
  }),
]);

export interface StoreCatalogProduct {
  readonly productId: string;
  readonly title: string;
  readonly priceKrw: number;
  readonly priceAmountMicros: string;
  readonly currencyCode: 'KRW';
  readonly consumable: boolean;
  readonly grants: StoreProductGrants;
  readonly isLegacyCreditPack: boolean;
}

export const ALL_STORE_PRODUCTS: readonly StoreCatalogProduct[] = Object.freeze([
  ...CREDIT_PACKS.map(p => Object.freeze({
    productId: p.productId,
    title: p.name,
    priceKrw: p.priceKrw,
    priceAmountMicros: p.priceAmountMicros,
    currencyCode: p.currencyCode,
    consumable: true,
    grants: Object.freeze({ aiCredits: p.credits, cramBoost: false, halfExams: 0, fullExams: 0 }),
    isLegacyCreditPack: true,
  })),
  ...PLANNED_STORE_PRODUCTS.map(p => Object.freeze({
    productId: p.productId,
    title: p.title,
    priceKrw: p.priceKrw,
    priceAmountMicros: p.priceAmountMicros,
    currencyCode: p.currencyCode,
    consumable: p.consumable,
    grants: p.grants,
    isLegacyCreditPack: false,
  })),
]);

export const storeProduct = (id: string): StoreCatalogProduct | undefined => ALL_STORE_PRODUCTS.find(p => p.productId === id);

export interface StoreTierItem {
  readonly productId: string;
  readonly tierTitle: string;
  readonly subtitle: string;
  readonly priceKrw: number;
  readonly badge?: string;
  readonly emphasis: 'default' | 'accent' | 'primary';
  readonly testID: string;
  readonly credits?: number;
  readonly unitPrice?: string;
}

export interface StoreAccordionGroup {
  readonly id: 'mock_single' | 'ai_credits' | 'guide_and_bundles';
  readonly title: string;
  readonly items: readonly StoreTierItem[];
}

export interface StoreCatalogPresentation {
  readonly recommended: readonly StoreTierItem[];
  readonly accordionGroups: readonly StoreAccordionGroup[];
}

function toAccordionItem(productId: string): StoreTierItem {
  const cp = creditPack(productId);
  if (cp) {
    return {
      productId: cp.productId,
      tierTitle: cp.name,
      subtitle: `회당 ${cp.unitPrice}`,
      priceKrw: cp.priceKrw,
      emphasis: 'default',
      testID: `buy-pack-${cp.credits}`,
      credits: cp.credits,
      unitPrice: cp.unitPrice,
    };
  }
  const planned = PLANNED_STORE_PRODUCTS.find(p => p.productId === productId);
  if (!planned) throw Error(`UNKNOWN_STORE_PRODUCT:${productId}`);
  return {
    productId: planned.productId,
    tierTitle: planned.title,
    subtitle: planned.subtitle,
    priceKrw: planned.priceKrw,
    badge: planned.badge,
    emphasis: 'default',
    testID: `store-pack-${planned.productId}`,
  };
}

/**
 * Pure presentation layout preserving all 13 existing Play Billing SKUs:
 * - Top 3 recommended tiers for instant comparison (swapping out cram-boost packs when already owned).
 * - Remaining 10 SKUs grouped cleanly in the collapsible accordion.
 */
export function buildStoreCatalogPresentation(cramBoostUnlocked: boolean): StoreCatalogPresentation {
  const recommended: StoreTierItem[] = cramBoostUnlocked
    ? [
        {
          productId: 'verory_coaching_5',
          tierTitle: '가볍게 보충',
          subtitle: 'AI 코칭 5회 · 회당 580원',
          priceKrw: 2900,
          emphasis: 'default',
          testID: 'buy-pack-5',
          credits: 5,
          unitPrice: '580원',
        },
        {
          productId: 'verory_exam_half_pack',
          tierTitle: '하프 시험팩 BEST',
          subtitle: '하프 모의시험 3회 + AI 코칭 5회',
          priceKrw: 7900,
          badge: '추천',
          emphasis: 'accent',
          testID: 'store-pack-verory_exam_half_pack',
        },
        {
          productId: 'verory_exam_master_pack',
          tierTitle: '실전 마스터팩',
          subtitle: '실전 모의시험 1회 + 하프 모의시험 2회 + AI 코칭 5회',
          priceKrw: 9900,
          badge: '실전 완성',
          emphasis: 'primary',
          testID: 'store-pack-verory_exam_master_pack',
        },
      ]
    : [
        {
          productId: 'verory_coaching_5',
          tierTitle: '가볍게 보충',
          subtitle: 'AI 코칭 5회 · 회당 580원',
          priceKrw: 2900,
          emphasis: 'default',
          testID: 'buy-pack-5',
          credits: 5,
          unitPrice: '580원',
        },
        {
          productId: 'verory_beginner_focus',
          tierTitle: '단기 벼락치기 BEST',
          subtitle: '벼락치기 가이드 + AI 코칭 15회 + 하프 모의시험 1회',
          priceKrw: 10900,
          badge: '추천',
          emphasis: 'accent',
          testID: 'store-pack-verory_beginner_focus',
        },
        {
          productId: 'verory_exam_all_in_one',
          tierTitle: '실전 완성 올인원',
          subtitle: '벼락치기 가이드 + 실전 모의시험 3회 + AI 코칭 15회',
          priceKrw: 17900,
          badge: '실전 완성',
          emphasis: 'primary',
          testID: 'store-pack-verory_exam_all_in_one',
        },
      ];

  const guideAndBundleIds = cramBoostUnlocked
    ? ['verory_cram_boost_pack', 'verory_beginner_starter', 'verory_beginner_focus', 'verory_exam_all_in_one']
    : ['verory_cram_boost_pack', 'verory_beginner_starter', 'verory_exam_half_pack', 'verory_exam_master_pack'];

  const accordionGroups: StoreAccordionGroup[] = [
    {
      id: 'mock_single',
      title: '모의시험 단품',
      items: ['verory_mock_half_1', 'verory_mock_half_3', 'verory_mock_full_1', 'verory_mock_full_3'].map(toAccordionItem),
    },
    {
      id: 'ai_credits',
      title: 'AI 코칭 충전',
      items: ['verory_coaching_15', 'verory_coaching_30'].map(toAccordionItem),
    },
    {
      id: 'guide_and_bundles',
      title: '가이드 · 보조 팩',
      items: guideAndBundleIds.map(toAccordionItem),
    },
  ];

  return { recommended, accordionGroups };
}

export function approvedCreditOffer(o:CreditPackOffer,options?:{multiCurrency?:boolean}){
  const p=storeProduct(o.productId);
  if(!p)return false;
  const priceOk=options?.multiCurrency===true
    ?(/^[A-Z]{3}$/.test(o.currencyCode)&&/^[1-9]\d{0,18}$/.test(o.priceAmountMicros))
    :(o.currencyCode===p.currencyCode&&o.priceAmountMicros===p.priceAmountMicros);
  return priceOk&&typeof o.offerToken==='string'&&o.offerToken.length>0&&o.offerToken.length<=4096&&!/[\x00-\x1f]/.test(o.offerToken)&&typeof o.purchaseOptionId==='string'&&/^[a-z0-9][a-z0-9-]{0,62}$/.test(o.purchaseOptionId)&&typeof o.formattedPrice==='string'&&o.formattedPrice.length>0&&o.formattedPrice.length<=128&&!/[\x00-\x1f]/.test(o.formattedPrice);
}

/**
 * Formats per-unit price in the offer's live currency so foreign StoreKit storefronts
 * never display hardcoded KRW ('원') unit prices alongside non-KRW totals.
 */
export function formatOfferUnitPrice(offer: CreditPackOffer | undefined, unitCount: number): string | null {
  if (!offer || !Number.isFinite(unitCount) || unitCount <= 0) return null;
  const micros = Number(offer.priceAmountMicros);
  if (!Number.isFinite(micros) || micros <= 0) return null;
  const unitValue = micros / 1_000_000 / unitCount;
  if (!Number.isFinite(unitValue) || unitValue <= 0) return null;
  try {
    return new Intl.NumberFormat('ko-KR', {
      style: 'currency',
      currency: offer.currencyCode,
    }).format(unitValue);
  } catch {
    return null;
  }
}

export function formatTierSubtitle(item: StoreTierItem, offer: CreditPackOffer | undefined, ios = false): string {
  if (!offer) {
    if (!ios) return item.subtitle;
    if (item.productId === 'verory_coaching_5' || item.productId === 'verory_coaching_15' || item.productId === 'verory_coaching_30') {
      const credits = item.credits ?? 0;
      return item.subtitle.startsWith('회당 ') ? '' : `AI 코칭 ${credits}회`;
    }
    if (item.productId === 'verory_mock_half_3') return '6문항 × 3회';
    if (item.productId === 'verory_mock_full_3') return '12·15문항 × 3회';
    return item.subtitle;
  }
  if (offer.currencyCode === 'KRW') return item.subtitle;
  if (item.productId === 'verory_coaching_5' || item.productId === 'verory_coaching_15' || item.productId === 'verory_coaching_30') {
    const credits = item.credits ?? 0;
    const unit = formatOfferUnitPrice(offer, credits);
    if (item.subtitle.startsWith('회당 ')) {
      return unit ? `회당 ${unit}` : '';
    }
    return unit ? `AI 코칭 ${credits}회 · 회당 ${unit}` : `AI 코칭 ${credits}회`;
  }
  if (item.productId === 'verory_mock_half_3') {
    const unit = formatOfferUnitPrice(offer, 3);
    return unit ? `6문항 × 3회 · 회당 ${unit}` : '6문항 × 3회';
  }
  if (item.productId === 'verory_mock_full_3') {
    const unit = formatOfferUnitPrice(offer, 3);
    return unit ? `12·15문항 × 3회 · 회당 ${unit}` : '12·15문항 × 3회';
  }
  return item.subtitle;
}

export function formatTierPriceSubline(item: StoreTierItem, offer: CreditPackOffer | undefined, owned: boolean): string {
  if (owned) return '평생 소장';
  if (!offer) return '상품 확인 중';
  if (offer.currencyCode === 'KRW') {
    return item.unitPrice ? `회당 ${item.unitPrice}` : '바로 결제';
  }
  if (item.credits && item.credits > 0) {
    const unit = formatOfferUnitPrice(offer, item.credits);
    return unit ? `회당 ${unit}` : '바로 결제';
  }
  return '바로 결제';
}
