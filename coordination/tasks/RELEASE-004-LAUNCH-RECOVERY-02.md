# RELEASE-004-LAUNCH-RECOVERY-02 — 앱88 Internal Play 서명 후보: 로컬 release graph 1회 진입

- **상태: REWORK / BOOTSTRAP_PROVENANCE_ONLY_FIRST.** 2026-11-12 ChatGPT 검토 결과 같은 작업 내 부트스트랩 신뢰 검증을 보완한다. 기존 사용자 승인 Phase A의 비서명 release graph 최대 1회(현재 0/1)는 아래 조건을 만족할 때만 가능. AAB 빌드·서명은 여전히 금지한다.
- 작성자: ChatGPT / 2026-11-12 KST
- **권장 모델: GPT-6.1 Sol / High (필수 아님).**
- 대상: `codex/isolated-learning-transfer`, 기준 REVIEW SHA `e35c1b9335679eea55a611e7beffda0bbf199767`. 작업 시작 때 ff-only·clean·원격 freshness·현재 지시서 상태를 다시 대조.
- **출시상태: PRODUCTION_NO_GO / 11월 11일 납기 초과.** L1–L5 BLOCKED, L6 UNKNOWN, AAB_READY=false, PUBLIC_COST_CLOSURE=false, AI 공개 기능 OFF. 이번 목표는 **L1 한 개의 실제 graph 차단을 줄이는 것**이다.

## 0. 전제·읽기

`AGENTS.md`, `coordination/PROTOCOL.md`, `coordination/CURRENT.md`, `coordination/RELEASE-004-LAUNCH-GATES.md`, [LAUNCH-RECOVERY-01 결과](../reports/RELEASE-004-LAUNCH-RECOVERY-01-RESULT.md)와 [ChatGPT 검토](../reports/RELEASE-004-LAUNCH-RECOVERY-01-CHATGPT-REVIEW.md), [SELECTION-04 차단](../reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md), [UNBLOCK-03 부분 입력](../reports/RELEASE-004-LOCAL-AAB88-UNBLOCK-03-RESULT.md), [QA06 빌드 선례](../reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md), frozen runner/variant 가드 관련 파일만 읽는다. 보호 사용자 파일·키·운영 환경의 내용은 조회하지 않는다.

- 고정 앱: `release/minimal-88-20261103` @ `0e632c59d775e072936044d5dce247ae74fb8cc2`.
- frozen 서명 runner: `release/isolated-play-signing-20261104` @ `b48b187cc959e177dea71d8363c3daacdee7bfad`.
- 목표 배포 식별자: `com.justspeak.app` / `1.1.9 (88)` / `internalPlayRelease`, ARM64, Hermes. QA06의 `.qa` / vault=false APK는 이 목표를 대체할 수 없다.
- 공개 입력 부분 검증은 complete closure가 아니다. Node/JDK/Gradle/Android SDK·NDK·CMake·Gradle 실행 플러그인 출처·해시·정확한 선택 variant를 구분한다.
- 기존 `release graph 0/1`과 `AAB build+sign 0/1`는 **각각 조건부 미소진**. 이 문서는 어느 쪽도 새 권한 없이 자동 실행하도록 승인하지 않는다.

## 1. 승인된 **새 위험 경계** — 2026-11-12 사용자 승인

SELECTION-04는 실제 guest/OS 파일·egress 격리/강제 quota를 요구했으나 증명되지 않아 멈췄다. 제안 경로는 **QA06이 실행됐던 공유 Windows 개발 호스트의 별도 신규 짧은 물리 디렉터리**다. 이는 OS sandbox가 아니다. 실행되는 Gradle/플러그인 코드가 같은 Windows 사용자에게 허용된 다른 파일·네트워크에 기술적으로 접근할 가능성을 제거하지 못하며, 시간/네트워크/저장은 **관측 및 중단 목표이지 OS 강제 상한이 아니다**.

**2026-11-12 사용자 답변 “승인한다”**는 ChatGPT가 설명한 공유 Windows 잔여 파일·네트워크 접근 위험과 아래 정량 범위를 수용한 것이다. 따라서 이 작업의 Phase A에 한해서 새 경로·공식 공개 다운로드·Gradle graph 호출을 허용한다. 기존 guest 한정 승인, QA06 승인, AAB 1회 승인만으로 다른 로컬 release 작업을 허용하지는 않는다. 다른 권한·행동으로 확대하지 않는다.

**승인된 단일 실행 범위(Phase A만):** 위 공유 Windows 잔여 파일·네트워크 접근 위험을 이해한 상태에서 정확한 앱88/frozen runner에 대한 **비서명 release dependency graph Gradle 최대 1회**, 공식 공개 다운로드와 신규 짧은 경로 사용. **호스트 수신 관측 누적 8GiB, 신규 root 저장 10GiB, 30분, 선행 C: 여유 8GiB 이상, 비용 0원, 실패 재시도 0회**. host counter는 Gradle 전용이 아님. threshold 초과·관측 실패·무결성 미검증 시 안전 종료/기존 증거 보존. **기존 AAB build/sign 승인은 이번에는 소진하지 않으며, 실행도 금지**.

