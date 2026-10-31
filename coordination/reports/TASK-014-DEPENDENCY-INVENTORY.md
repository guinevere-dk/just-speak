# TASK-014 — 설치된 Node 의존성 inventory와 복제 경계

검사 기준은 `e4a18fc0b74a55c0f9fef2b527960043942df322`, TASK-014 READY다. **공개 lock/package metadata의 일치는 확인했으나 실제 dependency 입력은 `DEPENDENCY_INPUT_UNTRUSTED` / `BLOCKED_DEPENDENCY_ISOLATION`이다. 실물 후보 생성·dependency 복제는 실행하지 않는다.** 이번 inventory는 `LOCK_AND_MODULE_GUARD_ONLY` 범위이며 module guard의 합성 실행 증거는 별도 CONTAINMENT-TESTS 보고서를 따른다. `BLOCKED_NATIVE_ISOLATION`, `NO_GO_SIGNING_WRAPPER`, `SIGNED_AAB=false`, `PLAY_UPLOAD=false`, `PRODUCTION_GO=false`를 유지한다. 이 문서의 부분 검사 결과는 최종 TASK PASS 판정이 아니다.

## 조사 순서와 접근 범위

1. AGENTS/TASK-014/PROTOCOL/CURRENT, TASK-012 결과, TASK-013 설계·결과와 기존 source 준비/Preflight의 관련 공개 코드를 읽었다. 이전 `ee29...` 후보와 lease/marker/증거는 **읽기·복제·수정·삭제·재개 0회**다. 기존 보고서의 과거 관찰과 이번 관찰을 합산하지 않는다.
2. 설치본은 먼저 200,000 entries/20초 상한의 **metadata-only** 순회를 수행했다. `lstat`으로 링크를 거부하며, 민감할 수 있는 이름·mutable cache·알려진 native 생성물 경계는 하위 탐색과 내용 읽기에서 제외했다. 제외 경로/파일명/값은 출력·증거에 기록하지 않고 이유별 개수만 남겼다. 이름이 의심스럽다는 사실은 실제 비밀 존재의 확정이 아니다.
3. 그 뒤 public registry lock 소유 package의 `package.json`만 읽었다. 각 조상은 실디렉터리, 파일은 일반 파일·단일 링크·1MiB 이하를 확인하고 각 read 전후 신원/크기/mtime/ctime을 대조했다. manifest SHA256을 기록했지만 manifest가 선언하는 모든 파일을 승인한 것은 아니다. 설치 package script, native addon, RN/Expo CLI는 inventory에서 **실행 0회**다.
4. 공개 RN/Expo Gradle/settings/autolinking 코드와 명시된 entry 20파일만 정적 내용·SHA256을 읽었다. 원본 Gradle 산출물 **내용**, 외부 Gradle cache, Android SDK/JDK, 사용자 profile, credential/환경값, 실제 Firebase/DPAPI/키, DB·음성 내용에는 접근하지 않았다. 공개 코드의 위치 탐색 중 한 `rg --files` 호출은 Expo included-plugin root를 대상으로 source/build.gradle 이름만 출력하도록 필터했다. 이 호출은 숨겨지지 않은 generated build 하위의 파일명을 내부적으로 열거했을 가능성이 있어, 설치된 모든 generated 디렉터리에 대한 metadata 열거 0을 주장하지 않는다. 이후 위치 탐색은 명시 `src/main` root로 제한했으며 실제 내용 읽기는 위 20개 공개 파일만 수행했다. 공개 npm/Node 문서만 별도 웹 도구로 확인했으며 저장소 process의 네트워크·설치·다운로드는 없었다.

