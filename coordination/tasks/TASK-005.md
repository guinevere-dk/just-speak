# TASK-005 — 매일 오픽 출시후보 통합 사전검증 및 운영 전환 GO/NO-GO

- 작성자: ChatGPT
- 작성일: 2026-10-30 (Asia/Seoul)
- 상태: **PASS (오프라인 출시후보 검증만)**
- **Codex 권장 모델: GPT-6 Astra / High** — 이미 구현된 경로의 정확한 패키징/검증과 출시 차단 조건 판별. 복잡한 결제·개인정보 설계 변경이 필요하면 그 작업은 중단하고 Ultra 검토 대상으로 보고.
- 모델 필수 여부: 권장(실사용 모델·추론 수준 추정 금지).
- 저장소: `guinevere-dk/just-speak`
- 브랜치: `codex/isolated-learning-transfer`
- 선행 완료: TASK-001/002/003/004 **로컬·합성 범위 PASS**, 실결제/운영 안전성 승인 아님.
- 기준 검토: TASK-004 PASS 기록 커밋 `b770defbdb1c3742fe2711999a0fc919142de868` (이후 CURRENT 갱신 커밋은 정상).

## 왜 이 작업이 다음인가
지금까지 네 작업은 GitHub 소스와 합성 SQLite의 안전성을 검증했다. 하지만 **그 구현이 실제 배포 산출물에 포함되는지, Alpha 앱과 운영 서버의 버전이 맞는지, 실결제 직전 무엇을 입증해야 하는지**는 다른 문제다. 테스트 2,884개를 모두 통과했다고 해도 곧바로 판매/공개 승인을 내리지 않는다.

과거 GitHub 기록 기준: Android 앱 1.1.8(87)은 2026-10-26 Alpha 검토 전송 상태였으며 당시 테스터 제공은 미확인. 서버 최종 별도 운영 기록은 2026-10-27의 과거 소스/Node 24.22.1 재배포이다. **이 기록은 현재 시점의 실제 Play/Render 상태를 증명하지 않는다.** 현재 상태에 대한 온라인 읽기가 없는 한 과거 관찰로 명시한다. TASK-001/002/003의 새 구매·정산·삭제 코드는 이 브랜치에 있으나 실제 운영 서버 반영은 아직 하지 않았다.

## 목표
1. 최신 브랜치 소스에서 **실제로 생성되는 계정 검증 서버 패키지의 코드, 구성, 런타임 종속성, 시작 경계**를 오프라인으로 확인한다.
2. 1.1.8(87) 기존 Alpha 앱·현재 소스·서버 아티팩트 사이의 **버전/프로토콜/카탈로그·결제/AI/API 호환성**을 표로 검증한다.
3. 기능별 안전한 Alpha 검증 순서와 출시 차단 조건을 증거 링크와 테스트로 명시한다. 결제·RTDN·AI·계정 삭제의 실제 외부 통합 미검증을 자동 PASS로 위장하지 않는다.
4. 운영 설정·배포·키·Play 계정을 **변경하지 않고**, 출시후보의 로컬 readiness와 실제 운영 GO/NO-GO를 구분해 보고한다.

## 필수 감사와 구현 범위
A. **상태/버전 고정**
- 작업 시작 시 `AGENTS.md`, `coordination/PROTOCOL.md`, `npm run workspace:check`, git head/branch/status를 확인하고 변경 대상 외 파일을 덮지 않는다.
- `docs/WORKSPACE.md`, `docs/releases/1.1.8-87.json`, `docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md`, `coordination/reports/TASK-001~004-RESULT.md`, 각 운영 절차를 읽어 소스 커밋·앱 코드·서버 artifact·Play Alpha·판매 가격/상품 ID의 **확인된 사실 vs 과거 기록 vs 미확인 현장 사항**을 구분한다.
- 현재 코드의 앱 버전 1.1.8(87), 패키지 `com.justspeak.app`, 5/15/30회권 2,900/6,900/11,900원·구매 옵션 `buy`, 무료 월3회 및 구독 비활성 정책을 변경하지 않는다. 새 Android `versionCode`/AAB 생성이나 Play 게시도 이번에는 하지 않는다.

