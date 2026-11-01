# TASK-017 로컬 임시 빌드 절차

원본은 유일한 수정/커밋 기준이며 새 단일 `C:\opbuild\myopic-<고정 source SHA 앞8>`에 공개 Git blob source와 현재 설치된 공개 dependency를 값 복사한다. 후보가 존재하면 중단하고 재사용·삭제하지 않는다. 구체적인 실제 source/root·시간·복사 수·제외·명령 결과는 RESULT/VALIDATION을 기준으로 한다.

준비는 기존 guarded Git read-only inspector와 고정 source SHA·clean 상태를 확인하고 허용 확장자/source 경로만 복사한다. 개인 입력·Git/기존 outputs/cache는 제외하며 유일하게 추적된 dev 합성 음원을 허용한다. 의존성은 일반 파일만 허용하고 link/reparse/hardlink·민감 가능 영역·알려진 mutable native/cache는 제외/차단한다. shipped build JS는 보존한다. 삭제/mirror/move/npm install은 없다.

자식 환경은 allowlist로 새 구성한다. JDK21·설치 SDK만 기존 경로에서 사용하고 GRADLE_USER_HOME,USERPROFILE,ANDROID_USER_HOME,TEMP/TMP/npm/Metro cache와 로그는 후보 안에 둔다. EXPO_OFFLINE/NO_DOTENV/NO_TELEMETRY를 켜고 인증/서명·Node/Java loader 변수를 상속하지 않는다. 새 disposable debug keystore만 후보 내부에서 만들 수 있다.

표준 `android/gradlew.bat :app:assembleDevLocal --no-daemon --no-configuration-cache --max-workers=2 --console=plain -PreactNativeArchitectures=arm64-v8a`를 offline 우선 실행한다. 배포본/공개 dependency가 없으면 지정 Gradle9.3.1 및 선언 repository의 무료 재취득만 후보 cache로 허용한다. SDK 설치·라이선스 수락은 하지 않는다. 성공할 때만 같은 조건에서 `:app:bundleDebug`1회를 시도한다. 정확한 실행 args는 VALIDATION에 남긴다.

사용량10GiB 및 C: 여유8GiB 경계를 관찰하고 초과 시 중단한다. 실패 후보·raw log는 자동 정리하지 않는다. source 설정/서명 검증을 수정해 빌드를 통과시키지 않는다. Build/VerifyConfig·internalPlayRelease·실 키/Firebase/기기/Play·운영 동작은 실행하지 않는다. `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false` 유지.
