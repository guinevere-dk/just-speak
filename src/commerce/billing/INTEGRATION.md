# VERORY 구독 통합 — 현재 상태 (2026-10-17)

## Play Console 주문·재무 제공 상태 실제 조회 — 2026-10-17 15:40 KST

사용자의 남은 확인 지시에 따라 기존 in-app browser의 로그인된 Play Console 세션을 재사용했다. 접근 복구 확인이며 새 로그인·계정 전환·자격증명/권한 생성은 하지 않았다. 앱 목록에서 Console 이름 그냥 말해와 패키지com.justspeak.app의 대응을 확인했다. 다른 앱 주문을 대상 앱 증빙으로 쓰지 않았다.

실제 화면 결과:

- 승인 상품verory_monthly_33, 기본 요금제monthly-33은 대한민국/매월 자동갱신/임시 상태로 표시됐다. 활성화 버튼은 누르지 않았다.
- 주문 관리에서 대상 앱만 선택하고 검색어 없이 표시된2008-01-01~2026-10-17 기간을 조회했다. 결과는 주문이 없습니다. 검색어 또는 필터를 변경해 보세요.였다. 이 조건에서 표시된 주문0건이며 전체 과거 거래의 절대적 부재나 테스트 이력 부재로 확대 해석하지 않는다.
- 보고서 다운로드→재무 화면 접근을 확인했다. 처음 다른 앱appId 문맥으로 열린 것을 대상 앱appId로 맞춰 확인했다. 수익/예상 판매실적/대한민국 Play 잔액 차감/Play Pass 수익/인보이스 결제 보고서가 모두 사용 가능한 월별 보고서 없음으로 표시됐다. 실제 파일/내용·다운로드 성공·장기 보존을 확인한 것으로 보고하지 않는다.

구매 확인 이메일·개별 주문/환불 세부자료·재무 파일의 실제 내용 대조는 표본이 없어 미확인이다. 현재 화면만으로 자체 확인서 추가 필요/불필요의 법률적 최종 판정을 내리지 않는다. Play 발급물을 우선 활용하고 부족분만 보완하는 방향은 유지한다. 주문 상세 API 호출·권한 검증이나 Gmail 영수증 조회도 수행하지 않았다. 기존 일반 브라우저의 다른 앱 주문/개인 이메일을 이 작업 증거에 복사하지 않았다. 기록에는 대상 패키지·표시 조건·건수·상태만 남긴다.

판매 활성화·실제/테스트 결제·주문 취소/환불·메일 발송·기기 조작·배포·보안/권한 변경0건. contractDeliveryReady/statutoryRetentionReady와 유료 계정 삭제 제한을 변경하지 않았다. 문서3개 갱신만 했으므로 런타임 검사/빌드는 반복하지 않고 이전 검증 소스의 해시가 그대로인지 확인했다. 대상 주문 조회 화면은 검토용으로 유지했다. 실제 발급물 확인은 기존 적격 주문자료를 확보하거나 별도로 승인된 결제 검증 단계에서 이어간다. 근거 .local-beta/legal-play-console-readonly-20261017/summary.json, console-observations.json.

## Play 영수증·거래 증빙 우선 활용 결정 — 2026-10-17

사용자가 Google Play의 구매확인서 제공을 지적했고 Play 제공 자료를 먼저 활용하는 방향에 동의했다. 별도 이메일/PDF 구매확인서 발급 기능을 필수 개발항목으로 선결정하지 않는다. 계약내용 제공 의무 자체를 면제한 것으로 해석하지 않으며, Play 확인 이메일·주문내역의 실제 제공 내용과 VERORY 거래조건을 대조해 부족분만 보완한다. contractDeliveryReady는 특정 발송 수단을 뜻하지 않는다. 현재 실제 영수증/개별 Console 기록과 제공 시점·보존/재열람 가능성은 미확인이고 해당 플래그를 켜지 않았다.

공식 자료와 현재 코드의 대조 결과:

| 항목 | 우선 활용할 근거 | 확인 결과와 보완 범위 |
| --- | --- | --- |
| 고객의 결제 확인 | Play 확인 이메일·주문내역 | Google 공식 안내상 제공됨. VERORY 실제 발급물의 내용/시점은 확인 전. 별도 발송 기능부터 만들지 않음. |
| 법정 계약정보 | 전자상거래법13조와 Play 결제·상품 화면 | 판매자, 상품 내용, 가격/지급, 공급, 철회/환불, 기술 조건, 분쟁 처리와 약관 확인 방법 등을 해당 거래에 맞게 대조해야 함. 월 총33회·기존 무료 사용분 포함·비이월 등 VERORY 조건이 Play 문서에 모두 담겼다고 단정하지 않음. 구매 전 고지와 구매 후 계약내용 제공은 각각 확인. |
| 결제/갱신/환불 | Orders API와 재무 보고서 | 문서상 주문·상품·금액/통화·시각·서비스기간·환불 사건 등을 제공. 갱신 주문번호의 회차 접미사를 유지하고 정기결제 갱신 취소와 개별 주문 취소/환불을 구분. 우리 앱의 실제 API 권한/자료 확보는 미실행. |
| 회계 대조 | 수익(Earnings) 보고서 | 예상 매출(Estimated sales)을 완전한 회계 기록으로 사용하지 않음. 공식 문서는 회계 용도로 수익 보고서 사용을 안내함. 고객 결제액과 세금/수수료 차감 후 개발자 정산액도 구분. |
| 우리 앱의 계약조건/공급 | 구매 당시 조건 버전·검증된 계정/주문 연결·권한 제공 기록 | 기존 review ticket은 메모리의 일회성 승인이고 영속 계약증빙이 아님. 구독 snapshot과 allowance 원장은 이용권 상태를 보여 주지만 전체 주문·금액·환불·계약정보 제공 증빙을 대체하지 않음. 기록할 최소 연결정보와 내용/시각만 보완 후보로 둠. |
| 불만·분쟁 및 광고 | 실제 문의 처리기록·당시 게시 내용 | Play가 앱 문의 처리와 모든 게시 버전을 보존한다고 가정하지 않음. 관련 기간/목적에 필요한 최소 자료와 열람 경로를 별도 검토. |

보존 구현의 최소 연결 후보는 검증된 주문번호(갱신 회차 포함), 불투명 내부 계정 참조, 패키지/상품/기본 요금제, 실제 결제 금액·통화, 결제/공급/환불 사건 시각·상태, 당시 조건 버전/보존 사본 참조, 권한 제공 시각/기간이다. 목록 전체를 지금 수집하거나 원본 API 응답 전체를 저장하도록 승인한 것이 아니다. 구매토큰·OAuth 자격증명을 장기 문서에 넣지 않으며 카드정보·원문 노트/녹음/AI 본문을 거래증빙으로 복사하지 않는다. 필요한 소비자 연결과 문의 처리 증빙의 범위를 운영·보안 검토 후 확정한다.

장기 재조회 보장과 단기 구독상태 조회를 구분한다. Google 공식 구독 수명주기 문서는 구매토큰의 구독상태 API 조회 유효기간을 만료 후60일까지로 설명한다. 이를 Orders API/재무 보고서 전체의 보존기한으로 확대 해석하지 않는다. Play가 우리 법정 기간 전체에 걸쳐 필요한 자료를 제공/재열람하게 해 준다고 현재 자료만으로 보장할 수 없다. 시행령6조의 기간·이용자 열람/저장·분리 보존 요건에 맞춰 확보/보관 수단을 정해야 한다. 기존 SqliteStatutoryRetention은 검토된 기산일을 받는 독립 보존 후보이며 운영 연결·완전한 이관·키/주기적 파기 확인 없이 statutoryRetentionReady나 유료 계정 삭제를 열지 않는다.

