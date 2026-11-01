# TASK-017 결과보고서

**REVIEW — LOCAL_NATIVE_SMOKE_PASS(개발 APK 한정). 실제 Gradle APK 성공, debug AAB는 기존 정책에 막혀 미생성이다.** Codex 최종 TASK PASS나 출시 GO가 아니다.

- 고정 빌드 source / 최초 절차 커밋: **`297568d602abc664cb96af2fdb962c6dd2db79b5`**.
- 시작 READY: `ea8c0c1`, 지시서 `14b768061ba6e0b5bc5abbf8bc06dcad4fbbdca3`.
- 브랜치 codex/isolated-learning-transfer, 2026-11-01(KST).
- 모델 GPT-6.1 Sol. 요청한 High 추론 수준의 별도 실행 식별자는 검증하지 않았다. 하위 에이전트 미사용.

## 실제 산출물

| 항목 | 검증 결과 |
| --- | --- |
| 임시 root | `C:\opbuild\myopic-297568d6` — 새 단일 root, 실패/완성 자료 모두 보존 |
| Gradle | `:app:assembleDevLocal` 성공·exit0, 최종8m23s·184 tasks |
| APK | `android/app/build/outputs/apk/devLocal/app-devLocal.apk` |
| 크기 / SHA256 | **56,415,059 bytes / `c64b55bb24f6d76fbb0a59b0d3ab2a7b6c1622bd15295b3ce575747c6a543044`** |
| 실제 package/version | **com.justspeak.app.dev / 1.1.9.local-dev / 88**, aapt badging 확인 |
| 디버그/ABI | debuggable, **arm64-v8a**, ZIP native .so17개 확인 |
| 서명 | 새 후보 내부 disposable Android Debug 키, apksigner 검증 성공 |
| debug cert SHA256 | `747e288ec244b269195c55cab060e4277588e020218a21bb16e7597605d697bc` — 공개 인증서 fingerprint이며 실제 Play 키와 다름 |
| JS | APK에 index.android.bundle 없음. devLocal은 Metro 개발 variant, Metro/기기 실행은 안 함 |
| flags | 생성 BuildConfig의 auth/AI/billing/transfer false,localFastDev true. 기기 E2E 검증 아님 |
| Debug AAB | `:app:bundleDebug` **1회 실제 실행·exit1**, AAB 없음 |
| 첫 잔여 blocker | **LOCAL_DEV_REQUIRES_ISOLATED_OFFLINE_APK**, local-fast-development.gradle:35 |

bundleDebug의 graph가 기존 devLocal+bundle 금지 gate를 만족해 거절됐다. graph 전체 task 이름/edge를 별도 추적하지 않았으므로 어떤 devLocal task의 연결 때문인지는 **NOT_VERIFIED**다. signing 검증을 수정/우회하거나 devLocal bundle·internalPlayRelease를 시도하지 않았다. AAB의 manifest/ABI/JS/Hermes/서명도 NOT_VERIFIED다. APK 성공을 AAB 성공으로 바꾸지 않는다.

## 입력·환경과 실패 이력

원본은 유일한 수정/커밋 기준으로 유지했다. 새 root에 고정 Git blob source를 선택 복사하고 기존 로컬 공개 dependency를 물리 복사했다. 원본 선택7개 hash/mtime와 clean Git 상태를 복사 전후 및 빌드 후 대조했다. source 최종472파일/6,618,716 bytes,dependency28,968파일/489,671,210 bytes다. 링크/기존 cache·native 생성물·민감 가능 영역을 포함한 전체 원본을 무차별 복사하지 않았다. native prebuilt 사용은 개발 빌드 입력이라는 범위이며 공식 tarball별 서명용 provenance 증명은 아니다.