## 2. Phase A — READY로 허용된 단일 작업

1. 사전 인벤토리: Windows 호스트·로컬 사용자 프로세스 경계·바인딩된 SHA, 공식 Gradle/JDK/Node/Android 도구 버전·source/검증 방법, Gradle bootstrap 및 실행될 코드/플러그인의 출처·무결성, QA06 검증된 **공개** 도구와 cache의 재사용 가능 범위를 최소 경로로 확인한다. 검증 불가능한 실행 파일/플러그인, 사설 미확인 미러, user-scoped 비밀 의존, 모호한 JNI/SDK 버전이면 Gradle 전 STOP. 전체 selected runtime graph가 아직 없는 것은 당연하므로 bootstrap 검증과 graph 이후 closure 검증을 혼동하지 않는다.
2. 새로운 명시 경로 **하나**의 reparse/hardlink 충돌, 원본 불변성·저장 예산·쓰기 범위를 확인하고 고정 Git 소스의 필요한 공개 파일만 **물리 복사**한다. 원본 repo, 사용자 홈·Documents·P12/DPAPI/Firebase/DB/음성·기존 cache 내용을 포괄 복제하거나 기존 staging의 무검증 재사용 금지. 신규 root 생성/다운로드 전 승인 여부 및 소유권 검증.
3. Gradle은 단일 resolution-only 경로로 `internalPlayReleaseRuntimeClasspath`의 실제 selected component/variant/constraint/edge/unresolved를 **최대 한 번** 수집한다. 기존 runner의 정확한 graph-only task guard를 근거로 task 이름·플러그인 실행범위를 미리 감사해 결정한다. `bundle/assemble/sign`이나 빌드 graph를 혼합 호출하지 않는다. 실행 시 작업 자손 종료·로그 출력 한도·호스트 IP 수신 delta·경과시간·root 저장량을 monitor하여 이상·한도 임박·monitor 실패는 중단. **Gradle 프로세스가 시작되면 실패해도 1/1 사용으로 계수**한다.
4. 실제 graph receipt와 독립 SHA/선택 결과를 남긴다. Node/npm/Gradle/Maven/toolchain의 **전체 공개 closure 검증은 실제 선택 증거 수집 후** 수행한다. 런타임/constraint/BOM을 혼합하거나 missing edge를 수기로 보간하지 않는다. graph가 partial이면 `SELECTION_UNVERIFIED / BLOCKED` 및 다음 최소 입력을 정확히 기록한다. 성공하더라도 `GRAPH_OBSERVED_ONLY` 또는 `PUBLIC_CLOSURE_VERIFIED`을 증거에 맞춰 구분한다.
5. 사용 가능한 증거로 AAB 서명 후속 단계의 수치화된 예상 입력·시간·공식 tool manifest·runner schema 적합성·private key child-only 격리/오프라인 경계를 검토해 **다음 승인 요청안**을 작성한다. **이번 Phase A에서 P12 파일 열람·signing helper 호출·AAB 생성/서명·키 검사 반복은0**.

## 3. 금지·안전 중단

- 이번 READY 승인은 Phase A에만 한정한다. Gradle 최대1회(시작 시 소진), 자동 재시도·대체 CI·VM/WSL 설치·새 작업 자동 착수 금지.
- APK/AAB 빌드·서명, Play Internal 업로드·기기 설치·로그인, actual AI/billing, Firebase/Render/DB/운영 설정·live flags·P12/DPAPI/사용자 데이터 접근 금지. QA06 Debug 결과를 release AAB로 승격 금지.
- canonical 앱88, frozen runner, 서버/08, 기존 cache·키·녹음·증거·기타 앱, TASK-026/028, Track B 모두 불변/HOLD. 자동 삭제0. 개발자 계정·Play Console 변경0.
- host의 OS 격리·네트워크 강제차단·hard quota 미증명임을 보고서에 정확히 밝힐 것. 권한 승인보다 실제 실행 조건이 약하거나 bootstrap 신뢰가 미완료면 Gradle 전에 STOP; 비밀·다른 파일 접근을 목격하면 즉시 STOP/감사.
- 사전 입력 검증 실패에서 "실제 release graph 실행 실패"라는 표현이나 1/1 사용 주장을 하지 않는다. 같은 원인 반복 BLOCKED보다 정확한 미충족 입력·현실적 대안을 보고한다.

## 4. 완료·보고

