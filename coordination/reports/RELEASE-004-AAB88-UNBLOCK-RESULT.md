# RELEASE-004-AAB88-UNBLOCK — RESULT

2026-11-07 KST · **REVIEW / PARTIAL / AAB_READY=false / PRODUCTION_NO_GO**

정적 검사기의 실제 결함을 재현하고 독립 검사기·회귀 테스트를 구현했다. **64개 테스트 모두 통과**했으며 기존 공개 BOM과 npm 아카이브에도 적용했다. 실제 release runtime 그래프와 완전한 빌드 입력은 아직 없다. **다음 최우선 차단 원인은 승인된 그래프 진단을 안전하게 실행할 수 있는, 통제가 입증된 일회용 OS 격리 실행 대상의 미확보**다. 같은 Windows Sandbox/WSL 검사는 반복하지 않았으며 Gradle은 호출하지 않았다.

## 기준·구현 커밋

- 최신 사용자 메시지 `RELEASE-004-AAB88-UNBLOCK`을 실행 근거로 삼았다. 원격 협업 HEAD `20ddb6c79b5e3b1ef724e08fb824c7bff73bb99e`와 로컬이 동일하고 깨끗함을 fetch 후 확인했다. 원격 CURRENT에 아직 이전 작업이 남아 있다는 이유로 새 사용자 지시를 보류하지 않았다.
- 구현 브랜치: **`codex/release004-aab88-unblock-20261107`**. 깨끗한 기존 runner 작업 폴더를 재사용하여 동결 runner SHA에서 새 브랜치를 만들었다. 새 전체 worktree/캐시 복사 없음.
- 구현 커밋: **[`7eccf3ac5fd4b87c376062c680013f14806c4ac2`](https://github.com/guinevere-dk/just-speak/commit/7eccf3ac5fd4b87c376062c680013f14806c4ac2)**. 기존 파일 수정 0, 독립 검사기·사용법·테스트 10파일 추가. 일반 push 완료.
- 앱88 `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`, 기존 runner `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 보존.
- 결과보고서와 CURRENT는 협업 브랜치에 별도 문서 커밋으로 제출한다. 구현 브랜치를 동결 release 브랜치나 협업 브랜치에 병합하지 않는다.
- [서명 경로 PASS](RELEASE-004-PLAY-SIGNING-ROUTE-PREFLIGHT-RESULT.md)는 재사용했다. 키 탐색·인증서 조회·P12/암호/DPAPI 접근·개인키 서명 추가 실행 0.

## 가장 먼저 확정한 직접 코드 차단 원인

동결 `Assert-PlayMavenClosure`는 POM의 `.//dependency` 전체를 읽어 `dependencyManagement` 안의 버전 제약까지 설치 의존성으로 만들며, 모든 published variant의 dependency를 합친다. parent/constraints/available-at를 거절하고 POM-only publication에도 artifact를 요구한다. 이는 현재 검사기의 입력 모델 결함이며, 공개 파일을 더 취득한다고 해결되지 않는다. 과거 실제 Gradle exit1의 원인까지 이것이라고 단정하지 않는다.

최소 합성 POM에서 기존 descendant selector는 **Auth 선언1 + BOM 제약24 = 잘못된 edge25**를 만들었다. 새 검사기는 **runtime 선언1 / 제약24**로 분리했다. 보존된 실제 Firebase BOM34.7.0에서는 **runtime 선언0 / 제약24**를 확인했다. 다른 Firebase 제품23개를 검사 통과용으로 추가 요구하지 않는다.

Maven dependency management는 버전 관리와 실제 dependency 선언을 구분하며, Gradle은 variant 속성에 따라 선택한다. 정적 선언을 실제 선택 결과로 올리지 않는 것이 이번 변경의 경계다. [Maven 공식 규칙](https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html), [Gradle variant 규칙](https://docs.gradle.org/current/userguide/variant_aware_resolution.html), [Gradle constraint 규칙](https://docs.gradle.org/current/userguide/dependency_constraints.html). Gradle current 문서는 개념 근거이며 9.3.1 실행 검증으로 표현하지 않는다.

## 실제 변경 파일과 해결 범위

코드와 사용법은 [구현 커밋의 검사기 디렉터리](https://github.com/guinevere-dk/just-speak/tree/7eccf3ac5fd4b87c376062c680013f14806c4ac2/scripts/aab88_public)에 있다.

| 파일 | 실제 구현 |
|---|---|
| `scripts/aab88_public/maven.py` | 공개 XML 문자열만 받는 제한적 분석기. 직접·상속 dependency, dependencyManagement, parent/BOM, 속성, type/classifier, scope/optional, edge별 exclusion을 구분. parent/BOM은 명시 문자열 맵만 참조하며 파일·URL lookup 없음 |
| `scripts/aab88_public/graph.py` | 명시된 published variant만 검사하고 constraints를 별도 보존. 선택값이 없으면 `NEEDS_GRADLE_SELECTION`/exit2. 기존 공개 probe JSON의 source/configuration/count/reference/constraint 구분을 검증하되 실행 진위·artifact 완결은 별도 |
| `scripts/aab88_public/inputs.py` | 여러 승인 공개 root의 명시 파일을 읽기 전용으로 대조하고 상대 목적지 계획 생성. traversal/reparse/link/hardlink/민감 파일명/충돌 거부. 개별 npm archive의 정확한 registry URL·고정 SHA512 SRI·package identity·alias·tar 경계·크기 검증 |
| `scripts/aab88_public/cli.py`, `__init__.py` | hash에 결합된 `pom/module/graph/npm/plan` CLI. npm은 동결 lock SHA256에 고정. 고정 오류 코드, 제한된 입력 크기, 다운로드·외부 프로세스·Gradle 호출 없음 |
| `scripts/aab88_public/README.md` | 정확한 실행법, 입증 범위, 승인·호환 한계 |
| `tests/public_closure/test_{maven,graph,inputs,cli}.py` | 회귀·부정·실제 CLI 경계 테스트 64개 |

기존 wrapper/Job helper/Gradle 정책/앱 기능·버전·의존성·lock·Firebase 설정은 수정하지 않았다. **새 검사기는 기존 wrapper에 자동 연결되지 않는다.** 검사 통과용으로 frozen runner의 manifest/source allowlist/고정 경로를 완화하지 않았다. 실제 graph가 확보되면 이를 소비할 후보 runner의 명시 schema·source binding을 별도로 검토해야 한다.

의도적 실패 유지: profiles/build/repositories/relocation/system scope, 동적 버전, parent/BOM 누락·순환, 모호한 상속 property/exclusion 및 BOM 충돌, 여러 BOM import, Gradle `available-at`/`externalVariant`, 알 수 없는 필드·불일치 source/variant는 거절한다. 이를 생략해 완결로 판정하지 않는다. 일반 Maven/Gradle resolver를 재구현한 것이 아니다. 모든 CLI 결과는 **publicClosurePass=false / AAB_READY=false**다.

## 공개 입력 실측과 테스트

기존 원본에서 아래 공개 파일만 명시 경로로 읽었다. 복사·재다운로드·추출·lifecycle 실행은 0이다.

| 입력 | 실제 검사 결과 |
|---|---|
| 동결 `package-lock.json` | SHA256 `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997` 일치 |
| Firebase BOM34.7.0 POM, 4,883bytes | SHA256 `030f2951e64c1b6377a9339b9e1e46659c4bd0dd5d00969577a52efb67c71204`, runtime0/constraints24 |
| react-native0.86.3 archive, 3,927,753bytes | lock SHA512 SRI·package name/version·tar4,575 members PASS; SHA256 `04e0ef4284ef9e2fb94075b0f98c6371d12ea1b31c2e42540a900a1e86ea46f5` |
| @react-native/gradle-plugin0.86.3 archive, 88,183bytes | lock SHA512 SRI·package identity·tar63 members PASS; SHA256 `9f1222bbd89bbb1f87e651289f10de60e59e78e03d45fcdc27435450d32a6817`. 실제 CLI에서도 exit0 |
| 위 세 공개 파일의 분리된 root | 상대 목적지 계획3개 생성·충돌 검사 PASS, 실제 배치0. 단일 경로에 존재해야만 metadata 검사가 가능하던 제약을 독립 분석 단계에서 제거 |

앞선 공개 manifest의 **765개 고유 npm archive 중 기존2개**를 새 도구로 검증한 것이다. 나머지763개의 검증 완료나 설치된876 locations의 완전성을 주장하지 않는다. 원본 캐시 전체를 탐색하지 않았다.

```text
python -B -m unittest discover -s tests/public_closure -v
64 tests / failures 0 / errors 0 / skipped 0
Python AST syntax: 9 files PASS
```

- Maven25: BOM25→1 재현, 실제 제약 분리, parent/BOM·속성·override·exclusion·scope·optional, unsupported/XXE/순환/한도·외부 I/O 금지.
- Graph19: debug/release 합산 오인 재현, 선택 부재·외부 variant·잘못된 owner/count/source·unresolved·비공개 출력 거부. constraint만으로 필수 component를 만들지 않음. 정수/boolean module 속성과 probe 문자열 속성 구분.
- Input15: 다중 root 계획·일치 SHA/SRI·tar identity, traversal·link/reparse/hardlink metadata·위장 private 입력·case 충돌·후행 payload·크기 제한. 실제 OS 링크를 만들지 않은 합성 검사이며 OS 격리 실증이 아님.
- CLI5: 실제 프로세스로 BOM 처리, 미선택 variant/누락 graph/hash·private filename 거부, 문서64개 한도에서 추가 parent 읽기 전 중단. 상대 root CLI 입력은 안전하게 거절됐고 절대 공개 root를 준 npm CLI는 통과했다.
- `npm run workspace:check`: canonical 협업 checkout **PASS**, app1.1.9(88)/release82 계보 일치. 별도 runner checkout은 canonical 위치 강제 규칙으로 **exit1**. 검사 스크립트를 완화하지 않았다.
- 독립 코드 검토에서 발견한 module 필드/타입·해시 검증과 CLI 문서 누적 읽기 한도를 보완한 뒤 최종64개 suite를 다시 통과했다. 앱/기존 wrapper는 무변경이므로 전체 앱·PowerShell native suite를 재실행하지 않았다.

## 차단 원인별 현재 상태

| 원인 | 이번 결과 | 남은 범위 |
|---|---|---|
| runner 단일 경로 계약 | **분석 단계 개선**: 기존 공개 파일3개를 서로 다른 root에서 hash 대조/계획 가능 | 실제 실행의 단일 독립 tree 배치와 frozen runner 계약은 그대로. 원본 공유/링크 실행 허용 아님 |
| Firebase BOM 관리 항목의 실제 의존성 오인 | **독립 검사기에서 해결·실제 BOM 확인** | 기존 wrapper 교체·실제 graph 소비 통합은 미실행 |
| POM parent/상속/exclusion | **제한된 모델 구현·25개 테스트** | 미지원/모호한 구조는 실패, 전체 Maven transitive mediation 구현 아님 |
| Gradle variant/release runtime | **선택·constraint 분리, graph receipt 검사 구현** | **실제 선택 그래프 없음**. synthetic JSON도 executionProven=false. available-at 등 미지원은 STOP |
| npm 개별 archive | **검증기 구현, 기존2개 실제 PASS** | 나머지763개 attestation·최종 platform별 설치 tree 완결 미확인 |
| Windows 0xC0000142 | **미해결 유지** | TASK-026 제한 토큰 Node가 JS 시작 전 실패한 기록. 실패 DLL·접근 원인은 UNKNOWN, 추가 실행0 |
| CMake/Android native | **원인 구분** | TASK-028의 정확한 `3.22.1-g37088a8` 문자열 거부 오류는 이전 R2에서 수정·도구검증 통과. 이후 Gradle exit1과 v88 최종 CMake/native 빌드 경로는 여전히 UNKNOWN |

`0xC0000142`는 DLL 초기화 실패라는 범주까지 알려주며 특정 DLL 원인을 증명하지 않는다. [Microsoft NTSTATUS](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-erref/596a1078-e883-4972-9bbc-49e60bebca55). 기존 Windows Job 합성 성공은 자손 수명 제어이며 이 오류나 OS 파일/네트워크 격리 해결과 동일하지 않다. [Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects).

기존 증거: [TASK-026 결과](TASK-026-RESULT.md), [TASK-028 결과](TASK-028-RESULT.md), [R2 검토](TASK-028-R2-CHATGPT-REVIEW.md), [CLOSURE 결과](RELEASE-004-A-CLOSURE-RESULT.md), [이전 격리 preflight](RELEASE-004-A-CLOSURE-PROBE-PREFLIGHT-RESULT.md). 이들의 실제 실패 시험을 이번에 다시 실행하지 않았다.

## STEP B — 실행하지 않은 이유와 단일 최우선 환경 선택

**GRADLE_PROBE_NOT_STARTED / 실제 release runtime graph 없음 / 기존 진단 승인0/1 유지.** 새로 입증된 OS 격리 대상·강제 통제 영수증이 제공되지 않았다. 기존 Sandbox 부재/WSL 미입증을 그대로 재검사하거나 현재 사용자 권한으로 진단을 우회하지 않았다. VM/WSL/container/CI 생성, 계정·ACL·방화벽 변경도0이다.

**권장 한 가지 선택: 공개 전용 일회용 Windows x64 VM과 게스트 밖 강제 제어 환경을 제공하거나 그 구성 작업을 승인한다.** 기존 Windows runner·Gradle bat·Winx64 package 선택을 유지할 수 있다. 기존 조건부 Gradle 진단 승인을 다시 요구하는 것이 아니라 **실제 환경과 강제 제어 증거**가 필요하다. 가용 VM·라이선스·비용은 미확인이며 무료/즉시 실행 가능이라고 주장하지 않는다.

제공해야 할 한 환경의 인수 조건:

1. 공개 OS/Node/JDK17/Gradle9.3.1/필요 SDK의 출처·SHA와 실제 VM 구성 hash. 원본 홈·소스·캐시 공유, 클립보드 공유, USB/ADB, host credentials/키/DPAPI/Firebase/DB 접근 없음. 보호 파일을 직접 읽어 시험하지 않고 비공유 설정·공개 canary의 거부 결과로 경계를 입증.
2. 게스트 밖 watchdog **900초**, 한 번 실행 후 유한 종료/자손0 증거. Job은 보조 수명 제어일 뿐 전체 격리 증거가 아님.
3. 작업 입력 반입·다운로드·변경 디스크·TEMP·로그의 **1GiB hard limit**. OS 기본 이미지에 필요한 공간과 한도 산정 범위를 사전 기록하며, 작업 payload를 기본 이미지로 분류해 한도를 임의 회피하지 않음. 새 OS 이미지·도구 준비 공간을 현재 승인 한도에서 자동 제외하지 않는다. 기존에 별도 승인된 읽기 전용 공개 기반 이미지를 재사용하는 경우에만 그 경계를 명시한다. 신규 기반 환경 준비가1GiB를 넘으면 대상·용량·비용에 대한 별도 명시 승인 또는 사용자가 제공한 준비 완료 환경 없이는 생성·반입하지 않는다. 한도를 충족하지 못하면 실행하지 않음.
4. 직접 인터넷/DNS/metadata egress를 차단하고 전용 HTTPS gateway만 허용. 기존 허용 host/path와 모든 redirect, 응답1,000건·개별128MiB·총수신512MiB를 강제. 경로를 볼 수 없는 단순 CONNECT proxy나 주기적 용량 조회만으로 PASS 처리하지 않음. 허용 도메인/경로는 아래 기존 진단 계약과 동일.
5. 플러그인 실행 전에 독립 검토된 checksum/verification metadata·public source inventory·Node archive/file attestation. 취득한 바이트의 hash를 그 자리에서 신뢰 근거로 삼지 않음. stdout/stderr 경계 및 공개 결과 정제 검증.

이 환경의 실제 검증 전에는 아래 명령을 실행할 수 없다. 신규 CI를 만들거나 TASK-026/028을 재개하는 대안은 택하지 않았다.

## 실제 AAB까지의 다음 절차 — 명령은 미실행

**1. 공개 그래프 진단 1회를 준비한다.** 위 환경을 인수한 뒤 기존 공개 소스를 독립 반입하고, 부족한 archive/tool/plugin 검증 증거를 완결한다. 소스는 고정 runner b48(제품 bytes는 앱88 0e6)로 두고, 기존 [정확한 공개 진단 예외와 init 제안](RELEASE-004-A-CLOSURE-RESULT.md)을 진단용 사본에만 적용한다. 예외는 `:app:veroryPublicClosureProbe` 하나의 task 인식뿐이다. 원본 guard·서명 정책·5개 selector·version88·ARM64를 유지한다. 새 검사기 브랜치 SHA를 runner SHA로 바꿔 끼우지 않는다.

아래는 기존 승인된 한 task의 정확한 argument 형태다. 환경 gate가 실제로 통과한 뒤 한 번만 실행한다. 원본 `.PROPOSED.txt`를 지금 실행 파일로 승격하지 않았다.

```text
<VERIFIED_GRADLE_9.3.1>/bin/gradle.bat
  --project-dir <PROBE>/source/android
  --gradle-user-home <PROBE>/gradle-home
  --project-cache-dir <PROBE>/project-cache
  --init-script <PROBE>/public-graph-probe.init.gradle
  --no-daemon --no-configuration-cache --no-build-cache --console=plain
  --max-workers=2 --dependency-verification=strict
  -Duser.home=<PROBE>/home -Djava.io.tmpdir=<PROBE>/tmp
  -PveroryPublicClosureProbe=true
  -PveroryInternalPlayAccountCanary=true
  -PveroryInternalPlayTransferWorkspace=true
  -PveroryInternalPlayAccountVerificationClient=true
  -PveroryInternalPlayAccountAiVerification=true
  -PveroryInternalPlayAccountBilling=true
  -PveroryInternalPlayVersionCode=88
  -PreactNativeArchitectures=arm64-v8a
  :app:veroryPublicClosureProbe
```

공개 전용 환경·JDK auto-download/auto-detect 비활성·정확한 JDK 경로와 허용 HTTPS 경로는 기존 계약을 유지한다: `repo.maven.apache.org/maven2/`, `dl.google.com/dl/android/maven2/`, `plugins.gradle.org/m2/`, `plugins-artifacts.gradle.org/`. 승인되지 않은 추가 호스트·도구 취득이 필요하면 STOP.

**2. 결과와 실제 artifact 완결을 별도로 검증한다.** `output/runtime-graph.json`은 최대16MiB, component4,096/edge16,384, `internalPlayReleaseRuntimeClasspath` 선택 component/variant/constraint/unresolved만 수집한다. source·runner·task·input SHA·외부 통제 실행 영수증과 함께 검토한다. `getFiles/getArtifacts/artifactView`는 호출하지 않는다. 구성 중 플러그인/included-build 실행까지 없다고 주장하지 않는다. [Gradle 9.3.1 공식 API](https://github.com/gradle/gradle/blob/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/ResolvableDependencies.java).

독립 검사기로 `python -B -m scripts.aab88_public.cli graph --root <ABS_PUBLIC_OUTPUT> --path runtime-graph.json --sha256 <REVIEWED_SHA256>`를 적용한다. 이 통과는 receipt 구조 검증뿐이다. 이어 선택된 실제 artifact, plugin/compile/native 입력, Node platform 선택과 파일 inventory, 오프라인 완결을 대조해야 한다. 미지원 metadata가 나오면 해결·검토 전 실패로 유지한다.

**3. 후보 runner 입력 계약과 native 관문을 검토한다.** 검증된 실제 graph에 기반한 schema/allowlist를 소비할 후보 runner, 명시된 물리 배치 범위, 정확한 CMake 선택·Windows native 실행·출력 보호 및 Firebase binding 확인을 별도 검토한다. frozen runner의 기존 schema에 정적 검사 결과를 넣어 PASS를 위조하지 않는다. 현재 이 단계는 미완료이므로 **지금 실행 가능한 정식 AAB 명령은 없다**.

**4. 모든 빌드 조건이 검토된 다음 단계에서만 AAB 1회를 실행한다.** 기존 wrapper의 인자는 아래 형태로 보존한다. `<REVIEWED_...>`가 실제 값으로 확정되고 해당 후보의 guard/source/manifest binding이 검토된 경우에만 의미가 있다. 이 템플릿은 현재 실행 승인이나 AAB_READY가 아니다.

```powershell
& <REVIEWED_POWERSHELL> -NoProfile -NonInteractive -File <REVIEWED_RUNNER>/scripts/buildAndroidPlayBundle.ps1 `
  -Mode Build -InternalPlayCanary -TransferWorkspace -AccountVerificationClient `
  -AccountAiVerification -AccountBilling -InternalVersionCode 88 -ReactNativeArchitectures arm64-v8a `
  -FirebaseConfigFile <APPROVED_PROTECTED_FIREBASE_REFERENCE> `
  -KeystorePath <APPROVED_EXISTING_KEY_REFERENCE> -CredentialPath <APPROVED_EXISTING_CREDENTIAL_REFERENCE> `
  -NativeBuildStagingDirectory <REVIEWED_INDEPENDENT_NATIVE_ROOT> `
  -IsolatedGradleUserHome <REVIEWED_INDEPENDENT_GRADLE_ROOT> `
  -PublicDependencyManifest <REVIEWED_EXECUTABLE_MANIFEST> `
  -ExpectedSourceSha <REVIEWED_RUNNER_SHA> -ExpectedManifestSha256 <REVIEWED_MANIFEST_SHA256>
```

예상 산출물은 `android/app/build/outputs/bundle/internalPlayRelease/app-internalPlayRelease.aab`다. 생성 후 실제 크기/SHA256·서명 및 기존 확정 upload fingerprint·`com.justspeak.app`/1.1.9(88)·Hermes·ARM64·동결 소스/입력 binding을 대조하고 raw/정제 증거를 분리 보존한다. 오류 시 재시도하지 않는다. Play 업로드·기기 설치는 이 단계에도 자동 포함하지 않는다.

## STEP C 판정과 보존 증거

| 질문 | 판정 |
|---|---|
| 공개 의존성 검증기가 정상 동작하는가 | **제한적 독립 검사기 YES**: 64회귀·실제 BOM/2archive PASS. 전체 closure 검증/기존 wrapper 교체 완료는 아님 |
| 실제 release runtime graph를 확보했는가 | **NO**, Gradle 실행0, 실제 graph0 |
| 필요 의존성의 무결성과 완전성이 검증됐는가 | **NO**, 개별 검증2archive 및 metadata 증거만, 전체/선택 artifact 미완료 |
| Android native 빌드 환경이 해결됐는가 | **미입증**, CMake 이전 version guard 수정과 native/Gradle 성공을 구분 |
| 기존 승인 범위에서 지금 v88 AAB 생성 가능한가 | **NO**, 이번 실제 빌드/서명 금지 및 선행조건 미충족 |

최종 **PARTIAL**. 기술적 진전은 BOM/parent/variant/공개 입력 검사를 실행 가능한 코드로 분리하고 실제 공개 자료와 회귀로 검증한 것이다. 가장 먼저 필요한 한 가지는 **실제 공개 전용 OS 격리 실행 환경**이며, 이후 실제 graph → 선택 입력/runner/native 관문 → 별도 AAB 실행 순서다.

- Gradle 진단 **0/1**, AAB88 빌드·서명 **0/1**, 트랙 B 백업/복원 각각 **0/1** 유지. P12 재검증·비밀 접근0; 앱/runner 원본/서버/키/Firebase/기기/Play/Render/DB 변경0. TASK-026/028·트랙 B HOLD.
- 새 구현/테스트/사용법 10파일 logical93,725bytes. 한정 증거 폴더 `artifacts/release004-aab88-unblock-20261107` 2JSON/12,349bytes 보존. 테스트 자체의 새 합성 임시 폴더만 수명 종료 시 정리했다. 기존 파일·캐시·증거 삭제0, 공개 payload 복사/추출/다운로드0, 볼륨 확보량 주장 없음. 전체 디스크/캐시 재귀·해시 감사 없음.
- `final-tests.json` SHA256 `678d22171143e3319e9ff05985ae576c4df6b17f64c19159e9b442b64e2cfe5f`; `public-input-checks.json` SHA256 `1fd0ab55a94df6c987751a98d9f55e030b63470682b12e44fad7d88fe3a7b82c`. 로컬 증거는 보존하며 키/암호/절대 개인경로를 Git에 포함하지 않는다.
- 일반 push 뒤 구현·협업 원격 SHA와 보호 branch SHA를 확인하고 REVIEW로 중단한다. 다음 TASK/CI 자동 발행 없음.

문서 상대 링크·민감정보 패턴·diff 검사 통과. 구현 커밋에서 독립 검사기/테스트 디렉터리를 제외한 전체 tracked diff는0이며 작업 트리는 깨끗하다. 보호된 세 release 브랜치의 원격 SHA도 기준과 일치한다.
