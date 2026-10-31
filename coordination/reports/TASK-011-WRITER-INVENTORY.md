# TASK-011 — writer 목록과 로컬 drain의 증명 경계

작성일: 2026-10-31 (Asia/Seoul). 지시서 동기화 기준 `028087d0ad49d0821e64be4bd8cd5cac1a053fe9`의 실제 소스와 이번 opt-in 변경을 감사했다. 운영 서버·DB·비밀값·제공자에 접속하지 않았다. **PRODUCTION_GO=false / NO_GO_EXTERNAL_WRITERS**. 아래의 ‘포착’은 지정한 합성 단일 프로세스 안에서 명시적으로 주입한 tracker를 거친 호출에 한정한다. DB 클래스 전체에 자동 잠금을 설치하거나 외부 작업자를 발견하는 기능이 아니다.

## 기준과 판정

- [TASK-001](TASK-001-RESULT.md)의 구매 복구 inbox/소모 순서, [TASK-002](TASK-002-OPERATIONS.md)의 결과→원장 정산 순서, [TASK-003](TASK-003-OPERATIONS.md)의 삭제 lease·외부 증빙, [TASK-004](TASK-004-OPERATIONS.md)의 전체 세대·독립 복구 경계를 유지한다.
- [TASK-010 비교](TASK-010-LIVE-TO-CANDIDATE.md), [마이그레이션 리허설](TASK-010-MIGRATION-REHEARSAL.md), [전환 게이트](TASK-010-ROLLOUT-GATES.md)는 이전 합성 증거다. 개별 DB의 정상 migration은 전체 DB 집합이 같은 시점이라는 증거가 아니다.
- 로컬 완료는 **신규 등록 차단 + 등록한 모든 비동기 작업의 마지막 commit/cleanup까지 반환 + 등록 집합과 합성 실행의 범위 일치**가 전제다. HTTP `finish`/`close`, abort signal, timeout 응답, `isReady() === false`만으로 완료시키지 않는다.
- 쓰기 가능 경로를 모르면 `UNKNOWN_WRITER_NO_GO`. 다른 프로세스·별도 CLI·수동 저장소 호출·시작 전 constructor·실제 외부 제공자의 상태는 로컬 성공과 무관하게 운영 NO-GO다. `QUIESCED`가 외부 배타 lease나 백업/삭제 권한이 될 수 없다.

## 이번 구현의 명시적 연결 지점

[LocalMaintenanceQuiescence](../../src/server/accounts/maintenanceQuiescence.ts)는 서버 객체와 실제 활성 surface 목록을 한 번 결속한다. `http-request`, `billing-retry`, `ai-settlement`, `ai-results-purge`, `ai-reports-purge`, `accounts-purge`, `deletions-purge`, `sales-purge` 중 해당 옵션의 경로만 등록한다. 결속만으로 completeness가 확인되지는 않는다. 기본 coverage는 `UNKNOWN`이며 drain은 실패한다. 테스트에서만 branded `createSyntheticLocalCoverageForTests()`와 정확히 일치하는 목록·소유자·빈 unknown 목록을 명시해야 로컬 성공을 검증할 수 있다. 이 API 자체가 운영 증명 없이 호출 가능한 테스트 seam이라는 한계도 숨기지 않는다.

[maintenanceWork](../../src/server/accounts/maintenanceWork.ts)는 `AsyncLocalStorage`로 **명시적 요청/timer scope**만 전달한다. 전역 Promise·SQLite monkeypatch가 아니다. 알려진 `Promise.race` 지점에서 `trackMaintenanceWork(() => wholeOperation())`를 사용하여 service의 catch/finally와 그 이후 하위 Promise까지 ref를 유지한다. 하위 context는 조기 `finish`를 노출하지 않으며 부모가 종료돼도 자식 작업은 자기 Promise가 끝날 때까지 남는다. `gatewayServer`는 마지막 handle finally가 끝나야 부모 ticket을 반환하고, response finish/close는 ref를 제거하지 않는다.

승인된 합성 범위와 달리 미확인 writer가 나중에 신고되면 coverage를 UNKNOWN으로 돌리고 기존 lease 또는 진행 중인 drain을 무효화한다. ACTIVE/DRAINING/QUIESCED 어느 상태에서도 기존 승인을 계속 사용하지 않는다. 자동 탐지 기능은 아니므로 직접 호출·새로운 callback을 숨긴 합성 선언으로 안전성을 주장할 수 없다.

