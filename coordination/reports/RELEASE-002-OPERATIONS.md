# RELEASE-002 — 유료 삭제·독립 복구 실행 준비서

상태: **검토용 절차 / 운영 실행 0 / PRODUCTION_NO_GO**. 이 문서는 실행 승인이 아니다. 서버 후보는 운영 product `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`에서 필요한 구매·AI 코드만 고른 분리 후보다. 실제 compiled LIVE `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` 및 gateway `2c7e5c970cdf95a587178ed988dee1d6b2ada609`는 유지한다.

## 1. 유료 고객 삭제 — 사람이 끝까지 책임지는 SOP

**담당자:** Owner가 지정하는 지원 담당자 1명과 검토자 1명. 겸임 시에도 단계별 별도 확인 기록 필요. 지원 연락처는 제품의 기존 `VERORY_SUPPORT_CONTACT`를 사용한다. 새 이메일·개인 연락처를 Git에 기록하지 않는다. 앱의 삭제 API 기본 disabled와 이메일 경로를 유지한다.

| 단계 | 수행과 필수 증거 | 통과하지 못하면 |
|---|---|---|
| 접수 | 실제 도착한 지원 메일에 사건 ID 부여. 요청·접수·완료 시각을 구분. 발송 경로와 접수 ID를 회신하되 계정 존재 여부를 제3자에게 공개하지 않음 | 메일 앱을 열었다는 사실을 접수/완료로 표시하지 않음 |
| 본인 확인 | 기존 인증 계정의 확인 가능한 채널로 확인. 계정에 접근할 수 없거나 대리인인 경우 최소 증빙을 별도 보호 채널로 검토. 비밀번호·OTP·전체 녹음·전체 백업 요구 금지 | 검증 대기. 임의 계정 매칭/삭제 금지 |
| 전수 범위 확정 | 해당 계정의 계정/세션, 서비스 동의, 구·신 원장, 구매/환불/미소모, AI dispatched/결과/신고, 지원 티켓, 외부 제공자, 독립 백업 목록을 작성. 결과는 비공개 사건 기록으로 보존 | 누락 scope가 있으면 처리 보류 |
| 미종결 금전 | 미사용 횟수, refundDebt, pending/불명 구매, 미소모, 보류 AI, 활성·유예·취소 후 잔여 구독 확인. 구매자에게 사용할 권리/환불 요청 경로/효과를 설명하고 선택 및 처리 증거 확보 | 잔액 0이라고 추정하거나 사용권을 임의 포기 처리하지 않음 |
| 과거 구독 | 신규 판매 비활성과 기존 계약 종료를 구분. 실제 Play 구독 상태·다음 결제 및 환불 책임을 확인. 취소/환불은 각각 명시 승인과 provider 결과가 필요 | 계정 삭제 요청만으로 취소·환불 완료 주장 금지 |
| AI 정산 | 후보 journal로 이미 확정된 결과/차감과 실패·불명 상태를 대조. 재호출 없이 reconcile. review는 별도 검토 기록과 `resolveReview`만으로 처리; DB 직접 UPDATE 금지 | 다른 계정 evidence/충돌/unknown provider 비용은 검토 대기 |
| 보존 분리 | 법률 담당/Owner가 범위·기산점·기간을 확정하고 필요한 최소 거래 증빙만 별도 암호화 보존. 건수·scope별 digest·복호화 검증·접근 통제 증거 필요. 기존 방침 5년/3년/6개월은 이번 법률 자문이나 모든 데이터의 일괄 보존 승인이 아님 | 법적 근거·기산점·독립 보존 검증이 없으면 유료 삭제 금지 |
| 실행 승인 | 사건 ID, identity 확인, 금전 종결 증거, 보존 명세, 제공자 범위, 백업 재삭제 계획, 작업자/검토자, 정확한 실행 범위와 중단조건을 사용자에게 제출 | 포괄 동의/출시 목표일로 삭제 권한을 추정하지 않음 |
| 실행·재개 | 승인 후에만 모든 HTTP/RTDN/timer/다른 writer를 정지·drain하고 계정 fence를 검증. 각 단계 전·후 독립 완료 증거를 남기며 실패 시 마지막 확정 단계에서 보류 | 이번 live 기반 executor는 유료 이력에 `ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED`; 이를 우회하거나 유료 원장 행을 수동 삭제하지 않음 |
| 외부·복원 방지 | Firebase 등 제공자 요청/완료 또는 정책상 남는 범위를 확인. 별도 삭제 watermark에 사건과 account/purchase 비가역 참조·보존 근거 기록. 백업을 서비스에 붙이기 전 재삭제/재지급 차단 검증 | 24시간 후 사라지는 현재 receipt만을 영구 삭제 증거로 삼지 않음 |
| 종료 통지 | 실제 완료한 범위, 법적으로 분리 보존한 최소 범위/기간, 제공자 pending, 기기 녹음·사용자 내보내기 백업은 자동 삭제되지 않는다는 점을 알림 | provider 또는 백업 조치 pending이면 전체 완료로 통지하지 않음 |

