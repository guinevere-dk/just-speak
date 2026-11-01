# TASK-017 로컬 임시 빌드 절차

원본은 유일한 수정/커밋 기준이며 새 단일 `C:\opbuild\myopic-<고정 source SHA 앞8>`에 공개 Git blob source와 현재 설치된 공개 dependency를 값 복사한다. 후보가 존재하면 중단하고 재사용·삭제하지 않는다. 구체적인 실제 source/root·시간·복사 수·제외·명령 결과는 RESULT/VALIDATION을 기준으로 한다.

준비는 기존 guarded Git read-only inspector와 고정 source SHA·clean 상태를 확인하고 허용 확장자/source 경로만 복사한다. 개인 입력·Git/기존 outputs/cache는 제외하며 유일하게 추적된 dev 합성 음원을 허용한다. 의존성은 일반 파일만 허용하고 link/reparse/hardlink·민감 가능 영역·알려진 mutable native/cache는 제외/차단한다. shipped build JS는 보존한다. 삭제/mirror/move/npm install은 없다.

자식 환경은 allowlist로 새 구성한다. JDK21·설치 SDK만 기존 경로에서 사용하고 GRADLE_USER_HOME,USERPROFILE,ANDROID_USER_HOME,TEMP/TMP/npm/Metro cache와 로그는 후보 안에 둔다. EXPO_OFFLINE/NO_DOTENV/NO_TELEMETRY를 켜고 인증/서명·Node/Java loader 변수를 상속하지 않는다. 새 disposable debug keystore만 후보 내부에서 만들 수 있다.

표준 `android/gradlew.bat :app:assembleDevLocal --no-daemon --no-configuration-cache --max-workers=2 --console=plain -PreactNativeArchitectures=arm64-v8a`를 offline 우선 실행한다. 배포본/공개 dependency가 없으면 지정 Gradle9.3.1 및 선언 repository의 무료 재취득만 후보 cache로 허용한다. SDK 설치·라이선스 수락은 하지 않는다. 성공할 때만 같은 조건에서 `:app:bundleDebug`1회를 시도한다. 정확한 실행 args는 VALIDATION에 남긴다.

사용량10GiB 및 C: 여유8GiB 경계를 관찰하고 초과 시 중단한다. 실패 후보·raw log는 자동 정리하지 않는다. source 설정/서명 검증을 수정해 빌드를 통과시키지 않는다. Build/VerifyConfig·internalPlayRelease·실 키/Firebase/기기/Play·운영 동작은 실행하지 않는다. `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false` 유지.

## 실제 실행 — 2026-11-01

고정 source는 `297568d602abc664cb96af2fdb962c6dd2db79b5`, 단일 새 후보는 `C:\opbuild\myopic-297568d6`다. 초기470 source파일에 누락된 공개 정책 JSON2개를 같은 Git blob으로 추가해 최종472파일이다. 초기 dependency28,943파일에 파일 suffix 필터가 잘못 제외한 공개 expo-sqlite Maven 배포25파일을 보완해 최종28,968파일이다. 앱/의존성 소스와 정책은 수정하지 않았다. 배포 디렉터리를 DB로 오분류한 실수를 기록하며 무검증 추가 복사로 숨기지 않는다.

실행 순서는 assembleDevLocal offline(공개 plugin cache 미존재), online(자동탐색 OFF로 JDK17 미발견), 기존 JDK17/21 경로 명시(공개 signing policy 입력 누락), 해당 Git policy 입력 보완(expo-sqlite 공개 Maven AAR 누락), Maven 배포 입력 보완 후 성공이다. 각 재시도는 입력/환경 오류의 비파괴 보정이며 출력/log를 덮어쓰거나 source를 수정하지 않았다. 마지막 assembleDevLocal은 **8분23초·184 tasks(156실행/28 up-to-date)·exit0**다.

추가 인자는 `-Duser.home=<candidate>/home -Djava.io.tmpdir=<candidate>/temp -Porg.gradle.java.installations.auto-download=false -Porg.gradle.java.installations.auto-detect=false -Porg.gradle.java.installations.paths=<설치 JDK17>,<설치 JDK21> -Pandroid.builder.sdkDownload=false -PveroryDebugKeystoreFile=<candidate>/debug.keystore`였다. Node24.15.0/JDK21 runtime·기존17 toolchain, Gradle9.3.1,SDK36/Build Tools36/NDK27.1 사용. 저장소에 선언된 Maven/Google/Gradle Plugin Portal의 공개 입력만 재취득했고 SDK/JDK 자동 설치는 껐다.

이어 bundleDebug1회는 **39초·exit1·LOCAL_DEV_REQUIRES_ISOLATED_OFFLINE_APK**로 기존 gate가 거절했다. 우회/코드 변경·추가 bundle 재시도 없음. 로그의 exact gate 위치는 local-fast-development.gradle:35다. taskGraph 내 어떤 devLocal task가 섞였는지 전체 목록은 수집하지 않았으므로 특정 dependency edge를 원인으로 단정하지 않는다.

새 disposable debug APK만 aapt badging/apksigner/ZIP inventory로 검증했다. 기기 설치·Metro 실행은 없다. 최종 후보5.05GiB(10GiB 이내), 관찰 여유약34GiB(최소8GiB 이상). 실제 stage/로그·검증 도구 출력은 후보와 로컬 `artifacts/task-017-local-build-01`에 보존하고 source/runtime/비밀과 함께 Git에 넣지 않는다. 세부 명령/시간/hash는 VALIDATION을 따른다.
