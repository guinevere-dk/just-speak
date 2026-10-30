# TASK-006 문구·표시 경로 비교

2026-10-31, **PRODUCTION_GO=false / P0 정책 게이트 OPEN**. Alpha86 `2804af014f81521311c2db5a1dedad3c7d732ded`, Alpha87 `5a22872d21263f33bdcb90e1b5164101fa03e68b`, 작업 기준 `8ee2d33917dea67407ccf2e1282c006d62f3e140`를 Git으로 비교했다. 기존 AAB/설치판/Play에 대한 현장 검사가 아닌 **소스 수준 비교**다. 비교한 정책 상수 6종은 86→87 사이 동일했다.

| 문구/원천 | 86/87 | TASK-006 이전 최신 / 이번 조치 | 실제 사용자 표시·배포 위험 |
| --- | --- | --- | --- |
| privacyPolicy.ts 결제·국외처리 | 구독 구매 토큰/구독 상태 중심 | 기존 TASK-003에서 무료 월3회·일회성5/15/30·자동결제 없음·구매/소모/환불 및 과거 구독 설명으로 변경. 이번 내용 변경 없음 | SettingsScreen→PrivacyPolicyNotice→privacyPolicySections: **앱 번들**의 읽기 전용 Modal. 서버 privacyPolicyPage→GET /privacy-policy는 별도 **remote HTML**. 서버만 바꿔도 구 앱 Modal은 갱신되지 않음 |
| privacyPolicy.ts 미성년/삭제 | 미성년 새 구독 제한, 구독 취소·환불 별도 | 기존 최신은 새 유료 횟수권 제한, 신청≠자동 환불/잔여분 처리, 과거 구독/백업 별도. 이번 내용 변경 없음 | 앱 번들·서버 HTML 모두 영향. 실제 서버 최신 여부 미확인; 새 앱만으로 remote 정책 정합성 해결 안 됨 |
| accountDeletion.ts billing | 다음 갱신을 원치 않으면 구독 취소 안내 | 기존 최신은 무료3·일회성 권·자동결제 없음·남은 횟수/환불·과거 구독 안내. 이번 변경 없음 | AccountDeletionSection의 상세 안내: **번들**. accountDeletionPage /account-deletion: **remote**. 앱 요청·이메일 링크는 접수 경로이며 실제 삭제 완료 증거 아님 |
| aiDataDisclosure.ts 계정·구독 정보 | 구독 토큰/상태, 로그인·구독 승인 문구 | 기준 HEAD에도 남아 있었음. 이번 **계정·결제 정보**로 바꾸고 유료 횟수권 구매/소모/환불·과거 구독을 구분 | 설정→AI 데이터 처리 안내, AI 요청 전 상세 안내의 AiDataDisclosureNotice→disclosureSections: **번들**. 서버 remote 페이지를 여는 WebView가 아님 |
| aiDataDisclosure.ts 사용자의 선택 | 만16~18세 새 구독 결제에 별도 동의 필요 | 이번 새 유료 횟수권 제한·보호자 이용 허락 본인 진술≠보호자 결제 승인 명시 | 번들 안내 버전4→5. 기존4 확인을 새 안내 확인으로 재사용하지 않음. 기존 exact-version gate/취소/계정별 확인 동작 유지. 법적 동의 취득을 새로 인증하는 변경 아님 |
| accountAge.ts | 만16세 이상, 16~18세 보호자 이용 허락은 본인 진술, 새 결제 제한 | 동일, 변경 없음 | 가입/계정 서비스·연령 UI의 **번들**. accountExperience review/purchase와 server accountBillingRoutes가 19_plus 외 구매를 차단. 가입을 19세 이상으로 제한하지 않음 |
| creditPacks.ts | 무료 월3 이월 없음·무료 우선, 최종 결과 정상 생성/저장 시1회·처리중 예약, 로컬 연습/열람 무료 | 동일, 가격/상품/약관 버전 유지 | CreditPackMembershipSection의 구매 가이드·금액/잔액 UI는 **번들**+인증된 **API 데이터**. Play 표시 가격은 native query 결과를 코드 KRW와 대조. 현재 Play 가격 재조회 아님 |
| 제품/구매 옵션 | 5/15/30, 2,900/6,900/11,900 KRW, buy | 동일. Android PlayBillingModule이 buy/KRW/offer token을 재검증, 서버 PurchaseV2도 buy·수량1 확인 | 로컬 정적 상품표와 Play API의 실제 offer는 구분. JS의 offer 형식 검증만으로 판매 승인 아님 |
| statutoryRetention.ts | 최소 계약/철회·결제5년, 불만3년, 광고6개월 | 동일, 이번 법적 해석/기간 변경 없음 | 삭제 상세·AI 안내·서버 HTML에서 공유 상수 사용. 노트/녹음 전체 보존으로 확대하지 않음. 실제 적용·분리 보존/외부 증거는 승인 전 |
| PRIVACY_POLICY_DATE | 2026-10-19 | **그대로 보존** | 시행일 자동 갱신/소급 선언 안 함. 최신 본문 실제 개정일·고지·동의·법률 승인자 확정 전 **P0 OPEN** |