**유료 삭제의 남은 P0:** 절차는 준비했지만 live executor의 유료 이력 차단은 유지한다. TASK-003 전체 코드를 병합하지 않았다. 승인된 retention archive/외부 검증 adapter/독립 writer-stop/단계 journal을 실제로 마련하고 합성 재개 시험을 통과하기 전에는 유료 계정의 최종 삭제를 수행할 수 없다. 수동 SOP가 이 기술적 차단을 해제하지 않는다. 사용자의 삭제 요청을 접수·확인·환불/잔여 권리 조율하는 절차는 즉시 운영할 수 있으나 이 작업에서 메일 발송은 하지 않았다.

합성 사례: 잔액 미사용, refundDebt, unresolved AI, 잘못된 identity, 외부 보존 증거 누락, 완료 receipt 재실행 등은 기존 `accountDeletion.test.ts` 및 신규 복원 시험으로 확인한다. 신규 유료 삭제 성공이나 실사용자 처리 실적은 없다.

[Google Play 삭제 요구](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)는 앱과 웹의 요청 경로 및 실제 관련 데이터 삭제를 요구한다. 이메일 경로가 있다는 사실만으로 실행 완료를 대체할 수 없다.

## 2. 독립 백업 묶음과 배포/롤백 계약

### 인벤토리: 개수 고정 추정 금지

`accountVerificationRuntime.ts`의 live source에서 연 계정 서비스 범위는 다음과 같다. 실제 배포 전에 승인된 작업자가 enabled 설정과 디스크 metadata를 대조해야 하며, 이번에는 실제 디스크/키를 읽지 않았다.

| scope | 파일 | 조건/키 |
|---|---|---|
| 게이트웨이 요청/사용량 | gateway.sqlite | account 서비스의 별도 gateway DB. 독립 beta gateway 서비스 DB와 혼합 금지 |
| 계정·세션 | accounts.sqlite | 항상 포함 |
| 삭제 접수 | account-deletions.sqlite | 항상 포함, completed receipt TTL 24h |
| 연령/동의 | account-service.sqlite | 항상 포함 |
| 과거 이용권 | allowances.sqlite | 항상 포함 |
| 과거 구독 | subscriptions.sqlite | billing 키 세대 |
| 현재 횟수권 | credit-packs.sqlite | credit-packs mode; billing 키 세대 |
| 과거 구독 판매 | subscription-sales.sqlite | 신규 판매 off여도 기존 파일 있으면 보존·포함 |
| AI 결과/정산 | account-ai.sqlite | ai-approved; results 키 세대 |
| AI 신고 | ai-reports.sqlite | enabled 또는 기존 파일 존재 시 reports 키 세대 |
| 운영 진단 | operations.sqlite | enabled 또는 기존 파일 존재 시 포함 |
| 법정 보존 | legal-records.sqlite | 기존 운영 runtime에 자동 연결되지 않음. 승인된 별도 보존 범위라면 독립 담당자/retention 키 세대와 함께 추가 |

이 12개를 합성 fixture에 모두 만들어 복원했다는 사실은 운영 DB가 정확히 12개라는 증거가 아니다. 예상하지 못한 DB/WAL/journal 또는 다른 서비스 소유 자료를 발견하면 누락시키거나 합치지 말고 인벤토리를 재승인한다. 독립 beta gateway의 복구는 별도 generation·담당 범위로 취급한다.

