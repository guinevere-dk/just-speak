# VERORY staging 최소 구성 승인 자료 — 2026-10-11

**아직 생성·배포·자격증명 설정을 실행하지 않았습니다.** 부모 작업의 12:00 UTC 읽기 전용 목록에는 승인된 Render `귀니비어's workspace` (`tea-dapqba8473hc73bt7u30`)의 LIVE `just-speak-beta-gateway` (`srv-dapr62s9v7es739l8ejg`)만 반환되었습니다. 이 워크스페이스 목록에서 별도 staging을 확인하지 못했으며, 다른 워크스페이스까지 없다고 단정하지 않습니다. 워크스페이스 선택 승인을 다시 받을 필요는 없습니다.

## 1. 승인 후보와 비용

전체 **5단계 중 현재 2단계: 로컬 검증 완료, 실제 staging 연결 준비**입니다. 내부 테스트에서 비공개 테스트로 전환하는 기준은 Google 로그인 + 실제 구독 검증 + UI 마지막 점검을 모두 마친 뒤 내부 통합 검증까지 통과하는 것입니다. 이 기준 자체가 게시/비용/인증 설정 승인은 아닙니다.

| 단계 | 현재 위치 | 완료 조건 |
|---|---|---|
| 1. Google 로그인·기록 연결 | Flip5 v30 완료 | 최종 Play 설치본 재검증은 5단계에서 수행 |
| 2. 계정 서버·사용 횟수 | 로컬 검증 완료; 실제 staging 준비 | 승인된 staging에서 공식 로그인/동의/무료 횟수/재로그인·재시작·계정 전환 실제 검증 |
| 3. 구독 | 서버/원장 mock 기반은 있음; 실제 테스트 미실행 | 별도 승인 후 실제 테스트 구매·복원·갱신·취소·만료 및 서버 권한 검증 |
| 4. UI 최종 점검 | 남음 | 좌우 여백 개선 포함 핵심 화면/오류·소진/복원 UI 실기기 검증 |
| 5. 내부 통합→비공개 전환 | 미도달 | 최종 Play 설치본에서 1~4 통합 PASS; 새 게시/전환의 별도 승인 |

| 항목 | 최소 후보 | 승인 범위 |
|---|---|---|
| Web Service | 제안 이름 `verory-account-staging`, Node 24, Singapore, Starter/512MB급, 단일 인스턴스 | 새 staging만. 이름은 제안이며 확보된 서비스/URL이 아님 |
| 영구 디스크 | 제안 이름 `verory-account-staging-data`, 1GB, `/var/data` | staging의 설치·계정·서비스 동의·무료 횟수 SQLite만; LIVE 디스크 공유/복사 없음 |
| 자동 배포 | Off | 승인된 커밋의 수동 배포만; 브랜치 push로 LIVE/다른 서비스 자동 배포 금지 |
| 도메인 | Render 제공 HTTPS 주소 | 별도 도메인/DNS 변경 불필요; 생성 후 실제 URL 확인 |
| 유료 API/구매 | `OPENAI_UPSTREAM_MODE=mock`, live authorization 0, 구매 UI off | 실제 AI 호출·음성/노트 업로드·구매·Publisher·RTDN 제외 |

