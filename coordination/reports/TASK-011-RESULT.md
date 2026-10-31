# TASK-011 결과보고서

- 작성: Codex / 2026-10-31 (Asia/Seoul)
- 상태: **REVIEW — 합성 단일 프로세스 구현·검증 검토 대기**
- 지시서: [TASK-011](../tasks/TASK-011.md)
- 시작 HEAD: `028087d0ad49d0821e64be4bd8cd5cac1a053fe9`
- 구현 커밋: `705301612802af655c5659e22e2e30e6dbddf2fa`
- 브랜치: `codex/isolated-learning-transfer`
- 권장 GPT-6 Astra / Ultra. 핵심 추적기 하위 작업은 해당 모델·추론 수준을 명시해 생성했다. 주 세션의 정확한 모델·추론 수준을 독립 확인했다고 주장하지 않는다. 추적기·통합 시험·writer 감사/독립 검토를 분담하고 주 작업자가 변경·증거를 대조했다.
- **PRODUCTION_GO=false / NO_GO_EXTERNAL_WRITERS**. 최종 PASS/REWORK는 ChatGPT가 결정한다.

## 구현 결과와 정확한 범위

`createAccountVerificationServer`에 명시적으로 주입하는 로컬 추적기를 추가했다. 고정된 합성 환경에서 신규 writer 입장을 차단하고, 이미 승인한 요청·timer와 그 하위 비동기 작업이 마지막 commit/catch/finally까지 끝난 뒤에만 로컬 lease를 반환한다. 이번 시험 범위의 결과는 **LOCAL_QUIESCENCE_PASS**이며 운영 유지보수·백업·복구 승인이 아니다.

- 상태는 ACTIVE→DRAINING→QUIESCED→RESUMING/ACTIVE다. 실패/close는 FAILED/CLOSED로 닫힌 상태를 유지하며 기존 ref를 지우거나 자동 재개하지 않는다. 같은 lease의 중복 종료는 멱등이며 중복 drain/resume·가짜/다른 세대 lease·소유자 불명은 거절한다.
- 실제 활성 surface 목록을 서버 객체에 한 번 결속한다. 기본 coverage는 UNKNOWN이다. 명시적 합성 capability·동일 소유자·정확한 목록·빈 unknown 목록을 확인하지 않으면 `UNKNOWN_WRITER_NO_GO`로 drain에 실패한다. 이 합성 선언은 외부 writer를 자동 발견하거나 잠그는 기능이 아니다. 모든 snapshot은 항상 `NO_GO_EXTERNAL_WRITERS`다.
- HTTP `finish`/`close`에 ref를 해제하지 않는다. gateway handler의 마지막 DB 작업/진단과, timeout race에서 떨어져 나온 RTDN processor·결제 verify·로그인 exchange·AI refresh/execute·관리자 비용 조회의 전체 Promise를 추적한다. 명시적 `AsyncLocalStorage` scope와 하위 작업 wrapper를 사용하며 SQLite/provider global monkeypatch는 없다.
- 이미 admitted한 거래는 drain 중 원래 commit/retry 경로를 마칠 수 있다. 공급자 전송과 로컬 최종 저장을 같은 완료로 취급하지 않는다. 취소 신호를 무시하는 모의 공급자 Promise도 실제 종료 전에는 idle이 되지 않는다. 개별 SQL마다 새로운 전역 commit guard를 설치한 구현은 아니다.
- 신규 account/billing/AI/bootstrap/RTDN과 쓰기 가능한 GET을 503으로 거절한다. 처리하지 않은 RTDN에는 2xx를 보내지 않는다. health·공개 안내·app-update는 현재 read-only early-return을 유지하고 readiness는 닫힘을 표시한다.
- 서버가 시작한 구매 retry, 정산, results/reports TTL, accounts/deletions/sales cleanup에 각각 admission을 연결했다. 현재 동기 SQLite callback은 반환까지 보호하며 향후 비동기화 시 별도 추적이 필요하다.
- 실제 `openAccountVerificationRuntime`·`runAccountVerification`에는 tracker를 연결하지 않았다. 공개 maintenance endpoint·환경변수·prod CLI·자동 활성화·외부 lease·운영 승인 신호는 추가하지 않았다. 주입이 없으면 기존 인증·요금·리트라이·timer 계약을 유지한다.

상세 경로·DB·외부 I/O·commit 순서는 [WRITER-INVENTORY](TASK-011-WRITER-INVENTORY.md), 실행하지 않은 전환/보존/재개 게이트는 [MAINTENANCE-OPERATIONS](TASK-011-MAINTENANCE-OPERATIONS.md)에 기록했다.

## 자동 시험과 증거

