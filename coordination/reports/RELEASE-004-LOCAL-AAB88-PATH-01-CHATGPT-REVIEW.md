# RELEASE-004-LOCAL-AAB88-PATH-01 — ChatGPT 검토

- 검토: 2026-11-07 KST
- 구현: `e03dbd386e365756d1872e88a85ef1550f1eec75`
- 보고 HEAD: `bbb98aa19459786b3c3566a904993c96882727d4`
- 판정: **PASS — SYNTHETIC FIXTURE ONLY / ACTUAL RELEASE BLOCKED**

## 수용 근거

`launcher.cjs`는 `Build`를 입력/getter/환경/파일 접근에 앞서 `NO_GO` 처리한다. 고정 합성2파일의 새 물리 복사·claim·해시/파일 identity·자식 stub 환경·실패 보존을 독립 검증하고, Windows file/junction/hardlink 거부를 실제로 시험했다. 보고된 177 PASS/2 SKIP은 합성 fixture와 주변 보안 회귀에 한정해 수용한다. 새 실빌드·Gradle·서명은 모두 0회였고 `AAB_READY=false`, 조건부 승인0/1 미소진이 맞다.

## 중요한 원인 구분과 후속 판단

**고정 앱88에 없는 `scripts/androidIsolatedQa.cjs`·`scripts/androidIsolatedQa.init.gradle` 두 파일은 협업 브랜치의 `androidPlayPreflight.cjs`가 source 목록에 요구하는 파일이다.** 실제 고정 앱88 SHA에 없다는 점은 확인됐다. 그러나 이것만으로 **기존 서명 runner의 실행 불가 원인**을 확정할 수는 없다.

읽기 전용으로 대조한 동결 runner `b48b187cc959e177dea71d8363c3daacdee7bfad`의 `buildAndroidPlayBundle.ps1`는 협업 브랜치의 무조건 `NO_GO_SIGNING_WRAPPER`와 달리 조건부 `Build` 코드가 존재한다. 동결 runner의 `playIsolatedPreflight.ps1`은 **`release/isolated-play-signing-20261104` 브랜치, 요청 runner HEAD, 고정 앱88과의 8개 제어파일 차이 allowlist**를 별도로 검증한다. 위 두 QA helper를 그 allowlist에 넣거나 고정 앱 소스에 추가해야만 한다는 증거는 없다. 그러므로 **"새 source/control 변경을 반드시 허가해야 한다"는 보고서의 제안은 아직 승인 판단의 근거로 부족하다.**

우선 [LOCAL-AAB88-RUNNER-02](../tasks/RELEASE-004-LOCAL-AAB88-RUNNER-02.md)에서 실제 동결 runner 계약으로 첫 차단을 정확히 구분한다. 또 다른 runner를 만들거나 앱 SHA를 바꾸지 않는다. 이 검토 자체는 signing/Gradle/비밀 접근 권한이 아니다.
