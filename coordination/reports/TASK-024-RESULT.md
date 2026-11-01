# TASK-024 결과보고서

**REVIEW — Android 정적 입력11개 보완 및 전체 선택 재해시 완료.** 선택 manifest 생성기는 `PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN`, 전체 입력은 **BLOCKED_INPUT_CLOSURE**다. `externalStageAllowed=false / buildAllowed=false / SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH` 유지.

- 구현: **`8408f14fe7d332c0267792f17d27b6ac3cf9cd79`**.
- clean ff-only READY 기준: `73af1f50bb4844129eb91a231d77985490af4e6c`.
- 실제 모델 GPT-6.1 Sol, 권장 High 추론 수준은 독립 확인하지 않았다. 하위 에이전트 미사용.

## 실제 변경·산출물

stager의 publicPath 판별에 **exact 경로11개**만 추가했다: SQLite/safe-area/Expo core/RN default app setup의 CMakeLists4개, ExpoHeader.pch1개, 앱이 import하는 Feather.ttf1개, literal require가 있는 RN LogBox PNG5개다. CMake·font/image 확장자나 package 전체 허용은 하지 않았다. 기존16MiB/1GiB/50,000개/240자·private/device/traversal/link/case/prefix/원자 claim·실패 보존·서명 wrapper 보호를 유지했다.

최신 구현 clean HEAD에서 기존 read-only builder로 **14,873파일/157,762,842bytes 전부**를 재해시했다. source469/dependency14,404개다. TASK-023의 기존14,862개는 bytes/hash 변경0, 제외0이며 신규11개/62,414bytes만 추가됐다. 원시 compact manifest는 `artifacts/task-024-inputs-01/actual/public-manifest.json`, digest **`98a0165b72b54dea7c2f3cf1d427707bd9100649a552647e025797a9c31ff0b8`**다. 정확한 JSON.stringify UTF8 hash와 파일 hash가 일치한다. lock SHA는 `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`이다.

새11개와 정적 참조20개의 hash·경로·size, CMake include/prefab/generated 분기 및 앱→Feather font 매핑은 [ANDROID-INPUT-GAPS](TASK-024-ANDROID-INPUT-GAPS.md)에 기록했다. raw 전체 목록·binary·provenance는 새 ignored artifacts에만 보존했고 복사/실행하지 않았다. 기존 builder는 byte 변경 없이 재사용했다. 앱/서버/React/Gradle/Firebase/signing wrapper/버전/lock/상품은 수정하지 않았다.

## 검증

최종 선택 **5개 고유 Jest 파일/59 PASS/0 FAIL/3 SKIP**다. 신규 exact 경로·다른 package/extension/case alias·비밀/경로/collision22개,3만 메모리 경로11개,실제 작은 copier9개,manifest drift/provenance12개,wrapper AST5개다. junction/hardlink 생성 EPERM으로 copier2개·manifest1개 SKIP이며 file symlink 거부는 실제 수행했다. 새 capability probe에서도 두 종류 EPERM을 확인했고 별도 PASS로 집계하지 않았다. 과거 TASK 수치를 더하지 않았다.

초회58 PASS/1 FAIL/3 SKIP은 source collision 시험이 허용되지 않는 `.h` fixture를 써 PATH_COLLISION 전에 INPUT_REJECTED된 경우다. fixture를 `.ts`로 수정하고 신규22개만 최종 재실행해 채택했다. 나머지37개는 제품 코드 변경 없이 같은 구현에서 통과한 실행이다. raw 실패·최종 선택을 보존했으며 마지막 full-suite 일괄 PASS라고 표현하지 않는다.

`npm run workspace:check`, `npx.cmd --no-install tsc --noEmit`, 변경 CJS/builder/helper `node --check`, `git diff --check` 통과. Jest는 파일별 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <file> --no-cache --cacheDirectory=<새 task cache> --testTimeout=30000 --json --outputFile=<새 JSON>`로 실행했다. 부모가 Node 시작 전에 환경을 비우고 fresh TEMP/npm config/cache를 사용했다. 기존 보호8파일 hash와 wrapper AST의 무조건 Build/VerifyConfig NO-GO도 확인했다. 세부 명령·test JSON/log SHA·manifest diff는 [VALIDATION](TASK-024-VALIDATION.json)에 있다.

이번 회귀는 기존 테스트의 고정 prefix를 쓰는 **새 고유 synthetic fixture만** 만들었다. 이전 TASK-020~023 fixture/partial/manifest/증거에는 쓰지 않았다. 이전 선택 manifest·unselected를 비교 근거로 읽었고 기존 자료를 재작성/이동/정리하지 않았다. 실제 외부 root/APK/AAB/cache/SDK/JDK/private key/DPAPI/Firebase·DB/녹음·스토어/운영은 조사·변경하지 않았다. 다운로드/설치·Gradle/Hermes/Metro/Java/native·실제 Debug/Release/서명은0회다.

## 남은 경계와 다음 승인

거부 후보는5,909개다. 다른 icon font·debugger/Electron/Metro test 이미지를 전부 Android 필수로 취급하지 않았고 Expo 웹 overlay 등 동적 미확인은 deny 유지했다. RN 내부 공개 구현의 `src/private` 같은 경로가 기존 보호와 충돌할 가능성은 별도 검토할 잠재 누락으로 보고했다. private deny를 우회하지 않았다. Hermes ICU/OS runtime, SQLite selector, Metro dynamic graph, CMake generated/native 쓰기·Windows toolchain은 RUNTIME_UNVERIFIED다. **이번 입력 보완만으로 전체 closure나 빌드 성공을 선언하지 않는다.**

다음 단일 사용자 승인 초안은 ANDROID-INPUT-GAPS의 마지막 절에 있다. 현재 source/manifest를 새 고유 short root 하나에1회 공개 복사하고, 선행 입력·ACL/reparse·claim/source write 격리 검토를 통과한 경우에만 비밀 없는 독립 bundleDebug 최대1회를 제안한다. 다운로드·도구·캐시·partial 보존/STOP 조건도 명시했다. 오늘 실행한 것이 아니며, 새 disposable Debug 서명과 Play 업로드키/서명·unsigned Release/Play upload 승인은 구별한다. 현재 fixture-only gate와 별도 owner/법률/운영 gate는 유지한다. REVIEW 푸시 후 다음 작업 없이 중단한다.
