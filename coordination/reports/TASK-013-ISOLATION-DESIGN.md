# TASK-013 — 일회용 Android 후보 작업공간의 격리 설계와 한계

**선택한 방향은 새 후보 root의 원자 예약과 검증된 Git source의 물리 값 복제다. 전체 dependency/cache와 실제 native 실행의 독립성은 입증되지 않아 `BLOCKED_DEPENDENCY_ISOLATION` / `BLOCKED_NATIVE_ISOLATION`을 유지한다.** 기존 Play wrapper의 Build/VerifyConfig 차단은 그대로이며 `SIGNED_AAB=false`, `PLAY_UPLOAD=false`, `PRODUCTION_GO=false`다. 아래 경로는 저장소 상대 경로·후보 내부 상대 경로 또는 설명용 자리표시자다. 외부 키/설정의 실제 위치는 수집하지 않았다.

## 대안과 선택 근거

| 대안 | 평가 | 이번 선택 |
| --- | --- | --- |
| A. Git source + node_modules + offline Gradle 의존성을 독립 실파일로 만드는 일회용 후보 | 상대 고정 경로가 모두 복제본 안으로 들어갈 수 있는 방식이다. 각 입력의 출처·물리 독립성·비밀 제외·용량과 모든 실행 도구의 쓰기 경계가 추가로 필요하다. | **원자 예약·source 복제 단계만 구현/시험**. 검증되지 않은 dependency/cache 전체 복제를 준비 완료로 취급하지 않는다. |
| B. 이미 명시적으로 승인된 별도 볼륨/컨테이너/OS sandbox | 원본을 읽기 전용으로 연결하고 출력·네트워크·실행 도구를 제한할 수 있다면 더 강한 보증이 가능하다. | 이번 작업에서 승인된 실행 환경을 확인하거나 새 환경을 설치/활성화하지 않았다. 사용 가능하다고 가정하지 않는다. |
| 원본 repo의 buildDirectory/CMake staging 일부만 변경 | RN settings의 선행 고정 출력과 library codegen consumer, 포함 plugin/공유 cache가 남는다. | 채택하지 않는다. TASK-012의 차단 근거를 유지한다. |
| worktree/junction/symlink/hardlink/공유 node_modules, 완성 AAB만 다른 위치로 복사 | 생성물·캐시 쓰기가 원본에 전달되거나 중간 산출물 충돌을 그대로 둔다. | 금지. 내부로만 향하는 링크도 기본 거부하며 일괄 복제하지 않는다. |

TASK-007/008의 성공은 당시 기존 dependency/cache를 이용한 devLocal/x86_64/debug QA 범위다. 그 init script는 원본 autolinking cache를 읽어 새 buildDirectory로 복사하고 기존 사용자 toolchain/home 값을 일부 전달한다. 이를 새로운 완전 독립 작업공간이나 Play/ARM64/서명 검증으로 재사용하지 않는다. TASK-009의 Play 관찰, TASK-011의 서버 writer drain도 Android 파일시스템 격리 증거가 아니다.

## 실제 수행한 dependency 사전 감사

기존 `node_modules`에 대해 **파일 내용·파일 해시를 읽지 않는 제한된 metadata 검사**를 수행했다. `lstat`으로 링크를 식별하고 링크를 따라가지 않았으며, 알려진 cache/generated/sensitive 경계 16곳은 하위 탐색에서 제외했다. 검사 상한은 200,000 entries/20초였고 약 3.7초에 허용 범위의 순회를 마쳤다.

| 관찰 | 값과 해석 |
| --- | --- |
| 관찰 entry / 일반 파일 | 34,878 / 29,633 |
| 일반 파일 크기 합 | 490,270,220 bytes. 제외 영역이 있으므로 **전체 복제량의 하한**이며 정제된 dependency manifest가 아니다. |
| 관찰된 symlink / hardlinked 일반 파일 / 읽기 전용 mode 파일 | 0 / 0 / 0. 제외 영역·Windows ACL·copy-on-write 독립성까지 증명하지 않는다. |
| 상대 경로 길이 | 180자 초과47개, 240자 초과0개. 긴 후보 prefix·CMake/Ninja의 최종 생성 경로 성공을 보증하지 않는다. |
| 제외 경계 | mutable tool cache7, 포함 plugin build3, Android build5, potentially sensitive filename1. 이름/원문/내용을 결과에 공개하지 않는다. |
| 해당 volume 여유 공간 | 관찰 시 31,461,691,392 bytes. 용량 예약이 아니며 지속되는 값도 아니다. **디스크 부족이나 링크가 복제를 불가능하게 했다고 주장하지 않는다.** |
| 원본 root | node_modules root의 inode/mtime이 검사 전후 동일했다. 전체 원본 파일의 content hash 불변을 측정한 것과 구별한다. |

