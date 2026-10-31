# TASK-011 — 다중 SQLite 전환을 위한 서버 writer-drain/maintenance fence의 오프라인 검증

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **PASS (합성 단일 프로세스 writer drain 한정)**
- 권장 Codex 모델: **GPT-6 Astra / Ultra** — 결제·AI·인증·개인정보·TTL·RTDN 등의 비동기 쓰기 중단/재개는 금전/데이터 손실 위험이 있는 P0 시스템 작업이다. 판단 불가 사항을 자의로 완성 선언하지 말고 blocker로 보고한다.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 선행: TASK-010 ChatGPT 제한적 PASS 검토 커밋 `5710c8cf19ab41f2774edaf276314793be807949` (이후 CURRENT README/READY 갱신 정상).
- **PRODUCTION_GO=false**. 실제 Render/Play/Firebase/운영 데이터·비밀값 접근이나 배포·재시작/판매·실삭제 승인이 아니다.

## 목적 — 왜 이번 작업이 필요한가
TASK-010은 실제 오래된 배포 artifact의 constructor에서 시작하는 합성 DB의 `credit v1→v2`, `AI v2→v3`, `deletion v1→v2`, `subscriptions v1→v2` 이행을 검증했다. 그러나 runtime은 여러 DB를 **각자 transaction으로 순차 개방/이행**한다. 배포 중 RTDN 지급/consume·환불, AI 작업/영수증 정산, 로그인/계정·삭제, TTL 정리 등의 writer를 완전히 배출/동결하지 않으면 같은 세대의 전체 집합 snapshot을 확보할 수 없다.

실제 `accountVerificationServer.ts`는 `deps.isReady()`를 HTTP와 구매 retry tick에 적용하지만, 모든 timers/DB constructor/TTL/별도 작업자가 같은 조건을 따르는 것은 아니다. `gracefulShutdown.ts`의 HTTP `server.close()`도 외부 공급자/다른 프로세스 또는 이미 진행 중인 commit의 전체 차단 증거가 아니다.

**이번 목표는 오프라인 합성 환경에서 실제 코드 경로의 writer를 추적하고, 로컬 프로세스 수준의 fail-closed drain/fence가 무엇을 보장하고 무엇을 보장하지 못하는지 구현·검증하는 것**이다. 실제 분산 writer lease와 독립 백업/키/외부 세대·결제·삭제 watermark가 **구현·현장 증명되지 않았으면 운영 유지보수/복원 `NO-GO`를 유지**한다. '로컬 drain 통과'를 외부 완전 동결로 승격하지 않는다.

## 단계 A — 모든 writer 식별과 위협 모델
1. `AGENTS.md`, `coordination/PROTOCOL.md`, `coordination/CURRENT.md`, TASK-009/010 보고서와 `TASK-010-ROLLOUT-GATES.md`, TASK-001~004 운영 문서, `npm run workspace:check`, git branch/HEAD/status 및 원격 fast-forward 확인. 보존된 산출물·기존 사용자 자료 불변.
2. 다음 코드에서 **실제 write 경로·entrypoint·trigger·DB·외부 I/O와 commit 지점**을 조사하고 다른 경로도 검색: `src/server/accounts/accountVerificationRuntime.ts`, `accountVerificationServer.ts`, `accountGatewayComposition.ts`, `accountAiRoutes.ts`, `accountAiSettlement.ts`, `accountAiResults.ts`, `accountDeletionRequests.ts`, `accountDeletionExecutor.ts`, `accountSessionService.ts`, `accountServiceParticipation.ts`, `billing/creditPackService.ts`, `creditPackLedger.ts`, `billingLifecycle.ts`, `allowanceLedger.ts`, `subscriptionStore.ts`, `subscriptionSales.ts`, `aiReports.ts`, `statutoryRetention.ts`, `operationsStore.ts`, `betaStore.ts`, `runAccountVerification.ts`, `gracefulShutdown.ts`, `scripts/reconcileAccountAi.ts`.
3. 요청 POST뿐 아니라 read로 시작해 lazy-purge/영수증 수정이 가능한 GET, RTDN OIDC 확인 뒤 비동기 Publisher 재조회, consume/ACK/void sweep, listen 즉시 tick + 60s periodic, results/reports/accounts/deletions/sales TTL, account bootstrap/login·admin cost/operations writes, 별도 CLI/스케줄러·프로세스, crash/restart 경계를 조사한다.
4. `coordination/reports/TASK-011-WRITER-INVENTORY.md`에 route/timer/CLI/constructor별 DB·외부 호출·동시성/재시도, drain 등록 여부, 지원하지 않는/미검증 경로, fail-close 단계를 근거 링크와 함께 기록한다. 모든 writer가 같다고 가정하거나 HTTP만 보고 COMPLETE라고 기록하지 않는다.
5. 사전 DB constructor migration은 listener 열기 **전에** 일어날 수 있다. 서버 프로세스 내부만의 drain으로 시작 전 운영 writer를 막을 수 없다. 별도 운영 외부 배타 lease/단일 writer 보장이 없으면 startup-migration/snapshot `NO_GO`임을 명시한다.

