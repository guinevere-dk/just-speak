**출시상태: NO-GO / 11월 11일 납기 초과**

## 2026-11-14 최신 REVIEW — 공식9파일 검증·a3 사전검사 중단

**구현 PARTIAL / 실행 BLOCKED_BOOTSTRAP_INVENTORY_COMPLETENESS_UNPROVEN.** 알려진3파일과 추가6파일을 공식 원문·제공 checksum으로 확인하고 기존812pin 보존→821pin 후보를 구현했다. 관련460시험 PASS, 코드 `e2651edfd4a0d8455e4403e0e25fd67a62e5a83e`. 실제 graph없음. 정적66좌표 후보와48상속/속성 선언의 범위가 미완결이므로 승인 조건에 따라 a3는 **0회**, 남은1회를 보존했다.

[최신 상세 결과](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-RESULT.md) · [사전검사 요약](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/preflight-summary.json) · [최종 자원](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/resource-observation.json). 추가batch2/3·PhaseA1/1·AAB0/1, 기존실행정책/보호입력 변경0. L1~L5 BLOCKED/L6 UNKNOWN·해제0/6·AAB_READY=false/NO_GO. 같은 TASK에서 공식 metadata의 parent/property/BOM 완결과 필요한 시간 증액 검토가 최우선이며 새실행·새TASK는 시작하지 않는다.

이하 이전 보고서는 당시 결과·권한으로 보존하며 최신 상태로 해석하지 않는다.

---

**출시상태: NO-GO / 11월 11일 납기 초과**

## 2026-11-14 최신 REVIEW — POM 해결·a2 실행, 미등록 입력3개 중단

승인된 POM 한 파일의 기존hash를 보존해 Central 대안만 추가하고 실제 a2 진단1회를 실행했다. 이전 mismatch는 해소됐으나 Kotlin serialization compiler2.1.20 JAR/POM와 Gson parent2.8.9 POM의 checksum 미등록을 strict 검증이 차단했다. 새 입력 신뢰·재실행0. 실제graph없음, a3HOLD, AAB_READY=false/NO_GO. [a2 상세 결과](RELEASE-004-LAUNCH-RECOVERY-02-A2-RESULT.md) · [실제영수증](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/graph-launch-receipt-sanitized.json).

구현 `39dad9fe0c80c093c55889a7fc76984251c12229`, 최종435시험PASS. 추가batch2/3·이전PhaseA1/1·AAB0/1. exit1/자손0, 실행종료누적103분42.748초·hostRX3,778,854,445bytes·root4,943,787,148bytes, 비용0. L1~L5 BLOCKED/L6 UNKNOWN·관문해제0/6. 다음은 정확한미등록3파일 공식대조·증분정책과 보류a3의 별도승인이다. 이하 과거 검토/실행은 당시 기록으로 보존한다.

---

**출시상태: NO-GO / 11월 11일 납기 초과**

## 보존 이력 — 2026-11-14 공식 POM 원인 확인, 당시 실행·신뢰 적용 HOLD

공식 Portal707bytes는 기존expected, 공식 Central1509bytes는 실패actual과 각각 완전히 일치한다. 두 POM의 좌표·직접 의존성은 같고 Central에 설명/라이선스/개발자/SCM 정보가 추가돼 있다. 수집기의 Portal우선 첫성공 pin과 실제 Expo 포함 빌드의 Central우선 순서 차이가 원인이다. strict 검증은 정상 중단했다. [상세 원인·권장 해결·예산 검토](RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-20261114.md).

이번 Gradle0·새hash신뢰0·정책/runner/앱 변경0,70개 검토 시험PASS. 기존 추가1/3/PhaseA1/1/AAB0/1 유지. 권장안은 정확한 POM 하나의 두 공식hash 허용을 별도 검토하고, 기존누적/이번준비를 승계하는120분 상한 및a2한번(최대20분),Cfree12GiB 진입을 승인받는 것이다. 모두 제안이며 미적용. 네트워크8GiB/root10GiB/비용0 유지, 실제graph/AAB없음·출시NO_GO. 아래 이전 실행 기록은 보존한다.

---

**출시상태: NO-GO / 11월 11일 납기 초과**

# RELEASE-004-LAUNCH-RECOVERY-02 — 정리 후 재개 REVIEW (2026-11-14 KST)

**REVIEW / ACTUAL_CHECKSUM_MISMATCH_STOP.** 사용자 승인에 따라 QA RAM 1개를 안전하게 정리해 공간 차단을 해소하고, 공개 입력 전체 검증 및 재개 후보 회귀시험 후 추가 승인분의 **Gradle 1/3**을 실제 실행했다. 이번에는 Expo 플러그인 구성까지 진행했으나 Kotlin serialization 플러그인 POM의 **등록된 SHA-256과 실제 SHA-256이 달라** strict verification이 중단했다. 체크섬 누락이 아니므로 지시서의 명시적 중단 조건을 적용했다. 정책 변경·관측 hash 추가·두 번째 호출은 하지 않았다. 실제 graph 없음, **AAB_READY=false / PRODUCTION_NO_GO**, AAB 빌드·서명0/1 유지.

- 기준: 원격/로컬 `68b6e4d3707d715dedb8803d57ea975151a74ccc` 일치, clean/fetch/ff-only와 workspace 확인. 최신 REWORK와 사용자 “승인한다정리하고 마저 작업해라”를 적용했다.
- 후보 구현: `28721aaf2dbf2f3cf497e3ec8c038a8e236480ff` (graph_launch.py, run-graph.ps1, test_graph_batch.py).
- 정리 별도 커밋: `5f04757745c970d5cd72a40bb81b856618c96388`. [단일 파일 정리 결과](STORAGE-CLEANUP-20261114-RESULT.md).
- [증거 색인](RELEASE-004-LAUNCH-RECOVERY-02-RESUME-EVIDENCE/review-evidence-index.json) · [실제 영수증](RELEASE-004-LAUNCH-RECOVERY-02-RESUME-EVIDENCE/graph-launch-receipt-sanitized.json) · [불일치 근거](RELEASE-004-LAUNCH-RECOVERY-02-RESUME-EVIDENCE/checksum-mismatch.json).

## 정리와 최소 재개 구현

ui-audit AVD의 RAM backing 파일 **1개 /2,684,420,096bytes**만 정리했다. 삭제 직후 C: 여유7,579,021,312→10,263,441,408bytes. 배타적 열기 및 삭제 중 접근 가드, 정확한 LiteralPath, parent/reparse/hardlink 검사를 수행했다. 나머지 AVD96파일의 metadata가 전부 동일했다. RAM 3개·Gradle transforms2곳·기존 실패 공간·키·DB·녹음은 보존했다. 처음 네 파일 일괄 요청은 자동 검토가 실행 전 거부했고, 이후 제안된 한 파일만의 좁은 대안이 승인돼 실행됐다. 상세 승인 정정은 정리 보고서에 보존한다.

