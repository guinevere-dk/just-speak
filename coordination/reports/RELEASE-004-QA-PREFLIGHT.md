# RELEASE-004 QA 사전검사

기준일: 2026-11-04 KST. 대상 앱 source: `0e632c59d775e072936044d5dce247ae74fb8cc2`, `com.justspeak.app / 1.1.9(88)`, 개인정보 고지 P/E DRAFT/null.

**상태: QA_NOT_RUN / INSTALL_STOP.** 기존 도구와 새 격리 환경 구성의 후보 입력은 확인했으나, 이번 실행에서 AAB가 생성되지 않았고 새 AVD·오프라인 격리·ARM64 런타임·테스트 인증서 검증도 수행하지 않았다. AAB 사전검사의 별도 차단 사유는 RELEASE-004 최종 결과를 따른다. 이 문서는 그 차단을 우회하는 대체 빌드나 QA 실행을 승인하지 않는다.

## 확인 범위와 결과

기준 저장소의 CURRENT, RELEASE-004 지시서·승인서, AGENTS, PROTOCOL, STORAGE_POLICY 및 기존 TASK-007/TASK-018/저장공간 감사 기록을 읽었다. `npm run workspace:check`는 통과했으며 기준 저장소 branch `codex/isolated-learning-transfer`, 당시 HEAD `94ab4c66bb45538ffe737f8e90b2887550802cf3`, 앱 버전 1.1.9(88)을 보고했다. 고정 앱 source와 협업 문서 HEAD는 다른 역할이다.

| 항목 | 실제 확인 | 해석 및 한계 |
| --- | --- | --- |
| SDK 위치 | 기준 저장소 `android/local.properties`의 명시 SDK 경로를 내부에서 해석 | 환경변수나 sandbox LOCALAPPDATA 추정으로 대체하지 않음. 공개 경로는 `<ANDROID_SDK>` 별칭 |
| Emulator | 실행 파일 존재 1,532,568bytes, source.properties 36.6.11 | 실행·부팅·가속 점검은 하지 않음 |
| Platform tools | adb.exe 존재 6,641,760bytes, revision36.0.0 | adb 프로세스·장치 명령을 실행하지 않음 |
| Command-line tools | avdmanager.bat, sdkmanager.bat 존재, revision20.0 | 신규 생성·SDK 조회 명령·다운로드 없음 |
| APK 검사 도구 | Build Tools36.0.0의 apksigner.bat와 aapt2.exe 존재 | APK 서명·검증을 실행하지 않음 |
| Java | 기존 TASK-018이 지정한 JDK21의 java.exe/keytool.exe 존재 | JVM·keytool 실행 및 키 읽기 없음 |
| API36 이미지 | google_apis/x86_64, revision7, extension17, system/vendor/kernel/ramdisk 파일 존재 | 새 AVD의 부팅 가능성과 현재 파일 전체 무결성을 보증하지 않음 |
| 다른 이미지 | API35 google_apis_playstore/x86_64 revision8, API37.0 google_apis_playstore_ps16k/x86_64 revision6 존재 | 이번 QA의 자동 fallback 대상으로 선택하지 않음 |
| ARM64 번역 | API36 공개 build.prop에 `x86_64,arm64-v8a`, `libndk_translation.so`, `ro.dalvik.vm.isa.arm64=x86_64` 선언 | ARM64 후보를 정적으로 배제할 근거는 없으나 실제 로딩·Hermes·SQLite·녹음 호환성은 미검증. 실기기 ARM64 QA와 같지 않음 |
| 초기 데이터 입력 | API36 이미지의 `data` 디렉터리 존재, 독립 `userdata.img` 부재 | 기존 감사와 일치. 기존 AVD userdata를 복사해 보완하지 않음. 새 생성 완결성은 미검증 |
| bundletool | 문서에 명시된 TASK-018 및 TASK-017 캐시에 1.18.1 jar/pom 존재, jar13,356,668bytes | 기존 TASK-018의 manifest decode 성공은 역사적 증거. 이번에는 jar 내용 재해시·CLI 실행·APK 변환 없음 |
| bundletool 의존성 | TASK-018 캐시의 명시된 직접 의존성 및 주요 전이 모듈 디렉터리 존재 | POM 선언 버전과 캐시 resolved 버전이 일부 다르고 여러 버전이 공존. 디렉터리 존재는 검증된 실행 classpath가 아님 |
| 테스트 인증서 후보 | 기존 TASK-017/018 disposable debug keystore 파일 각2,666bytes 및 저장소 Android debug keystore2,257bytes 존재, 해당 파일 reparse 없음 | 내용·암호·별칭·현재 공개 fingerprint·적합성은 미검증. 기존 upload signer 또는 Play 앱서명 인증서와 동일하다고 주장하지 않음 |
| 새 QA 영역 후보 | `<WORKSPACE>/artifacts/release-004-qa-0e632c59` 미존재, artifacts 디렉터리 reparse 없음 | 실제 생성 없음. 생성 직전 전체 상위 경로·경계·동시 사용 여부 재검증 필요 |
| 저장공간 | 당시 C 볼륨 여유68,769,488,896bytes | 예상 실제 AVD 증가량이나 완료 보장은 아님. 전수 재귀 용량 조사 없음 |

