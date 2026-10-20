import type {SubscriptionView} from './contracts';
const states={pending:'결제를 기다리고 있어요.',active:'구독을 이용 중이에요.',canceled:'취소한 구독을 만료일까지 이용할 수 있어요.',
  grace:'결제 정보를 확인해 주세요. 현재 구독은 이용할 수 있어요.',hold:'결제 문제로 구독이 일시 중지되었어요.',
  paused:'구독이 일시 중지되었어요.',expired:'구독이 만료되었어요.',revoked:'구독을 이용할 수 없어요.',unknown:'구독 상태를 확인해 주세요.'};
export function subscriptionStateCopy(value:Pick<SubscriptionView,'state'|'eligible'>){
  if(!value.eligible&&['active','canceled','grace'].includes(value.state))return '구독 상태를 다시 확인해 주세요.';
  return states[value.state];
}

/** Display selection only: never grants eligibility or changes server entitlements. */
export function currentSubscription(values:readonly SubscriptionView[]=[]):SubscriptionView|undefined{
 const rank=(v:SubscriptionView)=>v.eligible?0:['pending','hold','paused'].includes(v.state)?1:['active','canceled','grace','unknown'].includes(v.state)?2:3;
 return [...values].sort((a,b)=>rank(a)-rank(b)||b.verifiedAtMs-a.verifiedAtMs||b.expiresAtMs-a.expiresAtMs||a.purchaseRef.localeCompare(b.purchaseRef))[0];
}
