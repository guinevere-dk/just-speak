# RELEASE-004-A-CLOSURE — RESULT

**REVIEW / PUBLIC_CLOSURE_BLOCKED / NO_GO / AAB_READY=false.** 공개 입력 완결은 달성하지 못했다. 실행용 `REVIEWED_OFFLINE_CLOSURE` manifest를 만들었다고 주장하지 않는다. 지시서의 정적 해석 한계 및 승인 경계에서 멈추고, 고정 소스에 연결된 전체 누락 목록과 최소 진단 계약을 제출한다.

## 고정 기준과 실제 산출물

- 협업 기준: `6cc86ea7218b0733c720a82ceced7159608ea832`, 최신 CURRENT의 CLOSURE READY 및 지시서/선행 승인 확인, clean 상태 ff-only 동기화.
- 앱88: `0e632c59d775e072936044d5dce247ae74fb8cc2`; runner: `b48b187cc959e177dea71d8363c3daacdee7bfad`; 서버 후보: `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`. 모두 변경하지 않았다. 새 runner 구현 커밋 없음.
- 공개 데이터 커밋: **`6af5c8dcb9319beba415cd2ba7951c9fdde3f41a`**. [전체 source-bound 공개 목록](RELEASE-004-A-CLOSURE-PUBLIC-MANIFEST.json), **734,710bytes**, SHA256 **`340121382ae3145a67feb346a656b0bbd94b1805140c05636892fc1de6e16cc1`**.
- 위 JSON은 `BLOCKED_CLOSURE_PLAN_NOT_EXECUTABLE`, `review=BLOCKED_PUBLIC_CLOSURE`인 **불완전 입력의 고정 기록**이다. `requiredNode`와 `archivePlan`은 준비 대상이며 설치 완료 목록이 아니다. 실제 실행용 `files/node/maven/mavenRoots`는 모두 비어 있다. 실제 runner의 활성 manifest 경로에 설치하지 않았다.
- 로컬 원본은 `<RUNNER>/artifacts/release004-closure-20261105/public-dependencies.json` 및 `.sha256`이다. 배타적 생성 후 수정 없이 보존했다. 기존 산출물과 source를 덮어쓰지 않았다.

## 실제 대조 결과

| 항목 | 확인 결과 |
|---|---|
| Node 고정 lock | SHA256 `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`, 876 location / 765 고유 URL+SRI archive |
| dependency 관계 | 2,089 edges: dependencies1,890/dev10/optional23/peer166. lock 해결2,059 모두 semver 일치, 필수 누락0. 누락30은 실제 boolean optional peer |
| npm alias | string-width-cjs→string-width4.2.3, strip-ansi-cjs→strip-ansi6.0.1, wrap-ansi-cjs→wrap-ansi7.0.0. 이름·범위 일치 |
| 기존 검증 npm archive | RN0.86.3과 Gradle plugin0.86.3 **2개**, 총4,015,936bytes. 이번에 각각 lock SHA512 SRI·package identity·tar member 안전성을 재대조, 일치 |
| 미완료 Node | **874 location / 763 고유 archive**는 현재 확인된 영수증에 archive attestation이 없다. 다른 캐시 전체가 없다는 주장이 아니며 원본 캐시 전체를 탐색하지 않았다 |
| OS/CPU 선택 | Winx64 비호환 optional11개. Windows 대상으로865개만 두면 고정 runner의876개 계약에 실패한다. 11개를 자동 실행하거나 임의 생략하지 않았다 |
| lifecycle | @firebase/util1.15.3, protobufjs7.6.6, fsevents2.3.3의 hasInstallScript 기록 확인. 실행0; 비실행 상태의 실제 동작 완결 미검증 |
| Gradle 공개 자산 | 기존 공식 ZIP137,037,885bytes, 추출314파일/151,910,344bytes의 영수증 재사용. ZIP/전체 cache 재해시·재복사0 |
| RN 공개 자산 | 기존3,595개 + 추가980개 = 4,575개/20,320,139bytes. archive의 정규 파일 구성과 일치하나 두 보존 root로 분리됨 |
| Gradle plugin archive | 88,183bytes, 정규63파일/258,897bytes. 기존 archive를 재사용 대상으로 식별했으며 재다운로드/추출0 |
| Firebase BOM | 공개 BOM34.7.0 POM4,883bytes만 SHA 재대조, `030f2951e64c1b6377a9339b9e1e46659c4bd0dd5d00969577a52efb67c71204` 일치. dependencyManagement 제약24개, 앱의 auth 후보24.0.1. 실제 Firebase 설정 파일과 무관 |

