# RELEASE-004-HOSTED-GRAPH-05 — Gradle exit1 실패 구간 오프라인 진단

- **작업 ID / 상태:** RELEASE-004-HOSTED-GRAPH-05 / ChatGPT READY
- **권장 모델 / 추론:** GPT-6.1 Sol / High (필수 모델은 아님)
- **대상 브랜치:** `codex/isolated-learning-transfer`
- **기준 협업 SHA:** `acd70a0aba83af50a2f62bc4729af0c915447e4d`
- **검토 근거:** [HG04 결과](../reports/RELEASE-004-HOSTED-GRAPH-04-RESULT.md) · [ChatGPT 검토](../reports/RELEASE-004-HOSTED-GRAPH-04-CHATGPT-REVIEW.md) · [receipt](../reports/RELEASE-004-HOSTED-GRAPH-04-EVIDENCE/execution-receipt.json)
- **실행 승인:** **새 CI 0회, 새 Gradle 프로세스 0회.** HG04 CI1/1과 HG02 CI1/1은 소진. AAB 빌드·서명0/1 미소진.

## 목표

HG04 Gradle이 **624,016ms 후 exit1**, probe 진입0, graph 미확보라는 사실까지는 입증됐다. 하지만 `errorKinds=[]`, `moduleIds=[]`, 기존 `NODE_AUTOLINKING_FAILED`는 **추정 신호**다. 실패원인을 임의 추정·보정하거나 또 CI를 실행하기 전에, (1) 공개 frozen `settings.gradle`/plugin/bootstrap 경로를 정적 감사하고 (2) **향후 별도 승인된 1회 진단에서만** 쓸 최소한의 안전한 first-failure 분류기를 오프라인으로 설계·시험한다.

**주의:** HG04의 원문 stdout/stderr는 저장소의 공개 증거에 없다. 이 작업만으로 HG04의 실제 실패 모듈·근본원인을 소급 확정할 수 없다. 기존 근거에 없는 진단 성공·그래프 확보를 기록하지 않는다.

## 허용 작업