## 단계 B — 로컬 단일 프로세스 fail-closed drain 프로토타입 (운영 비활성)
1. 가능한 한 작고 타입이 명확한 `src/server/accounts/maintenanceQuiescence.ts` 또는 적절한 신규 모듈에 **내부 테스트/운영 전 단계용 write-admission/tracker** 구현. `ACTIVE → DRAINING → QUIESCED → RESUMING/ACTIVE`처럼 모호하지 않은 상태, in-flight ref counting, 소유자/세대, idempotent close, reentrancy/timeout/abort, 중복 drain/중복 resume 거부를 설계하라. `QUIESCED`로의 전이는 **새 writer 등록 거부 + 이미 등록된 async/in-flight writer 0 + 미등록/미상 writer 존재하지 않는다는 검증 없이는 절대 성공하지 않는다**. 코드가 모든 writer를 포착할 수 없으면 `UNKNOWN_WRITER_NO_GO` 등 오류로 실패한다.
2. 실제 서버의 요청 wrapper 및 기존 timer/retry/settlement/purge 경로에 opt-in seam을 연결하고 합성 `createAccountVerificationServer` 통합 테스트로 검증하라. 테스트용 주입 `quiescence`가 **없을 때 현재 운영 기본 동작·인증/권한/요금/리트라이 계약은 완전히 동일**해야 한다. 신규 공개 maintenance HTTP endpoint/관리자 우회, 암호키·백업 경로·prod CLI 추가 금지.
3. 이미 admitted한 비동기 작업은 Promise가 살아 있다는 이유로 idle로 세면 안 된다. Publisher/AI/DB 작업의 **마지막 DB commit 전**과 외부 송신/commit 사이를 구분하라. 지연된 공급자 응답이 drain 이후 새로운 쓰기를 수행하거나, 중단된 결제·RTDN 알림을 성공 ACK로 처리하는 위험을 부정 테스트로 다뤄라. 모든 경로에 안전한 commit guard를 넣을 수 없으면 부분 포착을 **QUIESCED**로 보고하는 코드를 만들지 말고 미해결로 남겨라.
4. 인증/결제/AI/RTDN 요청은 quiesce 기간 503/재시도 가능한 오류로 거절하되, **RTDN HTTP 2xx를 잘못 보내 알림을 잃는 일**은 금지. in-flight/abort/에러에서 HTTP response가 두 번 완료되거나 지급·영수증·거래 상태가 소실되지 않도록 검증. `/health`, `/readiness`, 공개 개인정보·삭제 안내 등 read-only 경로는 기존 의도와 안전성 구분을 유지하되 lazy-purge/기록 동작을 동결 대상으로 포함하라.
5. 내부 `isReady` false가 이미 writer 동결을 의미하는지 가정하지 말고, `ready`만 false·timer는 계속 실행하는 반례를 시험하라. 결과 정리 API가 GET에서 DB를 바꾸거나 별도 `AccountAiSettlement.run`, `SqliteAiReports.startExpiryCleanup`가 계속 실행되는지 여부를 감사/시험하라.
6. 실제 운영 `openAccountVerificationRuntime`의 secret/DB constructor 경로를 임의 막거나 유지보수 자동 활성화하면 안 된다. **production 기본은 기존과 동일**, 새 fence의 테스트용 제어는 실제 운영 배포 실행 API/환경 변수/버튼과 연결하지 않는다. 분산 lease/키·복구 작업이 아직 없으므로 서버 코드에 유효한 `PRODUCTION_MAINTENANCE_APPROVED` 같은 허위 신호를 노출하지 말 것.
7. 쓰기를 전부 포착하기 위해 위험한 source-wide monkeypatch나 SQLite global override, 환경변수 `MAINTENANCE=1`만으로 안전 주장하는 구조 금지. 유효한 범위의 명시적 wrapper/guard만 추가하고 불명확한 writer는 blocker로 표기. 실제 `accountDeletionExecutor`의 `exclusiveWriterLease`는 외부 보호 capability이며 테스트용 boolean assert는 실제 증거가 아니다.

