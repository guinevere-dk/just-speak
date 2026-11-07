# RELEASE-004-LOCAL-AAB88-UNBLOCK-03 — 공개 의존성 완결과 검증 runner 후보

- 작성: ChatGPT / 2026-11-07 KST
- 상태: **READY / OWNER_APPROVED (2026-11-07 KST) — 공개 의존성 검증·후보 코드에 한정**
- 권장 모델: **GPT-6.1 Sol / High** (필수 아님)
- 저장소: `guinevere-dk/just-speak`; 협업 branch `codex/isolated-learning-transfer`
- 기반: 앱 `0e632c59d775e072936044d5dce247ae74fb8cc2` / 동결 runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, AAB 승인 0/1 미소진.

## 승인된 작업 범위 (2026-11-07 사용자 명시 승인)

사용자는 동결 runner를 유지한 채 **변경된 검증기를 별도 후보 코드로 작성·검토**하고, 공인 공개 배포물만 사용해 **새 단일 격리 root의 공개 의존성/도구 inventory를 실제로 결속**하는 작업을 승인했다. 기존 app88·frozen runner 계약/파일을 직접 고치거나 덮어쓸 권한은 없다. 이번 승인은 실서명·Gradle build·Play 배포 승인이 아니다.

사용자 승인 1차 **누적 상한**(2026-11-07): **추가 공개 네트워크 수신 ≤2GiB, 신규 스테이징 저장 ≤10GiB, 총 실행 ≤90분, 유료 서비스/외부 과금 0**. 사전 실제 디스크 여유·가격/출처/예상 바이트를 확인해 이 한도로 불가능하면 다운로드 전에 STOP. 대상 외 저장소/캐시·개인 Documents·운영 파일을 건드리지 않는다. 기존 보존자료 삭제 0.

## 이번 READY의 작업 내용

실행 전에 대상 새 root·사용 디스크 여유·검증된 공개 출처·예상 수신/저장 크기를 먼저 판정하고, 누적 상한(수신 2GiB / 저장 10GiB / 90분)을 초과할 우려가 있으면 다운로드·복사 전 차단한다. 오직 공식 공개 배포물만 허용하고, 기존 캐시의 출처가 입증되지 않았다면 복제하지 않는다.

1. `AGENTS.md`, 협업 규약, RELEASE-004 승인, RUNNER-02 RESULT/ChatGPT 검토, `RELEASE-004-A-CLOSURE-RESULT.md`, `RELEASE-004-AAB88-UNBLOCK-RESULT.md`, TASK-018/025 증거를 대조하고 clean/fetch/ff-only. 앱88/동결 runner/서버 소스를 변경하지 않는다. 새 후보 control 구현은 별도 파일/커밋에만.
2. 동결 runner의 `Test-PlayIsolatedPreflight` 및 `Assert-PlayMavenClosure`를 기준으로 **실패하는 최소 실제 BOM·POM/Gradle metadata 사례를 재현**하고, `dependencyManagement` 대 실제 runtime edge, 선택 variant·constraint·POM-only publication 차이를 해소하는 후보 검증기를 구현한다. 기존 `scripts/aab88_public` 교정 사례를 참고하되 자동 PASS/자동 병합 금지. 실제 selected runtime graph가 없으면 `SELECTION_UNVERIFIED`, 거짓 closure PASS 금지.
3. 실제 파일 내용을 검증된 공인 출처·고정 archive SRI/checksum·lock/source/runner SHA에 결속한다. `A-CLOSURE`의 미확인 763 고유 npm archive, Winx64 optional11개, hasInstallScript3개, Gradle9.3.1/Node/JDK/Git/Android SDK/NDK/CMake 및 Maven metadata를 정확히 분류한다. **검증 전에는 기존 캐시 파일이라는 이유만으로 공개/신뢰할 수 있다고 가정하지 않는다.** 신뢰 root가 없으면 거기서 STOP하고 목록·필요 승인을 제시한다.
4. 물리 배치는 승인된 새 short root 하나에만. 모든 조상 링크/reparse/재사용 충돌 검사, create-new claim, 각 파일 크기/SHA/identity/source 전후, hardlink 금지, Gradle/Metro/CMake/툴 cache/로그 예상 쓰기 경계 확인. 기존 canonical 의존성·TASK-018 AAB/기존 cache/보존 증거 덮어쓰기 금지. 모든 파일과 선택 node/gradle/tools가 실제로 갖춰진 경우에만 reviewed manifest 후보를 발행한다. **다운로드/복사를 했다는 사실은 전체 동적 closure 증명이 아니다.**
5. 작은 focused 테스트와 독립적인 실제 파일 manifest validator를 작성한다. 가짜 review 문자열, 빈 배열, 누락 origin/SRI·부적합 variant·불일치 해시·아키텍처·부정 경로는 반드시 거부. 실제 코드의 수정/검토와 승인될 수 있는 1회 실제 signed AAB 사이에는 명확한 STOP 관문을 둔다.
6. 결과는 `PASS_PUBLIC_INPUT_READY`(runner 후보·실제 bytes/manifest를 충분히 검증한 **공개 단계만**) 또는 `BLOCKED_<first concrete missing input>` 중 하나. 다음 실제 빌드 승인 요청에는 변경 runner 전체 SHA, 원본 보호, 비밀 사용 이전 검사, 한 번의 `:app:bundleInternalPlayRelease` 명령/변형, 비용과 중단 시나리오를 정확히 쓴다. 이번 작업 자체는 실명령 호출 안 함.

## 불변 금지

- 현재 앱88/동결 runner/server **원본 수정 0**, 사용자 설치본·DB·녹음·키·DPAPI·Firebase 본문 접근 0. Git/로그/채팅에 비밀 값·개인 경로 출력 금지.
- **Gradle/CI/빌드/서명/실기기·Play 업로드/Render/실구매·유료 AI 0**. HG02/HG04 CI 재사용 금지. TASK-026/028·Track B HOLD. P/E null인 v88은 QA-only.
- 기존 조건부 signed AAB 승인 **0/1 미소진**. 새 runner 후보는 기존 AAB 승인으로 자동 실행할 수 없다. 검토와 별도 owner GO가 필요하다.
- 보존한 기존 파일/외부 workspace를 삭제·자동 정리·reset·overwrite 금지. 새 작업 자산도 결과 검토 전까지 보존한다.

## 보고/활성화

이 문서는 **2026-11-07 사용자 명시 승인으로 활성화된 READY**다. Codex는 `coordination/tasks/RELEASE-004-LOCAL-AAB88-UNBLOCK-03.md`의 이 문서만 실행하며, 이전 `-DRAFT.md`는 보존 기록이다. 결과는 `coordination/reports/RELEASE-004-LOCAL-AAB88-UNBLOCK-03-RESULT.md`로 제출하고 CURRENT는 REVIEW까지 갱신한 뒤 중단한다. 실서명·다음 TASK 자동 착수 금지.
