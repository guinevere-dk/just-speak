# TASK-027 — 독립 CI Debug AAB 타당성 검토

**판정: FEASIBLE_CONDITIONAL. 권장안은 GitHub-hosted Linux 표준 runner에서 새 승인을 받은 단일 수동 Debug 시험이다.** 현재는 설계 검토이며 CI 실행 승인 또는 빌드 성공 판정이 아니다. TASK-026은 BLOCKED/HOLD로 유지한다.

- 조사일: 2026-11-02, Asia/Seoul.
- 조사 source: `859b9c3e84fd6a8897b5c440f212b876206637fb`, 브랜치 `codex/isolated-learning-transfer`.
- 조사 범위: tracked source·협업 보고서, GitHub 저장소 metadata, 공식 문서. 로컬 ignored cache·AAB·키·개인 입력은 열지 않았다.
- GitHub connector 확인: `guinevere-dk/just-speak`는 **private**, 기본 브랜치는 **p1-ai-quality-spike**. 계정 요금제·잔여 credit·공유 저장량·지출 차단·Actions 허용 설정은 **UNKNOWN**.
- 현재 및 원격 기본 브랜치에서 저장소 정의 `.github/workflows`를 찾지 못했다. 다른 GitHub Apps/webhook 자동화까지 없다는 의미는 아니다.
- 이번 실제 workflow 작성/실행·패키지 다운로드/설치·빌드·키/서명·삭제·과금 설정 변경은 모두0회다. 아래 명령·파일·승인 문구는 전부 **후속 제안**이다.

## 1. 선택 근거와 비교

Windows 제한 토큰을 더 고치는 대신, 로컬 사용자 자료가 없는 일회용 hosted VM에서 고정 source와 공개 의존성을 새로 준비하는 편이 목적에 맞는다. Linux에서는 Win32 child 실패 경로 자체를 사용하지 않는다. 그러나 npm 설치·Gradle 플러그인은 실행 코드이며, hosted VM이 공급망·외부 통신 위험까지 없애는 것은 아니다.

| 안 | 가능성·근거 | 남은 장애물·복잡도 | 보안 경계 | 디스크·네트워크 | 시간·비용 근거 | 추가 승인 |
|---|---|---|---|---|---|---|
| **A1. GitHub-hosted Linux / 권장** | 주요 앱·Android 입력은 TASK-018 성공 시점과 동일. tracked 코드에서 Windows 필수 조건은 발견하지 못함 | Linux 경로 대소문자, fresh npm/autolinking/Hermes, 정확한 NDK/CMake, 입력 전달·workflow 등록 미검증. 기존 Win32 launcher 불필요 | 새 VM, 최소 GitHub token, 로컬 비밀·기존 cache 제외. 외부 코드 실행·표준 runner 인터넷 통신은 잔여 위험 | private 표준2CPU/8GB/14GB SSD. 신규 공개 취득 필요; 총 전송량 UNKNOWN | 첫 cold job **20~60분은 계획 가정**. 60분 compute 정가 예시 **$0.36**, 성공/실청구 추정 아님 | 기본 브랜치 workflow·고정 입력 전송·공개 취득·단일 job·Debug 키·로그/선택 artifact·무료 잔여량 확인 |
| A2. GitHub-hosted Windows / 비교만 | 과거 성공 OS와 가깝지만 hosted 환경의 성공 이력 없음 | 긴 경로·셸·설치 경로 문제, NDK/CMake와 fresh 의존성은 여전히 필요. TASK-026 restricted launcher를 가져오지 않음 | hosted VM이라는 경계는 A1과 유사 | 같은 private2CPU/8GB/14GB. 공개 취득 필요 | 시간 UNKNOWN; 같은60분 예시 **$0.60** | A1과 별개 runner 승인. Linux 실패 후 자동 전환 금지 |
| B. TASK-026 계속 보류 | 추가 native1/1회도0xC0000142, qualification 없음 | 특정 DLL/loader 원인, 앱 전체 reparse, cache provenance, 전체 Run 연결 미해결. 반복 진단 비용 큼 | 일부 원본 쓰기 거부만 실측; 전체 읽기/네트워크 격리 아님 | 현재 입력은 보존. 추가 복사/네트워크0 | 보류 중 새 실행비용0; 해결 소요 UNKNOWN | 새 별도 진단 지시 없이는 재개 불가 |
| C. TASK-018 방식의 새 로컬 빌드 | 다른 고정 source에서 실제 Debug AAB 성공 | 현재 fresh 환경·입력·원본 보존을 재검증해야 함. 과거 후보 재사용 금지 | 일반 로컬 자식은 원본 쓰기 불능을 OS 차원으로 완전히 증명하지 못함 | 당시 후보 **5,600,970,079bytes**. 현재 도구/cache 존재 UNKNOWN | 최종 Gradle8m30s는 과거 실측. CI cold 시간으로 전용 불가; 클라우드 요금0이더라도 재취득·사용자 장비 비용 불명 | 새 root·입력·공개 취득·실행·보존 범위 별도 승인 |