## 노출 경로와 기능 경계

- PrivacyPolicyNotice는 원격 fetch 없이 공통 상수를 렌더링한다. 열람은 동의 기록을 저장하지 않는다.
- AccountDeletionSection은 자체 번들 안내를 보여 준 뒤 인증된 request API 또는 mailto 초안으로 연결한다. 202/접수와 completed를 구분하고 백업·결제 이동은 삭제를 실행하지 않는다. 원본 학습 DB/녹음·내보낸 백업은 자동 삭제하지 않는다.
- AiDataDisclosureNotice는 PageScroll 안에 본문/확인/취소를 제공한다. reviewOnly 열람·Back은 AI dispatch가 아니다. 안내 확인은 선택적 품질 개선 동의와 구별된다.
- CreditPackMembershipSection은 인증된 잔액의 free/purchased/reserved를 분리하고 pending·미성년·준비 전 구매를 차단한다. 서버 최종 결과가 검증·저장되어 정산된 경우에만 확정 차감한다. 대기/실패를 확정 차감으로 새로 표시하지 않았다.
- 현재 유료 삭제 executor는 자동 등록되지 않는다. 요청 접수만으로 실제 보존/파기/환불을 약속할 수 없다. TASK-003 외부 증빙·작업자 배출·법률 검토 및 TASK-004 복구 NO-GO 유지.

## 새 앱의 필요성과 실제 산출물 수준

기존86/87의 PrivacyPolicyNotice·AccountDeletionSection이 오래된 상수를 **자체 번들로 표시**하며 이번 AI 처리 안내도 번들이다. 따라서 서버 remote 페이지만 수정하는 것으로는 해결되지 않는다. 지시된 차기 로컬 소스 버전 **1.1.9(88)**을 app.json/appVersion.ts/build.gradle에 일치시켰다. 87의 Git/출시 기록은 보존했다. Play 현재 버전을 조회하지 않았으므로 **88의 업로드 가능성은 미확인**이며 충돌 확인 전 업로드 금지다.

서명 wrapper는 로컬 offline·비밀값 삭제/로그 마스킹·키 불변·서명 확인 기능이 있으나 Console 확인 버전과 외부 Firebase 입력이 필요하고, 기본 결과/로그 경로가 기존 출력과 겹친다. 이번에는 그 사전 조건을 충족한 안전한 signed 실행을 하지 않았다. 외부 키·비밀번호·Firebase 설정을 탐색하거나 직접 읽지 않았다. 고유 build/cache 경로로 시도한 compileDebugKotlin은 Firebase 리소스 입력 부족으로 실패했다. 실패를 우회하려고 가짜 Firebase 설정이나 검증 비활성화를 넣지 않았다.

대신 **오프라인 production Android JS 번들 및 Hermes bytecode만 생성**했다. [BUNDLE.json](TASK-006-BUNDLE.json)에 원본 정책/컴포넌트11개의 86/87/현재 hash와 source-map 일치, 번들 hash를 기록했다. AAB/APK·최종 native 앱으로 볼 수 없으며 `docs/releases/1.1.9-88-candidate.json`도 만들지 않았다.

## UI 증거와 남은 승인

Jest 실제 컴포넌트 함수/합성 React Native host로 결제 가격·처리중 잔액·안내 펼침/닫힘·Back·취소·확인·미성년 차단을 검증했다. 320/360/600dp와 글자180%에서는 실제 layout/primitives 함수의 스택·ScrollView·버튼 label 줄수 제한 없음만 확인했다. **실제 글꼴 렌더링/픽셀 잘림/터치·스크롤/Android Back 실기기 검증이나 스크린샷이 아니다.** 시각 QA는 미실행 게이트다.

출시 순서: (1) 법률/운영 담당의 시행일·고지·기존 사용자 안내 승인 (2) Play 버전 충돌·기존 Alpha 제공 상태의 별도 승인된 확인 (3) 기존 외부 입력을 안전하게 참조하는 고유 native/signing 빌드 (4) 개인정보·가격·미성년 제한·큰 글자 실제 화면과 서명/package/arm64/권한 검증 (5) 운영 서버 문구/삭제 처리·정산·복구 준비와 앱의 동시/순차 제공 계획 검토 (6) ChatGPT/운영자의 별도 배포/판매 결정. 먼저 새 앱만 제공하거나 먼저 remote만 변경하면 당분간 서로 다른 안내가 노출되므로 이를 숨기지 않는다. 현재 단계는 모두 로컬 검토 자료이며 실제 게시·설치·구매·고객 처리 승인 아님.
