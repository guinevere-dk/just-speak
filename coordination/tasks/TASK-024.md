# TASK-024 — Android 필수 공개 CMake·폰트·이미지 입력 보완 및 빌드 시험 진입 조건 정리

- 작성자: ChatGPT / 2026-11-01 (Asia/Seoul)
- **상태: PASS (정적 Android 입력·manifest 한정)**
- **권장 모델: GPT-6.1 Sol / High.**
- 저장소: `guinevere-dk/just-speak`, 브랜치: `codex/isolated-learning-transfer`.
- 선행: TASK-023 구현 `71c0d59b2d5535fdad6479581f73f4995f1d0b63`; 결과 `1cd4c029f4a7b52a458a781b9e6ac0ce9439dcde`. 이 READY 발행 커밋으로 ff-only.
- 상태 상한: `PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN`; 전체 `BLOCKED_INPUT_CLOSURE`는 확인 전까지 유지.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.** 실제 외부 staging·native/Gradle/Hermes/Metro 실행·서명 및 Play 작업 승인 아님.

## 문제 — 반복적인 정적 문서 작업을 끝내기 위한 한 번의 정리

TASK-023은 canonical 공개 source/dependency **14,862파일 / 157,700,428bytes**를 전부 실제 SHA256으로 고정했다(선택 manifest digest `951c9a1e7d047269a445e78d09d7c57c60e52a9158ac24de3e88d6d892b645a5`). 그러나 공개 후보 **5,920개**는 deny되었고 특히 `expo-sqlite/android/CMakeLists.txt`, `react-native-safe-area-context/android/src/main/jni/CMakeLists.txt`, `@expo/vector-icons` 폰트·일부 이미지 등의 실제 Android build/input 가능성이 있다. 선택 14,862개의 byte 정확성과 빌드 입력 완결성은 다른 문제다.

**이번 목표:** 정적 참조로 실제 필요한 *Android 공개 asset/native input*을 재현 가능하게 고르고 stager의 정확한 허용 범위만 보완하며, 선택된 최신 전체 manifest를 검증한다. 끝없이 문서·mock만 반복하지 말고 다음 **사용자 승인 하의 1회 외부 공개 staging + 비밀 없는 Debug 번들 빌드**로 넘어갈 정확한 GO/STOP 계약을 남긴다. 승인 전 실제 실행은 금지.

## A. 출발점과 작업 범위