이 검사는 공개 설치 패키지의 소스와 generated distribution을 이름·metadata만으로 완전히 구별하지 못한다. 예를 들어 `build`라는 이름은 배포된 JS일 수도 있고 로컬 Gradle 산출물일 수도 있다. 따라서 전체 폴더를 그대로 복사하거나 일부 `build`를 임의 삭제한 뒤 안전한 입력 집합이라고 선언할 수 없다. 외부 Gradle cache·SDK/JDK·환경 credential 파일은 탐색하지 않았고, offline 의존성 전체 closure·허용 파일 해시/경로 목록·공유 도구의 쓰기 경계가 없다. 이 증거 부재 때문에 실제 dependency 준비와 native 실행을 중단한다.

원본 요약은 `artifacts/task-013-audit-oQFeiH/dependency-metadata-summary.json`, SHA256 `7157ef1dffb9395f783342b1d18f737ecbb5a92555707c41d7965ec6d47548fd`다. 실제 파일 내용의 해시가 아니라 정제한 metadata 요약과 이름 목록/metadata map의 digest다. [ISOLATION-EVIDENCE](TASK-013-ISOLATION-EVIDENCE.json)에 이 감사와 새 합성 fixture 증거를 분리해 기록한다.

## 경로별 설계와 아직 없는 실행 증거

여기서 `candidate/workspace`는 새 root 안의 물리 source 복제본을 뜻한다. 아래의 native 목적지는 **정적 경로 분석**이며 실제 Gradle 설정/출력 trace가 아니다.

| 쓰기·입력 범주 | 복제본에서 필요한 경계 | 근거 및 미검증 항목 |
| --- | --- | --- |
| source와 dependency | Git 객체로 확정된 허용 source만 값 복제. 미추적/ignored/비밀/DB·녹음/기존 출력/.git 제외. node_modules도 별도 검증된 실파일 필요. | 원본을 가리키는 link나 공유 설치본은 사용할 수 없다. installed tree metadata 검사만으로 dependency 준비 완료가 되지 않는다. |
| RN settings autolinking | `candidate/workspace/android/build/generated/autolinking/**` | RN `ReactSettingsExtension.kt` 25–28,56–68,185–188은 settings root 아래에 JSON/lockfile hash를 직접 기록한다. 프로젝트 출력 override보다 먼저 실행된다. 물리 source/dependency 복제라면 경로를 복제본으로 둘 수 있으나 실제 생성은 미실행. |
| RN app/library codegen | 각 복제된 프로젝트의 `build/generated/source/codegen/**` | RN `ReactPlugin.kt` 147–149 및 257–264. producer와 root autolinking input이 모두 같은 복제 트리를 사용해야 한다. |
| safe-area CMake/Ninja | 복제된 `node_modules/react-native-safe-area-context/android/build/generated/source/codegen/jni`, app/library별 `.cxx`와 intermediates | CMakeLists.txt 7–10은 library Android dir 아래 `build`를 고정 참조한다. 새 buildDirectory만 바꿔 consumer가 원본 generated 파일을 읽게 해서는 안 된다. 실제 CMake 작업 미실행. |
| 포함 Gradle plugin/AGP/Kotlin | 복제된 RN/Expo 포함 build의 build/.gradle/.kotlin, 후보 내부 project cache | `android/settings.gradle`는 require.resolve로 RN/Expo plugin을 찾는다. Expo plugin의 package list/inline module 출력도 buildDirectory를 쓴다. 로컬 RN version catalog의 AGP8.12.0/Kotlin2.1.20 선언을 읽었으며 외부 cache의 AGP 바이너리/실제 파일 쓰기는 검사하지 않았다. |
| Gradle user home/daemon/wrapper/dependency cache | 후보 내부 독립 `GRADLE_USER_HOME`와 검증된 offline cache | 기존 사용자 home/cache를 읽거나 복제하지 않았다. 빈 home만 지정하면 offline dependency 준비를 대신하지 못한다. Gradle/init/properties/remote build-cache 설정을 자동 상속하지 않아야 한다. |
| Metro/Hermes/Expo/tmp/log | 후보 내부 TEMP/TMP/TMPDIR·HOME/USERPROFILE·도구별 cache 및 새 로그 | Metro 기본은 `os.tmpdir()/metro-cache`다. dotenv/telemetry OFF·offline은 파일 쓰기 금지가 아니며, 단순 cwd 설정만으로 temp/user config/plugin 쓰기를 봉쇄하지 못한다. |
| Android SDK/JDK/OS | 허용된 read-only toolchain과 입증된 모든 writable root | 새 설치·다운로드·외부 인증/기기 조작 없음. SDK/AGP/JDK가 실제로 쓰는 shared metadata·daemon/temp/IDE 영역을 trace하지 않았으므로 read-only라고 단정하지 않는다. |
| Firebase resource | `candidate/workspace/android/.../build/.../generated/res/veroryFirebaseClient` | 기존 generator는 repository/android 내부·build component·suffix를 검사한다. 물리 source clone은 이 계약을 그대로 유지할 수 있다. 실제 Firebase 입력 없이 auth OFF debug 리소스만 후속 조건부 검증 가능하며 이번 native 실행은 없음. |
| manifest/AAB/identity | 복제본 Android intermediates/outputs와 후보 내부 신규 증거 파일 | 이 위치에 파일이 생겼다는 증거가 없다. actual AAB/서명/manifest/ARM64 검증은 NOT_EXECUTED다. |