Node inventory는 `artifacts/task-014-validation-01/run-clean.ps1`의 .NET `ProcessStartInfo.EnvironmentVariables.Clear()` **이후** 시작했다. 관찰한 runtime은 Node **v24.15.0 / win32 / x64**다. 허용한 환경 이름은 PATH/PATHEXT/SystemRoot/WINDIR/TEMP/TMP이며 PATH는 이미 설치된 trusted Node/Git와 Windows 시스템 폴더, TEMP/TMP는 매 실행의 새 evidence 하위 폴더다. 초기 AGENTS workspace check 한 번은 이 launcher 도입 전에 기존 환경으로 실행한 진입 확인이며, clean inventory/loader 주입 방어의 증거로 사용하지 않는다. 최초 PowerShell launcher 호출은 실행 정책에 의해 Node 시작 전에 거절됐고, process-only `-ExecutionPolicy Bypass`로 재시도했다. 전역 실행 정책 변경은 없다.

## lock root와 설치 package의 일치

`package-lock.json`은 **lockfileVersion 3**, root를 제외한 package 위치 **876개**다. 876개 모두 public registry `resolved`와 `integrity`를 갖고 있으며 link 선언·다른 provenance URL·integrity 누락은 0개다. root의 dependencies **13**, devDependencies **10**, optionalDependencies **0**, peerDependencies **0** 선언이 `package.json`과 정확히 일치한다.

| root 종류 | 공개 package | 선언 → 설치 버전 |
| --- | --- | --- |
| runtime | @expo/vector-icons | ^15.1.1 → 15.1.1 |
| runtime | expo | ~57.0.23 → 57.0.23 |
| runtime | expo-asset | ~57.0.17 → 57.0.17 |
| runtime | expo-audio | ~57.0.5 → 57.0.5 |
| runtime | expo-file-system | ~57.0.7 → 57.0.7 |
| runtime | expo-font | ~57.0.4 → 57.0.4 |
| runtime | expo-sqlite | ~57.0.3 → 57.0.3 |
| runtime | expo-status-bar | ~57.0.1 → 57.0.1 |
| runtime | firebase-admin | 14.5.0 → 14.5.0 |
| runtime | google-auth-library | 11.1.0 → 11.1.0 |
| runtime | react | 19.2.3 → 19.2.3 |
| runtime | react-native | 0.86.3 → 0.86.3 |
| runtime | react-native-safe-area-context | ~5.7.0 → 5.7.0 |
| dev | @types/better-sqlite3 | ^9.6.0 → 9.6.0 |
| dev | @types/dotenv | ^6.1.1 → 6.1.1 |
| dev | @types/jest | ^29.5.14 → 29.5.14 |
| dev | @types/react | ~19.2.2 → 19.2.18 |
| dev | better-sqlite3 | ^13.0.3 → 13.0.3 |
| dev | dotenv | ^18.0.1 → 18.0.1 |
| dev | jest | ~29.7.0 → 29.7.0 |
| dev | ts-jest | ^29.4.12 → 29.4.12 |
| dev | ts-node | ^10.9.2 → 10.9.2 |
| dev | typescript | ~6.0.3 → 6.0.3 |