1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md`를 확인하고 `npm run workspace:check`, branch/remote/dirty/ff-only 동기화 조건을 검증한다. 기존 사용자 변경·미추적 파일을 덮어쓰지 않는다.
2. **정적 원인 후보 테이블 작성:** 앱88 immutable Git blob의 `android/settings.gradle`, `android/build.gradle`, `android/app/build.gradle`, `android/gradle/wrapper/gradle-wrapper.properties`, 공개 lockfile/Expo/RN Gradle plugin 선언, HG04 execute child PATH/환경과 plugin bootstrap을 **읽기 전용**으로 대조한다. 각 가설을 `EVIDENCE_SUPPORTED / EVIDENCE_CONTRADICTED / UNKNOWN`으로 분류하고 근거 file/line/commit SHA를 적는다. 특정 module, NDK 부재, Java/Gradle 호환, node autolinking, 추정 plugin crash를 **근본원인으로 단정하지 않는다**. 실제 log의 실패 메시지를 꾸며내지 않는다.
3. **구조화 실패 문맥 관측기:** `scripts/hosted_graph05/`에 독립된 순수 함수(입력: 합성/로컬 private log bytes 또는 의도적 fixture; 출력: 고정 JSON) 및 `tests/hosted_graph05/`를 추가한다. 신규 `firstFailureObservation`은 최소한 `schemaVersion`, `phase`, `failureCategory`, `publicScriptRef`, `publicLine`, `recognizedPublicModule`, `evidenceLevel`, `ambiguous`의 **고정키·고정 enum/null**만. `phase`는 settings evaluation, plugin resolution, script compilation, configuration, dependency resolution, task entry, UNKNOWN 등 제한 집합; 확신할 수 없으면 UNKNOWN, 근본원인과 문법 관측을 별도 구분한다.
4. **공개 script 위치 규칙:** HG04 공개 bundle과 해시로 확인되는 명시적 상대 script 경로만 allowlist에 두고, 로그의 절대 Windows 경로/사용자 경로/계정명/URL/임의 파일명은 **절대 문자열 그대로 출력하지 않는다**. `publicLine`은 해당 Git blob의 유효한 줄 범위 내 정수만, 그렇지 않으면 null. 다른 메시지 부분/예외 클래스 전체명/스택 트레이스/인수/시크릿/환경변수는 어떤 필드로도 유출하지 않는다. 로그 내용 자체에서 allowlist를 확장하지 않는다.
5. **첫 실패·다중 실패 처리:** 문자열로 등장한 후속 stack trace나 Gradle 도움말을 원인으로 승격하지 않는다. 다수 후보·중첩 `Caused by`, `* Where:`, `* What went wrong:`은 provenance/offset 및 trust 불확실성을 명시하고 `ambiguous=true` 또는 UNKNOWN으로 축소한다. 짧은/빈/잘린/1MiB초과/비정상 UTF-8 로그, 경로 대소문자·역슬래시/링크, 중복/피싱 `settings.gradle:1`, 토큰/개인정보 주입 부정 fixture로 fail closed를 증명한다.
6. 기존 HG03 `errorObservations`와 HG04 `security.py` 스키마를 **읽기 전용** 기준으로 삼고 신규 출력 schema의 독립 정적 검증 및 향후 통합 제안만 준비한다. 이전 HG04 generated toolkit/workflow, frozen evidence/receipt, GitHub CI artifact, 기존 run hash는 변경하지 않는다. 새 workflow 등록/생성/dispatch를 이 작업에 포함하지 않는다.
7. 수집기 `CACHE_HASH_DIRECTORY` 거부64건은 **서브 이슈**다. 정확한 공개 fixture로 현재 코드의 거부 조건을 오프라인 확인하고 원인이 자료에 없으면 `UNKNOWN`으로 보고한다. 캐시 거부 수를 대충 줄이기 위한 무해화/보안 경계 제거 금지.

## 검증과 완료 조건

- 기존 HG04 테스트 265실행(264PASS/1SKIP)의 **같은 오프라인 suite**를 재실행하고 신규 분류기 정상/부정/길이 제한/비밀 유사 입력/모호성/범위외 경로 시험을 추가. 실제 hardlink SKIP을 PASS로 바꾸지 않는다.
- `npm run workspace:check`, Python AST, 순수 함수의 import side-effect/네트워크/Popen/Gradle 호출 부재 검사. 타사 패키지 설치와 의존성 다운로드는 불필요하며 금지한다.
- 정확한 원인 후보 표(확정/반증/미확정), 새 고정 schema·허용값·부정 fixture 시험, 현재 HG04 자료에서 소급 확정할 수 없는 내용, 향후 새 CI에 필요한 별도 승인 조건을 문서로 남긴다.
- **실제 Gradle 실패를 재현하거나 원인을 알아냈다는 주장은 이번 완료 조건이 아니다.** 정보 유출 없이 문맥을 추출할 수 없는 경우에는 임의 추론/출력 대신 BLOCKED와 대안 제시가 정답이다.

## 금지·보존

- GitHub CI dispatch·재실행/새 workflow 등록·Gradle/Android probe·외부 Node 실행 진단 호출(기존 `workspace:check` 예외), 실제 AAB/APK build/sign/install, native 시험, 외부 다운로드·유료 서비스 사용.
- frozen 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, server `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`, HG02/HG03/HG04 기존 코드·workflow·증거 불변. 기존 사용자 파일·cache 삭제, 무단 push/merge/force 불가.
- P12/암호/DPAPI/실제 Firebase, DB/녹음, Flip5/AVD/ADB, Play·Render, 유료 AI·실거래 접근 금지.
- `AAB_READY=false`, `PRODUCTION_NO_GO`, AAB build/sign 기존 승인0/1, Track B·TASK-026/028 HOLD 유지. 기존 CI 소진 카운트 복원 불가.

## 제출

`coordination/reports/RELEASE-004-HOSTED-GRAPH-05-RESULT.md`에 정적 후보 표, 구현/테스트 전체 SHA와 실행 명령, 안전한 schema, 미해결 원인·차기 CI 승인 필요성 및 보존 확인을 기록한다. 코드 먼저 커밋하고 결과/CURRENT는 별도 커밋. `codex/isolated-learning-transfer`에 일반 push, 최종 원격 SHA 일치 확인, REVIEW로 종료. 다음 TASK나 CI 자동 실행 금지.