## 단계 C — 집중 합성 회귀 및 불완전성 부정 사례
기존 배포 artifact의 보안·계정/결제 API에 대한 오프라인 harness만 사용하고 실제 공급자는 mock으로 주입하라. 테스트당 독립 temp SQLite, 실계정/토큰/키·운영 경로 금지.

아래 위협별 **최소 하나 이상의 자동 시험 또는 '왜 불가능한지 + NO-GO 증거'**를 요구한다.

- 이미 RTDN Publisher 조회 중 / consume retry 중 / AI final settlement 중 / TTL cleanup 중 요청된 drain: 신요청 거부·in-flight 0 이전에 완전 동결 응답 금지.
- 요청 직후 503와 RTDN 재전송 가능한 응답, 기존 이전 구매/token/recovery/receipt·AI 예약/정산 영속 및 멱등성 유지. 취소된 작업을 신규 무료/유료 횟수 확정 또는 삭제 완료로 오판 금지.
- `readiness=false`만 설정한 채 내부 periodic/lazy cleanup에서 쓰는 사례가 있으면 자동 거부.
- 첫 DB migrate 성공, 다음 DB mismatch/잘못된 key/공간 부족으로 실패하면 부분 세대 상태를 **완전한 동결·복구 가능 상태로 승인 금지**. 구형 binary 자동 재시작 차단 조건 문서화.
- 다른 프로세스/외부 RTDN 구독·운영 CLI/삭제 executor writer를 로컬 tracker가 보지 못한다면 `QUIESCED`의 운영 의미를 **NO_GO_EXTERNAL_WRITERS**로 강제. snapshot lab `synthetic-verified`를 운영 GO로 오용 금지.
- drain timeout/abort, server close/restart, 두 번 drain, stale lease/resume, 초기 owner 불명, provider promise가 잔존할 때 영구 QUIESCED로 표시 금지. 실패 시 원장/영수증/삭제 tombstone을 초기화하지 않고 원래 trace·원인 기록.
- 개인정보/토큰/민감 콘텐츠 없는 구조적 이벤트만 기록, 운영 부하를 야기하는 이벤트·유료 AI 호출 없음.
- 기존 `accountVerificationServer`/credit packs/AI settlement/RTDN/삭제/복구 테스트 회귀와 emitted JS 실검증 포함. UI·가격/모델·상품/정책/앱 버전·서명과 무관.

## 완료 조건과 정확한 판정
1. 실제 **로컬 in-process fence**가 검증된다면 해당 범위를 `LOCAL_QUIESCENCE_PASS` 등으로 명확히 기록. 외부 분산/exclusive writer fence·승인된 maintenance rollout·독립 키/백업/외부 결제·삭제 watermark가 없어도 `PRODUCTION_GO=false`를 유지한다. 달성 불가능한 경로가 있으면 임시 예외를 숨기지 말고 부분 구현과 `NO_GO` 경계를 설명하라. ChatGPT 검토 시 구현 수준에 따라 PASS/REWORK 판정.
2. `coordination/reports/TASK-011-WRITER-INVENTORY.md`: 전체 write surface matrix와 새 코드로 coverage가 보장되는 경로/미보장 경로/실패 차단의 구체 근거.
3. `coordination/reports/TASK-011-MAINTENANCE-OPERATIONS.md`: **실행하지 않은** 승인 전 운영 절차. 외부 reader/writer/RTDN/provider/다중 인스턴스/별도 CLI/시작 전 migration을 다룬 전역 fence 요구, disable/restart/부분 실패 시 보존·forward-fix, `maintenance` 기능 없는 현재 Live `4e1b54c`와 후보 차이, 독립 백업·키/서명 watermark/격리 실복원 gate. 실제 유지보수 버튼/배포법을 허위 제시하지 말 것.
4. `coordination/reports/TASK-011-RESULT.md`: 변경 파일, commit SHA, 이번 합성 in-process 시험 수·상태, 기존 핵심 회귀와 emitted 실제 JS 검사, 만일 일부 writer가 남으면 exact blocker, 현재 서버/Play state는 TASK-009/010의 과거 관찰로 표기, `PRODUCTION_GO=false`. 집중 테스트 JSON은 `TASK-011-TESTS.json`으로 원본 로그 SHA·suite 이름/중복 제거/미검증 구분.
5. `npm run workspace:check`, `npx tsc --noEmit`, 관련 account/RTDN/AI/report/billing/deletion/SQLite/서버 타이머 실제 통합 테스트 필수. 운영 서버 코드가 바뀌면 `node scripts/buildBetaGateway.cjs --profile account-verification` + 실제 emitted JS 검사, 해당 산출물 manifest/기준 SHA 기록. 전체 회귀 필요성을 평가하고 실행했다면 정확히 집계. 최초 배치 실패/Windows 3221226505/소켓 EACCES는 중복 PASS로 치지 말고 재실행/근거 별도.
6. 구현 commit → 보고서+CURRENT **REVIEW** commit으로 분리, `coordination/PROTOCOL.md`대로 일반 push와 원격 SHA 확인. Codex는 자체 PASS 선언/다음 TASK 자동 시작 금지.