1. `AGENTS.md`, `docs/WORKSPACE.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-018/019 실제 Debug/Release 차이 보고와 TASK-020~023 RESULT/manifest/VALIDATION, `scripts/androidPlayIsolatedStage.cjs`, `scripts/androidPlayPublicManifest.cjs`, `android/settings.gradle`, Android CMake 관련 공개 설정을 필요한 만큼 읽는다. `npm run workspace:check`, clean Git, fetch/ff-only. drift/충돌 시 STOP.
2. 수정 대상은 원칙적으로 `scripts/androidPlayIsolatedStage.cjs`의 *최소 공개 파일 판별 추가*, 명시적 신규 focused test, 필요 시 공개 manifest selection helper의 최소 수정, 결과 보고서뿐. `androidPlayPublicManifest.cjs` 기존 신뢰/읽기 전용 경계를 약화하지 말라. 앱/서버, Gradle·Firebase·signing wrapper·versionCode·상품·lockfile·React 코드 수정 금지.
3. canonical Git-tracked 공개 source/해당 프로젝트에 설치된 검토된 공개 npm dependency만 read-only 검사. 과거 외부 APK/AAB·short roots·캐시·SDK/JDK·private·DB·녹음·`artifacts/task-020~023` 검증 증거 건드리기 금지. 새 ignored `artifacts/task-024-*`에만 신규 raw evidence 저장.

## B. 구체적인 입력 결함 해소

1. TASK-023의 ignored `unselected.json`과 `selection.json`을 현재 head/lock에 대조하여, **거부된 5,920개 중 Android 빌드 참조로 연결되는 범주만** 조사. 증거가 없는 파일을 '모두 필수'로 단정하지 말 것. 소수 public path 예시 외에 전체 목록을 커밋하거나 사용자 채팅에 노출하지 말라.
2. **CMake:** 위 Expo SQLite 및 safe-area-context의 `CMakeLists.txt`와 RN/Expo Native/CMake `include`, `add_subdirectory`, Gradle/cmake task 참조를 추적해 실제 필요한 `CMakeLists.txt`, `.cmake`, native headers/source 목록을 고른다. `node_modules/**/CMakeLists.txt` 일괄 허용 금지. 각 추가 경로의 정적 호출 근거, 소스 package, 필요 시 조건부/동적 상태를 기록.
3. **폰트/이미지:** 앱/assets/Expo vector-icons 및 Metro asset registry의 정적 `require`/폰트 매핑을 따라 Android 번들에 필요한 dependency `.ttf`·`.otf`·`.png`·`.jpg`·`.webp` 등을 분류. `@expo/vector-icons` 폰트와 다른 npm 이미지가 실제 어떻게 참조되는지 확인. package distribution 전체 이미지/폰트 포괄 허용 금지. 미확인 동적 asset은 `RUNTIME_UNVERIFIED`.
4. 공개성·필수성이 확인된 파일에만 existing `publicPath`의 **정확한 package+상대경로 패턴**을 추가하고 16MiB/file·1GiB/50,000 total·실제 후보240자·case collision·private/hidden/reparse/링크/credential/DB/녹음·절대/상대 escape 차단을 유지. `CMakeLists.txt`, fonts 등 확장자 또는 대소문자 차이를 이용한 우회, 다른 package의 동일 basename을 부정 시험. 필요 없다면 코드 변경 안 함 + 이유.
5. **실물 검증 manifest:** 기존 TASK-023의 14,862개는 새 구현 HEAD에 대해 해시 재검증한 canonical selection을 새 ignored 경로에서 생성하고, 이번에 정적 포함으로 승격된 파일을 추가한다. source SHA·lock SHA·manifest SHA256, 실제 hashing count/bytes, 추가/제외/diff, 누락·deny count를 기록한다. 기존 `scripts/androidPlayPublicManifest.cjs`와 `validatePublicPaths` 로직을 재사용. APK/AAB 생성·실제 node_modules 복사 없음. Git SHA가 구현 커밋 이후 바뀔 수 있으면 검증된 핀과 보고 HEAD를 정확히 구별.
6. **동적 검증은 무리하게 통과시키지 마라.** Hermes ICU `LoadLibrary`, 실제 SQLite publication selector, Metro 동적 경로, CMake generated output 및 Windows native toolchain/runtime는 정적 포함과 별도의 `RUNTIME_UNVERIFIED`. 여기서 `PUBLIC_INPUT_CLOSURE_READY`/ `READY_FOR_SIGNED_BUILD`를 주장 금지.

## C. 집중 검증

- 새 exact include·exclude 경로의 source evidence, 실제 source 해시·크기·경로 상한, 다른 package/extension alias/임의 DLL·폰트/이미지 남용, `CMakeLists.txt`/secret/relative/absolute/device/Windows case-fold collision/파일·폴더 prefix 거부를 focused Jest로 증명.
- 기존 3만 메모리 경로 성능, synthetic 3파일 copier 원자 claim·부분 실패·source 보존, public manifest SHA drift, wrapper `Build`/`VerifyConfig` **무조건 NO_GO**만 필요한 만큼 회귀 검증. junction/hardlink EPERM이면 SKIP 기록; mock PASS 금지.
- `npm run workspace:check`, `npx --no-install tsc --noEmit`, CJS `node --check`, 관련 Jest, `git diff --check`. 앱 전체 Jest 수치·과거 TASK 결과 혼합 금지.
- 누락의 정적 근거가 부족하면 제외 이유/조건부 상태를 정확히 남기고 `BLOCKED_INPUT_CLOSURE` 유지. 무관한 프레임워크·추가 설치 금지.

## D. 완료·인계

1. `coordination/reports/TASK-024-ANDROID-INPUT-GAPS.md`: 정적 Android/CMake/asset reference graph, 신규 허용 공개 파일의 count/bytes·정확한 패턴·manifest diff, 누락/거부 중 진짜 필수 vs 제외 vs 동적 불명, 실제 생성된 full selected manifest의 local path/digest.
2. `coordination/reports/TASK-024-RESULT.md`: 변경 전체 SHA, 실행한 고유 테스트와 SKIP/실패, 기존 보호 불변, 현재 `BLOCKED_INPUT_CLOSURE`와 `PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN`의 차이, 다음에 필요한 **단일 사용자 실행 승인** 초안. 제안은 *새 고유 short root 한 곳에 공개 파일 최대 1GiB·50k 건 1회 복사 및 비밀 없는 독립 `:app:bundleDebug` 최대1회*로 구분; 실제 실행 전 source SHA/manifest와 경로/ACL/reparse/source write 격리 검토 필요. unsigned Release, 업로드키·Firebase·Play 업로드 허가가 아니라는 점을 명시. TASK-018 Debug AAB를 서명용 소스로 재활용하지 않는다.
3. Codex는 `coordination/PROTOCOL.md`대로 구현 커밋 후 RESULT/CURRENT **REVIEW** 별도 커밋 및 일반 push, 원격 전체 SHA 확인. PASS/다음 TASK 발행 금지.

## 절대 제외

외부 새 work root 실제 생성/검사/복사, 기존 APK/AAB/외부 root/cache/fixtures 정리, 실제 Debug/Release/Gradle/native/Hermes/Metro 실행 (`--dry-run` 포함), upload key·DPAPI/Firebase 접근, SDK/npm 설치/다운로드·자동 정리, Play/테스터·상품·계정·AI/RTDN/결제·Render/운영 DB·녹음, force push/`git reset --hard`/`git clean`, 보안 guard·서명 barrier 약화.

## ChatGPT 검토 — 2026-11-01 (Asia/Seoul)

- **PASS (정적 공개 입력11개 exact 보완/14,873개 SHA 재검증 한정)**. 구현 `8408f14fe7d332c0267792f17d27b6ac3cf9cd79`와 보고 `9d28b5af2240b64ec2a6c729132cc5486ce3ede8`의 remote code/test/report 확인.
- CMake4·PCH1·Feather1·RN LogBox PNG5 = 11파일/62,414bytes. 새 선택14,873파일/157,762,842bytes manifest digest `98a0165b72b54dea7c2f3cf1d427707bd9100649a552647e025797a9c31ff0b8`; 이전 선택14,862파일 bytes/hash 변경·제외0으로 보고. ChatGPT가 Windows 로컬 파일을 직접 재해시한 것은 아님.
- 선택59 PASS/0 FAIL/3 SKIP; 마지막 전체 suite 동시 PASS 증거가 아니라 부정 fixture1건 수정 후 새 테스트만 재실행한 결과와 다른 파일의 기존 PASS를 합친 것. junction/hardlink EPERM 미검증.
- 전체 `BLOCKED_INPUT_CLOSURE` 유지: RN 공개 `src/private`는 경로명 private deny와 충돌 가능, Hermes ICU/OS, Metro/SQLite/native generated runtime 미검증. 실제 외부 staging·Debug/Release 빌드·서명·Play 업로드0. `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER`.
- **TASK-025 READY**: RN 공식 배포 공개 내부 경로의 정적 확인·exact 포함 여부 결정. 이후 추가 정적 반복보다 소유자 승인 하에 공개 staging/Debug 번들 1회 실측으로 전환할 근거 제시.
 정확한 공개 참조·부분 deny 해결과 full selection 재해시가 핵심이며, 미검증 dynamic/runtime를 정적 PASS로 포장하면 REWORK.
