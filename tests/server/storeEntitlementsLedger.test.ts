import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { SqliteCreditPackLedger } from '../../src/server/billing/creditPackLedger';
import { CreditPackService } from '../../src/server/billing/creditPackService';
import { SqliteStoreEntitlements } from '../../src/server/billing/storeEntitlementsLedger';
import { CREDIT_PACKS, PLANNED_STORE_PRODUCTS } from '../../src/commerce/billing/creditPacks';
import { purchaseReference } from '../../src/server/billing/playPublisher';
import { principal, binding } from '../helpers/billingFixtures';
import type { AccountRequestAuthority } from '../../src/server/accounts/accountSessionService';

let root: string;
let now: number;
let ledger: SqliteCreditPackLedger;
let entitlements: SqliteStoreEntitlements;
let publisher: any;
let service: CreditPackService;
let auth: AccountRequestAuthority;

const key = Buffer.alloc(32, 77);
const hash = 'a'.repeat(64);
const receipt = (i: number) => 'res_' + i.toString(16).padStart(32, '0');
const p = (id = 'fixture-account') => {
  const r = principal(id);
  if (r.account.kind === 'signed_in') r.account.session.expiresAtMs = now + 3600000;
  return r;
};
const playResponse = (productId: string, state = 'PURCHASED', consumed = false, acked = false) => ({
  kind: 'androidpublisher#productPurchaseV2',
  obfuscatedExternalAccountId: binding,
  purchaseStateContext: { purchaseState: state },
  acknowledgementState: acked ? 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' : 'ACKNOWLEDGEMENT_STATE_PENDING',
  orderId: 'GPA.1234-5678-9012-34567',
  purchaseCompletionTime: new Date(now).toISOString(),
  productLineItem: [{
    productId,
    productOfferDetails: {
      purchaseOptionId: 'buy',
      quantity: 1,
      consumptionState: consumed ? 'CONSUMPTION_STATE_CONSUMED' : 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
    },
  }],
});

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'verory-entitlements-'));
  now = Date.UTC(2026, 11, 1, 12);
  ledger = new SqliteCreditPackLedger(join(root, 'credit-packs.sqlite'), root, key, () => now);
  entitlements = new SqliteStoreEntitlements(join(root, 'store-entitlements.sqlite'), root, key, () => now);
  ledger.enroll(p());
  auth = {
    principal: p(),
    assertCurrent: jest.fn(),
    revalidate: jest.fn(async () => true),
    dispose: jest.fn(),
  } as unknown as AccountRequestAuthority;
  publisher = {
    getProductPurchase: jest.fn(async () => playResponse('verory_cram_boost_pack')),
    consumeProduct: jest.fn(async () => {}),
    acknowledgeProduct: jest.fn(async () => {}),
    listVoidedPurchases: jest.fn(async () => ({ voidedPurchases: [] })),
  };
  service = new CreditPackService({ ledger, entitlements, publisher, salesEnabled: true, allowTestPurchases: true, now: () => now });
});

afterEach(() => {
  entitlements.close();
  ledger.close();
  rmSync(root, { recursive: true, force: true });
});

test('non-consumable cram boost pack acknowledges without consuming and unlocks permanently', async () => {
  const token = 'token-cram-boost-0001';
  publisher.getProductPurchase.mockResolvedValueOnce(playResponse('verory_cram_boost_pack'));
  const verified = await service.verify(auth, token);
  expect(verified.productId).toBe('verory_cram_boost_pack');
  expect(publisher.acknowledgeProduct).toHaveBeenCalledWith('verory_cram_boost_pack', token);
  expect(publisher.consumeProduct).not.toHaveBeenCalled();

  const status = service.status(auth);
  // v102 backward compatibility: legacy products list stays strictly 3 CREDIT_PACKS
  expect(status.products.map(x => x.productId)).toEqual(CREDIT_PACKS.map(x => x.productId));
  expect(status.purchases).toHaveLength(0);
  expect(status.storeProducts?.map(x => x.productId)).toEqual(PLANNED_STORE_PRODUCTS.map(x => x.productId));
  expect(status.entitlements).toEqual({ cramBoostUnlocked: true, halfExamCredits: 0, fullExamCredits: 0 });
});

