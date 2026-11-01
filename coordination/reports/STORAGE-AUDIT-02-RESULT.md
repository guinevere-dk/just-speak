# STORAGE-AUDIT-02 / REVIEW

2026-11-01 KST. 사용자 승인: 이전 STORAGE-AUDIT **조사 결과 수용**. 파일 삭제·이동·압축·AVD 실행/재생성·다운로드·빌드·Git 커밋/푸시는 **미승인/미실행**이다. TASK-026은 재개하지 않았다. 이 보고서는 정밀 조사 및 정책 예외 **제안**이며 기존 C등급 보존 정책을 변경하지 않는다.

## 판단

AVD 전체 삭제는 제안하지 않는다. 영구 디스크·키·설정과 외부 검증 증거를 보존하면서, **실행용 RAM backing 파일 5개**를 우선 정책 예외 후보로 제시한다. 마지막 실행 인자는 모두 `-no-snapshot`이다. 각 `snapshots/default_boot`에는 `ram.img`만 있고 성공한 snapshot을 입증하는 `snapshot.pb`는 발견되지 않았다. 따라서 이 파일들을 유효한 저장 snapshot 5개라고 단정하지 않는다. 반대로 파일명만 보고 무조건 안전하게 삭제 가능하다고도 하지 않는다.

- P1 RAM 파일: **13,422,100,480bytes / 12.500GiB**, 현재 Win32 저장량도 동일. C등급 AVD 보존 정책의 명시적 예외와 프로세스/handle 안전 확인 후에만 정리 검토 가능.
- P2 cache base/overlay 5쌍: 논리 **347,015,680bytes**, Win32 저장량 **27,855,360bytes / 26.565MiB**. sparse 차이 때문에 0.323GiB 확보로 보고하면 안 된다. P1보다 이득이 작고 snapshot/overlay 관계 추가 검토가 필요해 후순위다.
- P3 두 Gradle transform 디렉터리: **4,744,747,979bytes / 4.419GiB**. modules/wrapper·로그·산출물은 보존하고 변환물만 B등급 승인 후보로 분리한다. 기존 작업의 cache 보존 조건 해소 및 재변환 비용 수용이 필요하다.
- 현재 승인된 삭제량/확보량: **0bytes**. 세 제안을 모두 별도 승인·검증하는 가정의 비중첩 합계는 논리 **18,513,864,139bytes / 17.242GiB**, Win32 저장량 **18,194,703,819bytes / 16.945GiB**다. 실제 확보 보장값이 아니다.

## 실측 방법과 범위

실측 2026-11-01 **19:36:22~19:36:53 KST**. [고정 범위 조사 스크립트](../../scripts/storageAudit02.py), metadata/전체 AVD 파일 목록·Gradle 분해 (`STORAGE-AUDIT-02-METADATA.json`, 로컬 전용·Git 제외), 정확한 후보 manifest (`STORAGE-AUDIT-02-CANDIDATES.json`, 로컬 전용·Git 제외).

AVD 122파일과 Gradle 63,444파일을 metadata로 조사했다. 오류0, reparse 건너뜀0. 조사 root와 모든 상위 경로의 reparse를 검사했다. AVD 파일의 hardlink 수는 모두1이며 Gradle도 hardlink 파일0이다. 디스크·RAM·암호화 키·고객 DB/음원 내용은 읽거나 mount하지 않았다. 전체 내용 해시/중복 바이트 검증도 하지 않았다. 설정/공개 실행 인자·선택 보고서/로그만 읽었다.

논리 크기는 파일 length, 저장량은 Windows `GetCompressedFileSizeW`다. 이 API는 sparse/압축 파일의 실제 저장량을 제공한다. 디렉터리 metadata·비압축 파일의 클러스터 slack·OS 활동까지 포함한 볼륨 여유와는 구분한다. [Microsoft API 설명](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getcompressedfilesizew).

5개 AVD 합계는 논리 **22,560,310,817bytes / 21.011GiB**, API 저장량 **22,241,150,497bytes / 20.714GiB**다. 이전 조사와 논리 크기가 모두 같다. 전체 프로젝트 43.136GiB는 이전 조사 기준이며 이번에 전수 재측정하지 않았다.

