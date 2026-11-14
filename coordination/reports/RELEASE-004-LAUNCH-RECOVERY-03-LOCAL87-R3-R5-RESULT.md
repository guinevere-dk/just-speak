# RECOVERY-03 — Alpha87 로컬 방식 추가 3회 결과

2026-11-14. **REVIEW / PARTIAL / SIGNED_AAB_BLOCKED**. 추가 승인된3회 모두 실제 실행했으나 AAB는 생성되지 않았다. 앱 기능을 바꾸지 않고 기존 캐시 연결 오류와 Release lint의 직접 의존성 누락을 해결했지만, 마지막 실행에서 **lint 구성의 하위 의존성 두 버전 누락**이 확인됐다. 다른 구성의 더 높은 버전으로 충족될 것이라는 Codex의 판단과 기존 POM pin에서 탐색을 멈춘 준비가 불충분했다.

**AAB_READY=false / PRODUCTION_NO_GO.** L1~L5 BLOCKED, L6 UNKNOWN, 관문해제0/6. 실제 Internal Play 후보0, 새 출시일 미산정. TASK026/028·Track B·RECOVERY02a3 HOLD. 다음 TASK 발행·자동 추가 빌드0.

## 승인과 실제 호출

사용자가 오류 수정·합성 시험을 확인한 뒤 “**최대 3회 안에서 계속 진행**”을 승인했다. [승인 원문·한도](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-AUTHORIZATION.json). 같은 로컬 Windows·기존 입력, 추가3회/전체60분(`12:03:58Z~13:03:58Z`), 각 호출20분 이하, 기존 누적 물리RX8GiB/작업root10GiB, 비용0원, 성공 시 즉시 중단 조건이다. 기존 R1/R2의 횟수·기록을 초기화하지 않았다.

| 실행 | 실제 구현 SHA | Gradle / 감독 시간 | 결과 |
|---|---|---|---|
| R3, 추가1/3 | `a70a876970e378c101194013f497e542aa1989ab` | 25초 /40.864초 | init의 호출 대상 오류는 통과. `react-native-safe-area-context` buildscript의 transform-api 오프라인 참조 실패 |
| R4, 추가2/3 | `053099a10dfad27dcccd5056dfd8d2ebf1e06612` | 84초 /115.569초 | transform-api 통과. Release 작업 구성에서 `lint-gradle:31.12.0` 부재 |
| R5, 추가3/3 | `03602a855bc8a96da5add5528436ef8b8ef7cbc3` | 106초 /293.905초 | 직접 lint-gradle 누락 오류를 통과해 `:app:lintVitalReportInternalPlayRelease`의 `detachedConfiguration1` 하위 의존성 누락 |

모두 exit1, 종료 자손0, 보호 입력 변경0, AAB0. 추가 승인3/3 소진·잔여0. 앞선 [이번 세션 R2](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-RESULT.md)까지 이번 대화 실제 Gradle4회, 이전 R1 포함 로컬 서명 **빌드 시도누적5회**다. 서명된 AAB5개나 실제 AAB 서명 성공5회라는 의미가 아니다. 원시 감독 영수증의 Gradle count null은 보존하고 단일 명령·표식·해당 Gradle 종료 로그로 호출 수를 별도 판정했다.

실제 명령은 기존 Alpha87 wrapper의 `:app:bundleInternalPlayRelease --offline --no-daemon --no-configuration-cache --console=plain`, versionCode88, ARM64 및 동일5개 기능 flag다. R5에는 정확한 세 init 파일(transform API·React/Hermes·lint)을 `-I`로 연결했다. 모든 init은 정확한 task·offline·STRICT·정책 SHA·공개 입력 SHA를 검사한다. Release lint 비활성화, 버전 강제 대체, 인증서/서명 정책 수정은 하지 않았다.

## 실제 구현·검증된 진전

1. **호출 대상 오류 수정:** `project.repositories.maven` 명시. 실제 GroovyShell12합성 시험에서 이전 오류 재현과 수정 후 성공을 확인했고 R3 실제 구성에서 통과했다.
2. **캐시 참조 보정:** R1 파일 복원만으로는 부족했다. 설치 Gradle의 캐시 구현은 참조 파일이 없으면 색인 키를 제거할 수 있으며, 바이너리에 경로 문자열이 남았다는 사실은 유효 색인 증거가 아니다. 정확한 키 삭제는 추론으로 구분했다. 캐시를 편집/삭제하지 않고 공식 transform-api POM/JAR1,344bytes만 두 저장소에 직접 제공해 R4에서 통과했다.
3. **Release AAR 연결:** 기존 검증된 RN0.86.3/Hermes250829098.0.17의6파일을 재사용했다. R3~R5 추가 AAR 복사/다운로드0. 원본 캐시는 보존했다.
4. **Release lint9좌표 보충:** 기존 사용자 공개 캐시의18파일107,818,685bytes를 공식 Google Maven/Maven Central 원문·공개 checksum과 대조했다. 71 HTTP 요청/107,820,557 응답 bytes/8.522초, 자동 재요청0. 사전 검증에 필요한 공식 바이트 대조이며 동일 파일 재설치나 버전 변경이 아니다. 독립 publisher 서명 검증은 수행하지 않았다.
5. **정책 보존:** 기존1,652checksum 전부 보존 + 정확히18개 추가 =1,670. 기존1,648artifact 정의와 검증 설정 불변. 새 정책 SHA `f7c76a7a77c427021c47fde37eace208469437d5571735918e4ddeb67eee5074`. 이전 정책은 R5의 별도 증거로 보존했다. 동결 원본이 아니라 새 작업 사본의 정책만 변경했다.
6. **실행 횟수 경계:** R3/R4/R5만 허용, 이전 실패 영수증·중단 상태·보호 입력 보존을 확인하고 기존 표식을 덮어쓰지 않는다. 모든 init·정책을 비밀 입력 접근 전에 읽기 잠금/해시 검증하며 공통 종료 시각과 누적 수신량을 승계한다.

