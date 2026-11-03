import {privacyPolicyPage} from '../../src/server/accounts/privacyPolicyPage';
import {accountDeletionPage} from '../../src/server/accounts/accountDeletionPage';
import {privacyPolicySections,PRIVACY_POLICY_DATE,PRIVACY_POLICY_PUBLISHED_DATE,PRIVACY_POLICY_EFFECTIVE_DATE} from '../../src/config/privacyPolicy';
import {ACCOUNT_DELETION_COPY} from '../../src/config/accountDeletion';
import {AI_DATA_DISCLOSURE_VERSION,disclosureSections} from '../../src/config/aiDataDisclosure';

test('public policy renders the same unpublished revision and current/legacy billing distinction as the bundled notice',()=>{
  const page=privacyPolicyPage(),sections=privacyPolicySections();
  expect(PRIVACY_POLICY_PUBLISHED_DATE).toBeNull();expect(PRIVACY_POLICY_EFFECTIVE_DATE).toBeNull();
  expect(page).toContain('시행일: '+PRIVACY_POLICY_DATE);
  expect(page).toContain('개정안 공개일: 미정 (아직 공개하지 않음)');
  expect(page).toContain('개정안 시행일: 미정 (개정안)');
  expect(page).toContain('종전 방침에 표시된 시행일: 2026-10-19');
  expect(page).not.toMatch(/개정안 시행일: 2026-/);
  for(const title of sections.map(s=>s.title))expect(page).toContain('<h2>'+title+'</h2>');
  for(const text of ['무료 월 3회와 일회성 5·15·30회권','현재 판매하는 횟수권에는 자동결제가 없습니다.','과거 구독의 계약·잔여기간을 변경하거나 종료하지 않습니다.','구매·소모·환불 상태','새 유료 횟수권 구매'])expect(page).toContain(text);
  expect(AI_DATA_DISCLOSURE_VERSION).toBe(5);
  expect(disclosureSections().find(s=>s.title==='계정·결제 정보')!.body).toContain('과거 구독의 계약·잔여기간을 변경하거나 종료하지 않습니다.');
  expect(page).not.toContain('<script');expect(page).toContain('href="/account-deletion"');
});

test('public deletion remains a support request with local-data preservation and separate legacy subscription/refund steps',()=>{
  const page=accountDeletionPage();
  expect(page).toContain('mailto:'+ACCOUNT_DELETION_COPY.support+'?subject=');
  for(const text of ['이메일로 삭제 요청','이메일 작성 화면을 여는 것만으로 요청이 접수되지는 않습니다.','요청 접수는 삭제 완료와 다릅니다.','노트·녹음과 이미 내보낸 백업은 자동으로 지워지지 않습니다.','현재 판매하는 횟수권에는 자동결제가 없습니다.','남은 구매 횟수의 처리가 확정되지는 않습니다.','계정 삭제와 별도로 구독 취소·환불 절차','과거 구독의 계약·잔여기간을 변경하거나 종료하지 않습니다.'])expect(page).toContain(text);
  expect(page).toContain('https://play.google.com/store/account/subscriptions?package=com.justspeak.app');
  expect(page).toContain('실제 이관·파기 범위가 확인되지 않으면 삭제 완료로 표시하지 않습니다.');
  expect(page).not.toContain('다음 갱신');expect(page).not.toContain('<script');
});