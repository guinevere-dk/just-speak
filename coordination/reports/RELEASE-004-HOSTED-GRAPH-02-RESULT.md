# RELEASE-004-HOSTED-GRAPH-02 — REVIEW

작성일: 2026-11-07 KST. 사용자 직접 지시 `RELEASE-004-HOSTED-GRAPH-02`를 적용했다. 이전 HG01의 사전 plugin checksum 부재 차단은 이번 한정 최초 실행 승인으로 대체했다. 동결 제품 소스나 서명 정책의 신뢰 조건을 완화한 것은 아니다.

## 실제 판정 — PARTIAL / 실제 release 그래프 미확보

**단일 hosted CI를 실행했고 일부 실제 메타데이터를 확보했으나 목표 그래프를 얻지 못했다.** `GRAPH_CAPTURED`/`GRAPH_VERIFIED`가 아니다. **AAB_READY=false / PRODUCTION_NO_GO**를 유지한다.

| 실측 항목 | 결과 |
|---|---|
| CI | 수동 dispatch **1회**, run 42328070405 / attempt1, 최종 Failure |
| Gradle | 프로세스 호출 **1회**, exit1, `EXECUTION_DEADLINE`; 자동 재시도0 |
| probe 진입 | **0회**, task-entry marker 없음 |
| 실제 runtime graph | 없음; component/edge/variant/constraint/unresolved 수는 **UNKNOWN**, 0개로 해석하지 않음 |
| 오류 관측 | `NODE_AUTOLINKING_FAILED` 분류 신호. broad regex이며 특정 module·명령·원인 확정 증거 아님 |
| 제한 | driver 전체 공통720초(Gradle 배포 취득·npm 포함), 실측721.281초; Gradle만720초 실행했다고 주장하지 않음 |
| 출력 및 종료 | Gradle captured/observed6233bytes, 출력상한 미도달. cleanupAttempted=true, readerClosed=true, 자손 전체 종료 증명false |
| source 전후 | npm 전/Gradle 전/collection 후 각각 **344/344 예상 진단 hash 일치**. 원본 대비 두 guard만 예상 변경 |
| 새 공개 관측 | 고유 좌표137 / artifact201, SHA256 관측179 / PGP key ID 관측22 |
| 수집기 제한 | `COLLECTION_REJECTED`; `observed-artifacts.json` 미생성. 빈 cache라는 뜻이 아님 |
| 승인 | 이번 hosted/Gradle 프로세스 실행한도 **1/1 사용**. probe 미진입을 재시도 허가로 간주하지 않음. AAB build/sign **0/1 미소진** |

실제 환경은 Windows Server2022 10.0.20348 x64, runner2.338.2, image `windows-2022 / 20261101.353.1`, Node22.23.4, npm10.9.9, Java17.0.20.1, Gradle9.3.1이다. API36/android.jar와 build-tools36.0.0/aapt2.exe 존재를 확인했다. NDK27.1.12297006은 이 VM의 예상 위치에 없었다. 이 존재 검사는 전체 SDK 무결성/빌드 준비 검증이 아니다. GitHub는 고정 Actions의 Node20 런타임을 Node24로 강제 전환한다는 경고2개를 표시했다. Actions source SHA 고정과 hosted runtime/image 불변성은 구분한다.

두 guard의 사전·패치·종료 후 hash는 일치했다. 다만 probe에 도달하지 못해 실제 Gradle task graph에서 guard 통과가 완결됐다고 보고하지 않는다. 기존 공개 검사기의 **실제 graph 대상 검증은 NOT_RUN / 입력 없음**이며 회귀 테스트 통과와 별개다. 합성 graph를 실제 graph 대신 제출하지 않았다.

## 확보한 evidence와 무결성 수준

GitHub evidence artifact13557035860은 **36,453bytes / SHA256 `17b181898babd939c11bbe1925efdc0d240126773d3f09584474399b6f7c8846`**이며 직접 내려받아 digest를 대조했다. JSON3개만 포함한다. 원본 JSON3개는 bytes 그대로 보존하고 공개 패턴 검사를 수행했다. 로컬 보조확인 기록은 별도 LF JSON으로 정리했다.

