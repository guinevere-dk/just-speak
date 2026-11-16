import { AccountState, hasActiveAccountSession, planAccountLogout } from '../../src/commerce/foundation/identity';
import { COMMERCE_FOUNDATION_ENABLED, MemoryEntitlementProjection, PurchaseVerifier, SubscriptionState,
  VerifiedPurchaseSnapshot } from '../../src/commerce/foundation/entitlements';
import { MemoryCreditLedger } from '../../src/commerce/foundation/credits';

const now = 1_000;
const signedIn = (id = 'account-a'): AccountState => ({ kind: 'signed_in',
  identity: { accountId: id, provider: 'google', subject: 'provider-subject' },
  session: { sessionId: 'session-a', accountId: id, expiresAtMs: 2_000, revoked: false } });
const snapshot = (state: SubscriptionState = 'active'): VerifiedPurchaseSnapshot => ({
  purchaseRef: 'fixture-purchase', accountId: 'account-a', packageName: 'com.justspeak.app',
  productId: 'fixture-only-product', state, expiresAtMs: 1_500, verifiedAtMs: 900,
});
/** Deliberately only in tests. It never calls Play or reads credentials. */
class FakeVerifier implements PurchaseVerifier {
  query = jest.fn(async (_purchaseRef: string) => ({ ...snapshot() }));
}
const policy = { packageName: 'com.justspeak.app', productIds: ['fixture-only-product'], maxVerificationAgeMs: 200 };
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('foundation is disabled; account identity requires a matching, live account session, not a local profile or install', () => {
  expect(COMMERCE_FOUNDATION_ENABLED).toBe(false);
  expect(hasActiveAccountSession({ kind: 'guest' }, now)).toBe(false);
  expect(hasActiveAccountSession(signedIn(), now)).toBe(true);
  const account = signedIn(); if (account.kind !== 'signed_in') throw Error('fixture');
  for (const session of [{ ...account.session, accountId: 'other' }, { ...account.session, revoked: true },
    { ...account.session, expiresAtMs: now }, { ...account.session, expiresAtMs: NaN }]) {
    expect(hasActiveAccountSession({ ...account, session }, now)).toBe(false);
  }
  expect(hasActiveAccountSession(account, NaN)).toBe(false);
});

test('logout is a non-destructive plan, leaves inputs intact and is distinct from store cancellation/account deletion', () => {
  const account = signedIn(), original = JSON.stringify(account);
  const result = planAccountLogout(account);
  expect(result).toEqual({ nextState: { kind: 'guest' }, revokeSessionId: 'session-a', clearAccountCredentials: true,
    clearEntitlementCache: true, deleteLocalLearningData: false, cancelStoreSubscription: false, deleteRemoteAccount: false });
  expect(JSON.stringify(account)).toBe(original);
  expect(planAccountLogout(result.nextState).revokeSessionId).toBeNull();
});

