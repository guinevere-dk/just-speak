# TASK-003 — 유료 구매 이력 계정의 안전한 탈퇴·개인정보 삭제

- 작성자: ChatGPT
- 날짜: 2026-10-30 (Asia/Seoul)
- 상태: **READY**
- Codex 권장 모델: **GPT-6 Astra / Ultra** (고위험 거래·개인정보; 변경 시 보고)
- 대상 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`
- 시작 기준: TASK-002 검토 PASS 커밋 `60a60aa656b65531f110c85c680222019a177433` (이후 CURRENT READY 문서 커밋은 정상)
- 이전 작업: TASK-001·TASK-002 로컬 검토 PASS, **운영 서버 미배포**.

## 목표와 현재 문제
현재 계정 삭제 요청 API는 202 requested를 생성하지만, 운영자가 실행하는 `AccountDeletionExecutor.process`는 `allowances.hasPaidRecords`, `creditPacks.hasPaidRecords`, `subscriptions.hasAccountRecords` 중 하나라도 true이면 `ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED`로 중단한다. 계정 사용량이 0이거나 구매·구독이 만료된 경우도 막힌다. 법정 보존 저장소 `SqliteStatutoryRetention`은 별도로 있지만 실제 유료 삭제 이관·증빙 흐름에 연결되지 않았다.

**원하는 결과:** 거래기록·환불·분쟁 등 보존 의무가 있는 **최소한의 확인된 자료만 별도 보존**하고, 삭제 가능한 계정/개인 자료는 실제로 삭제한 후에만 완료 응답한다. 반대로 검증되지 않은 거래·미처리 잔액·보존 누락·외부 백업 상태를 임의로 성공 처리하지 말고 안전하게 requested/processing으로 남겨야 한다.

## 설계 우선순위 및 규칙
1. 사전 감사: `src/server/accounts/accountDeletionExecutor.ts`, `accountDeletionRequests.ts`, `sqliteAccountStore.ts`, `accountVerificationRuntime.ts`, `accountRoutes.ts`, `src/server/billing/statutoryRetention.ts` / `config/statutoryRetention.ts`, `creditPackLedger.ts` (TASK-001 v2 원장·credit_recoveries), `allowanceLedger.ts`, `subscriptionStore.ts`, `accountAiResults.ts` (TASK-002 v3), `aiReports.ts`, `accountServiceParticipation.ts`, 기존 계정 삭제/보존/환불 테스트를 읽고 **보존/삭제/불명확 상태 인벤토리**를 작성한다. `operations.sqlite`, 기타 gateway DB·백업·외부 제공자 기록도 실제 영향이 있는지 찾아 증명되지 않으면 전역 성공이라고 주장하지 않는다.
2. 법적 정책을 독단적으로 확정하지 않는다. 현재 설정의 5년/3년/6개월은 출발점일 뿐, 실제 기록 범위·보존 시작 시각·완결/분쟁 상태·개인정보처리방침과 최종 법규 적용은 별도 운영/법률 검토 항목으로 남긴다. **구매 일자만으로 이행 종료·환불 종결·불만 종료를 추정하지 말 것.**
3. 최소 보존: 현행 `SqliteStatutoryRetention`의 암호화·키 분리·만료/무결성 검증을 재사용하거나 안전하게 보강한다. 계약/결제 공급/철회/분쟁 등 검증된 거래 증거와 보존 기간을 구분한다. 계정 원문 이메일·Firebase UID·구매 토큰 원문·세션·음성·노트·AI 본문 전체를 법정 거래기록이라며 옮겨 보관하면 안 된다. 거래 재식별/증빙에 꼭 필요한 최소 자료만 허가된 범위로 기록한다.
4. **검증된 완전성 게이트:** 해당 계정의 Play 구매·환불·소모·사용·구독 이력과 필요한 기타 서버 영수증의 **범위/건수/해시**를 두 저장소에서 대조하고, 남길 자료가 별도 보존 저장소에 실제로 기록·재조회됨을 증명해야 한다. 누락, 충돌, 기록 미완성, pending 구매·환불·구독, 구매 미사용 잔액, `credit_recoveries` 보류, 금전적 미이행/분쟁 또는 외부 보관/백업 정책 미확인 시 **삭제를 자동 진행하지 않는다.** 사용자 권리/명시적 주문 종결 근거 없이 구매 횟수를 그냥 소멸시키거나 임의 환불하지 않는다.
5. **명시적 실행 권한**: 아무 인증 계정이나 HTTP 호출·클라이언트 표시만으로 삭제 완료/법정 보존 확정을 할 수 없게 한다. 서버 운영자 전용 실행 경계를 유지한다. 사용자 삭제 요청 접수/상태 조회는 유지하고 운영자가 명시적으로 증거를 승인한 계정에 한해 후속 삭제 실행을 허용한다. `assertExternalDeletionAndRetentionReady` 같은 기존 단순 callback을 근거 없는 true로 처리하지 말고, 검증 가능한 최소 증빙과 단계별 확인을 포함한다. 실제 외부 시스템 접근이 필요하면 인터페이스/안전한 preflight만 구현하고 LIVE에서 실행하지 않는다.
6. **중단 후 정확히 이어하기**: 소스 이관/법정 증빙 확정 → 신규 AI·구매 지급/세션 차단 → Firebase 신원 삭제 → 결과/신고/동의/이용 기록 및 불필요한 원장·토큰·수신함 제거/익명화 → 교차 DB·외부 경계 검증 → 완료 기록의 순서를 안전하게 설계한다. 외부 비동기 및 다중 SQLite의 원자성 부재를 영속 stage/receipt와 idempotent 재개로 보완한다. 완료 이전 실패는 retryable 상태로 남기며 이미 삭제된 Firebase UID는 재시도에서 성공 처리하되 다른 UID 삭제는 절대 금지한다.
7. TASK-001의 RTDN이 삭제된 구매 계정으로 재지급하지 않게 하며, 필요한 최소 환불/중복 지급 방지 tombstone을 유지한다. TASK-002의 AI 정산 중인 작업은 삭제 전 단절/종결을 검증하고, 성공 결과 원장 기록을 법정 이관과 혼동하지 않는다. 유료 삭제를 가능하게 만든다고 안전 차단 규칙 전체를 제거해서는 안 된다.
8. 개인 기기의 로컬 녹음/노트와 사용자가 따로 보관한 암호화 백업은 자동 삭제되지 않는다는 기존 고지를 유지한다. Google/Render/OpenAI 및 오프라인 백업·스냅샷의 삭제/보존 상태는 **실제 확인하지 않았다면 완료라고 주장하지 않는다**. 처리 완료에 필요한 별도 실행 또는 확인 절차를 운영 문서로 제공한다.
9. 현재 앱은 **일회성 5·15·30회권, 무료 월 3회, 자동결제 없음**이 기본이다. 개인정보처리방침/계정 삭제 안내 중 현행 구독 판매로 오해할 수 있는 문구는 실제 제품 동작과 맞춘다. 과거 구독 이력 및 구독 취소·환불 책임은 명시적으로 구분한다. 사용자에게 확인되지 않은 법률적 보장·무조건 환불 약속을 하지 않는다.

## 구현 범위
위 모듈과 직접 관련 운영자 CLI/내부 capability, 테스트, `coordination/reports/TASK-003-OPERATIONS.md`를 필요한 최소 범위에서 수정한다. 복잡하면 실제 개인정보 삭제 기능과 외부/법률 증빙을 **명확히 분리한 fail-closed 실행 경로**로 만들되, 단순히 보존 체크를 무시하는 편법은 금지한다. 예상보다 큰 설계 변경은 보고서에 이유·범위·미검증 부분을 기록한다.

## 금지
이번 TASK는 **로컬 코드/합성 임시 DB 테스트까지만**. 실제 고객/테스터 계정 삭제, Firebase Admin API 삭제 호출, 실제 Google Play 환불·취소/구매, Render 배포·운영 DB/암호화 키/개인 파일 변경, 상품 가격·판매 설정, Play 배포/공개, 외부 유료 서비스/API·새 Cloud 리소스 생성 금지. 운영 비밀값 출력·Git 업로드 금지. 기존 개인 학습 DB 및 녹음 보존. `git reset --hard`, `git clean`, force push 금지.

## 완료 조건과 필수 합성 검증
- 무료 사용 전용 계정의 기존 삭제 기능 회귀 통과. 이전에 유료 이력이 있었으나 모든 계약/사용·환불·분쟁·잔액이 적법하게 종결됐고 보존 증빙이 확인된 계정은, **법정 최소자료만 남긴 채 삭제 완료** 가능.
- 미사용 구매 횟수, 진행 중 결제·환불·미등록 소비, 미종결 거래/분쟁, 누락·변조된 보존 영수증, 키 불일치, 모호한 계정 귀속, 다른 계정과 섞인 주문, 백업/외부 범위 미확인에서는 무삭제/미완료.
- 같은 요청 중복·동시 실행/lease 경합, 각 단계 프로세스 종료·재개, Firebase 삭제 성공 후 ACK 손실 및 auth/user-not-found 재시도, 교차 DB 중단 시 부분 완료/정산 정합성. 다른 계정 데이터 불변과 기존 RTDN/recovery/AI settlement 결제·학습 코드 회귀.
- 유료 원장의 사용자 데이터가 소거돼도 필요한 최소 재구매/환불 중복방지·법정 거래기록 증빙은 남고, 폐기해야 할 구매 토큰·AI 내용/이메일/세션은 남지 않아야 한다. 복구 시 과거 결제가 새 계정 잔액으로 재지급되지 않아야 한다.
- `npm run workspace:check`, `npx tsc --noEmit`, 관련 Jest/SQLite/HTTP/운영자 명령 합성 시험, 가능하면 분할 전체 Jest(이전 Windows 프로세스 종료 예외 시 개별 재실행+집계). 테스트 수와 제외·불가 사유를 구분.
- 기록 보존 관련 판단이 아직 법률/운영 확인 전이라 실제 complete 구현을 안전하게 활성화할 수 없다면, **확인된 구현 범위와 부족한 객관적 증빙을 보고하고 BLOCKED/REVIEW 범위를 정확히 표시**한다. 법적 완결성이나 실서비스 개인정보 파기 성공을 허위 주장하지 않는다.

## 결과보고와 Git
`coordination/PROTOCOL.md`에 따라 검증된 소스 구현 커밋→`coordination/reports/TASK-003-RESULT.md` + `coordination/CURRENT.md` REVIEW 보고서 커밋 순서로 일반 push. 보고서에는 실제 전체 SHA, 보존/삭제 분류표, 거래/법정/백업별 게이트, 단계별 실패·재개, 테스트 근거, 실제 운영 배포 이전 필수 확인 및 미완료 항목을 명시한다. Codex 자체 PASS 선언 금지. TASK-004 등 다른 기능은 작업 금지.

## ChatGPT 검토
미검토. 구현·테스트·보고서 푸시 후 ChatGPT가 PASS 또는 REWORK를 결정한다.


## ChatGPT 최종 검토 — 2026-10-30

- **판정: PASS (로컬 소스 구현·합성 테스트 범위로 한정)**. 실제 유료 고객 탈퇴, 외부 자료 파기, 법률 적합성 또는 배포 승인 아님.
- 검토 구현 전체 SHA: `0871dfa4bef391cfc0ec69651d2a7490821929f0`.
- 결과 보고 SHA: `d39d63655224c35453f4d64477254bd025bc1db5`.
- 감사 확인: 운영자 내부 `AccountDeletionExecutor`는 거래 원장 3종 및 AI 정산·계정/동의/신고·타인 기록 인벤토리를 확인하고, 별도 법정 암호화 아카이브에 최소 자료를 저장/재조회한 뒤, 외부 proof와 작업자 단독 실행 lease를 요구한다. 데이터/신원 삭제 이후 요청 journal의 단계별 재개, 구매 참조 tombstone, 다른 UID 삭제 차단 및 최종 검증을 구현. 과거 유료 기록만으로 영구 차단하던 경계는 검증된 종결 거래에 한해 개선. 증거가 없을 때 fail-closed.
- 검증 교차 점검: `TASK-003-TESTS.json`에 고유 249개 test file, 결과 248 pass+온라인 1개 포함(3 offline pass, 온라인 2 skip), 합산 **2,822 PASS / 0 FAIL / 온라인 2 SKIP**. Windows 오류 3221226505로 중단된 묶음 12개는 파일별 독립 재실행 성공. 단일 프로세스 전체 통과는 **확인되지 않음**. TypeScript PASS는 Codex 실행 기록으로 확인.
- 엄격한 운영 게이트: **실제 외부 증빙 검증기와 법률/결제 종결 승인, Firebase/Google/Render/AI/지원·백업·공유 설치 범위, 모든 API/RTDN/정산 writer 배출을 보장하는 배타적 작업자 잠금은 미연결**. 저장소에서 요구하는 SHA 형식만으로 사실 승인되지 않는다. HTTP/자동 운영 실행기는 연결하지 말 것.
- 추가 정책 위험: 소유자 미귀속 `credit_recoveries`가 있으면 계정 삭제를 광범위하게 차단하므로, 무단 제거 대신 계정 귀속/회복 운영 절차 필요. 환불 부채·정산되지 않은 분쟁의 종결 경로, 구매 참조 tombstone 보존 수명, 법정 기간/기산일·최소 필드, 다른 백업에서 일부 DB만 복원할 경우의 재지급/재생성 방지는 실제 출시 전 별도 확인.
- **다음 TASK-004**: 운영 변경 없는 합성 기반 서버 다중 SQLite 데이터 보호/복원 및 forward-only 롤백 가능성 검증. 이번 PASS로 실제 계정 삭제를 실행하거나 운영 환경에 적용하지 않는다.
