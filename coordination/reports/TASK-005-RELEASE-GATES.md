# TASK-005 출시 검증 및 실행 순서

2026-10-31 로컬 감사. **PRODUCTION_GO=false**. 표의 PASS는 명시한 로컬 증거에만 적용하며 Codex의 작업 최종 PASS 판정이 아니다. 외부 현장 확인과 실행은 모두 별도 지시 대상이다.

## 기준과 과거 관찰

| 항목 | 증거와 날짜 | 이번 판정 |
| --- | --- | --- |
| 현재 소스 | workspace:check, 앱 1.1.8(87), com.justspeak.app, release82 계보 | 로컬 PASS |
| Alpha 87 | docs/releases/1.1.8-87.json, 소스 5a22872d21263f33bdcb90e1b5164101fa03e68b, 2026-10-26 07:54 검토 전송 | 과거 기록. 현재 승인/테스터 제공 미확인 |
| Alpha 86 | docs/releases/1.1.7-86.json, 소스 2804af014f81521311c2db5a1dedad3c7d732ded, WORKSPACE의 10월26일 제공 기록 | 과거 기록. 현재 제공 버전 미확인 |
| 운영 서버 | WORKSPACE, node-security-20261027.json: 서버 커밋 4e1b54c6ebf53bd7ef6f347be3e65441c829563e, 소스 6065f6f70f7ed2fc2fa522e65d90dfdcb5315044, 과거 산출물 e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1, Node24.22.1 | 10월27일 관찰만 확인. 현재 readiness/DB/배포 상태 미확인 |
| 실제 상품 | CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md: 세 상품 ACTIVE, buy, 구독 monthly-33 INACTIVE 기록 | 과거 관찰. 현재 Play 상태 미확인 |

기존 문서의 완료/Live 표현을 현재 상태로 재인증하지 않는다. TASK-001~004 RESULT 및 OPERATIONS의 외부 증거·키·삭제/복원 NO-GO를 그대로 유지한다.

## 앱과 서버 계약 대조

| 계약 | Alpha 86/87 소스 대조와 현재 JS 증거 | 한계/판정 |
| --- | --- | --- |
| 상품·가격 | creditPacks.ts와 emitted JS: verory_coaching_5/15/30, 2,900/6,900/11,900 KRW. 두 Alpha 이후 commerce/AI 클라이언트 및 모델 소스 변경 없음 | 로컬 PASS; 실제 가격/offer 조회 미실행 |
| 일반 buy/수량1 | Android PlayBillingModule.kt는 buy만 조회·구매. 서버 creditPackService JS는 buy·수량1·offer/rent/preorder 배제. JS의 approvedCreditOffer 단독 검사는 옵션 형식만 확인하므로 native/server 제한과 함께 평가 | 로컬 PASS; Play 상품 설정 독립 확인 필요 |
| 무료·구독 정책 | 무료 월3회, 무료 먼저 사용. credit-packs 모드 및 subscription sales=0 정책 유지; runtime 기본 opt-in=0 | 운영 모드·legacy 이관 승인 여부 미확인 |
| 구매 API | creditPackClient의 /billing/status, /billing/verify, /billing/allowance와 server routes/JS. RTDN 지급과 consume 재시도는 기존 클라이언트 응답 계약을 유지 | 생성 JS의 합성 HTTP/SQLite 검사 PASS; 실제 앱 구매 미실행 |
| AI API | /transcribe, /generate-answer, /account/ai-result, 설치·계정·Firebase·workflow 헤더, submission/job/result 영수증. emitted server로 ASR→최종 생성·복구·재시작 테스트 | 로컬 PASS; 제공자/기기/계정 현장 검증 필요 |
| 모델·비용 정책 | aiModels.ts: gpt-transcribe, gpt-5.6-terra, prompt p5-09d-i-ae62f22. costPricing.ts 및 관련 JS 포함, 현재 브랜치와 Alpha 이후 정책 변경 없음 | 저장된 정책의 일치 확인일 뿐 실제 제공자 가용성/청구 단가 재인증 아님 |
| 삭제 요청 | /account/deletion/request와 status, 202 접수는 완료가 아님. Executor JS는 포함되나 runtime이 인스턴스화하거나 자동 등록하지 않음 | 로컬 PASS; 실제 유료 고객 삭제 처리 NO-GO |
| 개인정보·삭제 문구 | 87 이후 src/config/accountDeletion.ts 및 privacyPolicy.ts 변경. 예전 자동 갱신 구독 중심 문구 → 일회성 횟수권·잔여분/환불·미성년 유료 구매 설명. 서버 JS에는 새 문구 포함 | **P0 NO-GO**: 기존 Alpha 앱에 새 안내가 포함됐다고 주장할 수 없음. 승인된 앱/공지/동의 정합성 검토 필요. 방침 날짜 상수는 2026-10-19 그대로여서 시행일/변경 고지도 확인 |