test('bundles grant AI coaching credits + cram boost + exam tickets atomically and consume once', async () => {
  const token = 'token-beginner-focus-0001';
  publisher.getProductPurchase.mockResolvedValue(playResponse('verory_beginner_focus'));
  await service.verify(auth, token);
  await service.verify(auth, token); // idempotent replay

  expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
  expect(ledger.status(p())).toMatchObject({ freeRemaining: 3, purchasedRemaining: 15, remaining: 18 });
  const status = service.status(auth);
  expect(status.purchases).toHaveLength(0); // legacy v102 filter excludes bundles from raw purchases[]
  expect(status.entitlements).toEqual({ cramBoostUnlocked: true, halfExamCredits: 1, fullExamCredits: 0 });
});

test('mock exam tickets deduct on start, refund only when 0 AI jobs started, and keep regular AI credits untouched', async () => {
  const accountId = 'fixture-account';
  expect(() => entitlements.startExamTicket(accountId, 'exam_0', 'half')).toThrow('MOCK_EXAM_TICKET_REQUIRED');

  publisher.getProductPurchase.mockResolvedValueOnce(playResponse('verory_mock_half_1'));
  await service.verify(auth, 'token-mock-half-1');
  expect(entitlements.entitlements(accountId).halfExamCredits).toBe(1);

  const started = entitlements.startExamTicket(accountId, 'exam_1', 'half');
  expect(started.entitlements.halfExamCredits).toBe(0);

  // Cancel before AI coaching -> ticket refunded
  const cancelled = entitlements.cancelExamTicket(accountId, 'exam_1');
  expect(cancelled).toEqual({ refunded: true, entitlements: { cramBoostUnlocked: false, halfExamCredits: 1, fullExamCredits: 0 } });

  // Start again and run AI job inside exam quota (does NOT touch regular AI coaching balance)
  entitlements.startExamTicket(accountId, 'exam_2', 'half');
  const resv = entitlements.reserveExamJob(accountId, 'exam_2', 'job_q1', hash);
  expect(resv.kind).toBe('admitted');
  expect(entitlements.reservationForCost(accountId, 'job_q1')).toEqual({ reserved: true, pool: 'paid', origin: 'real' });
  expect(entitlements.settleJob(accountId, 'missing_job', 'commit', receipt(99), hash)).toBe('missing');
  expect(entitlements.settleJob(accountId, 'job_q1', 'commit', receipt(1), hash)).toBe('committed');
  expect(entitlements.reservationForCost(accountId, 'job_q1')).toBeNull();

  // Cannot cancel/refund once AI job started
  const blockedCancel = entitlements.cancelExamTicket(accountId, 'exam_2');
  expect(blockedCancel.refunded).toBe(false);
  expect(ledger.status(p()).remaining).toBe(3); // regular AI credits untouched!
});

test('refund revocation revokes unused cram boost and exam tickets', async () => {
  const token = 'token-exam-all-in-one';
  publisher.getProductPurchase.mockResolvedValueOnce(playResponse('verory_exam_all_in_one'));
  await service.verify(auth, token);
  expect(entitlements.entitlements('fixture-account')).toEqual({ cramBoostUnlocked: true, halfExamCredits: 0, fullExamCredits: 3 });

  const ref = purchaseReference(token);
  entitlements.revokePurchase(ref);
  ledger.revokePurchase(ref);
  expect(entitlements.entitlements('fixture-account')).toEqual({ cramBoostUnlocked: false, halfExamCredits: 0, fullExamCredits: 0 });
  expect(ledger.status(p()).purchasedRemaining).toBe(0);
});
