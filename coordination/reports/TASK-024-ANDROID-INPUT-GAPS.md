# TASK-024 — Android 공개 입력 보완과 시험 진입 계약

**선택 manifest: PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN / 전체 입력: BLOCKED_INPUT_CLOSURE.** 이번에는 정적 참조가 있는11개 파일만 추가하고 최신 전체 선택을 재해시했다. 실제 외부 staging/빌드/서명은0회다. `externalStageAllowed=false / buildAllowed=false / SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER`.

## 새 manifest와 차이

| 항목 | 실제 결과 |
| --- | --- |
| 검증 source SHA | `8408f14fe7d332c0267792f17d27b6ac3cf9cd79` (구현 commit의 clean HEAD) |
| lock SHA256 | `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997` |
| 전부 실제 hash한 선택 | **14,873 files / 157,762,842 bytes** |
| source / dependency | **469 / 14,404 files** |
| TASK-023 대비 | **11개/62,414bytes 추가, 제외0, 기존14,862개의 bytes/hash 변경0** |
| 상대경로 최대 / 예상 Windows 최대 |184 / 223자 (prefix38자+separator 모델) |
| 원시 manifest | `artifacts/task-024-inputs-01/actual/public-manifest.json` |
| manifest SHA256 | **`98a0165b72b54dea7c2f3cf1d427707bd9100649a552647e025797a9c31ff0b8`** |
| 거부 후보 / 미설치 optional | **5,909 / 10** (이전5,920개 거부에서11개 승격) |

compact manifest는 `{sourceSha,files:[{path,kind,bytes,sha256}]}`이며 file SHA와 정확한 `SHA256(UTF8(JSON.stringify(manifest)))`가 일치한다. metadata-only 수치가 아니다. 선택/helper/provenance/raw logs는 새 ignored `artifacts/task-024-inputs-01`에만 저장했다. source fingerprint와 lock graph 선택 방식은 TASK-023과 같으며, helper는 새 HEAD에서 clean 상태를 전후 확인했다. 원시14,873경로는 커밋하지 않는다.

## 정적 reference graph와 새 exact 허용

| 새 경로 | bytes | 근거/범위 |
| --- | ---: | --- |
| `node_modules/expo-sqlite/android/CMakeLists.txt` |1,310| android/build.gradle의 externalNativeBuild.cmake.path. src/main/cpp glob 및 SQLITE3_SRC_DIR/sqlite3.c·headers 참조. libsql/SQLCipher는 조건부 |
| `node_modules/react-native-safe-area-context/android/src/main/jni/CMakeLists.txt` |2,247| react-native.config.js의 Android cmakeListsPath. common/cpp·custom .cpp와 향후 generated codegen 경로를 구별 |
| `node_modules/expo-modules-core/android/CMakeLists.txt` |385| android/build.gradle의 path. `cmake/{variables,common,jsi,main}.cmake`로 연결 |
| `node_modules/react-native/ReactAndroid/cmake-utils/default-app-setup/CMakeLists.txt` |1,136| RN Gradle plugin NdkConfiguratorUtils.kt가 app의 CMake path 미지정 시 선택. ReactNative-application.cmake를 include |
| `node_modules/expo-modules-core/android/src/main/cpp/ExpoHeader.pch` |413| common.cmake의 target_precompile_headers에 명시된 공개 PCH 입력 |
| `node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Feather.ttf` |55,596| AppMain.tsx·src/ui/primitives.tsx·TransferLearningReview.tsx → @expo/vector-icons/Feather.js → build/Feather.js의 literal font import → createIconSet.js의 Font.loadAsync |
| `node_modules/react-native/Libraries/LogBox/UI/LogBoxImages/{alert-triangle,chevron-left,chevron-right,close,loader}.png` |합계1,327| LogBoxInspectorHeader.js·LogBoxInspectorSourceMapStatus.js·LogBoxNotificationDismissButton.js의 literal require. Debug 진단 UI용 정적 asset이며 최종 bundle 도달성은 조건부 |

