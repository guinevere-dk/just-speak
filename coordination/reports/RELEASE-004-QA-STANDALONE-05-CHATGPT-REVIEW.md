# RELEASE-004-QA-STANDALONE-05 — ChatGPT REVIEW

- 검토일: 2026-11-07 KST
- REVIEW HEAD: `d66d7a692b39bdaf4afbb69d712c8e99360fac3e`
- 구현 SHA: `1e1da7f2e68f07b7462030c11e7095816e620006`
- 판정: **REWORK (QA init guard의 included-build 범위 오류) / STATIC_FIX_ONLY**. QA APK 생성과 제품/릴리스 검증은 PASS 아님.

## 검증 근거

[Codex RESULT](RELEASE-004-QA-STANDALONE-05-RESULT.md)의 최초 오류 `Project with path ':app' could not be found in project ':expo-gradle-plugin'`은 구현 코드 `scripts/androidQaStandalone05/qa-guard.init.gradle` 3행의 무조건적인 `gradle.rootProject.project(':app')`와 일치한다. `gradle.taskGraph.whenReady`는 Expo/RN included build에서도 호출되는데, 주 앱 Android 루트인지 식별하기 전에 `:app`을 조회하여 실패했다. 주 앱 `QA_STANDALONE_GRAPH_ACCEPTED`가 관측되지 않아 이후 JS/Hermes/Android native/APK/signing 성공 여부는 UNKNOWN이다. 이를 앱 기능 결함으로 돌리거나 실제 APK 성공으로 간주할 수 없다.

리포트 기준 기존 frozen 소스464파일/공개 Node28,968파일을 새 staging에 복사하고 stage-only QA overlay를 적용했다. `workspace:check`와 정적 5시험, PowerShell AST는 통과했지만 **included-build lifecycle 회귀 시험은 빠져 있어 결함을 놓쳤다.** Gradle은 1/1회 실행(exit1, 79.065초), 재시도0, APK0, 별도 Debug key 생성1, 사용자 기기/Play/Render 접근0. 남은 자손0, 저장/수신 관측 한계와 보호 기록을 유지한다. 코드 diff는 QA helper 5파일과 CURRENT/RESULT만 추가했으며 제품/Play signing 원본 수정 증거는 없다.

## REWORK 지침 / 승인 경계

`coordination/tasks/RELEASE-004-QA-STANDALONE-05.md`에 **REWORK / STATIC_GUARD_FIX_ONLY**를 설정했다. 핵심은 `qa-guard.init.gradle`의 callback에서 **신뢰 가능한 staging Android 루트 신원 확인을 `:app` 조회보다 먼저 수행**하는 것이다. Expo/RN included build에는 앱 조회·QA 승인 문구 출력 금지, 정확한 주 앱 루트에는 `:app` 부재·부적격 task·JS bundle 누락·혼합 release/signing·비밀 플래그를 fail-closed로 유지한다. `run-once.ps1`에도 주 앱 검사를 실제로 통과했다는 marker 확인을 요구한다. 회귀 시험은 포함 빌드/주 루트 누락/혼합 task/JS bundle 누락/정상 경우를 구분해야 한다. 정적 검사만으로 실제 Gradle lifecycle을 PASS로 주장하지 않는다.

**이전 QA Gradle 1/1 사용 완료.** 이번 REWORK는 코드·오프라인/정적 테스트·보고서만 허용한다. 추가 Gradle, 공개 다운로드, 새 staging 복제, 키 생성, APK/AAB 빌드·서명, ADB/설치, CI, Play/Render/DB/실결제 금지. 기존 실패 공간·키·로그·캐시·frozen 소스 보존. 새 QA 빌드 시도는 수정 검토 후 사용자 별도 명시 승인 필요. 기존 SELECTION-04 release graph0/1과 signed AAB build+sign0/1은 유지, `AAB_READY=false / PRODUCTION_NO_GO`, TASK-026/028·Track B HOLD.
