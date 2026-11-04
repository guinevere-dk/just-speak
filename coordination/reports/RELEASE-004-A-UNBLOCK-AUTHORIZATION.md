# RELEASE-004-A-UNBLOCK — 사용자 승인: 격리 서명 실행기 실제 안전성 수정

- 승인 시각: 2026-11-05 KST.
- **상태: OWNER_APPROVED_SOURCE_FIX_AND_SYNTHETIC_TEST_ONLY.**
- 사용자 최신 지시: **“해결하자”**. 직전 ChatGPT 권고와 [RELEASE-004-A-FOLLOWUP-MINIMUM-AUTHORIZATION-DRAFT](RELEASE-004-A-FOLLOWUP-MINIMUM-AUTHORIZATION-DRAFT.md)의 **최소 코드 수정·안전한 합성 테스트** 범위에 동의한 것으로 해석한다. 사용자에게 별도 서명/운영 권한까지 주어진 것으로 확대하지 않는다.

## 승인 대상과 입력 고정

- 제품 후보: `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`, `com.justspeak.app / 1.1.9(88)` — **제품 코드·Gradle 정책·패키지/lock·앱 기능·개정 고지 P/E 수정 금지**.
- 서명 실행기 수정 대상: `release/isolated-play-signing-20261104 @ 7c97e82c1f1623a3f141a647ab0c8f903c2b6c55`의 직접 후속 커밋만. 실제 source 수정·합성 테스트를 이 격리 브랜치에서만 실행한다. 협업 브랜치에는 지시/승인/결과 문서만.
- 운영 서버 `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 및 LIVE는 변경하지 않는다.

## 승인한 실제 소스 수정

1. `scripts/playIsolatedPreflight.ps1`의 `Invoke-PlayIsolatedProcess`가 direct child만 Kill하고 손자 Java/process가 남는 결함을 **race-free Windows Job process containment**으로 수정. Windows 기본 API와 작고 검토 가능한 C# interop/helper 파일 1개를 허용. OS 설치·드라이버·서비스·관리자 권한·타사 라이브러리 추가 금지. `KILL_ON_JOB_CLOSE`, 비상속 Job handle, CreateProcess 시 Job assignment가 보장되는 방식(`STARTUPINFOEX`/`PROC_THREAD_ATTRIBUTE_JOB_LIST` + suspended 검증 등)을 사용하고 지원 안 되는 Windows 환경/작업 중 race·중첩 Job 불가 시 **자식 실행 없이 fail-closed**. 이름기반 전체 프로세스 종료·`taskkill`·PID sweep·비격리 fallback 금지.
2. source `scripts/buildAndroidPlayBundle.ps1`는 실제 Job runner 결합에 꼭 필요한 좁은 호출부만 변경. 기존 Alpha87 legacy 기본 호출·출시 서명 검증·업로드 인증서 정책은 보존. 격리 모드 opt-in 외의 기능을 바꾸지 않는다.
3. 고정 `package-lock.json`의 optional `peerDependenciesMeta.optional=true`는 부재 허용, **설치된** optional/필수 패키지는 버전·lock integrity 검증; 필수 Node edges 검사 약화 금지. Hermes 좌표는 React Native0.86.3/Gradle plugin 공식 검증 메타데이터에 맞게 **`com.facebook.hermes:hermes-android:250829098.0.17` 예상**을 고정 소스와 교차 검증. 실제 resolution 전에는 최종 artifact coordinate 확인으로 주장하지 않는다. Node engine/Windows x64 optional 목록, JDK/SDK/NDK/CMake 요구를 고정 입력과 정확히 대조한다.
4. 위 수정의 재현/부정 테스트는 `tests/security/internalPlayBuildWrapper.test.ts`, `tests/security/androidSigning.test.ts`, 해당 helper/fixture를 통해 합성 입력만 사용. 필요한 경우 새 테스트 파일과 C# helper는 최소 범위에서 추가 가능. 정확한 source-diff allowlist/manifest를 소스 변경 파일명으로 갱신하되 광범위 폴더 예외 금지.
5. 이미 공식 해시 검증한 공개 Gradle9.3.1/RN 4,891파일·별도 POM은 **재다운로드·복사 반복 금지**. 기존 승인으로 공개 의존성 중 실증된 missing portions만 공식 공급처의 버전과 강한 checksum/SRI로 검증하고 격리 공간에 추가할 수 있다. 의존성 선택·키와 source에 영향을 미치는 npm lifecycle/Gradle configuration 실행은 이번에 허용하지 않는다. Foojay 체크섬을 공식 공급처에서 검증 못하면 범위 밖 경로 사용 금지.

## 필수 synthetic acceptance / 종료 기준

- 실제 Gradle/Java가 아닌 fake Gradle→fake Java→손자 체인을 사용해 timeout·출력 상한·취소·wrapper/supervisor 강제종료·정상 부모 종료 뒤 남는 손자, Job 배정 실패·중첩 Job·handle 상속/탈출 시도 검증. PS5/PS7 가능하면 둘 다. **가짜 비밀 canary**로 시험하고 종료 후 본인 실험 자손의 유한 종료 및 잔여 비밀 프로세스 0을 식별된 handle 기준으로 확인. 생존 시 FAIL/BLOCKED, 후손 전체 열거/타 프로세스 종료 금지.
- 필요한 외부 native/C# interop 테스트 컴파일은 임시 합성 검증 위치에서만 허용. 실제 Gradle/Android/native 앱 빌드·서명·업로드키/DPAPI/Firebase 본문/해시 접근은 이 승인에 포함되지 않음. 새 C# helper는 source와 합성 테스트 전용, OS 설치/서명키 접근 금지.
- fake Gradle 기동 전 manifest/source/branch/clean, Node/Maven 필수 edge·Gradle checksum·Hermes/optional peer, 파일/출력/환경 경계 누락 시 **key/Firebase 접근0·fake Gradle 호출0**을 검증. 실패를 침묵시키는 검사 삭제·`--offline` 해제·debug/unsigned 다른 variant 사용 금지.
- 실제 환경에서 전체 Node/Maven root, 보호 Firebase binding, 손자 비밀 노출·파일/로그 경계, signer 정책을 입증하지 못하면 **AAB_READY=false** 그대로. 성공한 code/unit 테스트만으로 signed-AAB GO 금지.

## 금지·보고

- 현재 사용자의 AAB 생성 최대1회는 **기존 조건부 승인으로 남아 있으나 이 소스 수정 단계에서는 시도0회 유지**. 실제 Gradle/Java 앱 빌드, 실서명/키 복호화, 실제 Firebase client 파일 읽기·복사, AVD/기기 설치, Play 게시/업로드, Render LIVE 배포, 실구매·유료 AI, 운영 DB·키/백업·복원 금지.
- `TASK-026`/`TASK-028` HOLD 유지. Windows native 0xC0000142 반복·전체 신규 CI 설계·Gradle wrapper/lock/버전 변경·원본 캐시 삭제/ACL 수정/force push 금지.
- 소스 후보 정확한 commit/파일 diff/PS5·PS7 실검사 수·자손 안전성 결과/공개 closure/Firebase 상태/`AAB_READY`와 남은 blocker를 `coordination/reports/RELEASE-004-A-UNBLOCK-RESULT.md`에 제출. CURRENT REVIEW와 원격 SHA 일치 확인 후 중단. 다른 task 자동 발행 금지.

**SOURCE_FIX_GO / SYNTHETIC_TEST_GO / REAL_SIGNING_NO_GO / AAB_ATTEMPT_USED=0/1 / PRODUCTION_NO_GO.**
