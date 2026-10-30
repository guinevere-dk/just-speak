# TASK-001 — 앱 종료·지연 결제 후 서버 구매 지급 복구

- 작성자: ChatGPT
- 권장 모델: GPT-6 Astra / Ultra
- 모델 필수: 권장(다른 모델이면 보고)
- 브랜치: `codex/isolated-learning-transfer`
- 기준 HEAD: `f639a4b7510b714f08ff212d4ef2a364422a2756`
- 상태: READY

## 목표
Google Play 일회성 상품 결제가 완료됐지만 앱이 서버 검증 호출 전에 종료되거나 지연 결제가 앱이 닫힌 상태에서 완료된 경우, 인증된 RTDN을 통해 **정확한 계정에 단 한 번만** 횟수를 지급하고 소비 처리를 복구한다.

## 현상과 핵심 제약
현재 `CreditPackLifecycleProcessor.process(product)`는 Publisher 조회 뒤 CANCELLED 회수만 하고 PURCHASED를 지급하지 않는다. `retryAcknowledgements`는 이미 원장에 있는 미소비 구매만 처리한다. 반면 `CreditPackService.verify`는 인증된 principal과 `obfuscatedExternalAccountId` 검증 후 지급한다.

**보안 핵심:** RTDN 구매 토큰만으로 계정 소유자를 추정하거나, Play 응답의 binding을 클라이언트 계정 ID로 간주하지 말 것. `SqliteAccountStore.billingBinding(accountId)` 등 기존 서버 생성 binding과 대조하여 정확히 하나의 활성 계정에 귀속되는 경우에만 지급. 알 수 없는 binding, 삭제/비활성 계정, 모호한 귀속, 미가입 계정은 안전하게 보류하고 후속 인증 사용자 검증 또는 운영 검토 대상으로 남긴다. 보류를 성공 지급으로 보고하지 않는다.

## 수정 범위
`src/server/billing/creditPackService.ts`, `creditPackLedger.ts`, `src/server/accounts/accountVerificationServer.ts`, `accountVerificationRuntime.ts`, `sqliteAccountStore.ts` 및 직접 관련 테스트와 필요한 스키마 마이그레이션. 기존 계정 바인딩 조회와 RTDN/OIDC 검증을 재사용한다. 필요할 때만 최소한의 추가 파일을 만들고 보고한다.

1. 먼저 RTDN 파서, Publisher ProductPurchaseV2 응답, 계정 binding, 기존 구매 원장, 소비 처리, 재시작 복구 흐름을 감사하고 설계 결정(안전한 귀속, 미확인 구매 처리, 크래시 복구)을 기록한다.
2. 인증된 product RTDN에서 Publisher의 최신 PURCHASED/PENDING/CANCELLED를 재검증한다. 상품 ID·buy 옵션·수량1·계정 binding·테스트 구매 정책 등 기존 `verifyCreditPackResponse` 수준의 검증을 유지한다.
3. 검증된 서버 소유 binding→계정 매핑은 고유성과 활성 상태를 강제한다. 신규 계정에 대한 임의 발급·위조된 binding·타 계정 지급은 금지한다. 매핑할 수 없으면 지급/consume 금지, 복구 가능한 대기 상태 또는 인증된 앱 재검증으로 안전하게 귀결한다.
4. 구매 토큰 기반 멱등성, SQLite 영속성, 거래 조건 영수증, 구매 지급 원장 커밋 **이후** consume, 재시작·중복 RTDN·클라이언트 verify 동시 실행의 exactly-once 지급을 보장한다. 기존 사용분과 환불 tombstone을 보존한다.
5. RTDN 처리 도중 크래시, 네트워크 실패, Google API 지연/불가, consume 성공 직후 서버 종료, 구매 취소·환불과 알림 순서 역전, 오래된 중복 알림을 다룬다. 실패를 성공 ACK로 숨기지 않고, 이미 지급한 건의 재처리는 중복 지급하지 않는다.
6. 앱이 다시 열리지 않아도 서버에서 발견한 검증된 구매를 복구할 수 있어야 한다. 단, **현재 서버에 안전한 계정 귀속 근거가 없으면 이 요구를 억지로 만족시키지 말고** 안전한 보류와 구체적 후속 설계를 보고한다.