서버 timer는 정해진 surface에서 admission을 얻은 callback만 실행한다. reports/results의 `startExpiryCleanup`에는 선택적 `admit` callback을 전달한다. 직접 timer를 다른 곳에서 시작하거나 store 메서드를 직접 부르는 기능 전체를 바꾸지 않았으므로 그 호출은 미등록이다. 주입이 없을 때 helper는 기존 thunk를 그대로 호출하고, 기존 timer/readiness·인증·요금·retry 경로를 유지한다. runtime/config/entrypoint에는 활성화 연결을 추가하지 않았다.

## HTTP·비동기 writer surface

경로는 [accountVerificationServer](../../src/server/accounts/accountVerificationServer.ts)의 정확한 method/path allowlist를 기준으로 한다. ‘DB’는 실제 활성 phase와 옵션에 따라 존재하는 파일이며 모든 파일이 언제나 열린다는 뜻이 아니다. 권한 검사 실패가 DB write 이전이라는 가정도 하지 않는다.

| 진입점 / trigger | DB·commit 지점 | 외부 I/O·취소/재시도 경계 | 로컬 drain 범위 / 미보장 |
| --- | --- | --- | --- |
| POST Play bootstrap challenge/verify | `gateway.sqlite`: `createPlayChallenge`의 발급/과거 challenge 삭제, `completePlayBootstrap`의 challenge 소비·token/session 갱신 transaction | verify는 Play Integrity decode 후 다시 검증하고 commit | 승인된 요청 전체와 provider Promise의 수명. 실제 Google SDK의 외부 처리 완료는 별도 증거 필요. [gateway](../../src/server/gatewayServer.ts), [BetaStore](../../src/server/betaStore.ts) |
| POST account challenge/session/logout/status | `accounts.sqlite`: exchange begin이 기존 session revoke·generation·pending request를 commit, 성공은 account/session/완료 기록, 실패·abort는 `failExchange`, logout은 cancelled tombstone | Firebase verify 대기. route timeout 이후 `exchange` catch가 실패 기록을 쓸 수 있음 | HTTP 완료가 아니라 exchange Promise의 catch/finally까지 등록해야 함. status 인증은 DB deferred transaction 읽기이나 같은 요청 분류로 보수적 차단. [routes](../../src/server/accounts/accountRoutes.ts), [service](../../src/server/accounts/accountSessionService.ts), [store](../../src/server/accounts/sqliteAccountStore.ts) |
| GET service/status, POST service/consent·age | `account-service.sqlite`: accept·age update가 즉시 transaction. account 인증은 위 경계와 동일 | Firebase verify/revalidate. commit 전 `assertCurrent`·abort 검증 | GET도 인증/향후 lazy write 가능성 때문에 보호 대상. 신규 동의나 연령 선언을 drain 중 받지 않음. [participation](../../src/server/accounts/accountServiceParticipation.ts) |
| POST deletion/request, GET deletion/status | `account-deletions.sqlite`: 요청 insert. status 자체는 SELECT이며 실제 삭제 실행은 아님 | Firebase 인증. 미완료 요청 보존 | HTTP 요청 전체 등록. executor 실행으로 확대하지 않음. [requests](../../src/server/accounts/accountDeletionRequests.ts) |
| POST ai-report | `ai-reports.sqlite`: `receive`가 만료 정리/체크포인트 후 AES-GCM 본문 insert | Firebase 인증, 네트워크 신고 전송 없음 | lazy cleanup도 요청 ticket 안. 보존기간/본문 정책 변경 없음. [reports](../../src/server/accounts/aiReports.ts) |
| GET billing/status·allowance·receipts (credit mode) | `credit-packs.sqlite`: status/enrollment의 최초 가입·legacy free/job 이관. 영수증 SELECT도 호출 앞 enrollment를 거침 | Firebase 인증; credit status 자체는 Publisher 조회 안 함 | GET을 read-only 예외로 두지 않음. 기존 이전 이력과 영수증 보존. [billing routes](../../src/server/billing/accountBillingRoutes.ts), [credit service](../../src/server/billing/creditPackService.ts), [ledger](../../src/server/billing/creditPackLedger.ts) |
| POST billing/verify (credit mode) | enrollment→Publisher 검증→동일 owner/tombstone transaction에서 grant+계약+암호화 token commit→consume 성공 후 consumed update | Publisher 조회/consume 및 Firebase revalidation. 요청 timeout 후 consume Promise가 뒤늦게 끝나 consumed update할 수 있음 | raced `service.verify` 전체를 하위 작업으로 잡아 마지막 consumed/revalidation까지 대기. 실패 시 원래 durable retry/구매 보존; timeout은 구매 취소가 아님 |
| GET billing/status·allowance, POST verify (legacy subscription) | `subscriptions.sqlite`의 begin/publish/reconcile/ack, `allowances.sqlite`의 enroll/withholdPaid/period reconcile·status의 free period 생성, 옵션 `subscription-sales.sqlite` receipt | Publisher subscription/ACK·Firebase revalidation. 조회 실패 catch도 unbound ticket 삭제 가능 | `SubscriptionService`/하위 billing handler 전체를 timeout race 바깥에서 추적해야 함. 개별 provider Promise만 세면 publish/discard/ACK가 누락됨. [subscription service](../../src/server/billing/subscriptionService.ts), [allowance](../../src/server/billing/allowanceLedger.ts), [subscription](../../src/server/billing/subscriptionStore.ts) |
| GET billing/receipts (legacy sales) | `SubscriptionSales.list`가 먼저 만료 receipt DELETE·WAL checkpoint 후 SELECT | Firebase 인증 | GET lazy purge는 쓰기 대상. [sales](../../src/server/billing/subscriptionSales.ts) |
| POST billing/rtdn | credit: 외부 조회 전 암호화 inbox 발견 commit→검증된 grant→consume→consumed/recovery 상태. void sweep는 refund tombstone·reserved release. legacy: withhold→publish/reconcile→확인된 구매만 ACK | OIDC 확인→Publisher 재조회. `createBillingNotificationHandler`는 processor를 abort/30s timeout과 race하며 processor catch가 뒤늦게 recovery retry를 기록 가능 | 신규 요청 503이며 2xx ACK 금지. 이미 승인된 processor는 마지막 catch/finally까지 독립 ref 유지. durable inbox/receipt와 재전송 멱등성 유지. [lifecycle](../../src/server/billing/billingLifecycle.ts), [credit lifecycle](../../src/server/billing/creditPackService.ts) |
| POST transcribe/generate-answer | `gateway.sqlite` dispatch budget/attempt begin·finally finish. `account-ai.sqlite` claim/retain/결정 journal. credit 또는 legacy ledger reserve/settle | Firebase, allowance refresh, provider execute, 재검증 등 여러 Promise.race. mock provider timeout 후 원래 Promise가 살아 있을 수 있고 live adapter finally telemetry는 operations DB에 기록 가능 | route와 각각의 raced DB-capable continuation, provider 자체의 원래 Promise까지 필요. 이미 승인된 작업은 drain 중 최종 commit까지 끝내며 그동안 QUIESCED 금지. 불명 dispatch를 성공/실패로 임의 확정하지 않음. [AI routes](../../src/server/accounts/accountAiRoutes.ts), [adapter](../../src/server/serverOpenAiAdapters.ts) |
| POST account/ai-result | 조회처럼 보이나 `reconcileJob`, `recover/recoveryStage` lazy purge, `resumeTranscribed`, subscription refresh 등이 결과/원장을 변경 | 필요 시 Publisher/Firebase. 최종 결과/receipt 일치 재검사 | read-only 예외 아님. 결과→ledger→applied 순서를 보존하고 whole async continuation 추적. [results](../../src/server/accounts/accountAiResults.ts), [settlement](../../src/server/accounts/accountAiSettlement.ts) |
| GET admin access/status | status는 `OpenAiCosts.read`→`saveCosts`로 `operations.sqlite` 갱신. 단순 numerical monitor.read도 비용 Promise를 공유할 수 있음 | 외부 비용 GET·body read; request 10s와 race, cost7s abort 후 실제 Promise 완료 구분 | 명시적으로 등록된 monitor.read 전체 외부 작업만 범위에 포함 가능. 주입한 logger/cost callback이 비동기 detached write를 하면 unknown. [admin](../../src/server/admin/adminMonitor.ts), [cost](../../src/server/admin/openAiCosts.ts), [operations](../../src/server/admin/operationsStore.ts) |
| `/health`, `/readiness`, 공개 privacy/deletion 안내, app-update GET | 현재 코드의 public early-return은 DB mutation 없음. readiness는 `store.ready()` SELECT와 상태 검사 | 외부 호출 없음 | 본문/인증 범위 유지. readiness 503은 입장 불가 표시일 뿐 배출 성공 증명 아님. 다른 GET을 이 예외로 확대 금지 |
| gateway 공통 finally / onLog | attempt outcome finish는 SQLite UPDATE; runtime의 `onLog`는 `OperationsStore.observe`에서 허용된 live telemetry의 dedup·집계·오래된 행 삭제 transaction | live adapter의 `telemetry.finish`가 늦게 도착 가능 | `res.finish`가 먼저 일어나도 gateway finally와 logger callback이 반환할 때까지 tracked. 임의 logger가 반환 뒤 시작한 쓰기는 지원 안 됨; 미등록 dependency로 NO-GO |