기존 a1의 source/tools/cache를 새로 복사하지 않았다. **미시작 a1에만 controlRevision=2**를 허용해 기존 run-graph.ps1/graph-plan.json을 그대로 보존하고 새 run-graph-r2.ps1/graph-plan-r2.json을 결속했다. 기존 plan SHA는 `9502034ba40e403fbde1125ffd3328a122eb16986e0926ed2db3b3d0371fa02e`로 동일하다. 같은 원자적 graph-invocation.json 표식을 사용하며 시작 뒤 revision 변경과 다른 회차로의 전용을 거부한다. 반복 PowerShell provider 호출을 직접 .NET metadata 조회로 줄이되 파일 종류·누락·모든 부모 reparse 검사를 유지했다.

공개 입력 **39,033개**의 전체 Python SHA 검증을 완료했다. 첫 봉인의 120초 준비 예약을 넘겼으므로 그 계획은 실행하지 않았다. 검증이 끝난 미실행 r2 원문을 별도 로컬 파일로 모두 보존한 뒤, **이번에 생성한 r2 manifest/plan/debit의 준비 시간 및 대응 digest만 증가 방향으로 재결속**했다. 원래 v1/source/tools/두 runner 바이트는 변경하지 않았다. 이미 끝난 Python 전체 검증을 재사용했으며 실행기에서도 전체 실제 입력을 다시 대조했다. 이 재결속은 Gradle 재시도가 아니다.

- 최종 plan SHA: `8cbac169ce19980a3d0bcfd4e026779f0b26bfdd27ea5afc42248c19f0907fb5`.
- manifest SHA: `8da01bcad5a2aef63d80239228a2645853814e9a103e94760c9255cbcacd8aba`.
- 새 runner SHA: `d7d419849c92d1f6a50243cd1a9410da8c5df3472b948d0537b4d5dbfb732e64`.
- strict policy SHA: `68853dac3da641ec3cd3419379c4638bbf93c7bab32fd8d74a14b4019e1f6036` (변경0,317component/809artifact/811checksum).

## 실제 실행 및 정확한 중단 원인

명령은 `powershell.exe -NoProfile -NonInteractive -File <BATCH_ROOT>\a1\control\run-graph-r2.ps1 -PlanPath <BATCH_ROOT>\a1\control\graph-plan-r2.json -PlanSha256 8cbac169ce19980a3d0bcfd4e026779f0b26bfdd27ea5afc42248c19f0907fb5 -ApprovedRoot <BATCH_ROOT>\a1`이었다. 봉인된 Java/Gradle9.3.1을 직접 실행하며 요청 task는 `:app:veroryPublicClosureProbe` 하나, `--dependency-verification=strict`를 유지했다. 전체 Java 인수·환경 이름은 로컬 고정 plan/표식에 보존했다. AAB/assemble/bundle/sign 실행0.

감독 시작 **2026-11-14 09:25:06 KST**, 종료09:27:37 KST. 영수증의 startedUtc는 전체 PowerShell 감독 시작이며 Java 시작 시각으로 오인하지 않는다. 실제 Gradle 로그는49초로 표시했다.

| 항목 | 결과 |
|---|---|
| 실패 위치 | expo-modules-autolinking/android/expo-gradle-plugin/expo-autolinking-plugin-shared/build.gradle.kts:4 |
| 좌표 | org.jetbrains.kotlin.plugin.serialization:org.jetbrains.kotlin.plugin.serialization.gradle.plugin:1.9.24 |
| 대상 | org.jetbrains.kotlin.plugin.serialization.gradle.plugin-1.9.24.pom |
| 사전 등록 | 707bytes, SHA256 `e15425b74ed3c48d6aee0f21deef4c4399e96d5e25677bf155954d3816116482`, 기존 공식 Gradle Plugin Portal HTTPS 증거 |
| 실제 관측 | 1,509bytes, SHA256 `b24f5df79d10a8df52b0c7fc2766ec4907ab8c3cefe2b95082c95f3f870a0327`, Gradle 보고 repository=MavenRepo |
| 실패 HTML SHA256 | `f46f30397a42427ea57926f709bede3455e48bb678aafbe0271b9d7a13c5f485` |
| 종료 | exit1, abort=null, 감독 오류failure=null, root 종료true, 자손0 |
| 실제 그래프 | taskEntry0, runtime-graph 없음. component/edge/variant/constraint/unresolved 수 UNKNOWN |
| 승인 횟수 | 이전 Phase A1/1 그대로, 새1/3 사용·잔여2회. AAB/서명0/1 |

실제 수신 origin은 repository 표시만으로 독립 증명하지 못했다. 저장소별 POM 표현 차이인지 변조인지 아직 판단하지 않았다. **실제 mismatch를 missing checksum으로 바꾸거나 관측 cache를 신뢰 근거로 승격하지 않았다.** 추가 다운로드0·실패 후 재호출0·정책 수정0. 실제 graph 검사기는 입력이 없어 NOT_RUN이다.

## 자원 한도·검증·보존

| 항목 | 결과 |
|---|---|
| 사전 준비 차감 | 과거2,031,929ms + 이번905,475ms + 보수적 봉인 예약120,000ms = **3,057,404ms** |
| 실제 전체 PS 감독 | **151,728ms**, 이 중 preflight93,799ms. Gradle 자체49초와 구분 |
| 누적 | **3,209,132ms /53분29.132초**. 종료 시점 잔여 상한390,868ms/6분30.868초이며 이후 준비 시간을 더 차감해야 함. 시간/수신 예산 초기화 없음 |
| 호스트 수신 | 시작761,373,294→종료802,665,698bytes. 구간41,292,404bytes, 준비·다른 호스트 활동 포함. Gradle 전용 다운로드량 아님 |
| 새 batch root | 시작3,878,113,897→종료4,216,479,049bytes/41,488files, 관측 peak동일. 로그/영수증 후속 기록은 추가 metadata |
| 최소 관측 여유 | **9,586,003,968bytes**, 종료9,590,345,728bytes. 8GiB+128MiB 기준 이상 |
| 한도/비용 | 시간·수신·저장·여유 중단 없음. OS hard quota/완전격리 주장은 하지 않음. CI/신규유료자원/유료AI/실결제0 |
| 회귀 | **425 PASS /0 FAIL /0 SKIP** = launch_recovery02 192 + public_closure71 + aab88_candidate27 + hosted_graph10 + hosted_graph02 125 |
| 초기 시험 실패 | 새 junction fixture의 PS5 NonInteractive cleanup prompt1건. 정확한 새 junction의 nonrecursive 삭제로 수정 후192전체 재통과. 실패한 합성 fixture 보존 |
| 실행 후 대조 | 선택된 control/lock/guard/policy13개 SHA 일치. 전체 실행 후 tree byte 불변을 주장하지 않음 |

[시험 증거](RELEASE-004-LAUNCH-RECOVERY-02-RESUME-EVIDENCE/related-tests.json) · [실행 후 대조](RELEASE-004-LAUNCH-RECOVERY-02-RESUME-EVIDENCE/post-control-verification.json) · [준비 차감](RELEASE-004-LAUNCH-RECOVERY-02-RESUME-EVIDENCE/rebind-accounting.json).