추가 핵심은 **Node의 상위 디렉터리 module 탐색**이다. 후보가 원본 repo 아래에 있기 때문에 clone의 node_modules가 비거나 불완전하면 `require.resolve`가 상위 원본 node_modules를 선택할 수 있다. cwd를 clone으로 바꾸는 것으로는 탈출을 막지 못한다. 합성 작은 parent/clone으로 resolver 반례를 시험하며 실제 원본 의존성을 실행하는 시험은 하지 않는다. 향후 launcher는 module/plugin/Gradle include의 실제 resolved 경로 전체를 승인된 clone에 묶고, unknown import나 기존 Android output 참조가 있으면 실행 전에 거부해야 한다. 현재 도구에는 이러한 native launcher가 없으므로 이를 증명했다고 주장하지 않는다.

## 원자 예약·source 준비의 보증 범위

TASK-012 Preflight 성공은 root를 만들거나 예약하지 않는다. TASK-013 준비 도구는 `.local-beta/play-candidates` 컨테이너가 이미 존재하는 정규 실디렉터리일 때만 진행하며 공유 ancestor를 만들지 않는다. 이 컨테이너 준비와 **새 root 자체의 원자 mkdir 성공**을 구별한다. 같은 root를 요청한 두 프로세스는 하나만 생성에 성공해야 하며, 실패자는 root나 공유 ancestor·소유권/marker를 변경하지 않는다. 이후 lease와 실제 root/경로 신원 확인·배타 파일 생성·source hash 검사로 일반 충돌과 stale 재사용을 거부한다. incomplete root를 자동 지우거나 재개하는 기능을 두지 않는다.

Git source 복제는 선택한 SHA의 객체 bytes/hash/mode를 근거로 하며 원본 작업트리 파일을 통째로 복사하거나 Git checkout/filter를 실행하지 않는다. 허용 파일 목록과 제외 범위, 소스 수/바이트/file-map digest, 성공·중단 marker의 정확한 의미는 새 도구 및 [RESULT](TASK-013-RESULT.md)를 따른다. **source 복제 완료와 전체 build workspace PREPARED는 별개**다. dependency가 차단돼 있으면 native 실행용 완료 표식이나 빌드 허가가 나오지 않아야 한다.