## timer·직접 호출·프로세스 surface

| 진입점 / trigger | 쓰기와 실제 종료 지점 | 기본 readiness 관계 | opt-in 포착 경계 |
| --- | --- | --- | --- |
| listening 즉시 +60s 구매 retry | `retryAcknowledgements`의 void sweep, inbox seed/recover, grant/consume/ACK 후 ledger·recovery commit. running guard는 tick 중복만 방지 | `isReady` false이면 시작 안 함. 이미 시작한 tick을 배출했다는 뜻 아님 | tick 전체 Promise 및 실패 진단까지 ref. close/error의 AbortController도 provider 완료를 대신하지 못함 |
| listening 즉시 +60s `AccountAiSettlement.run` | pending 결정 적용, reserved job reconcile, cursor 갱신. 결과 DB 결정→원장 적용→결과 applied는 각각의 transaction | 기존에는 readiness 검사 없음 | 단일 synchronous callback 전체 포착. 중간 DB commit에서 drain이 요청돼도 ticket을 반환하기 전 완료 선언 금지. 독립 `run/reconcileJob/resolveReview` 호출은 seam 밖 |
| results `startExpiryCleanup` | 즉시+60s `purgeExpired`: 최종 성공 증거 capture→expired marker/본문 삭제→WAL checkpoint | 기존에는 readiness 검사 없음 | 서버가 시작한 guarded timer만 포함. 이미 시작한 별도 store timer·직접 purge/recover/stage 등은 자동 발견 안 됨 |
| reports `startExpiryCleanup` | 60s DELETE+WAL checkpoint, 실패 callback | 기존에는 readiness 검사 없음, 즉시 실행 없음 | 서버가 시작한 guarded timer만 포함. 별도 timer/listForReview/readForReview는 호출자가 직접 gate하지 않으면 미포착 |
| listening 즉시 +60s stores cleanup | sales purge→accounts purge→deletions completed purge, 각 DB별 commit/checkpoint | 기존에는 readiness 검사 없음 | opt-in에서는 각 storage callback에 sales/accounts/deletions ticket을 사용하며 다음 callback도 admission을 다시 확인. 주입이 없으면 기존 한 try/catch 순서 유지. 앞 DELETE가 이미 commit될 수 있으므로 snapshot 검증과 구별 |
| standalone `AccountAiSettlement` / reconciliation CLI | `--resolve --execute`는 accounts/ledger/results writable constructor와 result purge 후 resolve/apply. `--list`는 readonly SELECT이나 SQLite WAL/SHM 파일 조정 가능 | 서버 readiness·tracker 없음 | **미포착 / NO_GO_EXTERNAL_WRITERS**. CLI는 이번 서버 seam을 자동 사용하지 않는다. [CLI](../../scripts/reconcileAccountAi.ts) |
| `AccountDeletionExecutor.process` | request claim→외부 preflight/증거 archive→fence→identity 삭제→저장소별 erase/checkpoint→외부 verify→complete. 오류 때 retry 기록 | HTTP/자동 runtime 연결 없음. 외부 `exclusiveWriterLease.assertHeld` capability 필요 | **미포착**. claim은 첫 외부 lease 확인보다 먼저 쓰며 failure retry도 쓴다. 이번 로컬 lease를 외부 capability로 넘기면 안 됨. [executor](../../src/server/accounts/accountDeletionExecutor.ts) |
| `SqliteStatutoryRetention` | constructor/`archive`/`readForAccount`는 purge·checkpoint 가능; archive는 별도 법정 key의 암호문 insert | runtime에서 만들지 않음 | **미포착**, 임의 read도 TTL write. 실제 승인/외부 archive adapter·키·전역 fence 없으면 NO-GO. [retention](../../src/server/billing/statutoryRetention.ts) |
| BetaStore의 과거 beta/quality/운영 CLI | constructor 하위 ClosedBetaStore/QualityStore schema 생성; 직접 token·invitation·quality export의 purge/수정 가능 | 계정 검증 서버 allowlist가 과거 beta/quality HTTP를 노출하지 않음 | 해당 서버의 HTTP 경로와 구별. 다른 entrypoint/CLI가 같은 파일을 열면 **미포착**. [closed beta](../../src/server/closedBetaStore.ts), [quality](../../src/server/qualityStore.ts) |
| 모든 store.close / checkpoint / 기타 SQLite 연결 | close는 connection/WAL 수명 종료, `checkpointPrivateStore`는 TRUNCATE busy reader 확인 | readiness와 별개 | 보호된 work 종료와 clean filesystem snapshot은 별도. reader를 강제 종료하지 않음. [checkpoint](../../src/server/accounts/privateStoreCleanup.ts) |
| `runAccountVerification` / graceful shutdown | server.close callback 뒤 runtime stores close·키 메모리 지움;5s 이후 exit1 강제 경계 | HTTP close는 별도 timer/provider/CLI 배출 증거 아님 | 새 tracker의 close/error invalidation은 합성 인스턴스 범위. 현재 운영 entrypoint에 tracker/환경변수/버튼을 연결하지 않음. [entrypoint](../../src/server/runAccountVerification.ts), [shutdown](../../src/server/gracefulShutdown.ts) |