### 한 세대의 공개 가능 manifest 필드

`formatVersion`, service/source/deploy SHA, runtime/lock SHA, generation, capture 시작·종료, 승인 ID, writer fence ID/drain 확인, scope별 상대 파일명·bytes·SHA256·SQLite application_id/user_version/schema hash/logical hash, 독립 object/version ID 및 수신 SHA, key **generation ID만**, purchase/void/refund reconciliation watermark, 영구 삭제 watermark generation, 완료 여부. manifest 자체 digest는 독립 승인 기록에 보존한다. 토큰/order 원문·계정 ID·이메일·본문·키·절대 개인 경로는 Git/공개 manifest에 넣지 않는다. 비공개 manifest도 접근권한·암호화·보존기간 적용 대상이다.

### 승인 후 실행 순서 — 이번에는 미실행

1. 정확한 후보 SHA와 live SHA, 설정명/활성 범위, DB 인벤토리, 승인된 독립 저장소와 키 복구 담당자, 사용 가능한 공간/복구 목표를 확정한다. 새 유료 자원/저장소를 자동 생성하지 않는다.
2. 새 요청·신규 결제 grant·RTDN·AI dispatch·timer·정리·다른 프로세스 writer를 정지하고 진행 중 provider 작업을 분류·drain한다. provider가 중단/완료됐다는 증거가 없으면 임의 release 금지. process kill만으로 외부 작업 정지가 보장되지 않는다. 별도 fencing adapter 검증 전에는 NO_GO.
3. whole-set generation을 고정하고 각 SQLite를 SQLite backup API로 standalone DB에 복사한다. 활성 DB 파일과 WAL을 각각 단순 파일 복사하지 않는다. 모든 DB integrity/foreign key/schema 및 원장 간 참조를 확인한다. 중간 실패 출력은 incomplete로 남기며 복구 후보로 승인하지 않는다.
4. billing/results/reports/해당 시 retention 키를 별도 승인 채널로 독립 escrow하고 generation ID와 실제 복호화 challenge를 대조한다. 서비스 계정/API credential은 권한 최소화된 별도 복구 절차로 재발급/복원하며 DB manifest에 비밀을 넣지 않는다.
5. 전체 묶음을 암호화해 승인된 외부 저장소에 전송한다. **동일 Render 영속 디스크 사본은 독립 백업이 아니다.** 업로드 완료·object version·원격 수신 digest와 접근권한을 확인한다. 로컬/원본은 삭제하지 않는다.
6. 원본과 분리되고 네트워크 provider 호출이 차단된 새 위치에 내려받아 복원한다. 원래 앱을 켜기 전에 schema, 각 키의 복호화, 구매 소유/잔액/소모/환불Debt, 과거 구독·원장, AI terminal receipt와 차감, 삭제 watermark 및 거래 재지급 차단을 대조한다. 현재 DB에 단순 restore overwrite 금지.
7. 외부 purchase/void/refund 이벤트와 독립 삭제 journal을 capture 이후까지 대조한다. 이미 consumed된 구매를 빈 원장에 다시 발급하지 않는다. 삭제된 계정·거래가 되살아나면 중단한다. source를 잃었거나 24h receipt가 없어졌다는 이유로 과거 snapshot을 승인하지 않는다. 독립 current attestation이 없으면 NO_GO.
8. 검토자가 복원 결과와 복구 시점 이후 변경 목록을 승인한 뒤에만 별도 배포 승인으로 전환한다. 먼저 network/쓰기를 막은 후보 검증, readiness와 실제 API 계약, 제한 E2E, 관찰/중단 담당자를 확정한다. 이번 실행 준비서에는 배포 권한이 없다.

### 스키마 및 rollback