정적 node_modules 위치 그래프에서 876개 모두 root direct/dev/optional/peer 경로로 도달한다. dependencies edge **1,890/1,890**, optional edge **23/23**, root dev edge **10/10**에 lock 위치가 있다. peer edge **166개** 중 **136개**는 위치가 있고 **30개**는 모두 해당 package의 `peerDependenciesMeta.optional=true`다. 이것은 위치·선언 감사이며 전체 semver solver나 ESM 조건별 runtime closure 증명은 아니다. Node의 상위 `node_modules` 탐색 규칙 때문에 원본 아래 clone의 cwd만 바꾸어서는 fallback을 막을 수 없다. [Node CommonJS 공식 탐색 규칙](https://nodejs.org/api/modules.html#loading-from-node_modules-folders)

설치된 package 구조 디렉터리와 lock 소유 manifest는 각각 **865개**, extraneous package 디렉터리는 **0개**다. 865개의 버전과 dependencies/optionalDependencies/peerDependencies map은 lock과 일치한다. 설치되지 않은 11개는 모두 현재 Windows x64 설치 대상과 다른 선택 package다: `fsevents`(darwin), lightningcss의 android-arm64, darwin-arm64/x64, freebsd-x64, linux-arm/arm64-gnu/arm64-musl/x64-gnu/x64-musl, win32-arm64-msvc. 이를 누락된 필수 package로 오인하지 않는다.

첫 mechanical folder-name 비교의 차이 3개는 후속 alias 대조로 설명됐다. `@isaacs/cliui`가 `string-width-cjs → npm:string-width@^4.2.0`, `strip-ansi-cjs → npm:strip-ansi@^6.0.1`, `wrap-ansi-cjs → npm:wrap-ansi@^7.0.0`을 명시하며 lock `name`, 설치 manifest의 실제 name/version/dependency map이 일치한다. 설명되지 않은 manifest 차이는 **0개**다. 첫 raw 관찰을 삭제하지 않고 `public-source-and-aliases.json`에 정정을 별도 기록했다. npm alias는 설치 폴더명과 registry package명이 다를 수 있다. [npm package-spec 공식 문서](https://docs.npmjs.com/cli/v11/using-npm/package-spec/#aliases)

lock flags는 dev **239**, optional **110**, devOptional **8**, peer **0**, hasInstallScript **3**, OS 제한 **12**, CPU 제한 **11**이다. 일부 flags는 겹치므로 합산 package 수가 아니다. 읽은 설치 manifest 중 lifecycle script 선언은 **2개**다. 이는 과거 실행 여부를 입증하지 않는다. installed exports 선언 **232개**, imports **0개**, react-native field **3개**, codegenConfig **2개**를 확인했다.

`integrity`는 해당 위치에 풀린 원본 artifact에 대한 SRI이며, 현재 설치 파일별 SHA256이나 설치 후 변경·생성물의 안전성을 보증하지 않는다. `.package-lock.json` 같은 npm 설치 기록도 파일별 provenance의 대체물로 사용하지 않았다. [npm package-lock 공식 문서](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/#packages)

## 제한 metadata와 복제 불가 이유

| 관찰 | 이번 결과 | 판정·한계 |
| --- | --- | --- |
| 처리 entry | 33,733 | 허용 범위 순회 약 5.17초; 상한 내 완료 |
| 일반 파일 / 크기 | 28,708 / 485,199,354 bytes | 제외 경계가 있어 **하한**; 복사 manifest/정확한 복제량 아님 |
| 실디렉터리 | 4,994 | 제외 경계 하위 제외 |
| symlink/junction로 식별된 링크 / hardlinked 일반 파일 | 0 / 0 | 허용 관찰 범위만 해당; 미지의 Windows reparse/동시 교체를 OS 차원에서 봉쇄한 증거 아님 |
| read-only POSIX mode / 빈 파일 | 0 / 29 | ACL·effective access·소유자·Windows 실행 비트 재현은 NOT_VERIFIED |
| 상대 경로 >180 / >240 | 3 / 0 entries | 폴더와 파일을 포함한 entry 수 |
| 새 32hex 후보 prefix를 더한 절대 경로 >240 | **603 entries** | 현재 고정 후보 위치의 복사 정책과 충돌; Win32 extended-path/native 도구 지원 증명 없음 |
| native `.node` | 9 files | 제외 경계 밖 metadata 개수; binary 내용·ABI·호스트 호환성 미검증 |
| `build` 이름 디렉터리 / `.bin` 일반 shim | 156 / 156 | 허용 관찰 범위. 배포 JS·설치 shim·로컬 생성물 전체를 동일 취급하지 않음 |
| node_modules root 신원/mtime | 전후 동일 | 전체 파일의 전후 content hash 보존 증명 아님 |

제외한 경계는 **potential_sensitive_boundary 8**, **mutable_cache_boundary 9**, **mutable_native_build_boundary 13**, **local_native_install_build_boundary 1**이다. 이러한 이름 경계의 원문과 내용은 수집하지 않았으며 추가 추적·정리·삭제도 하지 않았다. TASK-013의 하한 29,633파일/490,270,220 bytes와 이번 수치가 다른 것은 정책 범위가 다르기 때문이다. 이번 필터는 로그·음성/DB·key 계열 등 잠재 민감 경계를 더 좁게 제외하므로 차이를 설치 변화나 파일 소실로 주장하지 않는다.

`build`는 일괄 허용·일괄 삭제할 수 없다. 예를 들어 `expo-modules-autolinking@57.0.13`의 main/exports는 `build/index.js`이며 그 파일은 공개 autolinking 배포 JS다. `expo@57.0.23`은 files에 `build`를 포함하고 types는 `build/Expo.d.ts`다. 반면 RN/Expo 포함 Gradle plugin의 build, Android module의 build/.cxx, 도구 cache는 mutable native 경계다. `better-sqlite3@13.0.3`의 files는 lib/deps/prebuilds 등을 선언하지만 로컬 native install build 경계는 승인하지 않았다. package의 `files` 문자열은 현재 전체 설치 파일 목록/각 파일의 공식 tarball 일치 증명이 아니다.

따라서 안전한 file whitelist와 전체 file별 SHA256 provenance는 **없다**. 이 상태에서 50,000파일/1GiB 상한 충족이나 3GiB 가용 공간을 충족했다고 주장하지 않는다. 용량 확보·cache 삭제도 하지 않았다. 이번 차단은 디스크 부족이라는 관찰이 아니라 신뢰 경계·정확한 입력량·긴 경로·native provenance 미입증에 근거한다.

## RN/Expo의 실제 공개 entry와 native 경계

아래 경로는 모두 저장소 상대 **공개 배포 코드**이며 실행한 경로가 아니다. entry/exports에 의한 Node 해석과 Gradle include-build는 다른 계약이다.

| package | 공개 entry / native 경로 | 관찰 |
| --- | --- | --- |
| react-native 0.86.3 | `node_modules/react-native/index.js`, `package.json` | main/default entry와 package.json export. types/strict API 조건·차단 subpath도 있어 단순 파일 존재만으로 모든 exports를 보증 못함 |
| expo 57.0.23 | `node_modules/expo/src/Expo.ts`, `bin/autolinking` | TypeScript entry; 실제 로드/변환 미실행 |
| @react-native/gradle-plugin 0.86.3 | `node_modules/@react-native/gradle-plugin/package.json`의 부모, `settings.gradle.kts` | main/exports가 없는 Gradle 포함 build package. bare `require.resolve('@react-native/gradle-plugin')` 성공을 정상 조건으로 삼지 않음 |
| expo-modules-autolinking 57.0.13 | `node_modules/expo-modules-autolinking/build/index.js`, `bin/expo-modules-autolinking.js`, `android/expo-gradle-plugin` | main/exports의 shipped build JS와 별도의 Kotlin included build |
| expo-modules-core 57.0.18 | `node_modules/expo-modules-core/src/index.ts`, types `build/index.d.ts` | ESM/조건별 실제 실행 미검증 |
| react-native-safe-area-context 5.7.0 | `lib/commonjs/index.js`, `lib/module/index.js`, react-native `src/index.tsx` | codegenConfig가 `src/specs`; CMake가 library `android/build/generated/source/codegen/jni`를 고정 참조 |

`android/settings.gradle:5,13,39`는 RN/Expo package.json을 기준으로 plugin을 resolve/include한다. `ReactSettingsExtension.kt:25–28,56–68`은 settings root의 `build/generated/autolinking` 생성과 CLI 실행을 수행한다. `ReactPlugin.kt:149,257–264`는 codegen과 root autolinking 파일을 연결한다. `ReactExtension.kt:39,59,138`의 기본 RN/codegen dir 및 node executable 설정도 별도 통제가 필요하다.

Expo `ExpoAutolinkingSettingsExtension.kt:55,67`은 별도 Node `require.resolve`를 실행하며 `SettingsManager.kt:52–61`은 `resolve` CLI 결과를 사용한다. `AutolinkingCommandBuilder.kt:14`는 `require('expo/bin/autolinking')`를 구성한다. 배포 JS `build/autolinking/findModules.js:40–48` 및 `build/reactNativeConfig/reactNativeConfig.js:124–134`는 명시 searchPaths/nativeModulesDir, recursive dependency scan, RN config를 합친다. 따라서 일부 Node entry만 검사해 dynamic autolinking의 native module/sourceDir 전체가 내부라고 선언할 수 없다. `ExpoAutolinkingPlugin.kt:53–61,99–104`의 추가 Node 호출·inline-module 출력 역시 별도다.

이 자료로 Node guard를 Gradle/Kotlin/Java ClassLoader/CMake/SDK·JDK/OS writer 격리로 확대하지 않는다. **GRADLE_CACHE_ISOLATION=NOT_VERIFIED / SDK_ISOLATION=NOT_VERIFIED / DEBUG_NATIVE_IN_CLONE=NOT_EXECUTED**다.

## 최소 재개 조건

1. 민감 경계를 읽거나 기존 설치본을 정리하지 않고도 검증 가능한 승인된 공개 artifact provenance와 package별 정확한 file whitelist가 필요하다. 현재 manifest hash만으로 승인하지 않는다. network/install 금지 때문에 이번 작업에서 tarball 재취득·npm ci를 수행하지 않는다.
2. shipped JS/type/native source와 로컬 postinstall/native/cache 생성물의 정확한 구분, 각 허용 파일 SHA256·크기·mode·nlink1·실신원·ACL/소유자·전후 불변 조건을 확정해야 한다. 9개 native addon의 host/ABI 조건과 11개 platform optional 제외도 명시해야 한다.
3. 현재 후보 prefix에서 240자 초과 603 entries를 해결하는 승인된 경로/도구 계약 및 전체 파일 수·bytes·가용 공간을 새로 검증해야 한다. 기존 후보 재사용이나 보호 영역 정리는 해결책이 아니다.
4. 새 구현 commit의 단일 신규 source candidate와 source-only provenance를 확인한 후에만 별도 dependency stage를 검토한다. 승인된 file manifest 외 0파일, O_EXCL 값 쓰기·독립 file identity·nlink1·source 전후 metadata·hash 대조와 실패 보존이 필요하다. 기존 `SOURCE_COPY_COMPLETE_ONLY`의 의미와 서명 차단은 바꾸지 않는다.
5. 설령 Node 복제·metadata resolution이 성공해도 actual Gradle/native는 별도 지시와 검증된 SDK/JDK/cache·모든 writer fence가 필요하다. 이번 inventory만으로 그 단계는 재개하지 않는다.

## 로컬 원시 증거

새 evidence root는 `artifacts/task-014-inventory-01`이다. 스크립트/launch/stdout/stderr/completion은 `artifacts/task-014-validation-01`의 `inventory-metadata-001`, `inventory-packages-001`, `inventory-static-001`, `inventory-final-001`에 있다. 마지막 요약은 보존한 앞 단계 JSON으로 버전·dependency map·alias 일치를 다시 계산했다. 파일 내용 hash가 기록된 것은 public manifest 865개와 명시 public code 20개뿐이며 전체 dependency 파일 hash/copy가 아니다.

| evidence | SHA256 |
| --- | --- |
| metadata-summary.json | `662c95feb8cc85e1c3ef75fee06db03569976f73d3dcaa57cca6762f54dcc7bb` |
| package-summary.json | `9398eeca30f5957dc520fc6e5433b7083522e320f7793ded1dc13d99d9068c9a` |
| package-manifests.json | `a1dd48f984ff1e32dd4e3e33115c4fe1c83245a5ada8cb9e3749f672a9699fee` |
| public-source-and-aliases.json | `2e575be65cbda98a5a82be61172972ed895ad19751667653e3746d53c5e20c15` |
| public-source-snippets.json | `0535c1da74825723e49bd448697599db55a85d2868c08f17c9a90b5846f72371` |
| inventory-final.json | `50c53051ede11c79a46c67d59675e307be6a7d629e07dbe96ea84d0dce572b31` |

보호 경계 내용 읽기 0, 외부 Gradle cache 접근 0, SDK/JDK 접근 0, 기존 후보 접근 0, dependency 복제 0, 실제 native/서명 실행 0이다. 설치본 전체가 안전하거나 변경 불가능하다는 주장 없이 감사 결과를 REVIEW 자료로 제출한다.