- `npm run workspace:check`, 작업 트리/원격 SHA·diff/민감정보·보존 검사. 구현 변경이 없으면 508 등 과거 전체 합성 suite를 의미 없이 재실행하지 않는다.
- 실제 graph의 원시 비밀/개인 경로는 커밋하지 않고 redacted receipt, 결과·파일 SHA/bytes/수신·시간/Gradle 실행 횟수, variant·closure 누락을 기록한다.
- `coordination/reports/RELEASE-004-LAUNCH-RECOVERY-02-RESULT.md`와 `coordination/RELEASE-004-LAUNCH-GATES.md`, `coordination/CURRENT.md`만 REVIEW 갱신. 필요한 작은 validator/test는 사전 승인된 범위 안에서만 허용, 앱/runner 기능 변경 금지.
- 결과 첫 줄 **`출시상태: NO-GO / 11월 11일 납기 초과`**. L1–L6 이전→현재 변화량, graph0/1 소진 여부, AAB0/1 미소진, 하나의 다음 작업 제안·owner/Play 확인 필요 입력, 내부 테스트/공개 재납기 현실 근거를 기록한다. 공개 날짜는 임의 확약 금지.
- CODEX는 REVIEW까지만. ChatGPT가 결과를 보고 Phase B의 **서명 AAB 최대1회 승인 요청/새 READY 여부**를 결정한다. 예전 서명 승인을 자동으로 소비하지 않는다.

## 5. 과거 READY 승인 기록 (2026-11-12)

**READY / USER_APPROVED_PHASE_A_GRAPH_ONLY.** 2026-11-12 사용자 위험 수용을 기록했다. 성공·실패·실행 전 중단 모두 REPORT REVIEW 후 종료. 이번 승인으로 AAB 빌드·서명·Play 업로드·운영 작업 권한은 생기지 않는다.


## 6. ChatGPT REWORK — bootstrap plugin trust (2026-11-12)

**우선 적용 지시 / REWORK.** [이번 결과](../reports/RELEASE-004-LAUNCH-RECOVERY-02-RESULT.md)와 [ChatGPT 검토](../reports/RELEASE-004-LAUNCH-RECOVERY-02-CHATGPT-REVIEW.md)를 먼저 읽는다. 이전 0~5절의 보존·권한·정량 한도를 그대로 유지한다. 정적 조사를 또 한 번 포괄적으로 반복하지 말고 **Gradle 설정 이전에 실행되는 정확한 bootstrap 플러그인 입력**만 증거로 고정한다. 원격 기준을 재대조하고 작업은 REWORK → REVIEW 하나로 끝낸다.

### 6.1 먼저 특정할 실행 입력 (runtime graph와 별개)

1. `android/settings.gradle`, `android/build.gradle`, 고정 앱88의 `package-lock.json`, Expo/RN included build 및 plugin marker를 읽고 **Gradle 실행 전 로드·평가·컴파일될 파일/좌표와 전이 관계**를 작성한다. `require.resolve`/`includeBuild`가 선택하는 실제 경로·패키지·버전까지 대조한다. 조사 시작 후보는 `react-native@0.86.3`, `@react-native/gradle-plugin@0.86.3`, `expo@57.0.23`, `expo-modules-autolinking@57.0.13`이며 **잠금 파일의 실제 선택과 다르면 잠금 파일을 우선**한다.
2. Maven/Gradle plugin bootstrap에서 AGP `8.12.0`, Kotlin Gradle plugin `2.1.20`, ktfmt `0.22.0`, Foojay resolver `1.0.0` 등의 **실제로 선언·선택된** plugin marker·POM·module metadata·implementation JAR·전이 실행 JAR을 확인한다. 버전 예시는 단정하지 말고 빌드 스크립트가 뽑는 정확한 좌표로 수정한다. 원격 저장소 공식 출처 여부와 각 응답 artifact를 결속한다. JitPack/캐시/미러는 관측만으로 신뢰하지 않는다.
3. `scripts/hosted_graph/README.md`, `scripts/hosted_graph02/README-probe.md`, `scripts/aab88_candidate/README.md` 및 기존 validator 중 **정확히 재사용 가능한 부분**을 재확인한다. HG04의 133좌표/209파일·`trusted=false` 기록은 참고용 관측일 뿐 전체 bootstrap 신뢰 증명이 아니다. QA APK의 기존 검증도 release 플러그인 신뢰 증명이 아니다.

### 6.2 실행을 허용할 수 있는 증거 단위