실제 변경은 exact 경로 Set11개뿐이다. package-wide CMakeLists/폰트/이미지·확장자 허용은 하지 않았다. 대소문자 alias·다른 package·다른 위치/확장자는 새 권한을 얻지 못한다. `CMakeLists.txt.exe`, 다른 PCH/폰트/PNG, Metro integration test 이미지도 거부한다. 기존16MiB/file·1GiB/50,000개·240자 destination 검사와 shared path/collision·private/hidden/link 보호는 유지했다.

공개 reference20개와 새 입력11개의 SHA/size는 `proof/references.json`에 보존했다. 네 CMake 입력에 연결되는 기존 `.cmake`·C/C++/header는 원래의 package distribution 선택/허용 규칙을 사용한다. 새 native source-tree 전체를 허용하지 않았다.

Expo core의 variables/common/jsi/main은 ReactAndroid prefab find_package, common cpp·JSI 및 Android src의 cpp globs·include directories를 참조한다. RN default app setup은 ReactNative-application.cmake → folly-flags.cmake·ReactCommon/cmake-utils/react-native-flags.cmake, prebuilt ReactAndroid/fbjni, generated Android-autolinking.cmake/app codegen을 연결한다. **generated path는 현재 설치 파일을 복제하는 대상이 아니며** 이후 별도 root에서 생성돼야 한다. RN source-build용 ReactAndroid JNI/ReactCommon의 다른 CMakeLists.txt들을 app이 모두 사용하는 것으로 단정하거나 일괄 허용하지 않았다.

## 포함하지 않은 것과 남은 경계

- 다른 vector-icons 폰트18개: 현재 앱의 정적 icon import는 Feather다. 다른 font mapping 존재만으로 앱 필수라 하지 않았으며 새 허용에 포함하지 않았다.
- debugger-frontend의 Chromium 이미지, debugger-shell Electron icon, Metro integration test PNG: 앱 Android bundle 입력이라는 정적 연결이 없으므로 이번 승격에서 제외했다.
- Expo log-box의 별도 assets2개와 동적 웹 overlay: literal 연결을 확인하지 못해 **RUNTIME_UNVERIFIED**, deny 유지. RN LogBox와 같은 입력으로 혼동하지 않았다.
- ReactAndroid의 devsupport drawable/source-build 자산과 다른 RN source CMake 목록: app이 Maven/prefab 경로 대신 RN 전체를 source build하는지는 별도 조건이다. 이번에 포괄 허용하지 않았다.
- RN 공개 구현의 `src/private` 같은 내부 경로는 사용자 비밀과 다른 의미일 수 있지만 기존 private-path 보호/selection에서 제외되는 경계다. public LogBox.js/setUpReactDevTools.js에서 그 경로 참조가 보여 **잠재적 누락**으로 보고한다. 내부 파일을 추가 조사하거나 private deny를 우회하지 않았다. 다음 시험 전 package 내부 공개성/필요성·허용 경계를 별도 검토해야 한다.
- Hermes ICU/OS LoadLibrary, 실제 SQLite publication selector, Metro dynamic assets, CMake generated/autolinking/native output·Windows toolchain/runtime는 **RUNTIME_UNVERIFIED**. 이번에 실행하거나 설치·시스템 DLL/SDK를 조사하지 않았다.

거부5,909개 전체를 불필요하다고 판단한 것이 아니다. 이 정적 보완으로14,873개 선택의 byte pin은 만들었지만 전체 closure를 증명하지 못했으므로 BLOCKED_INPUT_CLOSURE를 유지한다. 현재 manifest만 복제하면 Debug가 반드시 성공한다고 주장하지 않는다.

## 검증

최종 선택 **5개 고유 Jest 파일/59 PASS/0 FAIL/3 SKIP**: 신규 exact include·오용22,3만 메모리 경로11,synthetic copier9,public manifest12,wrapper AST5. 실제 symlink 거부는 실행했고 junction/hardlink 생성은 EPERM으로 제외됐다(복사 시험2 SKIP, manifest 시험1 SKIP). 별도 새 capability probe도 두 종류 모두 EPERM을 기록했으며 이를 테스트 수에 더하지 않았다.