B. **오프라인 계정 검증 서버 아티팩트**
- `node scripts/buildBetaGateway.cjs --profile account-verification`로 현재 소스의 내용 주소 기반 결과를 만든다(이미 같은 파일이 있으면 검증만). `scripts/buildBetaGateway.cjs`, `deploy/account-verification/`, `runAccountVerification.ts`, `accountVerificationRuntime.ts`, `accountVerificationServer.ts` 및 package-lock/npm 보안 정책을 감사한다. 네트워크 설치·운영 서버 호출 금지.
- 산출물 `artifact.json`의 sourceRevision, 파일별 SHA256, 진입 경로·이름·실제 전이 의존성이 현재 소스와 일치하는지 확인한다. TASK-001 `CreditPackLifecycleProcessor`, TASK-002 `AccountAiSettlement`+정산/TTL, TASK-003 유료 삭제 executor(기본 비활성), 구매 tombstone/migration, 현행 개인정보 안내, 모델/요금 정책이 **빌드 결과의 실제 JS/정적 파일**에 존재하는지 확인한다. 작업 파일이 Git에 있다는 이유만으로 배포본 포함이라고 주장하지 않는다.
- `better-sqlite3` 네이티브 Node 24 런타임 적합성 및 `node check.cjs`의 검사 경계를 살핀다. 네트워크 없이 설치된/격리된 로컬 의존성에서만 실제 검사 가능하면 실행하며, 미설치·OS 불일치·비밀키가 필요하면 **미검증으로 기록**하고 기존 사용자 컴퓨터/전역 runtime을 바꾸지 않는다. `npm ci`, EAS/Cloud Build, 운영 credentials 설치·다운로드 금지.
- 반영되지 않은 운영자 CLI `scripts/reconcileAccountAi.ts`, TASK-003 실제 외부 증빙 adapter, TASK-004 운영 복구 adapter는 **현재 운영 아티팩트에 포함·연결됐다고 추정하지 않는다**. 실행 위치·의존성과 출시 게이트를 정확하게 적되, 보안 검토 없이 삭제/복원 관리자 HTTP 엔드포인트나 자동 destructive 명령을 만들어 넣지 않는다.

C. **합성 모드의 서비스 계약 스모크**
- 발행된 JS artifact 또는 동일 emit을 실제로 load하는 테스트로 (1) 비인가/설정 누락 시 no listener 또는 fail-closed, (2) Play RTDN OIDC 및 구매 조회→기등록 계정 1회 지급→consume 재시도, (3) ASR+최종 생성 예약/정산/recovery/재시작, (4) 무권한 계정 삭제는 요청만 접수하고 실제 삭제 실행기 자동 등록 안 됨, (5) 환불 tombstone·계정 간 구매 이동 차단, (6) legacy v1/v2 DB 생성→최신 스키마 forward migration 및 구버전 rollback NO-GO가 유지되는지 입증한다. 외부 Google/Firebase/OpenAI 요청은 **모두 합성 mock**으로 막고, 오프라인 fixture의 구매 토큰만 사용한다. 실 서버 origin/실계정 사용 금지.
- 실제 서버 산출물을 직접 실행하는 것이 보안상 부적절하면 반드시 이유를 밝히고 생성 파일의 정적 참조 + 독립 TypeScript 합성 검증 두 근거를 구분하라.
- 앱: 기존 AI 코칭·서버 정보/횟수권·복구 UI의 요청/응답 타입과 실제 서버 artifact API를 비교한다. 기존 Alpha 87 파일을 수정하거나 사용자의 Flip5/개인 Fold 기기 데이터를 건드리지 않는다. 서로 맞지 않는 프로토콜·문구·가격·모델 정보를 P0 이슈로 남긴다.