## listener 이전 constructor와 부분 migration

[openAccountVerificationRuntime](../../src/server/accounts/accountVerificationRuntime.ts)는 구성/비밀 파일 검증 후 아래 파일을 순서대로 연다. 각 constructor는 자기 DB에서만 transaction을 사용하며 다음 DB의 실패가 앞 파일의 commit을 취소하지 않는다. listener 또는 tracker 생성 전에 이미 스키마·journal·TTL·WAL 변경이 일어날 수 있다.

| 활성 조건 | 순차 생성 파일 / 쓰기 |
| --- | --- |
| 모든 phase | `gateway.sqlite`: BetaStore/ClosedBetaStore/QualityStore schema·pragma |
| non-bootstrap | `accounts.sqlite` v2, `account-deletions.sqlite` v2+completed TTL, `account-service.sqlite` v3, `allowances.sqlite` v2, `subscriptions.sqlite` v2 |
| credit-packs 옵션 | `credit-packs.sqlite` v2. 신규 파일 생성 가능, 기존 legacy allowance와 결속 |
| 구독 판매 옵션 | `subscription-sales.sqlite` v1+key verifier. credit sales와 동시에 활성화한다는 뜻 아님 |
| reports 옵션 | `ai-reports.sqlite` v1+TTL purge/checkpoint |
| ai-approved | `account-ai.sqlite` v3+old flow 관찰 journal+TTL purge/checkpoint |
| operations 옵션 | `operations.sqlite` v1+meta 시작 기록 |
| 명시적 별도 capability만 | `legal-records.sqlite` v1+key verifier+TTL; 실제 runtime 생성 없음 |