기존 최초3,911파일/308,572,701bytes + RN 추가980파일/4,623,420bytes, 별도 BOM POM 및 plugin archive를 보존한다. 전체 payload 재검사는 반복하지 않았다. 공개 파일 일부 digest(RN package.json, 복구 libs.versions.toml, plugin archive, 공개 BOM)와 npm archive2개의 SRI/안전한 member metadata만 확인했다.

**이번에 새 빌드 입력으로 취득·복사·추출한 파일은 0개**다. 다음의 고정 경계가 먼저 확인되었으므로 763개의 미검증 archive를 대량 취득하지 않았다. 단순히 문서가 없어서 미루는 것이 아니라, 현재 파일 추가만으로는 runner의 사전검사를 정확히 충족할 수 없다는 이유다.

## NO_GO의 정확한 원인

1. **단일 경로와 중복 복사 금지의 충돌.** 고정 runner는 `<RUNNER>/node_modules`, `<RUNNER>/artifacts/release-004-isolated/{gradle,tools}` 및 그 아래 `public-dependencies.json`만 소비한다. 기존 바이트는 `<CANONICAL>/artifacts/release-004-a-public-deps-0e632c59-20261104`와 `.../release-004-a-followup-20261104/public-additions`에 나뉘어 있다. 외부 root 참조/`..`/링크는 허용되지 않는다. 원본을 보존하면서 정확한 최종 위치에 물리 배치하려면 기존 RN·Gradle만으로도 **4,890파일/309,268,368bytes**의 재배치 계획이 필요하다. 이번의 중복 복사 금지와 상충하는 재복사·이동·링크를 임의로 하지 않았다. archive를 다시 풀어 이 제약을 우회하지 않았다.
2. **동결된 Maven 검사는 선택된 실제 graph를 표현하지 못한다.** `Assert-PlayMavenClosure`는 POM의 `.//dependency`를 모두 edge로 모으므로 BOM의24개 dependencyManagement 제약까지 실제 설치 요구로 취급한다. POM parent, Gradle module의 `dependencyConstraints`·`available-at`는 거부하고 variant별 의존성은 합친다. 선택 속성/선택된 variant/constraint와 실제 artifact의 연결을 표현하지 않는다. BOM의 다른23개 Firebase 제품을 검사 통과용으로 무작정 내려받지 않았다. 정적 Hermes 후보는 `com.facebook.hermes:hermes-android:250829098.0.17`, React Android0.86.3, Foojay marker1.0.0이지만 **실제 resolved graph는 UNKNOWN**이다. Foojay 공식 checksum 취득의 이전404를 artifact 부재로 해석하거나 자동 재시도하지 않았다.
3. **공개 Gradle 진단도 현재 정책에 걸린다.** 정확한5개 플래그·version88을 설정하고 `:app:dependencies --configuration internalPlayReleaseRuntimeClasspath`를 실행하면 internal variant task guard 조건을 충족하지 못한다. 반대로 요청 task 이름에 internalPlayRelease를 넣으면 Play signer guard가 작동한다. unsigned preview는 AI/billing 플래그와 양립하지 않는다. root proxy/alias, 이름 속임, 다른 variant로 우회하지 않았다. 설정 단계부터 RN/Expo included-build와 공개 Node 코드가 실행되므로 단순 텍스트 POM 수집과 동일한 행위가 아니다.

추가로 Node/JDK/Git/Android SDK/NDK/CMake 전체 도구 파일의 단일 공개 inventory 및 앱의 실제 CMake 선택도 미완료다. 실제 보호 Firebase binding과 native 파일/로그 경계는 여전히 UNKNOWN이며, 공개 graph만 해결해도 AAB GO는 아니다.

## 실행 전 검토할 최소 공개 진단 계약 1건

