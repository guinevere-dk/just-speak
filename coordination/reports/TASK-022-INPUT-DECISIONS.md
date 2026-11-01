# TASK-022 공개 입력 결정

**BLOCKED_INPUT_CLOSURE.** 정적 참조로 확인한 입력만 좁게 허용했다. 실제 외부 staging/빌드/서명 승인이 아니며, 완전한 Release 입력 manifest도 아니다. `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH` 유지.

검사 기준 HEAD `fd692aab1aa1735c98d3a90c41e22471400a8c1b`, lock SHA256 `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`. 현재 canonical의 명시 공개60파일/39,706,720bytes만 hash했다. Git source·설치 package metadata 및 TASK-021의 상대경로/size를 현재 파일에 다시 대조했다. 이전 metadata가 있는 선택 파일은 size가 모두 일치했으나 전체 설치 의존성 동일성을 주장하지 않는다. 공개 배포 파일의 로컬 SHA는 registry 서명 검증과 다르다.

로컬 ignored manifest는 `artifacts/task-022-closure-01/inspect-final/manifest.json`, SHA256 **`2d4675e12883987dc01307e9f5128d36c6d13b51b91ddda615604551bc488f0f`**다. 파일별 경로/size/SHA와 결정, PE import graph는 같은 디렉터리의 summary.json에 보존했다. 60개는 INCLUDE·EXCLUDE·UNVERIFIED·근거용 파일을 모두 포함한 조사 수다. staging 승인 목록60개라는 뜻이 아니다.

## 파일 수준 결정

| 범주 | 결정과 선택 경로 | 정적 근거 / 한계 |
| --- | --- | --- |
| Windows Hermes | **INCLUDE 4개**: `node_modules/hermes-compiler/hermesc/win64-bin/{hermesc.exe,msvcp140.dll,vcruntime140.dll,vcruntime140_1.dll}` | app build.gradle의 hermesCommand와 RN PathUtils.kt가 win64-bin/hermesc.exe를 선택. 실행 없이 PE ordinary/delay import directory를 파싱한 결과 hermesc→동봉 런타임3개, msvcp→vcruntime 연결 확인. 임의 DLL/EXE는 허용하지 않음 |
| ICU | **UNVERIFIED**: 같은 디렉터리 `icudt64.dll`(27,534,336bytes), `icuin64.dll`, `icuio64.dll`, `icutest64.dll`, `icutu64.dll`, `icuuc64.dll` | hermesc에서 시작하는 정적 import closure에는 없음. ICU끼리는 icuin→icuuc→icudt 등이 연결되지만 그것만으로 hermesc 필수 입력이라고 할 수 없음. LoadLibrary 등 동적 로딩은 미검증. 현재 복제 선택에서 보류·deny 유지. 전체16MiB 상한이나 특정 icudt 크기 예외도 **추가하지 않음** |
| RN Gradle Kotlin | **INCLUDE 6개**: `node_modules/@react-native/gradle-plugin/` 아래 root `{build,settings}.gradle.kts`, `{react-native-gradle-plugin,settings-plugin,shared,shared-testutil}/build.gradle.kts` | android/settings.gradle의 includeBuild, plugin settings.gradle.kts의4프로젝트 include, root plugins/build 정의. settings에 포함된 프로젝트 구성용으로 선택. 다른 package/하위 경로의 .kts는 새로 허용하지 않음 |
| SQLite Maven | **INCLUDE 25개**: 아래 명시 publication | expo-module.config.json의 group/artifact/version/repository와 shouldUsePublicationScriptPath. 실제 Android flag에 따라 source build가 선택될 수도 있으므로 Release 최종 선택은 미확인 |
| SQLite selector | **INCLUDE** `node_modules/expo-sqlite/android/shouldUsePublication.groovy` | config에서 직접 지정한 selector.5개 sqlite 관련 Gradle property가 모두 부재일 때 publication 선택. 이 exact 경로만 추가, 다른 groovy는 확대하지 않음 |
| Android 장경로 | **INCLUDE** `node_modules/react-native/ReactCommon/react/renderer/components/scrollview/platform/android/react/renderer/components/scrollview/AndroidHorizontalScrollContentViewComponentDescriptor.h` | **184자**. scrollview CMake의 Android include directories와 AndroidHorizontalScrollContentViewShadowNode 정의를 확인. descriptor 소비의 전체 generated/native graph는 미확인. 이 exact header만180자 예외 |
| 나머지 장경로5개 | **EXCLUDE(Android 후보에서)**: `react-native/ReactCommon/react/renderer/components/legacyviewmanagerinterop/platform/ios/react/renderer/components/legacyviewmanagerinterop/`의 `LegacyViewManagerInteropComponentDescriptor.{h,mm}`, `LegacyViewManagerInteropState.mm`, `RCTLegacyViewManagerInteropCoordinator.{h,mm}` | iOS 전용 경로/ObjC 구현. Android 후보에 복제할 근거 없음. 기존180자 초과 경로 거부 유지. iOS 제품 전체에서 불필요하다는 판단은 아님 |
| 과거 QA helper | **EXCLUDE(build 입력), INCLUDE(사전검사 근거 읽기만)** `scripts/androidIsolatedQa.cjs`, `scripts/androidIsolatedQa.init.gradle` | 현재 Preflight는 canonical에서 이 source bytes를 검사. Android settings/app build의 직접 참조는 확인되지 않음. devLocal QA init을 internalPlayRelease launcher에 연결하지 않음. 새 allowlist에 추가하지 않음 |