프로세스 이름 조회에서는 emulator/qemu/java/gradle/ninja/cmake가 관찰되지 않았다. CIM 프로세스 상세 조회는 이 환경에서 거부됐다. 이것으로 open handle 부재나 미사용을 확정하지 않으며 삭제 직전에 다시 확인해야 한다. 남은 lock/pid를 오래됐다는 이유로 지우지 않는다.

## AVD별 사용·보존·재현 판단

| 대상 경로 별칭 | 용량 (논리 / API 저장량 bytes) | 사용 TASK | 재생성 가능 | 증거 의존성 | 정리 가능량 |
|---|---:|---|---|---|---|
| <WORKSPACE>\.local-beta\ui-audit\avd\JustSpeakUiQa.avd | 5,060,703,318 / 4,996,871,254 | P5-MVP-07 UI responsive foundation, emulator-5584 | 새 기기·레이아웃 재실행은 조건부. 현재 DB/녹음·설치/설정까지 동일 복원은 미입증 | 외부 PNG/XML/로그와 로컬 DB 사본 존재. 완전한 내부 상태 export는 미입증 | 전체0; P1 RAM 2,684,420,096bytes 조건부 |
| <WORKSPACE>\.local-beta\ux07b\avd\JustSpeak07B.avd | 4,947,325,811 / 4,883,493,747 | P5-MVP-07B, P5-MVP-09A 후속 평가, emulator-5586 | 새 환경 재실행은 조건부. 녹음·연습·MOCK 응답·시간/ID를 포함한 같은 상태는 미입증 | 3제출/선택대본1/읽기1·말하기1/Document 파일5의 감사. 09A 문서도 native 녹음이 emulator에 남았다고 명시 | 전체0; P1 RAM 2,684,420,096bytes 조건부 |
| <WORKSPACE>\.local-beta\rc-audit\avd\JustSpeakRcFresh.avd | 4,452,136,140 / 4,388,304,076 | P5-MVP-06C private-beta RC audit, emulator-5582 | 같은 APK의 첫 설치/고지 시나리오 재실행은 조건부. 정확한 종료 상태 복원은 미입증 | 외부 APK/첫 실행 UI·로그 존재. 4초 silent capture는 고지 경계 확인용이며 학습노트/AI 결과는 만들지 않았다고 기록 | 전체0; P1 RAM 2,684,420,096bytes 조건부 |
| <WORKSPACE>\artifacts\task-008-visual-9d97f826\fresh.avd | 4,076,614,806 / 4,012,782,742 | TASK-008 합성 계정 UI QA, Task008Isolated/emulator-5576 | 고정 소스+Metro+dev APK+예시 버튼으로 유사 상태는 조건부 재실행. 원래 DB/음원 UUID·해시까지 같은 상태는 미입증 | SQLite2개+합성 음원2개의 재시작 보존 검증. 외부 synthetic DB5개는 있으나 음원/ExpoSQLiteStorage의 완전 export는 확인 못함 | 전체0; P1 RAM 2,684,420,096bytes 조건부 |
| <WORKSPACE>\artifacts\task-007-visual-311ee69f6a8b42a9a138cdfd98e2d571\fresh.avd | 4,023,530,742 / 3,959,698,678 | TASK-007 비인증 정책 화면 QA, Task007Isolated/emulator-5574 | 고정 소스+Metro+dev APK+절차로 화면 재실행은 조건부. 원래 기기 상태의 동일성은 미입증 | 외부 캡처85개·XML85개와 해시. 자료/로그인 예시 버튼을 누르지 않았지만 신규 QA 데이터 보존을 종료 기록에 명시 | 전체0; P1 RAM 2,684,420,096bytes 조건부 |

근거: [P5-07](../../docs/P5_UI_RESPONSIVE_FOUNDATION.md), [P5-07B](../../docs/P5_UX_LEARNING_NAVIGATION_REALIGN.md), [P5-09A](../../docs/P5_CLOSED_BETA_EVALUATION_PIPELINE_09A.md), [P5-06C](../../docs/P5_PRIVATE_BETA_RC_AUDIT.md), [TASK-007 QA](TASK-007-NATIVE-QA.md), [TASK-008 QA](TASK-008-VISUAL-QA.md).

