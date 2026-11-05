# RELEASE-004-A-UNBLOCK — 격리 실행기 보안 결함·공개 의존성 검사 실제 수정

**상태: CODE_PATCH_PASS / SOURCE_FIX_COMPLETED / AAB_READY=false.**
착수 지시: 2026-11-05 KST. 최적 모델 GPT-6 Astra / Ultra. 사용자 **“해결하자”**에 따른 [명시적 최소 승인 경계](../reports/RELEASE-004-A-UNBLOCK-AUTHORIZATION.md), [기존 승인서 초안](../reports/RELEASE-004-A-FOLLOWUP-MINIMUM-AUTHORIZATION-DRAFT.md), [실측 결함](../reports/RELEASE-004-A-FOLLOWUP-RESULT.md), [AAB 공개 입력 결과](../reports/RELEASE-004-A-DEPS-CHATGPT-REVIEW.md) 참조.

## 완료해야 할 정확한 문제

1. **P0-SIGN-CHILD:** 기존 `scripts/playIsolatedPreflight.ps1`의 `Invoke-PlayIsolatedProcess`가 `Process.Kill()`로 직접 자식만 정리, 가짜 Gradle→Java 자손이 6개 재현 시나리오에서 명령 종료 후에도 남아 fake 비밀값을 보유. 이 상태에서 real key/DPAPI를 열지 말 것.
2. **P0-NODE-PEER:** manifest 검사에서 `peerDependenciesMeta.optional=true`인데 설치를 필수로 강요. 실제 고정 lock의 unresolved30개는 optional. 필수 dependency edge 검사를 생략하는 수정은 실패.
3. **P0-HERMES:** runner가 `com.facebook.react:hermes-android:0.86.3`로 강제하지만 RN0.86.3 및 plugin의 정적 후보는 `com.facebook.hermes:hermes-android:250829098.0.17`. 공식 메타데이터·앱 Gradle source로 정확히 고정해 검사.
4. **PUBLIC-CLOSURE/FIREBASE:** 검증된 분리 공개4,891파일/313,196,121bytes + BOM POM1개의 provenance는 보존. 전체 runnable Node/Maven graph·Foojay·Firebase current binding·native/log-boundary는 **아직 UNKNOWN**, 코드 패치와 운영 input readiness를 혼동하지 않을 것.

## 수행 순서

