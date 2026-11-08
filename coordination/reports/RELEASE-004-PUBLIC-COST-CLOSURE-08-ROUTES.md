# PUBLIC-COST-CLOSURE-08 — 운영 호출 경로 및 상품 대조

2026-11-08 KST. Render 워크스페이스는 사용자가 앞서 승인한 읽기 전용 대상으로 재사용했다. 이번 조회는 서비스 메타데이터와 latest deploy 각 1건이다. 환경변수 본문, 서버 Shell, 키, 운영 DB, 사용자 로그를 읽지 않았다.

## 실제 배포와 실행 소스

| 서비스 | 현재 live SHA / 배포 | 시작 진입점 | 08 적용 여부 |
|---|---|---|---|
| [계정 서버](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg) | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` / `dep-dbfu8uh42hec73d11e2g` | `app/src/server/runAccountVerification.js`; 제품 소스 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044` | 미배포 |
| [기존 Gateway](https://dashboard.render.com/web/srv-dapr62s9v7es739l8ejg) | `2c7e5c970cdf95a587178ed988dee1d6b2ada609` / `dep-db6bvdajnfac73d753o0` | `app/src/server/runGateway.js` | 미배포, 운영 AI 차단을 주장하지 않음 |

두 서비스 모두 자동 배포 off, Singapore, 1 instance, 0.5 CPU/512MB, 각각 별도 1GB disk. 계정 서비스 브랜치는 `codex/account-verification-20261017`, Gateway는 `release/live-baseline-20261011`이다. 새 후보 브랜치 push는 이 배포 브랜치 변경이 아니다. 계정 서비스 buildCommand는 위 SHA를 고정한다.

`OPENAI_API_KEY` 존재/공유 여부·provider project·실제 live/mock·현재 test profile·PUBLIC flag·billing model·Play 활성 SKU/가격은 **UNKNOWN**. 서비스가 live라는 것은 유료 AI 활성화 증명이 아니다. 07의 로그인되지 않은 Render env 페이지를 이번에 확인된 설정으로 재사용하지 않는다.

## OpenAI 호출 전수 목록 — 두 서버의 실행 경로

| 경로 | 외부 호출 / 모델 | 기존 통제와 이번 후보 |
|---|---|---|
| 계정 `POST /api/v1/transcribe` → accountAiRoutes → gatewayServer account execute → Transcribe adapter | `POST https://api.openai.com/v1/audio/transcriptions`, `gpt-transcribe` | 현재 live는 계정/설치/이용권/attempt 통제. 08 PUBLIC은 서버 PCM 측정→기존 보수적 budget journal→단일 fenced authority 승인→일회용 dispatch permit |
| 계정 `POST /api/v1/generate-answer` → 같은 계정 실행 경로 → Terra adapter | `POST https://api.openai.com/v1/responses`, `gpt-5.6-terra`, 출력1200 | 08은 완성된 wire JSON의 전체 토큰 카운터 결과, 승인 단가, 동일 authority를 요구. counter 미연결 시 전송 불가 |
| 계정 `POST /api/v1/analyze-practice` | 일반 Luna adapter는 있으나 계정 composition에서 명시적으로 거부 | PUBLIC에서도 비활성. 새 유료 분석 기능 개방 없음 |
| Gateway 설치 토큰 기반 `POST /api/v1/transcribe` | `/audio/transcriptions`, `gpt-transcribe` | 별도 BetaStore attempt 한도였음. 08의 실제 `runGateway`는 live 모드를 키/DB/listener 준비 전에 `LEGACY_PAID_AI_DISABLED`로 거부 |
| Gateway 설치 토큰 기반 `POST /api/v1/generate-answer` | `/responses`, `gpt-5.6-terra` | 위와 같이 실행기 차단. PUBLIC generic server에서도 계정 경로에서 설치 전용 경로로 fallback 금지 |
| Gateway 설치 토큰 기반 `POST /api/v1/analyze-practice` | `/responses`, `gpt-5.6-luna` | 위와 같이 차단. 계정 모델로 몰래 대체하지 않음 |
| 계정 관리자 `GET /api/v1/account/operations/status`의 비용 조회 → OpenAiCosts | `GET https://api.openai.com/v1/organization/costs` | 모델 추론 요청이 아닌 청구 자료 읽기. 기존 권한/캐시 유지; 키 설정 UNKNOWN. 이번 실제 호출0 |

관리자 route 상수는 `src/config/adminMonitor.ts`, OpenAiCosts는 `src/server/admin/openAiCosts.ts`가 근거다. 별도 접근 확인은 `/api/v1/account/operations/access`다.

소스 전체의 보조 경로도 구분했다. `verificationGatewayServer.ts`는 loopback 검증 전용 서버이며 배포 source allowlist에서 제외된다. benchmark `stage1Runner.v1.ts`, `providerCapability.ts`의 models 조회, `scripts/blindFeedbackComparison08H.ts`는 운영 진입점 import closure 밖의 명시 실행 도구다. 이번 실행0. 이 도구를 운영 키와 별도로 실행해도 자동으로 공통 예산에 묶인다고 주장하지 않는다. 운영 이미지에 제외하고 키 접근을 분리해야 한다. PUBLIC 환경의 공용 provider 생성기는 meter/승인 callback이 빠지면 생성 자체를 거부한다.

근거: 고정 SHA의 `runGateway.ts`, `accountVerificationRuntime.ts`, `accountGatewayComposition.ts`, `gatewayServer.ts`, `serverOpenAiAdapters.ts`, `src/config/aiModels.ts`; 후보 `scripts/buildBetaGateway.cjs`의 진입점·dependency allowlist. 이번 compiled 배포 패키징 검사는 외부 자식 프로세스 가드로 막혔으므로 **실제 운영 이미지의 파일 목록을 새로 검증했다는 뜻은 아니다**.

## 단일 권한의 범위

```mermaid
flowchart LR
  Old[기존 Gateway live 실행기] --> Deny[후보에서 거부]
  Account[계정 인증 및 이용권] --> Meter[서버 음성 및 전체 요청 토큰 검사]
  Meter --> Journal[보수적 개별 요청 journal]
  Journal --> Authority[단일 예산 namespace]
  Authority <--> Witness[복원 범위 밖 최신 상태 및 직렬화]
  Authority --> Permit[일회용 전송 승인]
  Permit --> Provider[고정 OpenAI 모델]
```

namespace는 코드에 `verory-all-paid-ai-v1`로 고정했다. 별도 서비스 SQLite 두 개의 한도를 합산하여 전체 한도라고 부르지 않는다. 같은 DB 다중 연결은 같은 권한을 공유하고, 다른 DB·오래된 snapshot은 witness head와 다르면 전송 전에 거부한다. **Witness는 인터페이스와 합성 구현만 존재한다.** 복구된 DB와 함께 witness까지 되돌리는 것은 방어가 아니며 운영 설계에서 금지해야 한다.

현재 witness 계약은 동기식이며 callback을 정확히 한 번 실행하고 내구성 있는 head 저장을 완료한 뒤 반환해야 한다. async/Promise/no-op 대체를 명시 거부한다. 원격 HTTP 서비스를 그냥 이 인터페이스에 꽂을 수 없으며, 원격 저장을 선택한다면 예약→전송 경계를 async로 전파하고 ACK 손실/중단을 다시 검증해야 한다. 실제 강제 egress 통제나 운영 key 제거는 이번 작업에서 수행하지 않았다.

## 무료3 / 유료 총33 / 월12,900원과 충돌

기준 상품은 기존 `APPROVED_MONTHLY_SUBSCRIPTION`: `verory_monthly_33` / `monthly-33`, KRW12900, P1M, 무료3·유료총33이다. 원장 주기는 UTC 가입기념일이고 단순 매월1일 초기화가 아니다. 무료분을 이미 사용했다면 총33에 포함된다.

| 충돌 | 증거와 처리 |
|---|---|
| 운영 구독 vs 횟수권 | 현재 env/Play 상품은 UNKNOWN. 소스에는 5/15/30회 횟수권과 구독이 모두 있음. PUBLIC config는 subscription만 허용하고 횟수권 판매/마이그레이션 플래그를 거부 |
| 기존 구매 권리 | runtime은 `credit-packs.sqlite`가 존재하면 구독으로 전환하지 않고 `BILLING_MODEL_ROLLBACK_REVIEW_REQUIRED`로 정지. 파일 삭제·잔액 소멸·DB 전환 없음 |
| 테스트 구매 | CLOSED_TEST 계약은 기존 allowTestPurchases=true 보존. PUBLIC metadata는 env0을 요구하고 서버가 사용하는 Publisher/RTDN subscription policy도 false로 연결. 테스트 영수증으로 유료 권리를 지급하는 공개 정책 금지 |
| 판매 활성화 | PUBLIC config는 subscription sales를 명시적0으로 요구. 이번 작업은 무료/기존 권리의 안전성 후보이며 판매를 켜지 않음. 실제 판매 개방은 별도 상품 검토/승인 필요 |
| 실제 금액 | approvedProduct 상수 및 앱 offer 비교는 12,900원 계약을 표현하지만 서버 Publisher purchase 검증은 product/basePlan/state/binding 중심. 상수만으로 Play 실제 지역가격·주문 순정산 금액을 입증하지 못함. 후행 주문 대사 후보 및 실제 catalog 검토가 남음 |
| 동일인 신규 UID | 사람 식별을 추가하지 않음. 새 계정 INSERT 직전 공통 시간/일 신규가입 카운터, 모든 코칭 단계 공통 금액 cap. 기존 로그인은 신규 슬롯을 소비하지 않으며 계정 삭제가 슬롯/비용을 돌려주지 않음. 탈퇴 후 동일인 재식별 방어 완결은 아님 |

가격표, 실제 결제, 신규 데이터 수집, 판매 설정을 수정하지 않았다. 07 원장 및 08 관련 합성 결과는 RESULT/VALIDATION을 따른다.
