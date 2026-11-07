# RELEASE-004-HOSTED-GRAPH-04 — REVIEW / PARTIAL

공개 Windows CI를 승인된 **1회** 실행했다. Gradle은 시간 초과가 아니라 **exit 1**로 종료됐고 진단 task 진입과 실제 graph 생성은 없었다. 단계별 시간·최초 metadata·cache 부분 관측을 확보했으므로 결과는 **PARTIAL**, 협업 상태는 **REVIEW**다. 근본원인은 미확정이며 `AAB_READY=false / PRODUCTION_NO_GO`를 유지한다. Codex의 최종 PASS 판정이 아니다.

## 기준과 구현

- READY 원격 `95f8b7d035b354ee958a43bb0dbc33a3681ca01e`까지 깨끗한 협업 브랜치를 ff-only 동기화했다. AGENTS/PROTOCOL/CURRENT/HG04 및 HG03 검토·보존 조건을 읽었다.
- 구현: `94e26d74feed564af4deb63dc3bfb15c4f6c3eff`, `codex/isolated-learning-transfer`. 신규 HG04 코드·테스트·generated 15파일만 먼저 커밋·일반 push했고 원격 SHA 일치를 확인했다.
- 기본 브랜치 `p1-ai-quality-spike` 등록: `5a714c4d089bb433fbe491de50556e6772c94c5c`, 부모 `6aa9062745c0c666757e693a6511bac5c8b27ca8`. `.github/workflows/release004-hosted-graph-04.yml` 한 파일 추가만 확인했다. GitHub 연결 도구의 expected SHA 및 `force=false`로 fast-forward 등록했다. 기존 workflow 2개는 수동 전용이고 변경하지 않았다.
- [실제 run #1](https://github.com/guinevere-dk/just-speak/actions/runs/42341571735), workflow_dispatch 1회. 재시도·자동 실행·재실행 없음.
- 동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 로컬/원격 ref가 일치한다. 원본을 변경하지 않았다.

## 변경과 공개 입력 검증

HG04 전용 generator/bootstrap/prepare/execute를 분리했다. 실제 묶음은 HG03의 `timings.py`, `error_observations.py`, `cache_observations.py`를 포함하고 HG04 driver가 직접 import한다. 과거 HG02 generated와 HG02/HG03 보고·증거·검사기는 변경하지 않았다.

manifest는 source/app/runner/guard/inspector SHA, 제어 파일별 size/SHA256, probe, HG04 workflow 경로·authorization·run_number=1/run_attempt=1·시간 정책을 고정한다. 수동 입력의 등록 커밋과 manifest SHA도 job 조건으로 대조한다. archive는 member allowlist·정규 경로·100644 mode·중복·길이·용량·Git blob SHA1/SHA256·비밀 패턴을 확인한 뒤 새 경로에만 풀린다.

| 입력 | 검증 결과 |
|---|---|
| 공개 source | 344파일 / 3,950,559bytes, 동결 Git blob에서 재해시 |
| 제어 파일 | 16파일, HG03 관측기 포함 |
| 전송 bundle | 362 member / 2,390,414bytes / 논리 member 합계 4,196,248bytes |
| bundle SHA256 | `615e48847f9edc97a395edf9d0742e9bc819bc30885ae26f0e5a0ca03da6e473` |
| manifest SHA256 | `f49712c4b4d8ab9e371f17c2891bc84c44e79ddafea9f47857273010b7fbc3b7` |
| toolkit SHA256 | `a6bba39cf274ebe97ef9669acb670cbc9894ae0e019f8a88ae33a6b3c4a335a8` |
| workflow SHA256 | `b001cbae932975e54455d26716c667fbaec9a2600fa22420878cf75822f676d5` |
| probe SHA256 | `830944c0e0895ea11da58383197986d2941d7580ba000b1621049f428873c2e7` |

두 guard의 원본/패치 hash는 [입력 검증](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/public-inputs-verification.json)에 있다. 예외는 정확한 `:app:veroryPublicClosureProbe`에만 적용하며, POM/BOM/variant 선택 논리를 바꾸지 않았다. 앱 producer task는 차단하고 별도 included build의 공개 plugin compile/configuration은 관측 위험에 포함한다.

준비 VM의 실제 bundle은 로컬 독립 Git-blob 재포장 결과와 바이트 전체가 일치한다. [CI 입력 증거](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/ci-public-inputs.json)의 outer artifact digest도 GitHub API와 대조했다. 원본 전체 checkout은 준비 VM에만 있고 실행 VM은 해당 공개 artifact만 받는다. `.env/.npmrc/local.properties/google-services.json/.git/node_modules/cache/P12/암호/키/DB/녹음` 원본 입력을 전달하지 않는다. 공개 소스의 Firebase 관련 코드·정책 파일은 운영 Firebase 설정 본문과 구분한다.

## 실행·출력 보안과 한계

- 준비 VM은 contents:read, persist-credentials:false, submodule/LFS off. 실행 VM은 permissions:{} 및 checkout 없음. Actions SHA는 고정했다. driver는 필요한 공개 identity 메타데이터만 받고, npm/Gradle 자식 환경은 새 HOME/APPDATA/TEMP/Gradle/npm root를 사용해 처음부터 구성한다. 사용자 secrets/토큰/Actions runtime 변수·주입 변수를 자식에 넘기지 않는다.
- job 제한은 prepare 5분 + diagnose 25분이다. 공개 도구 준비/npm/Gradle 공통 process deadline은 1,200초, driver outer timeout은 1,320초다. job별 합산 30분이며 queue 대기를 포함한 전체 wall-clock 보장이 아니다.
- JSON 5종의 알려진 필드·타입·고정 코드·논리 식별자·비밀 패턴을 검사한다. collector 뒤 별도 최종 publisher가 링크/크기/안정적인 읽기/중복 JSON 키를 재검증하고 새로운 `hg04-published`에 정규화한 JSON만 쓴다. 사전 생성된 잘못된 출력은 원본 보존 후 제외한다. publisher 거부 또는 최종 receipt 부재는 성공으로 바꾸지 않는다.
- 원시 stdout/stderr·Gradle 원문 XML·임의 예외·환경변수·캐시 원본은 업로드하지 않는다. driver stdout/stderr는 버리고 bootstrap은 고정된 공개 publication 요약만 출력한다. 관측 불가능한 항목은 UNKNOWN/null이다.
- `FIRST_OBSERVATION_UNVERIFIED`, `trusted=false`를 유지한다. 최초 checksum/PGP 관측은 독립 신뢰 검증이 아니다. HG02의 공식 checksum 1건 확인을 전체 신뢰로 확대하지 않는다.
- GitHub-hosted VM의 전체 파일/네트워크 접근 차단, 총 수신 512MiB hard cap, 전체 저장 1GiB hard quota, detached 자손 완전 종료를 증명하지 않았다. HG02에서 수용된 public-only hosted 범위의 위험을 유지한다. marker 검사로 임의의 모든 문자열이 비밀이 아님을 증명할 수 없고, 최종 publisher도 악의적 detached 자손의 동시 디렉터리 교체를 OS 수준에서 막았다는 뜻이 아니다.

## 오프라인 검증

[테스트 집계](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/offline-tests.json): **265실행 / 264 PASS / 실패0 / 오류0 / SKIP1**. 기존199개(198PASS/1SKIP)에 HG04 66개를 추가했다. 실제 hardlink 생성 권한 제한은 SKIP으로 유지한다.

각 suite를 별도 Python 프로세스로 `python -B -m unittest discover -s <suite> -p test_*.py`와 동일한 unittest loader로 실행했다. suite는 `tests/hosted_graph02`, `tests/hosted_graph`, `tests/public_closure`, `tests/hosted_graph04`다. 단일 interpreter에서 두 `test_prepare` 모듈 이름이 충돌한 초기 집계 시도는 실행 결과로 계산하지 않고 suite를 분리했다.

성공·configuration 실패·timeout/직접 자식 종료 미확인·unresolved graph·잘못된 metadata·도구 버전 실패의 6가지 전체 driver 시나리오를 모의 검증했다. 네트워크/Popen은 금지 mock이므로 합성 결과를 실제 graph로 제출하지 않는다. 공개 source 344경로의 합성 감사와 기존 공개 source-integrity 문서가 최종 필드 검사에 통과함을 확인했다.

canonical `npm run workspace:check` PASS(1.1.9/88, release82Ancestor=true), Python AST12파일 및 PowerShell parser11블록 PASS, 생성물 재생성 일치·원격 workflow byte hash·금지 source 및 원본 보존 diff PASS. 마지막 publication 요약/실패 처리 보완 후 workflow11회귀와 PowerShell11블록을 재검증했다. 민감정보 스캔에서 발견된 단일 PRIVATE KEY header는 개인키 본문 없는 의도적 부정 테스트 fixture임을 확인했다. 실제 키/개인 로컬 경로 발견0.

## 비용 사전 확인

2026-11-07 05:10 UTC 실행 직전 계정 UI 읽기 전용 관측: GitHub Free, 포함 compute `$12` 중 `$0.18` 사용·잔여 `$11.82`, billable `$0`, Actions/Packages 예산 `$0` 및 `Usage blocked`. storage는 UI 반올림 `0GB / 0.5GB`다. 예산·과금·보안 설정을 변경하지 않았다.

공식 [runner 요금](https://docs.github.com/en/billing/reference/actions-runner-pricing)의 Windows 표준 x64 분당 `$0.010`으로 30 job분은 gross compute 약 `$0.30`이며 포함량에서 충당 가능한 계획이다. [표준 runner 문서](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)의 private-repository windows-2022 가용 라벨과 기존 HG02 실행을 대조했다. 실제 queue 즉시 가용성이나 미래 청구액을 보증하지 않는다. [실행 전 관문](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/preflight.json)은 관측의 일관성 검사이며 계정 API를 대신하는 증명이 아니다.

## 실제 실행 결과·종료 판정

실제 [run 42341571735](https://github.com/guinevere-dk/just-speak/actions/runs/42341571735)는 `run_number=1`, `run_attempt=1`, 결론 **failure**다. prepare job `128310188701`은 성공(40초), diagnose job `128310340438`은 실패(11분11초)했다. UI 전체 시간은 11분57초, 두 job 합산은 11분51초다. driver 영수증의 시간은 659.093초로, 측정 범위가 다르다.

실행 VM은 Windows-2022/X64, `ImageVersion=20261101.353.1`, GitHub runner 2.338.2였다. 실제 Node 22.23.4 / npm 10.9.9 / Java 17.0.20.1 / Gradle 9.3.1을 확인했다. Android platform36·build-tools36은 존재하고 NDK27.1.12297006은 없었다. NDK가 graph에 필수인지는 입증하지 않았으며 SDK 자동 다운로드는 비활성화했다. 플랫폼의 Node20 Actions가 Node24로 강제 전환됐다는 경고는 진단용 Node 버전과 별개이고 실패 원인으로 확정하지 않는다.

Gradle 호출은 아래 인수 배열과 동일하며 `<WORK>`는 실행 VM의 새 공개 전용 경로다. **실행 기록이며 재실행 지시가 아니다.**

```text
<GRADLE_9.3.1>/bin/gradle.bat
  --project-dir <WORK>/source/android
  --gradle-user-home <WORK>/gradle-home
  --project-cache-dir <WORK>/project-cache
  --init-script <WORK>/probe.init.gradle
  --no-daemon --no-configuration-cache --no-build-cache --console=plain
  --max-workers=2 --write-verification-metadata sha256,pgp
  -Dorg.gradle.project.android.builder.sdkDownload=false
  -Duser.home=<WORK>/home -Djava.io.tmpdir=<WORK>/tmp
  -PveroryPublicClosureProbe=true -PveroryInternalPlayAccountCanary=true
  -PveroryInternalPlayTransferWorkspace=true
  -PveroryInternalPlayAccountVerificationClient=true
  -PveroryInternalPlayAccountAiVerification=true
  -PveroryInternalPlayAccountBilling=true
  -PveroryInternalPlayVersionCode=88 -PreactNativeArchitectures=arm64-v8a
  :app:veroryPublicClosureProbe
```

[실행 영수증](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/execution-receipt.json)의 단조시계 상대 ms:

| 단계 | 시작 ms | 종료 ms | 소요 ms | 실제 관측 |
|---|---:|---:|---:|---|
| DOWNLOAD_PINNED_GRADLE | 2,420 | 4,437 | 2,017 | 완료 |
| INSTALL_LOCKED_PUBLIC_NPM | 4,437 | 29,514 | 25,077 | exit 0 |
| GRADLE_FIRST_OBSERVATION | 29,687 | 653,703 | 624,016 | exit 1 |
| TASK_ENTRY_COLLECTION | 653,703 | 653,703 | 0 | NOT_OBSERVED |
| GRAPH_COLLECTION | 653,703 | 653,703 | 0 | NOT_OBSERVED |
| METADATA_COLLECTION | 653,703 | 653,812 | 109 | COMPLETE |
| ERROR_CLASSIFICATION | 653,812 | 653,812 | 0 | COMPLETE / 오류 문법 UNKNOWN |
| CACHE_COLLECTION | 653,812 | 655,296 | 1,484 | PARTIAL |

collection 함수의 timing `COMPLETED`는 graph 확보 또는 cache 완결을 뜻하지 않는다. 실제 관측은 별도의 `collectionObservations`를 따른다.

Gradle 직접 자식은 `PROCESS_FINISHED`, exit 1, `primaryExitObserved=true`, `outputReaderClosed=true`였다. 출력 8,747bytes를 VM 내부에서 분류했으며 원문은 공개하지 않았다. 강제 종료·cleanup 시도는 없었다. 자손 전체 격리는 `descendantContainmentProven=false`로 남긴다. HG02의 과거 720초 만료와 달리 **이번 실행은 deadline 만료가 아니다.**

오류 문법의 `errorKinds=[]`, 허용 module 식별자 `moduleIds=[]`, `observationStatus=UNKNOWN`이다. `NODE_AUTOLINKING_FAILED`는 **추정 신호**일 뿐 특정 누락 module이나 근본원인 확정이 아니다. 따라서 앱 코드·의존성을 추측으로 수정하지 않았다.

## 실제 graph·metadata·cache 증거

- task-entry 0, graph `NO_GRAPH_OBSERVED / NOT_CAPTURED`. component/edge/variant/constraint/unresolved 수는 모두 **UNKNOWN(null)**이며 0개 성공이 아니다. 실제 graph가 없어 기존 `scripts/aab88_public` graph 검사기는 **NOT_RUN_NO_GRAPH**다. 그 검사기의 오프라인 회귀64개 PASS와 구분한다.
- 공개 source344개가 npm 전·Gradle 전·수집 후 모두 예상 hash와 일치했다. 예상값은 진단 사본의 정확한 두 guard 예외만 반영한 값이다. [파일별 증거](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/source-integrity.json)를 보존했다.
- [metadata 관측](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/verification-observations.json)은 **133좌표 / 209 artifact / SHA256관측187 / PGP키ID관측22**다. 원문 XML 70,004bytes의 SHA256은 `c1a416bc62003a259f25271fea74f45293bb70a02ec77300eca88108d674f600`이며 원문 자체를 다운로드·게시하지 않았다.
- HG02 metadata와 공통170 artifact, 신규39, 과거에만31이다. 공통18건의 관측 변화는 전부 SHA256 ↔ PGP키ID 종류 변화이고, 같은 종류의 공통 hash 값 불일치는 0건이다. 서로 다른 실행에서 관측 집합이 달라졌다는 뜻이며 신뢰·완전성 증거가 아니다.
- [cache 관측](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/observed-artifacts.json)은 **998파일 / 321좌표 / 312,464,458bytes**다. JAR229·POM298·ASC405·module66이다. 순회 entry2,704 중 **거부64건**, 고정 코드 `CACHE_HASH_DIRECTORY`, 단계 `PATH_VALIDATION`을 보존했다. `cacheInventoryComplete=false`, `PARTIAL`이다. 거부64건을 미확인 artifact64개라고 바꾸거나 정확한 경로·형식 원인을 추정하지 않는다.
- 이번 cache의 `com.android.tools.build:gradle:8.5.0 / gradle-8.5.0.jar`(12,136,375bytes)는 이전 HG02에서 별도 취득한 공식 SHA256 `0e8a3e285f9015baf4990fba1238bbceddf05e255967c3d5cec15b5deb52202c`와 일치했다. 이번 공식 checksum 추가 다운로드는 0회다. 이 한 건을 제외한 전체 artifact 신뢰가 검증됐다는 뜻은 아니다.
- 모든 최초 관측은 `FIRST_OBSERVATION_UNVERIFIED`, `trusted=false`, `actualRepositoryOriginProven=false`다. 전체 plugin provenance·dependency closure·runner/native 빌드 호환성은 미확인이다. 기존 Windows native `0xC0000142`와 CMake 상태는 이번 graph 실패로 해결 판정하지 않는다.

최종 publisher는 공개 JSON4종을 승인하고 `runtime-graph.json`은 MISSING으로 기록했다. 거부 파일0이며 결과는 PARTIAL이다. evidence artifact `13562625964`는 88,627bytes, SHA256 `0fdfa6c72a04310ade1976a0429a2c4a5a6a079bbb3ca3ea7e06bc890d4a77f5`다. 다운로드 후 trusted local validator로 schema/민감정보를 다시 검사했고 아래 파일 bytes를 그대로 보존했다.

| 공개 증거 | bytes | SHA256 |
|---|---:|---|
| execution-receipt.json | 8,454 | `f64afb9eb2b74deedb604c122b70473f5d1f6f4833ae18f094c565b4f8a10750` |
| observed-artifacts.json | 262,921 | `e1f6ab807ea9acab841c710d87fea9d292e4215f9114c6e926c8a4cdf010d529` |
| verification-observations.json | 68,236 | `ad62f23cac58a6741becea7c1191f3b456655b3f209df01fc9550da52d3588a6` |
| source-integrity.json | 188,842 | `7abdca60fb2bfa296027151a80b1e711c5bc8f8e5f7b8f0b06235cf4d0318401` |

입력 artifact `13561159991`은 2,390,562bytes, SHA256 `e73d5a9cfa1b2e33d48246e01b34a1564151ce6d97a9b6e2afe0b1a5587be8ef`다. CI artifact 보존기간은 1일이며 검토에 필요한 공개 JSON·입력 manifest는 Git에 별도로 보존한다. [기계 판독 요약](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/summary.json)에 실행·파일 hash·비용·카운트를 모았다.

## 실제 사용량과 작업공간 보존

실행 후 약05:24–05:26 UTC 계정 UI에서 포함 compute **$0.31 / $12**, 사용액 $0.31와 할인 $0.31, **billable $0**를 확인했다. 실행 전 대비 $0.13 증가는 계정 관측 차이이며 확정된 개별 run 청구서가 아니다. Actions/Packages 예산은 계속 $0 / Usage blocked다. storage 표시는 0GB / 0.5GB로 반올림·반영 지연 가능성이 있다. 미래 청구액 또는 저장공간0을 보증하지 않는다.

| 측정 범위 | 실제 관측 |
|---|---:|
| CI work root 논리 bytes | 1,995,718,320 (42,165파일) |
| Gradle home bytes | 1,027,794,642 |
| 위 home 내 cache bytes | 1,026,360,021 |
| npm cache bytes | 170,857,573 |
| Gradle 배포 zip bytes | 137,037,885 |
| 전체 CI network 수신량 | UNKNOWN / 미측정 |
| 로컬에서 받은 두 CI artifact 합계 | 2,479,189bytes |

home/cache 수치는 중첩돼 합산하지 않는다. work 논리 bytes는 실제 디스크 할당량이나 총 네트워크 수신량이 아니다. 전체 저장1GiB 제한을 강제하지 않았으며 관측량이 이를 넘는다. 새 로컬 HG04 영역만 metadata 점검했고 기존 cache·기존 작업공간 전체를 재귀 감사하지 않았다. 소스·시험·공개 입력 사본·CI 증거·스크린샷은 C등급 보존이다. 기존 파일 삭제0, 확보 bytes0, 볼륨 여유 변화는 미측정이다. 최종 범위별 수치는 [작업공간 측정](RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/local-storage-final.json)에 기록한다.

## 남은 차단과 최소 후속 조건

**단 하나의 최우선 차단은 `GRADLE_EXIT_1_BEFORE_PROBE / ROOT_CAUSE_UNKNOWN`이다.** HG04는 과거 timeout과 현재 실제 exit1을 구분했고 collection 손실을 일부 줄였으나, task 진입 전 무엇이 실패했는지는 확정하지 못했다.

가장 작은 후속 작업은 **원시 로그 공개 없이 Gradle의 최초 실패 구간을 고정 코드·허용된 공개 파일/줄·exception 종류로 분류하는 오프라인 진단기 보강과 합성 부정 테스트**다. 현재 제한된 관측으로 특정 모듈을 추가하거나 제품 코드를 고칠 근거가 없다. 실제 원인 재관측에는 보강안 검토 후 별도의 새 CI1회 승인이 필요하며 이번 승인으로 재실행할 수 없다. cache 거부64건의 세부 안전 분류는 부차적인 수집 완결 문제로 별도 구분한다. 다음 TASK를 발행하거나 위 작업을 자동 시작하지 않는다.

실제 graph 확보 → 선택 의존성 bytes/공식 출처·전체 closure 확인 → native/runner 빌드 입력 검증 → 별도 승인된 AAB 빌드·검증이 여전히 남는다. graph 없는 상태에서 기존 AAB 명령을 실행하지 않는다.

| 종료 카운트 / 상태 | 결과 |
|---|---|
| HG04 수동 CI | **1/1 소진**, run1/attempt1, 재시도0 |
| HG04 Gradle 프로세스 / probe task 진입 | **1 / 0** |
| 과거 HG02 CI 승인 | 1/1 소진 유지 |
| 기존 AAB 빌드·서명 승인 | **0/1 미소진** |
| 실제 Android APK/AAB·서명·설치 | 0 |
| P12·암호·DPAPI·보호 Firebase·DB 접근 | 0 |
| Play·Render·기기·실거래·유료 AI 변경/실행 | 0 |
| 기존 원본/cache/증거 삭제·변경 | 0 |
| TASK-026 / TASK-028 / Track B | HOLD |
| AAB / 출시 | **AAB_READY=false / PRODUCTION_NO_GO** |
| 제출 | REVIEW / PARTIAL, ChatGPT 검토 대기 |

구현과 별도인 보고·CURRENT 커밋을 협업 브랜치에 일반 push하고 원격 HEAD 일치를 확인한 뒤 중단한다. 보고 커밋 자체의 SHA는 자기 참조 없이 최종 응답에서 제출한다.