실제 실행 전 Python 전체시험 R3 281개, R4 288개, R5 **300개 통과**. GroovyShell은 기본12·transform11·lint11개를 별도로 통과했다. 합성 시험은 실제 Gradle/서명 호출로 계산하지 않으며 AAB 성공 증거로 바꾸지 않는다. AAB 검증기는 준비했지만 새 AAB가 없으므로 실제 검증 실행0이다.

## 남은 단일 P0 — Release lint의 정확한 오프라인 의존성 구성

R5 로그에서 확인된 누락은 다음 두 좌표다.

- `com.google.errorprone:error_prone_annotations:2.28.0`: lint → common31.12.0 → guava33.3.1-jre가 요구. guava-parent의 dependencyManagement에서 정확한 버전을 상속한다.
- `org.apache.httpcomponents:httpclient:4.5.6`: lint → sdklib31.12.0 → httpmime4.5.6가 `${project.version}`으로 요구.

두 좌표의 POM/JAR은 현재 작업 캐시와 정책에 없고 기존 사용자 공개 캐시에는 존재한다. 해당4파일은 이번 실행에서 공식 인증/정책 적용/복사하지 않았다. 다른 구성의 errorprone/httpclient 상위 버전 존재를 이 lint 구성의 실제 선택 결과로 사용할 수 없다. 로그의 “동일 원인6건 추가”는 추가 고유 좌표6개가 아니다. 상세 HTML도 추가 원인을 제공하지 않아 **추가 고유 누락 수 UNKNOWN**을 유지한다.

가장 작은 후속은 **이 린트 구성 자체의 상속·정확한 버전·필수 파일 가용성을 끝까지 대조해 공개 의존성을 보충하는 작업 한 건**이다. 기존 POM pin만으로 하위 입력 완결을 판정하지 않고, 실제 필요한 JAR·metadata의 존재/해시와 부모/BOM 역할을 분리해야 한다. 공식 확인된 값만 추가하며 린트나 STRICT를 끄지 않는다. 새 실제 서명 빌드는 이번 잔여 횟수0이므로 별도의 유한 승인 후에만 가능하다. 다음 빌드 성공을 보장하거나 새로운 실행 권한을 만들지 않는다.

사후 검사 보완 `4301ff1f0ef553ba04f50631acc53cbb657f2612`는 정확한 GAV의 실제 POM/JAR·정책·명시적 저장소 metadata를 구분하며 상위 버전 대체와 POM-only 가용성 오인을 거부한다. 8개 회귀시험 통과. 정적 입력 검사일 뿐 실제 Gradle 선택을 입증하지 않으며 closure 완료 기본값은 false다. **이 보완 이후 실제 빌드0**. [정확한 누락 증거](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R5-EXACT-DEPENDENCY-GAPS.json).

## 보호·자원·출시 관문

동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 유지. 원래 앱 기능·버전·서명 정책·기존 사용자 DB/녹음·기기는 변경하지 않았다. P12/DPAPI/Firebase 원본3개는 각 감독 영수증에서 전후 불변이다. 원문·개인 절대경로는 공개 증거에서 제외했다. 최종 읽기 전용 감사에서 소스389/389·Node28,968/28,968·동결ref3개 및 R1~R5 영수증·wrapper·정책·init이 모두 일치했다(208.977초).

- 마지막 감독 종료:12:40:03Z. R5 누적 물리RX1,284,078,020bytes, root 관측 저장 최고3,008,370,615bytes, 종료 볼륨 여유57,276,014,592bytes.
- 수신 계측은 다른 앱의 호스트 트래픽을 포함한다. `--offline`을 OS 네트워크 차단으로 주장하지 않는다. 저장 표본 최고는 OS hard quota/절대 peak 증명이 아니다. 볼륨 여유 변화 전체를 이 작업의 삭제/확보량으로 해석하지 않는다.
- 기존자료 삭제0·신규 CI0·유료 자원 활성화0·추가 비용0원·Play 업로드0·기기 설치0·Render/Firebase 운영 변경0·실결제/유료AI0. 모든 실패 root·로그·정책·후속 검토 증거를 보존한다.
- Release graph 전체·앱 native 컴파일·JS/Hermes AAB 내장·실제 서명 산출물 검증은 미완료다. native0xC0000142 재발을 이번 실패 원인으로 추정하지 않는다.

## 증거

[최종 R5 실행](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-EVIDENCE/r5/build-assessment.json) · [R3 캐시 원인](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-EVIDENCE/r3/cache-reference-analysis.json) · [R4 정적 경계](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-EVIDENCE/r4/lint-closure-static-audit.json) · [공식18파일·정책](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-EVIDENCE/lint/) · [입력 보존](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-EVIDENCE/input-after.json).

[최종 자원 측정](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-EVIDENCE/resource-final.json)은12:51:04Z(추가 승인 시작 후47.106분), root44,621파일/3,008,103,400bytes·누적 호스트RX1,496,215,865bytes·볼륨 여유55,855,521,792bytes다. 기존자료 삭제0이며 실패 공간은 보존 대상이다. 새 공개 증거에만 좁은 Git attributes를 적용해 줄바꿈 변환으로 원시 SHA가 바뀌지 않게 했다. workspace:check·diff·공개 JSON 구문·민감정보 패턴 검사를 통과했다.

자체 PASS 처리 없이 CURRENT와 출시 관문을 REVIEW로 갱신해 일반 push하고 원격 SHA를 대조한다. 이후 새 TASK를 시작하지 않는다.
