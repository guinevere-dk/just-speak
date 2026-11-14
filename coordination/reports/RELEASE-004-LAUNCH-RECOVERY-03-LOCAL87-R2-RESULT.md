# RECOVERY-03 — Alpha87 로컬 방식 R2 결과

2026-11-14. **REVIEW / PARTIAL / AAB 미생성.** 실제 R2는 Gradle1회, 14초 후 root project 구성에서 실패했다. 직접 원인은 Codex가 추가한 init script의 잘못된 Groovy 호출 대상이다. 동결 앱88이나 native 환경의 결함으로 판단하지 않는다. 기존 R1 보고서와 실제 실패 파일은 보존한다.

## 실행 및 수정

- 사용자 “다시해. 이번엔 꼭 빌드 성공시켜”는 이전 보고서의 새 서명 빌드1회 요청에 대한 승인으로 기록했다. [R2 승인](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-AUTHORIZATION.json).
- 실제 실행 구현: `ce3868d5157fae3ec399344c2b8bd3ce862a350a`. 시작 원격 `01ab20527bce8e07ed74b612b9c3b00f3f7876f0`.
- R1에서 보존 격리한 공식 Central transform-api JAR261bytes를 새 작업 캐시의 정확한 원래 참조 위치로 복원하고, 검토된 정책 `4d6f7314381b6394cacef7807b06a9647d9f0dcdbe0b4c26ba0a791175c35e10`을 적용했다. 기존1,651pin 전부 보존 + 정확한 대안1개. 원본 캐시 변경0.
- React Android0.86.3/Hermes250829098.0.17의 기존 검증된 POM·module·Release AAR6개(249,437,889bytes)를 새 작업의 두 좌표 전용 Maven 경로로 연결했다. 기존 캐시 색인에 Release AAR 참조가 없으므로 오프라인 발견 경로를 명시한 것이다. 공식 파일 재다운로드0, 버전 변경0, 원래 캐시 변경0. GradleMetadata/POM 검증을 유지했고 artifact-only 우회는 없다.
- RN/Expo 포함 빌드는 UP-TO-DATE12개. 이후 init line38에서 `Could not find method maven()` on `ExclusiveContentRepositorySpec`로 종료했다. `forRepository` 내부의 무자격 `maven`이 잘못된 delegate를 가리켰다. 원래 앱 소스389개는 변경하지 않았다.
- 후속 최소 수정: `project.repositories.maven`으로 호출 대상을 명시. `a70a876970e378c101194013f497e542aa1989ab`에 수정 및 검증 코드 보존. 실제 실패 당시 rendered init SHA `106f3d0cf40ac1eeb74c15573579d1bd1c8fa6daac0f664cdcf73cd2bed87bf7`은 변경하지 않았다.

## 검증과 한계

- 최초 실행 전 합성265개 PASS. 사후 전체시험은 제한 실행 환경에서 하드링크 fixture1건이 권한 오류였고, 정상 권한의 동일 전체시험에서는 **281 PASS/0 FAIL/0 제외,16.905초**였다. 실제 빌드 시험으로 계산하지 않는다.
- 별도 실제 **GroovyShell 합성12/12 PASS**: 원래 delegate 오류 재현, 수정본 성공, 정확한 두 버전 필터와 metadata sources, offline/정확한 task/strict policy/파일 hash/manifest 수/포함 build 경계를 검증했다. 검증된 Gradle 배포본의 Groovy4.0.29 두 JAR만 사용했다. Gradle launcher·의존성 해석·빌드 호출0이며 합성 성공을 실제 Gradle 호환 성공으로 바꾸지 않는다.
- workspace:check 앱88/1.1.9 PASS, diff·선별 코드 자격증명 패턴 검사 PASS.
- 사후 공개 입력389/389·Node28,968/28,968 SHA 일치, 동결 app/runner/server ref3개 보존. R1과 R2는 개별 wrapper·로그 경로를 사용하며 각각의 계약 hash와 일치한다. R1 원시 Gradle 로그와 별도 백업도 동일하다.
- 실제 원시 감독 영수증의 `gradleInvocationCount=null`은 그대로 보존했다. 고정 wrapper의 단일 명령·실행 표식·실제 Gradle 종료 로그로 별도 실제 호출1을 판정했다.

## 횟수·자원·보호

R2 시작11:54:10Z, 종료11:54:44Z. 감독33.895초, Gradle14초, exit1, AAB0, 종료 자손0. R2 승인1/1 소진, R1 포함 로컬 서명 빌드 시도누적2회. 서명된 산출물은0이며 재사용한 기존 AAB를 새 빌드 결과로 제출하지 않는다.

- 감독 시작 누적RX640,811,882bytes + 실행230,056bytes =641,041,938bytes. 호스트 전체 물리 수신이며 다른 앱 트래픽도 포함한다.
- 새 root 관측 저장 최고2,649,716,146bytes, 종료 볼륨 여유50,794,971,136bytes. OS hard quota/절대 peak가 증명됐다고 주장하지 않는다.
- 기존 P12·DPAPI·Firebase 입력3개 불변. 원문·개인 경로는 공개하지 않았다. 개인키 challenge/인증서 재탐색0. 신규 CI0·다운로드0·Play/설치/운영 변경0·기존자료삭제0·추가 클라우드비용0원.
- AAB_READY=false, PRODUCTION_NO_GO, L1~L5 BLOCKED/L6 UNKNOWN, 해제0/6. TASK026/028·Track B·RECOVERY02a3 HOLD.

## 근거와 후속 승인

[실제 실행 판정](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-EVIDENCE/build-assessment.json), [감독 영수증](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-EVIDENCE/launch-receipt.json), [입력 보존](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-EVIDENCE/input-after.json), [공개 입력 보정](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-EVIDENCE/public-correction.json), [두 좌표 명세](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-EVIDENCE/public-repository-manifest.json), [Groovy 시험](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-EVIDENCE/groovy-regression.json), [수정 판정](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-EVIDENCE/fix-assessment.json).

오류 수정과 합성 검증 후 사용자가 **추가 최대3회·총60분**을 별도로 승인했다. [추가 승인](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-AUTHORIZATION.json). R2의1/1 기록을 초기화하지 않으며 후속 실제 결과는 별도 보고한다.
