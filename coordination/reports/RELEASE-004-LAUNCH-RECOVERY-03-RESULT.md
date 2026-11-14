# RELEASE-004-LAUNCH-RECOVERY-03 — REVIEW

> 최신 로컬 실행: [LOCAL87 REVIEW](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-RESULT.md). 사용자 승인된 기존 입력으로 internalPlayRelease 서명 빌드1회를 실행했으나 새 캐시의 transform-api 참조 오류로 종료했다. 이번 준비 변경의 직접 원인과 미적용 최소 보정안을 공개 증거로 확인했다. 시도1/1 소진·AAB0·재실행0·키/원본 불변. 기존 모든 이력은 아래 보존한다.

> 이전 성공 빌드 대조 결과: [BUILD-COMPARE REVIEW](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-RESULT.md). run6은 Android 설정·native 도구5개 실행 검사를 통과했으나 VM 여유 공간 보호선에서 중단됐다. Gradle1회·217.498초, AAB0. 이전 결과는 아래에 그대로 보존한다.

> 이전 재시도 결과: [BUILD-RETRY REVIEW](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-RESULT.md). run5에서 이전 권한 문제를 넘었으나 Gradle1회 exit1·AAB0. 실제 원인 요약 누락을 수정했고 출시 HOLD를 유지한다. 아래는 이전 세션의 보존 기록이다.

**결과: BLOCKED / 실제 비서명 Release AAB 미확보.** 공개 입력만 받는 새 Linux VM에서 OS·프로세스·네트워크 경계와 npm 설치를 검증하고 Gradle까지 실행했다. 그러나 Foojay 1.0.0 플러그인 marker 해석에서 실패했다. 원인 세부 정보가 충분하지 않아 네트워크·인증서·repository 또는 plugin 문제 중 하나로 단정하지 않는다.

`AAB_READY=false / PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false`. L1~L5 BLOCKED, L6 UNKNOWN, 해제 **0/6**. 테스트 통과를 AAB 확보나 출시 PASS로 처리하지 않는다. ChatGPT 검토 대기.

## 실제 진전과 실행 결과