초회58 PASS/1 FAIL/3 SKIP은 collision 시험이 `src/native.h`를 사용해 기존 source 허용목록에서 먼저 거부된 경우다. 이를 허용된 `.ts` fixture로 고쳐 신규22개만 최종 재실행하고, 변경 없는 나머지37개를 채택했다. 마지막 전체 suite가 한 번 모두 재실행됐다는 뜻은 아니다. 제품 코드/검증 정책을 실패에 맞춰 완화하지 않았다. TypeScript/workspace/CJS syntax/diff PASS, builder 바이트와 기존 보호8개 source hash 불변도 확인했다. 구체 명령·raw evidence hash·선택 방식은 TASK-024-VALIDATION.json에 있다.

## 다음 단일 실행 승인 초안 — 지금은 실행 불가

다음 문안은 **별도 사용자 승인용 초안**이다. 현재 READY나 REVIEW는 아래 동작의 허가가 아니다.

> 검토된 source `8408f14fe7d332c0267792f17d27b6ac3cf9cd79`와 manifest `98a0165b72b54dea7c2f3cf1d427707bd9100649a552647e025797a9c31ff0b8`의 공개14,873파일/157,762,842bytes를, 새 고유 root `C:\b\t024-8408f14-98a0165b` 한 곳에 최대1회 물리 복사하고 해시 대조한다. 선행 GO 조건을 통과한 경우에만 그 root 안에서 disposable Debug 키를 새로 만들고 독립 `:app:bundleDebug`를 최대1회 실행해 Debug AAB를 검사한다. 공개 복사 상한은1GiB/50,000개·파일당16MiB이고 후보 전체10GiB, 준비 여유18GiB/실행 중8GiB 이상을 유지한다. 기존 APK/AAB/캐시/후보를 복제 원본으로 재활용하거나 정리하지 않는다. 부족한 무료 Gradle9.3.1/Maven 입력의 후보 전용 cache 취득은 별도로 명시해 승인한 경우에만 허용하고, 그 승인이 없으면 누락 시 중단한다. SDK/JDK/npm/EAS 설치, 업로드키/DPAPI/Firebase/private 입력, unsigned Release/Play release·업로드·운영 호출은 포함하지 않는다.

**GO 선행 조건:** source/lock/모든 파일 hash와 manifest digest 재확인, 정적 필수 누락(특히 RN 내부 공개 구현 경계) 검토, 신규 root 모든 조상/leaf 충돌·ACL/reparse·hardlink·원자 claim 검토, 전체 source/dependency 물리 독립성·표준 resolver 위치와 원본 write 격리 검토, 기존 SDK/JDK 도구 사용 범위 승인·자동 설치 OFF, 깨끗한 자식 환경 및 root 내부 Gradle/TEMP/HOME/Android user home/npm/Metro cache 지정. 현재 fixture-only stager를 승인만으로 풀지 않고 검토된 실행 경로가 먼저 필요하다. 경로나 도구의 존재는 오늘 조사하지 않았다.

**STOP:** 정적 필수 입력이 여전히 빠짐, 원본·lock·설치 bytes drift, 같은 root 존재/alias/link·다른 프로세스 claim, 출처 불명, source/외부로 쓰기 경로 이탈, 디스크 한도 초과, 미승인 다운로드/비밀 요구, mixed variant/guard/signing/Firebase 거부. 자동 clean/재시도/guard 예외 확대 없이 partial과 비민감 task·오류·경로 관측 증거를 보존한다. 문제가 생기면 다음 승인/지시를 기다린다.

Debug 요청은 단일 bundleDebug·ARM64와 기능 기본 OFF를 유지하고 Task-018의 좁은 공유 prebuild 예외만 따른다. 새 root source가 기준이며 예전 Debug AAB/후보를 서명용 source로 재활용하지 않는다. Debug 성공이라도 그 인증서는 새 disposable Debug용이고 Play signed AAB와 다르다. 검사 후 REVIEW에서 종료하며 실제 기기/계정·AI/구매/RTDN/Render/Play·법률/운영 GO로 넘어가지 않는다.
