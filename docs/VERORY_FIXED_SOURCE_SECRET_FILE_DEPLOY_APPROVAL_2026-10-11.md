# VERORY 고정 소스·Secret Files 재배포 승인안 — 2026-10-11

현재 **2/5, 실제 계정 서버 연결 준비**입니다. 읽기 전용 서비스/배포/자원/원격 ref 조회와 로컬 문서 준비만 수행했습니다. 키 재검색·재파싱·사용·복사·업로드, 비밀 환경변수 조회, Render 설정 변경, 배포, 원격 push/merge, 유료 리소스 생성은 수행하지 않았습니다. 소유자가 생성한 JSON은 앞선 읽기 전용 형식 확인만 통과했으며 실제 Google 권한 동작은 미검증입니다.

## 운영 소스와 저장 시 충돌

2026-10-11 22:25 UTC 부근 확인한 대상은 기존 승인 workspace `tea-dapqba8473hc73bt7u30`의 `srv-dapr62s9v7es739l8ejg`입니다.

| 항목 | 읽기 확인 결과 |
|---|---|
| LIVE source / 성공 deploy | `2c7e5c970cdf95a587178ed988dee1d6b2ada609` / `dep-db5go2o473hc73b3q420`, 상태 live |
| 연결 Git repo / branch | `guinevere-dk/just-speak` / `p1-ai-quality-spike` |
| 해당 원격 branch HEAD | `ea79d1b9545124faea1329c6c9db3d2784d02d24` — LIVE SHA와 다름 |
| Git auto-deploy | `autoDeploy=no`, `autoDeployTrigger=off` |
| Build Command 첫 검사 | `test "$(git rev-parse HEAD)" = 2c7e5c970cdf95a587178ed988dee1d6b2ada609 && ...` |
| 실행·자원 | 기존 `runGateway.js` start command, `/readiness`, Singapore, 단일 0.5 CPU/512MiB instance, `/var/data` 1GB disk |