- [실행 영수증](RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/execution-receipt.json): 4,040bytes / `ef068c7336c3d54a8bd46a90cdce25af61f15904e76f309ca182d92d5633e649`
- [최초 관측 metadata](RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/verification-observations.json): 65,300bytes / `c24d5534ea884dd201693084cb4ed4bef26c60d3dd69fb028e3c9af143c09bc8`
- [source 전후 SHA](RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/source-integrity.json): 188,842bytes / `7abdca60fb2bfa296027151a80b1e711c5bc8f8e5f7b8f0b06235cf4d0318401`
- [입력 검증](RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/public-inputs-verification.json), [사전 관문](RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/preflight.json), [checksum 비교](RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/official-checksum-comparison.json), [집계](RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/summary.json).

생성 XML 자체는67,193bytes / SHA256 `b97605c06974705aadcd9f78677e2d9624455db67e2021137bdd410e3452ba91`로 관측됐으며 raw XML은 공개하지 않았다. 이 XML이 포함한 **201 artifact 목록 전체**를 위 JSON에 보존한다. 구성은 JAR61/POM99/Gradle module41, SHA256179(고유값176), PGP key ID22(고유ID20)다. PGP ID만 있는21POM+1module은 SHA256 관측조차 없다. artifact bytes를 로컬에서 다시 해싱하거나 PGP 서명을 독립 검증한 결과가 아니다.

BOM 이름 좌표4개는 Kotlin Gradle plugins BOM1.9.24·2.1.20, JUnit BOM5.8.2·5.10.2다. 관련7개 metadata를 실제 runtime artifact 요구나 적용 constraint로 간주하지 않는다. Kotlin JVM2.1.20/serialization1.9.24 plugin marker POM2개와 AGP8.5.0/Kotlin Gradle plugin2.1.20 구현 관측도 존재한다. **관측 AGP8.5.0이 앱 선언8.12.0을 대체했다는 결론은 불가능**하다. parent 상속·BOM constraint 효과·선택 variant·runtime edge는 graph가 없어 미확정이다.