- 횟수권 v1→v2: 암호화 recovery inbox 추가. 기존 v1 전용 live loader는 v2를 거부한다.
- AI 결과 v1/v2→v3: 정산 journal 추가. 기존 v2 전용 live loader는 v3를 거부한다.
- allow­ances의 DB schema는 유지하고 멱등 정산 API만 추가한다. TASK-003 삭제 schema나 후속 maintenance 인프라는 이 후보에 추가하지 않는다.
- 쓰기 재개 전 장애면 **동일 시점 전체 DB+키+old 바이너리** 복원 검증 후 rollback 가능. 한 DB만 과거로 돌리거나 테이블을 DROP해 버전을 속이면 안 된다.
- 새 구매/환불/삭제/정산이 발생한 뒤에는 old snapshot 자동 복귀 금지. v2/v3 호환 rollback 바이너리 또는 forward fix와 독립 이벤트 재대조가 필요하다. 코드만 old SHA로 바꾸는 Render rollback은 금지한다.
- candidate runtime build는 실행하지 않았다. 후보 `package.json`/lock과 운영 기반 JS 생성 계약을 그대로 유지했다. live source의 옛 템플릿이 Node24.21.0이어서 `deploy/gateway/.node-version` 및 `deploy/account-verification/render.yaml`의 두 버전 줄만 기존 운영 보안 적용24.22.1로 맞췄다. 일반 gateway 서비스/Blueprint를 배포한 것이 아니다. 정확한 버전·Node24 engine·auto-deploy OFF·preview OFF 정적5검사 PASS. 실제 로컬 테스트 Node24.15.0과 운영24.22.1은 구분하며 실제 운영 런타임에서의 검증은 별도다.

### ONE CLEAR OWNER ACTION

**Owner는 리뷰 후, 기존 비용 범위의 독립 보관 위치와 담당자를 지정하여 “전체 DB+키 세대 백업 → 네트워크 차단된 별도 위치 복원 → 구매/삭제 watermark 대조” 1회 리허설을 명시 승인해야 한다.** 승인서에는 대상 account 서비스, exact candidate/live SHA, writer-stop/drain 범위, DB/키 scope, 저장소 object prefix·권한, 보존/중단 조건을 적는다. 지금은 운영 데이터 열람·복사·키 접근·restore/배포를 승인하지 않은 상태다. 배포/서명/실거래/공개 게시 승인은 이 리허설과 분리한다.

## 3. 최소88 고지 활성화와 다음 승인 단위

- 후보 고지의 2026-11-03은 **개정안 작성일**이다. 종전 방침 공개 확인/시행일10/19와 분리하며 새 방침 실제 공개·시행은 미정이다. 앱과 웹의 같은 문구를 공개할 시점, 대상 사용자 통지 방식, 필요 동의 범위를 검토자가 확정하기 전에는 서명용 최종 source freeze가 아니다.
- AI disclosure version5는 기존 exact-version 확인 경로를 사용한다. 로컬 기록 열람/연습에 새 온라인 동의를 강제하지 않고 과거 구독 계약·잔여기간을 고지 개정만으로 없애지 않는다.
- 11/06 진입 승인 단위: (1) 고지 시행일/통지+source freeze (2) 위 독립 복구 리허설 (3) 서버 후보 배포 및 제한 E2E (4) 같은 Play signer의88 서명과 실기기 QA (5) 실거래/AI의 수량·금액·계정·환불 한정 승인. 각 단계는 실패 시 다음 단계로 넘어가지 않는다. 공개 게시 승인은 별도다.
- 계정 경고는 RELEASE-001에서 확인한 APPEAL_PENDING이며 이 문서에서 해결로 바꾸지 않는다. 최종 제출 전 Console RESOLVED와 정책/Production gate를 다시 읽기 전용 확인한다. Google 심사 완료 시각을 보장하지 않는다.

## 4. 가격 증거의 정확한 경계

현재 RTDN 복구는 승인 catalog의 상품·횟수·purchaseOption/offer·수량/상태·소유 binding을 검증한다. 카탈로그 가격은 실제 청구액 증명이 아니다. [ProductPurchaseV2](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2)의 현재 응답에는 별도 실제 청구금액 필드가 없으며, [orders.get](https://developers.google.com/android-publisher/api-ref/rest/v3/orders/get)은 별도 조회 API다. 이번에는 새 실권한/네트워크 호출 계약을 몰래 추가하지 않았다. 실제 청구액 검증을 필수 GO로 둘 경우 주문 증거 adapter와 합성 회귀/권한 검토가 남는다. Play 상품/앱 native 구매가격 검사와 이 서버 증거 한계를 혼동하지 않는다.
