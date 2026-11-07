# RELEASE-004-LOCAL-AAB88-RUNNER-02 — ChatGPT 검토

- 검토일: 2026-11-07 KST
- 보고 HEAD: `a866e5b1bb1389e6a177ebce425737eeb7dfbe3a`
- 코드 변경: **0건**
- 판정: **PASS — FROZEN RUNNER CONTRACT DIAGNOSIS ONLY / AAB BLOCKED**

## 확인

고정 runner `b48b187cc959e177dea71d8363c3daacdee7bfad`의 `buildAndroidPlayBundle.ps1`에는 조건부 `Build` 경로가 있다. `playIsolatedPreflight.ps1`은 앱 baseline `0e632c59d775e072936044d5dce247ae74fb8cc2`와 runner HEAD/branch 및 허용된 8개 제어 변경을 따로 검사한다. 협업 `androidPlayPreflight.cjs`의 QA helper 2개는 고정 runner의 필수 참조라는 증거가 없다. 따라서 새 source/control runner로 갈아타자는 이전 가설은 기각한다.

보고된 정확한 실행 위치의 `artifacts/release-004-isolated/public-dependencies.json` 부재와, 다른 manifest 두 개가 runner schema/source/review를 충족하지 못한다는 관측을 **첫 미충족 공개 입력**으로 수용한다. 이는 실제 PowerShell 실행의 최초 예외를 관측한 결과가 아니며, 현재 실행 환경의 이후 관문을 검증한 것도 아니다.

## 중요한 추가 차단

단순히 새 JSON을 쓰는 지시서만 내리면 부정확하다. 보존된 [A-CLOSURE 결과](RELEASE-004-A-CLOSURE-RESULT.md)의 실행 배열 `files/node/maven/mavenRoots`는 빈 상태이고, Node 필요 876개 위치 중 874개가 검증된 아카이브 영수증과 연결되지 않았다(고유 아카이브 763개). 기존 러너는 모든 물리 파일을 단일 위치/해시에 결속하며, `Assert-PlayMavenClosure`는 BOM의 dependencyManagement를 실제 의존성으로 오인하고 여러 Gradle variant를 합치는 결함이 있다. 별도 `aab88_public` 교정은 frozen runner에 연결되지 않았다. **`review=REVIEWED_OFFLINE_CLOSURE`만 바꾸거나 예전 경로를 그대로 옮겨 적는 것은 검증이 아니다.**

## 결론 / 권한 경계

새 CI·HG 진단 반복 또는 현재 runner 그대로 무리한 서명 빌드는 권고하지 않는다. 실제 출시 QA 경로를 열려면 **고정 앱88은 유지하되, 동결 runner는 보존하고 별도 검토용 후보에서 Maven/variant 검증과 공개 의존성 단일 배치 계약을 고치는 작업**이 필요하다고 판단한다. 해당 변경과 공개 바이트의 신규 스테이징/필요시 다운로드는 기존 불변/HOLD 범위를 넘어가므로 **사용자 명시 승인 전 착수하지 않는다.** [승인 검토용 후속 지시안](../tasks/RELEASE-004-LOCAL-AAB88-UNBLOCK-03-DRAFT.md)을 DRAFT로 보존한다.

`AAB_READY=false`, `PRODUCTION_NO_GO`, 서명 AAB 0/1 미소진, HG02/HG04 CI 각1/1 소진 및 TASK-026/028·Track B HOLD 유지. 실제 AAB/서명/Play/Render/비밀 접근 0회.