- 새 집중 시험 **2파일 64 PASS**: 핵심 추적기49 + 실제 서버 통합15. 실패/제외0. 최종 보완 후 `node scripts/testMaintenanceQuiescence.cjs focused`로 재실행했다.
- 기존 회귀 **43파일 731 PASS**, 실패/제외0. 계정/인증·기존 gateway·credit/subscription·RTDN·AI/신고·삭제·법정 보존·SQLite snapshot/키/프로세스 중단 및 TASK-010 emitted old→new migration을 포함한다.
- 전체 선택 source 실행은 처음45파일791 PASS(당시 새60 포함)였다. 이후 변경은 추적기의 ‘승인 후 새 unknown 신고’ 처리 한 파일과 그 단위 테스트4개 추가뿐이다. 전체 source/payload hash 차이를 확인하고 해당 source 집중64 및 아래 최종 emitted 회귀를 재실행했다. **최종 고유 집계45파일795개**는 기존731 + 최종 집중64이며 초기791/중간 재실행을 더하지 않는다. 앱 전체 Jest 실행/통과 주장은 아니다.
- 최종 `npx tsc --noEmit` 통과. `npm run workspace:check` 통과. 의존성·앱/네이티브 변경이 없어 온라인 Expo Doctor/설치나 Android 빌드는 실행하지 않았다.
- 최종 **emitted JS 14파일 340 PASS**, 실패/제외0. `node scripts/testMaintenanceQuiescence.cjs emitted`로 실제 artifact의 JS에 연결했고 TypeScript server fallback을 거절했다. source795와 겹치는 검증이며 합산하지 않는다.

[TESTS.json](TASK-011-TESTS.json)에 suite 목록·시험 상태·원본 JSON/log SHA·재실행 대체 관계·artifact/source hash·미검증을 기록했다. 초기 개발 실행의 TypeScript 오류와 localhost EACCES는 제외했다. 전체 source batch004는 Windows3221226505로 JSON 없이 종료했고 해당3파일을 개별 재실행했다. batch012는 기존 snapshot key 시험의5초 timeout과 아직 실행 중이던 fixture 정리 EPERM으로 실패했고, 해당3파일을 개별 재실행해61개 모두 통과했다. 실패한 batch의 부분 통과 숫자를 가산하지 않았다. 최종 runner의 개별 시험 상한은30초이며 검증 assertion을 제거하지 않았다.

첫 emitted 실행은 시험340개 모두 통과했지만 기존 resolver가 source→artifact 전환만 기록하여 artifact 내부의 상대 JS import4개를 증명하는 마지막 assertion이 실패했다. 실제 반환 경로/fallback 거절을 유지한 관찰 wrapper를 추가해 전이 import도 기록하고14파일 전체를 다시 실행했다. 최초340을 재실행340에 더하지 않았다. trace의 `.ts` 이름은 정규화한 소스 식별자이며 실제로 resolve된 파일은 artifact의 `.js`다.

새 통합 시험은 각자 새 SQLite 집합을 생성하고 실제 서버를 loopback에 열었다. RTDN Publisher 지연/실패/재전송, listening consume retry, AI final commit·timeout 후 미종결 예약, readiness=false의 TTL 반례, guarded TTL 및 GET, 두 DB 사이의 정산 commit, HTTP 취소 후 RTDN/로그인/구매 기록, server close와 새 tracker의 durable retry, HTTP408 뒤 관리자 비용 cache commit을 검사했다. DRAINING/QUIESCED의 관찰은 별도 read-only SQLite 또는 SELECT 전용 API이며 fixture 자료·합성 키 외에는 사용하지 않았다.

핵심 단위 시험은 UNKNOWN/잘못된 coverage·소유자/세대, 중첩 Promise·오류, idempotent finish, timeout/abort·늦은 종료, 동기 wrapper의 잘못된 async 반환, close/restart, 구조적 로그의 비밀값 배제를 포함한다. 독립 검토에서 QUIESCED 이벤트 observer가 동기 close할 때 성공 lease가 먼저 반환될 수 있는 문제를 발견했고, 완료 통지를 끝낸 뒤 상태/lease를 재검사하도록 고쳐 두 회귀 사례를 추가했다.

최종 행동 검증 baseline artifact는 `07df3e1e7789ea8ed3846761473b70f5f2c253c669e6be1757496b5bdca37f6f`다. manifest의 sourceRevision은 검증 시 Git HEAD `028087d...`이며, 커밋 전 변경 입력은 manifest의 **162 source hash /161 payload hash**로 결속했다. 기존 회귀 artifact `03cd9c36f17129c7dfbe9fbece2dfd96c23bcdb07cae938a57b693f29089d286`과의 차이는 `maintenanceQuiescence.ts/.js` 각각 한 파일뿐임을 대조했다. TypeScript와 산출물 `check.cjs`는 최종 코드에서 통과했다.