D. **실제 운영/Play 전환을 위한 승인 게이트**
다음 항목을 **한 개의 실행 가능한 순서**로 정리하고 각 항목에 PASS(현재 증거)/NO-GO(부족)/NOT-EXECUTED(별도 승인 필요)를 명시한다.
1. Render의 실제 배포 커밋·런타임 Node 버전·readiness/로그·DB 세대/메타데이터·디스크 여유 및 기존 백업의 **읽기 전용 현장 확인** — 이번 TASK에서는 접속하지 않음.
2. 구형 앱·기존 Alpha(86/87)와 서버의 기능/정책 호환성. Play 최신 Alpha 검토/테스터 제공 여부는 **미확인 상태**로 유지.
3. 독립 백업 및 복구·키/위임 자격·회복 검증, v1→v2/v3 schema forward-only와 한 파일만 과거 복원 금지.
4. Play 실제 3종 상품의 `buy`·KRW 가격·정상 계정 연결·PurchaseV2·RTDN OIDC push/재전송·Voided Purchase 및 판매/결제 구독 해제 검증.
5. Flip5(SM-F731N) **라이선스 테스터** 기준 결제 성공/지연 결제/앱 종료→서버 지급/두 번 콜백·다른 계정/소모 실패·취소/환불/정산·AI ASR+최종 생성·처리 중 영수증 복구. 이 항목은 실제 앱 설치/구매/유료 AI/환불이 필요할 수 있으므로 **실행하지 않고 향후 별도 명시 승인 대상**으로 표시. 개인 로컬 노트/녹음과 삭제·재설치는 보호한다.
6. 사용자 약관·가격·무료 월 3회·횟수 차감·삭제 요청/법정 보존, 16~18세 보호자 안내, 출시 전 고객지원/실제 운영자 조치 경로 검증.
7. 시스템 장애 시 판매/신규 AI dispatch 차단 → 원장/키/구매 기록 보존 → forward-fix 또는 검증된 별도 복원(구형 바이너리 강제 롤백 금지) 절차.
8. 외부 증빙 미연결인 유료 계정 삭제의 **운영 불가능 상태를 정직하게 표기**하고, 실제 소비자 탈퇴·권리 대응에 필요한 승인된 대체 처리 정책/연락 경로를 출시에 앞서 제안. 실제 삭제 시행으로 표시하지 않음.

E. **출시 판단의 강제 조건**
- `TASK-005` 자체는 Local/Offline PASS 판정을 받을 수 있지만 그때에도 `PRODUCTION_GO=false` 또는 동등한 **NO-GO/미검증 상태**를 유지한다. GO는 실제 서버 스키마·독립 백업·실기기 Alpha 결제/AI/RTDN·법률/삭제 처리·최신 Play 상태 등 별도 현장 증거가 통과했을 때만 ChatGPT/운영자가 명시적으로 판정한다.
- 오래된 STATUS/WORKSPACE 문구를 실제 운영값으로 기계적으로 재복사하지 않는다. 서로 다른 날짜/서버/앱의 이력은 남겨야 한다. 증거가 불충분하면 blocker를 우선순위 P0/P1로 분류하고 구체적 재현/확인 항목으로 적는다.
- 기존 코드를 임의로 대규모 변경하거나 결제/삭제/정산/원본 학습 모델을 재설계하지 말 것. packaging 결함이나 API drift가 확인되면 최소 테스트·수정만 하며, 보안·과금 정책 변경이 필요하면 `BLOCKED` + 별도 신규 지시 요청으로 멈춘다.

## 검증 및 완료 조건
- `npm run workspace:check`, `npx tsc --noEmit`, 오프라인 artifact build+manifest 무결성/JS 진입 확인, 관련 Jest·오프라인 서버/SQLite/계정/결제/AI/프라이버시 테스트를 실측. 가능하면 이전처럼 253파일 전체 분할 Jest, 결과 파일 중복 없이 재집계. Windows 3221226505 예외가 생기면 해당 파일 재실행과 실패 원인을 구분하고 거짓 PASS 금지.
- Android/Expo 의존성은 오프라인 확인 가능한 경계에서 `npx expo install --check`, `npx expo-doctor`의 기존 19/21 경고 및 이전 권장 patch를 **보고**하되, 온라인 진단·새 설치·업그레이드를 강제로 하지 않는다. Android 새 빌드/서명/업로드는 범위 밖.
- `coordination/reports/TASK-005-RELEASE-GATES.md`에 P0/P1 gate 매트릭스(증거 출처·확인 날짜·테스트·현재 상태·실제 시행 전 조건·담당/필요 승인)를 상세히 적고, `coordination/reports/TASK-005-RESULT.md`에 구현 파일·최종 SHA·아티팩트 ID·검증 명령/실행 기록·현재 `PRODUCTION_GO=false`·미완료·운영 전환 순서를 기록.
- GitHub에는 민감 키/토큰·실제 고객/테스터 식별자·녹음·운영 DB·실제 결제 영수증 원문을 올리지 말고, 승인되지 않은 외부 URL/Purchase ID를 구체적인 실행 대상이라고 기록하지 말 것.
- 수정 구현 커밋 후 결과보고 + `coordination/CURRENT.md`를 REVIEW로 별도 커밋. 정상 push와 원격 SHA 확인. Codex는 PASS 결정 금지.