1. 원격 `CURRENT.md`, AGENTS/PROTOCOL/STORAGE_POLICY, 본 지시와 승인서를 확인하고 ff-only. 기존 runner 브랜치 `release/isolated-play-signing-20261104` HEAD **`7c97e82c1f1623a3f141a647ab0c8f903c2b6c55`**, 앱88 `release/minimal-88-20261103` HEAD **`0e632c59d775e072936044d5dce247ae74fb8cc2`**를 고정. branch 이동/기존 사용자 수정 있으면 중단해 범위를 분리. 작업은 runner branch에 한정.
2. **Job 생명주기 수정 실제 구현**: Windows 기본 Job Object 사용, 비상속 Job, `KILL_ON_JOB_CLOSE`, 안전한 생성 시점 Job 배정(+suspended/속성 검증) 및 지원 불가·배정 실패 시 프로세스 실행 전 fail-closed. 필요할 때만 Windows C# interop helper 파일1개 생성. C# API 마샬링·32/64비트·핸들 해제·부모 crash 시 자손 종료를 독립 리뷰. 프로세스 이름/PID 전체 탐색 종료·기존 시스템 프로세스 건드리기·보안 약화 대체 경로 금지.
3. **실제 source 계약과 일치시킴**: optional peer 부재 허용(설치돼 있다면 integrity/semver 검증), 필수 Node edge 검사 유지. 정식 RN/Gradle plugin 자료로 Hermes/Maven 좌표 검증. Foojay/Node engine/Java/NDK/CMake 조건을 실제 source와 확인하고, 검증 없는 파일은 PASS로 취급하지 않는다. 테스트를 통과시키려고 package-lock/Gradle wrapper/source 제품 코드를 바꾸지 말 것.
4. 파일 범위: 우선 `scripts/playIsolatedPreflight.ps1`, 정말 필요한 경우 `scripts/buildAndroidPlayBundle.ps1`, C# interop helper 한 파일, `tests/security/internalPlayBuildWrapper.test.ts`, `tests/security/androidSigning.test.ts`, 새 job regression fixture/test만. 기존 runner diff 허용 목록에서 정확한 파일명만 추가. 원본 앱88 App.tsx/features/Android main/package/Gradle policy/privacy/버전, 기존 signing policy·인증서 변경 금지.
5. **합성 Windows child lifecycle 검사**: fake Gradle→fake Java→grandchild; timeout, stdout/stderr limit, wrapper 강제 종료, 정상 direct child 종료 후 잔존 자손, supervisor crash, handle inheritance/breakaway, Job 배정·OS 기능 실패. 지정 테스트 자손만 관찰하고 자체 bounded watchdog으로 종료. fake key/Firebase/password canary만 사용. PS5와 가능하면 PS7 각각 test. 실패 후 유출된 fake 비밀이나 살아 있는 자손이 발견되면 원인 수정 후 **같은 격리 테스트만** 재실행 허용(실제 AAB 빌드 금지). 자손 안전성 미증명 시 AAB_READY=false.
6. 고정 소스·공개 manifest, Node/Maven 검사, 낮은 권한 child 환경, 비밀없는 stdout/log, `--offline --no-daemon --no-configuration-cache`, upload signer fingerprint `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`의 기존 코드 경계를 fake 입력으로 회귀 검증. 실제 signer/real Firebase 내용 읽거나 key 해시·DPAPI 복호화·실 Gradle/Java 앱 빌드·기기 설치 수행 금지.
7. **남은 공개 의존성 준비(기존 승인 범위에 한정)**: 이미 확보한 4,891개는 재다운로드/재복사 금지. 공식 artifact+SRI/SHA 제공된 필요한 파일만 추가 격리 stage 가능. `gradle dependencies`, `--dry-run`, configuration 등 실제 Gradle 호출과 무검증 POM 다운로드가 필요하면 실행 대신 정확한 missing graph/추가 권한을 기록. 새 유료 리소스/네트워크 확장 금지.
8. 최종 검증: TypeScript targeted, PS5/PS7 합성 회귀, diff --check, source88 대비 제품 코드 blob 변경0, source SHA/manifest consistency. 다른 shell/OS에서의 미확인 문제를 임의 PASS 처리하지 말 것.

## 제출 및 중단

- 서버/앱 원본 보호, 격리 runner branch에서만 실제 소스·테스트 commit/push. 신규 runner HEAD SHA와 정확한 변경 파일·합성 검사 이름/숫자/실패-수정 이력·Job termination 증거·Node/Hermes/Foojay 실측·미완료 Node/Maven closure를 보고.
- 협업 브랜치에는 `coordination/reports/RELEASE-004-A-UNBLOCK-RESULT.md`와 CURRENT REVIEW만 반영. `AAB_READY=true`는 실제 source+전체 공개 dependency/real Firebase/native/log gate를 충족한 증거가 있는 경우에만; 그렇지 않으면 **CODE_PATCH_TESTED / AAB_READY=false**라고 명시.
- 이번 사용자 지시는 **실제 코드 수정·비밀 없는 시험을 승인**하지만 서명키·DPAPI·실 Firebase 원문/해시·실 Gradle/Java 빌드/새 signed AAB(기존0/1 미소진)를 개시하지 않는다. Play/Render/실결제·유료 AI/운영 DB·키/백업·복원 및 TASK-026/028 HOLD. 다음 TASK 임의 생성·CI 재개 금지.
- 다음 검토자는 **실제 수정된 코드와 테스트 결과를 우선** 검토하여 다음 단 하나의 실행 차단 사유만 지적. 문서/감사만 새로 반복하지 않는다.

**READY / SOURCE_FIX_GO / SYNTHETIC_TEST_GO / AAB_ATTEMPT_USED=0/1 / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**

## 최종 ChatGPT 검토 — 2026-11-05 KST

**CODE_PATCH_PASS (합성 범위) / AAB_READY=false.** [검토 보고서](../reports/RELEASE-004-A-UNBLOCK-CHATGPT-REVIEW.md). Job 프로세스 containment 및 optional peer/Hermes 코드 수정과 257회 합성 PASS를 수용했으나, 실제 signer/Gradle/React Native·Firebase/Node/Maven closure 실증이 없으므로 실서명 GO를 의미하지 않는다.
다음 단일 조치: [RELEASE-004-A-CLOSURE READY](RELEASE-004-A-CLOSURE.md). 원본 앱/서버·서명키·QA 증거 보존, TASK-026/028/HOLD, 기존 AAB 승인0/1 미소진.