이 Build Command는 **다른 checkout이면 실패하는 equality 검사**이며 `2c7e5c9`를 checkout하도록 선택하는 명령이 아닙니다. 공식 문서상 일반 자동 배포는 연결 branch 최신 commit을 사용하고 specific commit 지정은 해당 배포의 소스를 선택합니다. 환경변수의 `Save only`는 배포하지 않지만 Secret Files의 `Save Changes`는 새 deploy를 시작합니다. [배포 소스 선택](https://render.com/docs/deploys), [환경변수·Secret Files 저장](https://render.com/docs/configure-environment-variables).

**Secret Files 저장으로 시작하는 deploy가 specific-commit LIVE SHA를 그대로 재사용하는지**는 확인한 공식 문서에 명시돼 있지 않습니다. Git auto-deploy Off나 Build Command 검사가 그 선택을 보장한다고 해석하지 않습니다. 연결 branch HEAD가 선택되면 첫 검사에서 실패한다는 것은 위 설정을 대조한 **위험 추론**입니다. 이 동작을 LIVE 저장으로 실험하지 않았습니다. 지금 파일 저장만 안내하면 안 됩니다.

## A. 현재 운영 소스를 유지하는 최소 승인 묶음

현재 승인 요청 대상으로 구체화할 수 있는 우선안은 **운영 SHA 2c7e5c9를 바꾸지 않는 자격 등록 준비**입니다. 이 단계는 canary 코드 배포나 실제 계정 서버 연결 완료가 아닙니다.

승인 문안: **기존 repo에 `verory-gateway-stable-2c7e5c9` ref를 정확히 2c7e5c9로 새로 게시하고, 기존 LIVE 서비스의 연결 branch만 그 ref로 바꾸되 auto-deploy Off와 기존 SHA 검사/start/플랜/디스크/정책을 유지한다. 무배포 설정 변경을 확인한 뒤 소유자가 ADC 경로 변수와 기존 verifier JSON Secret File을 직접 저장하며, 그 저장이 시작하는 동일 2c7e5c9 재배포 1회와 일시 중단 및 공개 메타데이터 확인을 허용한다. 새 계정 원장·Firebase 인증 요청·canary 활성화는 포함하지 않는다.**

승인 후 실행 순서:

1. 시작 직전 LIVE SHA/진행 중 deploy 유무/원격 ref 충돌을 다시 읽습니다. 새 AI 요청을 시작하지 않는 점검 창을 정합니다. 현재 공개 메타데이터만으로 active AI 요청이 0인지 확인하지 못했습니다. 기존 종료 코드는 admission을 닫고 일반 요청을 drain하지만 **5초 뒤 종료**하므로 긴 AI 요청의 무중단 완료를 보장하지 않습니다. 코드를 바꾸거나 강제 유료 요청/재시도를 하지 않습니다.
2. 기존 Git 권한으로 새 ref 하나를 **정확히 `2c7e5c970cdf95a587178ed988dee1d6b2ada609`**에 게시합니다. 현재 제안 ref 이름은 원격에 없음을 읽기 확인했지만 실행 직전 재확인해야 합니다. 기존 ref가 생겼다면 덮어쓰지 않고 멈춥니다. p1/user branch의 force-push·merge·reset은 하지 않습니다.
3. 서비스 config의 **branch=`verory-gateway-stable-2c7e5c9`, autoDeployTrigger=`off`**만 무배포 변경합니다. 공식 **Update service PATCH는 config 변경을 자동 배포하지 않음**을 명시합니다. [공식 API](https://api-docs.render.com/reference/update-service). 현재 이 작업의 연결 도구 목록에는 Update service 변경 도구가 없고, 읽기 확인 결과 Render CLI도 PATH에 없습니다. 승인 후에도 기존 승인된 API 실행 경로 또는 소유자 Dashboard의 실제 저장 동작을 확인해야 합니다. CLI 설치나 새 API key/OAuth 권한을 만들지 않았습니다. 무배포 config 경로를 확인할 수 없으면 이 지점에서 멈추고 키 입력으로 넘어가지 않습니다.
4. **연결 branch HEAD = build 검사 SHA = 현재 LIVE SHA = 2c7e5c9**를 읽기 재확인합니다. 기존 start command와 `/var/data` mount, 플랜, Integrity·모델·quota·보존 설정은 바꾸지 않습니다. Blueprint sync나 전체 환경변수 replacement를 사용하지 않습니다.
5. **소유자 직접 입력 구간:** 에이전트가 파일/clipboard/Contents를 읽거나 UI 캡처하지 않는 동안, 소유자가 Environment Variables에 `GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/verory-auth-verifier.json` 한 항목을 입력하고 **Save only**로 저장합니다. 이어 Secret Files의 Filename을 `verory-auth-verifier.json`으로, Contents를 생성 JSON 전체로 직접 입력합니다. JSON을 채팅/Git/Library/앱에 전달하지 않습니다. 마지막 **Save Changes**는 승인된 점검 창과 소스 정렬 확인 후 소유자가 한 번만 누릅니다.
6. 파일 저장이 시작한 deploy가 끝날 때까지 기다립니다. 겹치는 manual deploy를 추가하지 않습니다. commit이 **2c7e5c9**, 상태 live, 공개 readiness/runtime metadata가 정상인지 확인합니다. 다른 commit/빌드 실패면 중단하고 guard를 없애거나 Secret Files를 반복 저장하지 않습니다. 실제 환경변수·파일 bytes를 조회하지 않습니다.
7. 이 완료 보고는 **같은 소스의 자격 파일 공급 준비**까지만 의미합니다. 기존 2c7e5c9에는 이번 Firebase 계정 canary 구현이 없으므로 새 verifier를 사용하는 계정 연결 테스트를 이 단계에서 실행하지 않습니다. 소유자는 키 내용 없이 “저장 완료”만 알려주면 됩니다.

승인용 [구조화된 요청안](../artifacts/verification-20261011/credential-deploy-preparation/approval-proposal.json)은 실행한 요청이 아니며 키 내용을 포함하지 않습니다.

## B. 통합 canary 소스는 별도 검토·활성화

검증된 v31 포함 source는 **`d016d0fb0446f471f14c8ddaf11e88a0e3fa863a`**입니다. 뒤의 문서 전용 커밋과 구분합니다. 현재 remote integration branch는 게시되지 않았고 source를 LIVE에 배포하지 않았습니다. 후보 ref `verory-account-canary-d016d0f`도 현재 원격에 없음을 읽기 확인했습니다. 이 ref를 새로 게시하는 작업은 별도 승인 후에만 수행합니다.

LIVE 2c7e5c9→D016 누적 diff는 다음과 같으며 **단순 flags 변경이 아닙니다**.

| 범위 | 파일 | 추가/삭제 줄 |
|---|---:|---:|
| server/contracts/deploy/build | 30 | +2,006 / -17 |
| dependency manifest/lock | 2 | +1,895 / -24 |
| app/native | 79 | +4,365 / -102 |
| tests | 58 | +4,563 / -69 |
| docs | 26 | +1,590 / -17 |
| verification artifacts | 43 (binary27 포함) | +1,432 / -0 |
| 기타 tooling | 4 | +337 / -0 |
| 전체 | **242** | **+16,188 / -229** |

`serverOpenAiAdapters.ts`, `src/config/aiModels.ts`, `playIntegrity.ts`, `betaConfig.ts`, `gracefulShutdown.ts`는 실제 존재 경로에서 LIVE와 동일함을 확인했습니다. Firebase Admin14.5.0·server account/billing foundation·전용 계정/동의/무료 원장·v31 클라이언트가 포함됩니다. Publisher/RTDN/account AI 기반 코드는 패키지에 있지만 free-only canary에는 연결하지 않습니다.

최종 로컬 검증: typecheck PASS, **131 suites /1,594 PASS /2 의도한 online-only SKIP /0 FAIL**, Android v31 `1.0.0-beta.5-dev.ui.1` 빌드/동일 서명 Flip5 보존 QA PASS. D016 source의 로컬 Gateway artifact는 **96 files / `bc8292b7b39c123fb6a9bbf4f94f8905b0c5f7d3f5d523bddfaf5728f79660fb`**입니다. 실제 Linux source/artifact/runtime 검증은 미수행입니다. manifest가 원본 byte hash를 포함하므로 LF/CRLF 차이로 Linux artifact ID가 달라질 수 있으며, source SHA와 git blob/LF 정규화 대응 및 runtime hash/SQLite check를 함께 대조해야 합니다. [v31 검증 근거](VERORY_BEDTIME_UI_SUBSCRIPTION_V31_2026-10-11.md).

B의 검토 순서는 새 D016 ref 게시 → **branch와 build guard를 함께 D016으로 바꾸는 무배포 config PATCH** → 일반 account/canary gates 모두 0인 standby **Manual Deploy → Deploy a specific commit D016** → 정상 기동/패키지/자원 확인 → 승인된 allowlist/저장 범위로 canary 활성화 및 별도 재배포입니다. 현재 runtime source guard만 D016으로 바꾸고 p1 최신 branch를 계속 사용하는 안은 채택하지 않습니다. [필드 스키마](https://api-docs.render.com/openapi/render-public-api-1.json), [specific commit 절차](https://render.com/docs/deploys).

**현재 B 활성화 승인은 아직 완결된 실행안이 아닙니다.** 실제 디스크 여유, 공개 runtime mode/limits/general gate 상태, 유효한 기존 strict Play 설치 proof, 소유자 승인 issuer/UID·installation session hash 각1~2개, 아래 저장/정리 범위, 명시적 endpoint가 공급된 검토 가능한 앱 build가 남습니다. 현재 v31 기본 앱에는 server endpoint가 없고 Google 로그인 QA용 Debug 설치가 strict Play proof에 적합하다고 가정하지 않습니다. Integrity 정책을 완화하거나 기존 설치를 재bootstrap/회전해 통과시키지 않습니다.

## 자원 관측과 중단 영향

안전한 Render Metrics 조회의 **21:23–22:23 UTC**, 5분 간격13개 관측점 기준입니다. CPU query는 MAX aggregation을 요청했습니다.

| 자원 | 관측 결과 | 한계 |
|---|---|---|
| RAM | 최고 57,176,064 bytes ≈54.53MiB /512MiB, 약10.65%; 당시 잔여 약457.47MiB | 현재 저부하 관측; Firebase SDK cold load/실제 계정 요청 및 운영 AI peak 미검증 |
| CPU | 최대0.00032610333 CPU /0.5 CPU ≈0.0652% | 관측 interval 요약; 순간·향후 peak 보증 아님 |
| instance | 1 | 공유 프로세스의 장애/자원 영향은 완전 격리되지 않음 |
| disk | `/var/data` 1GB 연결 확인 | 현재 사용/여유 bytes 미확인. 제공 metrics tool에 disk usage 항목이 없어 값 0으로 간주하지 않음 |

디스크 실제 사용량은 소유자가 기존 서비스의 **Disk 페이지**에서 확인할 수 있습니다. 새 SSH key/인증 경로를 만들거나 secret env를 읽어 확인하지 않았습니다. 디스크를 연결한 서비스의 redeploy는 기존 instance를 먼저 멈추므로 일시 중단이 있습니다. 기존5초 shutdown 제한 및 추가 config/key/canary 재배포마다 중단 가능성을 승인해야 합니다. A는 같은 소스 1회 재배포가 목표이고, B의 standby/활성화는 각각 추가 재배포를 포함합니다. 같은 plan/disk 유지여도 build pipeline minutes·전송 포함량/초과 비용이 있어 전체 추가비용 0을 보장하지 않습니다. [디스크 사용량·중단 제약](https://render.com/docs/disks).

## B가 실제로 저장하는 개인정보·원장 범위

canary는 `/var/data/verory-account-canary` 아래 세 SQLite와 WAL/SHM sidecar만 추가합니다. directory0700/file0600과 owner/symlink/hardlink를 검사하고 기존 권한을 수리·완화하지 않습니다.

- `accounts.sqlite`: 서버 생성 account ID, **Firebase issuer와 raw UID**, obfuscated account ID, installation token/session ID·세대·request 상태, 서버 session token hash·만료/철회 시각. Firebase ID token과 raw session bearer는 요청 메모리에만 취급하며 원장에 저장하지 않습니다. 이메일/비밀번호/음성·노트/단어장은 이 스키마에 저장하지 않습니다.
- `account-service.sqlite`: 검증된 account ID, 서비스 동의 version/accepted timestamp. 연구 동의를 자동 생성하지 않습니다.
- `allowances.sqlite`: account ID, 가입 기준시각, 무료기간 시작/만료·총3/잔여·revision 등. 최초3과 첫월3 중복 지급을 차단하고 같은 원장을 재사용합니다. AI dispatch/Publisher가 없는 canary에서 유료33·결제 토큰·음성/AI 결과를 수집하지 않습니다. 무료 상태 GET도 기간 원장을 생성/갱신할 수 있어 완전 read-only가 아닙니다.

기존 Beta installation proof는 SELECT로 읽고 기존 credential을 회전/재발급하지 않습니다. 기존 운영 DB는 일반 운영 요청/기존 보존 정책에 따른 쓰기를 계속할 수 있으므로 전체 LIVE를 read-only라고 표현하지 않습니다. 계정 후보 원장을 기존 학습/운영 원장에 합치지 않고 로컬 노트/녹음/단어장은 기기에 보존합니다.

정리 동작의 정확한 범위: canary가 일반 계정 runtime의 주기적 purge를 연결하지는 않지만, **새 인증 DB의 admission은 24시간 전에 만료된 session 및 24시간 지난 종료 request 이력을 회당 각128개까지 정리하는 기존 `SqliteAccountStore` 코드를 호출**합니다. current nonce/세대·pending/unexpired 요청, account identity·서비스 동의·무료 지급 원장은 이 정리 대상이 아닙니다. 이 동작을 “정리 없음”으로 승인받지 않으며 B 승인에는 해당 기존 인증 이력 정리와 지속 원장 보관 범위가 포함돼야 합니다. 별도 사용자 계정 삭제/보존 endpoint는 재시도하지 않습니다. 보존 기간·백업·삭제 기능을 변경하거나 지금 실행한 것도 없습니다.

키의 기존 권한은 `firebaseauth.users.get` 하나입니다. 이것은 프로젝트 Authentication 사용자 정보 조회 권한이며 canary allowlist가 IAM 키의 읽기 범위를 개인1~2명으로 좁히는 것은 아닙니다. 최소 verifier를 유지하고 IAM/OAuth scope·Publisher 권한을 확대하지 않습니다. JSON은 소유자가 Render에 직접 넣고 Git/Library/앱/계정 DB에 복사하지 않습니다.

## 롤백의 한계와 절차

실패/지연/메모리·디스크 압박/readiness 악화 시 새 테스트를 멈추고 허용된 요청만 drain합니다. 기존 **`dep-db5go2o473hc73b3q420` / source2c7e5c9**로 Dashboard rollback할 수 있는지는 그 artifact 보존 여부를 실행 시 확인해야 합니다. 가능하면 cached rollback으로 즉시 복귀하고, 없으면 **stable ref + 2c7e5c9 build guard**를 먼저 정렬한 뒤 specific-commit 재빌드를 승인된 범위에서 수행합니다. 실패 시 source guard를 제거하지 않습니다.

Render rollback은 target artifact/일부 실행 config를 재사용하지만 **서비스의 저장된 최신 config 자체를 덮어쓰지 않습니다**. 따라서 cached rollback 뒤에도 다음 일반 deploy가 D016을 다시 올리지 않도록 현재 branch를 stable ref, guard를2c7e5c9, auto-deploy Off, 일반/canary gate0으로 정렬하고 읽기 확인해야 합니다. Secret File 또는 Google key가 자동 제거/철회된다고 가정하지 않으며 별도 승인 없이 제거하지 않습니다. [공식 rollback 동작](https://render.com/docs/rollbacks).

코드 rollback은 **disk 및 canary 연결/동의/무료 원장 상태를 되돌리지 않습니다**. DB를 삭제/초기화·복사하거나 무료 지급을 다시 만들지 않습니다. 전체 disk snapshot 복원은 이후 운영 원장 변경까지 잃고 부분 복원이 안 되므로 canary rollback 수단으로 사용하지 않습니다. 새 테스트 상태를 보존하고 후속 보존/삭제는 별도 승인으로 처리합니다. [디스크 복원 제한](https://render.com/docs/disks).

읽기 근거와 운영 변경 없음은 [메타데이터 요약](../artifacts/verification-20261011/credential-deploy-preparation/live-metadata-summary.json)에 기록했습니다. Google/local record 단계1은 v31에서 유지됐고, 단계2 실제 연결, 단계3 실제 구독·RTDN, 단계4 최종 native IME/접힘 UI, 단계5 최종 Play 통합은 여전히 남습니다.