| 실행 | workflow 등록 SHA / 결과 | npm / Gradle 시작 |
|---|---|---|
| [R1 · 43567377698](https://github.com/guinevere-dk/just-speak/actions/runs/43567377698) | `542a410a5bdcf0dc492c088d4ecafa039de7fd78` / 공식 Gradle 배포의 HTTP 307을 기존 다운로드 검사가 거부 | 0 / 0 |
| [R2 · 43568180782](https://github.com/guinevere-dk/just-speak/actions/runs/43568180782) | `94aa1b344db143d7b438a78094f1892898f57f23` / 정상 Linux NDK 헤더를 casefold 중복으로 잘못 거부 | 0 / 0 |
| [R3 · 43569453784](https://github.com/guinevere-dk/just-speak/actions/runs/43569453784) | `f0902af593e735feabb85bc9d9c6934ac30c6c34` / 격리 PASS·npm exit0, Gradle exit1. GitHub 최종 상태 cancelled, 실행 영수증 BLOCKED | **1 / 1** |

- R3 Gradle: **2026-11-14 07:07:49.122650~07:08:12.937444 UTC, 23.815초**, `:app:bundleRelease --write-verification-metadata sha256` 관측 호출. 실제 호출은 전체 승인 **1/2**, 엄격 재빌드 0회, AAB 0개다. CI 준비 실행 3회와 Gradle 시작 1회를 구분한다.
- 실제 오류: `org.gradle.toolchains.foojay-resolver-convention:org.gradle.toolchains.foojay-resolver-convention.gradle.plugin:1.0.0`을 Plugin Repositories에서 해석하지 못함. 후속 “root project is not yet available” 두 오류는 함께 관측했으나 독립 원인으로 확정하지 않는다. 원문 로그는 공개하지 않았고 SHA256 `271833fddcfad52b851baf7173b7190cbe1dfe34d495ceffb2c73d13c27adbcb`와 비식별 요약을 보존했다.
- 동시에 누적 저장량 검사 결함을 발견해 **07:08 UTC에 수동 취소를 요청**했다. 이때 실제 Gradle 호출은 이미 시작된 상태였고 영수증에는 exit1·23.815초가 기록됐다. “Gradle 호출 전 취소”로 보고하지 않는다. 결과 artifact 업로드는 성공했다.
- npm·Gradle 각각 종료 시 **잔여 컨테이너 프로세스 0**, 최종 `stopped=true`. source 389개와 npm 파일 28,853개의 해시·인벤토리가 실행 전후 동일했다.
- 실제 release dependency graph, component/edge/variant 수, 엄격 의존성 전체 검증, CMake/native 빌드, bundletool/AAB 서명 부재 검증은 **NOT_REACHED**다. 기존 Windows `0xC0000142`가 해결됐다고 주장하지 않는다.

실패 후 작은 공식 metadata만 조회했다. Plugin Portal의 정확한 Foojay1.0.0 marker POM은 **HTTP200 / 715bytes**, 좌표도 일치했다. “플러그인 버전이 존재하지 않는다”는 근거는 없다. 공식 runner 설치 코드와 Adoptium Debian 패키징은 apt Temurin의 `lib/security/cacerts`를 **`/etc/ssl/certs/adoptium/cacerts`로 연결**한다. 현재 container는 JDK 폴더만 mount하고 이 외부 경로를 제공하지 않는다. 따라서 **Java 인증서 저장소의 격리 경계 불일치가 유력한 정적 원인 후보**다. R3의 실제 symlink 상태·TLS 예외가 수집되지 않아 runtime 원인 확정은 하지 않는다. [공식 metadata 증거](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/foojay-official-metadata-diagnosis.json), [GitHub 이미지 Java 설치 코드](https://github.com/actions/runner-images/blob/main/images/ubuntu/scripts/build/install-java-tools.sh), [Adoptium 패키징](https://github.com/adoptium/installer/blob/master/linux/jdk/debian/src/main/packaging/temurin/17/debian/rules).

별개로 Foojay 구현 artifact의 공식 303 이동 경로에는 64자리 내용 식별자가 포함됐고, 기존 자체 verifier가 이를 거부하는 후속 결함도 재현·수리했다. 이는 **Gradle 자체의 R3 marker 해석 실패 원인과 다르다.** [이동 metadata](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/foojay-redirect-metadata.json)를 보존하고 정확한 공식 host·GAV·파일·내용 해시 결속을 유지했다. 작은 공식 구현 POM763bytes의 SHA256과 CDN 내용 식별자가 일치함을 확인했다. URL 해시만으로 통과시키지 않고 공개 sidecar 대조도 필수로 유지했다. [본문 해시 대조](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/foojay-cdn-pom-content-address.json) · [sidecar 응답](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/foojay-official-sidecar-response.json).

## 입력·코드와 환경

| 기준 | 보존·실행 증거 |
|---|---|
| 앱88 | `0e632c59d775e072936044d5dce247ae74fb8cc2`, `release/minimal-88-20261103` |
| runner 원본 | `b48b187cc959e177dea71d8363c3daacdee7bfad` |
| 서버 후보 | `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` |
| R1 구현 | `7f8a2f93ece64b391abfb2dbd3c47656ac472215` |
| R2 수리 | `92055dd86bfed29deabd8b65a844e782a4c3c131` |
| R3 실행 구현 | `d4f327fe611f18a0d6ba5337fe38188ed3f8ee96` |
| 사후 보완 구현(미실행) | `f6af4af723f9ad0d4fb63746f77ade2206421f0f` / 8파일, 실제 CI·Gradle 재실행0 |
| R3 공개 입력 명세 SHA256 | `1cd242be115f643d9ed2dcd816538caa581485f8235e59dfd96a9e88a1b63f86` |
| R3 workflow SHA256 | `6177bc4ad545074093c9eed11d8bf380377e31dae6005a30e9f9a3405b1e56a2` |

새 `scripts/launch_recovery03/`와 해당 합성 테스트만 구현했다. 준비 VM에서 공개 Git 입력 **389개 + 제어 파일 7개**를 선별·해시 검증해 별도 실행 VM으로 보낸다. 실행 VM에는 저장소 checkout과 인증정보를 전달하지 않는다. 기본 브랜치 `p1-ai-quality-spike`에는 진단·후보용 수동 workflow **한 파일만** 등록했다. 기존 workflow나 branch 보호 정책은 변경하지 않았다.

R3 실행 VM은 GitHub-hosted `ubuntu-22.04`, container는 고정 Ubuntu 24.04 image digest다. UID10001, read-only root, capabilities 제거, no-new-privileges, 별도 PID/IPC/cgroup, 공개 작업·도구 mount allowlist, 자격증명 없는 최소 환경을 실제 inspect와 canary로 확인했다. host/private/link-local/multicast IPv4 및 IPv6 접근을 제한하고 host listener 접근 거부를 확인했다. **공개 HTTPS/DNS는 가능하며 전체 공식 도메인 allowlist나 byte 단위 커널 quota가 강제된 것은 아니다.** 신뢰한 host controller만 root이고 npm/Gradle은 비특권 container다. GitHub 이미지·host 도구 공급망 위험도 남는다.

공식 Gradle 9.3.1 배포의 지정된 GitHub release asset 이동만 허용하면서 기존 SHA256을 유지했다. NDK의 정확한 중복은 0개, 대소문자만 다른 정상 경로는 8쌍이었다. 대상 Linux 파일시스템에서 `case-a`/`case-A`를 배타적으로 만들고 서로 다른 inode·내용을 확인한 뒤 해당 경로를 허용했다. 경로 탈출·정확한 중복·위험 링크는 계속 거부한다.

Gradle/SDK/NDK/build-tools/CMake **5개 공식 배포본 총 952,938,976 bytes**를 고정 크기와 공식 checksum으로 대조했다. SDK는 공식 SHA1 및 관측 SHA256을 구분하며 독립 publisher 서명 검증으로 과장하지 않는다. npm lock의 공개 tarball **876개**는 SHA512 SRI가 있고 `npm ci --ignore-scripts --no-audit --no-fund --fetch-retries=0`가 성공했다. 새 Maven pin은 채택하지 않았다. 기존 **818 artifact / 821 pin / 대안 3개** 정책은 그대로다. Gradle 생성 metadata를 신뢰 정책으로 사용하지 않았다.

공개 복사본에만 `build.gradle`, `dksoft-signing.gradle`, `local-fast-development.gradle`의 정확한 비서명 예외를 적용했다. 변경 전후 SHA·역변환 원문 일치를 [source 증거](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/run3/source-integrity.json)에 기록했다. 목표 variant는 **`UNSIGNED_DEFAULT_FEATURES_DISABLED`**, 패키지 `com.justspeak.app`, 1.1.9(88), ARM64/Hermes, 계정·결제·AI 등 10개 flag false다. 이 후보는 기능이 활성화된 signed Internal Play 후보와 동일하지 않다. 앱88·runner·서버 원본은 불변이다.

## 자원·비용과 발견한 결함

| 항목 | 확인 결과 |
|---|---|
| 새 TASK 시간 | 시작 05:45 UTC, 전체 종료 한도 07:45 UTC(120분), 원격 실행 종료 07:08:15 UTC. 최종 검증·제출 시간은 최종 검증 증거에 기록 |
| Gradle | **1/2**, 23.815초 / 호출당 20분 이내. 나머지 1회를 자동 사용하지 않음 |
| 원격 수신 차감 | 세 실행 합계 **4,601,940,205 bytes**, 이전 차감분을 제외한 각 새 VM의 물리 RX·준비 여유분을 승계 |
| R3 마지막 수신 | **6,112,937,178 bytes**: 당시 로컬 RX·이전 VM·향후 로컬 512MiB reserve 포함. 정확한 파일 다운로드 크기와 동일하지 않음 |
| 종료 후 수신 관측 | 07:19:48 UTC 실제 로컬 물리 RX **1,146,669,392** + 원격 차감 **4,601,940,205** = **5,748,609,597 bytes**. 로컬 다른 프로세스의 수신도 포함한 보수적 값. 향후 reserve를 포함한 위 R3 수치와 구분 |
| R3 저장량 표본 | **4,586,222,563 bytes**(작업·새 이미지·64MiB reserve). R1~R3 종료 표본 합계 **5,856,080,275 bytes** |
| 저장 한도 판정 | **전체 누적 10GiB 준수 입증 불가.** 기존 검사기는 VM별 사용량만 측정했고 이전 VM 사용량을 누적하지 않았음. 종료 표본 합계는 전체 peak/중간 이미지 사용량 증거가 아님. 실제 초과를 확인한 것은 아니나 PASS 처리 불가 |
| R3 볼륨 여유 | 시작 **14,570,242,048 bytes**, 마지막 **9,837,584,384 bytes**, 기록된 실행 표본은 8GiB+128MiB 이상. `/mnt`와 `/tmp`는 같은 volume, 별도 대용량 디스크가 아님 |
| 비용 | 07:11 UTC UI **billable $0**, 포함 $12 중 $0.37 사용. 사전 $0.31→$0.37, 차이는 계정 전체 관측이며 정확한 task별 청구액으로 단정하지 않음. 예산 $0·유료 차단 유지, 설정 변경0. 청구 집계 지연 가능 |
| CI 시간 | R1 39초 / R2 106초 / R3 154초. timing API billable milliseconds는 모두0, actual Gradle 시간과 별도 |

종료 이후 보완에서는 이전 VM 저장량·Gradle 호출 수를 명세에 결속하고, 불완전한 과거 계측으로 다음 VM 실행을 승인하지 않도록 한다. 오류 요약과 중단 영수증도 보완한다. JDK17/21의 공개 인증서 저장소가 해당 read-only 도구 mount 안의 읽을 수 있는 일반 파일인지 **경로·metadata만** 검사하는 사전 관문을 추가했다. 실제 인증서 본문·개인키를 읽거나 복사하지 않는다. **이 보완은 합성 검증만 하며 R3에서 이미 실행·검증됐다고 소급 주장하지 않는다.** 실행 코드와 사후 보완 코드의 SHA를 분리한다. SIGTERM/SIGINT 기록은 best effort이며 SIGKILL에서도 영수증이 보존된다고 보장하지 않는다.

최종 관련 회귀 **182 PASS / 0 FAIL / 0 ERROR / 0 SKIP**, 15.748초. 실행기46·격리61·비서명 복사21·공식 검증23·workflow31개다. 최초 제한된 임시 디렉터리에서는 179개 중 합성 hardlink 생성 1건이 Windows 권한으로 거부됐다. 이를 제외하거나 테스트를 약화하지 않고 정상 테스트 권한에서 전체를 다시 통과시켰다. [정확한 시험 기록](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/final-test-validation.json).

`npm run workspace:check` PASS: 기준 작업공간·협업 브랜치·1.1.9(88)·배포 계보 확인. Python 구문·`git diff --check`·변경 파일 범위·민감정보 검사 PASS, 원본 3개 ref SHA 일치. 합성 비밀문자열은 테스트에만 있고 실제 키·개인 절대경로·임시 서명 URL은 공개 증거에 포함하지 않았다. 사후 보완은 `f6af4af723f9ad0d4fb63746f77ade2206421f0f`이며 **실제 R3 실행 SHA와 다르다**. [최종 검증·시간 기록](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/final-validation.json)은 07:30:12 UTC, 시작 후 6,312.372초로 전체120분 이내다.

## 단일 최우선 차단과 최소 후속 범위

**최우선 기술 차단은 Foojay 플러그인 해석 실패의 정확한 원인을 분류하지 못해 엄격 AAB 경로를 이어갈 수 없다는 점이다.** 출시 전체 P0는 여전히 L1 signed Internal Play 후보 부재다.

현재 fresh VM에서 다시 관측→공식 원문 대조→엄격 재빌드를 하려면 2회가 필요한데 남은 Gradle 승인은 1회다. 이전 VM 저장 peak 증거도 불완전하다. 이를 새 VM에서 0으로 초기화하거나 자동 재시도하지 않는다.

권장 다음 결정은 **별도 후속 실행 1건의 묶음 승인**이다: 같은 동결 공개 소스·키 없는 Ubuntu 격리 환경에서, CA 저장소가 자체 포함된 공식 JDK 공개 배포본의 버전·SHA를 고정하거나 검증된 공개 CA 입력을 명시적으로 제공하는 최소 경로를 선택한다. 보호 키 저장소나 호스트 개인 인증서를 복사하지 않는다. **Gradle 전에** 실제 Java HTTPS로 정확한 Plugin Portal marker·공식 CDN/Central 접근과 인증서 경로를 시험하고, 비식별 실패 범주를 보존한다. 그 환경을 유지해 관측+공식 대조+엄격 빌드 최대2회(각20분), 준비·검증·보고60분, 새 승인분 RX8GiB·저장10GiB·비용0원, 같은 볼륨 여유 기준을 적용한다. 이번 03의 실제 **1/2·계측 한계·실패 기록은 그대로 보존**하고 새 승인 여부를 별도로 기록해야 한다. 추가 권한 없이 지금 시작하지 않는다. 실패 원인이나 자원 조건이 해소되지 않으면 AAB 전에 중단한다. 서명·Play·운영·기기는 이 제안에도 포함하지 않는다.

## 보호 범위와 증거

- signed AAB 승인 **0/1**, RECOVERY-02 a3 **0/1 HOLD**, 기존 추가 batch2/3·과거 영수증 불변. TASK-026/028·Track B HOLD.
- P12·암호·DPAPI·Firebase 보호 입력·운영 DB·사용자 녹음·기존 cache·Flip5/AVD 접근/변경0, 서명·Play·Render·유료 AI·실결제0, 기존 파일 삭제0.
- [증거 색인](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/evidence-index.json), [실행·회계 대조](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/run-accounting.json), [R3 실제 영수증](RELEASE-004-LAUNCH-RECOVERY-03-EVIDENCE/run3/execution-receipt.json), [출시 현황표](../RELEASE-004-LAUNCH-GATES.md).
- 결과 artifact ZIP SHA256: R3 `834c37586726e30fa4e344f52f1c9a7d59595b30725ce3bf426ff27572a240b8`. GitHub digest와 다운로드 bytes를 대조했다. 원본 로컬 증거는 보존하고 공개 적합한 영수증만 Git에 기록했다.

최종 상태는 **REVIEW**이며 Codex의 최종 PASS가 아니다. 다음 TASK를 발행하거나 시작하지 않는다.


## 2026-11-14 사용자 “좋아. 빌드해” 후속 REVIEW

[별도 후속 빌드 결과](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RESULT.md): 새 세션 Gradle1/2·24.095초 exit1, Java17/21 공식 HTTPS PASS 후 Gradle9 프로젝트 폴더 권한에서 중단. AAB0. 최소 권한 수정 `12358450273c6206f5eae01c779ff85d6121c1c0`와206회귀 PASS, 실제 수정 후 재실행0. 이전 본문과 이력은 보존하며 최신 상태는 후속 보고서를 따른다.
