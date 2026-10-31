import type {AccountExperienceHandle} from '../accounts/accountExperience';

export const QA_LABEL='QA SYNTHETIC / 실제 계정·잔액·결제 아님';
export const QA_BLOCKED='QA 전용: 연결·구매·삭제·동의 저장·외부 링크는 차단됩니다.';
export type BalanceScenario='balance'|'pending'|'error'|'refresh'|'debt'|'teen';
function freeze<T>(value:T):T{
  if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}
  return value;
}
/** Presentation data only: no principal, token, offer, native client or persistence. */
export function syntheticExperience(scenario:BalanceScenario,onBlocked:(method:string)=>void):AccountExperienceHandle{
  const state=freeze({phase:scenario==='error'?'error':'ready',billingModel:'credit-packs',busy:scenario==='refresh',
    operation:scenario==='refresh'?'refresh':null,purchaseReady:false,billingReady:false,aiReady:false,
    message:scenario==='error'?'QA 합성 연결 실패 · 잔액은 미확인입니다.':QA_BLOCKED,
    allowance:scenario==='error'||scenario==='refresh'?null:{model:'credit-packs',plan:scenario==='debt'?'free':'paid',total:scenario==='debt'?3:18,
      remaining:scenario==='debt'?3:18,available:scenario==='debt'?3:16,freeRemaining:3,
      purchasedRemaining:scenario==='debt'?0:15,reserved:scenario==='debt'?0:2,
      renewsAtMs:Date.UTC(2026,10,30),refundDebt:scenario==='debt'?4:0,exhausted:false},
    service:{ageDeclaration:{band:scenario==='teen'?'16_18':'19_plus',guardianPermission:scenario==='teen'}},
    creditBilling:{offers:[],pending:scenario==='pending',status:{available:false}},billingError:null,seller:null});
  const reject=(method:string)=>{onBlocked(method);throw Error('QA_SYNTHETIC_ACTION_BLOCKED: '+method);};
  const controller=Object.freeze({snapshot:()=>state,cancelPurchaseReview:()=>{/* local close only */},
    // This selects the request layout, not a service capability. Request still always rejects.
    deletionRequestsAvailable:()=>true,
    connect:async()=>reject('connect'),loadBilling:async()=>reject('loadBilling'),
    reviewCreditPurchase:()=>reject('reviewCreditPurchase'),purchaseCreditPack:async()=>reject('purchaseCreditPack'),
    requestDeletion:async()=>reject('requestDeletion'),restore:async()=>reject('restore'),refresh:async()=>reject('refresh')});
  return Object.freeze({state,controller}) as unknown as AccountExperienceHandle;
}
