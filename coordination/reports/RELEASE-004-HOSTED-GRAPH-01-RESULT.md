# RELEASE-004-HOSTED-GRAPH-01 — RESULT

2026-11-07 KST · **REVIEW / BLOCKED / AAB_READY=false / PRODUCTION_NO_GO**

**GitHub Actions dispatch 0회, Gradle 호출 0회, 실제 graph 미확보.** 현재 무료 사용량과 초과 과금 차단은 확인했다. 그러나 실행될 Maven 플러그인·전이 입력을 사전 검증할 신뢰 기록이 없어 실행 전에 중단했다. 기존 로컬 Sandbox/WSL 조건을 다시 요구한 중단이 아니다. 사용자에게 승인된 hosted image/filesystem/network 통제 차이를 이번 작업의 전제로 수용했다.

실제 진전은 **이전 진단 설계가 놓친 두 번째 task guard를 발견하고, 두 guard의 제한적 예외 생성기를 구현·합성 검증한 것**이다. 제품 원본은 변경하지 않았고, 예외는 메모리에서만 생성했다. 사전검사만 실행하는 CI로 단일 진단 기회를 소모하지 않았다.

## 기준과 제출

| 항목 | 확인 결과 |
|---|---|
| 협업 시작 SHA | `ab6633fa220e1e1859e86b620b95ee48bc5db9d8`; fetch 후 로컬/원격 차이 0/0, 깨끗한 트리 |
| 앱88 원본 | `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2` |
| frozen runner | `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad` |
| 기존 독립 검사기 | `7eccf3ac5fd4b87c376062c680013f14806c4ac2` |
| 서버 후보 보존 | `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf` |
| 이번 코드 브랜치 | `codex/release004-hosted-graph-01-20261107`, 기존 검사기 SHA에서 분기 |
| 이번 구현 SHA | [`dad67b414676d5de7efc9eda4f48e08c6995d514`](https://github.com/guinevere-dk/just-speak/commit/dad67b414676d5de7efc9eda4f48e08c6995d514), 일반 push 후 원격 동일 확인 |
| workflow 파일 / 실행 SHA / run 링크 | **해당 없음 — workflow 생성·기본 브랜치 등록·dispatch 전 중단**. 실행 링크를 만들지 않았음 |
| GitHub 저장소 / 기본 브랜치 | private / `p1-ai-quality-spike @ 70d25af9c569f5d7f52d8dd9f64a16d196e339d2`; 원격 불변 확인 |

기존 [AAB88-UNBLOCK 결과](RELEASE-004-AAB88-UNBLOCK-RESULT.md), [CLOSURE 설계](RELEASE-004-A-CLOSURE-RESULT.md), [공개 목록](RELEASE-004-A-CLOSURE-PUBLIC-MANIFEST.json), TASK-028 비용/입력 분리 설계를 참조했다. 이전 보고서와 실행 증거를 덮어쓰지 않는다. 이번 지시는 사용자 메시지로 주어졌으며 이전 CURRENT의 REVIEW를 새 작업 금지로 오인하지 않았다.

## 실행 전에 확정한 차단 원인

**`REVIEWED_PLUGIN_VERIFICATION_INPUTS_MISSING`**

1. 동결 Git tree의 `android/gradle`에는 wrapper 파일만 있고 `verification-metadata.xml`이 없다. 기존 CLOSURE manifest의 실행용 `files/node/maven/mavenRoots`도 비어 있다. npm archive SRI와 Gradle 배포 ZIP의 hash를 Maven 플러그인 checksum으로 간주할 수 없다.
2. Gradle **9.3.1 실제 소스**의 `StartParameterResolutionOverride.dependencyVerificationOverride`는 검증 파일이 없으면 `NO_VERIFICATION`을 반환한다. 따라서 기존 제안의 `--dependency-verification=strict`만으로는 누락 입력을 안전하게 거절하지 않는다. [정확한 버전의 소스](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/platforms/software/dependency-management/src/main/java/org/gradle/api/internal/artifacts/ivyservice/ivyresolve/StartParameterResolutionOverride.java).
3. 재사용한 CLOSURE 설계는 실행 전에 독립적으로 검토한 checksum을 요구하며, 실행 중 받은 bytes로 신뢰를 생성하거나 HTTPS만으로 플러그인을 실행하는 것을 금지한다. 최신 사용자의 예외 승인은 hosted 통제 차이에 대한 것이며 이 무결성 관문을 제거하지 않는다.
4. `--write-verification-metadata`, 검증 OFF/lenient, blanket trust, 기존 캐시를 검증된 입력처럼 사용하거나 다른 task를 실행하는 우회는 하지 않았다. 빈 XML만 추가하면 외부 플러그인 입력이 거부될 뿐 실제 그래프 확보 준비가 되지 않는다.

이는 모든 환경에서 준비 불가능하다는 결론이 아니다. 현재 검토된 입력만으로 안전하게 실행 가능한 workflow를 완성하지 못한 상태다. Gradle 시작 전에 **검토된 outer verification XML의 존재·내용·SHA와 플러그인 실행 입력 범위**를 확인해야 한다. 포함 빌드의 독립 XML을 모으는 것으로 대신하지 않는다. [Gradle의 verification 범위](https://docs.gradle.org/current/userguide/dependency_verification.html).

## 구현한 최소 개선과 정확한 한계

새 파일 4개만 추가했다:

- `scripts/hosted_graph/guard_patch.py`
- `scripts/hosted_graph/__init__.py`
- `scripts/hosted_graph/README.md`
- `tests/hosted_graph/test_guard_patch.py`

이전 제안은 `internal-play-canary.gradle`의 `internalTasks`만 보완했다. 그러나 필수 `veroryInternalPlayTransferWorkspace=true`를 사용하면 `transfer-workspace.gradle`도 독립적으로 `internalplayrelease` task를 요구한다. 정확한 `:app:veroryPublicClosureProbe`는 그 조건을 만족하지 않아 `TRANSFER_WORKSPACE_REQUIRES_ISOLATED_INTERNAL_CANARY`로 거절된다. transfer flag를 끄면 verification-client guard를 위반한다.

새 helper는 동결된 두 Git blob의 SHA를 검사한 뒤 **메모리에만** 각각의 최소 치환 결과를 반환한다. 공통 예외는 (a) 진단 property 문자열 true, (b) 요청 task가 정확히 하나의 승인 task, (c) 앱 task graph도 진단 task 하나인 경우에만 성립한다. 다른 variant·canary·billing/AI/unsigned/version 규칙과 서명 코드는 모두 그대로다. 경로 바꿔치기·입력 변경·중복·CRLF 정규화·이미 적용한 결과는 거절한다.

| 진단용 파일 | 원본 Git blob SHA256 | 메모리의 패치 결과 SHA256 |
|---|---|---|
| `android/app/internal-play-canary.gradle` | `48d598b2fd2ff5489a56694c4b560d7691552022095e993bcfb46013696f3ac2` | `5ce56f5e035050f937318a401ab3489cee86789b2d6bbafc0c443872a02a53ef` |
| `android/app/transfer-workspace.gradle` | `8197a934ea0dd781367801873495def9227e8a105a265a31b3d6a8dafd2a0016` | `b0ed6ea44ed1a0bffc81f8eac5580cc6195bd1eaf74f671ec58e9967d13e045e` |

실제 진단 사본에 패치 적용0, 제품 Gradle 파일 변경0. 이 helper는 **workflow/launcher가 아니며**, 메타데이터 무결성 관문이나 자손 종료·출력 수집기를 구현했다고 주장하지 않는다. Groovy 컴파일·Gradle configuration 성공은 아직 검증하지 않았다. 향후 사본에서 두 예외가 함께 필요하다는 점을 코드와 테스트로 고정했다.

## 공개 플러그인 입력 확인

기존 `gradle-plugin-0.86.3.tgz`의 SHA256 `9f1222bbd89bbb1f87e651289f10de60e59e78e03d45fcdc27435450d32a6817`을 다시 대조하고 지정된 archive member 3개만 메모리에서 읽었다. 다운로드·디스크 추출0. 앞선 lock SHA512 SRI 검증 결과와 결합해 다음 선언을 확인했다.

| 공개 seed | 버전 | 의미 |
|---|---|---|
| Android Gradle plugin | `com.android.tools.build:gradle:8.12.0` | RN plugin catalog 선언 |
| Kotlin Gradle plugin / JVM marker | `2.1.20` | RN plugin catalog 선언 |
| ktfmt plugin | `com.ncorti.ktfmt.gradle:0.22.0` | root에 apply(true), format task를 요청하지 않아도 입력 검증 필요 |
| Foojay resolver convention | `org.gradle.toolchains.foojay-resolver-convention:1.0.0` | settings plugin 선언 |

이들은 실제 선택 결과나 전이 목록의 완결 증거가 아니다. catalog member SHA256 `eea932505dd9efd2d660d8d10efddbe84b74ed47456d995099af7ab5d97d6802`, settings member `819ba27b5bc1d5db25b8fcb44f0b5361a8946fbba601cd9ca3a8026723719c1e`, root build member `ee786a7e536c0ded0ace21a08f066868f542706cff989b5ea589c3265bc89e99`.

동결 lock은 Expo autolinking `57.0.13`, modules-core `57.0.18`과 registry URL·SHA512를 지정한다. 이 두 archive의 이번 개별 attestation은 **미실행**이며 설치된 node_modules 관찰을 배포 원본 검증으로 승격하지 않았다. 원시 Git lock SHA256 `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce`와 기존 Windows CRLF 표현의 `5a35c379…`는 구분한다. lock 내용 변경0.

## 검증 결과와 실제 graph 상태

| 검증 | 결과 |
|---|---|
| 새 guard suite | **10 PASS / 실패0 / skip0**. 정적 원본·역치환 검사와 명시적 Python 조건 모델 |
| 기존 public_closure suite | **64 PASS / 실패0 / skip0**. 기존 BOM/POM/variant/input/CLI 회귀 |
| 새 Python 구문 | 3파일 AST PASS |
| canonical `npm run workspace:check` | PASS, 앱1.1.9(88), release82 계보 true |
| diff·보호 원본 | 기존 tracked 코드 수정0, 신규 helper/test/doc만; diff 검사 PASS |
| 실제 `internalPlayReleaseRuntimeClasspath` | **NOT_RUN / graph 없음** |
| 실제 graph에 대한 기존 검사기 | **NOT_RUN**, 입력 receipt가 없으므로 합성 graph를 대신 제출하지 않음 |

기존 검사기는 실제 receipt가 생긴 후에도 schema/source/count/edge/variant를 검증할 뿐 실행 출처를 증명하지 않는다. `externalVariant`나 unresolved edge는 현재 거부한다. 이런 경우 정보를 버려 PASS로 만들지 않고 `GRAPH_PARTIAL`로 보고해야 한다. workflow/run/input SHA는 기존 graph schema를 깨지 않도록 별도의 실행 영수증에 기록한다. 이번 상태는 **GRAPH_READY나 GRAPH_PARTIAL이 아닌 BLOCKED**다.

## 비용·hosted 위험·출력 검토

2026-11-07 약 **01:15–01:19 UTC**, 로그인된 지정 GitHub billing Overview/Actions와 Budgets 페이지를 **읽기 전용**으로 확인했다. 이전 TASK-028 화면을 새 증거로 재사용하지 않았다.

- GitHub Free; 현재 주기 2026-11-01~11-30.
- Actions billable `$0`, consumed `$0.04`, discounts `$0.04`; included compute **`$0.04 / $12.00`**.
- Actions storage **`0 GB / 0.5 GB`**. 반올림된 화면 값이며 정확한 byte 사용량은 아니다.
- Account Actions 및 Packages 각각 예산 `$0`, spent `$0`, **Usage blocked**. 설정 변경0.
- 공식 표준 Windows x64 단가 `$0.010/분`; 15분 단순 추산 `$0.15`는 무료 잔여량보다 작다. 이 추산 자체가 과금 차단 증거는 아니며, 실제 dispatch 직전에 계정 조건 재확인이 필요하다. [공식 runner 요율](https://docs.github.com/en/billing/reference/actions-runner-pricing), [포함 사용량](https://docs.github.com/en/billing/reference/product-usage-included).

**이번 CI 실행시간0, CI compute 소비0, 업로드 artifact0/0bytes, VM 저장공간·네트워크 실측 해당 없음.** 계정의 기존 `$0.04`를 이번 작업 비용으로 계산하지 않는다. workflow가 없어 실제 Windows 이미지/tool version/네트워크 송수신량 영수증도 없다. 로컬 Git·문서/계정 조회 통신은 CI 통신으로 집계하지 않았다.

검토된 향후 구조는 manual-only 단일 Windows job/15분, contents:read, 인증정보가 남지 않는 공개 blob 준비 단계, 비밀 없는 새 자식 환경, 고정 action/tool hash, explicit sanitized artifact다. 아직 구현된 보안 경계로 보고하지 않는다. source blob만 전송하고 P12/암호/DPAPI/운영 Firebase/Play/DB/녹음은 제외해야 한다. Gradle 이전 Node autolinking·included plugin configuration도 실행 코드이므로 동일 무결성 관문 대상이다.

GitHub-hosted 기본 이미지와 같은 VM의 runtime token/프로세스·파일 접근, 외부 HTTPS 및 redirect는 잔여 위험으로 남는다. 환경변수 삭제는 OS 격리나 token 폐기 증명이 아니다. 네트워크 방화벽·512MiB 수신/1GiB 디스크 강제 제한이 구현됐다고 주장하지 않는다. 이번 사용자 hosted 예외를 적용했으며 이전 로컬 VM 조건을 그대로 되풀이하지 않았다. 전체 Gradle stdout/stderr에는 초기 plugin 오류·경로가 섞일 수 있으므로 probe doLast의 정제만으로 전체 로그가 안전해지는 것도 아니다.

## 다음 단일 우선 입력과 남은 순서

**최우선은 `public-plugin-trust-manifest.json` 및 그와 hash로 연결된 outer `verification-metadata.xml`의 검토 완료본이다.** 각 marker/POM/module/JAR에 좌표·공식 URL·크기·SHA256·출처·검토 근거를 넣고 Foojay/Kotlin/AGP/ktfmt와 Expo included build의 실행·컴파일 전이 입력을 포함해야 한다. 빈 목록, 실행 후 생성한 hash, 미검토 cache 사본으로 대체하지 않는다. 이 준비·검토 단계가 필요하며 hosted 통제 차이 승인을 반복 요청할 이유는 없다.

그 입력과 npm/tool/source 명세가 준비되면 workflow/launcher·출력 경계를 완성하고 정적 보안 검증 → 최신 비용 재확인 → 기본 브랜치의 최소 manual workflow 등록 → 정확한 진단 task 최대1회 → 실제 graph 및 별도 Actions 영수증 대조 순서다. 기본 브랜치에 workflow가 필요하다는 [GitHub 실행 조건](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)도 반영해야 한다. 이 보고서는 다음 TASK 발행이나 실행 지시가 아니다.

그래프 성공 뒤에도 전체 artifact 무결성/완결, frozen runner의 입력 계약 연결, Windows native/CMake 환경, Firebase 안전 결합, 실제 서명 빌드·QA·출시 관문은 별도다. 이번 결과만으로 AAB 준비 또는 출시를 승인하지 않는다.

## 보존·종료

- 실제 Gradle task 진입0 → **기존 진단 승인0/1 미소진**. AAB/APK 빌드·서명0 → **AAB 승인0/1 유지**.
- P12/암호/DPAPI/Firebase 보호 본문 접근0, 인증서 재조사0, 앱88·runner·서버·캐시 변경0, 기기/AVD·Play/Render/운영 DB/실구매/유료 AI 접근0.
- 트랙 B 및 TASK-026/028 **HOLD**. 기존 CI 재실행0. 다음 TASK 자동 시작0.
- 새 코드/테스트/doc 4파일의 작업 트리 logical bytes **20,631**. 기존 캐시 전수 스캔·자료 삭제0, 신규 payload 다운로드/복사0. 기존 npm archive의 지정 member는 메모리 읽기뿐이다. 기존 결과·키·보존 fixture 불변.
- 구현 브랜치와 협업 브랜치에 각각 명시 파일만 일반 commit/push하고 원격 SHA를 확인한다. force/reset/clean/stash 사용0. CURRENT는 **REVIEW / BLOCKED**, ChatGPT 최종 PASS로 변경하지 않는다.

제출 직전 원격 앱88·runner·서버 세 브랜치 SHA 모두 위 고정 기준과 일치했다. 문서 링크·바인딩·민감정보 패턴 검사 통과(모든 잠재 비밀 부재의 증명으로 확대하지 않음), CURRENT의 기존 상세 이력은 줄바꿈 정규화 외 동일하게 보존했다. 코드의 독립 최종 검토에서 추가 차단 결함은 발견되지 않았으며 cross-project task 제한은 향후 init-script 검증에 의존함을 유지했다.