**현재 실행 승인 요청이 아니라 검토용 초안이다. 원본 앱·runner를 바꾸지 않았다. 공개 입력 단일 배치 범위, 진단 사본의 정확한 예외, 실제 파일/네트워크 격리와 신뢰된 checksum 준비가 충족되기 전에는 아래 명령을 실행할 수 없다. 이 진단만으로 고정 Maven schema 결함이나 AAB readiness가 해결되지 않는다.**

### One proposed public graph probe — NOT EXECUTED / NOT APPROVED

This is a reviewable proposal, not an executable approval or a completed launcher.
The production app and runner remain frozen. No Gradle/Java process, download,
protected input read, policy edit, or source-copy modification was performed to
prepare this draft. The accompanying `.PROPOSED.txt` is inert text and has not
been compiled or syntax-tested by Gradle.

#### Why files alone cannot complete the current contract

The frozen runner `b48b187cc959e177dea71d8363c3daacdee7bfad` rejects every POM
`parent`, property-based/missing dependency versions, and Gradle module
`available-at`/`dependencyConstraints`. It treats every descendant POM
`dependency` element as a required edge and unions every published variant.
Consequently the verified Firebase BOM 34.7.0's 24 dependency-management
constraints become 24 mandatory product edges, although this app declares Auth.
The existing metadata binds Auth 24.0.1; it does not select all Firebase products.
Do not download an enlarged graph merely to appease that checker, invent POM
dependencies, flatten signed/hashed official metadata, omit relevant `.module`
files, or manufacture binaries for POM-only publications.

A graph probe can supply evidence for a later reviewed schema/validator change.
It cannot make the frozen validator accurately represent constraints, parents,
selected variants and artifacts. A separately authorized source/schema revision
is a prerequisite to consuming such evidence as an authentic executable closure.
It is not part of this proposal. `PUBLIC_CLOSURE_PASS` and `AAB_READY` stay false.

#### Exact public input and disposable-copy exception

Use one fresh `<TASK_ROOT>/probe-<nonce>/` with `source/`, `gradle-home/`,
`project-cache/`, `home/`, `tmp/`, `output/`, and `logs/`. Populate `source/` from
tracked regular files of runner b48b187, whose product blobs equal app
`0e632c59d775e072936044d5dce247ae74fb8cc2`. Exclude `.git`, ignored/untracked files,
all private inputs, existing build outputs, links and reparse points. Public
Node inputs must be physically separate and matched to frozen lock SHA256
`5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`, reviewed SRI and
per-file inventory. No shared-cache or original-source write is allowed.
Record the full copy inventory and this diagnostic delta before approval.

Unchanged source forbids an ordinary dependency-report task with the five
release flags: `internal-play-canary.gradle` requires an internalPlayRelease
task, while a requested task containing playRelease triggers key verification.
Do not work around this using task aliases, abbreviated names, unsigned-preview
flags, closure replacement, or disabled verification tasks.

The ONLY proposed copy change is inside the existing `gradle.taskGraph.whenReady`
block of `source/android/app/internal-play-canary.gradle`, replacing its one
`internalTasks` assignment with these explicit diagnostic conditions:

```groovy
def publicProbe = findProperty('veroryPublicClosureProbe') == 'true' &&
    gradle.startParameter.taskNames == [':app:veroryPublicClosureProbe'] &&
    appTasks == ['verorypublicclosureprobe']
def internalTasks = appTasks.any { it.contains('internalplayrelease') } || publicProbe
```

All other guards, flags, dependency declarations, signing configuration and
source bytes remain identical. This exception itself requires explicit approval;
it is not authorized by the current frozen-source task and has not been applied.
The probe name does not trigger the signing-task guard; no signing task is
requested or disabled. Never set `veroryInternalPlayUnsignedPreview`.

#### One exact command proposal

Only after the copy, exception, init-script hash, public inputs and external
launcher safeguards below are reviewed, rename a copy of the accompanying text
to `<PROBE>/public-graph-probe.init.gradle` and supervise this single argument
vector through the already-tested Windows Job helper (not the signing wrapper):

