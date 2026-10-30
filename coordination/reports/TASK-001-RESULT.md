# TASK-001 결과보고서 — 앱 종료·지연 결제 후 서버 구매 복구

- 작성일: 2026-10-30 (Asia/Seoul)
- 작성자: Codex
- 상태: REVIEW — ChatGPT 검토 대기
- 지시서: [TASK-001](../tasks/TASK-001.md)
- 브랜치: `codex/isolated-learning-transfer`
- 지시서 기준 HEAD: `f639a4b7510b714f08ff212d4ef2a364422a2756`
- 동기화 후 작업 시작 HEAD: `727b53a9e225839541d117d14b966a86fc321ab8`
- 구현 커밋 SHA: `b021a82f495f37b2452ba4e8d50de512fb615210`
- 권장 모델: GPT-6 Astra / Ultra. 실제 세션 모델 식별자: `gpt-6-astra`. 추론 수준 Ultra 적용 여부는 별도 확인 수단이 없어 단정하지 않는다.

## 결과

인증된 일회성 상품 RTDN에서 서버가 최신 Publisher 응답을 검증하고, 기존 서버 binding에 귀속되는 활성 계정의 횟수권을 한 번만 지급한다. 발견한 구매를 외부 조회 전에 암호화해 저장하므로 Publisher 장애나 서버 종료 후에도 앱 재실행 없이 기존 시작/주기적 재시도 작업이 복구한다. 소유자를 증명할 수 없는 구매는 지급·소비하지 않고 보류 이유를 남긴다.

필수 합성 검증은 통과했다. 운영 배포·실결제 통합 검증은 수행하지 않았으며, 전체 Jest는 실행 프로세스 비정상 종료로 완료하지 못했다. Codex는 최종 PASS를 결정하지 않는다.

## 사전 감사와 설계 결정

1. 기존 RTDN 파서는 설치 인증과 별도로 OIDC 서명·audience·서비스 계정 및 메시지 구독/패키지를 검증한다. 알림 유형·시간으로 결제 상태를 추정하지 않고 Publisher 최신 상태를 조회하는 경계를 유지했다. 기존 오류 응답 503을 통한 재전송도 유지했다.
2. 기존 `verifyCreditPackResponse`를 앱 verify, 신규 RTDN 및 소비 재시도에서 공유한다. 상품, 단일 line item, 수량 1, buy 옵션, offer/rent/preorder 배제, binding, 테스트 구매 정책, 상태, 구매 완료 시각·주문 정보를 동일하게 검증한다.
3. 계정 DB의 서버 생성 `obfuscated_account_id`는 기존 UNIQUE 제약을 사용한다. 새 `accountForBillingBinding`은 정확히 한 행과 활성 상태를 확인한다. 역방향 `billingBinding(accountId)`도 재대조하며 임의 계정·세션을 만들지 않는다. 로그아웃·세션 만료는 계정 비활성화로 간주하지 않는다.
4. 계정 DB뿐 아니라 `credit_accounts`에 이미 등록된 계정만 자동 지급한다. 기존 앱의 billing status/verify에서 수행하는 가입·이력 이전을 RTDN이 우회하지 않는다. 미가입·삭제·비활성·모호한 귀속은 보류한다.
5. 횟수권 DB v1을 검증한 후 v2의 `credit_recoveries` 테이블만 한 트랜잭션으로 추가한다. 기존 구매·사용 기록·영수증·환불 tombstone을 재작성하지 않는다. 외부/변형 스키마는 거절한다.
6. `credit_recoveries`에는 토큰의 해시 참조, AES-256-GCM 암호화 토큰, 상태, 허용 목록의 사유 코드와 재시도 순서를 저장한다. 암호문은 구매 해시와 inbox 구분자에 결합된다. 외부 오류 본문이나 평문 토큰은 진단에 기록하지 않는다. `recoveryDiagnostics()`로 참조·상태·사유만 확인할 수 있다.
7. `grantForAccount`는 기존 계정 가입을 요구하고 SQLite 즉시 트랜잭션에서 토큰 PK·소유자·상품·tombstone을 확인한다. 지급·거래 조건 영수증·암호화 소비 재시도 정보가 커밋된 다음에만 Google consume을 호출한다. 앱 verify도 이미 존재하는 구매의 소유자·상품을 원자적으로 다시 확인한다.
8. consume 성공 직후 로컬 확정 전에 종료되면 재시작 시 Publisher의 CONSUMED를 보고 로컬 상태만 확정한다. RTDN/앱 verify가 동시에 들어와도 지급은 한 번이다. 네트워크 호출 자체의 exactly-once를 주장하지 않으며, 경쟁 시 소비 요청이 겹치더라도 구매 원장 PK와 Publisher의 현재 소비 상태로 회복한다.
9. 대기열은 시도할 때마다 뒤로 이동한다. 기존 미소비 구매도 아직 큐에 없는 것부터 편입하여, 앞선 보류 100건이 101번째 정상 구매를 영구 차단하지 않는다. 취소·환불은 보류 진단 상태도 함께 canceled로 바꾼다.

