import { BillingStatus, isAccountBinding, isProductId, isPurchaseToken, SubscriptionView } from './contracts';

export interface StorePurchase { purchaseToken: string; productIds: string[]; state: 'purchased' | 'pending' | 'unknown'; transactionId?: string }
export interface SubscriptionOffer {
  productId: string; basePlanId: string; offerToken: string; formattedPrice: string;
  currencyCode: string; billingPeriod: string; priceAmountMicros: string;
}
export interface BillingStoreClient {
  getSubscriptionOffers(productIds: string[]): Promise<SubscriptionOffer[]>;
  querySubscriptions(): Promise<StorePurchase[]>;
  purchaseSubscription(productId: string, basePlanId: string, offerToken: string, obfuscatedAccountId: string,
    expectedPrice: Pick<SubscriptionOffer, 'priceAmountMicros' | 'currencyCode' | 'billingPeriod'>): Promise<StorePurchase[]>;
  cancelPendingPurchase(): void;
  subscribe(listener: () => void): { remove(): void };
}
export interface BillingAccountClient {
  /** Changes on login/logout/refresh/account switch. Fences responses and checkout captured under an old session. */
  sessionKey(): string | null;
  /** Parent account transport attaches real account auth AND the existing Play install credential. */
  request<T>(path: '/api/v1/billing/status' | '/api/v1/billing/verify', body?: { purchaseToken: string; platform?: 'ios' }, headers?: Record<string, string>): Promise<T>;
}
export interface SubscriptionClientState { status: BillingStatus | null; offers: SubscriptionOffer[]; pending: boolean }
const denied: SubscriptionClientState = { status: null, offers: [], pending: false };
type OperationTicket={session:string;generation:number};
const safeText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max && !/[\x00-\x1f]/.test(v);
const validView = (v: any): v is SubscriptionView => v && /^play_[a-f0-9]{64}$/.test(v.purchaseRef) && isProductId(v.productId) && isProductId(v.basePlanId)
  && ['pending','active','canceled','grace','hold','paused','expired','revoked','unknown'].includes(v.state)
  && Number.isSafeInteger(v.expiresAtMs) && v.expiresAtMs >= 0 && Number.isSafeInteger(v.verifiedAtMs) && v.verifiedAtMs >= 0
  && typeof v.eligible === 'boolean' && typeof v.acknowledgementPending === 'boolean';