SQLite25개는 `node_modules/expo-sqlite/local-maven-repo/host/exp/exponent/expo.modules.sqlite/` 아래 **57.0.3**의 `expo.modules.sqlite-57.0.3{.aar,.pom,.module,-sources.jar}` 및 root `maven-metadata.xml` 각5개(본체와 `.md5/.sha1/.sha256/.sha512`)다. 원시 byte 합계3,841,873. AAR+POM/module은 local publication 입력, sources.jar는 명시적인 sources companion, metadata/checksum은 같은 publication의 검토된 부속 입력으로 선택했다. 모든25개가 실제 Gradle에서 반드시 읽힌다고 주장하지 않는다. 다른 버전/다른 artifact의 AAR·MD5 허용은 추가하지 않았다. 기존 일반 공개 확장자 정책은 그대로다.

## 변경과 검증 범위

stager의 공개 경로 판별에 위 exact 바이너리4개·Kotlin6개·selector1개와 고정 publication 패턴25개를 추가했다. 범용 DLL/EXE/KTS/AAR/MD5 허용은 없다. per-file16MiB와1GiB/50,000개 총량,240자 destination 검사, secret/device/traversal/link·case collision·exclusive claim·wrapper 차단은 유지했다. 새로 허용하는 binary4개는 모두16MiB 미만이며 cap 초과를 각각 시험해 MANIFEST_REJECTED를 확인했다. icudt는 여전히 경로/크기 양쪽에서 후보가 될 수 없다.

184자 header는 TASK-019 제안 prefix38자+separator를 더하면223자로240 이하다. 이것은 문자열 모델이며 실제 외부 root·generated/CMake/intermediate의 최종 경로 안전성 증명이 아니다. 긴 canonical fixture에서는 기존 destination240자 검사가 계속 동작한다.

focused4파일 **39 PASS / 0 FAIL / 2 SKIP**: 신규 예외/크기 오용/길이/비밀14개, 기존3만경로11개, 실제 합성 copier9개, wrapper AST5개. junction/hardlink는 EPERM으로 SKIP이고 file symlink 거부는 실제 실행했다. 초회 신규 시험은 가짜 iOS 경로를180자로 줄여 놓고 거부를 기대해1개 실패했다. 일반180자 정책을 유지하면서 시험 경로를 실제 초과 길이로 고친 뒤 최종4파일을 재실행했다. selector의 exact 허용도 최종 실행에 포함했다. 초기 38 PASS/1 FAIL/2 SKIP을 최종에 합산하지 않았다.

첫 선택 manifest는 version directory의20개 publication 파일만 포함했다. 최종 선택에는 root metadata/checksum5개를 더해25개/전체 조사60파일로 바로잡았다. 두 ignored manifest를 보존하며 최종만 채택한다.

## 남은 closure 및 owner gate

PE import는 동적 DLL 로딩·OS runtime 존재를 증명하지 않는다. 이번에는 시스템 DLL·SDK·외부 파일을 조사하거나 컴파일러를 실행하지 않았다. ICU6개 필요성, 실제 SQLite selector 결과, Metro dynamic assets, generated Android/native descriptor 사용과 나머지 미분류 거부 입력이 남아 **PUBLIC_INPUT_CLOSURE_READY로 승격하지 않는다**. 전체 node_modules를 다시 읽거나 hash하지 않았다.

다음에는 이 미확정 선택을 해소한 파일별 전체 공개 manifest와 설치 byte provenance를 검토해야 한다. 원격 owner 승인만으로 현 fixture 전용 함수를 외부 staging에 적용할 수 없다. 외부 root 예약/ACL/reparse/경쟁 검증과 공개 복사 승인은 별도이며, 실제 Gradle/서명/Firebase/Play88/법률/운영/실거래 gate도 남아 있다. 기존 외부 APK/AAB/cache 및 과거 fixture는 보존했고 이번 조사·검증으로 접근하지 않았다.