## 금지
Render/Play/Cloudflare/Firebase/OpenAI 운영 변경·접속·배포/재시작, 실제 서비스 maintenance/판매/RTDN 차단·실거래·환불/유료 AI·고객 삭제·알림 전송, 고객/운영 DB·백업/암호키/로그 본문·개인 노트·녹음·실기기 접근, 신규 paid resource·온라인 설치, signed Android AAB/Play 업로드, 영업/법률 정책/시행일/상품·가격·모델 변경, git force/purge/파괴적 클린업 금지.

현재 Play Console **결제 계정 긴급 경고**의 실제 원인/판매 영향은 계정 소유자 확인이 필요하다. 실제 개인정보 정책 시행일/기존 사용자 고지와 유료 탈퇴/법정 보존, 운영 독립 백업, Firebase 입력/Play 서명/ARM64 AAB·실기기/RTDN·AI E2E 역시 별도 담당 승인 P0다. 로컬 쓰기 게이트를 완료해도 이 문제들은 해소되지 않는다.

## ChatGPT 검토
미검토. 코드가 모든 실제 writer를 계측하지 않았음에도 '완전 QUIESCED'라고 선언하는지, provider I/O 이후 commit 경계·RTDN 재시도·시작 전 migration/외부 프로세스의 NO-GO, regression/emitted 증거를 검토해 PASS/REWORK 결정.


## ChatGPT 최종 검토 — 2026-10-31

