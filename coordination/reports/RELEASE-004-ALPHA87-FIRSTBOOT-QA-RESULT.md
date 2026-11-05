# RELEASE-004 Alpha87 — 신규 AVD 최초 부팅 QA 결과

2026-11-05 KST · **REVIEW / FIRSTBOOT_NOT_STARTED / ADB_ISOLATION_BLOCKED / APK_ARTIFACT_PREPARED / DEVICE_QA_NOT_RUN**

## 최신 승인 적용과 결과

사용자가 지정한 원격 **`0c18b60d9d3acc14000eca8b0ffeb64c1c4c950f`**를 확인하고 깨끗한 협업 브랜치를 ff-only 동기화했다. [지시서 마지막 한정 승인 절](../tasks/RELEASE-004-ALPHA87-OFFLINE-QA.md), [최초 부팅 승인서](RELEASE-004-ALPHA87-FIRSTBOOT-AUTHORIZATION.md), [APK 검토](RELEASE-004-ALPHA87-APK-PREP-CHATGPT-REVIEW.md)를 읽었다. 승인서에 인용된 이전 협업 SHA와 현재 실행 기준 SHA를 구분했고, 최신 사용자 직접 지시를 적용했다. 지정 모델/추론은 GPT-6 Astra / Ultra이며 ADB 분리와 후속 네트워크 관문을 독립 정적 검토했다.

**이번 단일 중단 사유는 `WINDOWS_ADB_AUTH_HOME_ISOLATION_UNPROVEN`이다.** 새 ADB 서버가 기존 Windows 프로필의 기본 인증키 경로를 사용하지 않도록 분리된다는 근거를 확보하지 못했다. 승인서의 “부팅 전 … ADB server … 분리”와 기존 인증 자료 보호 조건에 따라 **AVD 생성·ADB 서버 시작·최초 부팅 전에 중단**했다.

새 빈 AVD의 첫 부팅 중 기본 Android 시스템 서비스가 외부 통신할 가능성은 **이미 수용된 승인**으로 처리했다. 예전 첫 부팅 전 egress 차단 요건을 다시 부과해 중단한 것이 아니다. 실제 부팅은0/1이므로 그 예외도 아직 사용하지 않았다. 실행하지 않은 부팅·통신 차단·기능 QA를 PASS로 기록하지 않는다.

## ADB 분리 사전검사의 실제 근거

검사는 공개 SDK 파일과 공개 소스에 한정했다. 기존 사용자 프로필의 `.android`·기본 `adbkey` 존재 여부/권한/본문은 **조회하지 않았다**. 기존 AVD 목록·프로필·userdata·snapshot·Flip5·다른 기기에도 접근하지 않았다.

| 확인 항목 | 이번 실측 및 해석 |
|---|---|
| 현재 platform-tools | 설치 metadata `Pkg.UserSrc=false`, **36.0.0** |
| 실제 adb.exe | **6,641,760bytes**, SHA256 **`1e1c2280b90b3f01ad84cd8df4858b1b1995012814f3ca8893bcc3ba3848edec`**. 실행하지 않고 파일 바이트만 정적으로 검사 |
| 포함된 문자열 | `ADB_USB`, `ADB_EMU`, `ADB_MDNS`, `ADB_LOCAL_TRANSPORT_MAX_PORT`, `ADB_VENDOR_KEYS`, `SHGetFolderPathW`, `adbkey` |
| 찾지 못한 문자열 | `ANDROID_USER_HOME`, `ANDROID_SDK_HOME`, `USERPROFILE`, `HOME`, `ADB_AUTH`, `ADB_SKIP_AUTH` — ASCII/UTF-16LE 모두. 문자열 부재만으로 모든 우회 경로의 부재나 동작을 증명하지 않음 |
| 전용 endpoint/serial 후보 | 포트·USB/mDNS/emulator 자동 탐색 분리와 **인증키 저장 위치 분리**는 다른 조건. 기존 키를 읽지 않는다는 확인 없이 서버를 시작하지 않음 |
| 실제 실행 | adb.exe0, adb server0, emulator0, avdmanager0. 설치된36.0.0의 실행 시 파일 접근 경로를 시험한 것이 아님 |

독립 검토한 AOSP 공개 소스에서는 다음 호출 경로가 확인됐다.

