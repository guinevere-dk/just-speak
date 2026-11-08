# RELEASE-004-PUBLIC-OPS-GATE-07 — REVIEW / PRODUCTION_NO_GO

2026-11-08 KST. 사용자 직접 지시 1–7항을 실행했다. 원격 협업 기준은 `27849da83ab36f38213b7cc26b2ec34058d08821`(QA06 PASS, 새 READY 파일 없음)이었으며, 새 작업을 임의 발행한 것이 아니라 이번 채팅 지시를 근거로 수행했다. 요청 모델 GPT-6 Astra / xhigh; 별도 모델 전환·하위 에이전트 사용 없음.

**결론: 공개 출시 BLOCKED.** 기능을 일괄 개방해서는 안 된다. 가장 우선인 P0는 **운영 AI 호출 경로 전체에 검증된 금액 상한이 적용되어 있지 않음**이다. 별도 서버 후보에 실제 연결된 일·월 예산/동시 요청/중단 장치를 구현하고 합성 검증했지만 운영 배포, 공식 청구액 상한, 두 서비스 공통 통제 및 복구 검증을 대신하지 않는다. 앱 APK 빌드 문제는 재추적하지 않았다.

## 구현과 증거

- 후보 브랜치: `codex/public-ops-gate-07`.
- 구현 및 원격 확인 SHA: **`16fe37c423b44660510275ff342153cff76240be`**. [코드 diff](https://github.com/guinevere-dk/just-speak/commit/16fe37c423b44660510275ff342153cff76240be).
- 부모: 동결 서버 후보 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`; 제품 원본/운영 브랜치로 병합하지 않았다.
- [검증 JSON](RELEASE-004-PUBLIC-OPS-GATE-07-VALIDATION.json): 13 suites, **196 PASS / 0 FAIL / 0 SKIP**, TypeScript 685파일/진단0, 코드별 실제 파일 SHA256.
- [Render 관측 JSON](RELEASE-004-PUBLIC-OPS-GATE-07-RENDER.json): 서비스별 실제 live SHA와 24시간 숫자 지표. 사용자 내용/원시 로그/환경 비밀값 없음.
- [비용·48개 시나리오](RELEASE-004-PUBLIC-OPS-GATE-07-COSTS.md), [재계산 JSON](RELEASE-004-PUBLIC-OPS-GATE-07-COSTS.json).
- [모바일 관제 및 중단·복구 계약](RELEASE-004-PUBLIC-OPS-GATE-07-OPERATIONS.md).

## 1. 현재 운영과 소스의 대조

관측은 이번 세션의 전용 Play/Firebase 페이지와 사용자가 확인한 Render 워크스페이스의 MCP 조회다. 과거 기록만으로 현재 상태를 대체하지 않았다.

| 항목 | 실제 관측 | 근거·한계 |
|---|---|---|
| Play 비공개 Alpha | **1.1.8(87), 활성, 선택한 테스터에게 제공, 국가/지역 1개**. 게시일 화면 10월26일08:39 | [Alpha 전용 페이지](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/tracks/4699491195921726534). 테스터 명단 미열람 |
| Play 기타 | 내부84, 게시되지 않은 변경사항 없음. 87 DEX 최적화/난독화1% 경고, 화면 기한 2027년2월 | 이번에는 Production 게시·정책 수정 없음. DEX 경고를 당장 차단되는 P0라고 과장하지 않음 |
| 앱 소스 신원 | 87 기록의 소스 `5a22872d21263f33bdcb90e1b5164101fa03e68b`; 최소88 `0e632c59d775e072936044d5dce247ae74fb8cc2` | [기존87 메타데이터](../../docs/releases/1.1.8-87.json). 이번 AAB/APK 재검증·설치 없음; 현재 Play 바이너리와 코드 전체의 새 재현 빌드 주장 없음 |
| Render 계정 서비스 | live `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, deploy `dep-dbfu8uh42hec73d11e2g` | [계정 서비스](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg). 산출물의 제품 소스는 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`; RELEASE-003 후보 미배포 |
| Render 구 gateway | live `2c7e5c970cdf95a587178ed988dee1d6b2ada609`, deploy `dep-db6bvdajnfac73d753o0` | [구 gateway](https://dashboard.render.com/web/srv-dapr62s9v7es739l8ejg). 별도 AI 호출 경로 여부/현재 키 공유 UNKNOWN |
| 두 Render 설정 | Singapore, 각각 1 instance, 0.5 CPU/512MB, 각각 1GB persistent disk, autoDeploy off, maintenance false, readiness 경로 | disk 1GB는 할당량이며 실제 DB bytes 아님. API의 IP allowlist 표시만으로 WAF/인증 보장하지 않음 |
| 두 readiness | 각각 GET200, `{"status":"ready"}` | 무과금 읽기 전용 경로만 호출. 실제 AI/구매/DB 전체 무결성 검증 아님 |
| Firebase | 프로젝트 `verory`, Android `com.justspeak.app`, **Blaze**, Authentication with Identity Platform | [프로젝트 일반](https://console.firebase.google.com/project/verory/settings/general/android:com.justspeak.app). 클라이언트 설정 다운로드·서비스계정/키 열람 없음 |
| Firebase 로그인 | Google 및 이메일/비밀번호 활성, SMS MFA 비활성 | [로그인 제공자](https://console.firebase.google.com/project/verory/authentication/providers). 사용자 목록 미열람 |
| Firebase 사용량 | 화면 현재 결제기간11/1–12/1(GMT-8), MAU4/50K, DAU 최대4, SMS 데이터 없음 | [사용량](https://console.firebase.google.com/project/verory/authentication/usage/current-billing). 앱 무료/유료 활성 사용자 수와 같은 지표가 아님; SMS0이라고 단정하지 않음 |
| 실제 Render 환경값 | **UNKNOWN**: billing model, test profile, AI enable/expiry, adaptive flag, 숫자 safety limits, result TTL, operations/costs-key 설정 | MCP가 환경변수 읽기를 제공하지 않음. 지정 env 페이지는 로그인으로 이동하여 인증·설정 조작 없이 종료. 소스 기본값을 실제 값으로 보고하지 않음 |
| 기타 운영 설정 | Firebase App Check 강제, OAuth 세부 client 일치, 인증 폐기 권한, 프로젝트 예산·알림, 공식 청구서·수신자 **UNKNOWN** | 일반 설정의 일치만으로 권한/실행 성공을 추정하지 않음 |

Render 24시간 창은 **2026-11-07 04:00Z–11-08 04:00Z**, resolution3600초다. 계정 서비스의 반환된 HTTP200 표본합7, 구 gateway2, 404 표본합0, 5xx 시계열 미반환. 메모리 관측 최대 각각96,808,960/59,219,970bytes, CPU 최대0.00041269418/0.00028494667 CPU 단위. 이는 시간 단위 집계 표본이며 순간 peak 아님. p95 latency 데이터 없음. bandwidth 반환값 합0.442507743/0.00261497503(`mb` 공급자 단위)이나 누락 구간·단위 해석 때문에 청구 GB로 환산하지 않았다. 매우 낮은 표본량, 완전한 24시간 오류율·부하시험·SLO는 **UNKNOWN**.

## 2. 열어야 할 기능과 유지할 제한

| 영역 | 코드상 제한/동작 | 공개 출시 처리 |
|---|---|---|
| 테스터 자격 | Play Alpha의 지정 테스터; 서버 one-workflow/internal-free에서는 identity/install allowlist, closed-beta에서는 Play licensed | Play 공개 전환은 별도 승인. public admission profile을 검토하되 인증·앱 신원·licensed 판정까지 일괄 제거하지 않음 |
| 시험 기간/고정 총량 | one-workflow 1시간/전역2 attempts, internal-free 7일/6, closed-beta48. 실제 선택값 UNKNOWN | 시험용 인원/기간·48상한은 승인된 공개 예산/용량 정책으로 교체 대상. 지금 해제하지 않음 |
| adaptive 총량 | 무료 pool48 attempts/day, 유료 계정당132/day, stage6/66, 계정12req/min | `adaptiveAiLimits.ts`. **금액 cap 아님**. 48회가 ASR+생성이면 최대24코칭/일 수준이라 1천 무료사용자 전원 월3회 수요도 감당 못 함 |
| 계정·앱 기능 | 87의 accountVerification/AI/billing은 native canary/transfer flags와 연결. 계정 API 전용 origin | 빌드 flag·실제 설정 증거를 보존한 채 public profile 계약 필요. 이번 QA APK(계정/AI/결제 off)는 출시본의 기능 증거가 아님 |
| 질문노트/녹음/읽기10회·다시말하기 | 로컬 학습 기능, AI 유료횟수와 별도 | 무료 유지. 이번 실제 녹음·기기 E2E는 NOT_RUN; 기존 QA 증거를 전체 기능 READY로 확대하지 않음 |
| AI 새 답변 코칭 | ASR gpt-transcribe + 생성 gpt-5.6-terra, 서버 결과 저장 후 이용권 확정 | 인증·참여/연령·금액/용량 guard를 유지하며 공개할 핵심 기능. 현재 live P0 해결 전 BLOCKED |
| practice_analysis | account composition이 명시적으로 거절; 일반 Luna 기반 모듈은 존재 | 무심코 개방 금지. 별도 상품 범위/비용/원장 계약 없으므로 비활성 유지 |
| 구매/구독 | 구독 total33 원장과 **별도 credit-packs**(5/15/30회, 2,900/6,900/11,900원) 공존 | 운영 모드·Play 활성 상품 대조 전 “유료 월33회 제공 중”이라고 표기 금지. 상품/고지 통일이 P0 |
| 보안 제한 | Firebase 검증, session/account binding, Play Integrity, server Publisher verification/RTDN 인증, UNIQUE job/result, 12req/min·계정1동시·전역2–3동시 계약, body/timeout 제한 | 모두 유지/검증. 서비스 종료 때 provider pending 작업을 지워서 한도를 되살리지 않음 |
| test purchase 허용 | 운영 기반 verification config가 `VERORY_PLAY_ALLOW_TEST_PURCHASES=1` 및 테스트 profile을 요구하고 runtime이 allowTestPurchases:true 사용 | 공개 전용 config에서 테스트 구매 정책을 분리해야 함. 단순 env0 변경은 현재 validator를 실패시키므로 우회 금지 |

위 코드 근거는 고정 live 제품 소스6065f6f 및 후보의 `accountVerificationConfig.ts`, `accountGatewayComposition.ts`, `adaptiveAiLimits.ts`, `accountVerificationRuntime.ts`, 앱87 `accountVerificationClient.ts`다. 운영 env를 읽었다는 뜻이 아니다.

## 3. 무료3 / 유료33 및 악용 검증

서버 `SqliteAllowanceLedger`의 **구독 경로 합성 검증**은 통과했다. 무료는 UTC 가입 기념시각 기준 월간 주기이며 달력 1일 일괄 리셋이 아니다. 1/31→2/28→3/31 clamp, 재로그인/동일기간 재호출의 중복 지급 방지, 총33에 이미 사용한 무료분 포함(3+33 아님), 갱신 식별자 중복·동시 SQLite 연결·중복 완료, 만료/hold/paused/revoked/unknown 및 30초 넘은 구매검증 거부를 구분한다. 환불/철회는 이전 예약의 성공확정과 재지급을 차단한다. 별도 credit-pack 회귀에서 사용 후 환불 debt, RTDN 복구, 영구 구매분과 월 무료분의 분리를 검증했다.

**재가입 P0:** 새 verified account ID에 새 무료3이 생성되는 것을 실제 원장 합성 시험으로 재현했다. 이것은 공격자가 임의 accountId를 HTTP로 보내면 통과한다는 뜻은 아니다. 계정 저장소의 issuer+subject 삭제 fence는24시간이며, 새 Firebase UID/다른 계정으로 같은 사람을 식별하는 정책은 없다. 설치 신원·일일 풀은 완화책일 뿐 월간 사람별 무료 제한의 증명이 아니다. 개인 식별자료를 임의 수집하거나 보존기간을 늘리지 않았다. 최소 후속은 **가입/삭제 시 월간 무료 권리 앵커를 보존할 적법한 가명 주체·보존기간과 신규 UID 우회 정책을 확정하고 계정 생성 경로에 연결**하는 것이다. 정책 전에는 무료 공통 예산을 작게 유지하고 공개 규모 확대를 차단한다.

## 4. 실제 구현한 비용 방어

`publicAiGate.ts`는 `public-ai-gate.sqlite`(별도 application_id/schema1)에 일/월 예약액, pending 호출, 영속 중단 이유·revision을 저장한다. 기존 `accountAiBudget.reserve`의 **provider 전송 직전** 경계와 terminal telemetry에 연결했다. `accountVerificationRuntime`은 명시적인 `VERORY_PUBLIC_AI_GATE_JSON`이 있을 때 연결하며, 잘못된 JSON·통화 불일치는 초기화 전에 거부한다. 기존 closed-test 구성은 유지하며 **설정 생략이 공개 출시 승인이 되는 것은 아니다**.

- 동일 DB를 사용하는 모든 계정/worker가 IMMEDIATE transaction으로 전역 일/월 상한과 pending 동시성 제한을 공유한다. 단위는 승인된 보수적 liability의 정수 micros.
- 새/빈 DB는 **initial_hold**. 명시적 현재 revision/approvalId로만 resume 가능; pending이 있으면 거부한다. 정책 hash 변경·시계 역행/만료로 사용액을 초기화할 수 없다.
- 예산 초과, 연속 실패, 결과 불명확은 durable pause; 80% 비용/동시성 경보는 숫자 aggregate로 반환한다. 알림 전송은 `not_sent`.
- admitted 비용은 실패·환불·계정 삭제·기간 내 재시도에도 반환하지 않는다. 중복 ref는 재전송/재차 예약하지 않는다. 불명확 호출은 TTL로 slot을 되살리지 않는다.
- 긴급 halt 이후 신규 호출은 중단하지만 이미 승인된 in-flight 작업은 완료·원장 정산할 수 있다. 사용자 DB/노트 삭제, 결제 환불/추가 과금은 수행하지 않는다.
- 새 gate와 기존 예산 DB 사이 crash/거부는 **보수적 과예약**을 남길 수 있다. 보상 재호출로 복구하지 않는다. HTTP 테스트에서 정지 시 provider0회, 고객 잔액 그대로,503을 확인했다.

**남은 기술 경계:** 이 gate는 opt-in 후보이고 live 미배포다. 별도 구 gateway/다른 API-key 사용자는 같은 SQLite를 공유하지 않는다. 현재 압축 음성 bytes/client duration만으로 ASR 최장 과금 길이를 증명하지 못하며, 실제 모델·모든 토큰종류의 envelope 가격 승인도 필요하다. 임의 USD값은 운영 설정에 넣지 않았다. 두 서비스의 유료 egress를 단일 권한 있는 예산으로 모으거나 구 경로를 확실히 차단해야 한다. 새 DB를 포함한 독립 최신 watermark/백업·복원, 장기 정책갱신 adapter, crash 후 미확정 호출 수동 대사 adapter는 미완료다. 기존 snapshot으로 gate를 되돌리는 운영 복구를 승인하지 않는다. 이것을 공급자 청구액의 절대 하드캡이라고 주장하지 않는다.

## 5. 출시 관문

READY는 해당 좁은 증거만 뜻하며 ChatGPT의 최종 PASS를 대신하지 않는다.

| 기능/관문 | 상태 | 남은 조건 |
|---|---|---|
| 현재 Alpha 제공 신원 | READY | 87 제공 확인 범위만 |
| Render 현재 배포·readiness | READY | 2개 live/GET200 한정, 부하·복구 보증 아님 |
| Firebase 프로젝트/앱·로그인 제공자 | READY | 실제 로그인/권한·App Check는 별도 UNKNOWN |
| 공개 사용자·기능 개방 | BLOCKED | public profile/규모 상한과 상품 계약 미확정 |
| 무료3/유료33 원장 규칙 | READY(합성) / UNKNOWN(실제 모드) | 운영 billing mode/Play 상품·실구매 미확인 |
| 재가입 무료권 방어 | BLOCKED | 새 UID/계정 반복 지급 및24h fence의 한계 |
| 전역 금액 cap·동시성·중단 | READY(후보 합성) / BLOCKED(운영) | 전체 provider 경로 연결·음성 상한·승인 예산·배포/복구 검증 |
| RTDN PURCHASED·AI 미정산 종료 | BLOCKED | RELEASE-002/003 후보가 현재 live SHA에 없음 |
| 계정 삭제·거래 보존·독립 복구 | BLOCKED | 실제 운영 adapter/fence/보존/독립 복원 증거 미완료; Track B HOLD |
| 공식 청구액/ASR·생성·분석 실측 | UNKNOWN | 운영 숫자 telemetry 및 provider Costs/invoice 대사 필요 |
| 관리자 모바일 접근통제 | READY(합성) | 기존 UI/route 권한 테스트, 운영 활성·세부 지표 UNKNOWN |
| 실제 경보 전달·트래픽 대응 | BLOCKED | local pause 합성 완료; 외부 수신자/승인된 알림 전달·대응훈련 미실행 |
| DB 실제 용량/복구 | UNKNOWN/BLOCKED | 1GB 할당만 확인; 운영 DB를 열지 않음. 별도 승인된 읽기 전용 크기 수집/복원훈련 |
| 대규모 처리 용량·실기기 핵심 E2E | UNKNOWN | 이번 작업에서 부하시험·기기 시험 없음 |
| 정식 AAB·출시 | BLOCKED | AAB_READY=false, PRODUCTION_NO_GO 유지 |

**단일 권고:** 87을 바로 공개하지 말고, 먼저 공개 과금모델(구독33 vs 횟수권)을 확정한 뒤 **현재 live 기반 P0 서버 후보＋PUBLIC-OPS gate를 하나의 검토된 운영 변경으로 준비**한다. 정확한 비밀 제외 env 증거, 서비스 공통 예산/음성 상한, RTDN·정산·삭제/복구와 담당자 경보까지 통과한 뒤 최소88 공개 후보를 검토한다. 여기서 다음 코드 TASK를 발행하거나 배포하지 않았다.

## 6. 검증·보존·실행 횟수

검증 명령: `node <WORKSPACE>/coordination/reports/RELEASE-003-VALIDATE.cjs <CANDIDATE> <WORKSPACE>/node_modules test <VALIDATION.tests.files에 수록된 13개 suite>` 및 동일 harness의 `typecheck`. 외부 fetch/net/TLS/DNS/UDP와 일반 child process를 막는 기존 합성 guard, 가짜 principal/Publisher/provider/SQLite만 사용했다. OS 수준 격리를 입증하는 시험은 아니다. 새 gate 동시성은 두 독립 SQLite connection 검증이며 별도 OS 프로세스 kill/전원 차단 시험으로 과장하지 않는다.

최종196개 고유 테스트 결과만 집계한다. 중간 실행은 (1) sandbox Jest temp rename EPERM으로0개 실행, (2) 신규 HTTP fixture enroll 누락으로47/48, (3) 정지 응답 기대429/실제503 불일치로185/186이었다. 초기화·assertion을 바로잡았으며 보안 guard를 완화하지 않았다. final13 suites196개 전부 통과. TypeScript685파일 진단0, `node --check` 및 `git diff --check` 통과. canonical `npm run workspace:check`는1.1.9/88·v82 ancestor true로 통과; 후보 worktree에서 같은 명령은 의도된 canonical-only 거부였다. 정책을 우회하거나 후보를 canonical인 것처럼 보고하지 않는다.

보존: 동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`, signing runner 원본 및 QA05/QA06 증거·키·APK를 변경하지 않았다. 신규 Gradle/APK/AAB/서명/CI/설치/Play 게시/Render 배포/실결제/유료 AI/운영 DB·키 직접 읽기 **각0회**. 공개 readiness GET2회, Play/Firebase/Render 메타데이터 읽기만 수행했다. readiness 내부의 기본 DB 상태 확인을 DB 파일 직접 조회나 전체 무결성 검증으로 혼동하지 않는다. 기존 signed AAB0/1, 별도 graph0/1, QA06 PASS 종료와 TASK-026/028·Track B HOLD 유지.

8개 후보 변경 파일 합59,200bytes(전체 후보 크기 아님). 새 managed worktree는 보호 원본 서버 후보에서 생성한 별도 Git checkout이며 packages/캐시는 새 설치·복사하지 않았다. 해당 TASK 생성 범위의 종료 metadata는 VALIDATION의 storage 절을 따른다. 공식 보고서/테스트 증거/후속 검토용 후보는 C등급 보존, 기존 파일 삭제0. 기존 회귀 테스트 자체가 만든 일회용 합성 temp 정리는 테스트 harness 범위이며 사용자·과거 자료 정리가 아니다. 전체 기존 디스크 전수 스캔/해시는 반복하지 않았다.

**제출 상태 REVIEW.** 후보 원격 SHA 확인 후 협업 CURRENT와 보고서를 일반 push한다. 자체 PASS 처리, 운영 단계 실행, 다음 TASK 자동 시작 없음.