## 금지 범위
Play 실제 결제·환불, 상품 가격/활성화 변경, 앱 공개/Alpha 배포, Render 운영 배포·환경변수 변경, 실제 사용자 DB·토큰·개인 녹음 조회/수정, 외부 유료 API 호출 금지. AI 횟수 예약 정리(TASK-002), 유료 계정 삭제(TASK-003), UI 전면 개편은 제외. 구독 이력과 기존 원장 무단 삭제/재작성 금지. 파괴적 Git 명령/force push 금지.

## 필수 테스트
- 합성 Publisher/RTDN + 실제 임시 SQLite 파일 기반: PURCHASED 신규 지급, PENDING 무지급, CANCELLED/voided 회수, 다른 계정/위조 binding 거절, 알 수 없는 계정 보류.
- 동일 토큰 2회·RTDN 재전송·클라이언트 verify 경쟁에서도 1회만 지급.
- DB 닫기/재개방·서버 재시작·소비 성공 후 크래시·Google 장애 후 재시도에서도 유실/중복 없음.
- 사용 후 환불, tombstone 선행, 기존 v1 DB 스키마 호환/마이그레이션, 다른 계정 잔액 불변.
- `npm run workspace:check`, `npx tsc --noEmit`, 직접 관련 Jest, 가능하면 전체 Jest. 실행하지 못한 테스트와 이유 명시. 운영 통합 검증은 미실행으로 구분.
- 실제 개인정보/키/구매 토큰을 보고서에 넣지 않는다.

## 완료 조건
실제 서버 소스에서 RTDN 신규 구매 처리와 재시작 복구가 연결되고, 모든 핵심 합성 테스트가 통과해야 한다. 계정 귀속을 증명할 수 없는 구매는 반드시 fail-closed하며 사용자 결제 누락을 추적할 수 있어야 한다. 완전 해결 불가라면 성공 주장 금지, BLOCKED 또는 남은 운영 게이트를 구체적으로 보고한다.

## 결과보고
`coordination/reports/TASK-001-RESULT.md`에 설계 결정, 수정 파일, 전체 구현 SHA, 테스트 명령/결과, 상태별 구매 처리 표, 남은 위험·배포 전 확인사항 기록. `coordination/CURRENT.md`는 REVIEW까지만 갱신. 코드 커밋과 보고서 커밋을 분리하고 원격 푸시 확인.
## ChatGPT 최종 검토 — 2026-10-30

- 판정: **PASS (로컬 구현·합성 검증 범위에 한함)**
- 검토 구현: `b021a82f495f37b2452ba4e8d50de512fb615210`
- 결과보고 커밋: `2ceaf86`
- 근거: RTDN 인증 및 Publisher 재조회, 서버 고유 binding→계정 귀속, 기등록 계정 제한, 원자적 구매 지급, 중복 토큰 보호, 영속 발견/재시작 복구, 소비 후 크래시 처리, 기존 v1→v2 스키마 및 환불 tombstone 보호. 직접 관련 175개 PASS 및 TypeScript PASS 기록 확인.
- 제한: 전체 Jest는 Windows 프로세스 종료 코드 -1073740791로 중단되어 **전체 PASS 아님**. 운영 배포·실결제·환불·RTDN 개별 실제 수신 미검증. 이 PASS는 공개 출시 승인이 아니다.
- 출시 전 추가 확인: 실제 판매 계정/Publisher/RTDN 연동과 백업·복구, 실제 라이선스/일반 구매 경로, 환불 정산, 전체 테스트 분할 재검증. blocked/pending 재조회가 매분 반복될 때의 API 부하·재시도 정책, 환불 조회 장애 시 지급 경계 및 영구 암호화 토큰 보관은 별도 운영 후속 감사 대상으로 남긴다.
- 다음 작업: TASK-002 — AI 코칭 예약 횟수 장기 보류 해소. TASK-001 코드에 임의로 추가 수정하지 말 것.
