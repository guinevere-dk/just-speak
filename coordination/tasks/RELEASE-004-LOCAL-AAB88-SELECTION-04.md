# RELEASE-004-LOCAL-AAB88-SELECTION-04 — 실제 release 선택 그래프 확보

- 상태: **READY / OWNER_APPROVED (2026-11-07 KST) — 공개 전용 graph resolution 1회 조건부**
- 작성: ChatGPT / 2026-11-07 KST
- 권장 모델: **GPT-6.1 Sol / High**
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`
- 기준 앱: `0e632c59d775e072936044d5dce247ae74fb8cc2`; 기존 동결 runner: `b48b187cc959e177dea71d8363c3daacdee7bfad`
- 차단: 실제 `internalPlayReleaseRuntimeClasspath` 선택/variant/unresolved graph 없음; toolchain trust·Node/Maven closure 불완전.
- 근거: `RELEASE-004-LOCAL-AAB88-UNBLOCK-03-RESULT.md` / ChatGPT 검토.

## 사용자 승인 범위 — 종전 제한의 단 한 번 예외

목표는 완전 offline manifest를 다시 가정하여 쓰는 것이 아니라 **실제 Gradle release 의존성 선택 기록**을 단 한 번의 제어된 공개 전용 resolution에서 얻는 것이다. 사용자는 2026-11-07 **이 작업에 한정된 신규 권한**을 승인했다. 이전 HG02/HG04 1/1 소진 또는 UNBLOCK-03의 승인을 재사용하지 않는다. 종전의 **Gradle 실행 중 네트워크 전면 금지**는, 비밀/사용자 파일이 물리적으로 분리되고 OS 네트워크 정책이 실제 강제된 공개 bootstrap **1회에 한해 공식 리포지터리 allowlist 통신만 허용**한다. 무비밀 환경이라도 외부 플러그인 실행에는 공급망·통신 위험이 있으므로 아래 실행 전 검증은 필수다.

**승인된 최대 범위(2026-11-07, 누적 상한):** 일회용 OS 격리 환경에서 Gradle 공개 graph resolution **최대 1회**, 타임아웃 **30분**, 공식 공개 아카이브·metadata 수신 **최대 2GiB**, 새 임시 저장 **최대 10GiB**, 추가 비용 **0원**. 리포지터리별 pin/SRI/서명/HTTPS 및 DNS·redirect 검증, 실제 egress·FS 경계를 지키는 OS 정책이 필요하다. 타임아웃·하드 누적 제한을 입증할 수 없다면 Gradle 호출 전에 STOP. 동결 앱88/runner/서버·사용자 파일/기존 cache·서명키·DPAPI·Firebase/계정/DB/녹음에는 접근할 수 없는 **별도 가상 머신/컨테이너**가 전제다. 현 PC의 단순 폴더 복사·환경변수 삭제만으로 OS 격리 충족이라 주장할 수 없다.

## 이번 READY 실행 절차

실제 Gradle command는 결과 수집기/허용 task를 source에서 대조해 **선택 정보만 출력하는 1회 호출**이어야 한다. Gradle 설정 단계에서 네트워크가 가능하므로 secret 없는 guest·official allowlist를 사전 증명하고, 실행 전에 권한/파일 mount 검사를 기록한다. 사전 조건 미충족이면 새 Gradle 호출 0회. 사용자의 기존 AAB 승인0/1은 어떤 결과에도 소비하지 않는다.

1. clean fetch/ff-only 후 기준 SHA, 이전 HG02/HG04 실패/분류 결과, UNBLOCK-03 증거, 공식 Gradle/JDK/Node·Android 공개 도구, buildscript/plugin lock/hash·최초 비용/용량을 **Gradle 실행 전에** 검증한다. 임의 시스템 cache/인증정보/기존 node_modules를 통째로 신뢰하지 않는다.
2. 소스는 공개 앱88의 별도 격리 복사본만 허용한다. 사용자 private file·Firebase/키·외부 볼륨 mount 0, 지정한 공식 원격만 egress, 로그/결과에 비밀이 없는 것과 네트워크/파일/시간·저장 quota의 실제 강제를 증명한다. **이 격리·플러그인 무결성·예산 중 하나라도 입증 실패 시 새 Gradle 0회**. 새 hosted CI workflow도 만들지 않는다.
3. 증명이 모두 통과한 경우에만 실제 `internalPlayReleaseRuntimeClasspath` 선택을 기록하는 Gradle **resolution-only 1회**를 수행한다. `bundleInternalPlayRelease`·assemble·native build·AAB/서명 task 금지, device/Play/Render/운영·계정 접근0. Gradle 설정 단계의 플러그인 실행까지도 위 격리 경계에 포함한다.
4. 결과에는 **실제 선택된** component ID/edge/variant/constraint/unresolved 및 실행 task/환경·도구/플러그인 checksum·source SHA·redacted 로그·종료 코드·수신/저장량을 보존한다. 실패하면 `FAILED_SELECTION`과 **최초 오류**를 기록하고 종료, 재시도/진단 확대0. 성공해도 전체 공개 closure나 AAB_READY를 자동 PASS하지 않는다.
5. 결과는 `coordination/reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md`에 REVIEW로 제출. 이후 공개 의존성 물리 완결·서명 runner 후보 통합·실제 1회 빌드 GO는 **별도 검토와 승인**으로만 진행한다.

## 금지/보존

- 기존 앱88/동결 runner/서버·사용자 파일·키/Firebase/DB·보존 artifact/기존 cache/AVD/녹음 수정·삭제0.
- 실 APK/AAB 빌드·서명, Play 업로드, Render/운영 DB, 유료 AI·유료 서비스/실거래0.
- 기존 AAB build+sign 조건부 승인 **0/1 미소진**; TASK-026/028·Track B HOLD.
- 과거 HG02/HG04 one-shot 권한 재사용 금지. 이번 승인에서 명시한 공개 graph 1회만 조건부 허용하며, 범위 초과·재시도·빌드·서명은 신규 owner GO 전까지 금지.

**실행 판정:** OS 격리/플러그인 무결성/공식 egress 정책/누적 상한을 증명하지 못하면 `BLOCKED_BEFORE_GRADLE`로 REVIEW 보고하고 중단한다. 성공해도 `SELECTION_CAPTURED`에 한정하며 AAB는 별도 관문이다. 완료 시 RESULT·CURRENT를 REVIEW로 제출 후 추가 TASK 없이 중단한다.