1. `adb_server_main()`이 `adb_auth_init()`을 호출한다. [client/main.cpp](https://android.googlesource.com/platform/packages/modules/adb/+/refs/heads/main/client/main.cpp)
2. `adb_auth_init()`은 `load_userkey()`를 먼저 호출하고, `get_user_key_path()`는 `adb_get_android_dir_path()` 아래 기본 `adbkey`를 사용한다. `ADB_VENDOR_KEYS`는 그 이후 **추가**로 읽으므로 기본 키를 대체하는 격리 설정이 아니다. [client/auth.cpp](https://android.googlesource.com/platform/packages/modules/adb/+/refs/heads/main/client/auth.cpp)
3. 검토한 `adb_get_android_dir_path()`는 `adb_get_homedir_path()`를 부르고, Windows 구현은 `SHGetFolderPathW(CSIDL_PROFILE)`로 프로필을 구한다. 해당 함수 경로에서 task용 HOME/Android 환경변수로 기본 인증 디렉터리를 대체하는 분기를 찾지 못했다. [adb_utils.cpp](https://android.googlesource.com/platform/packages/modules/adb/+/refs/heads/main/adb_utils.cpp)

검토한 소스 blob은 각각 `50a60a7bc1d6ddd62bcc1320cc120cc7fb7ae851`, `5b837526498846a9c902685cba083a3d6fc94a98`, `7f65ed88799b61ce2186022d76da947f8c3e3e7a`다. **이 공개 소스가 설치된36.0.0 바이너리와 정확히 동일하다고 입증한 것은 아니다.** 실제 파일의 정적 문자열은 우려를 뒷받침하지만 실행 경로의 증명이 아니다. 따라서 결론은 “현재 지원되는 인증키 경로 분리 미입증”이며, 기존 키가 실제로 읽혔다는 주장이나 격리 불가능 판정이 아니다.

USB/mDNS/emulator 자동 탐색 차단 변수는 기본 키 로드를 건너뛰는 권한이 아니다. 또한 검토한 소스에서 `ADB_LOCAL_TRANSPORT_MAX_PORT`는 스캐너 생성 후 적용되는 경로가 있어 이 값 하나만으로 기존 emulator 비접촉을 보장하지 않는다. [transport_emulator.cpp](https://android.googlesource.com/platform/packages/modules/adb/+/refs/heads/main/client/transport_emulator.cpp) 실제 변수 효과나 포트 분리를 시험하기 위해 기존 프로필을 사용할 수 있는 ADB 서버를 먼저 띄우는 방법은 사용하지 않았다.

## 다른 입력과 후속 관문의 상태

| 항목 | 현재 상태 |
|---|---|
| 공개 Android 이미지 | 기존 API36 google_apis/x86_64 revision7/extension17. 공개 build.prop의 ARM64 번역 선언 재확인; 기존 이미지의 system/vendor/kernel/ramdisk 파일 metadata만 확인 |
| userdata 입력 | 공개 이미지에 별도 userdata.img 없음/data 디렉터리 있음. 기존 AVD userdata로 보완하거나 복사하지 않음. 새 AVD 생성 완결성은 NOT_RUN |
| 신규 AVD identity·디스크·snapshot | **NOT_CREATED**. 이름·디스크·ADB serial을 실제 확보한 것으로 주장하지 않음 |
| 최초 부팅 | **0/1, NOT_STARTED**, 자동 재시도0. 기본 시스템 외부 통신 가능성의 승인과 실제 수행을 구분 |
| 설치 전 egress 검증 | **NOT_REACHED**. IPv4/IPv6/DNS·Wi-Fi/NAT/netsim/host 경로 실제 차단·canary 관측0. 비행기 모드나 플래그만으로 PASS 처리하지 않음 |
| 기존 QA APK | 읽기 전용으로 **36,037,610bytes** 및 SHA256 **`5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`** 재대조, 일치 |
| APK 서명·내용 | [기존 검증](RELEASE-004-ALPHA87-APK-PREP-RESULT.md)의 QA cert `928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80`, v2/v3·87·ARM64/Hermes 확인을 보존. 이번 서명 재검증/재생성0; 실제 설치 전 gate는 미도달 |
| ARM64 실행·Hermes·SQLite·오디오 | **NOT_RUN**. 공개 이미지의 번역 선언은 실기능 성공을 의미하지 않음 |

후속 guest 필터·인터페이스 및 무해한 전용 endpoint 관측 방법은 문서상 검토했지만 실행하지 않았다. 새 AVD가 없으므로 그 설계 검토를 실제 네트워크 증거로 취급하지 않는다. 부팅 후 네트워크 미검증을 이번 사전 중단의 별도 원인으로 중복 집계하지 않았다.

재개에 필요한 좁은 증거는 **설치된 Windows ADB에서 기본 프로필 인증키에 접근하지 않는 지원·검증된 실행 경로**다. 다른 서버 포트나 `ADB_VENDOR_KEYS` 지정만으로 이 조건을 통과시킬 수 없다. 바이너리 변조·API hook·기존 키 이동/ACL 변경·새 OS 계정/관리자 설정·기존 ADB 서버 재활용으로 우회하지 않았다. 이미 받은 빈 AVD 첫 부팅 승인을 다시 요구하지 않으며 새 TASK를 발행하지 않는다.

## 기능 QA 판정과 수행 횟수

| 요청 기능 | 판정 / 수행 |
|---|---|
| Alpha87 설치·첫 실행·권한/UI | NOT_RUN / 설치0·앱 실행0 |
| 질문노트 생성·수정·영구 저장 | NOT_RUN / 0 |
| 실제 녹음·재생·영구 파일 확인 | NOT_RUN / 0, 가짜/무음 fixture 대체0 |
| 앱 강제종료 후 노트·녹음 보존 | NOT_RUN / 0 |
| 읽기 완료10회·미완료 무집계 | NOT_RUN / 0/10 |
| 다시 말하기1회·중복 집계 방지 | NOT_RUN / 0/1 |

신규 AVD 생성/부팅0, ADB/에뮬레이터/AVD manager 호출0, 기존 기기·AVD·기본 인증키 조회0, APK/APKS/QA 키 재생성0, Play 업로드·Render 운영·실구매·유료 AI·Google 로그인·새 AAB·Gradle 실행0이다. 호스트 방화벽·proxy·ACL·관리자 설정 변경0. 기존 사용자 DB·노트·녹음·Firebase·Play key·DPAPI 접근0이다.

## 보존·제출

새 로컬 기록 root `artifacts/release004-alpha87-firstboot-20261105`에 정적 검사 스크립트와 요약 JSON만 생성했다. **2파일 / 5,904bytes**, 신규 AVD 디스크·캐시·payload0. 직전 동일 root 사용량0, C: 여유 관측54,327,578,624bytes. 같은 범위의 사전 볼륨 실측이 없어 실제 여유 변화는 비교하지 않으며 확보량을 주장하지 않는다. 기존 캐시 전수 스캔·새 SDK/image 다운로드·삭제0. 새 증거와 기존 QA APK/APKS/키를 보존한다.

- `static-preflight.json` SHA256: `07dcf3762977a13a83eb4fe1e3c94954d49f7536c00f7070470f1785acaee97e`.
- `static-preflight.py` SHA256: `e8f141d0f55c90df8eea841c4b6f4eefd5a03a88cea21f25fc140e015cdabe45`.

`npm run workspace:check` 통과(기준 앱88·82 계보, 협업 HEAD0c18b60). 이번에는 source 변경0으로 기존 앱/Gradle 테스트를 재실행하지 않았다. 제출 문서2개의 상대 링크24개가 모두 존재하고, 개인 절대경로·비밀키 본문·자격증명 패턴 검사 및 `git diff --check`를 통과했다. 독립 문서 검토에서도 중대한 문제0이었다. push 전 원격 협업 HEAD0c18b60 및 아래 보존 브랜치3개의 SHA 일치를 확인했다. 이 보고서와 CURRENT만 명시적 stage 후 일반 commit/push, 원격 SHA 확인 뒤 REVIEW로 중단한다. 최종 제출 SHA는 Git 이력과 완료 응답에 기록한다.

**유지:** 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`. **최초 부팅0/1, 88 AAB 서명0/1, Gradle 진단0/1, 트랙 B 백업/복원 각0/1 미소진. 트랙 B·TASK-026/028 HOLD / APK_ARTIFACT_PREPARED 유지 / DEVICE_QA_NOT_RUN / AAB_READY=false / PRODUCTION_NO_GO.** Codex 최종 PASS 처리 및 다음 TASK 자동 발행0.
