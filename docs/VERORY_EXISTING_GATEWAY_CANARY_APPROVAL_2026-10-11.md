# VERORY 기존 Gateway 제한 계정 테스트 — 구현 및 승인 자료

현재 **2/5 단계**입니다. 사용자가 승인한 기존 서버 우선 검토·로컬 구현을 완료하는 자료이며, 운영 배포·환경변수 변경·새 유료 staging 생성 승인이 아닙니다. 이전 staging 제안은 선택 가능한 대안입니다. 현재 LIVE와 Flip5 v30 설치를 변경하지 않았습니다.

## 선택지와 비용

| 방법 | 격리·검증 범위 | 비용·운영 영향 |
|---|---|---|
| 로컬 mock 후 기존 LIVE 제한 통합 (우선안) | 공식 SDK 검증 후 허용 계정 1~2개, 허용 설치 1~2개만 계정 API 이용. 기존 설치 proof는 SELECT로 읽고 계정 세션·서비스 동의·무료 원장은 별도 3개 DB에 저장 | 기존 용량 내에 들어오면 추가 서버 기본요금 없이 가능. CPU/RAM/디스크·초과 트래픽/빌드 요금은 아직 확인하지 않아 총 추가비용 0을 보장할 수 없음. 운영 프로세스·디스크를 공유하므로 배포/자원 경합 영향 있음 |
| 임시 별도 staging | 프로세스·설치 원장·계정 원장을 분리. 공식 인증·Integrity 연결 후 로그인/동의/무료 지급 검증 | 이전 Starter+1GB 기준안은 월 환산 약 US$7.25. 필수 상시 지출이 아니며 새 자원은 미승인·미생성. 컴퓨트는 실행 시간 비례; 종료 후 디스크 보존 비용/보존 절차는 따로 확인 필요 |