검토 시점 공식 요금표의 512MB급 US$7/월과 디스크 US$0.25/GB·월을 기준으로 **기본 증분 예상 US$7.25/월**입니다. 실행 기간에 따른 비례 과금, 기존 워크스페이스 요금, 세금/환율, 초과 전송량/빌드 사용료는 별도이고 금액을 확정하지 않습니다. 생성 버튼을 누르기 전 Dashboard의 플랜·예상 청구액이 일치하는지 확인합니다. [공식 요금표](https://render.com/pricing), [공식 비용 설명](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses).

무료 Web Service는 영구 디스크를 지원하지 않으며 SQLite가 재배포/재시작 시 유지되지 않아, 무료 횟수의 중복 지급 방지 검증에 적합하지 않습니다. 디스크는 단일 인스턴스에 연결되며 무중단 배포에 제한이 있습니다. Postgres/Redis/작업자/cron/PubSub는 첫 단계에 추가하지 않습니다. [영구 디스크 조건](https://render.com/docs/disks), [무료 서비스 제한](https://render.com/docs/free).

## 2. 검증된 배포 후보 코드와 시작 명령

staging 전용 런타임 후속 구현은 **`d2e46397ac6b8f0811c3778ac177a66bc49ca943`**, 분기 `codex/account-subscription-integration`입니다. 이 커밋의 오프라인 패키지 digest는 **`d44d433da61c84502dbe97f9dd72f7736b8dcb0410652a31c37d6e83e1a05e72`**이며 95 payload files입니다. 타입검사 및 전체 **127 suites/1562 PASS/2 온라인 전용 skip/0 fail**이 통과했습니다. 이전 composition만 있던 `1fce6c3`의 누락은 이 후속 커밋으로 해결했습니다. 소스 후보 SHA와 패키지 digest를 확보했지만 **push·배포·실제 Linux 호스트 시작·실제 ADC/Play 검증은 수행하지 않았습니다**. 패키지를 별도 배포 분기에 넣는다면 그 Git SHA는 해당 변경안에서 따로 기록하고 승인받으며 소스 SHA와 혼동하지 않습니다.

`runAccountStaging.ts`는 별도 시작점입니다. 기존 `runGateway.ts`와 LIVE Blueprint는 변경하지 않았습니다. 새 시작점은:

1. 명시적 staging opt-in, mock-only, 고정 독립 경로, Firebase project/provider, 별도 Integrity verifier 설정을 검사합니다. 자격증명 누락/잘못된 설정은 닫힌 상태로 거절합니다.
2. POSIX `0700` 디렉터리와 `0600` 파일, `umask 077`로 `/var/data/verory-staging/`의 설치·계정·서비스 동의·무료 횟수 원장을 엽니다. 기존 파일/ACL을 수정·복사·초기화하지 않고 잘못된 파일/소유권/링크를 거절합니다. Windows production runtime은 거절합니다.
3. 로그인·동의·무료 allowance를 mount하며 Publisher/results/AI는 공급하지 않습니다. AI/자료 수집/초대/RTDN 경로와 query 우회, 잘못된 method를 차단합니다. `Expect: 100-continue` AI 요청도 본문 전 거절합니다.
4. `/readiness`는 구성·원장·닫힘 상태를 확인합니다. 실제 SDK 권한, Play 판정 성공, 디스크 호스트 성능을 증명하는 지표는 아니므로 실제 단계에서 따로 검증합니다. 자동 purge/계정삭제/retention 작업은 추가하지 않았습니다.

승인 후 Dashboard 입력 후보: New → Web Service → 기존 연결된 승인 패키지 저장소/분기 → Node → Singapore → 제안 이름 → Starter/512MB급. 새 Git OAuth grant가 필요하면 멈춥니다. **승인한 패키지 루트**에서 Build Command는 `npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund && node check.cjs`, Start Command는 **`umask 077 && exec node app/src/server/runAccountStaging.js`**입니다. Root Directory는 그 패키지 파일이 놓인 실제 분기 경로를 사용하며 아직 원격 경로를 추정하지 않습니다. Expo 소스 루트에는 이 packaged build command를 그대로 쓰지 않습니다. Settings → Auto-Deploy Off, Health Check `/readiness`; Advanced/Disk → 1GB, `/var/data`. 기존 `deploy/gateway/render.yaml`은 LIVE 이름을 포함하므로 그대로 sync하지 않습니다. **현재 생성/저장/배포 버튼은 누르지 않습니다.**

## 3. 정확한 환경변수 후보

아래 이름은 현재 코드가 읽는 이름이며 staging에만 적용할 제안 값입니다. 파일·키가 없는 상태에서 임의로 설정하지 않습니다. 값은 승인 자료이며 아직 적용하지 않았습니다.

| 이름 | 제안 값/입력 | 목적 |
|---|---|---|
| `NODE_VERSION` | `24.21.0` | 기존 검증 런타임과 동일한 Node 24 |
| `NODE_ENV` / `SKIP_INSTALL_DEPS` | `production` / `true` | 패키지 runtime 설치 |
| `BETA_ENV` | `test` | LIVE가 아닌 mock staging |
| `OPENAI_UPSTREAM_MODE` / `OPENAI_LIVE_AUTHORIZED` | `mock` / `0` | 실제 AI 비용 차단 |
| `BETA_BIND_HOST` / `PORT` | `0.0.0.0` / Render 주입 포트(보통 `10000`) | 공개 프록시가 접근 가능한 listen |
| `BETA_AUTH_ENABLED` | `1` | 설치 인증·rate/concurrency 유지 |
| `BETA_PERSISTENT_ROOT` | `/var/data` | staging 전용 디스크 |
| `BETA_STORE_PATH` | `/var/data/verory-staging/gateway.sqlite` | 설치 인증/폐기 원장 |
| `VERORY_ACCOUNT_AUTH_ENABLED` / `VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED` | `1` / `1` | 공식 Firebase 검증/Google provider |
| `FIREBASE_PROJECT_ID` | `verory` | issuer/audience 고정 |
| `VERORY_ACCOUNT_PERSISTENT_ROOT` | `/var/data/verory-staging` | 전용 원장 root |
| `VERORY_ACCOUNT_STORE_PATH` | `/var/data/verory-staging/accounts.sqlite` | 계정 원장 |
| `GOOGLE_APPLICATION_CREDENTIALS` | 승인된 Secret File의 실제 `/etc/secrets/<filename>` | Firebase SDK ADC. 현재 파일/경로 미확인 |
| `GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON` | 별도로 승인된 기존 Integrity credential의 비밀값을 Render UI에만 | 변경 없는 Play decode 검증. 현재 staging 공급 여부 미확인 |
| `VERORY_STAGING_FREE_ONLY_AUTHORIZED` | `1` | 승인된 staging 검증만 명시적으로 opt-in. 미설정 시 시작 거절 |

안전 제한 입력값은 환경변수 입력표에 모두 포함했습니다. `OPENAI_API_KEY`와 `FIREBASE_AUTH_EMULATOR_HOST`는 설정하지 않습니다. 기존 Firebase 검증용 키를 Integrity/Publisher 키로 재사용하지 않습니다. 추가 allowance/participation 경로용 환경변수는 현재 구현되지 않았으므로 이름을 만들어 사용하지 않습니다. Publisher 상품 JSON, AES result keys, RTDN 설정도 첫 단계에는 필요하지 않습니다.

```dotenv
BETA_DAILY_ASR_LIMIT=20
BETA_DAILY_LLM_LIMIT=40
BETA_GLOBAL_DAILY_LIMIT=300
BETA_REQUESTS_PER_MINUTE=12
BETA_PER_TOKEN_CONCURRENCY=1
BETA_GLOBAL_CONCURRENCY=3
BETA_MAX_AUDIO_BYTES=4194304
BETA_MAX_JSON_BYTES=65536
BETA_BODY_TIMEOUT_MS=30000
BETA_HEADER_TIMEOUT_MS=10000
BETA_ASR_TIMEOUT_MS=45000
BETA_LLM_TIMEOUT_MS=30000
```

## 4. 기존 인증정보 확인과 최소 권한

**누구의 어떤 파일인가:** 아래 서버 서비스 계정 파일을 소유·관리하는 운영 관리자(사용자 본인 또는 기존 설정을 맡았던 관리자)가 이미 보관한 안전한 파일/비밀 저장소를 확인하는 요청입니다. Google 계정 비밀번호나 Flip5 사용자의 로그인 토큰을 요청하는 것이 아닙니다. 로컬 개인 키 디렉터리를 찾아다니거나 LIVE 환경변수의 비밀값을 읽어서 staging으로 가져오지 않습니다.

| 항목 | 소유자/종류 | 이번 요청과 설정 위치 |
|---|---|---|
| 기존 `google-services.json` | Firebase Android 앱 `com.justspeak.app`의 클라이언트 설정 | 이미 앱 빌드에 사용한 파일. 서버의 `verifyIdToken(...,true)` 권한/비밀키를 제공하지 않으며 ADC에 사용하지 않음 |
| Firebase verifier JSON/ADC | 기존 `verory-auth-verifier@verory.iam.gserviceaccount.com`의 서버 서비스 계정 자격증명 | 관리자에게 기존 파일 존재 여부·안전한 경로만 확인. 별도 승인 후 Render **신규 staging → Environment → Secret Files**에 기존 파일 저장; 실제 파일명에 맞춰 **`GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/<actual-filename>`** 설정 |
| Play Integrity credential JSON | 기존 LIVE `GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON` 설정에 연결된 **별도 서버 principal**의 자격증명; principal 명은 현재 미확인 | 기존 관리자에게 소유 principal/기존 비밀 저장소 이름/안전한 공급 경로만 확인. 별도 승인 후 신규 staging → Environment → Environment Variables에 **`GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON`** 비밀값으로 설정. LIVE에서 비밀값 읽기·복사·staging 전송은 아직 승인되지 않음 |
| Debug keystore | Android 직접 설치 서명용 기존 파일 | 앱 업데이트 서명에만 사용. Firebase ADC/Integrity/Publisher 서버 자격증명이 아님 |

Firebase 관리자는 Google Cloud Console → project **verory** → IAM & Admin → Service Accounts → 기존 verifier principal의 Keys 화면에서 **키 ID/활성 상태 등 메타데이터만** 확인할 수 있습니다. 이미 생성한 키의 private JSON을 그 화면에서 다시 내려받는다는 뜻이 아닙니다. 기존 보관 파일을 찾지 못하면 새 키를 만들지 말고 미확인/없음을 보고합니다. 기존 키 JSON에 `type=service_account`, `client_email`, `private_key`가 있어도 그 내용은 채팅·Library·일반 첨부에 넣지 않습니다. staging Secret Files에 저장하거나 환경변수를 변경하는 것도 이 자료만으로 실행하지 않습니다.

Firebase 대상은 기존 **`verory-auth-verifier@verory.iam.gserviceaccount.com`**, custom role **`projects/verory/roles/veroryAuthVerifier`**, permission **`firebaseauth.users.get`**입니다. 서명 검증과 `verifyIdToken(token,true)`의 disabled/deleted/revoked-user 확인에 사용합니다. Firestore/Storage/사용자 생성·수정/Owner/Editor/Publisher 권한은 요구하지 않습니다. 기존 principal/role 및 키 메타데이터만 확인되었으며 **승인된 파일/ADC 경로는 미확인**입니다. [공식 Admin/ADC 설정](https://firebase.google.com/docs/admin/setup), [revocation 검사](https://firebase.google.com/docs/auth/admin/manage-sessions).

사용자가 먼저 알려줄 항목은 **기존 파일 존재 여부·안전한 파일 경로 또는 이미 저장된 Secret File 이름**입니다. 키 JSON/토큰은 채팅에 보내지 않습니다. 기존 파일이 확인되면 승인 범위를 따로 정합니다: 해당 기존 파일을 신규 staging의 Environment → Secret Files에 저장하고 `GOOGLE_APPLICATION_CREDENTIALS`로 읽는 작업은 **새 staging의 지속적 인증 설정**이므로 별도 승인 대상입니다. 현재 이 문서만으로 복사/저장하지 않습니다. 새 키 생성/다운로드, role 확장, OAuth scope/grant는 포함하지 않으며 필요하면 목적·대상·권한을 별도 요청합니다. 기존 Firebase provider HTTP403 및 계정삭제/보존 접근 제한은 재시도하거나 우회하지 않습니다.

설치 증명도 기존 승인된 별도 Integrity principal/설정의 공급 경로를 확인해야 합니다. Play-recognized, LICENSED, 승인 Play signer, nonce/freshness/device-integrity 요구는 그대로 유지합니다. Flip5 직접 Debug v30 설치가 이를 충족한다고 단정하지 않습니다. 실제 QA용 승인된 Play 설치 경로가 없으면 localhost mock 검증까지만 진행합니다. 새 Play 게시·기존 앱 제거/초기화·자료 삭제는 이번 승인에 포함하지 않습니다.

## 5. 무료 횟수만 검증하는 단계와 제품 결정 분리

1. 지금: 비용 없이 로컬 mock의 후보 무료3/유료총33 테스트만 유지. 초기3=첫 기간3, 유료33에 무료3 추가 없음. 제품 최종 설정은 아님.
2. 자원/기존 인증 설정/최종 코드 push·배포가 각각 승인된 후: staging에서 공식 계정 검증·명시적 서비스 동의·무료3 조회만 검증. 구매 off, Publisher/RTDN/results/AI 미연결. 실제 사용자의 개인 노트/음성은 전송하지 않습니다.
3. 반복 클릭/재로그인/앱 재실행/서버 재시작 후3 유지, SDK 계정전환 시 기존 계정 권한 제거, 미검증 이메일 차단, 폐기된 설치 재bootstrap 거절, 네트워크 실패 시 잔여 표시/권한 제거를 검증. 차감·무료갱신·유료 복원/갱신은 합성 fixture에서 검증하며 실제 AI 호출로 소진시키지 않습니다.
4. 이 단계 성공은 유료 상품 출시 승인이 아닙니다. **월 KRW12,900, 유료총33, 무료3의 갱신 기준(현재 mock은 서버 enrollment UTC 월 기념일), 기간 만료/취소 때 적용 정책, 상품/base-plan 및 자료 보존/삭제**를 실제 활성화 전에 따로 결정합니다.

## 승인 요청의 정확한 범위

우선 선택할 항목은 **이 워크스페이스에 별도 staging 1개+1GB 디스크, 기본 예상 US$7.25/월 구성을 승인할지**, 또는 다른 기존 staging을 제공할지입니다. 자원 승인과 별개로 **기존 Firebase/Integrity 인증 파일의 존재·승인된 공급 경로**를 확인해야 합니다. 이후 기존 인증정보의 staging 저장/설정과 **최종 후속 커밋의 원격 push·staging 배포**를 각각 구체적인 diff/SHA를 제시한 뒤 승인받습니다. LIVE 수정, 상품 활성화, 새 인증정보/권한, 실제 구매/유료 AI, 개인 자료 업로드/삭제는 제외합니다.
