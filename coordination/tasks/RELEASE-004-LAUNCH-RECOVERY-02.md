# RELEASE-004-LAUNCH-RECOVERY-02 — 앱88 Internal Play 서명 후보: 로컬 release graph 1회 진입

- **상태: READY / USER_APPROVED_PHASE_A_GRAPH_ONLY.** 사용자 2026-11-12 승인 확인. Codex는 아래 Phase A의 실제 비서명 release graph 수집 최대1회만 수행할 수 있다. AAB 빌드·서명은 승인하지 않는다.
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

## 5. ChatGPT 판정

**READY / USER_APPROVED_PHASE_A_GRAPH_ONLY.** 2026-11-12 사용자 위험 수용을 기록했다. 성공·실패·실행 전 중단 모두 REPORT REVIEW 후 종료. 이번 승인으로 AAB 빌드·서명·Play 업로드·운영 작업 권한은 생기지 않는다.