구현 커밋으로 다시 만든 최종 후보는 `15ce54c2b09776b966ffe4c39b370ef90213e38ebc54d709388353a23ece3260`이며 sourceRevision은 구현 SHA와 같다. manifest 해시·현재 source/payload 전체 바이트를 재검산했고 행동 검증 baseline과 source/payload hash가 모두 동일하다. 바뀐 것은 manifest의 Git 신원이다. 최종 `check.cjs`도 통과했다. [최종 산출물 기록](TASK-011-FINAL-ARTIFACT.json)을 따르며 배포하지 않았다.

## 변경 파일

| 구분 | 파일 |
| --- | --- |
| 새 추적기·명시적 비동기 scope | `src/server/accounts/maintenanceQuiescence.ts`, `maintenanceWork.ts` |
| 서버 HTTP/타이머 연결 | `src/server/gatewayServer.ts`, `src/server/accounts/accountVerificationServer.ts` |
| timeout 뒤 하위 작업 추적 | `src/server/accounts/accountRoutes.ts`, `accountAiRoutes.ts`, `src/server/billing/accountBillingRoutes.ts`, `billingLifecycle.ts`, `playPublisher.ts` |
| 서버 소유 TTL callback의 선택적 admission | `src/server/accounts/accountAiResults.ts`, `aiReports.ts` |
| 새 합성 시험·실제 emitted 실행 도구 | `tests/server/maintenanceQuiescence.test.ts`, `accountMaintenanceQuiescence.test.ts`, `tests/helpers/maintenanceArtifactResolver.cjs`, `scripts/testMaintenanceQuiescence.cjs` |
| 보고·증거·상태 | `coordination/reports/TASK-011-{WRITER-INVENTORY,MAINTENANCE-OPERATIONS,RESULT}.md`, `TASK-011-TESTS.json`, `TASK-011-FINAL-ARTIFACT.json`, `coordination/CURRENT.md` |

DB 스키마·가격/상품/모델·개인정보 정책·앱 UI/버전/서명·운영 배포 설정·의존성/lockfile은 변경하지 않았다. 보존된 산출물과 기존 사용자 자료를 삭제/초기화하지 않았다.

## 미완료·미검증 및 NO-GO

1. **외부/미등록 writer**: 다른 프로세스·instance·CLI·삭제 executor·직접 store 호출/기존 timer·임의 detached callback과 SDK 내부 외부 처리의 배타 제어는 없다. 합성 coverage API를 운영에서 호출하는 것 자체는 실증이 아니며 이를 막아 주는 전역 보안 권한 시스템도 아니다. 발견한 미등록 경로를 숨기고 합성 attestation을 부여해서는 안 된다.
2. **시작 전/부분 migration**: runtime constructor는 listener/tracker보다 먼저 각각 commit한다. 이번 로컬 gate는 시작 전 동결이나 전체 DB 원자적 이행·복원을 인증하지 않는다. 기존 TASK-010 시험은 credit 이행 후 의도적 중간 정지·구형 거절·forward resume이며, 두 번째 실제 runtime constructor의 wrong-key/공간 실패를 주입한 E2E가 아니다. TASK-004의 key/혼합/중단 시험과도 구별한다. 이 경계는 `STARTUP_MIGRATION_NO_GO`이며 자동 구형 binary 재시작/개별 과거 DB 혼합은 금지다.
3. **독립 운영 복구**: 전체 writer/reader 배출, 독립 암호화 backup·동일 키·외부 서명 세대/구매·환불·삭제 watermark·격리 실복원 adapter와 현장 증거가 없다. 메모리 ref0 또는 snapshot lab의 synthetic-verified로 승격하지 않는다. 실제 삭제 executor의 외부 lease를 이번 로컬 lease로 대체하지 않는다.
4. **환경·출시**: Windows Node v24.15.0 검증이다. 목표 Linux Node24.22.1/native/권한·여유 공간, 실제 Play/RTDN/AI/환불 E2E·법률/시행일/유료 탈퇴·Firebase 입력/ARM64 signed AAB는 미검증이다. Play 결제 계정 긴급 경고의 원인/영향도 계정 소유자 확인이 필요하다.
5. **운영 관찰 시점**: Live `4e1b54c...`, Alpha87·내부84·횟수권 활성 등의 상태는 TASK-009/010의 과거 관찰이다. 이번 작업에서 Render/Play/Firebase/Cloudflare/OpenAI 운영 접속·배포·재시작·실결제·유료 AI·고객 삭제·키/실DB/개인자료 접근을 하지 않았다.

정의된 합성 단일 프로세스 범위의 구현·검증을 REVIEW로 제출한다. 미구현 전역 제어와 운영 전제는 후속 별도 지시/증거 없이는 해소되지 않는다.