## 절대 금지
실제 Render/Cloudflare/Play Console/Firebase/OpenAI/운영 DB·키·고객자료/디바이스 로그인·앱 설치/결제/환불·RTDN 전송·게시/트랙 변경, 승인되지 않은 유료 리소스/API, 신규 signed AAB, `git reset --hard`, `git clean`, force push, 기존 자료 삭제/덮어쓰기 금지. 단지 실행 권한이 있다는 이유로 외부 현장 작업을 시작하지 않는다. 여기서 '자동 승인'은 GitHub 로컬 지시서 작성·검증 승인일 뿐 외부 실제 과금/배포/개인정보 삭제 승인으로 확대하지 않는다.

## ChatGPT 검토
미검토. Codex의 실제 결과보고·코드 diff·오프라인 아티팩트 검증을 독립 검토한 뒤 PASS/REWORK를 기록한다.


## ChatGPT 최종 검토 — 2026-10-31

- **판정: PASS (로컬/오프라인 서버 출시후보·계약 테스트 검증에 한함)**. 실제 Render 운영 배포·Play 게시·실결제/유료 AI/계정 삭제·법적 승인·실서비스 GO 아님. `PRODUCTION_GO=false` 유지.
- 검토 구현 커밋: `fae7fe967bece0849418ce312405009ae098480f`; 결과보고 커밋: `ebfa18f459e6a2102a70a822084ee7d8682e7cde`.
- 생성 아티팩트: `be9617c67a6a6f9f91c4cca4b7c9f6253296190579930ccb6dbe9750eb28a10a` (`dist/account-verification/...`, Git 제외/배포 안 됨); `sourceRevision` 구현 SHA와 일치. 160개 payload 파일(artifact.json 포함), emitted JS 상대 require 275개 검증 보고.
- 소스 감사: `scripts/testReleaseArtifact.cjs`가 동일 빌드를 반복해 바이트/manifest 해시·원본 소스 hash·의존성/상대 참조를 대조하고, 8개 기존 합성 통합 테스트를 `tests/helpers/releaseArtifactResolver.cjs`로 실제 emitted JS에 연결한다. 서버 모듈이 없으면 원래 TypeScript로 자동 대체하지 않으며 실패한다. TASK-001 구매 RTDN/consume, TASK-002 AI 정산/TTL, TASK-003 삭제 executor 및 보존 코드의 패키징/합성 런타임 경로를 확인. 삭제 executor는 실제 자동 실행기에 등록되지 않음; 운영 정산 CLI도 패키지 밖.
- 증거 교차계산: `coordination/reports/TASK-005-ARTIFACT.json`의 8 suites **182 PASS/0 FAIL** 및 Windows x64 Node **24.15.0** check; `TASK-005-TESTS.json` 고유 **253 파일, 2,884 PASS/0 FAIL/2 온라인 SKIP**을 확인. 182는 기존 검사 재실행이므로 2,884에 더하지 않음. TypeScript/workspace/Expo offline check는 Codex 실행 보고에 근거하며 ChatGPT가 로컬에서 재실행한 것은 아님.
- **P0 출시 차단**: Alpha 86/87 번들 안내와 최신 `privacyPolicy.ts`·`accountDeletion.ts` 문구 불일치(자동결제 없는 횟수권, 미사용 잔액, 연령/보호자 결제 제한, 삭제 접수와 완료 구분), 2026-10-19 시행일 상수 및 적법 고지 검토 필요. Play/Render **현재 상태**는 미조회이며 10/26~27의 옛 기록을 현재 승인으로 치지 않음. 목표 Linux/Node24.22.1·native sqlite/credentials/PubSub/Publisher/AI/실기기·독립 백업/삭제 운영 워크플로 미검증.
- **P1**: AI 단가/costPricing snapshot이 2026-10-12 만료; 최신 가격 검증 전 실청구 비용 감시로 해석 금지. 관리자 CLI 실행 경로·보류 정산 및 경보 운영 미확정.
- 다음 TASK-006: **정책/결제 문구 차이 해결과 Android Alpha 차기 내부 후보 검증**. 브랜치 오프라인 QA/로컬 아티팩트까지만. 실제 Play/Render/Firebase 배포, 실결제/유료 AI/개인 파일/고객 삭제는 별도 명시적 승인 필요.
