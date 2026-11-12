# RELEASE-004-LAUNCH-RECOVERY-02 — ChatGPT REVIEW

- **판정: REWORK / SAFE_PRE_GRADLE_STOP_ACCEPTED, L1_UNRESOLVED.**
- **검토한 원격 SHA:** `6bfdbcdd593460d33d3eb9f4d9d95a913b7bc1b4` (2026-11-12 KST).
- **출시상태:** `PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false`. 2026-11-11 납기 초과. L1~L5 BLOCKED, L6 UNKNOWN, 상태 개선 0/6.

## 검토

[결과보고서](RELEASE-004-LAUNCH-RECOVERY-02-RESULT.md)·[출시 관문표](../RELEASE-004-LAUNCH-GATES.md)·`CURRENT` 및 제출 diff를 확인했다. 제출 변경은 결과보고서 신규1, CURRENT와 gate 문서 수정뿐이다. 앱/runner/Gradle 호출, 다운로드, staging, 서명, 실기기, AI, 결제, 운영 변경0을 보고했다.

Gradle 9.3.1 ZIP과 wrapper JAR의 공식 checksum 대조는 **PASS (해당 두 파일에 한정)**. `android/settings.gradle`은 app task guard 진입 전에 included RN/Expo Gradle 빌드를 설정·실행할 수 있으며, npm lock의 SRI나 설치 package.json 버전만으로 **실제 설치된 플러그인 바이트**가 동일함을 증명할 수 없다. AGP·Kotlin·Foojay 등 Maven 실행 플러그인도 기대 좌표·파일 SHA와 실제 cache의 결속이 불완전하다. 따라서 사전에 멈춘 것은 지시서상 정상이며 **graph 결과나 AAB 준비 PASS가 아니다**. Gradle/graph0/1, AAB build+sign0/1 미사용 유지.

## 중요한 교정

1. 더 이상 같은 넓은 "전체 공개 입력 검증"을 반복하지 않는다. **Gradle 설정·included-build 단계에서 실행될 bootstrap closure**를 별도로 고정한다. `internalPlayReleaseRuntimeClasspath`의 전체 선택 graph는 이 단계가 끝난 후 수집한다. 두 단계를 순환 전제로 만들지 않는다.
2. **검증 수준 구분:** npm 공식 배포 archive의 lock SRI/bytes/설치 파일, Maven 공식 repo metadata·공식 checksum/서명·실제 JAR/전이 파일, Gradle distribution은 각각 다른 증거다. 동일 서버의 sidecar checksum은 독립 공급망 서명의 대체가 아님을 밝힌다. GitHub에 보존된 HG04의 `trusted=false` 관측은 조사의 출발점이지 신뢰 근거가 아니다.
3. **시간 제한/결과 기준:** 단일 90분 목표(사전 증거 취득·분석 포함) 내에 명시된 실행 입력 파일의 누락 목록과 출처를 구체화한다. 실제 증거 없이 계획만 쓰는 보고서 재반복은 불합격. 도구나 외부 배포본이 해당 범위 안에서 검증 불가능하면 첫 미충족 좌표·정확한 외부 결정/대체 실행 경로를 보고하고 STOP.
4. 기존 사용자 승인은 **같은 RECOVERY-02 Phase A / 공유 Windows·관측 한도·release graph 최대1회** 범위 내에서만 유효하다. 이번 REWORK는 새로운 graph 허가나 AAB 서명 허가가 아니다. 미소진 1회는 사전검증을 통과했을 때만 사용할 수 있다.
5. Play L6 계정/트랙 자격이 달력상 선행 병목일 수 있으므로 현재 상태를 확인하지 않고 공개 출시일을 약속하지 않는다.

## REWORK 지시

기존 [LAUNCH-RECOVERY-02](../tasks/RELEASE-004-LAUNCH-RECOVERY-02.md)의 **``6. ChatGPT REWORK — bootstrap plugin trust`** 절이 최신 실행 지시다. Codex는 같은 작업을 REWORK로 이어가고 REVIEW 보고 후 중단한다. 일회용 키/정식 AAB/Play 업로드·운영 위험 범위는 그대로 HOLD.
