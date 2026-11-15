# 계정 탈퇴·서버 복구 운영 연결 절차

상태: 후보 구현 / REVIEW. 실제 계정 삭제·운영 백업·복원·배포를 승인하는 문서가 아니다.
사용자 선택: 탈퇴는 자동 접수 후 운영자 검토, 백업 범위는 서버 우선. 휴대폰 질문노트·녹음과 기존 전송/백업 기능은 변경하지 않는다.

## 1. 현재 가능한 것과 남은 연결

| 항목 | 후보 구현 | 운영 연결/증거 |
|---|---|---|
| 탈퇴 접수 | 기존 인증된 요청/상태 API, 중복 요청 동일 영수증 | 기존 HTTP 경계 유지. 완료를 자동 표시하지 않음 |
| 운영자 사전검사 | `AccountDeletionExecutor.dryRun(accountId)`의 범위·건수·해시·차단 코드 | 요청 소유자 확인, 실제 저장소 존재 및 활성/보존 구분 |
| 삭제 실행 | 기존 단계 journal에 비용 원장·구독 계약 범위 추가 | 정확한 planSha256에 대한 독립 운영자 승인과 기존 외부·법정 보존 증거 필요 |
| 비용 보존 | 정산 완료 비용/횟수 집계 후 계정·작업 연결 제거 | 실제 AI 정산과 구매 원장 일치, 전 writer 중단 필요 |
| 서버 복구 | 13종 저장소 구성, 순수 generation 검증, 합성 SQLite 복사/복원 | 독립 암호화 보관소·키 보관·현재 head·전 writer 중단 어댑터 미연결 |
| 복구 후 AI | 재시작 HOLD, 시험 세션 중단, 이전 공급자 영수증 무효화 | 최신 공식 비용·결제·삭제 기준 대조 및 별도 수동 재개 |

## 2. 저장소 명세

`accountRecoveryInventory(features, retainedScopes)`는 메타데이터 함수다. 실행 runtime의 `recoveryInventory`는 실제 열린 활성 저장소만 선언한다. 이것만으로 파일 존재·영속 디스크·스키마·보안 검증을 통과한 것은 아니다.

- 기본: gateway, accounts, account-deletions, account-service, allowances, subscriptions.
- 선택: credit-packs, subscription-sales, account-ai, ai-reports, operations, managed-ai-budget.
- 정비용 보존: legal-records. 비활성 기능의 과거 DB도 `retainedScopes`로 명시한다.
- `assertAccountRecoveryInventory`는 정확한 SQLite 및 sidecar 목록을 비교한다. 누락·예상 밖 DB를 빈 파일로 대체하지 않는다. 링크·소유권·권한·스키마 검증은 별도다.
- billing key family: subscriptions / credit-packs / subscription-sales. results / reports / legal은 별도 key family다. 키 본문은 manifest, 로그, Git에 넣지 않는다.

## 3. 운영자 검토 후 탈퇴

