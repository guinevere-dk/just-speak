import { CreditPackClient, CreditPackStoreClient } from '../../src/commerce/billing/creditPackClient';
import { approvedCreditOffer, buildStoreCatalogPresentation, CreditPackOffer, CreditPackStatus, formatTierPriceSubline, formatTierSubtitle } from '../../src/commerce/billing/creditPacks';
import type { BillingAccountClient } from '../../src/commerce/billing/subscriptionClient';

const APPLE_JWS =
  'eyJhbGciOiJFUzI1NiIsIng1YyI6WyJhIl19.eyJ0cmFuc2FjdGlvbklkIjoiMTIzNCIsImJ1bmRsZUlkIjoiY29tLmp1c3RzcGVhay5hcHAifQ.c2lnbmF0dXJlLWJ5dGVzLWhlcmUtMTIzNDU2Nzg5MDEyMzQ1Njc4OTA';
const APPLE_UUID = '550e8400-e29b-41d4-a716-446655440000';
const APPLE_REF = 'apple_' + 'a'.repeat(64);

const usdOffer: CreditPackOffer = {
  productId: 'verory_coaching_5',
  offerToken: 'storekit2',
  formattedPrice: '$1.99',
  priceAmountMicros: '1990000',
  currencyCode: 'USD',
  purchaseOptionId: 'buy',
};

function makeStatus(cramBoostUnlocked = false): CreditPackStatus {
  return {
    model: 'credit-packs',
    available: true,
    obfuscatedAccountId: 'binding_0123456789abcdef',
    appleAccountToken: APPLE_UUID,
    products: [{ productId: 'verory_coaching_5' }],
    storeProducts: [{ productId: 'verory_cram_boost_pack' }],
    purchases: [],
    storePurchases: [],
    entitlements: { cramBoostUnlocked, halfExamCredits: 0, fullExamCredits: 0 },
  };
}