```text
<VERIFIED_GRADLE_9.3.1>/bin/gradle.bat
  --project-dir <PROBE>/source/android
  --gradle-user-home <PROBE>/gradle-home
  --project-cache-dir <PROBE>/project-cache
  --init-script <PROBE>/public-graph-probe.init.gradle
  --no-daemon --no-configuration-cache --no-build-cache --console=plain
  --max-workers=2 --dependency-verification=strict
  -Duser.home=<PROBE>/home
  -Djava.io.tmpdir=<PROBE>/tmp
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

The fresh `gradle-home/gradle.properties` is a separately reviewed diagnostic
control file containing exactly the following (forward-slash JDK alias expanded
only inside the isolated execution surface):

```properties
org.gradle.java.installations.auto-download=false
org.gradle.java.installations.auto-detect=false
org.gradle.java.installations.paths=<VERIFIED_JDK17>
```

The official 9.3.1 provisioning implementation checks its auto-download setting
before invoking resolvers. Official current toolchain documentation specifies
these property names and `gradle.properties` placement; exact 9.3.1 property
loading and the selected JDK must be verified from reviewed inputs before this
proposal becomes runnable. No SDK auto-download-disable property is asserted
here. External egress enforcement must deny SDK/JDK acquisition regardless of
build logic; missing local toolchains are a STOP.

No real Firebase path/property is passed. All DKSOFT/PLAY signing variables,
DPAPI inputs, credential helpers, cloud/account tokens, JAVA/NODE injection
variables and inherited Gradle properties are absent. Child environment is a
new allowlist: OS SystemRoot/WINDIR/ComSpec; pinned tool PATH/JAVA_HOME/SDK roots;
synthetic USERPROFILE/HOME/ANDROID_USER_HOME/TEMP/TMP/GRADLE_USER_HOME within
PROBE; EXPO_NO_DOTENV=1, EXPO_OFFLINE=1, EXPO_NO_TELEMETRY=1; the public
VERORY_PUBLIC_PROBE_ROOT. No host home, standard `.gradle`, local.properties,
init scripts or existing cache is used. Gradle dependency verification must
already have independently reviewed checksum records; generating trust from
the bytes fetched during this probe is prohibited. No unreviewed plugin/JAR may
execute merely because its repository uses HTTPS.
Any added `source/android/gradle/verification-metadata.xml` is another explicit,
hashed diagnostic control input, not an unrecorded source edit. The copied
source inventory must distinguish these additions from frozen product blobs.

The task resolves ONLY `internalPlayReleaseRuntimeClasspath.incoming.resolutionResult`.
It does not call getFiles/getArtifacts/artifactView and does not request AAR/JAR
artifacts for that application configuration. Configuring the actual project
still executes Gradle build logic, Node autolinking, and can download/compile
included-build JVM plugin dependencies. This is why explicit Gradle/Java
configuration approval is required; it is not a passive metadata read.

#### Network, output and finite execution contract

- Maximum ONE local attempt, 15 minutes plus bounded Job cleanup; no automatic
  retry, cloud resources, build scan or paid API. Direct monetary API/cloud cost
  is $0; local CPU/disk and network usage are bounded, not claimed free of use.
- HTTPS443 allowlist paths only: `repo.maven.apache.org/maven2/`,
  `dl.google.com/dl/android/maven2/`, `plugins.gradle.org/m2/`, and
  `plugins-artifacts.gradle.org/`. Every redirect must be checked against the
  same host/path policy, no credential/query URLs, downgrade or unknown host.
  JitPack, Foojay toolchain API, npm, GitHub and arbitrary SDK downloads are not
  allowed in this probe. A need for any additional host is a STOP, not consent.
- Maximum 1,000 HTTP responses, 512 MiB total newly received bytes, 128 MiB per
  response, 1 GiB new task-local disk bytes, 4,096 graph components, 16,384 edges,
  16 MiB public JSON and 1,048,576 captured characters per stdout/stderr stream.
  Hitting any limit or missing trusted checksum stops the one attempt.
- The init script writes only `output/runtime-graph.json` with source binding,
  requested attributes, logical component identifiers, selected variants and
  constraint edges. Unresolved edges use fixed codes and exception type only,
  never raw messages/paths. A partial unresolved receipt exits with failure.
  Launcher stdout/stderr remains restricted local evidence; publication uses
  only reviewed redacted fields and public checksums.
- Network enforcement, redirect accounting, disk caps, fresh identity/source
  inventory checks, strict dependency verification inputs, and filesystem
  isolation are NOT implemented by this text or by the Windows Job helper.
  The Job is a process-lifetime boundary, not a filesystem/network sandbox.
  Before any execution, the actual launcher must demonstrate enforcement and
  deny access to protected host paths (or use a public-only isolated account/VM
  where they are absent). Without that, this contract remains NOT RUNNABLE.
  No OS/account/ACL/sandbox installation or change is implicitly approved here.

Even success proves only the named runtime graph in a diagnostic copy. Compile,
plugin-build and native-tool configurations, actual selected artifact bytes,
offline Gradle cache behavior, app CMake selection, private Firebase binding and
native/log confidentiality remain separate. No real app compile, signing,
package, install, device, Play/Render operation, or next TASK is authorized.

#### Primary API evidence (Gradle v9.3.1)

- [ResolvableDependencies](https://github.com/gradle/gradle/blob/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/ResolvableDependencies.java): graph view does not resolve application artifacts; errors are returned as unresolved results.
- [ResolutionResult](https://github.com/gradle/gradle/blob/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/result/ResolutionResult.java): components, dependencies and requested attributes.
- [DependencyResult](https://github.com/gradle/gradle/blob/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/result/DependencyResult.java): constraints are distinguished from dependency edges.
- [ResolvedDependencyResult](https://github.com/gradle/gradle/blob/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/result/ResolvedDependencyResult.java): selected component and resolved variant.
- [ResolvedVariantResult](https://github.com/gradle/gradle/blob/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/result/ResolvedVariantResult.java): attributes, capabilities and available-at bridge.
- [ProjectComponentIdentifier](https://github.com/gradle/gradle/blob/v9.3.1/subprojects/core-api/src/main/java/org/gradle/api/artifacts/component/ProjectComponentIdentifier.java): logical build-tree project path instead of an absolute filesystem path.
- [9.3.1 Java provisioning implementation](https://github.com/gradle/gradle/blob/v9.3.1/platforms/jvm/toolchains-jvm/src/main/java/org/gradle/jvm/toolchain/internal/install/DefaultJavaToolchainProvisioningService.java): the download-enable check precedes resolver invocation.
- [Official current toolchain configuration documentation](https://docs.gradle.org/current/userguide/toolchains.html): property names and `gradle.properties` placement; this page is not represented as version 9.3.1 evidence.

Versioned rendered 9.3.1 documentation URLs were unavailable through the web
reader; the corresponding official tagged source above was read instead.


### 제안 init 코드 — NOT EXECUTED

로컬 `.PROPOSED.txt`의 raw SHA256 `487db75604525754837367a8056e04133b3e79b04694ad0288cd884132812a37`; 아래 UTF-8/LF 코드 SHA256 `487db75604525754837367a8056e04133b3e79b04694ad0288cd884132812a37`. Gradle compile/syntax 실행으로 검증하지 않았으며, API/source 정적 검토만 수행했다. 출력은 CREATE_NEW로 배타 생성하고 부모 경로 무결성은 외부 격리 조건에 의존한다.

```groovy
// PROPOSED TEXT ONLY. NOT EXECUTED, NOT APPROVED, NOT A PRODUCTION INIT SCRIPT.
// Requires the disposable-copy guard exception and external launcher described
// in public-graph-probe-approval-draft.md. Does not request application artifacts.
import groovy.json.JsonOutput
import org.gradle.api.GradleException
import org.gradle.api.artifacts.component.ModuleComponentIdentifier
import org.gradle.api.artifacts.component.ProjectComponentIdentifier
import org.gradle.api.artifacts.component.ModuleComponentSelector
import org.gradle.api.artifacts.component.ProjectComponentSelector
import org.gradle.api.artifacts.result.ResolvedDependencyResult
import org.gradle.api.artifacts.result.UnresolvedDependencyResult
import java.nio.file.Files
import java.nio.file.StandardOpenOption