Publisher 응답 필드와 알림 후 최신 API 조회 원칙은 Google의 [ProductPurchaseV2 문서](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2), [RTDN 문서](https://developer.android.com/google/play/billing/rtdn-reference), [일회성 구매 수명주기](https://developer.android.com/google/play/billing/lifecycle/one-time)를 확인했다. 실제 Publisher API는 호출하지 않았다.

## 상태별 처리

| Publisher/원장 상태 | 지급·소비 | 기록 및 응답 |
| --- | --- | --- |
| PURCHASED, 미소비, 고유한 활성·가입 계정 | 원장 1회 지급 후 consume | purchased, HTTP 204 |
| PENDING | 지급·소비 없음 | pending, HTTP 204; 구매 성공 의미가 아니며 서버가 계속 조회 |
| 알 수 없는/삭제/비활성 binding, 미가입 계정 | 지급·소비 없음 | blocked + 사유, HTTP 503; 후속 검증/운영 검토 필요 |
| 상품·binding·수량·옵션·테스트 정책 등 검증 실패 | 지급·소비 없음 | blocked + 사유, HTTP 503 |
| CONSUMED인데 지급 원장 없음 | 재구성·지급·소비 없음 | PURCHASE_RESTORE_REVIEW_REQUIRED, HTTP 503 |
| 기존 동일 계정·상품 지급 | 재지급 없음, 필요 시 소비 확정 | purchased 또는 소비 실패 시 retry |
| Publisher 조회/consume 장애, 요청 중단 | 신규 지급 전 장애는 무지급; 지급 후 장애는 원장 보존 | retry, HTTP 503; 재시작·주기적 작업으로 복구 |
| CANCELLED 또는 확인된 voided | 미사용분 회수, 사용 기록·환불 부채 보존 | 영구 tombstone 및 canceled |
| tombstone 뒤 오래된 PURCHASED 알림 | 재지급·소비 없음 | canceled 유지 |
| 판매 비활성, 신규 지급 필요 | 기존 verify 정책과 같이 보류 | PURCHASE_RESTORE_REVIEW_REQUIRED |

## 수정 파일

| 파일 | 변경 |
| --- | --- |
| `src/server/billing/creditPackService.ts` | 신규 RTDN 지급·공통 검증·영속 발견/재시도·거래 조건 공통화·앱 verify 경합 재확인 |
| `src/server/billing/creditPackLedger.ts` | v1→v2 추가 마이그레이션, 서버 귀속 계정 지급, 암호화 복구 큐·진단·환불 상태 연동 |
| `src/server/accounts/sqliteAccountStore.ts` | 고유한 활성 계정 binding 역조회 |
| `src/server/accounts/accountVerificationServer.ts` | 실제 서버 계정 저장소를 RTDN processor에 연결 |
| `src/server/accounts/accountVerificationRuntime.ts` | 런타임 의존성에 계정 binding 조회 연결 |
| `tests/commerce/creditPacks.test.ts` | 기존 소비 재시도 fixture에 계정 조회 의존성 추가 |
| `tests/commerce/creditPackRecovery.test.ts` | 신규 복구·검증·경합·장애·환불·마이그레이션 35검사 |
| `tests/accounts/accountBillingBinding.test.ts` | 계정 귀속·비활성·삭제·UNIQUE·기존 DB 5검사 |
| `tests/server/creditPackVerificationServer.test.ts` | 실제 서버 HTTP/OIDC 경계·재전송·시작 작업 4검사 |

추가 파일 3개는 직접 관련 합성 테스트다. 구현 커밋과 별도로 이 보고서 및 CURRENT를 커밋한다.

## 검증 명령과 결과

- `npm run workspace:check`: 성공. 기준 폴더·브랜치·v82 계보, 앱 1.1.8(87) 확인.
- `npx tsc --noEmit`: 성공, 최종 코드 종료 코드 0.
- 다음 직접 관련 Jest: **9묶음, 175검사 통과**, 종료 코드 0. 이 중 신규 3묶음 44검사를 포함한다.

```text
npx jest --runInBand tests/commerce/creditPacks.test.ts tests/commerce/creditPackRecovery.test.ts tests/commerce/billingLifecycle.test.ts tests/accounts/creditPackGateway.test.ts tests/accounts/accountBillingBinding.test.ts tests/accounts/serverAccountStore.test.ts tests/accounts/accountDeletion.test.ts tests/server/accountVerificationRuntime.test.ts tests/server/creditPackVerificationServer.test.ts --json --outputFile=artifacts/task-001/jest-targeted.json
```

- 임시 SQLite의 실제 닫기/재개방, 두 연결의 RTDN/앱 verify 경쟁, 원장 지급 후 consume 순서, 네트워크 성공 후 로컬 확정 실패, 원장 사용 후 환불·부채 보존, tombstone 선행, 기존 v1 이력 보존을 확인했다.
- 실제 `createAccountVerificationServer`를 사용해 위조 OIDC 401, 잘못된 구독 400, Publisher 장애 503, 신규 지급/재전송 204, 앱·재전송 없이 서버 listening 작업으로 복구되는 경로를 확인했다. OIDC SDK 결과와 Publisher는 합성이며 외부 통신을 차단한 Jest 설정을 사용했다.
- 첫 제한 환경에서는 로컬 HTTP EACCES 및 계정 테스트의 파일 링크 EPERM이 발생했다. 로컬 합성 검사를 위한 승인된 실행으로 다시 검증해 위 175검사 모두 통과했다.
- 전체 `npx jest --runInBand --json --outputFile=artifacts/task-001/jest-full.json`도 시도했다. `NODE_OPTIONS=--max-old-space-size=6144`에서 `accountIntegration.test.ts` 한 묶음 통과 출력 후 프로세스가 종료 코드 **-1073740791**로 비정상 종료했고 최종 JSON은 생성되지 않았다. 전체 통과로 주장하지 않으며 원인은 이번 범위에서 확정하지 못했다. 로그는 로컬 `artifacts/task-001/jest-full.log`, 직접 관련 결과는 `jest-targeted.json`에 보존한다(Git 제외).
- `git diff --check`, 변경 범위 검토: 오류 없음. Expo 의존성 검사는 미실행(의존성·네이티브·앱 설정 변경 없음).

## 남은 위험과 배포 전 확인사항

1. **운영 적용 전이다.** Play 실제 결제·환불, Render 배포/환경변수, 실제 계정 DB·키·토큰 조회, 개인 녹음, 유료 API를 실행하지 않았다. 실제 운영 통합 검증은 별도 지시가 필요하다.
2. 배포 시 기존 RTDN 일회성 상품 수신, OIDC/Pub/Sub 재전송 설정, Publisher 권한, 영속 디스크·키, 판매/테스트 구매 정책과 시작/주기적 작업 활성 여부를 확인해야 한다. 이 작업에서 설정을 바꾸거나 새 자원을 만들지 않았다.
3. 서버가 전혀 받지 못한 알림의 토큰을 임의로 발견할 수는 없다. 이 구현은 인증된 RTDN에서 발견한 구매와 기존 원장의 미소비 구매를 복구한다. 최초 도착 전 종료는 Pub/Sub 재전송에 의존한다.
4. 귀속 증거가 없는 구매는 자동 해결을 주장하지 않는다. 기존 가입 계정의 인증된 앱 verify는 동일한 Publisher binding 검증과 원장 가입/이전 절차를 거쳐 재시도할 수 있다. 삭제/알 수 없는 binding은 구매 참조와 보류 사유를 기반으로 별도 승인된 운영 검토가 필요하다. RTDN 값만으로 binding을 새 계정에 덮어쓰거나 횟수를 발급해서는 안 된다.
5. v2 DB를 이전 v1 전용 실행 파일로 그대로 되돌리면 기존 스키마 검증이 시작을 거절한다. 별도 승인된 배포 전 백업·복구 계획과 v2를 이해하는 롤백 실행 파일이 필요하다. 이번 작업에서 운영 DB를 백업·변경하지 않았다.
6. 기존 환불 스캔의 최근 30일 창 및 기존 재시도 간격은 유지했다. 장기 중단·대규모 보류 적체는 운영 검토 대상으로 남으며, 큐는 한 회차 최대 100건을 순환 처리한다. 자동 보류 해소·수동 환불 기능을 새로 만들지 않았다.
7. 전체 Jest 완료 여부와 운영 통합 검증은 미확인이다. 핵심 합성 완료 조건을 충족한 구현·보고서를 REVIEW로 제출하며 최종 PASS/REWORK는 ChatGPT가 판단한다.