준비 도구 상한은 4,096파일·파일당8MiB·총 source64MiB이며 관찰 시 최소512MiB 여유 공간을 추가로 요구한다. 파일을 순차적으로 `O_EXCL` 배타 생성하고 fd에 bytes를 기록하므로 hardlink/reflink/copy-on-write 공유 복제를 사용하지 않는다. 파일마다 blob SHA1·SHA256·신원과 크기를 재검사하고, 정확한 Git mode를 manifest에 기록한다. Windows에서는 POSIX 실행 비트의 물리 재현을 보증하지 않으며 그 제한을 결과에 표시한다. 실제 준비는 한 후보로 한정하고 native build는0회다. 이 제한은 대용량 node_modules/Gradle cache 복제의 승인이나 여유 공간 예약이 아니다.

`evidence/source-complete.json`의 `SOURCE_COPY_COMPLETE_ONLY`는 허용 목록의 값 복제가 끝났다는 표식이다. 녹음/오디오 같은 금지 입력을 의도적으로 제외하므로 runnable asset closure의 완성도 아니다. 표식 뒤 재검사에서 실패하면 이를 지우거나 성공으로 숨기지 않고 `COMPLETE_AT_MARKER_ONLY` / `CREATED_REVALIDATION_FAILED`로 구별한다. `workspacePrepared=false`, 전체 `completeMarker=false`, `buildAllowed=false`는 항상 유지한다.

중간 kill/복제 실패/공간 부족·권한 오류/출력 alias는 partial root를 보존한 채 실패한다. 완료 이전의 후보는 유효 산출물이나 재사용 가능한 lease가 아니다. manifest hash와 marker는 이 로컬 코드/검증자를 신뢰하는 무결성 기록이며 외부 서명된 증거나 다른 공격자를 막는 OS 권한 경계가 아니다. 같은 OS 사용자 권한의 동시 악성 directory 교체·임의 원본 쓰기를 완전히 차단했다고 주장하지 않는다.

준비 도구 자체도 신뢰된 부모에서 허용한 최소 환경으로 Node를 시작해야 한다. 스크립트 내부의 환경변수 거부는 Node 시작 전에 적용되는 loader/compile-cache 주입을 되돌리지 못한다. 상속된 임의 `NODE_OPTIONS`/`NODE_PATH`/Node cache 환경을 가진 직접 CLI를 OS 격리 진입점으로 취급하지 않는다. 이번 실제 실행 증거의 정제된 자식 환경과, 미래 Gradle/SDK를 봉쇄할 별도 launcher는 구분한다.

## 다음 최소 조건과 실행 금지 유지

1. 미변경 dependency/Gradle cache의 승인된 정확한 파일 whitelist·hash·실파일 복제 방법과 용량 상한, SDK/JDK의 입증된 read-only 경계 또는 승인된 OS sandbox가 필요하다. 현재 metadata 하한을 그 증거로 대신하지 않는다.
2. module/plugin/native/cache/tmp의 실제 resolved 경로를 clone에 고정하고 original read/write 탈출과 unknown writer를 거부하는 실행 경계를 검증해야 한다. 그 뒤에만 한 후보·한 번의 무인증 devLocal resources/APK 실행을 검토한다. Play release·서명 실행과 동등하지 않다.
3. 기존 `buildAndroidPlayBundle.ps1` Build/VerifyConfig 차단은 유지한다. `--build`/force/approved 같은 우회 옵션, 실제 Firebase/DPAPI/키 입력, 기존 cache 정리·대용량 임의 복제, 기존 AVD/개인 기기 설치는 없다.
4. Play 결제 계정 경고·법률 고지/유료 삭제·실제 계정/구매/RTDN/AI·ARM64·운영 독립 backup/전역 writer fence·동일 키 복원/watermark·목표 Linux는 별도 P0이며 이 source 준비 작업으로 해소되지 않는다.

이번 증거 수준은 **source 준비의 로컬 파일 보존/경로 증거**이며 실제 native routing trace 또는 sandbox-proof가 아니다. 실행하지 않은 native/서명 단계는 NOT_EXECUTED로 남긴다.