function parseStatus(raw: any): BillingStatus {
  if (!raw || typeof raw.available !== 'boolean' || !Array.isArray(raw.products) || raw.products.length > 8
    || !raw.products.every((p: any) => isProductId(p?.productId) && isProductId(p?.basePlanId))
    || !Array.isArray(raw.subscriptions) || raw.subscriptions.length > 8 || !raw.subscriptions.every(validView)
    || (raw.available ? !raw.products.length || !isAccountBinding(raw.obfuscatedAccountId) : raw.obfuscatedAccountId !== null || raw.products.length || raw.subscriptions.length))
    throw Error('BILLING_UNAVAILABLE');
  return { available: raw.available, obfuscatedAccountId: raw.obfuscatedAccountId, products: raw.products.map((p: any) => ({ productId: p.productId, basePlanId: p.basePlanId })),
    subscriptions: raw.subscriptions.map((v: SubscriptionView) => ({ ...v })) };
}
/** UI coordinator only. A server response may describe entitlement; it never grants local credits or AI authorization. */
export class SubscriptionClient {
  private generation = 0;
  private session: string | null = null;
  private state: SubscriptionClientState = { ...denied };
  private inFlight:OperationTicket|null = null;
  private queuedRestore = false;
  constructor(private readonly account: BillingAccountClient, private readonly store: BillingStoreClient) {}
  clearAccount() { this.generation++; this.session = null; this.state = { ...denied }; this.inFlight=null;this.queuedRestore = false; this.store.cancelPendingPurchase(); }
  view(): SubscriptionClientState {
    if (this.account.sessionKey() !== this.session) this.clearAccount();
    return { status: this.state.status && parseStatus(this.state.status), offers: this.state.offers.map(o => ({ ...o })), pending: this.state.pending };
  }
  private begin() {
    const session = this.account.sessionKey();
    if (!session) { this.clearAccount(); throw Error('ACCOUNT_REQUIRED'); }
    if (session !== this.session) this.clearAccount();
    if (this.inFlight) throw Error('PURCHASE_IN_PROGRESS');
    this.session = session;
    const ticket={ session, generation: this.generation };this.inFlight=ticket;return ticket;
  }
  private current(ticket: { session: string; generation: number }) {
    if (ticket.generation !== this.generation || ticket.session !== this.account.sessionKey()) {
      // A response from a retired generation must not clear the new account.
      if(ticket.generation===this.generation)this.clearAccount();throw Error('ACCOUNT_CHANGED');
    }
  }
  private async refresh(ticket: { session: string; generation: number }) {
    const status = parseStatus(await this.account.request<BillingStatus>('/api/v1/billing/status')); this.current(ticket);
    this.state = { status, offers: [], pending: false };
    if (!status.available) return;
    const rawOffers = await this.store.getSubscriptionOffers(status.products.map(p => p.productId)); this.current(ticket);
    if (!Array.isArray(rawOffers) || rawOffers.length > 64) throw Error('BILLING_UNAVAILABLE');
    const offers = rawOffers.filter(o => status.products.some(p => p.productId === o.productId && p.basePlanId === o.basePlanId)
      && safeText(o.offerToken, 4096) && safeText(o.formattedPrice, 128) && /^[A-Z]{3}$/.test(o.currencyCode)
      && /^P\d+[DWMY]$/.test(o.billingPeriod) && /^\d{1,19}$/.test(o.priceAmountMicros));
    this.state = { status, offers, pending: status.subscriptions.some(s => s.state === 'pending') };
  }
  private async verifyPurchases(purchases: StorePurchase[], ticket: { session: string; generation: number }) {
    this.current(ticket);
    if (!Array.isArray(purchases) || purchases.length > 8) throw Error('BILLING_UNAVAILABLE');
    const seen = new Set<string>();
    for (const purchase of purchases) {
      if (!purchase || !isPurchaseToken(purchase.purchaseToken) || !Array.isArray(purchase.productIds)) throw Error('BILLING_UNAVAILABLE');
      if (!purchase.productIds.some(id => this.state.status?.products.some(p => p.productId === id)) || seen.has(purchase.purchaseToken)) continue;
      seen.add(purchase.purchaseToken);
      // Also send PENDING for server status; device purchase state is never entitlement evidence.
      const verified = await this.account.request<SubscriptionView>('/api/v1/billing/verify', { purchaseToken: purchase.purchaseToken });
      this.current(ticket); if (!validView(verified)) throw Error('BILLING_UNAVAILABLE');
    }
  }
  async load(): Promise<SubscriptionClientState> {
    const ticket = this.begin();
    try { await this.refresh(ticket); return this.view(); }
    catch (error) { if(ticket.generation===this.generation)this.state = { ...denied }; throw error; }
    finally { if(this.inFlight===ticket)this.inFlight = null; }
  }
  async restore(): Promise<SubscriptionClientState> {
    const ticket = this.begin();
    try {
      await this.refresh(ticket);
      if (this.state.status?.available) {
        const purchases = await this.store.querySubscriptions(); this.current(ticket);
        await this.verifyPurchases(purchases, ticket); await this.refresh(ticket);
      }
      return this.view();
    } catch (error) { if(ticket.generation===this.generation)this.state = { ...denied }; throw error; }
    finally { if(this.inFlight===ticket)this.inFlight = null; }
  }
  async purchase(selected: SubscriptionOffer): Promise<SubscriptionClientState> {
    const selectedCopy = { ...selected }, ticket = this.begin();
    try {
      await this.refresh(ticket);
      const status = this.state.status;
      if (!status?.available || !status.obfuscatedAccountId || status.subscriptions.some(s => s.eligible || ['pending','hold','paused'].includes(s.state))) throw Error('BILLING_UNAVAILABLE');
      const offer = this.state.offers.find(o => o.productId === selectedCopy.productId && o.basePlanId === selectedCopy.basePlanId
        && o.offerToken === selectedCopy.offerToken && o.priceAmountMicros === selectedCopy.priceAmountMicros
        && o.currencyCode === selectedCopy.currencyCode && o.billingPeriod === selectedCopy.billingPeriod);
      // A changed offer/price must be displayed again before checkout. Never substitute another eligible offer silently.
      if (!offer) throw Error('OFFER_UNAVAILABLE');
      this.current(ticket);
      const purchases = await this.store.purchaseSubscription(offer.productId, offer.basePlanId, offer.offerToken, status.obfuscatedAccountId,
        { priceAmountMicros: offer.priceAmountMicros, currencyCode: offer.currencyCode, billingPeriod: offer.billingPeriod });
      this.current(ticket); await this.verifyPurchases(purchases, ticket); await this.refresh(ticket);
      return this.view();
    } catch (error) { if(ticket.generation===this.generation)this.state = { ...denied }; throw error; }
    finally { if(this.inFlight===ticket)this.inFlight = null; }
  }
  /** Mount after login, remove on logout/unmount. Foreground handler should also call restore(). */
  subscribe(onChange: (state: SubscriptionClientState) => void, onError: (error: unknown) => void): { remove(): void } {
    let removed = false;
    const reconcile = async () => {
      if (removed || !this.account.sessionKey()) return;
      if (this.inFlight) { this.queuedRestore = true; return; }
      const session=this.account.sessionKey(),work=this.restore(),generation=this.generation;
      const current=()=>!removed&&generation===this.generation&&session===this.account.sessionKey();
      try { const state = await work; if (current()) onChange(state); }
      catch (error) { if (current()) onError(error); }
    };
    const subscription = this.store.subscribe(() => { void reconcile(); });
    // Drain an event delivered during checkout once checkout's server verification has finished.
    const timer = setInterval(() => { if (this.queuedRestore && !this.inFlight) { this.queuedRestore = false; void reconcile(); } }, 1000);
    return { remove: () => { removed = true; clearInterval(timer); subscription.remove(); this.clearAccount(); } };
  }
}

/** Lazy native lookup keeps Node tests and non-Android startup safe; no stub purchase implementation. */
export function androidBillingStore(): BillingStoreClient {
  const { NativeModules, NativeEventEmitter, Platform } = require('react-native');
  const native = NativeModules.PlayBilling;
  if (Platform.OS !== 'android' || !native) throw Error('BILLING_UNAVAILABLE');
  return { getSubscriptionOffers: (ids) => native.getSubscriptionOffers(ids), querySubscriptions: () => native.querySubscriptions(),
    purchaseSubscription: (productId, basePlanId, offerToken, accountId, price) => native.purchaseSubscription(productId, basePlanId, offerToken, accountId,
      price.priceAmountMicros, price.currencyCode, price.billingPeriod),
    cancelPendingPurchase: () => native.cancelPendingPurchase(),
    subscribe: listener => new NativeEventEmitter(native).addListener('PlayBillingPurchasesChanged', listener) };
}