기존 AVD의 userdata/키/DB/녹음은 열지 않았다. SDK system-image의 공개 build.prop/source.properties/advancedFeatures.ini만 읽고 이미지 본문은 읽거나 mount하지 않았다. 도구 확인은 문서에서 확인한 SDK 및 캐시 하위의 고정 범위 metadata에 한정했다.

## 후속 실행이 별도로 가능해졌을 때 필요한 게이트

1. **입력·변환:** 먼저 승인된 AAB 1회 빌드 경로와 결과 검증이 통과해야 한다. 기존 bundletool1.18.1과 정확한 로컬 runtime closure를 검증하고 설치된 aapt2를 명시한다. 새 출력만 사용해 `build-apks --bundle=<VERIFIED_QA_AAB> --output=<NEW_QA_APKS> --mode=universal --aapt2=<SDK_AAPT2> --ks=<VERIFIED_TEST_CERT>`에 필요한 명시적 테스트 인증서 인자를 전달한다. 자동 debug-key 탐색·생성, `--overwrite`, `--connected-device`, upload key 재사용은 하지 않는다. universal APK 사용 가능 여부는 bundle의 모듈 구성을 먼저 확인한다. 생성 APK의 package/version/ABI/Hermes/공개 signer fingerprint를 별도 기록하며 원래 AAB의 upload signer와 구분한다. [Android bundletool 공식 문서](https://developer.android.com/tools/bundletool)
2. **새 AVD만:** 새 task 폴더와 고유 이름에 ANDROID_USER_HOME, ANDROID_EMULATOR_HOME, ANDROID_AVD_HOME, 임시·로그 경로를 분리한다. 기존 AVD를 복제하거나 userdata·스냅샷을 재사용하지 않는다. 기존 TASK-007 방식의 새 API36 환경 구성은 참고 근거이며 이번 실행 성공의 대체가 아니다. [Android 환경변수 공식 문서](https://developer.android.com/tools/variables)
3. **ADB·기기 대상:** 기본 ADB 서버는 USB/mDNS 자동 연결 가능성이 있으므로 단순 `-s`만으로 장치 접촉0을 보증하지 않는다. 별도 localhost 서버 포트, USB 연결 제한 및 mDNS 자동 연결 차단이 실제 지원되는지 확인하고 기존 서버를 종료하지 않는다. 모든 장치 명령은 새 emulator serial을 명시하며 qemu 상태·정확한 새 AVD 이름·빈 package 상태를 설치 전에 검증한다. 기존 Flip5/다른 기기의 목록·로그·설정·앱을 조회하거나 변경하지 않는다. [AOSP ADB 공식 매뉴얼](https://android.googlesource.com/platform/packages/modules/adb/+/refs/heads/main/docs/user/adb.1.md)
4. **외부 통신 차단:** 앱 설치·첫 실행 이전에 새 게스트의 Wi-Fi/data/비행기 모드뿐 아니라 Ethernet·활성/default route·연결 상태까지 확인한다. proxy/DNS를 루프백 차단 주소로 지정한 사실만으로 완전한 네트워크 격리를 주장하지 않는다. Ethernet도 인터넷과 호스트에 접근할 수 있으므로 차단 증거가 없으면 설치 STOP이다. 실제 운영 서버나 유료 API로 시험 요청을 보내 차단을 검증하지 않는다. [Android Emulator networking](https://developer.android.com/studio/run/emulator-networking)
5. **실행 범위:** 최초 설치만 하며 기존 앱 교체 옵션·uninstall·clear·wipe-data를 사용하지 않는다. UI/권한/실제 녹음 저장·재생/강제종료 및 새 AVD 재시작 후 보존/노트 DB/10회 읽기·다시 말하기를 합성 시험 내용으로 검증한다. 인증 없는 오프라인 환경에서 로그인·계정전환·서버백업을 검증했다고 주장하지 않는다. 합성 로컬 백업·복원이 실제 UI에서 가능한 경우만 시험한다. 실패 시 재빌드·키 변경·새 SDK 다운로드·다른 기기 경로로 확대하지 않는다.

## 실행 횟수와 보존

이 사전검사에서 **AAB 빌드·서명0 / APK 변환·서명0 / 새 인증서 생성0 / AVD 생성·부팅0 / adb 호출0 / 기기 설치0 / 녹음0 / 키·DPAPI·Firebase 내용 읽기0 / SDK·도구 다운로드0 / 기존 자료 삭제0**.

현재 SDK 입력과 도구가 존재한다는 사실만 확인했다. **격리 환경 안전성 및 ARM64 앱 런타임 검증 전 상태**이며 기기 QA PASS가 아니다. 읽기 전용 사전검사로 새 AVD/캐시가 생성되지 않았고 기존 보존 자료는 정리하지 않았다. 새 보고서 외의 생성물은 없다.

**NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**
