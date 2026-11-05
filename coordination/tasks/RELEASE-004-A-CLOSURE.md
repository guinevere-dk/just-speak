# RELEASE-004-A-CLOSURE — 마지막 공개 빌드 입력을 완성하고 서명 가능성을 판정

**상태: READY / PUBLIC_INPUTS_ONLY / NO_GRADLE_EXECUTION / NO_PROTECTED_READ.** 작성일 2026-11-05 KST. GPT-6 Astra / Ultra. [선행 검토](../reports/RELEASE-004-A-UNBLOCK-CHATGPT-REVIEW.md)에서 `CODE_PATCH_PASS`, 실제 `AAB_READY=false`.

## 입력 source·승인 경계

- 앱88 **`release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`**, `com.justspeak.app`/1.1.9(88)/고지 P-E null(DRAFT). **변경 금지**.
- 격리 서명 runner **`release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad`**, Job 안전 수정/optional peer/Hermes 수정 통과, **수정 금지**. 현재 runner SHA를 입력 및 최종 manifest에 바인딩할 것.
- 앞선 사용자 [공개 입력 준비 승인](../reports/RELEASE-004-A-PUBLIC-DEPS-AUTHORIZATION.md) 및 [RELEASE-004-A-UNBLOCK 승인](../reports/RELEASE-004-A-UNBLOCK-AUTHORIZATION.md) 범위 안의 **기존 검증 공개 cache·정식 HTTPS artifact 정적 취득/검증/격리 복사만 허용**. 캐시/SHA/source·서명 정책·secret 접근/수정 없음.
- 공개 staging 증거: 최초3,911파일/308,572,701 bytes, 다음 RN980파일/4,623,420 bytes, 공식 검증 BOM POM1개, 별도 검증된 `@react-native/gradle-plugin@0.86.3` archive 1개. 기존 파일의 증거를 읽고 안전한 일부 digest 재검사만; **전체 재다운로드·복사/원본 캐시 재귀 해시 반복 금지**.

## 실제 작업 — 문서 조사만 반복하지 말 것

1. `AGENTS.md`/PROTOCOL/STORAGE_POLICY/CURRENT와 아래 결과를 확인하고 ff-only clean. 아래 브랜치의 원격 SHA가 달라졌거나 기존 원본 변경이 있으면 즉시 STOP. 기존 앱88, runner, 서버 후보를 변경하지 않는다.
2. **Node:** 앱 `package-lock.json`의 각 876 location과 모든 필수 edge/alias/semver 범위, 현재 선택된 Windows x64 optional OS/CPU artifact를 기준으로 runnable single-root `node_modules`에 부족한 공개 package만 lock `resolved`와 SHA512 SRI로 검증해 **격리 물리 파일**로 준비. lifecycle scripts, 임의 npm install, package 버전 drift, 기존 공유 node_modules 쓰기/링크 금지. `peerDependenciesMeta.optional=true`로 누락 가능하면 미설치를 허용하지만 설치된 항목의 패키지/해시는 확인. 누락 필수 package 또는 검증 불가면 해당 node와 STOP 원인 기록.
3. **Gradle:** 공식 SHA256으로 검증된 9.3.1 ZIP/추출본을 활용해 runner가 인식하는 단독 격리 Gradle home 배포본을 구성. 기존 표준 `$USERPROFILE/.gradle` 읽기-쓰기·경로 속임/정션/심볼릭 링크 금지. 앱 소스/Gradle 소스의 실제 plugin과 React Android `0.86.3`, Hermes 예상 `com.facebook.hermes:hermes-android:250829098.0.17`, Foojay marker1.0.0 및 공식 parent/BOM/module metadata와 필요한 전이 JAR/AAR/POM을 명시적 공식 checksum/서명/SRI 증거로 준비. Gradle 좌표를 검증 없이 강제하거나 상충하는 graph를 PASS 처리 금지.
4. 실제 `scripts/playIsolatedPreflight.ps1`가 요구하는 manifest 구조/상대 파일 inventory/원본 SHA/Gradle distribution·tools Node/JDK/SDK/NDK/CMake를 고정해 **최종 runner SHA-bound immutable public-dependencies.json** 생성. 하나의 새 격리 staging 경로만 빌드용 입력으로 검증하고, 이전 검증 자료를 재사용하되 실제 새 tree에 들어간 바이트·출처·hash 정확히 기록. 원본 자료·기존 cache/사용자 경로 쓰기0.
5. **가장 중요한 실행 가능성 조건:** Maven BOM/variant resolution을 정적 정보와 공식 게시 metadata만으로 완결할 수 없다면 무한정 파일 다운로드하지 말 것. 필요한 공개 전용 Gradle configuration/dependency resolution의 **정확한 source copy·스크립트·명령·네트워크 도메인·출력 경로·실행 비용/횟수·비밀 배제 방식**을 한 번에 제시하고, 이 단계에서는 **Gradle을 실행하지 않는다**. '공식 checksum이 없는 POM' 또는 동적 선택이 확인되지 않으면 AAB_READY=false 유지.
6. **사전검사 PASS 검증:** 공개 BOM/hash·런타임·소스 일치, POM roots, Node lock, 메타데이터 버전 drift 없음, 재다운로드/기존 cache overwrite0. `AAB_READY`는 보호 Firebase 파일의 현재 연결 및 실제 native/log·Gradle resolution이 별도 확인되지 않으면 false를 유지한다. 공개 closure 성공만으로 실제 AAB GO 선언 금지.
7. 대상 범위의 디스크 용량·파일 수 및 공개 SHA만 적고, 개인 경로/키/비밀/실고객 로그·파일 본문을 Git·챗에 기록하지 않는다. 새로운 유료 리소스, 패키지 설치/lifecycle, 임의 비공식 mirror, 상한 없는 대량 취득, 실패 후 자동 재시도 금지.

## 제출

- 실제 격리 공개 파일 준비 결과, `PUBLIC_CLOSURE_PASS` 또는 **정확한 누락 메타데이터·지정 경로와 `BLOCKED`**, `RUNNER_SHA`/source SHA, 누락 Gradle variant와 필요 최소 승인 action 1개를 `coordination/reports/RELEASE-004-A-CLOSURE-RESULT.md` 및 공개 manifest에 기록.
- `CURRENT.md` REVIEW, 정상 commit/push 및 원격 SHA 확인 후 중단. 이 지시를 근거로 **실제 Gradle/Java Android 앱 빌드, AAB·서명, 기존 QA 기기 설치, 실 Firebase/Play키/DPAPI 읽기, 공개용 Play 업로드/프로덕션 게시, Render 배포, 트랙B 백업/복원 수행하지 않는다.**
- 서버 P0 후보와 기존 Play 계정 이의 상태는 불변. TASK-026·028 HOLD. 기존 AAB 1회 승인 미소진 유지. 다음 TASK 자동 발행 금지.

**READY_PUBLIC_CLOSURE_ONLY / SIGNING_ATTEMPT_USED=0/1 / AAB_READY=false_UNTIL_ALL_GATES / NO_GRADLE / NO_PROTECTED_READ / PRODUCTION_NO_GO.**