Render는 컴퓨트 초 단위 비례 과금과 포함량 초과 대역폭/빌드 요금을 설명합니다. [공식 비용 모델](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses). 디스크 서비스 재배포는 기존 인스턴스를 먼저 멈추므로 일시 중단이 발생합니다. [공식 디스크 제약](https://render.com/docs/disks).

## 구현과 실제 활성화 범위

- 고정 대상: `srv-dapr62s9v7es739l8ejg`, `https://just-speak-beta-gateway.onrender.com`. 로컬 구현 SHA는 `164f1f5ea59ddd6843ebd855601ec4be158447b7`, 패키지 ID는 `58b583e30f76065059066f2ef27ec29b25446243109a877497d186922dfb0844`입니다. 현재 LIVE 기준 소스는 `2c7e5c970cdf95a587178ed988dee1d6b2ada609`입니다.
- `runGateway`에 명시적인 canary opt-in을 추가했습니다. 비활성 시 기존 일반 account runtime 경로를 그대로 사용합니다. 잘못된 활성 설정은 시작 실패로 처리하므로 설정 오류도 서비스 중단 위험입니다.
- 설정된 대상 ID뿐 아니라 Render가 제공하는 실제 `RENDER_SERVICE_ID`도 일치해야 합니다. 해당 자동 변수는 [공식 문서](https://render.com/docs/environment-variables)에 명시되어 있습니다. 일반 계정 runtime이 이미 활성화되어 있다면 canary를 켤 수 없습니다.
- 기존 BetaStore schema/설치 credential을 교체하지 않습니다. canary에서 재bootstrap, credential 회전·취소·복사·초기화를 수행하지 않습니다. 정상 운영 요청이 기존 DB에 쓰는 동작은 계속될 수 있습니다.
- 테스트 전용 `/var/data/verory-account-canary` 아래 `accounts.sqlite`, `account-service.sqlite`, `allowances.sqlite` 및 SQLite sidecar만 새로 쓰게 됩니다. 디렉터리 0700/파일 0600, 소유자·심볼릭 링크·하드 링크를 검증하며 기존 ACL을 수리하거나 완화하지 않습니다.
- 최초 연결/매월 상태 확인은 테스트 원장에 지급 기록을 쓸 수 있습니다. GET allowance도 완전한 읽기 전용 작업이 아닙니다. 실제 UID/이메일·설치 연결 및 동의 기록 저장 범위·보존 조건에 대한 승인 전에 활성화하지 않습니다. 기존 계정삭제/보존 접근 제한을 재시도하지 않습니다.
- SDK가 검증한 issuer/UID hash와 서버가 확인한 기존 설치 sessionId hash의 허용 목록을 각각 1~2개로 제한합니다. 클라이언트 UID나 구매 표시로 권한을 주지 않습니다. 미허용 설치는 세션/빈도 admission 전에 거절됩니다. 미허용 UID는 SDK 확인 후 거절되며 canary 세션 세대만 영향을 받을 수 있습니다.
- 테스트 요청 전체에 동시 1개·분당 최대 12개 제한을 적용하고 기존 global concurrency 중 최소 1개를 테스트가 점유하지 못하게 합니다. 기존 quota·Integrity·모델·프롬프트·LIVE AI 승인 설정을 높이거나 해제하지 않습니다. 같은 프로세스이므로 장애 영향까지 완전 격리되지는 않습니다.
- 연결되는 기능은 계정 exchange, 서비스 동의, 무료 allowance와 구매 불가 상태뿐입니다. Publisher/RTDN/계정 AI 결과 저장·계정 AI 실행은 연결하지 않았습니다. 테스트 요청으로 유료 AI·개인 음성 업로드·결제·복원 호출을 수행하지 않습니다.
- native 설치 credential을 읽기만 하는 `createExistingGatewayAccountCanaryEndpoint()`를 준비했습니다. 기본 앱에 공급하지 않았습니다. 별도 승인된 테스트 빌드에만 `AccountAppBoundary`의 endpoint로 명시적으로 공급해야 하며 commerce gate는 계속 꺼둡니다.

무료 최초 3회는 첫 기간 3회와 중복 지급하지 않고, 이후 매월 3회입니다. 월 12,900원/유료 총 33회(무료 3회 별도 가산 없음), UTC 가입 월주기 기준은 **mock 후보 정책**이며 최종 상품·사업 정책 확정으로 간주하지 않습니다. 현재 canary는 유료 33회를 발급하지 않습니다.

## 적용 전 필요한 정보와 별도 승인

1. 대상의 현재 runtime 플래그, Linux/Node24, `/var/data` 실제 mount, CPU/RAM/디스크 여유, 기존 배포/자동배포 경로를 승인된 읽기 범위에서 확인합니다. 여유가 없거나 일반 계정 runtime이 이미 켜져 있으면 우선안을 적용하지 않습니다.
2. 기존 Firebase verifier 서비스 계정 `verory-auth-verifier@verory.iam.gserviceaccount.com`의 승인된 ADC 파일 공급 경로가 필요합니다. 관련 Documents 파일을 확인했지만 `create-service-account.json`은 메타데이터이며 private key가 없습니다. Android `google-services.json`도 ADC가 아닙니다. 새 키/OAuth grant/권한 확대는 요청하지도 생성하지도 않았습니다.
3. 엄격한 Play Integrity로 이미 검증된 설치와 테스트 계정의 허용 hash 목록을 소유자 승인 범위에서 정해야 합니다. 현재 Flip5 Debug v30은 Google 로그인 QA를 마쳤지만 Play 서버 proof 적합 여부는 확인되지 않았습니다. Debug를 허용하기 위해 Integrity 정책을 완화하지 않습니다. 유효한 기존 proof가 없다면 이 방식의 실제 QA는 멈춥니다.
4. 기존 LIVE 기준부터 누적된 계정·구독 기반 코드/SDK와 이번 변경 전체를 검토한 정확한 소스 및 패키지를 승인해야 합니다. 서버/contracts/deploy/build 비교 범위만 **30개 파일, +2,006/-17줄**이며 단순 플래그 변경으로 표현하지 않습니다. 기존 `serverOpenAiAdapters.ts`(프롬프트 포함), `aiModels.ts`, `playIntegrity.ts`, `betaConfig.ts`, `gracefulShutdown.ts`는 LIVE 기준과 동일합니다. 원격 push/병합/배포를 아직 실행하지 않았으며 원격에 없는 패키지를 지금 배포할 수 있다고 가정하지 않습니다. 패키지에 기존 Blueprint가 포함되지만 LIVE에 자동 sync하거나 새 서비스 생성용으로 그대로 적용하지 않습니다.
5. 테스트 계정 연결·동의·무료 지급 상태 저장 범위와 보존 조건, 실제 재시작 시점·중단 영향·롤백 방법을 승인합니다. 기존 경로의 보존 정책·백업 설정은 바꾸지 않았습니다.

승인 후 필요한 공개 설정(지금 설정하지 않음):

```text
VERORY_ACCOUNT_CANARY_ENABLED=1
VERORY_ACCOUNT_CANARY_TARGET_SERVICE_ID=srv-dapr62s9v7es739l8ejg
VERORY_ACCOUNT_CANARY_PERSISTENT_ROOT=/var/data/verory-account-canary
VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON=<승인된 issuer/UID hash 1~2개 JSON 배열>
VERORY_ACCOUNT_CANARY_INSTALLS_SHA256_JSON=<승인된 기존 sessionId hash 1~2개 JSON 배열>
GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/<승인된 기존 ADC 파일명>
```

`RENDER_SERVICE_ID`는 호스트 자동 변수를 검증하며 임의로 덮어쓰지 않습니다. 기존 `OPENAI_UPSTREAM_MODE=live`, `OPENAI_LIVE_AUTHORIZED=1`, Integrity secret, BETA quota/DB/보존 설정을 유지해야 합니다. 일반 `VERORY_ACCOUNT_AUTH_ENABLED`가 1이면 활성화가 거절됩니다. 실제 hash·UID·키·설치 토큰은 이 문서/Library/Git에 넣지 않습니다.

## 제한 테스트와 종료

승인된 기존 설치 proof로 공식 Firebase 로그인/철회 검증 → 별도 서비스 동의 → 무료 3회 표시 → 로그아웃/재로그인/서버 재시작에도 중복 지급 없음 → 미허용 설치/계정 거절 → 오프라인/계정 전환에서 권한·자료 분리 순서로 확인합니다. 매월 경계·사용량 차감·구매 갱신/취소/만료는 로컬 synthetic로 확인하고 실제 계정의 날짜/구매를 조작하지 않습니다. 기존 앱 오류율·지연·메모리/디스크·readiness가 악화되면 중단합니다.

종료는 테스트 앱 연결을 끄고 진행 요청을 drain한 뒤 canary gate를 끈 이전 검토 소스로 되돌리는 절차입니다. 코드 롤백은 canary DB 지급/동의/연결 상태를 되돌리지 않습니다. 테스트 DB는 삭제/초기화/복사하지 않고 보존하며 후속 보존 처리는 따로 승인받습니다. 기존 전체 디스크 snapshot 복원은 테스트 롤백 수단으로 사용하지 않습니다. Render는 부분 snapshot 복원을 지원하지 않고 복원 시 이후 전체 디스크 변경이 사라짐을 명시합니다. [공식 복원 제한](https://render.com/docs/disks).

## 현재 검증과 단계별 잔여 작업

최종 typecheck PASS, 전체 오프라인 Jest **129 suites / 1,572 PASS / 의도한 online-only 2 SKIP / 0 FAIL / 58.591초**입니다. source-pinned package **96개 파일** 빌드 및 Node24.15.0/SQLite/내용 해시 검사 PASS. [검증 기록](../artifacts/verification-20261011/existing-gateway-canary-summary.json). canary 전용 통합 검증은 기존 DB와 WAL 내용/로컬 note snapshot·audio hash 보존, 별도 원장 재열기 후 지급 3 유지, 미허용 계정·설치 거절, 전체 2슬롯 중 canary 1슬롯 제한/기존 상태 조회 가능, 분당 12개 제한을 포함합니다. SQLite SHM 잠금 파일은 읽기만 해도 바뀔 수 있어 영구 데이터 비교에서 제외했습니다.

실제 Linux 파일 ACL/SDK ADC 권한/기존 Play proof/운영 headroom/공유 호스트 E2E는 확인하지 않았습니다. 새 UI 캡처나 기기 설치를 수행하지 않았으며 직전 Google/local-record QA는 [Flip5 v30 자료](VERORY_AUTOMATIC_LOCAL_ACCOUNT_V30_2026-10-11.md)를 유지합니다.

| 단계 | 현재 |
|---|---|
| 1 Google 로그인·로컬 기록 | Flip5 v30 완료; 최종 Play 설치에서 재검증 필요 |
| 2 계정 서버·횟수 | 로컬 구현·mock 검증; 실제 제한 연결은 위 조건·승인 대기 |
| 3 구독 | 서버 검증/멱등성/복원·갱신·취소·만료 mock 기반 있음; 실제 테스트 구매 미수행 |
| 4 UI | 최종 좌우 여백·핵심 화면 및 오류/로딩/구독 상태 실기기 검증 남음 |
| 5 통합 | 실제 Play 설치 QA 및 비공개 테스트 전환·게시 별도 승인 남음 |