**현재/향후 필요:** scripts/tests/src 검색에서는 이 5개 이름/경로를 자동 테스트 입력으로 고정한 참조가 발견되지 않았다. CURRENT TASK-026도 이 AVD를 요구하지 않는다. 이는 향후 QA에 불필요하다는 증명이 아니다. 신규 인증/실결제/ARM64 QA는 이 구형 비인증/합성 x86_64 상태로 대체할 수 없다. 반면 데이터 보존 회귀나 과거 화면 문제 재현에는 기존 영구 상태가 유용하고 일부는 유일한 사본일 수 있으므로 **5개 모두 영구 디스크/키/설정 세트는 보존**한다. 특히 07B/008은 내부 DB·음원 의존성이 명확해 우선 보호한다.

## 내부 구성: 결과물과 가상 기기 상태의 구분

| 구성 | 5개 합계 또는 개별 크기 | 역할 / 판단 |
|---|---:|---|
| snapshots\default_boot\ram.img | 각2,684,420,096, 합13,422,100,480bytes | RAM backing/부팅 실행 파일. 모든 마지막 실행이 -no-snapshot, snapshot.pb 없음. 보고서가 RAM 바이트를 검증 입력으로 참조한 근거 없음. 아래 정책 예외 후보 |
| userdata-qemu.img.qcow2 | ui 2,272,395,264 / 07B 2,159,017,984 / RC 1,663,827,968 / 008 1,288,372,224 / 007 1,235,156,992bytes | 앱·설정·DB/녹음이 포함될 수 있는 영구 overlay. 보존 |
| userdata-qemu.img | 각6,356,992bytes | 영구 data 체인의 base. overlay만 남기고 삭제하면 안 됨 |
| encryptionkey.img / encryptionkey.img.qcow2 | base 각18,874,368 + overlay 약6.95~7.08MB | data 해독/부팅 연관 체인. 파일 내용 미열람, 전부 보존 |
| cache.img / cache.img.qcow2 | 각69,206,016 / 197,120bytes (API 합5,571,072bytes/기기) | 다운로드/시스템 cache partition의 base+overlay. 두 파일을 한 쌍으로만 검토. 현재 정책에서는 보존 |
| config.ini/hardware-qemu.ini/initrd/modem metadata | 원시 inventory 참조 | 기기/부팅 재현 입력. 용량 이득이 작으므로 보존 |
| lock/pid/tmpAdbCmds | 0~수백bytes | 미사용/종료 근거가 불충분. 이번 후보에서 제외 |
| AVD 외부 PNG/XML/APK/로그/해시/DB 사본/번들 | 후보 제외 | 이미 관찰된 테스트 결과와 입력/기록. C등급으로 계속 보존 |