- **npm/Expo/RN:** 공식 registry URL·잠금 파일 `integrity`(SHA-512 SRI)·실제 다운받은 tarball SHA/SRI·압축 해제 파일 목록과 SHA·`node_modules` 설치 트리의 실행 대상 바이트 매핑을 제시한다. `package.json`의 버전만 일치하거나 기존 설치 폴더가 있다는 사실은 불충분하다. npm lifecycle script를 신뢰 근거 없이 실행하지 않는다. 차이가 나면 원본을 건드리지 않고 승인된 일회용 공개 staging 안의 검증된 배포본으로 재현한다.
- **Maven/Gradle:** 실제 선언/선택 좌표별 공식 저장소 URL(예: Maven Central, Google Maven, Gradle Plugin Portal 중 해당 출처), metadata·POM·실행 JAR과 실행 전이 파일 각각의 SHA-256/크기를 기록한다. 출처의 공식 checksum/서명을 확인할 수 있으면 결과를 연결하고, 같은 저장소의 checksum sidecar만 있는 경우 **독립 서명으로 과장하지 않는다**. 검증 방법·미검증 항목·신뢰 결론(VERIFIED / INSUFFICIENT)을 **파일별로** 표시한다.
- **정적 고정:** 실제 검증된 bootstrap 입력에 대한 `public-plugin-trust-manifest.json`과 `android/gradle/verification-metadata.xml`을 **일회용 공개 진단 복사본에만** 생성/검증한다. 후자는 실제 선택 artifact와 일치하는 해시를 기술할 뿐 강한 출처 증명의 대체가 아니다. `--write-verification-metadata`로 미검증 Gradle을 실행하여 검증 목록을 자동 생성하지 않는다. canonical 앱88·frozen runner·원래 캐시·root 소스에는 이 파일을 쓰거나 수정하지 않는다.
- 스키마·경로·모든 파일 해시가 통과하고, 파일 단위 출처·검증 방법이 실행 입력과 일치해야만 bootstrap gate PASS다. 추정, 한 번의 TLS 다운로드, `package-lock`만으로 PASS 선언하지 않는다. 보호 경로·키·개인 자료를 조회해 해소하지 않는다.

### 6.3 단일 재개 조건과 비용/보존

- 이 사전 작업은 **최대 90분을 목표로** 정확한 증거 확보 또는 파일별 차단표로 종료한다. 이는 위험 실행 시간 확대가 아니다. 기존 승인 범위인 공유 Windows 단일 신규 짧은 root, 공식 공개 출처, 호스트 IP 수신 관측 누적 **8GiB**, 신규 root **10GiB**, 사전 C: 여유 **8GiB**, 비용 **0**, 재시도 **0**을 유지한다. Gradle을 실행한다면 기존 Phase A의 **30분** 상한을 유지한다.
- 검증되지 않은 실행 코드가 있다면 **Gradle 호출 전 STOP**. 불완전한 closure를 추측으로 채우지 않는다. bootstrap 전부 검증되었을 때만 기존 task guard와 `:app:veroryPublicClosureProbe` 경로의 정확한 resolution-only 동작을 정적으로 재확인한 뒤 사용자 승인 **기존 release graph 0/1 중 최대 한 번**만 시작할 수 있다. 명령이 프로젝트 구성 과정에서 bundle/assemble/sign 등의 위험 task를 호출할 가능성이 확인되면 실행 금지. 시작했다면 실패해도 1/1 소진. 실제 runtime selected graph는 그 뒤에만 평가.
- **Phase B와 별개**: AAB build+sign 0/1은 미소진 및 호출 금지, P12/키/DPAPI/운영 DB·Firebase·Render·Play upload/기기 설치·실제 과금·AI 요청/빌드/배포는 모두 금지. OS 격리나 강제 quota가 없는 공유 호스트라는 잔여 위험을 계속 명시한다.
- 파일이 너무 많거나 official provenance가 부족하면 **첫 번째 실제 차단 좌표+전이 경로+파일명+기대 출처+현재 SHA+누락된 공식 증거+이미 해본 안전한 검증**을 열로 갖는 `BOOTSTRAP-UNRESOLVED` 표를 제출한다. 출처/버전/필요 서명이 실제로 없으면 **구체적인 사용자 결정 1개 또는 검증 가능한 대안**을 요구한다. 막연한 “플러그인을 검증할 수 없다”만 재제출하면 REWORK 미달로 판정한다.

### 6.4 보고 조건

- 결과 보고서·CURRENT·출시 관문표에 **출시상태 첫 줄, L1~L6 이전→현재, 신규 실행 증거와 완료 파일 수/미검증 수, 원격 SHA, Gradle 횟수 0/1 또는 1/1, AAB 0/1**을 정확히 기록한다. 증거 파일은 허가된 작은 공개·비밀제외 artifact만 제출하고, 큰 다운로드와 민감 경로는 절대 git commit하지 않는다.
- 성공이어도 **서명된 Internal Play 후보 없음 → L1 BLOCKED**를 유지하고, 실제 선정된 graph/closure와 추후 서명 AAB는 별도 검토·승인 단계다. 막혀도 구체적인 provenance 해결책이 나왔다면 명시하고 REVIEW로 종료한다. **새 자동 task나 Phase B는 착수하지 않는다.**