86 대비 Android build.gradle과 appVersion 변경은 87 버전 증가이며 새 native 결제 변경이 아니다. AAB 자체·서명·기기 파일은 이번에 열거나 만들지 않았다. 기존 출시 기록과 Git 소스 비교는 실제 설치 바이너리 검증과 구분한다.

## 아티팩트와 시작 경계

`node scripts/testReleaseArtifact.cjs`는 account-verification 빌드를 두 번 실행해 동일 ID를 확인하고, manifest의 모든 source/payload SHA256, artifact ID, JS 상대 require 275개와 bare dependency 선언을 검사한다. 파일 160개(artifact.json 포함), 시작점은 app/src/server/runAccountVerification.js다. 실제 파일 경로의 대소문자와 허용 소스는 기존 packager가 검사한다. 선택된 기존 8개 합성 suites를 resolver로 **생성된 JS**에 연결하며 server 모듈이 산출물에 없으면 TypeScript로 대체하지 않고 실패한다. 모바일 fixture 등 서버 패키지 밖 도우미만 원래 TypeScript를 사용한다. import trace와 결과 hash를 보존한다.

creditPackService/Lifecycle, creditPackLedger recovery/tombstone, accountAiSettlement/results/TTL, accountDeletionExecutor/evidence/journal, statutoryRetention, 개인정보/모델/가격 JS가 포함된다. 실행 연결은 accountVerificationServer의 listening 시 구매 retry와 AI settlement/TTL timer로 확인한다. 삭제 실행기는 별도 capability이며 생성·등록되지 않는다. `scripts/reconcileAccountAi.ts`는 산출물에 없다. 승인된 소스 체크아웃+기존 ts-node 실행 경로 또는 후속 별도 패키징 검토가 필요하다. TASK-004 helper/운영 복구 adapter와 TASK-003 외부 증빙 adapter는 연결되지 않았다.

실제 운영 entry를 유효한 환경으로 실행하면 /var/data 및 서비스 자격 파일을 요구하므로 그렇게 실행하지 않는다. 비인가/누락 환경에서는 동일 emitted run 함수를 실행해 listener 금지·exit1을 확인한다. 나머지는 emitted server factory에 임시 DB와 명시적 mock Publisher/OIDC/Firebase/AI를 주입해 실제 루프백 HTTP로 검증한다. 실제 외부 SDK 인증 성공을 의미하지 않는다.

`check.cjs`는 payload hash, Node major=24, better-sqlite3=13.0.3 및 메모리 SQLite 실행만 검사한다. 외부 manifest 인증, 전체 npm 설치 무결성, SDK 권한, 서버 시작, POSIX 권한 또는 배포 OS 적합성 검사는 아니다. 이번 실행은 **Windows x64 Node24.15.0**, 로컬 기존 node_modules에서 SQLite 네이티브 로드 성공이다. 템플릿 목표 **Node24.22.1/Linux** 검증은 **P0 NO-GO**로 남긴다. 별도 설치·다운로드·전역 runtime 변경 없음. firebase-admin14.5.0/google-auth-library11.1.0 로컬 버전 확인; 빌드 lock은 root lock의 integrity-pinned 전이 closure이고 .npmrc는 omit=optional/ignore-scripts=true다. npm ci나 lifecycle script는 실행하지 않았다.

## 승인 후 따라야 할 단일 순서

추가 P1: costPricing.ts의 표준요금 snapshot 적용 종료는 **2026-10-12**다. 현재 날짜 작업은 `rate_date_unverified`/unpriced가 되므로 비용 추정을 현재 실청구/완전한 비용 감시로 해석할 수 없다. 최신 요금·예산 차단·비용 관측 근거는 별도 승인된 확인 후 갱신해야 하며 이번 오프라인 감사에서 요금을 추정·수정하지 않는다.

아래는 이번 실행 명령이 아닌 후속 계획이다. 담당자는 단계별 증거를 남기고 다음 단계로 넘어가야 한다.

