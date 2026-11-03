import {ACCOUNT_DELETION_COPY} from '../../src/config/accountDeletion';
import {AI_DATA_DISCLOSURE_VERSION,disclosureSections} from '../../src/config/aiDataDisclosure';
import {PRIVACY_POLICY_DATE,PRIVACY_POLICY_DRAFT_DATE,PRIVACY_POLICY_PREVIOUS_EFFECTIVE_DATE,PRIVACY_POLICY_PUBLISHED_DATE,PRIVACY_POLICY_EFFECTIVE_DATE,privacyPolicySections} from '../../src/config/privacyPolicy';
import {CREDIT_PACKS,CREDIT_PACK_TERMS} from '../../src/commerce/billing/creditPacks';
import {privacyPolicyPage} from '../../src/server/accounts/privacyPolicyPage';
import {createDisclosureAcknowledgement,DISCLOSURE_STORAGE_KEY,DisclosureActionGate,requireCurrentDisclosure} from '../../src/services/aiDataDisclosure';

test('unpublished revision displays its draft status in both bundled and public notices without backdating its effect',()=>{
  expect(PRIVACY_POLICY_DRAFT_DATE).toBe('2026-11-03');
  expect(PRIVACY_POLICY_PREVIOUS_EFFECTIVE_DATE).toBe('2026-10-19');
  expect(PRIVACY_POLICY_PUBLISHED_DATE).toBeNull();
  expect(PRIVACY_POLICY_EFFECTIVE_DATE).toBeNull();
  expect(PRIVACY_POLICY_DATE).toBe('미정 (개정안)');
  const revision=privacyPolicySections().find(s=>s.title==='개정 및 적용 안내')!.body;
  for(const text of ['개정안 작성일: 2026-11-03','개정안 공개일: 미정 (아직 공개하지 않음)','개정안 시행일: 미정 (개정안)','종전 방침에 표시된 시행일: 2026-10-19']) {
    expect(revision).toContain(text);expect(privacyPolicyPage()).toContain(text);
  }
  expect(revision).not.toContain('개정안 시행일: 2026-10-19');
  expect(revision).not.toContain('개정안 시행일: 2026-11-03');
  expect(privacyPolicyPage()).toContain('시행일: 미정 (개정안)');
});

test('current single-purchase notice keeps the approved catalog and distinguishes outstanding legacy subscriptions',()=>{
  expect(CREDIT_PACKS.map(({productId,credits,priceKrw,currencyCode})=>({productId,credits,priceKrw,currencyCode}))).toEqual([
    {productId:'verory_coaching_5',credits:5,priceKrw:2900,currencyCode:'KRW'},
    {productId:'verory_coaching_15',credits:15,priceKrw:6900,currencyCode:'KRW'},
    {productId:'verory_coaching_30',credits:30,priceKrw:11900,currencyCode:'KRW'},
  ]);
  expect(CREDIT_PACK_TERMS.join('\n')).toContain('매월 무료 AI 코칭 3회는 이월되지 않으며 무료 횟수부터 사용');
  expect(CREDIT_PACK_TERMS.join('\n')).toContain('자동 결제 없이 선택한 횟수권만 한 번 결제');
  const privacy=privacyPolicySections().map(s=>s.body).join('\n');
  const ai=disclosureSections().map(s=>s.body).join('\n');
  for(const notice of [privacy,ACCOUNT_DELETION_COPY.billing]) {
    expect(notice).toContain('무료 월 3회와 일회성 5·15·30회권');
    expect(notice).toContain('현재 판매하는 횟수권에는 자동결제가 없습니다.');
  }
  for(const notice of [privacy,ai,ACCOUNT_DELETION_COPY.billing]) {
    expect(notice).toContain('이 안내 개정만으로 과거 구독의 계약·잔여기간을 변경하거나 종료하지 않습니다.');
  }
  expect(ACCOUNT_DELETION_COPY.billing).toContain('남은 구매 횟수의 처리가 확정되지는 않습니다.');
  expect(ACCOUNT_DELETION_COPY.local).toContain('노트·녹음과 이미 내보낸 백업은 자동으로 지워지지 않습니다.');
});

test('an existing version-4 owner must explicitly reconfirm version 5 without clearing another owner or local learning records',async()=>{
  expect(AI_DATA_DISCLOSURE_VERSION).toBe(5);
  const aKey=DISCLOSURE_STORAGE_KEY+':account:existing-a',bKey=DISCLOSURE_STORAGE_KEY+':account:existing-b';
  const oldA=JSON.stringify({scope_key:'account:existing-a',acknowledged_version:4});
  const oldB=JSON.stringify({scope_key:'account:existing-b',acknowledged_version:4});
  const data=new Map([[aKey,oldA],[bKey,oldB],['local-learning-fixture','preserve-note-and-audio-metadata']]);
  const storage={getItemAsync:jest.fn(async(k:string)=>data.get(k)??null),setItemAsync:jest.fn(async(k:string,v:string)=>{data.set(k,v);})};
  const a=createDisclosureAcknowledgement(storage,{key:'account:existing-a',assertActive:()=>{}});
  const b=createDisclosureAcknowledgement(storage,{key:'account:existing-b',assertActive:()=>{}});
  const action=jest.fn(async()=>{}),gate=new DisclosureActionGate(a,()=>{});
  await expect(requireCurrentDisclosure(a.readVersion)).rejects.toMatchObject({code:'DATA_PROCESSING_DISCLOSURE_REQUIRED'});
  await gate.run(action,true);await gate.confirm();
  expect(storage.setItemAsync).not.toHaveBeenCalled();expect(data.get(aKey)).toBe(oldA);
  await gate.run(action);gate.cancel();await gate.confirm();
  expect(action).not.toHaveBeenCalled();expect(data.get(aKey)).toBe(oldA);
  await gate.run(action);await gate.confirm();
  expect(action).toHaveBeenCalledTimes(1);expect(await a.readVersion()).toBe(5);
  expect(data.get(bKey)).toBe(oldB);expect(data.get('local-learning-fixture')).toBe('preserve-note-and-audio-metadata');
  await expect(requireCurrentDisclosure(b.readVersion)).rejects.toMatchObject({code:'DATA_PROCESSING_DISCLOSURE_REQUIRED'});
  const reopened=createDisclosureAcknowledgement(storage,{key:'account:existing-a',assertActive:()=>{}});
  await expect(requireCurrentDisclosure(reopened.readVersion)).resolves.toBeUndefined();
  expect(storage.setItemAsync).toHaveBeenCalledTimes(1);
});