1. 기존 요청 API가 접수한 요청 ID와 소유자를 운영자가 확인한다. 현재 후보에는 공개 삭제 실행 endpoint나 자동 삭제 worker가 없다.
2. 실제 열린/보존된 저장소를 전수 명세한다. `additionalStores`의 `null`은 확인된 비활성·부재 선언이지 파일 탐색 결과가 아니다. 임의로 null을 넣어 생략하지 않는다. 공유 설치, 과거 Gateway 내보내기, 로그, 공급자 기록, 백업은 기존 external 증거 대상이다.
3. 쓰기 중단·drain을 입증한 상태에서 `dryRun`을 얻는다. 미사용 유료 잔액, refundDebt, 미정산 AI/거래, 불명확 증빙이면 STOP. 무료 잔여량과 유료 권리를 혼동하지 않으며 자동 소멸·환불·부채 탕감은 없다.
4. 관리 비용 원장은 HOLD, 공급자 동기화 idle이어야 한다. pending/unknown 호출, 유효한 시험 세션은 STOP한다. 정산 완료로 바꾸기 위해 임의로 성공 처리하지 않는다.
5. subscription-sales에 계약 행이 있으면 만료 여부와 무관하게 `SUBSCRIPTION_SALES_RETENTION_REVIEW_REQUIRED`로 STOP한다. 기존 암호화 보관을 유지하고, 별도의 검토된 법정 보존/연결 제거 어댑터 없이는 삭제 완료를 선언하지 않는다. 이 작업은 보존기간/법률 정책을 변경하지 않는다.
6. `operatorReview.assertApproved({requestId, planSha256})`는 실제 승인 기록을 확인하는 운영 어댑터가 구현해야 한다. 해시처럼 보이는 값을 전달하거나 무조건 성공하는 함수를 운영 증거로 사용하지 않는다. 합성 테스트의 승인 함수는 운영용이 아니다.
7. 기존 `AccountDeletionEvidence`의 법정 보존/외부 증거와 exclusive writer lease가 모두 통과한 뒤에만 별도 승인한 실제 실행을 할 수 있다. 현재 후보는 이를 운영에 연결하지 않는다.
8. 실행 중 예외이면 요청은 미완료로 남는다. 원래 planSha256와 원본 digest를 유지하고 재개 전 재검증한다. 변경된 원장을 같은 승인으로 덮어쓰지 않는다. 비용 집계 이전·연결 제거·멱등 영수증은 한 SQLite transaction이다.
9. 비용·일/월 상한·시험 예산 사용액·신규 가입 속도 집계는 삭제 후에도 유지된다. 신규 가입 속도 익명 집계는 분 단위 올림으로 최대 59.999초 더 보수적으로 유지한다. operations 수치, 구매 재지급 방지 해시, 검토된 법정 증거, 휴대폰 원본은 삭제하지 않는다.

삭제 완료 상태와 익명 `deletion_watermark` 증가가 한 transaction이다. request/journal의 기존 24시간 만료 후에도 완료 건수/연쇄 해시는 남는다. 신규 DB는 `complete-from-origin`, 과거 v1/v2 이관은 `legacy-unknown`이다. 과거 삭제 이력을 추정해 자동 승격하지 않는다. 논리적 연결 제거는 과거 WAL·백업의 물리적 완전 삭제 증명이 아니다.

## 4. 서버 독립 백업의 사전조건

실제 실행 전 아래 값을 운영자가 확정하고 기록한다. 하나라도 UNKNOWN이면 운영 DB/키 접근 전에 STOP한다.

| 조건 | 필요한 구체적 기록 |
|---|---|
| 독립 목적지 | 원본 Render 디스크 장애와 독립된 저장 위치, 계정/접근 범위, 불변 객체 버전, 수신 해시 확인 방법 |
| 책임자 | 백업·복구 실행자와 승인자, 실패 알림 수신자, 부재 시 대체자 |
| 비용/보존 | 실제 예상 저장량·주기·보존 수·월 비용 상한과 승인. 현재 금액 UNKNOWN, 새 유료 자원 활성화 없음 |
| 키 보호 | 기존 암호화 키 세대별 독립 보관, 복구 접근 절차, 권한 분리. DB와 같은 단일 장애 지점만으로 보관하지 않음 |
| 쓰기 중단 | HTTP·RTDN·결제 재시도·AI 정산·TTL·예산 sync·비용 cache·타이머·시작 시 마이그레이션 및 외부 작업의 중단·완료 증거 |
| 최신 기준 | 소스 SHA, 정확한 DB/schema/key generation, 구매·환불·삭제·AI 지출 watermark와 독립 최신 head의 진위·현재성 |

권장 운용안은 최소 하루 1회와 스키마 변경 전의 전체 세대 백업이다. 이것은 스케줄 활성화 지시가 아니다. 마지막 백업 이후의 결제·삭제·AI 비용 이력이 있으면 그 백업만으로 재개할 수 없으며, 독립 최신 기준과 대사해야 한다.

## 5. generation 생성과 격리 복원

운영 연결 전 단계에서 사용할 함수 계약:

```ts
const inventory = accountRecoveryInventory(features, retainedScopes);
assertAccountRecoveryInventory(inventory, observedDatabaseFiles);
// exactApprovedScopes에는 실제 applicationId/version/schemaSHA/keyGeneration을 넣는다.
const manifest = await captureRecoveryGeneration(
  {generation, sourceSha, approvalId, scopes: exactApprovedScopes, now},
  reviewedProductionPorts,
);
const plan = await planCompatibleRecovery(
  {manifest, approvedScopes: exactApprovedScopes, targetSourceSha,
   approvedTargetSourceSha: targetSourceSha, now},
  reviewedReadOnlyRecoveryPorts,
);
// 결과 COMPATIBLE_HOLD / productionApproval:false / restoreExecuted:false.
```

위 예제는 실행 CLI가 아니다. `reviewedProductionPorts`와 독립 head 신뢰 경로는 아직 없다. 합성 `SnapshotLab`은 자체 생성한 임시 데이터만 받으며 운영 경로 인자로 바꾸지 않는다.

순서는 전체 writer fence → 원본 스키마/키/무결성 확인 → 모든 DB의 일관된 복사 → 복사본 검증 → 원본 변화 없음 확인 → 완료 manifest 마지막 게시다. 부분 산출물은 보존하고 완료로 승격하지 않는다. 원본 디스크가 없더라도 독립 최신 head 없이 복구하지 않는다. key generation 이름만 일치하는 것으로 실제 복호화 검증을 대체하지 않는다.

격리 복원은 신규 비운영 위치에서만 한다. purchase/refund/deletion/aiSpend watermark 중 하나라도 다르거나 삭제 이력이 legacy-unknown이면 STOP한다. 누락·스키마 혼합·과거 개별 DB·변조·잘못된 키를 자동 보정하지 않는다. 현재 순수 계획기는 파일 복원·서비스 시작·AI 허용을 실행하지 않는다.

## 6. 정비 중단/재개와 한계

- LocalMaintenanceQuiescence는 **LOCAL_PROCESS_ONLY / NO_GO_EXTERNAL_WRITERS**다. 한 프로세스 drain을 Render 전체 중단이나 공급자 요청 종료로 보고하지 않는다.
- 관리 예산 시작/재시작 DB 변경과 배경 sync는 명시적으로 bind한 tracker에서만 추적한다. 현재 운영 runtime에는 전체 tracker가 연결되지 않았으므로 운영 백업 관문은 열리지 않는다.
- 7초 HTTP/공급자 timeout 뒤에도 실제 Promise가 끝나지 않으면 inFlight가 남는다. drain 시간 초과는 FAILED이며 snapshot lease를 발급하지 않는다. abort는 원격 과금/요청 종료의 증거가 아니다.
- 복원 또는 프로세스 재시작은 HOLD, active trial 중단, 이전 공급자 적용 영수증 무효화다. 알림/비용/외부 지출 확인 없이 자동 resume하지 않는다.
- managed-budget v2→v3는 정확한 기존 스키마만 원자적으로 이관한다. v1은 기존 `MANAGED_BUDGET_MIGRATION_REQUIRED` 차단 유지. 이관 실패 시 빈 DB 생성/기존 DB 삭제 금지.

## 7. 최소 남은 운영 단계

1. 소유자가 독립 목적지·책임자·비용·키 보호·현재 삭제 이력 증빙을 확정한다. 그 사실을 확인하는 writer/head/보존 승인 어댑터를 운영 원본과 대조한다. 레거시 이력이 UNKNOWN이면 그 상태를 유지한다.
2. 별도 승인 후 암호화 서버 백업 1세대와 비운영 격리 복원으로 최신 금전·삭제·비용 상태 및 HOLD를 확인한다. 운영 DB 덮어쓰기는 하지 않는다.
3. 운영자 검토를 통과한 별도 합성/시험 계정으로 삭제 전후 보존·비용·잔액을 확인한다. 미사용 유료권/미정산/구독 계약 보존 차단을 우회하지 않는다.

AI 예산 구매 연동·앱 결제 E2E는 사용자가 예정한 내부 테스트에 남긴다. 이번 후보만으로 출시 GO나 실제 삭제/복구 완료를 선언하지 않는다.