Android 문서상 userdata는 앱·설정의 영구 영역이고 cache는 임시 partition이다. `-no-snapshot`은 자동 snapshot load/save를 막는다. 여기서는 영구 userdata와 RAM backing을 구분하며, cold boot가 과거 메모리 상태를 복원한다고 주장하지 않는다. [Android Emulator 파일·옵션 설명](https://developer.android.com/studio/run/emulator-commandline).

외부 증거 경로 metadata 확인: TASK-007 manifest의 PNG/XML/JSON/log/APK/bundle 경로90개, TASK-008 489개 모두 존재한다. 내용 재해시/픽셀 재검수는 하지 않았다. AVD 밖 PNG는 ui66/07B84/RC7/00785/008452개다. 전체 PNG가 최종 PASS 캡처인 것은 아니며 manifest의 기존 판정을 따른다. 외부 캡처가 남는다는 사실은 DB/음원까지 복구할 수 있다는 의미가 아니다. 07B 폴더에는 sqlite/음원 일부가 있으나 감사의 모든 파일에 대한 완전한 대체본 매핑은 입증하지 않았다.

## 정확한 개별 후보 — 승인 전 실행 금지

모든 목록은 후보 JSON (`STORAGE-AUDIT-02-CANDIDATES.json`, 로컬 전용·Git 제외)에 절대 경로·파일/디렉터리 구분·논리/API bytes·조건을 기록했다. wildcard/glob은 승인 단위가 아니다. P1/P2는 **현행 정책과 충돌하는 예외 제안**이다.

### P1 — RAM 파일 5개만, 합12.500GiB

| 정확한 경로 별칭 | 논리/API bytes | 조건 |
|---|---:|---|
| <WORKSPACE>\.local-beta\ui-audit\avd\JustSpeakUiQa.avd\snapshots\default_boot\ram.img | 2,684,420,096 | P1 정책 예외 승인 |
| <WORKSPACE>\.local-beta\ux07b\avd\JustSpeak07B.avd\snapshots\default_boot\ram.img | 2,684,420,096 | 동일 |
| <WORKSPACE>\.local-beta\rc-audit\avd\JustSpeakRcFresh.avd\snapshots\default_boot\ram.img | 2,684,420,096 | 동일 |
| <WORKSPACE>\artifacts\task-008-visual-9d97f826\fresh.avd\snapshots\default_boot\ram.img | 2,684,420,096 | 동일 |
| <WORKSPACE>\artifacts\task-007-visual-311ee69f6a8b42a9a138cdfd98e2d571\fresh.avd\snapshots\default_boot\ram.img | 2,684,420,096 | 동일 |

근거는 -no-snapshot 실행 기록·saved snapshot metadata 부재·외부 검증 결과의 별도 보존·영구 data/키 체인을 제외한다는 것이다. RAM의 정확한 내용은 재생성 불가능하며, 이것을 남길 필요가 없는 종료 실행 데이터로 인정할지는 사용자 결정이다. 삭제 후 다음 실행에는 같은 도구/동일 승인 기기/동일 -no-snapshot 계약의 cold boot가 필요하고 RAM 파일이 다시 커질 수 있다. 이번에는 boot/삭제 후 무결성 검증을 하지 않았으므로 **검증된 무위험 정리라고 표현하지 않는다**. 미래 저장량 억제 설정은 별도 실험/승인 대상이다.

### P2 — cache partition 쌍, 합26.565MiB API 저장량

| 정확한 경로 별칭 | 논리 bytes | API 저장량 bytes |
|---|---:|---:|
| <WORKSPACE>\.local-beta\ui-audit\avd\JustSpeakUiQa.avd\cache.img | 69,206,016 | 5,373,952 |
| <WORKSPACE>\.local-beta\ui-audit\avd\JustSpeakUiQa.avd\cache.img.qcow2 | 197,120 | 197,120 |
| <WORKSPACE>\.local-beta\ux07b\avd\JustSpeak07B.avd\cache.img | 69,206,016 | 5,373,952 |
| <WORKSPACE>\.local-beta\ux07b\avd\JustSpeak07B.avd\cache.img.qcow2 | 197,120 | 197,120 |
| <WORKSPACE>\.local-beta\rc-audit\avd\JustSpeakRcFresh.avd\cache.img | 69,206,016 | 5,373,952 |
| <WORKSPACE>\.local-beta\rc-audit\avd\JustSpeakRcFresh.avd\cache.img.qcow2 | 197,120 | 197,120 |
| <WORKSPACE>\artifacts\task-008-visual-9d97f826\fresh.avd\cache.img | 69,206,016 | 5,373,952 |
| <WORKSPACE>\artifacts\task-008-visual-9d97f826\fresh.avd\cache.img.qcow2 | 197,120 | 197,120 |
| <WORKSPACE>\artifacts\task-007-visual-311ee69f6a8b42a9a138cdfd98e2d571\fresh.avd\cache.img | 69,206,016 | 5,373,952 |
| <WORKSPACE>\artifacts\task-007-visual-311ee69f6a8b42a9a138cdfd98e2d571\fresh.avd\cache.img.qcow2 | 197,120 | 197,120 |

cache 내용 자체의 동일 복원은 보장하지 못한다. cold boot에서 cache partition을 새로 만들 수 있다는 일반 동작만 확인했다. 소규모 이득과 base/overlay 관계를 고려해 P1과 별도 승인 단위로 두며 **당장 우선 정리할 필요는 낮다**.

### P3 — Gradle 변환 결과만

| 정확한 경로 별칭 | 논리/API bytes | 사용 TASK | 재생성 가능 | 증거 의존성 | 조건부 정리량 |
|---|---:|---|---|---|---:|
| <OPBUILD>\myopic-297568d6\gradle-home\caches\9.3.1\transforms | 2,372,373,735 | TASK-017 | 고정 공개 source/modules/wrapper/도구가 충분하면 로컬 재변환. 실제 offline 재빌드는 미검증 | APK·raw log는 경로 밖. 기존 cache 보존 조건은 별도 해소 필요 | 2.209GiB |
| <OPBUILD>\myopic-e091cb37\gradle-home\caches\9.3.1\transforms | 2,372,374,244 | TASK-018 | 동일 | 동일; TASK-018 AAB/로그/키는 계속 보존 | 2.209GiB |

Gradle root 전체, daemon 로그, modules-2, wrapper/dists, APK/AAB/원시 로그/키는 후보가 아니다. 변환물만 없어져도 종전 빌드 환경의 완전한 현물 상태는 바뀐다. 사용자 승인과 기존 보존 범위 해소 없이는 실행하지 않는다.

## Gradle 3.3GiB의 원인과 중복 축소

| 하위 영역 | TASK-017 bytes | TASK-018 bytes | 판단 |
|---|---:|---:|---|
| caches\9.3.1\transforms | 2,372,373,735 | 2,372,374,244 | 주된 원인. AAR 추출·native prefab·instrumentation 등 변환물 |
| caches\9.3.1\generated-gradle-jars | 190,909,139 | 190,909,139 | Gradle 생성 JAR. 이번 P3 후보에서는 제외 |
| caches\modules-2 | 806,103,054 | 806,102,976 | 취득한 공개 의존성 및 metadata, 유지 |
| wrapper\dists | 151,910,525 | 151,910,525 | Gradle9.3.1 실행 배포본, 유지 |
| daemon 전체 | 6,896,386 | 2,627,645 | 실행/진단 로그 포함, 유지 |
| 전체 gradle-home | 3,552,356,913 | 3,547,902,151 | 합7,100,259,064bytes |

modules의 `react-android-0.86.3-debug.aar` 한 개가 각279,001,319bytes다. transform에는 arm64-v8a/x86_64/x86/armeabi-v7a의 libreactnative.so가 각각222,423,496/216,867,232/212,798,516/211,808,312bytes로 풀려 있다. **ARM64 패키징만 했어도 AAR 변환 단계에서 여러 ABI가 추출돼 캐시가 커질 수 있다는 해석**이다. 실제 package ABI를 새로 검사한 결과가 아니며 소스의 ABI 제약을 바꾸지 않는다.

두 root의 상대 경로+크기 일치는 30,706파일, 한 사본 기준3,527,772,520bytes(3.285GiB)다. 내용 해시를 대조하지 않아 **동일 파일/확정 절감량으로 인정하지 않는다**. 따로 생성한 transforms는 경로·환경에 민감하고 journal/lock/daemon은 공유하면 안 된다.

장래 개선 우선순위는 다음과 같다.

1. **기존 작업공간 재사용**: source/lock/입력/환경 검증과 증거 보존 분리 후 같은 승인 공간의 재사용 여부를 평가. 이미 완성된 TASK-017/018을 다른 TASK로 덮어쓰는 허가는 아니다.
2. **공개 의존성 read-only cache**: Gradle 공식 문서는 modules cache의 호환 버전 재사용, lock/gc.properties 제외 및 별도 read-only seed를 설명한다. 후보를 만든다면 immutable 공개 입력만 핀하고 TASK별 writable home·transform/daemon을 분리한다. 현재 modules의 files-2.1은 각803,973,784bytes(약0.749GiB)로 중복 축소를 우선 검토할 수 있지만 seed 자체 공간도 필요하다. 현물 root를 직접 공용 writable cache로 삼지 않는다. [Gradle dependency cache 설명](https://docs.gradle.org/current/userguide/dependency_caching.html).
3. **wrapper 배포본 재사용**: 동일 버전/배포 hash/출처/불변 접근을 검토하면 새 root마다 약151.9MB 추출본 반복을 줄일 여지가 있다. 현재 격리 계약과 경로/실행 승인 변경이 먼저다.
4. **transform 중복 억제**: 공용 writable home/하드링크/정션으로 즉시 합치지 않는다. P3처럼 미사용 transform의 종료 시 보존 필요성을 평가하거나 새로 승인받은 빌드 캐시 설계를 검토한다. 4.419GiB 전체를 공유 가능량으로 계산하지 않는다.

위 공식 문서는 current 버전 설명이며 이 PC의 Gradle9.3.1에서 read-only 공유 동작을 실행 검증한 것은 아니다. 버전별 문서 조회는 실패해 현재 문서의 일반 설계 근거로 한정했다. TASK-026은 기존 root/cache 재사용을 허용하지 않고 지정 leaf/manifest/무다운로드 조건이 있으므로 위 개선을 소급 적용할 수 없다.

## 재현에 필요한 입력·다운로드·시간 비용

AVD 설정은 모두 Android36/google_apis/x86_64, data6G, RAM2G다. 마지막 실행 로그6개(ui/07B2개/RC/007/008)는 Emulator36.6.11.0/build15507667을 기록한다. 현재 승인된 SDK 경로 `<ANDROID_SDK>`의 emulator source.properties도36.6.11/build15507667, system image는 API36 extension17 revision7이다. emulator.exe/system.img/vendor.img/kernel-ranchu/ramdisk.img의 존재를 metadata로 확인했다. emulator 바이너리와 image 내용 hash까지 과거와 같은지는 미입증이다.

SDK root에는 독립 userdata.img가 없고 data 디렉터리와 encryptionkey.img가 있다. 이것만으로 이미지가 고장났거나 새 기기를 못 만든다고 단정하지 않는다. **새 AVD 생성/부팅을 실행하지 않아 offline 생성 완결성도 미검증**이다. 각 기존 AVD의 userdata base/overlay/키를 보존하는 편이 안전하다. sandbox LOCALAPPDATA는 실제 SDK 위치와 달라 자동 경로 추정을 사용하지 않고 android/local.properties의 명시 경로로 확인했다.

| 작업 | 다운로드/빌드 비용 및 제한 |
|---|---|
| P1 RAM backing 재생성 | 기존 기기의 승인된 cold boot에서 다시 할당될 성격. 신규 APK 빌드나 외부 취득이 반드시 필요하다는 근거 없음. 부팅 시간·정확한 생성 동작은 이번 미측정. 실행 메모리의 동일 바이트 복원은 불가 |
| P2 cache 재생성 | 같은 emulator의 cache partition 초기화 비용. 기존 cache 내용 동일 복원은 불가. 네트워크 자료를 다시 받는 행위는 별도 승인 필요 |
| 새 전체 AVD | 같은 SDK/image/설정이 있어도 설치 상태·DB·음원·시간·랜덤 ID·고지 이력까지 자동 재현되지 않음. export/복구 시험 또는 시나리오 재실행 승인이 필요. 지금 다운로드 필요량/시간을 확정할 수 없음 |
| TASK-007/008 UI 재실행 | 보존된 dev APK는 Metro JS를 읽는 셸이므로 APK만으로 부족. 고정 source/JS bundle와 node_modules/Metro·차단 네트워크·디스플레이·절차 필요. 기존 APK가 유효하면 재빌드 없이 가능할 여지가 있으나 이번에는 실행하지 않음 |
| P3 transform 재생성 | modules-2·wrapper·source/JDK/NDK/SDK가 충분하면 외부 다운로드 없이 로컬 CPU/디스크로 재변환 가능. 현재 graph의 offline 완결성 미검증. 새 빌드 승인이 필요하고 일시적으로 다시 약4.419GiB가 쌓일 수 있음 |
| Gradle cache 전체 손실 | 현재 각 files-2.1 약804MB, wrapper 추출본약152MB는 취득/보존 대상의 규모. 실제 다운로드 전송량과 같지 않음. 다운로드/재빌드 시간·과금은 측정하지 않았으며0으로 가정하지 않음 |

기존 TASK-017 최종 assemble8m23s는 과거 실행값이며 재생성 시간 견적이 아니다. 새 도구/다운로드/빌드 비용을 이번 작업으로 승인하지 않는다.

## 필요한 정책 변경안 — 아직 적용하지 않음

- **P-AVD-01 제안:** C등급 AVD 전체 보존의 예외로, 명시된 종료 QA AVD의 `-no-snapshot` 실행용 RAM backing만 B등급 수동 승인 대상으로 전환. 영구 userdata/키/config와 공식 증거는 계속 C. 다음 실행에서 RAM이 재생성될 수 있음을 승인 조건에 명시. A등급 자동 삭제로 소급 전환하지 않는다.
- **P-AVD-02 제안:** 별도 승인 시 cache partition base/overlay 한 쌍을 B등급으로 검토. 기존 데이터 체인/기기 snapshot 일관성 판단을 먼저 하고 P1에 자동 포함시키지 않는다.
- **P-GRADLE-01 제안:** TASK가 cache 전체를 보존하도록 한 기존 범위에서 변환물만 분리할 수 있는 종료 검토 규칙. APK/AAB·입력 provenance·raw log·필요한 offline 모듈/wrapper를 보호한 뒤 지정 transforms를 B 승인 대상으로 평가. 이번에는 삭제하지 않는다.
- **장래 생성 정책 제안:** 공식 증거/DB·음원 export와 실행 기기의 수명주기를 생성 때부터 분리하고, 실측·hash·복구 시험을 마친 명시적인 종료 후에만 ephemeral VM/RAM 수명주기를 정한다. -no-snapshot만으로 RAM 파일 누적을 막는다고 가정하지 않는다. read-only 공개 seed/재사용 구조는 새로운 격리·소유/ACL·provenance 계약과 별도 검토가 필요하다.

어느 항목도 STORAGE_POLICY/AGENTS의 현행 삭제 금지를 해제하지 않는다. 이전 보고서 승인은 실제 정리 승인이 아니므로 일일 자동 작업에도 삭제 허가는 생기지 않는다.

## 실제 디스크 확보량 확인 절차 — 후속 승인이 있을 때

1. 승인 manifest의 정확한 path/size/mtime·등급/예외·보호 입력을 다시 확인하고 links/reparse/hardlink·프로세스/handle·미완료 실행이 없음을 검증한다. cache root 전체나 AVD 전체로 범위를 확대하지 않는다.
2. 대상별 API 저장량과 파일 수를 직전 기록하고 C: 볼륨 여유를 별도 기록한다. 이번 스크립트처럼 sparse/할당 차이를 측정한다. 삭제 전후 필요한 보호 입력만 선택 hash/metadata로 대조한다.
3. 승인이 허용한 LiteralPath만 처리한 뒤 대상의 부재/실패·삭제된 API bytes를 기록하고 볼륨 여유 증가를 비교한다. 삭제 요청 성공 뒤 열린 handle이 남으면 실제 해제는 늦어질 수 있어 이를 구분한다.
4. 다른 앱/OS 쓰기와 디렉터리/클러스터 오버헤드가 있으므로 볼륨 변화 전부를 정리 효과라고 단정하지 않는다. TRIM/압축/VM compact 같은 추가 작업은 승인에 포함되지 않는다.

첫 기준43.136GiB에서 세 후보의 논리 크기를 단순 차감하면27,803,400,137bytes/25.894GiB다. 전체 재측정과 실제 삭제를 하지 않았으므로 현 시점 사용량/실확보량의 관측값으로 제시하지 않는다. **이번 실제 확보량은0bytes**다.

## 로컬 정책·보고서의 Git 상태 및 종료

HEAD **b745b959f0fe51d174671b3647c0c392c3f00461**, branch codex/isolated-learning-transfer. 이전 STORAGE-AUDIT의 AGENTS.md/docs/WORKSPACE.md는 tracked 파일의 로컬 수정이며 미커밋이다. docs/STORAGE_POLICY.md, scripts/storageAudit.cjs, 첫 metadata/RESULT는 **untracked**다. 이번 script/metadata/candidates/RESULT도 새 untracked 파일이다. staged 파일0. **커밋/푸시0회**, 원격 반영/동기화 완료를 주장하지 않는다. 기존 CURRENT 및 앱/빌드/정책 파일을 이번 분석에서 수정하지 않았다.

검증: workspace:check 통과, 실제 고정범위 조사 오류0·reparse0, 이전 측정과7개 root 논리 크기 일치, 후보 목록의 비중첩/집계/AVD122파일 size·mtime 유지 확인, Python 구문/문서 diff 확인. 검증 기록 (`STORAGE-AUDIT-02-VERIFICATION.json`, 로컬 전용·Git 제외)을 함께 보존한다. AVD/Gradle/앱 테스트는 실행하지 않았다. P1/P2 정책 예외 및 P3 개별 정리 승인 여부의 사용자 결정을 기다리며 **STORAGE-AUDIT-02 / REVIEW에서 중단**한다.

## 공개 통합 주석 — 2026-11-01

이 문서의 실행·Git 상태는 각 조사 시점의 역사적 기록이다. 최초 감사와 정밀 조사는 삭제0건이며, 이후 별도 승인된 정리는 STORAGE-CLEANUP-P1-PILOT-RESULT.md의 파일1건뿐이다. 이번 통합에서는 삭제·복원·AVD/빌드를 실행하지 않았다. <WORKSPACE>는 기준 저장소, <OPBUILD>는 기존 격리 빌드 영역이다. 원시 JSON과 pilot 실행 스크립트는 원본 그대로 로컬에 보존하고 개별 Git 제외한다. 공개본의 로컬 증거는 GitHub에서 열 수 없으며 독립 재검증에는 로컬 보존본이 필요하다.