test.each<SubscriptionState>(['pending','hold','paused','expired','revoked','unknown'])('%s verified purchase grants no model eligibility', async state => {
  const verifier = new FakeVerifier(); verifier.query.mockResolvedValue(snapshot(state));
  const model = new MemoryEntitlementProjection(verifier, policy);
  await model.refresh('account-a', 'fixture-purchase');
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(false);
});
test.each<SubscriptionState>(['active','canceled','grace'])('%s keeps only the verified, unexpired model entitlement', async state => {
  const verifier = new FakeVerifier(); verifier.query.mockResolvedValue(snapshot(state));
  const model = new MemoryEntitlementProjection(verifier, policy);
  await model.refresh('account-a', 'fixture-purchase');
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(true);
  expect(model.decision(signedIn(), 'fixture-purchase', 1_500).eligibleInModel).toBe(false);
  expect(model.decision(signedIn('other'), 'fixture-purchase', now).eligibleInModel).toBe(false);
  expect(model.decision({ kind: 'guest' }, 'fixture-purchase', now).eligibleInModel).toBe(false);
});
test.each([
  { accountId: 'other' }, { purchaseRef: 'other' }, { packageName: 'wrong.app' }, { productId: 'client-chosen-product' },
  { expiresAtMs: NaN }, { verifiedAtMs: Infinity }, { state: 'client_says_paid' },
])('provider mismatch rejects rather than accepting client purchase claims: %j', async change => {
  const verifier = new FakeVerifier(); verifier.query.mockResolvedValue({ ...snapshot(), ...change } as VerifiedPurchaseSnapshot);
  const model = new MemoryEntitlementProjection(verifier, policy);
  await expect(model.refresh('account-a', 'fixture-purchase')).rejects.toThrow('VERIFICATION_MISMATCH');
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(false);
});
test('future/stale verification and expired session fail closed; mutable verifier output cannot alter saved state', async () => {
  const verifier = new FakeVerifier(), result = snapshot(); verifier.query.mockResolvedValue(result);
  const model = new MemoryEntitlementProjection(verifier, policy);
  await model.refresh('account-a', 'fixture-purchase');
  result.expiresAtMs = 9_000;
  expect(model.decision(signedIn(), 'fixture-purchase', 899).eligibleInModel).toBe(false);
  expect(model.decision(signedIn(), 'fixture-purchase', 1_101).eligibleInModel).toBe(false);
  expect(model.decision(signedIn(), 'fixture-purchase', 2_000).eligibleInModel).toBe(false);
});
test('expiry at the exact boundary denies even with fresh verification; policy inputs cannot be mutated to allow another product', async () => {
  const verifier = new FakeVerifier(), configured = { ...policy, productIds: [...policy.productIds] };
  const model = new MemoryEntitlementProjection(verifier, configured);
  verifier.query.mockResolvedValueOnce({ ...snapshot(), expiresAtMs: now, verifiedAtMs: now });
  await model.refresh('account-a', 'fixture-purchase');
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(false);
  configured.productIds.push('client-chosen-product');
  verifier.query.mockResolvedValueOnce({ ...snapshot(), productId: 'client-chosen-product' });
  await expect(model.refresh('account-a', 'fixture-purchase')).rejects.toThrow('VERIFICATION_MISMATCH');
  for (const invalid of [{ ...policy, productIds: [] }, { ...policy, maxVerificationAgeMs: 0 }]) {
    expect(() => new MemoryEntitlementProjection(verifier, invalid)).toThrow('INVALID_POLICY');
  }
});
test('notifications only request requery; neither a client claim nor notification creates an entitlement', async () => {
  const verifier = new FakeVerifier(), model = new MemoryEntitlementProjection(verifier, policy);
  expect(model.notification('fixture-purchase')).toEqual({ kind: 'requery_required', purchaseRef: 'fixture-purchase' });
  expect(verifier.query).not.toHaveBeenCalled();
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(false);
  await model.refresh('account-a', 'fixture-purchase');
  await model.refresh('account-a', 'fixture-purchase');
  await expect(model.refresh('other', 'fixture-purchase')).rejects.toThrow('PURCHASE_OWNER_MISMATCH');
  expect(verifier.query).toHaveBeenCalledTimes(2);
});
test('late successful query cannot overwrite a newer revoked purchase; verification errors withhold cached eligibility', async () => {
  const verifier = new FakeVerifier(), model = new MemoryEntitlementProjection(verifier, policy);
  const old = deferred<VerifiedPurchaseSnapshot>(); verifier.query.mockReturnValueOnce(old.promise);
  const oldRefresh = model.refresh('account-a', 'fixture-purchase');
  verifier.query.mockResolvedValueOnce(snapshot('revoked'));
  await model.refresh('account-a', 'fixture-purchase'); old.resolve(snapshot()); await oldRefresh;
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(false);
  await model.refresh('account-a', 'fixture-purchase');
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(true);
  verifier.query.mockRejectedValueOnce(Error('provider unavailable'));
  await expect(model.refresh('account-a', 'fixture-purchase')).rejects.toThrow('provider unavailable');
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(false);
});
test('old query rejection cannot erase a newer verified result; restart has no retained entitlement', async () => {
  const verifier = new FakeVerifier(), model = new MemoryEntitlementProjection(verifier, policy);
  const old = deferred<VerifiedPurchaseSnapshot>(); verifier.query.mockReturnValueOnce(old.promise);
  const oldRefresh = model.refresh('account-a', 'fixture-purchase');
  const rejection = expect(oldRefresh).rejects.toThrow('late failure');
  await model.refresh('account-a', 'fixture-purchase'); old.reject(Error('late failure')); await rejection;
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(true);
  expect(new MemoryEntitlementProjection(verifier, policy).decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(false);
});
test('getter-backed verifier cannot replace validated purchase ownership or state during storage', async () => {
  const verifier = new FakeVerifier(), model = new MemoryEntitlementProjection(verifier, policy);
  let accountReads = 0, stateReads = 0;
  verifier.query.mockResolvedValueOnce({ ...snapshot(),
    get accountId() { return ++accountReads === 1 ? 'account-a' : 'other'; },
    get state() { return ++stateReads === 1 ? 'revoked' as const : 'active' as const; },
  });
  await model.refresh('account-a', 'fixture-purchase');
  expect(accountReads).toBe(1); expect(stateReads).toBe(1);
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(false);
  expect(model.decision(signedIn('other'), 'fixture-purchase', now).eligibleInModel).toBe(false);
  await expect(model.refresh('other', 'fixture-purchase')).rejects.toThrow('PURCHASE_OWNER_MISMATCH');
});
test('unknown verifier fields are not read or retained, even when an enumerable getter throws', async () => {
  const verifier = new FakeVerifier(), model = new MemoryEntitlementProjection(verifier, policy);
  const raw = { ...snapshot() };
  Object.defineProperty(raw, 'rawProviderMetadata', { enumerable: true, get() { throw Error('raw metadata accessed'); } });
  verifier.query.mockResolvedValueOnce(raw);
  await model.refresh('account-a', 'fixture-purchase');
  expect(model.decision(signedIn(), 'fixture-purchase', now).eligibleInModel).toBe(true);
});
test('expired or logged-out account stays denied after a delayed successful provider callback', async () => {
  const verifier = new FakeVerifier(), model = new MemoryEntitlementProjection(verifier, policy), delayed = deferred<VerifiedPurchaseSnapshot>();
  verifier.query.mockReturnValueOnce(delayed.promise);
  const pending = model.refresh('account-a', 'fixture-purchase');
  const loggedOut = planAccountLogout(signedIn()).nextState;
  delayed.resolve({ ...snapshot(), verifiedAtMs: 2_000, expiresAtMs: 3_000 }); await pending;
  expect(model.decision(signedIn(), 'fixture-purchase', 2_000).reason).toBe('account_required');
  expect(model.decision(loggedOut, 'fixture-purchase', 2_000).reason).toBe('account_required');
});

const allocation = { allocationId: 'fixture-period-a', accountId: 'account-a', periodId: 'period-a', credits: 3 };
const job = { allocationId: allocation.allocationId, accountId: allocation.accountId, jobId: 'job-a', fingerprint: 'operation-input-digest', credits: 1 };
test('duplicate request/result/refund charges at most once; terminal retry cannot create another reservation', () => {
  const ledger = new MemoryCreditLedger([allocation]);
  ledger.reserve(job); ledger.reserve(job);
  expect(ledger.balance(allocation.allocationId)).toEqual({ available: 2, reserved: 1, committed: 0 });
  ledger.commit(job.accountId, job.jobId); ledger.commit(job.accountId, job.jobId);
  expect(ledger.balance(allocation.allocationId)).toEqual({ available: 2, reserved: 0, committed: 1 });
  ledger.refund(job.accountId, job.jobId); ledger.refund(job.accountId, job.jobId);
  expect(ledger.balance(allocation.allocationId)).toEqual({ available: 3, reserved: 0, committed: 0 });
  expect(ledger.reserve(job).status).toBe('refunded');
  expect(() => ledger.commit(job.accountId, job.jobId)).toThrow('INVALID_CREDIT_TRANSITION');
});
test('failed/canceled job releases reservation without charge; late completion cannot commit released credits', () => {
  const ledger = new MemoryCreditLedger([allocation]);
  ledger.reserve(job); ledger.release(job.accountId, job.jobId); ledger.release(job.accountId, job.jobId);
  expect(ledger.balance(allocation.allocationId).available).toBe(3);
  expect(ledger.reserve(job).status).toBe('released');
  expect(() => ledger.commit(job.accountId, job.jobId)).toThrow('INVALID_CREDIT_TRANSITION');
  expect(() => ledger.refund(job.accountId, job.jobId)).toThrow('INVALID_CREDIT_TRANSITION');
});
test('concurrent callbacks share one process-local reservation; competing jobs cannot overspend', async () => {
  const ledger = new MemoryCreditLedger([allocation]);
  await Promise.all(Array.from({ length: 20 }, () => Promise.resolve().then(() => ledger.reserve(job))));
  await Promise.all(Array.from({ length: 20 }, () => Promise.resolve().then(() => ledger.commit(job.accountId, job.jobId))));
  expect(ledger.balance(allocation.allocationId)).toEqual({ available: 2, reserved: 0, committed: 1 });
  const attempts = await Promise.allSettled(Array.from({ length: 4 }, (_, i) => Promise.resolve().then(() => ledger.reserve({ ...job, jobId: 'competing-' + i }))));
  expect(attempts.filter(x => x.status === 'fulfilled')).toHaveLength(2);
  expect(attempts.filter(x => x.status === 'rejected')).toHaveLength(2);
  expect(ledger.balance(allocation.allocationId).available).toBe(0);
});
test('ownership, input identity, period rollover and invalid amounts cannot reset or steal credits', () => {
  const nextPeriod = { ...allocation, allocationId: 'next-allocation', periodId: 'next-period' };
  const ledger = new MemoryCreditLedger([allocation, nextPeriod]); ledger.reserve(job);
  for (const change of [{ fingerprint: 'changed-input' }, { credits: 2 }, { allocationId: nextPeriod.allocationId }]) {
    expect(() => ledger.reserve({ ...job, ...change })).toThrow('IDEMPOTENCY_CONFLICT');
  }
  expect(() => ledger.reserve({ ...job, accountId: 'other' })).toThrow('ALLOCATION_OWNER_MISMATCH');
  expect(() => ledger.commit('other', job.jobId)).toThrow('UNKNOWN_JOB');
  for (const credits of [0, -1, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => ledger.reserve({ ...job, credits })).toThrow('INVALID_JOB');
  }
  ledger.commit(job.accountId, job.jobId); ledger.refund(job.accountId, job.jobId);
  expect(ledger.balance(nextPeriod.allocationId).available).toBe(3);
  expect(() => new MemoryCreditLedger([allocation, { ...nextPeriod, periodId: allocation.periodId }])).toThrow('INVALID_ALLOCATION');
});
test('mutable callers cannot alter allocations/jobs; a new instance loses jobs and is NOT a durable ledger', () => {
  const configured = { ...allocation }, ledger = new MemoryCreditLedger([configured]); configured.credits = 999;
  const result = ledger.reserve(job); result.credits = 0; result.status = 'refunded';
  expect(ledger.balance(allocation.allocationId).available).toBe(2);
  expect(ledger.reserve(job).status).toBe('reserved');
  const restarted = new MemoryCreditLedger([allocation]);
  expect(() => restarted.commit(job.accountId, job.jobId)).toThrow('UNKNOWN_JOB');
  expect(restarted.balance(allocation.allocationId).available).toBe(3);
});
test.each([-100, NaN, Infinity])('getter-backed allocations and reservations cannot inject %s credits or grow the validated balance', changedCredits => {
  let allocationReads = 0, creditReads = 0;
  const ledger = new MemoryCreditLedger([{ ...allocation, get credits() { return ++allocationReads === 1 ? 3 : 999; } }]);
  const captured = ledger.reserve({ ...job, get credits() { return ++creditReads <= 2 ? 1 : changedCredits; } });
  expect(allocationReads).toBe(1); expect(creditReads).toBe(1);
  expect(captured.credits).toBe(1);
  expect(ledger.balance(allocation.allocationId)).toEqual({ available: 2, reserved: 1, committed: 0 });
  ledger.commit(job.accountId, job.jobId);
  expect(ledger.balance(allocation.allocationId)).toEqual({ available: 2, reserved: 0, committed: 1 });
});