def rootText = System.getenv('VERORY_PUBLIC_PROBE_ROOT')
if (!rootText) throw new GradleException('PUBLIC_PROBE_ROOT_REQUIRED')
def probeRoot = new File(rootText).canonicalFile
def expectedAndroid = new File(probeRoot, 'source/android').canonicalFile
def expectedTask = ':app:veroryPublicClosureProbe'
def configurationName = 'internalPlayReleaseRuntimeClasspath'

// Only logical dependency identifiers/attributes may enter the public receipt.
def token = { value ->
    def text = String.valueOf(value)
    if (text.length() > 512 || (text =~ /[\\\r\n\t]/) ||
        (text =~ /(?i)(^[\/]|[a-z]:\/|https?:\/\/|file:)/)) {
        throw new GradleException('PUBLIC_PROBE_NONPUBLIC_TOKEN')
    }
    text
}
def identity = { id ->
    if (id instanceof ModuleComponentIdentifier) {
        return [kind:'module', group:token(id.group), module:token(id.module), version:token(id.version)]
    }
    if (id instanceof ProjectComponentIdentifier) {
        return [kind:'project', buildTreePath:token(id.buildTreePath)]
    }
    throw new GradleException('PUBLIC_PROBE_UNSUPPORTED_COMPONENT')
}
def requested = { selector ->
    if (!(selector instanceof ModuleComponentSelector) && !(selector instanceof ProjectComponentSelector)) {
        throw new GradleException('PUBLIC_PROBE_UNSUPPORTED_SELECTOR')
    }
    [kind:(selector instanceof ModuleComponentSelector ? 'module' : 'project'), value:token(selector.displayName)]
}
def attributes = { container ->
    def result = new TreeMap()
    container.keySet().each { key -> result[token(key.name)] = token(container.getAttribute(key)) }
    result
}
def variant
variant = { selected, int depth ->
    if (depth > 4) throw new GradleException('PUBLIC_PROBE_VARIANT_DEPTH')
    def result = [owner:identity(selected.owner), name:token(selected.displayName),
        attributes:attributes(selected.attributes),
        capabilities:selected.capabilities.collect { cap ->
            [group:token(cap.group), name:token(cap.name), version:token(cap.version)]
        }]
    def external = selected.externalVariant
    if (external.present) result.externalVariant = variant(external.get(), depth + 1)
    result
}