별도 공개 저장소 checksum 조회3건 중 [Google Maven AGP8.5.0 JAR SHA256](https://dl.google.com/dl/android/maven2/com/android/tools/build/gradle/8.5.0/gradle-8.5.0.jar.sha256) **1건이 관측 값 `0e8a3e285f9015baf4990fba1238bbceddf05e255967c3d5cec15b5deb52202c`와 일치**했다. Kotlin plugin JAR/BOM POM의 Maven Central `.sha256` 두 URL은HTTP404로 비교 불가였다. 추가 artifact 다운로드나 대체 출처 우회는 하지 않았다. 비교된1건도 전체 plugin 실행의 안전성·원래 CI 다운로드 origin·cache bytes 검증을 증명하지 않는다. 나머지200건(178 SHA관측+22 PGP ID관측)은 독립 checksum 미확인이다. 최초 관측 등급은 모두 보존한다.

`COLLECTION_REJECTED`는 verification-observations 작성과 오류 분류 이후 cache inventory 수집/저장 단계에서 발생했다. 현재 수집기는 예상 밖 cache 경로·hash·파일/link/read 오류 하나에도 전체 inventory를 중단하고 구체 원인을 바깥 catch에서 지운다. 어느 항목 때문인지는 이 evidence로 확정할 수 없다. 실제 cache는 아래 용량만큼 존재했다. raw Gradle log를 업로드하지 않는 경계는 유지됐지만 분류 코드만으로는 autolinking의 정확한 실패 대상을 보존하지 못했다는 관측 설계 한계가 남는다.

## 실행시간·다운로드·저장·비용

| 항목 | 직접 확인한 범위 |
|---|---|
| GitHub 시간 | prepare38초 / diagnose12분12초 / job 합계12분50초 / run 전체12분56초 |
| driver 시간 |721.281초, 실행+제한 종료+collection 포함 |
| 확정 다운로드 bytes | Gradle distribution ZIP137,037,885. VM 간 입력 ZIP2,372,746(외부 artifact 포장2,372,894) |
| 전체 인터넷 수신량 | **미측정**. cache·압축해제 용량으로 대체하지 않음 |
| 이번 work root |42,107파일 / **1,995,079,130 logical bytes**, 측정complete=true·링크skip0 |
| Gradle home/cache |1,027,354,933 / 1,026,259,750bytes |
| npm cache |170,857,584bytes |
| GitHub artifact2개 | 합계2,409,347bytes, retention1일. 중요 JSON은 위 Git 보고 증거로 보존 |
| 실행 전 과금 | GitHub Free, included compute$0.04/$12, billable$0, Actions/Packages$0 Usage blocked |
| 실행 후 표시 | included compute$0.18/$12, consumed$0.18-discounts$0.18=**billable$0**; Actions/Packages$0 Usage blocked 유지 |
| 표시 사용 증가 | **$0.14**. 해당 실행의 확정 청구서가 아니라 월 집계 전후 차이 |
| Actions storage 표시 |0GB/0.5GB(반올림·지연 가능), 실저장0이라는 뜻 아님 |

기존 승인 설계의1GiB 저장 상한을 이번 hosted VM에서 강제했다고 주장하지 않는다. 실제 work root는 그보다 크다. 이번 사용자가 hosted 네트워크·저장 통제 한계를 인정한 범위에서 실행했고 비용/사용 제한은 변경하지 않았다. 실행 직전 무료 잔여$11.96와 초과 사용 차단을 확인했으며 종료 후에도 billable$0 표시다. GitHub 집계 지연에 대한 무조건적인 최종 청구 보장은 하지 않는다.

## 최우선 차단과 가장 작은 후속

**최우선 차단은 `RELEASE_GRAPH_NOT_CAPTURED_BEFORE_DEADLINE`이다.** 정확한 Node/autolinking 실패 원인과 어느 단계에서 시간을 소비했는지가 현재 비식별 evidence에 없다. 이를 checksum 부재, 과거0xC0000142, 특정 plugin 결함으로 단정하지 않는다.

가장 작은 후속은 **hosted 재실행 없이 공개 진단 관측기만 오프라인 보강·합성 검증하는 것**이다. Node/autolinking 오류에서 허용된 module ID·종료코드·단계별 경과만 남기는 고정 schema, 캐시 수집의 정확한 오류코드/처리 건수/중단 경로 분류를 남기고 비정형·중단 cache fixture로 검증한다. 그 검토 후에만 별도 사용자가 허용한 새1회 실행을 고려할 수 있다. 이번 workflow 수정·추가 실행은 하지 않았다. 이후 실제 graph 확보 → 선택 입력별 독립 무결성/완결성 → 후보 runner 계약·native/Firebase 경계 검증 → 별도 AAB 실행 순서가 남는다.

## 기준과 실제 변경

| 구분 | SHA / 내용 |
|---|---|
| 협업 시작 | `e29c693cf9857f43766966e817d953dd4a545bde` |
| 앱88 불변 | `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2` |
| runner 불변 | `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad` |
| 서버 불변 | `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf` |
| 두 guard helper 재사용 | `dad67b414676d5de7efc9eda4f48e08c6995d514` |
| 공개 검사기 재사용 | `7eccf3ac5fd4b87c376062c680013f14806c4ac2` |
| 새 구현 | `codex/release004-hosted-graph-02-20261107 @ 660006891fca09600594eebf339deb22b3c1a040` |
| workflow 등록 / 실행 SHA | `p1-ai-quality-spike @ 6aa9062745c0c666757e693a6511bac5c8b27ca8` |
| 등록 전 기본 브랜치 | `70d25af9c569f5d7f52d8dd9f64a16d196e339d2` |
| 실제 run | [42328070405 / attempt 1](https://github.com/guinevere-dk/just-speak/actions/runs/42328070405) |

새 구현은 `scripts/hosted_graph02/`의 공개 입력 추출·검증, bootstrap, 단일 실행 driver, Gradle probe, workflow 생성기와 `tests/hosted_graph02/` 회귀 테스트다. 생성 manifest/workflow는 같은 구현 브랜치의 `generated/`에 보존했다. 총 신규 14파일이며 기존 제품 파일 변경은 없다.

기본 브랜치의 기존 workflow 등록 상태와 보호 규칙을 확인했다. classic branch protection 0 / rulesets 0, Actions 허용, 기본 token read, 다른 저장소 접근 Not accessible을 관측했다. 설정 변경·보호 우회 없이 **새 `.github/workflows/release004-hosted-graph-02.yml` 한 파일만** 정상 fast-forward push했다. 기존 TASK-028 workflow는 변경하지 않았다. 별도 임시 Git index 및 단일 parent commit을 사용했으며 사용자 index·현재 checkout을 바꾸지 않았다.

## 공개 입력과 해시 바인딩

| 대상 | bytes / SHA-256 |
|---|---|
| 등록 workflow | 99,420 / `7fd9dd289b87fb9bbaf771d9ce2dbf1217d18156c8f8286a8b22aad98173d88d` |
| INPUTS.json | `4d1bd7a3ee460ace94a3240bcc1173e87cb497b3fda7780d1b09578a308b2781` |
| embedded control ZIP | 66,684 / `432cb8f2483c4bc61245f65b6eabd41b0a02a2936480cfff5cfa060c8c137fa0` |
| probe.init.gradle | `830944c0e0895ea11da58383197986d2941d7580ba000b1621049f428873c2e7` |
| 동결 lockfile Git bytes | `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce` |
| VM 간 public-inputs.zip | 2,372,746 / `9e1c8be22fd6a1df007b4ba21de6d59bf1cb847c76b8a8b0ddbc601a6aeea512` |
| GitHub 입력 artifact ZIP | 2,372,894 / `c216064384faa1c0df0c54df0f8fbcef06b03ab71879eec01c778bacfdf58a36` |

공개 소스 **344경로 / 3,950,559bytes**, control Python 11파일, probe와 manifest를 포함한 bundle 내부 357항목 / 4,144,361 logical bytes다. 이전 TASK-028의 경로 선택만 재사용하고 app88 Git blob에서 모든 파일의 SHA/크기/blob ID를 새로 계산했다. GitHub에서 내려받은 실제 입력 artifact의 외부 ZIP digest와 내부 모든 manifest 파일 SHA·크기도 로컬에서 대조해 일치했다. Windows checkout CRLF 해시를 원본 Git byte 해시로 혼동하지 않았다.

`source/`에는 allowlist 공개 코드만 넣었다. `.git`, 전체 repository, coordination/reports, 기존 artifacts/cache/node_modules, 실제 `google-services.json`, `.env`, `.npmrc`, local.properties, 실제 키·인증서 파일·사용자 암호·DB·녹음은 전달하지 않았다. 공개 Firebase 구성 **검사 코드**와 signing **정책 코드**, 공개 인증서 지문/alias·표준 debug 상수는 실제 보호 설정/키와 구분한다. 민감정보 패턴 검사 및 literal relative import closure 검사는 수행했으나 모든 잠재 민감정보를 수학적으로 증명하는 검사는 아니다.

## 두 VM 및 실행 경계

- 준비 VM: Windows-2022, 최대 5분, `contents: read`. fixed app SHA checkout, `persist-credentials: false`, submodule/LFS false. 제품 스크립트를 실행하지 않고 검토된 Python/Git 추출기로 allowlist만 포장한다.
- 진단 VM: 별도의 Windows-2022, **최대 15분**, `permissions: {}`. 원본 repository checkout 없음. 같은 run의 정확한 artifact ID 하나만 받아 bundle SHA와 고정 INPUTS SHA, 전체 member·hash를 검증한 뒤 control 코드를 import한다.
- `workflow_dispatch`만 존재. repository/ref/expected commit/authorization/run_number=1/run_attempt=1을 모두 제한한다. 자동 push/PR/schedule 실행·재실행 없다.
- checkout `11bd71901bbe5b1630ceea73d27597364c9af683`, upload-artifact `ea165f8d65b6e75b540449e92b4886f43607fa02`, download-artifact `d3f86a106a0bac45b974a628896c90dbdf5c8093`에 고정했다.
- 자식 환경을 빈 집합부터 구성한다. synthetic HOME/APPDATA/TEMP/Gradle/npm cache, 공개 Node/JDK/SDK 경로만 제공한다. GITHUB/Actions runtime/사용자 secrets와 JAVA_TOOL_OPTIONS 등의 주입 변수를 의도적으로 전달하지 않는다. npm lifecycle scripts·audit·fund·fetch retry를 끈다. SDK/JDK 자동 다운로드 비활성화 설정을 전달한다(egress 강제 차단 증명은 아님).
- raw stdout/stderr는 VM 안의 제한된 비공개 파일에만 저장하고 출력 상한 1MiB, driver 공통 deadline 12분을 적용한다. 공개 evidence는 명시된 JSON 5종만 업로드하며 raw log/XML/cache/전체 디렉터리는 제외한다.
- Windows `taskkill /T /F`는 best effort이며 detached 자손을 완전히 봉쇄하는 Job Object 보장이 아니다. `descendantContainmentProven=false`; GitHub job timeout이 외부 경계다.
- GitHub-hosted VM은 적대 plugin에 대한 독립 OS sandbox가 아니다. plugin은 같은 VM의 파일/네트워크에 접근할 수 있고 Actions runtime의 잔여 권한 접근 가능성도 완전히 제거됐다고 주장하지 않는다. 전체 repository·사용자 비밀을 실행 VM에 넣지 않은 것과 VM 내 강제 파일 접근 통제는 다르다.
- HTTPS Gradle distribution redirect 검사는 driver에 적용된다. Maven/plugin/npm의 전체 egress 방화벽·총 수신 bytes·전체 VM 저장 hard quota는 **강제하지 않았다**. source의 Google/Maven Central/Gradle Plugin Portal/JitPack 등 공개 repository 설정과 전이 접근의 잔여 위험을 수용한 이번 승인에 한정한다.

## 정확한 진단 명령과 guard

경로의 `<work>`는 신규 VM의 이번 작업 전용 경로이며 사용자 로컬 경로가 아니다. 아래 명령은 driver가 구성한 단일 호출 계약이다. 실제 호출 여부·exit·task 진입은 상단 실제 결과와 evidence를 따른다.

```text
<verified-gradle-9.3.1>/bin/gradle.bat
  --project-dir <work>/source/android
  --gradle-user-home <work>/gradle-home
  --project-cache-dir <work>/project-cache
  --init-script <work>/probe.init.gradle
  --no-daemon --no-configuration-cache --no-build-cache --console=plain
  --max-workers=2 --write-verification-metadata sha256,pgp
  -Dorg.gradle.project.android.builder.sdkDownload=false
  -Duser.home=<work>/home -Djava.io.tmpdir=<work>/tmp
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

별도 `gradle --version` 호출은 없다. Gradle 공식 배포 ZIP 137,037,885bytes / SHA256 `b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06` 검증 후에만 실행 가능하다. npm은 고정 lockfile과 SRI로 `ci --ignore-scripts --no-audit --no-fund`를 사용한다.

| 진단용 guard | 원본 SHA-256 | 패치 SHA-256 |
|---|---|---|
| canary | `48d598b2fd2ff5489a56694c4b560d7691552022095e993bcfb46013696f3ac2` | `5ce56f5e035050f937318a401ab3489cee86789b2d6bbafc0c443872a02a53ef` |
| transfer workspace | `8197a934ea0dd781367801873495def9227e8a105a265a31b3d6a8dafd2a0016` | `b0ed6ea44ed1a0bffc81f8eac5580cc6195bd1eaf74f671ec58e9967d13e045e` |

정확한 property=true + 요청 task 한 개 + 정확한 app task 한 개에서만 예외를 적용한다. 패치는 임시 공개 복사본 두 파일에 한정한다. probe의 주 application task graph는 정확한 probe 외 compile/resource/native/build/sign task를 거부한다. 별도 included build의 공개 Gradle plugin compile/configuration은 이번 승인에 포함된다. `resolutionResult`는 선택 component/variant/edge/constraint를 관측하고 probe 자체가 artifact files를 요청하지 않는다. 다만 configuration/plugin/승인된 verification metadata 기능이 추가 artifact를 취득하지 않는다는 뜻은 아니다.

## 사전 검증

| 검증 | 결과 / 한계 |
|---|---|
| HG02 회귀 | 47 PASS: driver20, prepare10, probe9, workflow8 |
| 기존 두 guard 회귀 | 10 PASS |
| 기존 공개 검사기 회귀 | 64 PASS |
| 합계 | **121 PASS / 실패0 / skip0** |
| Python AST | 9파일 PASS |
| embedded PowerShell parser | 9블록 PASS |
| workflow | manual-only, 2 VM, permissions, fixed action SHA, first-run gate, explicit output, payload hashes, secrets/cache 미전달 검증 PASS |
| workspace 검사 | canonical `npm run workspace:check` PASS, 1.1.9(88), release82 계보 확인 |

probe 회귀는 소스 구조와 Python 조건 모델 검증이며 Groovy 실행 성공을 대신하지 않는다. 로컬 Gradle 실행은 0이다. 제품 코드 변경이 없어 전체 앱 테스트/Expo 다운로드 검사는 반복하지 않았다. 실행된 명령은 `python -B -m unittest discover -s tests/hosted_graph02 -v`, `python -B -m unittest discover -s tests/hosted_graph -v`, `python -B -m unittest discover -s tests/public_closure -v`와 PS Parser/AST 검증이다.

## 무결성·runner·native 판정 원칙

`FIRST_OBSERVATION_UNVERIFIED`, `trusted=false`는 공개 plugin 최초 실행을 허용한 이번 관측의 등급이다. 최초 다운로드 해시, 그 실행이 작성한 verification XML/PGP ID는 그 자체로 독립 신뢰 근거가 아니다. cache 좌표로 공식 URL을 추정한 것을 실제 접속 origin으로 보고하지 않는다. 관측 hash와 독립 공식 checksum 비교가 있는 항목만 해당 범위의 비교 성공으로 표시한다.

고정 runner `b48b187`은 정확한 기존 물리 경로와 `REVIEWED_OFFLINE_CLOSURE` 전체 node/Maven/tool manifest를 요구한다. 이번 receipt를 그대로 받아들이는 입력 계약이 아니며, HG02 JSON을 그 schema로 둔갑시키지 않았다. runner의 기존 BOM dependencyManagement/parent/variant 처리 한계도 그대로다. 독립 검사기 개선을 제품 runner에 자동 병합하거나 서명 보호를 완화하지 않았다.

runtime graph만으로 전체 compile/plugin/AAR/JAR/native 입력과 offline 재현성이 증명되지 않는다. CMake/native 실행·모든 tool integrity·보호 Firebase binding은 별도 관문이다. TASK-026의 `0xC0000142`는 제한 토큰 Node가 JS 전에 종료한 원인 미확정 사건이다. 이번 일반 hosted 프로세스는 다른 경로이므로 성공하더라도 해당 문제 해결을 주장하지 않는다.

## 보호 및 종료

P12·암호·DPAPI·실제 Firebase·Play·Render·DB·녹음·기기/AVD 접근 0. 기존 source/cache/증거 삭제·수정 0. 실제 APK/AAB build·sign·install 0, **AAB 승인 0/1 미소진**. Track B, TASK-026, TASK-028 HOLD. 새로운 유료 자원·과금 설정 변경 0. 재실행·다음 TASK 자동 발행 0.

이번 결과는 **REVIEW**, ChatGPT 검토 대기다. 코드와 이 보고서/CURRENT는 서로 다른 커밋으로 보존한다. 일반 push 및 원격 SHA 일치 확인 결과는 최종 응답으로 제출하며 보고서 자신의 commit SHA를 본문에 자기 참조하지 않는다.