1. offline 시도는 Gradle9.3.1 배포본 재취득 후 Foojay1.0.0 plugin cache 부족으로 실패했다.
2. 허용된 공개 저장소 재취득으로 진행했지만 자동탐색/설치를 끈 환경에서 JDK17을 못 찾았다. 이미 설치된17/21 경로를 명시했다.
3. 제 초기 source filter가 공개 Android signing-policy JSON2개를 누락했다. **같은 고정 SHA의 정확한 blob2개만 추가**했다. 키/Firebase 입력이나 정책 내용은 수정하지 않았다.
4. 이어 dependency suffix filter가 디렉터리 `expo.modules.sqlite`를 DB로 오분류해 공개 Maven AAR를 누락한 것을 확인했다. 패키지의 publication 선언과 원본 공개 배포를 확인해 **local-maven-repo25파일만 보완**했다. SQLite 사용자 DB가 아니며 원본 installed package 코드/버전은 바꾸지 않았다.
5. 입력 보완 후 같은 source의 assembleDevLocal이 성공했다. 이후 bundleDebug1회 실패에서 정책을 유지하고 중단했다. 모든 실패 raw log와 exit를 보존했다.

설치 Node24.15/JDK21 runtime·17 toolchain,SDK36/Build Tools36/NDK27.1을 사용했다. Node/Gradle은 표준 resolver/wrapper다. `GRADLE_USER_HOME`,USERPROFILE,ANDROID_USER_HOME,TEMP/TMP/npm/Metro cache는 후보 안에 지정하고 환경을 allowlist로 새 구성했다. Node/Java loader·실 서명/Google credential 변수를 상속하지 않았다. SDK/JDK 자동 설치를 끄고 의존성 버전/source/lock도 유지했다.

시작 C: 여유55,778,152,448 bytes, 최종 후보약5.05GiB·관찰 여유약34GiB다. 10GiB 사용/8GiB 여유 경계를 실행 중 감시했고 예산 중단은 없었다. 여유 변화 전체를 이 후보의 쓰기로 단정하지 않는다. SDK나 OS 전체에 대한 write sandbox 증명은 아니다. USERPROFILE 등의 지정만으로 전체 OS 불변을 주장하지 않는다.

## 검증과 인계

원본 workspace:check·`npx --no-install tsc --noEmit` exit0, diff/staged check 통과. 신규 Jest0이며 과거 TASK-016230개나 TASK-014583개를 가산하지 않았다. 원본 앱/서버·billing/가격/개인정보/Android/서명 wrapper 변경0이다. 소스 SHA는 최초 절차 커밋이며 이후 변경도 coordination 보고 문서뿐이다.

[BUILD-PROCEDURE](TASK-017-BUILD-PROCEDURE.md)와 [VALIDATION](TASK-017-VALIDATION.json)에 실제 명령/시각/exit·toolchain·복사/보완 입력·artifact hash·선택 원본 전후·raw log hash를 기록했다. raw 로그/키/APK/캐시는 새 후보 안, 로컬 작업 helper는 Git 제외 artifacts에 보존한다. 기존 AAB/QA/AVD/ee29 후보·개인 음성/DB·실 signing/Firebase/DPAPI에는 접근하지 않았다. 기기 설치·Play/계정/결제/RTDN/AI·서버 동작0이다. SideClock 알림도 조사하지 않았다.

**다음 최소 조치**는 새 작업에서 bundleDebug taskGraph에 어떤 devLocal task가 연결되는지 정적/제한 진단하여 기존 보호 의도와 정상 debug bundle 경로의 충돌을 검토하는 것이다. 이번에는 원본 Gradle 정책 변경 권한이 없어 우회하지 않았다. 사용자는 생성 APK를 보존 경로에서 확인할 수 있지만 설치/운영 승인은 별도다.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false.** 실제 Play internalPlayRelease ARM64 AAB·Firebase/키 사용, 업로드 직전88 확인·실구매/환불/RTDN/AI, 개인정보 고지/미성년/유료 탈퇴/보존, Render 신규 코드·Linux runtime·전체 writer fence/독립 backup/동일 키/외부 구매·삭제 watermark는 별도 조건이다. ChatGPT 검토를 기다리며 TASK-018을 시작하지 않는다.
