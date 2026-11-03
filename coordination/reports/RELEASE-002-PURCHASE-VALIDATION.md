# RELEASE-002 — 구매 P0 후보 구현·검증

상태: **오프라인 후보 검증 PASS / 운영 출시 NO_GO 유지**. RELEASE-002에서 허용한 소스 수정과 합성 테스트만 수행했다. 실제 구매 성공, 운영 복구 완료 또는 배포 승인을 뜻하지 않는다.

## 기준과 변경 범위

- 후보 브랜치: `release/account-p0-20261103`. 구매 검증 시 Git HEAD는 live source 기준 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`이며, 아래 변경은 그 위의 미커밋 후보였다. 후속 최종 서버 후보 commit은 통합 담당자가 확정한 `99264144dc11151c1d41b6f6f5123fc3cea3e2a6`이다. 이 보고서의 84검사는 아래 지정 파일과 당시 통합 상태의 결과이며, 서버 전체 compiled artifact의 실행 검증을 뜻하지 않는다.
- TASK-001 `b021a82f495f37b2452ba4e8d50de512fb615210`의 구매 서비스·원장·구매 검증만 선별했다. TASK-002 `43210e72c77f15c19c1ce08393bd6d016127d7b0`에서 `jobForSettlement`, `reservedJobs`, `settleJob` 세 원장 메서드를 추가했다. 최신 서버 전체 병합과 TASK-003 삭제 기능 이식은 하지 않았다.
- TASK-001 대비 추가 코드는 환불 tombstone의 조기 차단과 카탈로그 가격 증거의 한계를 설명하는 주석이다. 테스트에는 영구 Publisher/consume 장애, 반복 재로그인, 세 상품의 정확한 횟수·카탈로그 가격, v2 재열기를 추가했다.
- 통합 담당자가 별도로 반영한 `accountVerificationServer.ts`와 `sqliteAccountStore.ts`의 서버 소유 binding 연결을 실제 검증 서버 합성 테스트에서 사용했다. 이 문서의 6파일 변경량에는 해당 공용 통합 파일과 AI 담당 변경은 포함하지 않는다.

| 파일 | baseline 대비 변경 |
|---|---:|
| `src/server/billing/creditPackService.ts` | +46 / -16 |
| `src/server/billing/creditPackLedger.ts` | +51 / -4 |
| `tests/commerce/creditPacks.test.ts` | +1 / -1 |
| `tests/commerce/creditPackRecovery.test.ts` | 신규 228행 |
| `tests/accounts/accountBillingBinding.test.ts` | 신규 76행 |
| `tests/server/creditPackVerificationServer.test.ts` | 신규 111행 |

tracked 후보 diff의 `git diff --check` 오류는 0이었다. 이 검사는 당시 다른 담당자의 tracked 변경도 포함했으며, 신규 테스트 소스는 아래 Jest 실행에서 컴파일·실행했다.

## 구현된 동작

인증된 PURCHASED RTDN이 앱 verify보다 먼저 도착해도 토큰 발견을 암호화 inbox에 먼저 기록한다. 최신 Publisher의 상품·수량 1·buy 옵션·결제/소비/승인 상태를 검사하고, binding의 정방향·역방향 서버 조회 및 기존 소유자를 확인한다. 이미 등록된 계정만 사용하고 세션을 만들어내거나 RTDN으로 계정을 신규 등록하지 않는다.

지급·구매 영수증·암호화 consume 재시도 자료는 같은 원장 트랜잭션에 저장한다. 토큰 PK와 owner/product 재검사로 RTDN·앱 verify의 동시 처리에서도 합성 테스트상 지급과 영수증은 하나만 남는다. 외부 consume의 결과가 불명확하면 같은 토큰의 현재 Publisher 상태를 다시 확인한다. 외부 RPC 호출 횟수의 절대적 exactly-once를 주장하지 않는다.

환불은 tombstone과 사용 기록·부채를 유지한다. 환불 후 늦은 PURCHASED는 재지급하지 않으며, 이미 tombstone이 있으면 Publisher 호출과 새 inbox 생성을 생략한다. 미확인 소유자·다른 소유자·빈 DB의 이미 consumed 구매는 자동 지급하지 않는다. 영구 장애는 민감한 외부 오류 본문 없이 allowlist 이유 코드의 재시도/보류 상태로 남는다.

## 실행 명령과 결과

다음 명령에서 `<CANONICAL>`은 승인된 기준 저장소, `<SERVER_CANDIDATE>`는 승인된 서버 전용 worktree를 뜻한다. 실제 실행의 사용자명·로컬 절대경로만 이 표기로 치환했다. 기존 설치 `node_modules`를 읽었으며 새 설치·공유 캐시·junction을 만들지 않았다.

```text
node <CANONICAL>/coordination/reports/RELEASE-002-VALIDATE.cjs <SERVER_CANDIDATE> <CANONICAL>/node_modules test tests/commerce/creditPackRecovery.test.ts tests/commerce/creditPacks.test.ts tests/accounts/accountBillingBinding.test.ts tests/server/creditPackVerificationServer.test.ts