gradle.beforeProject { project ->
    if (project.path != ':app' || project.rootProject.projectDir.canonicalFile != expectedAndroid) return
    project.tasks.register('veroryPublicClosureProbe') {
        // Intentionally no configuration file collection as a task input: that
        // could add producer/build tasks. No getFiles/getArtifacts/artifactView.
        doLast {
            try {
                if (gradle.startParameter.taskNames != [expectedTask] ||
                    project.findProperty('veroryPublicClosureProbe') != 'true') {
                    throw new GradleException('PUBLIC_PROBE_TASK_SCOPE')
                }
                def configuration = project.configurations.findByName(configurationName)
                if (configuration == null || !configuration.canBeResolved) {
                    throw new GradleException('PUBLIC_PROBE_CONFIGURATION_UNAVAILABLE')
                }
                def resolution = configuration.incoming.resolutionResult
                def components = resolution.allComponents
                def dependencies = resolution.allDependencies
                if (components.size() > 4096 || dependencies.size() > 16384) {
                    throw new GradleException('PUBLIC_PROBE_GRAPH_LIMIT')
                }
                def edges = []
                int unresolved = 0
                dependencies.each { edge ->
                    def row = [from:identity(edge.from.id), requested:requested(edge.requested), constraint:edge.constraint]
                    if (edge instanceof ResolvedDependencyResult) {
                        row.status = 'resolved'
                        row.selected = identity(edge.selected.id)
                        row.variant = variant(edge.resolvedVariant, 0)
                    } else if (edge instanceof UnresolvedDependencyResult) {
                        unresolved++
                        row.status = 'unresolved'
                        row.errorCode = 'DEPENDENCY_UNRESOLVED'
                        row.errorType = token(edge.failure.class.simpleName)
                        // Never serialize exception messages, repository URLs,
                        // credentials, absolute file names, or stack traces.
                    } else throw new GradleException('PUBLIC_PROBE_UNSUPPORTED_EDGE')
                    edges.add(row)
                }
                def result = [schemaVersion:1, status:(unresolved ? 'UNRESOLVED' : 'GRAPH_ONLY_RESOLVED'),
                    runnerSha:'b48b187cc959e177dea71d8363c3daacdee7bfad',
                    appSha:'0e632c59d775e072936044d5dce247ae74fb8cc2',
                    configuration:configurationName, requestedAttributes:attributes(resolution.requestedAttributes),
                    componentCount:components.size(), edgeCount:edges.size(), unresolvedCount:unresolved,
                    components:components.collect { identity(it.id) }, edges:edges,
                    artifactResolutionRequested:false, publicClosurePass:false, AAB_READY:false]
                def bytes = (JsonOutput.prettyPrint(JsonOutput.toJson(result)) + '\n').getBytes('UTF-8')
                if (bytes.length > 16777216) throw new GradleException('PUBLIC_PROBE_OUTPUT_LIMIT')
                def output = new File(probeRoot, 'output/runtime-graph.json')
                if (!output.parentFile.isDirectory()) {
                    throw new GradleException('PUBLIC_PROBE_OUTPUT_COLLISION')
                }
                Files.write(output.toPath(), bytes, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)
                if (unresolved) throw new GradleException('PUBLIC_PROBE_UNRESOLVED')
            } catch (GradleException known) {
                // Other Gradle failures can contain local paths or repository
                // messages. Preserve only this script's fixed error alphabet.
                def code = String.valueOf(known.message)
                throw new GradleException(code ==~ /PUBLIC_PROBE_[A-Z_]+/ ? code : 'PUBLIC_PROBE_FAILED')
            }
              catch (Exception ignored) { throw new GradleException('PUBLIC_PROBE_FAILED') }
        }
    }
}
gradle.taskGraph.whenReady { graph ->
    if (gradle.rootProject.projectDir.canonicalFile == expectedAndroid &&
        graph.allTasks.any { it.path != expectedTask }) {
        throw new GradleException('PUBLIC_PROBE_UNEXPECTED_APPLICATION_TASK')
    }
}
```

## 검증·보존·종료

- canonical `npm run workspace:check` 통과:1.1.9(88), release82 계보 유지. runner HEAD/clean 및 원격 앱88/runner/서버 고정 SHA 확인.
- 공개 목록을 생성하는 정적 검사를 실행했고 별도 검토자가 JSON·frozen lock과 대조했다.876개 location/765개 archive 그룹/876개 그룹 연결,2,089개 edge,30개 optional peer,11개 platform 예외,3개 alias,3개 install-script 항목 및 원본 영수증 SHA3개 일치. URL와 SHA512의64byte digest 형식 모두 확인. 이 결과는 **목록 정합성 검증이며 PUBLIC_CLOSURE_PASS가 아니다**.
- 독립 검증 영수증: 로컬 `validation-independent.json`, SHA256 `e5c39744ba7fe524abe9ed735f80e439a2c96937a7325ce3ce4517a77b829fa7`. 공개 문자열20,917개에서 사용자 절대경로·자격증명 패턴 검출0. 목록 SHA는 생성 후 동일했다.
- 실제 runner preflight/wrapper를 호출하지 않았다. 현재 활성 입력이 없고 전체 사전검사 통과가 불가능하므로 보호 경로 검사를 포함한 동작으로 진행하지 않았다. 제품 코드 변경이 없어 이전257개 합성 suite·앱 빌드 시험을 반복하지 않았다.
- 최종 문서 생성 전 2026-11-05T03:26:36.387Z, 새 task metadata 폴더만 측정: 9files/782,848 logical bytes. 원본/cache 전체 재귀 측정·해시 없음. 직전 동일 범위 실측 없음, 볼륨 여유 변화 미측정. 삭제/확보0. 공개 목록·원시 검증·진단 초안은 C등급 참조 자료로 보존하며 자동 삭제 승인 없음.
- 새 다운로드0, 기존 payload 복사0, 추출0, 이동/링크/삭제0, npm install/lifecycle0, Gradle/configuration/실 Java Android 빌드0, 키·DPAPI·실 Firebase 접근0, AAB 서명/설치/Play/Render/운영 DB·백업·복원0. 기존 AAB 승인 **0/1 미소진**.
- 트랙 B 및 TASK-026/028 **HOLD**, **PRODUCTION_NO_GO** 유지. CURRENT REVIEW로 제출하고 일반 push/원격 SHA 확인 후 중단한다. 다음 TASK/CI 자동 발행 없음.