describe('iOS StoreKit 2 CreditPackClient adapter', () => {
  test('approvedCreditOffer allows multi-currency USD on iOS while keeping Android strict KRW', () => {
    expect(approvedCreditOffer(usdOffer, { multiCurrency: true })).toBe(true);
    expect(approvedCreditOffer(usdOffer)).toBe(false);
    expect(approvedCreditOffer({ ...usdOffer, priceAmountMicros: '0' }, { multiCurrency: true })).toBe(false);
    expect(approvedCreditOffer({ ...usdOffer, currencyCode: 'us' }, { multiCurrency: true })).toBe(false);
  });

  test('calls finishPurchase ONLY after server 200 verification and sends platform=ios + X-Verory-Platform header', async () => {
    const finishPurchase = jest.fn(async () => {});
    let listener: (() => void) | undefined;
    const store: CreditPackStoreClient = {
      platform: 'ios',
      getCreditPackOffers: jest.fn(async () => [usdOffer]),
      queryCreditPacks: jest.fn(async () => [
        { purchaseToken: APPLE_JWS, productIds: ['verory_coaching_5'], transactionId: 'tx_1', state: 'purchased' as const },
      ]),
      purchaseCreditPack: jest.fn(async () => [
        { purchaseToken: APPLE_JWS, productIds: ['verory_coaching_5'], transactionId: 'tx_1', state: 'purchased' as const },
      ]),
      finishPurchase,
      cancelPendingPurchase: jest.fn(),
      subscribe: fn => {
        listener = fn;
        return { remove: jest.fn() };
      },
    };
    let shouldFailVerify = true;
    const requestCalls: Array<{ path: string; body?: unknown; headers?: Record<string, string> }> = [];
    const account: BillingAccountClient = {
      sessionKey: () => 'sess-ios-1',
      request: async <T>(
        path: '/api/v1/billing/status' | '/api/v1/billing/verify',
        body?: { purchaseToken: string; platform?: 'ios' },
        headers?: Record<string, string>
      ): Promise<T> => {
        requestCalls.push({ path, body, headers });
        if (path === '/api/v1/billing/status') return makeStatus(true) as T;
        if (shouldFailVerify) throw Error('SERVER_500');
        return { purchaseRef: APPLE_REF, productId: 'verory_coaching_5', state: 'purchased', consumptionPending: false } as T;
      },
    };

    const client = new CreditPackClient(account, store);
    await client.load();
    expect(requestCalls[0].headers).toEqual({ 'X-Verory-Platform': 'ios' });

    // Server failure MUST NOT call finishPurchase.
    await expect(client.purchase(usdOffer)).rejects.toThrow('SERVER_500');
    expect(store.purchaseCreditPack).toHaveBeenCalledWith(usdOffer, APPLE_UUID);
    expect(finishPurchase).not.toHaveBeenCalled();

    // Server 200 succeeds -> finishPurchase called with exact txId.
    shouldFailVerify = false;
    await client.load();
    await client.purchase(usdOffer);
    expect(requestCalls.some(c => c.path === '/api/v1/billing/verify' && (c.body as { platform?: string })?.platform === 'ios')).toBe(true);
    expect(finishPurchase).toHaveBeenCalledTimes(1);
    expect(finishPurchase).toHaveBeenCalledWith(APPLE_JWS, 'tx_1');

    // Explicit restore calls queryCreditPacks(true) and refreshes entitlements.
    await client.load(true);
    expect(store.queryCreditPacks).toHaveBeenLastCalledWith(true);
    expect(client.view().status?.entitlements?.cramBoostUnlocked).toBe(true);

    // Background StoreKitTransactionsChanged event calls queryCreditPacks(false) without AppStore.sync().
    const sub = client.subscribe(jest.fn(), jest.fn());
    listener?.();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(store.queryCreditPacks).toHaveBeenLastCalledWith(false);
    sub.remove();
  });

  test('Ask to Buy pending StoreKit 2 purchase sets pending without throwing', async () => {
    const finishPurchase = jest.fn(async () => {});
    const store: CreditPackStoreClient = {
      platform: 'ios',
      getCreditPackOffers: jest.fn(async () => [usdOffer]),
      queryCreditPacks: jest.fn(async () => []),
      purchaseCreditPack: jest.fn(async () => [
        { purchaseToken: '', productIds: ['verory_coaching_5'], transactionId: '', state: 'pending' as const },
      ]),
      finishPurchase,
      cancelPendingPurchase: jest.fn(),
      subscribe: () => ({ remove: jest.fn() }),
    };
    const account: BillingAccountClient = {
      sessionKey: () => 'sess-ios-2',
      request: async <T>(path: '/api/v1/billing/status' | '/api/v1/billing/verify'): Promise<T> => {
        if (path === '/api/v1/billing/status') return makeStatus(false) as T;
        throw Error('MUST_NOT_VERIFY_PENDING');
      },
    };
    const client = new CreditPackClient(account, store);
    await client.load();
    const view = await client.purchase(usdOffer);
    expect(view.pending).toBe(true);
    expect(finishPurchase).not.toHaveBeenCalled();
  });

  test('iosCreditPackStore times out stalled offer/query/finish calls and handles empty offers', async () => {
    jest.useFakeTimers();
    const never = () => new Promise<never>(() => {});
    const mockNative = {
      getCreditPackOffers: jest.fn(never),
      queryCreditPacks: jest.fn(never),
      purchaseCreditPack: jest.fn(async () => []),
      finishTransaction: jest.fn(never),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
    };
    jest.resetModules();
    jest.doMock('../../modules/verory-ios-native/src', () => ({ getVeroryStoreKit: () => mockNative }));
    try {
      const { iosCreditPackStore, withStoreKitTimeout } = require('../../src/commerce/billing/creditPackClient') as typeof import('../../src/commerce/billing/creditPackClient');
      const store = iosCreditPackStore();

      const offersPromise = store.getCreditPackOffers(['verory_coaching_5']);
      const offersAssertion = expect(offersPromise).rejects.toThrow('STOREKIT_OFFERS_TIMEOUT');
      jest.advanceTimersByTime(10_000);
      await offersAssertion;

      const queryPromise = store.queryCreditPacks(false);
      const queryAssertion = expect(queryPromise).rejects.toThrow('STOREKIT_QUERY_TIMEOUT');
      jest.advanceTimersByTime(10_000);
      await queryAssertion;

      // Interactive AppStore.sync() (sync=true) must NOT time out during 2FA/password entry.
      let resolveSync!: (v: unknown[]) => void;
      mockNative.queryCreditPacks.mockImplementationOnce((() => new Promise(r => { resolveSync = r; })) as never);
      const syncPromise = store.queryCreditPacks(true);
      let syncSettled = false;
      void syncPromise.then(() => { syncSettled = true; });
      jest.advanceTimersByTime(30_000);
      await Promise.resolve();
      expect(syncSettled).toBe(false);
      resolveSync([]);
      await expect(syncPromise).resolves.toEqual([]);

      const finishPromise = store.finishPurchase!('jws', 'tx_99');
      const finishAssertion = expect(finishPromise).rejects.toThrow('STOREKIT_FINISH_TIMEOUT');
      jest.advanceTimersByTime(8_000);
      await finishAssertion;

      // Empty offers resolve immediately without hanging.
      mockNative.getCreditPackOffers.mockResolvedValueOnce([] as never);
      await expect(store.getCreditPackOffers(['verory_coaching_5'])).resolves.toEqual([]);
      await expect(withStoreKitTimeout(Promise.resolve('ok'), 1000, 'TIMEOUT')).resolves.toBe('ok');
    } finally {
      jest.useRealTimers();
      jest.dontMock('../../modules/verory-ios-native/src');
    }
  });

  test('iOS bypasses 15-minute offerCache so storefront changes (USD -> KRW) update immediately on reload', async () => {
    const account: BillingAccountClient = {
      sessionKey: () => 'sess-ios-storefront',
      request: async <T>(path: '/api/v1/billing/status' | '/api/v1/billing/verify'): Promise<T> => {
        if (path === '/api/v1/billing/status') return makeStatus(false) as T;
        throw Error('UNEXPECTED_VERIFY');
      },
    };
    const krwOffer: CreditPackOffer = {
      productId: 'verory_coaching_5',
      offerToken: 'storekit2',
      formattedPrice: '₩2,900',
      priceAmountMicros: '2900000000',
      currencyCode: 'KRW',
      purchaseOptionId: 'buy',
    };
    const getCreditPackOffers = jest.fn()
      .mockResolvedValueOnce([usdOffer])
      .mockResolvedValueOnce([krwOffer]);
    const store: CreditPackStoreClient = {
      platform: 'ios',
      getCreditPackOffers,
      queryCreditPacks: async () => [],
      purchaseCreditPack: async () => [],
      cancelPendingPurchase: () => {},
      subscribe: () => ({ remove: () => {} }),
    };
    const client = new CreditPackClient(account, store);
    await client.load();
    expect(client.view().offers[0]?.formattedPrice).toBe('$1.99');
    await client.load();
    expect(getCreditPackOffers).toHaveBeenCalledTimes(2);
    expect(client.view().offers[0]?.formattedPrice).toBe('₩2,900');
  });

  test('foreign-currency offers never mix hardcoded KRW "원" unit prices and keep KRW unchanged', () => {
    const catalog = buildStoreCatalogPresentation(false);
    const coaching5 = catalog.recommended.find((item) => item.productId === 'verory_coaching_5')!;
    const mockHalf3 = catalog.accordionGroups
      .flatMap((group) => group.items)
      .find((item) => item.productId === 'verory_mock_half_3')!;

    const usdHalf3: CreditPackOffer = {
      productId: 'verory_mock_half_3',
      offerToken: 'storekit2',
      formattedPrice: 'US$5.99',
      priceAmountMicros: '5990000',
      currencyCode: 'USD',
      purchaseOptionId: 'buy',
    };

    const usdCoachingSubtitle = formatTierSubtitle(coaching5, usdOffer);
    const usdCoachingSubline = formatTierPriceSubline(coaching5, usdOffer, false);
    const usdHalf3Subtitle = formatTierSubtitle(mockHalf3, usdHalf3);

    expect(usdCoachingSubtitle).not.toContain('원');
    expect(usdCoachingSubline).not.toContain('원');
    expect(usdHalf3Subtitle).not.toContain('원');
    expect(usdCoachingSubtitle).toContain('$');

    const krwOffer: CreditPackOffer = {
      productId: 'verory_coaching_5',
      offerToken: 'storekit2',
      formattedPrice: '₩2,900',
      priceAmountMicros: '2900000000',
      currencyCode: 'KRW',
      purchaseOptionId: 'buy',
    };
    expect(formatTierSubtitle(coaching5, krwOffer)).toBe('AI 코칭 5회 · 회당 580원');
    expect(formatTierPriceSubline(coaching5, krwOffer, false)).toBe('회당 580원');
  });

  test('buildStoreCatalogPresentation promotes half/master exam packs to top 3 when cramBoost is unlocked', () => {
    const unlocked = buildStoreCatalogPresentation(true);
    const recommendedIds = unlocked.recommended.map((item) => item.productId);
    expect(recommendedIds).toEqual([
      'verory_coaching_5',
      'verory_exam_half_pack',
      'verory_exam_master_pack',
    ]);
    const guideAccordion = unlocked.accordionGroups.find((g) => g.id === 'guide_and_bundles');
    expect(guideAccordion?.items.map((item) => item.productId)).toEqual([
      'verory_cram_boost_pack',
      'verory_beginner_starter',
      'verory_beginner_focus',
      'verory_exam_all_in_one',
    ]);
  });

  test('explicit restore reports restored, account_mismatch, and empty outcomes without hanging', async () => {
    const account: BillingAccountClient = {
      sessionKey: () => 'sess-restore-outcomes',
      request: async <T>(
        path: '/api/v1/billing/status' | '/api/v1/billing/verify',
        body?: { purchaseToken: string; platform?: 'ios' }
      ): Promise<T> => {
        if (path === '/api/v1/billing/status') return makeStatus(false) as T;
        if (body?.purchaseToken === APPLE_JWS) {
          return { purchaseRef: APPLE_REF, productId: 'verory_cram_boost_pack', state: 'purchased', consumptionPending: false } as T;
        }
        const err = Error('PURCHASE_ACCOUNT_MISMATCH') as Error & { code?: string };
        err.code = 'PURCHASE_ACCOUNT_MISMATCH';
        throw err;
      },
    };
    const queryCreditPacks = jest.fn()
      .mockResolvedValueOnce([{ purchaseToken: APPLE_JWS, productIds: ['verory_cram_boost_pack'], transactionId: 'tx_r1', state: 'purchased' as const }])
      .mockResolvedValueOnce([{ purchaseToken: APPLE_JWS.replace('tx_1', 'tx_2') + 'x', productIds: ['verory_cram_boost_pack'], transactionId: 'tx_r2', state: 'purchased' as const }])
      .mockResolvedValueOnce([]);
    const store: CreditPackStoreClient = {
      platform: 'ios',
      getCreditPackOffers: async () => [usdOffer],
      queryCreditPacks,
      purchaseCreditPack: async () => [],
      finishPurchase: async () => {},
      cancelPendingPurchase: () => {},
      subscribe: () => ({ remove: () => {} }),
    };

    const client = new CreditPackClient(account, store);
    await expect(client.load(true, true)).resolves.toMatchObject({ lastRestoreOutcome: 'restored' });

    const mismatchClient = new CreditPackClient(account, {
      ...store,
      queryCreditPacks: jest.fn(async () => [
        { purchaseToken: APPLE_JWS + 'a', productIds: ['verory_cram_boost_pack'], transactionId: 'tx_r2', state: 'purchased' as const },
      ]),
    });
    await expect(mismatchClient.load(true, true)).resolves.toMatchObject({ lastRestoreOutcome: 'account_mismatch' });

    const emptyClient = new CreditPackClient(account, {
      ...store,
      queryCreditPacks: jest.fn(async () => []),
    });
    await expect(emptyClient.load(true, true)).resolves.toMatchObject({ lastRestoreOutcome: 'empty' });
  });

  test('formatTierSubtitle omits hardcoded KRW "원" while iOS StoreKit offers are loading', () => {
    const catalog = buildStoreCatalogPresentation(false);
    const coaching5 = catalog.recommended.find((item) => item.productId === 'verory_coaching_5')!;
    const mockHalf3 = catalog.accordionGroups
      .flatMap((group) => group.items)
      .find((item) => item.productId === 'verory_mock_half_3')!;

    expect(formatTierSubtitle(coaching5, undefined, true)).toBe('AI 코칭 5회');
    expect(formatTierSubtitle(mockHalf3, undefined, true)).toBe('6문항 × 3회');
    expect(formatTierSubtitle(coaching5, undefined, false)).toBe('AI 코칭 5회 · 회당 580원');
  });

  test('silent foreground reconcile (load(true, false)) passes sync=false and preserves lastRestoreOutcome', async () => {
    const account: BillingAccountClient = {
      sessionKey: () => 'sess-silent-resume',
      request: async <T>(path: '/api/v1/billing/status' | '/api/v1/billing/verify'): Promise<T> => {
        if (path === '/api/v1/billing/status') return makeStatus(true) as T;
        throw Error('UNEXPECTED_VERIFY');
      },
    };
    const queryCreditPacks = jest.fn(async () => []);
    const store: CreditPackStoreClient = {
      platform: 'ios',
      getCreditPackOffers: async () => [usdOffer],
      queryCreditPacks,
      purchaseCreditPack: async () => [],
      finishPurchase: async () => {},
      cancelPendingPurchase: () => {},
      subscribe: () => ({ remove: () => {} }),
    };
    const client = new CreditPackClient(account, store);
    const view = await client.load(true, false);
    expect(queryCreditPacks).toHaveBeenCalledWith(false);
    expect(view.lastRestoreOutcome).toBeUndefined();
  });

  test('load(true, true) preserves already-loaded offers if restore fails or is canceled', async () => {
    const account: BillingAccountClient = {
      sessionKey: () => 'sess-preserve-offers',
      request: async <T>(path: '/api/v1/billing/status' | '/api/v1/billing/verify'): Promise<T> => {
        if (path === '/api/v1/billing/status') return makeStatus(false) as T;
        throw Error('UNEXPECTED_VERIFY');
      },
    };
    const store: CreditPackStoreClient = {
      platform: 'ios',
      getCreditPackOffers: async () => [usdOffer],
      queryCreditPacks: jest.fn().mockRejectedValueOnce(Error('PURCHASE_CANCELED')),
      purchaseCreditPack: async () => [],
      finishPurchase: async () => {},
      cancelPendingPurchase: () => {},
      subscribe: () => ({ remove: () => {} }),
    };
    const client = new CreditPackClient(account, store);
    await client.load(false);
    expect(client.view().offers).toHaveLength(1);

    await expect(client.load(true, true)).rejects.toThrow('PURCHASE_CANCELED');
    expect(client.view().offers).toHaveLength(1);
    expect(client.view().offers[0]?.productId).toBe('verory_coaching_5');
  });
});