node <CANONICAL>/coordination/reports/RELEASE-002-VALIDATE.cjs <SERVER_CANDIDATE> <CANONICAL>/node_modules test tests/accounts/creditPackGateway.test.ts

git -C <SERVER_CANDIDATE> diff --check
```

| 묶음 | PASS | FAIL | SKIP |
|---|---:|---:|---:|
| `creditPackRecovery.test.ts` | 40 | 0 | 0 |
| `creditPacks.test.ts` | 31 | 0 | 0 |
| `accountBillingBinding.test.ts` | 5 | 0 | 0 |
| `creditPackVerificationServer.test.ts` | 4 | 0 | 0 |
| `creditPackGateway.test.ts` (기존 회귀) | 4 | 0 | 0 |
| **합계** | **84** | **0** | **0** |

첫 실행은 4묶음/80검사, Jest 보고 시간 19.769초였다. 두 번째 실행은 1묶음/4검사, 10.588초였다. 합성 Publisher·인증 응답과 loopback HTTP, 새 합성 SQLite 저장소를 사용했다. 이 집계는 전체 프로젝트 테스트나 전체 TypeScript 검사 결과가 아니며, 다른 담당자의 AI/rollback/백업 검사를 중복 포함하지 않는다.

포함한 주요 실패 주입은 중복·역순 RTDN, 앱 재로그인, Publisher outage 후 재시작, 영구 Publisher outage의 5회 재시작·재시도, 영구 consume outage의 5회 재로그인·재시작, 원격 consume 성공 후 로컬 확인 중단, 두 SQLite 연결의 동시 grant, consumed 빈 원장, 잘못된 상품/수량/옵션/상태/소유자, 환불 경쟁, 101번째 복구 대상의 기아 방지, 암호화 inbox 및 v1 업그레이드다. 해당 합성 시나리오에서 이중 지급은 관찰되지 않았다.

## DB 전환과 rollback 조건

`credit-packs.sqlite` v1의 기존 네 테이블과 금액·사용·환불 데이터 구조는 유지하고 `credit_recoveries` 테이블을 추가해 v2로 전환한다. schema 검증과 테이블 추가는 트랜잭션 안에서 수행한다. inbox는 기존 billing 키로 암호화되므로 원장 DB와 그 키의 복구 세대를 함께 보존해야 한다.

이 구매 담당 검사는 독립적으로 적은 정확한 v1 schema fixture를 v2로 올리고, 기존 영수증·committed 사용·환불 tombstone·부채를 유지하며 후보로 재열리는 것을 확인했다. 구 live v1 생성자의 `user_version===1` 및 정확한 테이블 수 조건은 v2를 거부하므로 단순 구 바이너리 재배포는 호환 rollback이 아니다. **v2를 읽을 수 있는 rollback 바이너리 또는 별도 검증된 전환 계획이 필요하다.** recovery 테이블 삭제나 구매 이전 snapshot으로의 되돌리기는 이 검증에서 허용·증명하지 않았다. exact old-loader 실행 검증은 별도 AI 담당 집계에 속하며 여기의 84건에 포함하지 않는다.

## 남은 P0와 증거의 한계

1. **실제 청구가격 증거 미지원.** 세 상품의 5/15/30회 및 카탈로그 KRW 2,900/6,900/11,900 기록은 검사했다. 기존 `getProductPurchase` 계약은 실제 결제금액을 제공·검증하는 계약을 갖추지 않았으므로 `catalogPriceKrw`를 실제 납부금액으로 취급하면 안 된다. 실제 Play 가격·구매 영수증 정합성은 별도 출시 게이트로 남긴다.
2. **영구 outage의 운영 대응.** 구매 발견/지급의 유실·중복을 막는 합성 증거는 있으나 장애 해결, 실제 RTDN 전달 및 운영 경보·담당자 처리 완료를 증명하지 않는다. 보류 진단 상태와 소비 지연은 별도 운영 점검 대상이다.
3. **실제 환경·재난복구 미검증.** 실제 인증/Publisher, 고객 구매, 영속 디스크와 독립 보관·키 복구·삭제 watermark, 배포된 프로세스 재시작/rollback은 실행하지 않았다. 운영 배포 전 전체 세대 백업·호환 rollback·승인된 E2E 검증이 필요하다.

실제 키·고객 DB·외부 API·실구매·유료 AI·서명·빌드·다운로드·배포·CI 실행은 0이다. 기존 자료 삭제는 0이며 승인된 합성 테스트가 직접 만든 임시 자료만 테스트 종료 시 정리했다.

## 검증 소스 지문

아래 SHA-256은 검증 후 읽은 각 파일의 **로컬 파일 바이트 지문**이다. Git blob SHA나 최종 commit SHA가 아니며 줄바꿈 정규화로 달라질 수 있다. 담당 변경 6파일과 실행한 미변경 회귀 1파일만 포함한다. 이 목록을 서버 전체 실행 산출물의 해시로 확대 해석하지 않는다.

| 파일 | SHA-256 |
|---|---|
| `src/server/billing/creditPackService.ts` | `ff159f6c4e5675842063364f2d3538dce4bb96777711499e6b7d4a6e6a32eeb9` |
| `src/server/billing/creditPackLedger.ts` | `f600729bef1fbec081d6733413a7c6cfe4483c9160d52095b7e345c55a64479b` |
| `tests/commerce/creditPacks.test.ts` | `20143160acd0fdb4dca98d39f2b7c83767b9a17ae712e5cc1d4f8cb5beea0259` |
| `tests/commerce/creditPackRecovery.test.ts` | `0d55be4ddc6a0c2b1019aeb192d1261a355d52da3db92d1bf450148565ed6622` |
| `tests/accounts/accountBillingBinding.test.ts` | `ae584a692d2e68070944c3cc9bcd88e10e23d97e0e01b46e869362d8ff885df5` |
| `tests/server/creditPackVerificationServer.test.ts` | `ac6fb0f9c8e219a1cbf94b5e1df5765341b36876ed462d76aa029fcb08c0b8b3` |
| `tests/accounts/creditPackGateway.test.ts` | `26c227fdf34a17160f2cf57d51528fa61ca28bcf87058a4f60d286b90227c542` |

저장정책 점검: 담당 6파일 총 85,220bytes, 이 중 신규 테스트 3파일 36,104bytes. 소스·테스트 및 이 보고서는 C등급 보존 대상이다. 새 dependency/cache/junction은 0이고, 이전 동일 범위의 실측이 없어 전체 작업공간 증감은 이 문서에서 산정하지 않았다.