| 순서/우선순위 | 현재 증거·상태 | 다음 확인 및 시행 조건 / 담당 |
| --- | --- | --- |
| 1 / P0 현장 기준 고정 | NOT-EXECUTED. 위 과거 기록만 존재 | 별도 읽기 승인 후 운영 담당: 실제 Render 커밋·Node·readiness·로그·DB schema/generation·디스크 여유, Play Alpha 상태. 값이나 고객 식별자 대신 검증 요약만 기록 |
| 2 / P0 앱/정책 정합성 | 프로토콜 로컬 PASS, 개인정보 문구 차이 NO-GO | 제품/법률 담당: 86/87 설치판과 새 서버 조합, 16~18세 보호자 안내·유료 구매 제한, 약관/시행일/동의·가격/무료3회/차감 설명 승인. 새 앱 필요 시 별도 지시; 기존87 덮어쓰기 금지 |
| 3 / P0 복구 준비 | 합성 TASK-004 PASS, 운영 NO-GO | 운영/보안 담당: 독립 백업·동일 키 복구·외부 세대/삭제/결제 watermark·모든 writer 배출 증거. credit/subscription/deletion v1→v2, AI v1/v2→v3 전방 migration 검증. 단독 파일 과거 복원/구형 바이너리 금지 |
| 4 / P0 배포 환경 검증 | JS/로컬 SQLite PASS, Linux24.22.1 미검증 | 별도 승인된 격리 배포 환경에서 동일 immutable artifact·native dependency·ACL·credential 분리·시작/종료 검증. 미승인 설치/배포 금지 |
| 5 / P0 Play 연동 | 합성 OIDC/Publisher/RTDN PASS, 현장 NOT-EXECUTED | 결제 담당 별도 승인: 세 상품 buy/KRW/수량1, subscription sales off, 실제 binding·PurchaseV2·OIDC audience/email·재전송·Voided Purchase 확인. 이벤트 유실/장기 중단 조사 경로 마련 |
| 6 / P0 실기기 Alpha | NOT-EXECUTED | 별도 설치/구매/유료 AI/환불 승인 후 라이선스 테스터 Flip5(SM-F731N): 성공/지연/앱 종료→지급/중복 콜백/다른 계정/consume 장애/취소/환불/ASR+최종/recovery/재시작 확인. 개인 노트·녹음 보호, 삭제·재설치 자동화 금지 |
| 7 / P0 권리 대응 | 삭제 요청 접수만 가능. 실제 유료 삭제 NO-GO | 개인정보/법률/지원 담당: 아래 대체 접수·검토 절차, 최소 보존·미사용 잔액·미종결 거래·외부 증거/배타 잠금 adapter 승인 및 구현·검증. 미완료를 삭제 완료로 답변하지 않음 |
| 8 / P0 장애 대응 | TASK-002/003/004 절차 로컬 검증 | 운영 담당: 승인된 판매/신규 AI dispatch 차단 → 진행 작업 배출 → 원장/키/구매·삭제 기록 보존 → forward-fix 또는 독립 검증 복원 → ChatGPT/운영자 승인 후 재개. 매출 이후 과거 DB로 되돌려 거래 제거 금지 |
| 9 / P1 관측·지원 | 로그 코드/정산 CLI 소스 존재, 운영 경로 미확정 | 운영 담당: settlement_pending/retry/보류·만료·큐 적체 경보·소유자·대응 기한, CLI 실행 위치와 접근통제·감사 확정. 민감 원문 로그 금지 |
| 10 / P0 최종 결정 | **PRODUCTION_GO=false** | 위 현장 증거가 모두 충족된 뒤 ChatGPT/운영자가 별도 GO 결정. Codex의 테스트 통과나 자동 승인으로 판매·공개·삭제 승인 불가 |

## 삭제 처리 대안 — 아직 승인/시행하지 않은 제안

기존 앱 요청/공개 account-deletion 안내와 `src/config/support.ts`의 지원 이메일을 접수 창구로 유지하고, 지원 담당자가 본인/정당한 대리인 확인·접수 번호·처리 예정 안내를 제공하는 정책을 승인받는다. 비밀번호·인증번호·녹음·백업 원문을 이메일로 요구하지 않는다. 미사용 횟수/미종결 거래를 확인해 승인된 환불·보존 검토로 연결하고, 필요한 최소 거래 증빙과 외부 삭제 범위가 확보될 때까지 실제 삭제 실행을 보류한다. 담당자/응답·처리 기한/이의제기·에스컬레이션/법정 근거는 운영·법률 담당이 출시 전에 확정해야 한다. 새 이메일 전송·권한 부여·자동 삭제를 이번에 하지 않았다. 연락처가 존재하는 것만으로 권리 대응이 준비됐다고 판단하지 않는다.