동결 app `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, server `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` ref 동일. 실제 키/P12/암호/DPAPI·Firebase·사용자 DB/녹음·기기 접근0. 이전 실패 root/로그/정책과 원본 캐시 보존. raw logs/POM/HTML, 개인경로 포함 manifest와 어댑터 ID는 로컬 Git 제외 보존, 공개 제출은 비식별 요약·해시만 사용했다.

## 출시 관문과 가장 작은 후속 검토

L1 BLOCKED→BLOCKED, L2~L5 BLOCKED→BLOCKED, L6 UNKNOWN→UNKNOWN; 해제0/6. **즉시 공간 차단은 해소됐고 실제 구성 단계는 전진했지만, 단일 최우선 P0는 여전히 L1의 실제 release graph/서명 Internal 앱88 후보 부재**다. 현재 구체적 차단은 위 POM의 체크섬 불일치다. 앱 안정성/권리·운영 비용/복구/Play 관문을 이번 진단 성공으로 대체하지 않는다.

가장 작은 다음 검토는 **해당 POM 한 좌표의 공식 Plugin Portal와 Maven 배포 바이트·의미를 비교하고, 정당한 차이가 입증되는 경우에만 기존 pin을 보존한 정확한 대안 해시 정책을 별도 검토하는 것**이다. 현재 지시가 actual mismatch 시 중단을 요구하므로 이번에는 취득·pin 추가·재호출을 진행하지 않았다. 재개하려면 이 불일치의 검토 결정과 준비를 포함한 현실적인 남은 시간 예산이 필요하다. 남은2회 횟수만으로 시간이나 무결성 조건을 재설정할 수 없다. 새 TASK는 발행하지 않았다.

내부 테스트/공개 출시일은 actual graph·전체 closure·별도 서명 AAB·실기기 E2E·운영/Play 관문이 남아 산정 불가다. TASK-026/028·Track B HOLD, AI 공개 OFF 방침/출시 NO-GO 유지. 결과 REVIEW 일반 push 및 원격 SHA 대조 후 중단한다.

---

## 보존된 2026-11-13 REVIEW (아래 수치는 재개 전 기록)

**출시상태: NO-GO / 11월 11일 납기 초과**

# RELEASE-004-LAUNCH-RECOVERY-02 — 추가 3회 승인 REWORK 결과 (2026-11-13 22시 KST)

**REVIEW / PARTIAL_IMPLEMENTATION / PREEXECUTION_BLOCKED.** 누적 3회 실행기와 공개 입력 준비를 완료했으나, 시작 직전 검사 중 C: 여유가 승인 최소 **8GiB 아래로 감소**해 이 작업의 사전검사 프로세스만 중단했다. **추가 Gradle 0/3, 이전 Phase A 1/1, AAB 빌드·서명0/1**이다. 실제 release graph는 여전히 없다. 조건이 깨진 뒤 재시도·삭제·검증 완화를 하지 않았다.

- clean 확인 및 workspace 검사 후 `ffbd5aab7783b627b50cecc735b05f37cc1571c6`에서 최신 지시 `0f56306ff8005b26a4795b2928c38d2b6ca0f6f7`로 ff-only 동기화. 실행 절차 직전 원격 일치 재확인.
- **구현 `c089355dd1b0bb353b19b8ee3f53d037a84b1741`**: 새 승인 ID·3회 순서·누적 한도·공유 공개 도구와 회차별 fresh source/cache·회귀시험.
- **후속 구현 `ba111b374094bf7c5bbe16815ba54968d1ef056a`**: 긴 해시 검사 전/128파일마다/검사 후 여유 공간 조기 거부. 실제 준비 사본의 이전 실행기·plan은 덮어쓰지 않았다.
- **누적 시간 보완 `5b969494a6f5c7fce06f9fa9d01d776322dbd954`**: 준비시간 증거 SHA를 필수 결속하고, 준비시간+이전 전체 PS 감독+현재 사전검사/종료까지 같은60분에서 차감. 준비시간은 영수증으로 이미 계수한 PS 구간을 제외하며, 영수증 없이 중단된 사전검사와 시도 사이 준비는 포함한다. 누락/음수/되감기/예산 소진을 거부한다. 새 후보는 실제 진단 미실행.
- 작업 권장 Astra Ultra를 읽고 독립 실행 경계 검토 에이전트에 `gpt-6-astra / ultra`를 지정했다. 메인 런타임의 모델/추론 설정은 독립 확인하지 못했다.
- [증거 색인](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/review-evidence-index.json) · [실행 전 중단](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/preflight-space-stop.json) · [최종 입력/출력 상태](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/post-stop-inventory.json).

## 이번에 구현·검증한 진전

| 항목 | 결과와 한계 |
| --- | --- |
| 알려진 Kotlin 누락 | 기존 `kotlin-util-klib-metadata:2.1.20` JAR·SHA1·증거를 재대조, 재다운로드0. 이전805 실행 정책은 보존 |
| 추가 공개 JAR 3개 | 검증된 POM을 근거로 `kotlin-build-tools-impl:2.1.20`, `kotlin-scripting-compiler-impl-embeddable:2.1.20`, `com.android:zipflinger:8.12.0`만 공식 배포처에서 대조. BOM JAR을 요구하지 않음. 아직 실제 선택 결과 아님 |
| strict 정책 | 806후보→**317 component /809 artifact /811 checksum**, 기존 pin 변경0·XML +9/−0, 같은 POM 복수해시 예외2개. Kotlin 두 JAR은 공식 HTTPS+same-origin SHA1, Zipflinger는 공식 SHA256/SHA1. 독립 PGP 서명 검증 없음 |
| 물리 입력 | 이전 고정 manifest의 공개 바이트만 원본 해시 대조 후 새 물리 복사. 도구23,733파일은 한 벌, a1 source/npm/control15,288파일. 추가 공식 파일7개와 새 정책/control을 포함해 **39,031파일 /3,860,891,668bytes** 전체 검증. 기존 compiled cache/하드링크/정션 재사용0 |
| 누적 감독 | 고정 baseline, per-adapter 감소/변경 감지, 순차1→2→3·CreateNew 표식·이전 종료 영수증/plan 해시 결속. 미완료/잔류 자손/관측 실패/abort 뒤 다음 호출 차단. 개별30분·합산60분, 종료 여유60초, 수신/저장/여유128MiB 조기 중단 여유 |
| 시작 전 공간 검사 | 실제 공간 하락을 근거로 해시 루프 시작 전·128파일마다·종료 후 검사 추가. batch 기준8GiB+128MiB. 합성 회귀 통과, 실제 Gradle에 적용해 실행한 것은 아님 |

공식 취득 **9요청 /350,835 응답 본문bytes /재요청0**. `.sha256` 404인 Kotlin 파일을 강한 공식 SHA256 검증으로 표시하지 않았다. [출처](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/maven-preflight-three-jars-provenance.json) · [정책](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/bootstrap-verification-metadata-graph3.xml).

정책 SHA `68853dac3da641ec3cd3419379c4638bbf93c7bab32fd8d74a14b4019e1f6036`, 전체 manifest SHA `81156fc58f47107e2f19c0e0fd3e74837d65ddac295416d4194d2cf688a337a7`, 미실행 plan SHA `9502034ba40e403fbde1125ffd3328a122eb16986e0926ed2db3b3d0371fa02e`. [입력 검증](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/input-validation-summary.json).

## 실제 실행 횟수와 중단 원인

준비된 a1의 `run-graph.ps1`을 위 plan SHA로 호출했으나, 아직 파일별 시작 전 검사를 수행하던 중 호스트 여유가 감소했다. **2026-11-13T13:03:11Z** 중단 영수증의 여유는 **7,558,717,440bytes**로 최소8,589,934,592bytes보다 작았다. 정확한 plan SHA와 실행 경로로 식별한 이 작업의 PowerShell 프로세스1개만 종료했다. wrapper 세션 exit−1은 이 중단이며 **Gradle exit 코드가 아니다**.

시작 표식 없음, `gradle-home/project-cache/temp/output/logs/home` 각각 파일0, graph0을 확인했다. Java/Gradle start0이므로 새 승인 **0/3 미사용**이다. 요청 task는 계속 `:app:veroryPublicClosureProbe` 하나뿐이며 실제 실행되지 않았다. component/edge/variant/unresolved 수량 UNKNOWN, graph 검사기 NOT_RUN, native/CMake 실행 미검증, AAB_READY=false.

| 자원/보존 | 실측 |
| --- | --- |
| 새 진단 root | 39,033파일 / **3,869,488,547bytes**(입력+승인+plan); 10GiB 아래 |
| 별도 metadata | 로컬 task metadata 18,452,775bytes 별도 보존. [준비/저장 집계](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/preparation-storage-summary.json). 강제 디스크 quota 또는 OS 격리 아님 |
| 압축 | 새 공개 tool 사본만 일반 NTFS 압축, 논리3,555,118,157bytes→압축 저장2,192,553,998bytes(Windows compact 집계). `/EXE`, CompactOS, ACL·원본 변경 없음 |
| 볼륨 변화 | 압축 직전9,212,977,152→직후10,243,031,040bytes 여유. 이후7.56GB로 하락. root 논리량 증가만으로 설명되지 않는 호스트 변화이며 원인은 특정하지 않음. 삭제량으로 계산하지 않음 |
| 마지막 관측 | 13:08:19Z 호스트 수신 누적 **94,770,474bytes**, 여유7,524,884,480bytes. 전체 호스트·준비·다른 활동 포함, 진단 전용 통신량 아님 |
| 실행/비용 | 새 Gradle0/3·실행 감독시간0, 실제 앱 빌드/서명0/1, 신규 유료자원·유료AI·실결제0. 승인 baseline부터 안전 중단까지 준비·검사 경과28분43.786초는 별도 보존 |
| 보호 | frozen 앱88/runner/server ref 유지, 이전 실패 root/정책/plan 보존, P12·비밀번호·DPAPI·Firebase·DB·녹음 읽기/변경0, 기존 cache 수정·삭제0 |

새 압축 사본의 모든 실행 입력 SHA 검사는 통과했지만, 이는 **live 여유 공간 관문을 대체하지 않는다**. 공유 Windows의 잔여 파일/네트워크 접근 위험과 관측 한계는 기존 승인 그대로다. 제한을 만족한다고 가정해 Gradle을 호출하지 않았다.

## 시험·출시 관문·다음 한 단계

최종 **422개 PASS /실패0 /제외0**: launch_recovery02 189 + public_closure71 + aab88_candidate27 + hosted_graph10 + hosted_graph02 125. 별도 정책 검증5건 통과. workspace check(1.1.9/88·release82 계보)와 diff 검사 통과. [시험](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/related-tests.json) · [조기 공간 guard](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/future-early-space-guard.json).

| 관문 | 이전→현재 | 남은 조건 |
| --- | --- | --- |
| L1 | BLOCKED→BLOCKED | 새 실제 graph0. 즉시 차단은 C: 공간 미달; 전체 release graph/closure와 정식 서명 AAB 부재 |
| L2 | BLOCKED→BLOCKED | 동일 출시 후보 핵심 실사용 E2E 미검증 |
| L3 | BLOCKED→BLOCKED | 무료3/총33 권리·Play 거래/환불·RTDN 실증 미완료 |
| L4 | BLOCKED→BLOCKED | 비용 통제의 실제 운영 연결/중단·복구 미증명 |
| L5 | BLOCKED→BLOCKED | 실제 배포 구성·독립 백업/복원·운영 책임 검증 미완료 |
| L6 | UNKNOWN→UNKNOWN | 현 Play 정책/계정/트랙 상태 미확인. 이번에는 Console/운영 재조회하지 않음 |

**관문 해제0/6, 최우선 P0는 L1의 실제 release graph/서명 Internal 앱88 후보 부재**다. 즉시 실행을 막는 한 가지 조건은 **C: 여유 공간 부족**이다.

호출 횟수와 시간 잔액은 다르다. 실제 Gradle 감독시간은0이지만, 최초 baseline부터 마지막 자원 확인까지 **33분51.929초를 보수적으로 차감**하는 [준비시간 증거](RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/preparation-debit-explanation.json)를 남겼다. 추가 준비·실행 전 시점의 잔여는 **최대26분08.071초**이며 이후 작업 시간도 차감해야 한다. 새60분을 부여하거나 baseline을 재설정하지 않는다. 미실행 plan은 이 후속 시간 차감에 아직 결속되지 않았으므로 그대로 호출하지 않는다.

최우선 사용자 조치는 **보호 자료를 보존한 상태에서 C: 여유를 안정적으로 확보하는 것**이다. 실행기의 최소는8GiB+128MiB이며, 다운로드·cache 증가와 다른 호스트 활동을 고려해 **12GiB 이상 확보를 권장**한다(성공 보장이 아닌 준비 여유 권고). 삭제 대상을 임의로 정하지 않았고 자동 정리를 실행하지 않았다. 공간 확보 후 같은 작업에서 미실행 plan/실행기 증거를 보존하고 준비시간 차감·최신 guard에 다시 결속한 뒤 전체 입력/호스트 한도를 재검증하면 기존 **남은3회 호출과 남은 누적 시간·수신·저장 예산** 안에서 진행할 수 있다. 추가 graph 횟수 승인은 현재 필요하지 않다.

실제 graph와 의존성 완전성 확인 뒤에도 AAB·서명·Play/실기기·AI·운영 관문은 별도다. 내부 테스트/공개 날짜를 확정할 근거가 없다. 동일 TASK REVIEW로 제출하며 다음 TASK를 발행·시작하지 않는다. TASK-026/028·Track B HOLD 유지.

---

## 보존된 이전 2026-11-13 첫 REWORK 보고 (아래 1/1은 과거 Phase A)

**출시상태: NO-GO / 11월 11일 납기 초과**

# RELEASE-004-LAUNCH-RECOVERY-02 — 자율 REWORK 결과 (2026-11-13 KST)

**REVIEW / PARTIAL / SELECTION_UNVERIFIED.** 공개 실행 입력과 실제 graph 전용 실행기를 구현·검증하고, 승인된 Gradle 프로세스 **1/1**을 실행했다. Gradle9.3.1/Java 시작에는 성공했지만, RN 설정 플러그인의 classpath에서 **미등록 JAR 체크섬 1개**를 strict 검증이 차단했다. 변조나 해시 불일치로 판정한 사건이 아니다. probe task 진입0, 실제 release graph 없음, AAB 빌드·서명 **0/1**. 실패 후 Gradle 재실행0. 기존 승인 1회는 소진됐으므로 추가 실행 없이 제출한다.

- 시작: clean/fetch/ff-only로 `6bfdbcdd593460d33d3eb9f4d9d95a913b7bc1b4` → 최신 지시 `6d2b25236ff4eedada2225d5ffa3b949d2b57f90`. 실행 직전 원격 지시 SHA를 다시 확인했다.
- **실행 구현:** `ec43ac5f7b356976a24ccd724e55353ef4c84f02`(독립 검사기·graph 실행기·시험20파일). **사후 후보 구현:** `5532ea56149cbfe3ea9b7c6d500b6ea886c3a728`(단일 artifact 정책 추가와 부정시험2파일). 앱 기능/동결 runner/서버/CI workflow 변경0.
- 모델: 최신 지시의 Astra Ultra 권고를 확인했고 전략·실행 경계 검토 하위 에이전트에 `gpt-6-astra / ultra`를 명시했다. 메인 런타임의 실제 모델/추론 설정은 독립 확인할 수 없어 적용했다고 단정하지 않는다.
- [실행 요약](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/execution-summary.json) · [실제 종료 영수증](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/graph-launch-receipt.json) · [실행 명령](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/executed-command.json) · [전체 증거 색인](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/review-evidence-index.json).

## 실제로 해소한 차단

| 항목 | 이전 → 이번 증거 |
| --- | --- |
| npm 실행 바이트 | 버전/기존 설치 폴더 확인만 → 동결 lock SHA-512 SRI, 공식 URL, 실제 archive 및 공개 구성원 해시를 연결. **259 설치 위치 / 248 archive / 14,937 공개 파일, 294,096,718bytes**를 새 물리 사본에 준비. 전체 앱 bundling 의존성이나 실제 runtime closure 완료를 뜻하지 않는다 |
| 기존 설치 산출물 | 기존 RN/Expo 설치 트리의 미검증 출력·하드링크를 실행 입력으로 가져오지 않았다. `expo-modules-core`의 기존 추가 산출물 hardlink 거부를 유지하고 검증된 archive 구성원만 사용 |
| Windows 검사 오거부 | 같은 파일의 lstat/fstat 권한 비트 차이를 파일 종류·identity·size·mtime·link 검사와 구분. 실제 변경/링크 거부는 유지 |
| 공개 archive 구조 | expo-sqlite의 Maven 이름공간 디렉터리를 사용자 DB로 오인하던 경우를 실제 패키지 신원/SRI에 한정해 처리. 정확한 @types legacy root, 두 고정 package/version의 byte-identical literal-dot 중복을 제한적으로 정규화. 일반 충돌·탈출·비밀 파일·링크는 계속 거부 |
| 구성 단계 입력 | frozen `resolveAppEntry` 경로를 정적으로 추적해 @expo/config/json-file 및 **중첩 Expo CLI** 위치를 보완. CLI main은 경로 해석용이며 CLI/lifecycle 설치 명령은 실행하지 않았다. [호출 경로](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/configure-hook-static-review.json) |
| Maven 실행 정책 | **317 component / 805 artifact / 807 SHA-256**의 유한 사전 정책을 만들고 실제 Gradle strict 검증에 연결. 공식 출처가 서로 다른 POM 2개에만 검토된 정확한 복수 해시를 허용. wildcard·changing/SNAPSHOT·자동 신뢰 생성 없음. 실제 전체 bootstrap 선택 완료 주장은 하지 않음 |
| 도구 | Gradle9.3.1 기존 ZIP 재사용, Node24.15.0 공식 SHA-256/공개 Authenticode 대조, Temurin17/21 공식 release digest 및 기존 설치982파일 일치 확인. SDK36 rev2/build-tools36/NDK27.1.12297006/CMake3.22.1은 공식 ZIP·공식 SHA-1 목록 대조 후 SHA-256 기록 및 새 사본 준비. SDK에 독립 SHA-256/서명 검증이 있었다고 과장하지 않음 |
| 실제 실행 경로 | 검증된 Java를 직접 실행하고 Gradle9.3.1 ZIP의 실제 `-javaagent`/`-jar gradle-gradle-cli-main` 계약을 사용. shell 문자열 실행 없음. frozen Windows Job helper, 환경 allowlist, 1회 표식, 시간/수신/저장 관측과 자손 종료를 결속 |

[공개 npm 계획](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/npm-public-plan.json) · [공개 도구](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/tools-public-summary.json) · [실행한 Maven 정책](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/bootstrap-verification-metadata.xml) · [파일별 신뢰 근거](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/maven-bootstrap-trust-manifest.json).

실행 사본의 **39,024파일 / 3,860,526,110bytes**는 사전 검증한 Git/npm/공식 ZIP 목록과 모두 일치했다. 전체 고정 입력은 실행 후에도 변경0이다. 원본 Git의 공개344파일 중 진단용 두 가드만 기존 정확한 예외로 패치했고, frozen branch에는 적용하지 않았다. [실행 전 대조](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/stage-origin-comparison-v2.json) · [실행 후 대조](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/post-execution-input-verification.json).

공식 CMake ZIP의 공개 Windows 샘플 `Windows_TemporaryKey.pfx` 2,560bytes는 복사/해시 검사 과정에서 발견됐다. Android graph에 불필요하므로 이번에 만든 사본 밖에 보존하고 입력에서 제외했다. 인증서 파싱·서명 사용은0이며 실제 사용자 P12/비밀번호/DPAPI와 무관하다. 키 파일 차단 규칙을 완화하지 않았다.

## 단 한 번의 실제 Gradle 결과

- 시작 `2026-11-13T04:36:33.5468259Z`, 종료 `04:37:15.7576737Z` (KST13:36:33~13:37:15).
- 감독 경과 **42.191초**, Gradle 로그 자체 표시37초, exit **1**, 자손 잔류 **0**, root process 종료 확인. timeout/output/resource abort 없음.
- 요청 task `:app:veroryPublicClosureProbe`; `internalPlayReleaseRuntimeClasspath`를 목표로 했다. `--dependency-verification=strict` 사용, `--write-verification-metadata`/sign/bundle/assemble 호출0.
- `settings.gradle:21`의 `com.facebook.react.settings` 해석 중 `:gradle-plugin` classpath 검증에서 멈췄다. **`org.jetbrains.kotlin:kotlin-util-klib-metadata:2.1.20`의 JAR 체크섬이 사전 정책에 없었다. POM 체크섬은 있었다.**
- 새 공개 cache에서 확인된 JAR: **101,446bytes**, SHA-256 `f2d5e684715b920b6084968e6c33c8bb05b0b6b97919800e2f221d9418240c7d`. 원래 정책과 실제 받은 파일 사이의 hash mismatch가 아니라 **missing checksum**이다.
- HTML 검증 보고서 SHA-256 `ee4617921e9c5e70760fd6ca4e6d805216613c54f66441ee7c05f7acbbb49eea`; stdout `c8f159cfb20f8048fa6d4a875a36dda0f92b9e74b87a8b5a0d239ac8c7ce3d6a`, stderr `b37e8cac988164ee7d34908ba70bbfd3f5da6b5740bf92211d8917617ba80ef9`. raw log/HTML은 로컬 보존, 공개 커밋에는 요약/해시만 포함.
- **probe task 진입0, graph 파일0. component/edge/constraint/variant/unresolved 개수 UNKNOWN.** 이를 합성 그래프나 runtime PASS로 대체하지 않는다. 실제 그래프 검사기는 입력이 없어 NOT_RUN이다.
- 이번 Java/Gradle 시작 성공은 Windows native `0xC0000142` 문제의 영구 해결이나 CMake/NDK 컴파일 성공을 증명하지 않는다. 앱 native 빌드·Hermes bundling은 NOT_RUN이다.

## 한도·신뢰 경계·보존

| 관측 | 결과 |
| --- | --- |
| Phase A / 재실행 | 실제 Gradle **1/1**, 실패 후 재시도0. probe 진입0은 승인 미소진을 의미하지 않음 |
| AAB/서명 | **0/1 미소진**, 이번 작업에서는 실행 금지 유지 |
| 최초 root / 여유 | 3,869,059,483bytes / C:16,316,645,376bytes |
| 최종 root | **39,392파일 / 4,102,749,437bytes**. 관측 peak4,102,745,993bytes, 종료 로그/영수증 때문에 최종값이 조금 더 큼.10GiB 미만 |
| 호스트 수신 | 시작 보수적 charge3,352,001,498bytes → 종료3,393,361,477bytes. 실행 구간 관측 delta **41,359,979bytes**, 다른 프로세스 포함.8GiB 미만 |
| 최소 여유 | 실행 중 최저 관측16,085,770,240bytes.8GiB 이상 |
| 준비 취득 | 알려진 공개 payload 본문 **1,609,722,716bytes**. 메타데이터/TLS/redirect/기타 호스트 통신 및 사후 단일 JAR 검증과 분리. [취득 집계](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/network-acquisition-summary.json) |
| 과금 | 신규 CI/유료 자원 활성화0, 유료 AI/실결제0. 기존 운영 계정 청구 조회는 성공하지 못했으므로 확인했다고 하지 않음 |
| 삭제/기존 변경 | 기존 자료·cache·SDK·동결 app/runner/server 변경0, 삭제0. 새 샘플 파일은 이동 보존. 생성 Python bytecode4개는 개별 로컬 Git 제외로 보존 |

호스트 수신은 Windows의 중복 alias 합산을 피한 실제 물리 adapter 집합으로 관측했다. 작업 시작 전부터 누적된 counter 전체를 보수적으로 charge했고, 식별자는 Git에 넣지 않았다. OS 격리·egress 차단·강제 quota가 아니다. 물리 adapter 집합 변경/counter reset·관측 실패면 중단하도록 했다. 검증한 공개 코드도 공유 사용자 권한의 다른 파일/네트워크에 접근할 기술적 잔여 위험이 있으며, 기존 Phase A 승인이 이 경계를 수용했다.

frozen build의 JitPack 선언은 바꾸지 않았다. 해당 resolver 조회 가능성을 기록하며, JitPack 관측으로 신뢰를 생성하지 않는다. strict checksum은 **바이트**를 통제하며 실제 배달 저장소 origin을 강제하는 방화벽은 아니다. HTTPS/공식 checksum/과거 바이트 대조는 독립 publisher 서명이나 코드 무해성 증명이 아니다. 실행 정책과 원본 cache는 실패 뒤 변경하지 않았다.

## 검증 및 나머지 출시 관문

**401개 PASS / 실패0 / 제외0**, workspace check·최종 diff 검사 통과. 신규168 + public_closure71 + aab88_candidate27 + graph guard10 + HG02 125. 기존 CI에 내장된 과거 검사기 bytes는 계속 원래 hash로 검증하면서, 별도로 발전하는 현재 `inputs.py`와 강제로 동일시하던 시험만 분리했다. historical workflow 파일은 변경하지 않았다. [시험 결과](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/related-test-results.json).

| 관문 | 이전 → 현재 | 이번 확인과 남은 조건 |
| --- | --- | --- |
| L1 서명 배포 후보 | BLOCKED → BLOCKED | 공개 실행 입력·strict 실행기 구현, 실제 Gradle1회. 체크섬 누락 차단으로 release graph 미확보. 서명 AAB 없음 |
| L2 핵심 앱 E2E | BLOCKED → BLOCKED | 같은 정식 후보의 녹음/보존/AI E2E 없음. QA06 vault=false APK와 정식 목표를 혼동하지 않음. 후보 analysis 경로503도 남음 |
| L3 무료/구독 권리 | BLOCKED → BLOCKED | 무료3/총33/12,900원 코드와 실제 상품·RTDN/환불 경로 실증은 별개. subscription-only 비용 composition 연결 미검증, 새 실결제0 |
| L4 AI 비용 방어 | BLOCKED → BLOCKED | 기존 test-only 예산/ASR/token 후보 유지. gateway/운영 mode·실제 단일 권한과 공급자 한도 UNKNOWN |
| L5 운영/복구 | BLOCKED → BLOCKED | 승인된 Render workspace 읽기 시도는 인증 handshake만 반환해 현재 서비스/배포/디스크 자료0. 운영 복구/backup 미실행 |
| L6 Play 정책/접근 | UNKNOWN → UNKNOWN | 승인된 정확한 기존 Production 탭을 직접 선택했지만 Chrome 제공자가 사용 불가. 탭 목록·다른 탭·개인정보·DOM 열람0. 계정 권한 거부나 정책 FAIL로 오인하지 않음 |

**관문 해제0/6**이며 L1의 입력/실행 증거만 실질적으로 진전했다. `PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false`와 AI 공개 기능 OFF 방침 유지. OFF 방침은 현재 운영 flag를 실측했다는 뜻이 아니다. [관문 근거](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/remaining-gates.json).

## 실패 후 준비한 후속 정책 — 실행하지 않음

새로 지목된 JAR 한 개를 [Maven Central 공식 파일](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-util-klib-metadata/2.1.20/kotlin-util-klib-metadata-2.1.20.jar)과 다시 대조했다. 실제 cache와 공식 응답101,446bytes/SHA256이 일치하고, [공식 SHA1](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-util-klib-metadata/2.1.20/kotlin-util-klib-metadata-2.1.20.jar.sha1) `0bb2c7b2d5fda851d4b4077f30e4bc1596788de9`도 일치한다. SHA256/SHA512 sidecar는404, PGP 서명은 취득했으나 검증하지 않았으며 과거 HG04의 동일 JAR 관측도 없다. 따라서 근거는 **공식 HTTPS 응답+현재 byte 일치+같은 출처 SHA1**이고 독립 publisher 서명이나 강한 공식 checksum 근거라고 하지 않는다.

사후 HTTP5회/응답 본문102,175bytes, 동일 URL 재시도0. 원래805-policy와 manifest, v2/v3 준비 이력은 로컬에 보존했다. 최종 **v4 후보는 원래 XML 대비3줄 추가/삭제0, 기존 pin 변경0**,317components/806artifacts/808checksums/같은 두 복수해시 예외다. SHA1 응답의 URL/status/size/SHA256까지 별도 고정한 증거와 바인딩하며, 관측 cache 자체를 신뢰 근거로 승격하지 않는다.

- [미실행 v4 XML](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/bootstrap-verification-metadata-v4.xml): `69dc1648413bd098c1cef610484f17ffe295d7f2c771e146a3117d8873688d99`.
- [미실행 manifest](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/maven-bootstrap-trust-manifest-v4.json): `cbb0fba090e9963a447c7648ac0370c1e4963679174771d731fa67ac89522519`.
- [고정된 사후 근거](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/maven-post-graph-missing-artifact-reviewed-v3.json): `8d58308c49a22839666bdf65501434d202ac1db0dd2e34783a78acd3cca46b74`.
- [후보 검증](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/maven-policy-generation-v4.json): 알려진 누락1개 보완, unknown future artifact 계속 거부. **실제 root 정책 미변경, Gradle 추가0, retryAuthorized=false, AAB_READY=false**.

401개 시험 중387개는 첫 실행 전, 추가14개는 이 후보의 기존 pin/출처 바인딩·위조/누락 응답 거부를 검증한다. 다음에 미등록 입력이 더 발견될 가능성을 배제하지 않는다.

## 현재 최우선 P0와 최소 다음 경계

**L1: 검증된 실제 release graph가 없어 서명된 앱88 Internal 후보를 만들 수 없다.** 이번에 드러난 첫 누락은 위 Kotlin JAR 1개로 특정됐지만, 이것을 추가하면 모든 미래 입력이 완결된다는 보장은 없다. 실패 후에는 새 공식 증거와 **별도 후속 정책 후보**만 준비하며 실행한805-policy는 보존한다. 사후 검증의 상세 결과는 위의 미실행 정책 후보 절에 기록했다.

추가 실행을 원하면 **동일 frozen source·graph task·엄격 검증·비밀 제외·30분/8GiB 수신/10GiB 새 root/C:8GiB/0원 조건에서, 검토한 누락 artifact 추가 정책으로 graph 최대1회 추가**를 승인받아야 한다. 기존 실패 root/cache를 무검증 재사용하지 않고 보존한다. 자동 재실행·검증 완화는 없다. 이것은 AAB/서명·Play/운영 승인이 아니다.

추가 graph와 선택된 전체 공개 closure를 확인한 뒤에만 서명 실행 입력/오프라인 계획을 완성해 AAB 승인을 요청할 수 있다. 소유자의 현재 Play code88/정책/Production 접근 확인, Render 연결을 통한 실제 구성 확인도 필요하다. 해당 읽기 권한을 새로 요구하는 것이 아니라 현재 연결/자료가 없다는 뜻이다. 내부 테스트 배포일·공개 출시일은 아직 산정할 근거가 부족하다.42초 진단 종료를 AAB/Play 심사 소요로 외삽하지 않는다. 모든 작업은 동일 TASK REVIEW로 제출하며 다음 TASK를 발행하거나 시작하지 않는다. TASK-026/028·Track B HOLD 유지.

---

## 보존된 2026-11-12 최초 REVIEW 원문 (아래 수치는 당시 실행 전 상태)

# RELEASE-004-LAUNCH-RECOVERY-02 — RESULT

**출시상태: NO-GO / 11월 11일 납기 초과**

**REVIEW / 실행 전 중단.** 승인된 Phase A의 사전 인벤토리를 확인했다. Gradle이 구성 단계에서 실행할 **플러그인 바이트를 검증된 배포본과 연결할 증거가 부족**해 호출 전에 중단했다. Gradle **0/1**, graph 수집 **0/1**, AAB 빌드·서명 **0/1**. [승인 지시서](../tasks/RELEASE-004-LAUNCH-RECOVERY-02.md)

2026-11-12 KST. 로컬 `e35c1b9335679eea55a611e7beffda0bbf199767` clean 확인 후 fetch, ahead0/behind7, ff-only로 `589a63fd4301f0ab4d346764f09099bc20621026`에 동기화했다. `npm run workspace:check` exit0, 1.1.9(88)와 release82 계보 확인. 모델 GPT-6.1 Sol, 요청 High 적용 여부는 독립 확인 불가.

## Phase A 실행 전 인벤토리

| 입력 | 확인 결과와 적용 범위 |
| --- | --- |
| 기준 | 원격 앱 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad` 일치. 대상 `com.justspeak.app` 1.1.9(88), internalPlayRelease, ARM64/Hermes |
| 공유 호스트 | 이번 승인에 공유 Windows의 파일·네트워크 잔여 위험이 포함된다. 별도 짧은 root 후보 `C:/b/lr02-589a63f`는 미존재, `C:/b` reparse=false. C: 여유 최종 관측 24,989,589,504bytes로 실행 전 8GiB 기준 충족. root 생성 및 하위 항목 검사는 미도달 |
| Gradle 9.3.1 | 기존 binary ZIP 137,037,885bytes, SHA-256 `b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06`. 고정 앱의 wrapper JAR 46,175bytes, SHA-256 `b3a875ddc1f044746e1b1a55f645584505f4a10438c1afea9f15e92a7c42ec13`. 두 값 모두 [공식 Gradle 배포 체크섬](https://gradle.org/release-checksums/) 일치 |
| Node/JDK | 기존 설치 메타데이터 Node 24.15.0, Eclipse Adoptium JDK 21.0.11 및 17.0.19 확인. 배포 archive와 설치 tree의 완전한 무결성 결속은 미검증. 실행 없이 메타데이터만 확인 |
| Android 도구 | QA06의 지정 SDK 위치에서 API36 rev2, build-tools36.0.0, NDK27.1.12297006 메타데이터와 CMake 3.22.1 디렉터리 확인. CMake 실제 선택·패키지 해시·JNI 호환은 미검증. 최초 셸의 기본 SDK 위치에서 메타데이터를 찾지 못해 QA06의 명시 위치로 대조했다 |
| Node 설정 코드 | 앱 lock Git blob SHA-256 `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce`. 공식 npm URL/SHA-512 SRI가 있는 RN Gradle plugin 0.86.3, Expo autolinking 57.0.13, Expo 57.0.23의 QA06 설치 버전 확인. 설치된 package.json 버전 일치로 실행 파일 전체 해시를 보증할 수 없다 |
| 기존 cache 재사용 | QA06의 Gradle 홈 존재만 확인. cache를 복제하거나 재귀 탐색하지 않았다. Gradle ZIP과 기존 RN archive의 검증 기록은 재사용 후보이며 QA06 Debug 성공이나 공개 입력 4개 검증을 전체 release 입력 검증으로 확대하지 않았다. [QA06](RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md) · [UNBLOCK-03](RELEASE-004-LOCAL-AAB88-UNBLOCK-03-RESULT.md) |

### 호출 전 중단 근거

고정 앱 `android/settings.gradle`은 `node require.resolve`로 RN/Expo 패키지 위치를 찾고 RN 및 Expo의 Gradle 플러그인을 included build로 가져온다. 앱 task guard에 도달하기 전에 설정 코드와 공개 플러그인이 실행될 수 있다. `expo-modules-autolinking@57.0.13`의 lock SRI는 확인했지만 기존 설치 tree를 검증한 해당 archive 증거는 확보하지 못했다. AGP·Kotlin·Foojay 등 Gradle 플러그인에도 독립적으로 검증된 Maven 실행 입력 목록이 없다.

앱과 runner의 고정 Git tree 및 QA06의 정확한 외부 검증 파일 경로에서 `android/gradle/verification-metadata.xml`이 확인되지 않았다. HG04 관측 자료는 133개 좌표·209개 artifact이며 `trusted=false`, `actualRepositoryOriginProven=false`다. 이 파일을 검증 기준으로 채택하지 않았다. Gradle ZIP/Wrapper 검증은 실행될 Maven 플러그인 검증과 별개다. 출처가 확인된 실행 입력을 먼저 결속해야 하며, 전체 **선택 결과** 검증은 graph 수집 뒤에 수행한다. 이 중단은 과거 guest 요구를 되살리거나 미수집 그래프를 선행조건으로 삼은 것이 아니다. [고정 graph guard와 검증 요구](../../scripts/hosted_graph/README.md) · [HG04 근거](RELEASE-004-HOSTED-GRAPH-04-RESULT.md) · [Gradle 의존성 검증 설명](https://docs.gradle.org/current/userguide/dependency_verification.html)

### 확인한 graph 경로

기존 단일 task 후보는 `:app:veroryPublicClosureProbe`, 대상은 `internalPlayReleaseRuntimeClasspath`다. 공개 사본의 두 정확한 variant guard 예외는 해당 task만 허용한다. init script는 main build의 다른 task를 거부하고 `ResolutionResult`에서 component/edge/constraint/variant/unresolved를 읽는다. 별도 included build의 plugin 구성·컴파일은 그 전에 발생할 수 있다. 사본 생성, 패치 적용, task 시작·종료 및 자손/로그 계측은 미실행이다. [probe 계약](../../scripts/hosted_graph02/README-probe.md)

| 정적 입력 | Git blob 바이트 | SHA-256 |
| --- | ---: | --- |
| 앱88 `android/settings.gradle` | 1,266 | `f9f11ccf33de131b8451dc5de8be3b1336e83db488327d7f96edf7a57d0f97d1` |
| 앱88 `android/build.gradle` | 556 | `bdb916d3fe7085c9e9f3bb45bd5eacb97f5d2c5a2b2af965642f7d904739ca68` |
| 협업 `probe.init.gradle` | 9,940 | `830944c0e0895ea11da58383197986d2941d7580ba000b1621049f428873c2e7` |
| 협업 `guard_patch.py` | 3,830 | `2ec5b28f70f73515573dd29a9c36b2999d385ebf740309185c0da0c390e442d0` |
| HG04 `verification-observations.json` | 68,236 | `ad62f23cac58a6741becea7c1191f3b456655b3f209df01fc9550da52d3588a6` |

**결과는 `SELECTION_UNVERIFIED / BLOCKED`.** actual graph·receipt·exit code 없음. component/variant/constraint/edge/unresolved 수 UNKNOWN, runtime closure 검증 NOT_RUN. 입력 사본 및 실행 산출물 0파일/0bytes, 공개 의존성 payload 다운로드 0bytes, Gradle 경과0초. 호스트 수신량은 실행 계측 미시작이므로 미측정이다. Git과 공개 공식 문서 조회를 별도로 수행했다. 30분·호스트 수신 8GiB·신규 root 10GiB는 실행 시 관측 후 중단할 기준이며 OS 강제 한도가 아니다. 유료 자원·재시도 0회.

## 다음 작업 제안 한 건

**플러그인 부트스트랩 입력 검증**을 다음 작업으로 제안한다. Gradle 호출과 분리해, 고정 lock의 Expo autolinking 및 실행 npm 입력을 공식 배포 archive의 SRI와 일치시키고 설치 tree를 대조한다. HG04의 공개 관측 목록은 조사 후보로 활용한다. 실제 실행될 plugin marker·구현 JAR·전이 입력은 공식 저장소 배포 증거와 독립적으로 대조해 좌표·크기·SHA-256을 고정한다. 고정 도구를 포함한 검토 manifest와 외부 Gradle 검증 정책을 후보 실행 경로에 결속하고, 누락·예상 밖 실행 입력은 차단한다. 신뢰 기준을 확보할 수 없는 항목은 파일 단위로 보고한다. 이후 이 증거와 graph-only 경로의 자손 종료·로그·호스트 수신·시간·저장량 계측이 갖춰졌을 때 미소진 Phase A를 재검토할 수 있다.

**Phase B 승인안은 대기 상태다.** 실제 선택 결과와 전체 공개 closure, 동결 runner의 `REVIEWED_OFFLINE_CLOSURE` schema와 별도 digest가 먼저다. 소유자가 Play code88 수용 여부 및 Firebase 앱·패키지·공개 인증서 연결을 확인한다. 실행 입력은 기존 검증 Gradle ZIP 137,037,885bytes, 고정 Node/JDK/SDK·NDK/CMake 및 검증 manifest의 공개 파일이다. QA06의 최종 root 5,461,517,385bytes와 성공 launcher 538.5초는 Debug 비교치다. release 입력 총량·소요는 미산정이며 Phase A의 30분/10GiB를 Phase B의 승인 한도로 전용하지 않는다. 실제 closure 합계·디스크 여유·오프라인 dry 검토로 예상치를 산출한 후, 독립 오프라인 staging과 child-only 비밀 주입·자손 종료 조건에 한해 서명 AAB 최대 1회를 별도 요청할 수 있다. 현재 Phase B 실행 승인을 요청할 근거는 없다.

## 출시 현황과 제출

- L1 BLOCKED→BLOCKED, L2 BLOCKED→BLOCKED, L3 BLOCKED→BLOCKED, L4 BLOCKED→BLOCKED, L5 BLOCKED→BLOCKED, L6 UNKNOWN→UNKNOWN. **변화 0/6.** L1 서명된 Internal 앱88 후보가 최우선이다. [출시 현황표](../RELEASE-004-LAUNCH-GATES.md)
- 내부 테스트 배포 가능일 미산정. 검증된 실행 입력, 그래프, 서명 AAB, Play Internal 수용 및 테스터·안전 설정 승인이 필요하다. 공개 출시 가능일도 미산정이며 L1~L6 실증과 외부 심사에 의존한다.
- 앱/runner/server/08 원격 기준과 기존 자료 보존. AAB/Play·기기/AI/결제·Firebase/Render/DB 접근·변경 0회. P12/DPAPI·사용자 데이터 열람0, cache/신규 root/삭제0. TASK-026/028·Track B HOLD.
- `PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false / 기능 OFF`. 구현 및 새 테스트 변경0, 문서 3개와 정적 diff·링크·민감정보·원격 SHA 검증 후 REVIEW 제출. 다음 READY는 ChatGPT 검토 대기.