실행 결과: 공식 문서/코드 대조와 기존 문서3개 갱신 완료. 실제 Console/영수증/API 응답 검증·키/권한 생성·실결제·자료 수집/이관·기기 조작·판매/배포0건. 런타임 코드·준비 플래그·DB/정책 변경0건. 문서 변경만 있으므로 테스트/타입/빌드를 반복하지 않고 이번 차이·공식 근거·런타임 무변경을 확인했다. 다음 실증에서는 기존 접근 권한과 기존 주문자료를 우선 활용하고, 새 실결제를 이 확인의 전제로 만들지 않는다. 실제 자료가 없으면 기능별 미확인으로 남긴다. 근거 .local-beta/legal-play-evidence-review-20261017/summary.json 및 evidence-matrix.json.

출처: [Google Play 주문내역/확인 이메일](https://support.google.com/googleplay/answer/2850369?hl=ko), [Play 구독 고지 정책](https://support.google.com/googleplay/android-developer/answer/9900533?hl=ko), [Orders API](https://developers.google.com/android-publisher/api-ref/rest/v3/orders), [월별 재무 보고서](https://support.google.com/googleplay/android-developer/answer/6135870?hl=en), [구독상태 조회 유효기간](https://developer.android.com/google/play/billing/lifecycle/subscriptions), [전자상거래법13조](https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1027063329), [시행령6조](https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1018638379).

## 법적 보완 5단계 구독 거래조건·환불·거래기록 보존 준비 — 2026-10-17

subscriptionTerms.ts에 구독 조건 v1을 두었다. 승인 상품 verory_monthly_33/monthly-33, 한국 월12,900원, 자동 월 갱신, 유료 월총33회·무료3회 추가 없음, 무료3회/로컬 연습 선택, 최초/새 무료기간 전환 시 기사용분 포함, 미사용분 비이월, 구매 확인 후 제공을 고지한다. 갱신 취소는 기존 기간 이용 후 다음 결제 중단이며 자동 환불과 구분한다. 별도 환불·법정 청약철회 요청, 분리 가능한 미제공 부분·하자/다른 제공 등 권리를 남기고 일괄 환불 불가·철회권 포기 동의를 넣지 않았다. Google Play와 스픽 공식 취소/환불 안내를 비교했으며 스픽의 자체 전액 환불 보장을 VERORY에 복사하지 않았다.

프로필 구독 조건 확인→가격/조건·판매자 표시→체크→현재 가격이 적힌 Google Play 결제 버튼 순서다. AccountExperience.reviewPurchase는 계정 controller·활성 서버 세션·거래조건 버전·표시 가격/offer에 연결된 일회성 메모리 capability이며 실제 계약·결제·보호자 확인 영수증이 아니다. 닫기·계정 종료·다른 작업/새로고침·가격 변경·재사용을 차단한다. 마지막 UI 경합에서 이전 확인 콜백이 다시 연 화면의 새 확인을 이용하던 경우를 저장된 보강 전 화면에서 실제1 FAIL로 재현하고, 화면 인스턴스 대조 뒤 해당34개 화면 검사를 모두 통과했다. 알려진 로컬 결제 사전확인 실패는 기존 AI/무료 횟수·구매 복원을 막지 않으며 외부 오류는 이 예외로 처리하지 않는다. 무료 횟수 갱신과 취소 구독 이용 종료 날짜도 구분한다.

설정의 구독·결제 영역과 구독 안내에 Google Play 관리·취소/환불/거래내역 및 문의메일 링크를 추가했다. VERORY 로그인·구매 성공·거래조건 동의를 링크 접근의 조건으로 삼지 않는다. 링크 열기·메일 작성은 접수/취소/환불 완료가 아니며 연결 실패에는 문의메일을 표시한다. 과거 SubscriptionSection은 복원/상태/관리만 제공하고 새 구매는 연령·거래조건 확인을 갖춘 프로필 경로로 안내한다. 미성년자 AI 허락을 결제 동의로 쓰지 않으며 법정대리인 동의 없는 계약의 취소 가능성을 안내한다. 실제 보호자 결제 동의 확인 절차 전 새 미성년 결제는 계속 보류하고 문의 경로를 제공한다.

새 독립 legal-records.sqlite schema1의 SqliteStatutoryRetention을 구현했다. 필요한 완료 거래 증빙을 검토된 기산일과 함께 명시적으로 받으며 계약/청약철회·결제/공급60개월, 불만/분쟁36개월, 표시/광고6개월로 보존한다. 진행 중 계약·미해결 분쟁을 임의로 종료했다고 추정하지 않는다. 본문 AES-256-GCM, 소유자 인덱스 HMAC, 승인된 영속32-byte 키 주입, 키 확인 표식, 동일 증빙 멱등/변경 거절, 달력 기반 기한, 시작·읽기·입력/명시적 만료 정리, secure_delete/WAL 정리 실패 보류를 검증했다. 노트·녹음·AI 본문을 자동 이관하지 않으며 HMAC을 익명화로 보장하지 않는다. 새 HTTP 수집 경로·운영 타이머·키 생성은 없다. 거래기록 보존 내용은 미게시 안내v3·삭제 요청/외부 요청 페이지 초안에도 반영했다.

판매자 공개정보는 사용자 제공 자료로 채웠다(2026-10-17): 디케이 소프트(DK Soft), 대표 신동권, 사업자등록566-63-01071, 기존 사업장 주소/문의 연락처, 통신판매업2026-경기송탄-0137, 신고기관 경기도 평택시. 첨부 화면 판독이며 독립적인 현재 등록상태/진위 조회 완료를 의미하지 않는다. saleReadiness는 판매자 표시 완비와 계약내용 서면 제공·법정 보존 처리 준비의 명시적 확인을 함께 요구하며 실제 기본값은 미설정/새 판매 닫힘이다. 값 존재는 정부 등록 조회나 법률 검토의 완료를 뜻하지 않는다. 실제 계약 서면 제공·완전한 Play 주문/갱신/환불 증빙 수집·진행 중 자료의 보존·운영 저장소/키/정기 파기·외부 지원/백업/로그 범위 확인은 남는다. 기존 구독/allowance snapshot을 완전한 회계 증빙으로 취급하지 않는다. 실제 이관/외부 보존 범위 확인 전 기존 유료 계정 삭제 차단은 유지한다. 이 독립 저장소만으로 기존 유료 계정의 삭제를 승인하지 않는다.

검증: 전체180 suites/2027 PASS·2 intentional skips 후 마지막 화면 인스턴스 조건1개를 보강하고 동일 이름/개수의 프로필1 suite/34 PASS로 해당 결과만 대체 대조했다. 합산 중복/남은 FAIL0, 단계4 대비 신규24개다. 마지막 타입 검사와111개 원본 해시가 일치하는 account-verification 로컬 서버 빌드 PASS. 첫 전체의 새 고지 항목 기대 목록1건 보정, Node 종료(-1073740791)의 미완료 실행, CLI 정규식 인용 오류의 재현 미수행 실행은 별도 보존하며 성공/제품 재현으로 집계하지 않았다. 실제 보강 전 재현은 저장된 화면과 동일 합성 검사로1 FAIL·33 PASS, 수정 후34 PASS다. Expo19/21은 기존 native 동기화와 패치3종 차이이며 의존성 변경0이다.

완료는 코드·합성 검증/판매 준비다. 실제 기기/설치·로그인·결제·구독 취소/환불·거래기록 이관/계정 삭제·외부 업로드·운영/Play 설정 변경·판매 활성화·배포0건. 학습DB8·소유권metadata3·계정서비스 version2/schema2, 원음·백업·월 가격/총 횟수·모델·프롬프트·보안/canary 기본값은 유지한다. 전체 법률 준수, 게시된 약관, 실제 판매/보존/보호자 확인 완료를 선언하지 않는다. 다음6번은 AI 표시/신고다. 근거 .local-beta/legal-stage5-20261017/summary.json, verification-inventory.json, sale-and-retention-readiness.json, 원본 JSON/로그.

출처: [Google Play 구독 정책](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en), [스픽 취소 안내](https://help.speak.com/ko/articles/8880401), [스픽 별도 환불 요청](https://help.speak.com/ko/articles/5358401), [전자상거래법 제13조](https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1029561825), [제17·18조](https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1031806071), [시행령 제6조](https://www.law.go.kr/LSW/lsSideInfoP.do?docCls=jo&joBrNo=00&joNo=0006&lsiSeq=269055&urlMode=lsScJoRltInfoR).

최신 구현/검증 상태는 [계정 AI·구독 연결](../../../docs/VERORY_ACCOUNT_AI_SUBSCRIPTION_2026-10-17.md)을 따른다. 아래 2026-10-04 원문은 과거 준비 기록이다.

- 승인·저장 이력: `verory_monthly_33` / **`monthly-33`**, 한국 월 **12,900원**, 무료 월 **3회**, 유료 월 **총 33회**. 무료 3회를 추가하지 않는다. Play 무료 체험을 만들지 않는다. 판매 활성화는 미실행이며 이번 턴 Console 재조회는 하지 않았다.
- Billing 9.1.0과 `PlayBillingPackage()` native 등록은 이미 소스에 있다. 아래의 미등록·v23·60회·상품 없음 문구는 현재 상태가 아니다.
- 새 프로필 카드/구독 창과 말하기는 동일 계정 `AccountExperience`를 사용한다. 승인된 상품·기본 요금제·한국 월 가격과 다른 신규 offer는 노출/구매하지 않는다. 구매 복원과 서버 재검증 후에만 allowance를 다시 읽는다.
- 현재 정상 root의 기본 연결 검증 모드는 AI/checkout을 열지 않는다. 운영 전체 계정 AI/Publisher/암호화 저장/ACK 재처리/RTDN/최종 Play 실검증은 준비 확인과 별도 승인 범위다. 자동 운영 활성화·실결제·신규 키/권한은 실행하지 않았다.

---

## 과거 통합 기록 (2026-10-04)

# VERORY subscription integration — local preparation

This branch is based on draft PR 3 head `12d8e6f4bfc5527702b7ef4318fe05b04142279a`. It adds real Play Billing API adapters, a separate UI/client coordinator, an encrypted server purchase-token store, and optional authenticated HTTP hooks. It does not activate billing, configure prices, grant answer credits, change account/navigation files, or deploy anything. The existing commerce foundation remains disabled. No raw audio is involved.

The parent reported a read-only Console audit on 2026-10-04: VERORY has no subscription products/base plans; RTDN is disabled with no Pub/Sub topic; existing service accounts have no VERORY app permission; there is no confirmed matching Firebase/auth app. These are reported integration facts, not new checks performed in this worker's environment. None was changed here.

## Native handoff

`android/app/build.gradle` includes `com.android.billingclient:billing:9.1.0`. Its published AAR manifest contains `com.android.vending.BILLING` and the billing-service query. Billing 9.1.0 is the version currently shown by the [official integration guide](https://developer.android.com/google/play/billing/integrate) and [release notes](https://developer.android.com/google/play/billing/release-notes).

The parent must add **one line** inside `PackageList(this).packages.apply` in `MainApplication.kt`:

```kotlin
add(PlayBillingPackage())
```

The worker intentionally did not edit this shared registration file. No namespace, signer, version code, DB version or model/prompt configuration was changed. The parent owns the final Kotlin/Gradle build and registration; downloading dependencies does not prove an installed store checkout works.

## Account/client handoff

Construct `SubscriptionClient(accountClient, androidBillingStore())` after the native module is registered. `BillingAccountClient` requires:

- `sessionKey(): string | null`: changes for login, logout, account switch and session replacement. This is only an in-memory concurrency key, not authorization evidence.
- `request<T>(path, body?)`: the real account transport must attach authenticated account credentials **and** the existing licensed-install credential, use HTTPS outside local development, bound request/response sizes and timeouts, and sanitize errors. Preserve installation/Play Integrity checks and provider-independent rate/concurrency limits. Header naming is owned by the account worker; this module does not redefine that contract.

Mount `<SubscriptionSection client={client} accountSessionKey={currentSessionKey} />` in the account worker's chosen settings/account surface. Pass `null` for the client if native billing/server configuration is unavailable; that displays an honest unavailable state. Clear/remove the client on account logout or switching. Clearing calls native cancellation immediately; its atomic generation fences checkout preparation and queued details callbacks. Once Play checkout has launched, store UI can still complete for the original binding; account UI must avoid changing identity during active checkout, fence delayed results, and offer restore after returning. It never transfers ownership to a new account. Foreground and store-purchase events requery/restore. Store callbacks cannot grant credits; token verification and a subsequent server status read determine displayed eligibility. Delayed account responses are fenced, duplicate tokens are deduplicated, and changed prices/offers require redisplay before checkout.

The card displays Play's localized price and billing period, renewal/cancellation wording, pending/grace/hold/paused/expiry state, restore/status and Google Play subscription management. It promises no unapproved answer allowance. Its style is deliberately small so the parent can place it in the existing account surface.

## Server handoff

Exported optional mounting hook: `createBillingRouteHandler({ authenticateAccount, authorizeInstallAndQuota, subscriptions? })`. It handles only:

| Route | Body | Result |
| --- | --- | --- |
| `GET /api/v1/billing/status` | none | `BillingStatus` with configuration, server-issued account binding and queried subscriptions |
| `POST /api/v1/billing/verify` | exactly `{ purchaseToken: string }` | verified `SubscriptionView`; no raw receipt/token in response |

`authorizeInstallAndQuota(req)` must validate the existing install authorization and enforce limits before provider work. It returns `false` when denied or `{ release(): void }` for an admitted request; the route releases that concurrency admission in `finally`, including provider/auth/body failures. `authenticateAccount(req)` must resolve a current verified server session, returning `{ account: BillingAccountState, obfuscatedAccountId: string }`, never trusting request-body account IDs or a local profile. `BillingAccountState` keeps the existing account/session shape with a provider-neutral identity. The real account service must verify its actual provider (including email/password); never relabel a password identity as Google. The older commerce foundation is Google-only and requires a coordinated identity/projection adapter before paid work. `obfuscatedAccountId` is a **stable server-issued opaque identifier**, 16–64 URL-safe characters, consistent across sessions/devices for that account. Do not use email or an install/local-profile identifier. Account binding creation and persisted mapping are owned by the account service; this worker creates no credential or identity project.

`SubscriptionService` additionally requires a real `revalidate(principal)` hook before/after asynchronous work and a **trusted synchronous idempotent `reconcileVerifiedEntitlement(principal, snapshot): undefined` hook**. The hook must enforce current account/session authority and publish server entitlement under the approved benefit/period policy, including revoking/withholding eligibility for pending/hold/paused/expired/unknown states. It runs for every verified state, so a later denial cannot leave an earlier paid entitlement active. It must not interpret a Play callback as a credit grant. Publication runs inside the source store’s `BEGIN IMMEDIATE` ticket guard. Every integration path must lock source store → commerce store, publish the local projection synchronously, check current session/expiry inside that publication, and return exactly `undefined`. No Promise, network request, or `await` is permitted. Async functions are rejected at construction and Promise/non-undefined returns are rejected at runtime; an ordinary function that starts async side effects would violate this trusted contract. The existing asynchronous commerce refresh cannot be passed directly: an approved synchronous verified-snapshot ingestion adapter is required. The two databases do not form a crash-atomic transaction; publication must be idempotent and recoverable. No no-op reconciliation hook may be installed in production. Wire account logout/revocation to `SubscriptionService.invalidateAccount(accountId)` synchronously to fence pending verification; revoke actual account sessions separately. If commerce entitlements/credits are later linked, invalidate those account projections too and refresh authoritative subscription state before admitting paid work.

The verification sequence is: authenticate → invalidate previous verification for this purchase → Google query → validate allowed plan/account/state/expiry → revalidate session → durably bind encrypted token/snapshot → trusted delivery → revalidate → server acknowledgement → revalidate. Delivery failure withholds acknowledgement and successful status. Ack failure retains durable pending metadata and is retried after a new Google query during status/restore. Delivery must be idempotent because restore/renewal/reconciliation may repeat it. A unique provider-period grant policy belongs in the existing durable commerce repository, not this client or purchase callback; it is intentionally not invented here.

`GooglePlayPublisher(getAccessToken, 'com.justspeak.app')` accepts a provider-issued OAuth access-token function. The required scope is [`https://www.googleapis.com/auth/androidpublisher`](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2/get); this differs from Play Integrity's scope. The package is fixed in the server API path, not asserted by a client or echoed in the subscriptionsv2 response. Product/base-plan, external account binding, state and expiry are checked from Google's response. Acknowledgement uses the [server acknowledge endpoint](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptions/acknowledge). Adapter HTTP errors are sanitized and requests have a timeout/body bound; no token-bearing URLs/provider responses are logged.

`SqliteSubscriptionStore('/approved/new/directory/subscriptions.sqlite', '/approved/new/directory', encryptionKey)` requires a stable **approved 32-byte Buffer**, supplied by server secret management. It uses AES-256-GCM with account/ref authenticated data, a SHA-256 non-secret purchase reference, SQLite FULL/WAL transactions and cross-connection revision fences. Exact separate schema validation rejects learning/beta/commerce DBs, symlinks and hardlinked files/sidecars. Keep the new directory protected and use one host/local disk; backups, key rotation, historical receipt retention/account deletion policy, and multi-server coordination require operational implementation before sale. Never generate/configure the encryption key during this task. Tests use fixed, visibly fake fixture keys only.

Non-secret policy loader: `subscriptionPolicyFromEnv(env)` reads `VERORY_PLAY_SUBSCRIPTION_PRODUCTS_JSON` as an array of `{ productId, basePlanId }`, with missing configuration producing an empty array/unavailable status. `VERORY_PLAY_ALLOW_TEST_PURCHASES` is explicitly `0`/`1` (default false). No production IDs, price or answer allowance are supplied here. Only after product/pricing approval and provider/delivery readiness should the parent instantiate/mount the enabled service. With no service, authenticated status returns `{ available:false, obfuscatedAccountId:null, products:[], subscriptions:[] }`; verify returns `BILLING_UNAVAILABLE`.

## Scope and readiness blockers

This minimal flow supports one ordinary auto-renewing base plan per configured product, without trials/discount offers, prepaid plans, installments, multi-item subscriptions or replacement tokens. Unsupported plans fail closed. Linked tokens are deliberately rejected until atomic revocation/reconciliation is added, as required by the [official security guidance](https://developer.android.com/google/play/billing/security). No upgrade/downgrade flow is offered. Play-center out-of-app resubscription uses a distinct expired-account association contract and is explicitly unsupported/fail-closed until implemented and verified; do not claim that restoration scenario works. Native launch also excludes installments and rechecks a single infinite recurring phase plus displayed amount, currency and period.

Active, canceled-but-unexpired and grace can be eligible; pending, hold, paused, expired, revoked and unknown cannot. Provider failure never falls back to cached eligibility. Status requeries server-known tokens, including subscriptions missing from the device inventory. Without RTDN, a stored snapshot alone is not sufficient permission for any future AI dispatch. Old tokens beyond Google's query lifetime currently fail closed; historical token retirement/support policy must be implemented before a long-running production service. The store currently caps bound purchases at eight per account to bound reconciliation work; old-purchase archival/retention must be resolved before sale. No RTDN endpoint is exposed without a verified notification-authentication contract.

Before a real purchase can be claimed ready, the parent must complete:

1. Register and compile the native package in the final billing-capable AAB; inspect the merged permission and install via the licensed Play test channel.
2. Confirm/create the matching account provider/app and stable binding mapping under explicit authorization; verify real account sessions and revocation independently.
3. Obtain action-time approval for Android Publisher API/service access, VERORY app permission and persistent encryption-key configuration. No other app's service account may be silently reused or re-scoped.
4. Approve/configure actual Play subscription/base-plan/region pricing, the benefit/period policy and verified total-cost gates. The historical KRW 12,900 / 60-answer idea remains provisional, not configured or promised.
5. Wire real server auth/install/quota hooks and approved idempotent delivery, plus lifecycle reconciliation/retention and acknowledgement recovery when the app is closed. Configure authenticated RTDN or a durable server reconciliation job under separate authorization; no polling automation or cloud deployment was created here.
6. Run licensed test purchases/restore on the next approved test artifact, including interruption, pending completion, acknowledgement retry, cross-account theft, expiry/hold/refund/revocation and DB/audio preservation. No live purchase or paid API/device store checkout was performed by this worker.

Current v23 remains the existing Internal Testing version without these account/subscription changes. Local code/tests are preparation evidence, not real purchase acceptance.

## Local verification (2026-10-04)

- TypeScript compile: passed.
- Full offline Jest: **94 suites / 1,111 passed / 2 online-only skipped**. This adds 89 tests to the reported PR 3 baseline. Test providers/transports/keys are visibly fake; the default Jest external-network guard remains in force.
- Covered server/query authority, account theft, allowed products/plans, purchase lifecycle states and expiry, encrypted token close/reopen, foreign DB/hardlink protection, cross-connection/out-of-order verification, multi-purchase status races, revoked/expired sessions, trusted delivery failure, acknowledgement retry, restore duplicates, changed offers/prices, logout during checkout, and HTTP auth/body/error/concurrency release boundaries.
- `git diff --check`: passed.
- `expo install --check`: online attempt blocked by HTTP proxy Forbidden. Offline advisory check reports dependencies up to date; it explicitly warns that offline validation is unreliable. No dependency upgrade was applied.
- `expo-doctor`: 18/21. Expo schema and React Native Directory checks failed due network access/DNS; the existing native/app-config synchronization advisory remains. No prebuild/config synchronization was applied.
- Published Billing 9.1.0 AAR manifest inspected: billing permission present. No full Android SDK/Gradle build, signed AAB, licensed device/store checkout, real account sign-in, live purchase, provider OAuth call, cloud deployment, credentials/configuration mutation or merge occurred. A narrowly scoped draft GitHub handoff is separately authorized after review. Final native compile/registration is delegated to the parent integration.

Independent reviewer reproduced and checked fixes for asynchronous stale entitlement publication, installment checkout mismatch, refreshed price/phase checks and cancellation generation. The final reviewed contract is provider-neutral and preserves mandatory server revalidation; paid-commerce projection remains a separate approved integration gate.


## 2026-10-17 account verification entry

`runAccountVerification.ts` is a separate candidate entrypoint, packaged with
`node scripts/buildBetaGateway.cjs --profile account-verification`. It never
selects or reconfigures the existing LIVE service. Bootstrap has no account/
billing/RTDN routes; billing-only requires exact allowed SDK/install identities
and distinct approved credentials. Both expose no AI or collection route.
Durable ACK retries only re-query and acknowledge already delivered SAME purchase
periods, never grant new credits while the app is closed. Real Publisher access,
RTDN push, POSIX secret permissions, deployment and test checkout remain unverified.
See `docs/VERORY_ACCOUNT_VERIFICATION_PREP_2026-10-17.md` for explicit new resource,
credential, IAM, billing and cost approval boundaries. Base-plan sales stay inactive.