선행 DB migration 성공 뒤 잘못된 application_id/스키마·key 또는 공간 부족으로 다음 open이 실패해도 전역 rollback은 없다. **STARTUP_MIGRATION_NO_GO**: 새 서버의 in-process drain으로 기존 인스턴스/다른 프로세스를 잠글 수 없으며 이미 변경된 집합을 복구 가능 상태로 인증하지 않는다. TASK-010의 부분 전방 재개 시험과 TASK-004의 혼합 세대·키·미완성 snapshot 거부 증거를 유지한다. 실제 디스크 고갈/원격 장애는 이번 실행에서 시험하지 않은 운영 NO-GO다.

## 재진입·취소·기록에서 남는 한계

Node의 단일 JS 실행 흐름은 sync SQLite 호출 도중 다른 event-loop callback을 실행하지 않는다. 다만 주입한 callback이 drain을 재진입시키거나 두 DB 사이에서 오류가 나면 ref가 아직 남아 있어야 한다. drain은 이미 허가된 거래를 강제로 rollback하거나 provider를 취소하지 않고, 알려진 모든 Promise가 종료할 때까지 대기한다. timeout/abort/owner·세대 불명/중복 lease/close/restart는 완료 승격 근거가 아니다.

source-wide monkeypatch·SQLite global override·강제 프로세스 종료·운영 env 변경은 사용하지 않는다. 구조적 tracker 이벤트에는 고정 event/state/reason·수치 카운터만 사용하며 UID/계정/요청 본문/token/결과/키를 넣지 않는다. 임의 injected callback과 외부 worker의 완전성은 런타임이 자동 증명할 수 없다. 그 경우 자동 예외를 만들지 않고 미등록 writer로 실패시킨다.

이 inventory는 감사 가능한 경로의 목록이지 모든 미래 코드/서비스의 완전성 인증서가 아니다. 새로운 route/timer/provider·로그 sink·CLI 또는 동일 DB 접근자가 생기면 coverage를 다시 검토해야 하며, 합성 fixture의 LOCAL_QUIESCENCE_PASS나 snapshot lab의 `synthetic-verified`를 운영 승인 신호로 사용하지 않는다.