- **판정: PASS — 오프라인 합성 단일 프로세스 내부, 명시적으로 등록한 writer의 admission/drain/quiescence 검증에 한함**. **PRODUCTION_GO=false / NO_GO_EXTERNAL_WRITERS** 유지. 운영 유지보수/배포·실제 다중 DB 백업·분산 배타 lease 증명·유료 삭제·Play/Render 승인 아님.
- 검토 구현 커밋: `705301612802af655c5659e22e2e30e6dbddf2fa`. 결과보고 커밋: `c10d6853f510136326ba03aea6be10a6f96b26e1`. 서버 런타임/entrypoint, signing, 앱 버전·가격·결제/AI 정책·스키마·의존성·운영 설정은 변경하지 않았으나, **실행되는 후보 서버 소스의 요청·타이머·async race 경로는 opt-in seam을 위해 수정됨**. 기존 프로덕션 기본은 quiescence 미주입.
- **코드 감사**: 새 `maintenanceQuiescence.ts`는 ACTIVE→DRAINING→QUIESCED→RESUMING/ACTIVE 상태, ref-counted nested writer, owner/generation/정확한 registered surface, timeout/abort/close/잘못된 lease/unknown coverage fail-closed. `SyntheticLocalCoverageForTests`가 없으면 drain은 `UNKNOWN_WRITER_NO_GO`; snapshot은 항상 `productionGate:NO_GO_EXTERNAL_WRITERS`. 승인된 closed-world fixture에 늦게 unknown writer가 발견된 경우 기존 synthetic approval/lease도 무효화. `maintenanceWork.ts`는 AsyncLocalStorage scope로 명시적 `Promise.race` 전체 continuation 추적, HTTP finish/close 대신 handler 마지막 finally까지 tracker ref 유지. 기존 `createAccountVerificationServer`의 opt-in 서버 요청, 구매 retry/AI settlement/results/reports TTL/accounts/deletions/sales purge를 연결하고, 실 운영 `openAccountVerificationRuntime`·`runAccountVerification`에는 제어를 연결하지 않음. 신규 공개 admin/maintenance HTTP endpoint/운영 env bypass 없음.
- **핵심 시나리오**: RTDN Publisher 조회 중과 consume/ACK/환불 inbox 재시도, 인가된 AI final retain→ledger settlement→journal applied, AI/provider timeout 뒤 뒤늦은 callback, 비동기 로그인/관리자 cost cache, readiness만 false인 동안 TTL write 반례, GET lazy write, server close/restart·중복 drain/stale lease/observer 재진입까지 검사. 새 요청은 local draining 중 503, RTDN 미처리는 204/2xx로 오판하지 않음. 알려진 타이머 중 sync SQLite callback 완료 전에는 idle 증명 안 함. **시작 전 DB constructor migration과 미주입 외부 worker·직접 SQL/CLI/삭제 executor, SDK 내부 detached side effect는 완전 포착되지 않는다**고 보고하므로 명시 범위 밖은 언제나 NO-GO.
- **증거 대조**: `TASK-011-TESTS.json`에서 source 기존 **43 고유 files/731 PASS**, 최종 집중 **2 files/64 PASS** (49 tracker+15 HTTP 통합), 총 고유 **45 files/795 PASS / 0 FAIL / 0 SKIP**. 처음 집중60개는 최종64로 교체, 최초 source 791 결과와 중복 가산하지 않음. Windows 비정상 exit3221226505 batch 3files 개별 재실행, Snapshot batch timeout/EPERM 3files 개별 재실행을 기록하고 정상 파일별 최신 결과만 계산. **emitted JS 14files/340 PASS/0 FAIL/0 SKIP**은 source 검사와 중복 가능해 별도 표시; 초기 emitted 340은 resolver trace 결함 때문에 무효 처리 후 전체 재실행. `npx tsc --noEmit`/workspace PASS는 Codex 실행 보고이며 ChatGPT가 사용자 Windows PC에서 직접 재실행한 것은 아님.
- **아티팩트**: 최종 emitted baseline `07df3e1e7789ea8ed3846761473b70f5f2c253c669e6be1757496b5bdca37f6f`, 구현 SHA로 재생성한 final `15ce54c2b09776b966ffe4c39b370ef90213e38ebc54d709388353a23ece3260`. source 162 / payload 161 각 hash map 전체 바이트 동일, sourceRevision/manifest identity만 달라짐. Node Windows 24.15.0 check PASS, Linux Node24.22.1/native/권한 실측 NOT_VERIFIED. 산출물 Git 제외/운영 미배포.
- **오해 금지**: 테스트 synthetic coverage는 전역 배타 lease가 아니며 개발자가 선언한 surface 밖 writer를 자동 탐색하지 않는다. 외부 공급자 자체 상태가 즉시 종결됐다는 증거도 아님. 일부 async SDK/user-injected callback의 미등록 commit이 있으면 OPERATIONS의 NO_GO_EXTERNAL_WRITERS를 그대로 적용. `AccountDeletionExecutor.exclusiveWriterLease`를 local lease로 대체하지 않음. 독립 암호화 백업/동일 키, 외부 세대/구매·환불·삭제 watermark, 격리 복원, Play 긴급 결제 계정 경고·고지/법률·signed ARM64 AAB·실기기 RTDN/AI E2E는 P0 남음.
- **다음 TASK-012**: 현재 Play 1.1.9(88) 서명 빌드 wrapper의 **비밀 입력을 읽기 전 출력 충돌/재실행 보호·ARM64/앱 version/flags 안전 프리플라이트**를 먼저 로컬 구현/검증. 진짜 서명키/Firebase 입력 내용·signed AAB/Play 업로드는 별도 사용자 명시 승인 전 실행하지 않는다. P0 Play 결제 계정 긴급 경고 및 법률 고지/삭제는 별도 소유자 승인 대상으로 그대로 유지.