현재 private runner 사양과 요율은 [GitHub runner 사양](https://docs.github.com/en/actions/reference/runners/github-hosted-runners), [요율표](https://docs.github.com/en/billing/reference/actions-runner-pricing)에서 확인했다. 위의 A1만 권장하며 A2/C는 자동 fallback이 아니다.

### TASK-018 성공을 정확히 사용하는 방법

[TASK-018 RESULT](TASK-018-RESULT.md)의 source는 `e091cb37019d3e8c5d5eed670aff44e1c74cbd28`다. 최종 `:app:bundleDebug`는 exit0,8m30s,189 tasks 실행이었다. AAB **28,239,394bytes**, SHA256 **39e43b5c4d7bab84bc200482a026902d0ea52362c5bbdc457619b2363ba0e15a**이며 binary manifest의 com.justspeak.app/1.1.9(88)/debuggable, JS/Hermes, ARM64, Debug 인증서를 확인했다. 첫 invocation의 잘못된 offline 인자로 인한 실패가 있어 전체 호출은2회였다. 처음부터 단발 성공이나 완전 오프라인 성공이 아니다.

현재 SHA까지 `App.tsx`, `src`, `assets`, `index.ts`, `app.json`, `babel.config.js`, `metro.config.js`, `tsconfig.json`, `package.json`, `package-lock.json`, `android`, `scripts/firebaseAndroidClientConfig.cjs`의 Git diff는 없다. 이 사실은 최신 앱 입력을 검토할 근거다. 전체 HEAD·OS·설치·해석 환경까지 동일하다는 증거는 아니다. 별도 TASK-018-BUILD-PROCEDURE 파일은 없으며, [TASK-017 BUILD-PROCEDURE](TASK-017-BUILD-PROCEDURE.md)와 TASK-018 RESULT/VALIDATION을 대조했다. 과거 원시 AAB/cache/키는 다시 열지 않았다.

## 2. 고정 입력과 도구 조건

| 항목 | 현재 source/공개 보고 근거 | 후속 Linux 조건·미확인 |
|---|---|---|
| 앱 | app.json 및 android/app/build.gradle: com.justspeak.app,1.1.9(88) | 단일 Debug, ARM64. Play 제출용이 아님 |
| npm lock | lock v3,876 non-root entries,765 unique tarball URL. 전부 registry.npmjs.org HTTPS·SHA512, 누락0 | optional110·OS 제한12로 실제 설치 수는 다름. entry 수는 설치 파일/요청 수가 아님 |
| lock SHA256 | **5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997**,444,941bytes | 변경/자동 lock 재생성 금지 |
| Node/npm | 앱 exact pin 없음. RN engine은 `^20.19.4 \|\| ^22.13.0 \|\| ^24.3.0 \|\| >=25.0.0`, firebase-admin·better-sqlite3는22 이상 | 최소 취득안은 관측 image의 **Node22.23.4/npm10.9.9**를 정확히 확인해 사용. 다르면 STOP; 자동 Node/npm 설치/업그레이드 없음. 과거 Node24.15.0과는 환경 차이 |
| Expo / CLI | lock의 Expo57.0.23, nested CLI57.0.25 | 정상 npm layout으로 전체 공개 tarball 설치. 과거 선택 node_modules 복제 금지 |
| React Native/plugin | 둘 다0.86.3; android/settings.gradle에서 npm plugin includeBuild | Linux native/codegen/autolinking 미실행 |
| Hermes | compiler250829098.0.17, app/build.gradle의 `%OS-BIN%` 경로 | Linux 실행 가능성·실물 bytecode는 미검증 |
| expo-sqlite | 57.0.3, shipped Maven 입력이 과거 필요했음 | AAR를 DB로 오분류하거나 shipped build 디렉터리를 제거하지 않음 |
| Gradle | wrapper URL의9.3.1-bin, wrapper JAR46,175bytes | 아래 공식 checksum 검증 후 사용. 최신 Gradle로 자동 변경 금지 |
| JDK | TASK-018:21 runtime +17 toolchain | image의 두 JDK 경로 명시; 자동 탐지·다운로드 OFF. 실제 patch 버전 기록 |
| Android | SDK API36, Build Tools36.0.0, NDK27.1.12297006, CMake3.22.1 | 정확한 SDK package와 라이선스 범위를 별도 승인. AGP 자동 SDK 취득 OFF |
| AGP/Kotlin | 기존 공개 catalog 관측8.12.0/2.1.20. android/build.gradle은 직접 버전을 쓰지 않음 | future fresh npm catalog/실제 해석 결과 재확인. 이번 node_modules 조사 없음 |
| 공개 Android library | Billing9.1.0, Integrity1.6.0, AppUpdate2.1.0, Firebase BOM34.7.0, Credentials1.3.0, GoogleID1.1.1 | library 취득과 Firebase 비밀·계정·실결제 접근은 별개 |

[Node22.23.4 공식 보안 릴리스](https://nodejs.org/en/blog/release/v22.23.4)를 확인했다. Node20은 전체 lock 조건에 맞지 않는다. Node22/npm10 선택은 불필요한 추가 도구 취득을 줄이려는 설계이며 프로젝트 실행 검증 결과가 아니다.

[Gradle Java 호환표](https://docs.gradle.org/current/userguide/compatibility.html)는 Java21 runtime을 지원하는 범위를 설명하고, [AGP8.12 문서](https://developer.android.com/build/releases/agp-8-12-0-release-notes)는 JDK17·Gradle8.13 최소/API36 조건을 제시한다. 이 일반 조건만으로 모든 Expo plugin과 Gradle9.3.1 조합을 인증할 수 없다.

### Wrapper 무결성과 실행 진입점

tracked wrapper JAR SHA256 **b3a875ddc1f044746e1b1a55f645584505f4a10438c1afea9f15e92a7c42ec13**은 [공식9.3.1 checksum 목록](https://gradle.org/release-checksums/)과 일치했다. 같은 공식 목록의9.3.1-bin ZIP SHA256은 **b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06**다. ZIP을 실제 취득하거나 검증한 것은 아니다.

현재 wrapper properties에는 distributionSha256Sum이 없다. 앱 소스를 바꾸지 않는 후속 최소안은 승인된 공식9.3.1-bin ZIP을 새 runner tool 영역에 취득·위 SHA로 검사하고 **배포본의 bin/gradle**을 사용하는 것이다. wrapper JAR을 실행한다면 checksum 고정을 별도로 구현해야 한다. checksum 없는 wrapper 다운로드로 조용히 대체하지 않는다. [Wrapper 검증 문서](https://docs.gradle.org/current/userguide/gradle_wrapper.html)를 근거로 하며 현재 문서는9.3.1 이후 버전이므로 최신 옵션을9.3.1에서 검증했다고 쓰지 않는다.

tracked `android/gradlew` mode는100644다. Linux에서 이를 택할 경우 `bash ./gradlew` 또는 별도 mode 변경 승인이 필요하다. Windows 짧은 경로 property는 선택 사항이고 `.exe`, cmd, C 드라이브, TASK-026 native launcher는 CI에 가져오지 않는다. 권장안은 공식 배포본 launcher와 앱의 기존 Gradle graph만 사용한다.

## 3. 새 공개 취득 범위와 runner 자원

| 입력 | 허용 후보 출처·검증 | 현재 수량/전송량 |
|---|---|---|
| 앱/검증 helper | 승인 source SHA의 검토된 Git blob allowlist·별도 digest. 로컬 파일 upload 없음 | 정확한 후속 allowlist 아직 미작성. TASK-025의 Windows14,918파일을 재사용하지 않음 |
| npm | registry.npmjs.org의 lock765 unique URL와 SHA512, 고정 npm ci | 실제 OS 적용 subset·압축 전송량 **UNKNOWN** |
| Gradle9.3.1-bin | services.gradle.org 공식 배포와 검토된 공식 redirect, 위 SHA256 | 공식 index 표시 **130.69M**; 표기 단위를 실제 전송 bytes로 확정하지 않음 |
| Maven/plugins | Google Maven, Maven Central, Gradle Plugin Portal, 선언된 JitPack 및 검토된 redirect. URL/coordinate/version/digest 기록 | 전체 graph·정확한 파일 수/bytes **UNKNOWN**, tracked verification-metadata/Gradle lock 없음 |
| Android 도구 | Google SDK repository의 `ndk;27.1.12297006`, `cmake;3.22.1`; 설치 목록과 repository metadata 대조 | 압축 전송량 **UNKNOWN**. 플랫폼36/Build Tools36.0.0은 image 존재 확인 우선 |
| JDK/Node/npm | 지정 image에 포함된 확인 가능한 도구만 사용 | 이 최소안에서 별도 도구 다운로드0. 요구 버전 부재면 STOP |
| AAB 검사 | 빌드가 선언 의존성으로 취득한 bundletool/runtime 또는 별도 승인·고정된 공식 검사 도구 | 실제 resolved version/closure 미확인, 누락 시 검증 미완료로 보고 |

공식 근거: [Gradle 배포 index](https://services.gradle.org/distributions/), [Android sdkmanager](https://developer.android.com/tools/sdkmanager), [npm ci](https://docs.npmjs.com/cli/v10/commands/npm-ci/), [Gradle 의존성 검증](https://docs.gradle.org/current/userguide/dependency_verification.html). checksum이 맞아도 lifecycle/plugin 코드의 무해함을 보증하지 않는다. 기존 TASK-018 cache958MB는 전송량 견적이나 CI 입력으로 사용하지 않는다.

최소안의 npm 준비는 **npm ci --ignore-scripts --no-audit --no-fund**로 한정한다. lock은 hasInstallScript3개를 표시하지만 이것이 lifecycle의 완전한 목록은 아니다. 필요한 생성/native 입력이 없으면 실패를 보고하고 일반 install/rebuild 또는 scripts 허용으로 재시도하지 않는다. 따라서 이 선택에 따른 빌드 완결성은 UNKNOWN이다. lifecycle 허용이 필요하다고 판명되면 package·명령·취득 출처를 검토한 새 승인이 필요하다.

공식 이미지 목록의 현재 관측은 Ubuntu24.04 image20261026.354.1에 Node22.23.4/npm10.9.9, JDK17.0.21+9/21.0.13+9, SDK36rev2/Build Tools36.0.0이다. Windows2025 image20261021.299.1도 주요 도구는 있으나 두 목록 모두 정확한 NDK27.1.12297006·CMake3.22.1이 없다. [Ubuntu 목록](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md), [Windows 목록](https://github.com/actions/runner-images/blob/main/images/windows/Windows2025-Readme.md). image는 갱신되므로 이 관측은 미래 job 설치 보장이 아니다.

TASK-026의 사전18GiB/잔여8GiB 기준을 문서상14GB 표준 runner에 적용해 통과했다고 할 수 없다. **CI 전용 제안**은 시작 free12GiB 이상, 신규 도구·cache·출력 합10GiB 이내, 진행 free2GiB 이상, 단일 job60분·Gradle workers2다. 이는 새로 승인해야 할 운영 상한이며 실제 peak를 입증한 수치가 아니다. 디스크 표기상 여유가 좁고 npm/NDK 전송량도 미확정이므로 첫 runner preflight에서 부족하면 취득/빌드 전에 종료한다. 기존 image 소프트웨어를 삭제해 공간을 만들거나 larger runner로 자동 전환하지 않는다. 메모리/OOM 가능성도 미검증이다.

## 4. 비용과 사용자 확인 동선

2026-11-02 [공식 요율](https://docs.github.com/en/billing/reference/actions-runner-pricing)은 private 표준 x64 Linux $0.006/분, Windows $0.010/분이며 job별 부분 분을 올림한다. **1 job60분**의 compute 정가 계산은 각각 **$0.36 /$0.60**이다. queue·빌드 성공 시간의 예측이나 최종 청구 상한은 아니다.

[현재 billing 문서](https://docs.github.com/en/billing/concepts/product-billing/github-actions)는 고정 월 minutes 대신 포함 compute credit를 설명한다: Free $12, Pro/Team $18, Enterprise Cloud $300/billing cycle. 포함 artifact 저장량은500MB/1GB/2GB/50GB이고 Packages와 공유한다. cache는 별도10GB/repo다. 초과 artifact $0.25/GiB-month, cache $0.07/GiB-month는 시간에 따라 누적된다. public 표준 compute 무료 규칙을 이 private repo에 적용하지 않는다. **실제 소유자 plan·잔여량·다른 작업 소비·지출 차단은 미확인**이다.

권장 초안은 추가 청구 **$0**, persistent cache OFF, 선택 artifact100MiB 이하/1일이다. 전량 초과 저장·30일 월 가정의 artifact 계산은 약$0.000814지만 실제 청구 예측으로 사용하지 않는다. 실행 전에 충분한 포함 credit와 저장량 및 기존 과금 차단을 확인해야 한다. timeout만으로 다른 job의 소비나 계정 지출을 제한할 수 없고 예산 알림도 차단 보장이 아니다. [예산 문서](https://docs.github.com/en/billing/how-tos/set-up-budgets). 이번에 과금·요금제·예산을 조회/변경해 실행을 활성화하지 않았다.

artifact는 명시1일 보존을 제안한다. 기본 로그/artifact 보존은90일이며 private 설정 범위는1~400일이다. artifact 설정이 run 로그 보존도1일로 줄인다는 뜻은 아니다. 로그/job summary의 보관·노출도 승인 대상이며, 이번 최소안은 저장소 전역 보존 설정을 바꾸지 않는다. [보존 설정](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository). 확인한 요율에 별도 Actions egress 단가가 제시되지 않았다는 이유로 모든 네트워크 전송 무료를 보장하지 않는다.

수동 실행은 **workflow_dispatch 파일이 default branch에 있어야** 한다. 현재는 p1-ai-quality-spike에 등록할 최소 파일 변경을 별도로 승인받아야 하며 전체 작업 브랜치 병합이나 기본 브랜치 변경은 필요 승인에 포함시키지 않는다. [공식 수동 실행](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

승인 후 사용자 동선은 GitHub 브라우저 `Actions → 검토된 workflow → Run workflow → 승인된 branch/source SHA 확인 → 1회 실행`이다. 수동 실행자는 repo write 권한이 필요하다. 결과는 run의 job/step 로그와 정제 summary에서 확인한다. artifact는 로그인과 repo read 권한이 있어야 내려받는다. [실행 기록](https://docs.github.com/en/actions/how-tos/monitor-workflows/view-workflow-run-history), [artifact 접근](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts). 모바일 웹에도 같은 동선을 제안하지만 실기기 UI 확인은 하지 않았다.

## 5. 비밀·공급망·입력 전달 경계

1. `workflow_dispatch`만 허용하고 push/PR/pull_request_target/schedule/workflow_run 및 외부 임의 ref 실행을 금지한다. 승인된 immutable source SHA만 사용한다. 단일 job·matrix 없음·재실행0, run_attempt1 검사와 concurrency는 보조 장치다. 다른 새 dispatch까지 원자적으로1회 제한하는 기능으로 과장하지 않는다.
2. GITHUB_TOKEN은 가능한 `contents: read`만, credentials 지속 저장 OFF. repo/environment secret·PAT·SSH·OIDC·packages/release/deploy 권한은 사용하지 않는다. 외부 action은 공식 origin 및 전체 commit SHA를 검토해 고정한다. dependency step에 token을 env로 전달하지 않아도 action은 github.token에 접근할 수 있으므로 최소 권한이 필요하다. [GitHub 보안 지침](https://docs.github.com/en/actions/reference/security/secure-use).
3. 전체 tracked tree는 앱 PUBLIC 집합이 아니다. 현재1,672 tracked 파일에는 artifacts499·coordination140·tests335 등이 포함된다. 후속 검토된 앱/정책/helper allowlist와 digest가 필요하다. 기존 artifacts/coordination/backup/키·로컬 ignored 자료를 CI 입력으로 싣지 않는다. 후속 승인된 공개 `TASK-027-CI-INPUTS.json` 명세만 coordination 제외의 예외이며, 필요한 공개 합성 fixture도 정확한 파일로 구분한다.
4. **sparse checkout의 작업 트리 제한만으로 Git pack에서 다른 blob이 전송되지 않는다고 보증하지 않는다.** 표준 Git의 no-checkout partial fetch/blob filter와 정확한 sparse 목록 등 최소 전달 설계를 먼저 검토한다. filter 미지원·불필요 blob 취득·allowlist 불명확이면 전체 checkout으로 대체하지 않고 STOP한다. actions/checkout 사용 시 persist-credentials:false/fetch-depth:1/clean:false를 검토하며 filter와 sparse 설정의 상호작용을 확인한다. [checkout 공식 설명](https://github.com/actions/checkout). 새 별도 복사/격리 엔진 구축을 이 문서가 승인하지 않는다.
5. 표준 hosted runner는 인터넷 접근이 가능하며 URL 목록은 방화벽 강제 차단의 실증이 아니다. npm/Gradle/plugin의 임의 코드가 source나 job metadata를 유출할 위험은 남는다. fresh VM·no secrets·고정 코드 검토로 줄이되 완전 격리라고 표현하지 않는다. 승인되지 않은 출처/credential 요구가 드러나면 종료한다.
6. 기존 Gradle guard와 기능 flag OFF를 유지한다. Firebase private config는 주지 않는다. 기존 upload/DKSoft 키 대신 **후속 승인된 ephemeral Debug 키만** 사용할 수 있다. Debug 서명도 키 생성/서명 작업이므로 별도 초안에 명시했다. 이번에는0회다.
7. 로그에 env/context 전체, token, 원시 인증 오류를 출력하지 않는다. 마스킹만으로 비밀 유출 방지를 보장하지 않는다. 업로드 허용 파일은 Debug AAB·공개 검증 JSON·정제 로그뿐이며 whole workspace/cache/.git/키는 제외한다. AAB에는 추출 가능한 앱 코드가 포함되므로 repo read 사용자에 대한 노출도 승인한다. [upload-artifact 설명](https://github.com/actions/upload-artifact).

빌드 환경의 HOME/GRADLE_USER_HOME/TEMP/Android 사용자 영역/npm·Metro cache는 새 job 영역으로 한정한다. EXPO_NO_DOTENV/NO_TELEMETRY와 번들 단계 EXPO_OFFLINE을 적용하되, 이것을 npm/Gradle의 인터넷 차단으로 혼동하지 않는다. 처음부터 Maven cache가 없으므로 승인된 Gradle 취득은 online이며 `--offline` 성공을 약속하지 않는다. 단일 `:app:bundleDebug`, ARM64, `--no-daemon --no-configuration-cache --no-problems-report`, 두 JDK 명시 및 자동 JDK/SDK 다운로드OFF를 제안한다. 실제 명령은 후속 구현 diff에서 검토하며 Windows TASK-026 helper를 그대로 실행하지 않는다.

## 6. 실제 실행 전 해소할 조건

| 조건 | 지금 상태 | 실행 전 필요한 결정/증거 |
|---|---|---|
| 기본 브랜치 workflow 등록 | 파일 없음, 작성/수정 미승인 | default branch의 최소 diff·action SHA·수동 trigger 검토 |
| 공개 source 전달 | 후보 SHA는 고정, 전체 allowlist·전송 경계는 미작성/미검증 | 불필요 Git blob/자료를 포함하지 않는 입력 명세와 digest |
| npm lifecycle | frozen lock 존재, scripts OFF 완결성 UNKNOWN | 이 제한으로 1회 시험 승인; 누락 시 추가 실행 없이 보고 |
| 정확한 도구 | image 관측만 있음; NDK/CMake 부재 | 허용된 두 SDK 취득과 라이선스, JDK/Node 버전 및 경로 확인 |
| 비용/공간 | 실제 계정 quota·과금 차단·runner free UNKNOWN | 추가금0 조건 확인과 새 CI 디스크 한도 승인 |
| Debug/AAB 검증 | 과거 Windows 성공, 현재 Linux 미실행 | 단일 bundleDebug exit0와 실물 AAB 검사. 검사 도구 누락도 미완료 |

현재 코드에 CI를 위해 반드시 바꿔야 할 앱 기능·서명 guard는 발견하지 못했다. 후속 변경 후보는 workflow와 공개 입력 명세, 그 안의 도구 pin/검사뿐이다. wrapper를 직접 실행하도록 선택을 바꾸면 android/gradle/wrapper/gradle-wrapper.properties의 checksum 정책을 별도 검토해야 한다. 앱/lock/Gradle guard를 편의상 고치거나 release 경로를 열지 않는다.

## 7. 최소 사용자 승인서 초안 — 아직 승인 아님

아래는 사용자/ChatGPT가 구현 diff와 선행 조건을 검토할 때 사용할 **DRAFT / NOT_APPROVED** 문안이다. 이 파일의 작성·push는 다음 행위를 승인하지 않는다.

> **대상:** guinevere-dk/just-speak의 TASK-027 후속 독립 Debug 시험. TASK-026은 HOLD 유지.
>
> **파일 변경:** 기본 브랜치 p1-ai-quality-spike에 검토된 `.github/workflows/task027-debug-aab.yml` 한 파일과 필요한 공개 입력 명세 `coordination/reports/TASK-027-CI-INPUTS.json`만 추가하는 범위를 승인한다. 전체 개발 브랜치 병합·기본 브랜치 변경·앱/lock/서명 정책 수정은 승인하지 않는다. 실제 YAML/action 전체 SHA와 입력 명세 digest를 실행 전 검토 기록에 고정한다. 해당 값이 미확정이면 dispatch하지 않는다.
>
> **source:** 앱 기준 SHA `859b9c3e84fd6a8897b5c440f212b876206637fb`, lock SHA `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`의 검토된 공개 입력만 GitHub의 새 runner로 전달한다. 최신 branch HEAD 자동 선택, 전체 tracked archive, 로컬 cache·AAB·기존 키·개인 자료 전송은 불허한다. 전달 방식이 다른 blob까지 노출하는지 불명확하면 중단한다.
>
> **실행 한도:** 표준 x64 ubuntu-24.04 VM의 수동 job 최대1회,60분, matrix 없음. preflight 실패도 그 job 횟수에 포함한다. `:app:bundleDebug` 호출 최대1회이며 실패 후 재실행/다른 OS·root·larger runner/추가 task로 전환하지 않는다. Gradle workers2, 성공 검증 도구 명령은 같은 job 안에서만 허용한다. Node22.23.4/npm10.9.9와 JDK17/21을 확인하고 부재·불일치면 자동 교체 없이 중단한다.
>
> **공개 취득:** 고정 lock의 npm 공개 tarball을 npm ci --ignore-scripts로 새 cache에 취득하는 것, 공식 Gradle9.3.1-bin의 명시 SHA 검증 취득, 선언된 공개 Maven/plugin 의존성, Google의 정확한 NDK27.1.12297006·CMake3.22.1 취득과 필요한 라이선스 수락만 허용한다. 미래 취득 대상/redirect는 검토된 출처 목록으로 제한한다. 플랫폼36/Build Tools36.0.0 및 JDK/Node가 없다면 이 초안에서는 추가 설치하지 않는다. lifecycle scripts 재활성화·sdk 자동 취득·구버전 cache 재사용은 불허한다. 총 전송량과 cold graph는 아직 미확정이라는 제한을 수용하되 다른 출처 요구 시 중단한다.
>
> **비용/용량:** 추가 유료 청구 상한$0. 실행 직전 포함 compute credit·공유 저장공간 여유 및 기존 초과 과금 차단을 확인할 수 있을 때만 시작한다. 결제수단/요금제/paid cache/larger runner/과금 활성화는 불허한다. CI 전용 free12GiB 시작·신규 사용10GiB 상한·free2GiB 유지 기준을 승인한다. 미달이면 기존 자료/runner 이미지 삭제 없이 중단한다. timeout은 계정 지출 상한 보장이 아님을 확인한다.
>
> **Debug 키·출력:** 새 runner 내부 disposable Android Debug 키1개 생성 및 해당 Debug AAB 서명만 허용한다. 기존 실제 키/DPAPI/Play/Firebase secret은 불허한다. 성공 시 Debug AAB·검증 JSON·정제 로그 합100MiB 이하를 같은 private repo Actions artifact로 최대1회 업로드하고 retention1일로 설정하는 범위를 승인한다. 실패 시 AAB 성공으로 게시하지 않고 정제된 실패 증거만 같은 한도 안에서 보존한다. run 로그는 현재 저장소 보존 정책에 따라 GitHub에 저장되며 artifact1일과 별개다. whole workspace·cache·키 upload와 기존 artifact 삭제는 불허한다. 새 ephemeral runner의 플랫폼 자동 회수만 허용한다.
>
> **보안·중단:** contents:read만, repo/environment secrets·PAT·SSH·OIDC 없음, push/PR/schedule 자동 실행 없음. 최소 입력과 코드 검토를 적용하되 표준 runner의 인터넷 접근·공급망 위험이 완전 차단된 것은 아님을 확인한다. 입력 drift·비밀/미승인 출처 요구·공간/비용 불명확·build/검증 실패면 자동 우회/재실행 없이 결과를 REVIEW로 보고한다.
>
> **제외:** Play/Release 키와 서명·게시·운영·실계정/결제/기기·TASK-026 native/ACL/복사·기존 파일 삭제는 승인하지 않는다. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH를 유지한다.

성공 판정은 **해당 source의 Debug AAB만** 대상으로 한다. Gradle exit0 외에 binary manifest의 package/1.1.9(88)/debuggable, AAB SHA·size, JS bundle/Hermes magic, ARM64 .so, 새 Debug 인증서와 각 검증 로그가 필요하다. 단순 파일 존재나 일반 ZIP 목록만으로 통과시키지 않는다. Play 출시·실기기 QA·계정·결제·운영 검증은 여전히 별개다.
