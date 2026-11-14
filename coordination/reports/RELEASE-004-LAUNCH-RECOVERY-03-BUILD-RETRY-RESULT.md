# RELEASE-004-LAUNCH-RECOVERY-03 — 비서명 빌드 재시도 REVIEW

**결과: PARTIAL / UNSIGNED_AAB_BLOCKED. 실제 Gradle 1회 실행했으나 AAB 0개.**

이전 프로젝트 폴더 권한 오류는 실제 검사에서 해소했고 Expo 플러그인 컴파일까지 진행했다. 이후 Gradle은 실패했지만, 제가 작성한 오류 요약기가 핵심 메시지를 잘라 저장해 실제 원인은 **UNKNOWN**이다. 앱 기능 문제로 단정하지 않는다. `AAB_READY=false / PRODUCTION_NO_GO` 유지, ChatGPT 검토 대기.

사용자의 “다시 시도해봐”에 따라 직전 REVIEW에서 제안한 별도 유한 실행 묶음을 진행한다. [직접 승인 기록](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-AUTHORIZATION.json)은 사용자 지시의 기록이며 ChatGPT PASS가 아니다. 이전 두 세션의 각 Gradle 1회 사용과 저장량 절대 peak 미입증 이력은 보존한다. 과거 사용량을 소급 초기화하거나 검증 완료로 바꾸지 않는다.

## 실행 기준

| 항목 | 값 |
|---|---|
| 세션 | `RELEASE-004-LAUNCH-RECOVERY-03-BUILD-SESSION-03` |
| 시작 / 종료 한도 | 2026-11-14 09:00:34 ~ 10:00:34 UTC; 마지막 5분은 보고 예비 시간 |
| 범위 | 공개 입력만 사용하는 일회용 Linux 환경의 비서명 default Release AAB |
| 승인 한도 | Gradle 최대 2회·각 20분, 전체 60분, 물리 수신 8GiB·새 저장 10GiB, 추가 청구 $0 |
| 볼륨 여유 | 시작 12GiB 이상, 실행 중 8GiB+128MiB 이상 |
| 실행 구현 / 로컬 HEAD | `85aa1c9f91a217b30a1f7d208fa5c4f0ca8606ff` |
| workflow 등록 SHA | `69753d43edc80239c666bcf3f13fbc68ec05704b` |
| 실제 CI | [run5 / 43579373056](https://github.com/guinevere-dk/just-speak/actions/runs/43579373056), attempt1, failure, 전체 8분10초 |

## 이번에 구현한 최소 보완

1. **정확한 출력 폴더와 원본 입력을 구분했다.** 공개 입력의 `build.gradle(.kts)`·`settings.gradle(.kts)`가 선언하는 프로젝트 바로 아래의 `build`, `.gradle`, `.cxx`, `.kotlin`만 출력 후보로 취급한다. 해당 위치에 원본 입력이 하나라도 있으면 출력 예외를 주지 않는다. npm에 원래 포함된 `build/index.js`처럼 이름만 같은 파일과 폴더는 root 소유 읽기 전용으로 보호한다. 경로 전체에 `build`라는 이름이 있다는 이유로 보호를 생략하던 조건을 제거했다.
2. **Kotlin의 정당한 출력을 보존·격리한다.** Kotlin 2부터 기본 프로젝트 데이터를 `.kotlin`에 저장한다는 [공식 문서](https://kotlinlang.org/docs/whatsnew20.html#new-directory-for-kotlin-data-in-gradle-projects)를 근거로, 정확한 프로젝트 하위 `.kotlin`만 허용한다. 설정 파일만 있는 included build도 같은 규칙을 적용한다. 관측 실행 후 출력은 별도 보존 위치로 옮기고 엄격 실행에는 빈 출력 폴더를 제공한다. 임의 경로의 `.kotlin`이나 원본 파일 변경은 통과시키지 않는다.
3. **두 번째 Maven 캐시의 물리 중복을 피한다.** 공식 검증을 통과한 원시 Maven 파일 전체를 먼저 provenance 목록·SHA와 대조한다. 자식 종료 후 같은 새 작업 공간·동일 파일 시스템의 엄격 캐시로 파일을 이동하고 inode·바이트 해시 보존을 확인한다. 기존 빈 폴더와 관측 실행의 컴파일 캐시·변환 결과는 보존하며 엄격 캐시에 전달하지 않는다. 파일별 상대 경로·SHA·크기를 이동 영수증에 남긴다. 기존 사용자 캐시나 다른 작업 자료는 대상이 아니다.
4. **기존 사전검사와 예산을 유지했다.** root 소유 sticky 프로젝트 폴더와 읽기 전용 입력, 실행 UID의 실제 권한 검사, JDK17/21의 정상 TLS 검사, 모든 원본 source/npm 해시 대조를 유지한다. 캐시 처리 중 자원 표본을 추가하고 복사 경로에는 예상 용량 사전검사도 둔다. 제한값이나 의존성 버전은 완화하지 않는다.

## 로컬 검증

- 전체 관련 회귀 **213 PASS / 0 FAIL / 0 제외, 13.509초**.
- 원본 npm `build` 입력 보호, 선언된 프로젝트의 `.kotlin` 허용, 선언되지 않은 출력 거부, 설정 전용 프로젝트 출력 격리를 검사했다.
- 검증 전 바이트 변경 거부, 이동 범위 제한, 동일 inode·바이트 보존, 기존 폴더·컴파일 캐시 보존, 예상 복사 용량 초과의 사전 차단을 검사했다.
- 이 결과는 합성·로컬 검사다. 실제 Linux 권한 검사 및 Android 컴파일 성공 여부는 아래 실행 영수증으로 별도 판정한다.
- `npm run workspace:check` 통과: 기준 폴더·협업 브랜치·1.1.9/code88 확인.
- 실제 실패 후 오류 요약기를 보완하고 전체 **219 PASS / 0 FAIL / 0 제외, 13.501초**. 아래 사후 수정은 run5에 사용하지 않았으며 추가 Gradle 실행도 없다.

## 실제 실행 결과

| 항목 | 확인 결과 |
|---|---|
| CI | [run5](https://github.com/guinevere-dk/just-speak/actions/runs/43579373056), 수동 dispatch1·attempt1, 전체490초, failure |
| npm | 1회·23.808초·exit0, registry tarball876개 SHA512 SRI 계약 |
| Gradle | **1/2 사용, 1회 미사용**. 09:15:06.274780~09:19:34.083818 UTC,267.809초·exit1 |
| 실제 명령 | `:app:bundleRelease --write-verification-metadata sha256`, 비서명·ARM64·격리 Gradle home, daemon/cache/도구 자동 다운로드 차단 |
| 실제 안전 검사 | OS/host·private network 음성 canary PASS, 토큰 환경 없음, JDK17/21 공개 CA·Foojay HTTPS PASS, android/app/RN shared 쓰기·원본 파일 보호 검사 PASS |
| 진행 단계 | `:expo-module-gradle-plugin:compileJava NO-SOURCE`, `:expo-module-gradle-plugin:classes` 뒤 build file line1 오류. Android 앱/native 컴파일 성공은 확인되지 않음 |
| 입력·종료 | 승인된 임시 비서명 패치 이후 source389개와 npm28,853개 SHA 불변, 마지막 자손0 |
| 후속 단계 | 공식 관측 의존성 전체 대조0, 엄격 재빌드0, cache 이동0, 독립 release graph 산출0, AAB0, bundletool/서명 부재 검사0 |

Gradle 생성 verification metadata는 신뢰 정책으로 채택하지 않았다. 기존821pin 및 대안3개를 변경하지 않았다. 명령의 관측 단계가 실제 빌드까지 시도하도록 구성돼 있지만, exit1이므로 앱 컴파일이나 runtime graph 완결을 의미하지 않는다.

[실제 영수증](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-EVIDENCE/execution-receipt.json) · [소스 보존](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-EVIDENCE/source-integrity.json) · [CI/비용 확인](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-EVIDENCE/github-run.json) · [회계](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-EVIDENCE/run-accounting.json) · [바이트 해시 목록](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-EVIDENCE/evidence-manifest.json).

## 실제 실패 원인 누락과 사후 수정

현재 **최우선 기술 차단은 실제 Gradle 실패 원인이 수집되지 않은 것**이다. 저장된16줄은 시작 안내문·경고를 포함하고 첫 `* What went wrong:`에서 끝난다. 원문7,383bytes의 SHA256은 `4a8ef9be6b68ea912cb236c8550408895f4bb2b80fa64465b5da57d024a80264`이나, 원문은 공개 artifact에 실리지 않았고 일회용 VM은 종료됐다. 해시만으로 누락 문장을 복원할 수 없다.

구체적인 요약기 결함을 재현했다. 대소문자를 무시하는 비고정 `E:` 검색이 `Here:`·`release:`까지 오류로 취급했고, 시간순16줄 상한이 실제 실패 이유를 밀어냈다. 사후 수정은 `What went wrong` 구간·중첩 원인을 우선하고 복수 실패에 슬롯을 배분한다. 일반 안내문·경고를 제외하며 잘림 여부·누락 줄 수를 명시한다. 기존 비밀값/개인 경로 제거와16줄×400자 상한은 유지한다. 시작 안내문, 두 실패의 깊은 원인, stack 원인·합성 비밀 제거를 포함한 PEM 본문/미종결 본문 제거까지 새6개 시험을 통과했다.

사후 수정 SHA: `2cbd1c54f06a2fde4aa702ef1e91c068af0a329a`. [최종 검증 기록](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-EVIDENCE/validation.json). 이는 이번 실행의 원인을 해결했다는 뜻이 아니며, 원인 불명 상태에서 앱·의존성 버전을 변경하지 않았다.

## 자원·비용과 남은 호출

| 항목 | 관측 |
|---|---|
| 수신 charge | **3,927,834,228bytes**. 사전 로컬 charge665,604,065bytes 포함; 새 원격 charge3,262,230,163bytes |
| 공식 도구 ZIP 본문 | 5개 합계952,938,976bytes. 고정 공식 checksum 대조, 압축 파일은 한도 내 메모리에서 검증·해제. 전체 네트워크 실측과 구분 |
| 저장 | 관측 최고 **4,468,921,227bytes**, 준비 표본939개. 전체 순간 peak·kernel quota 증명이 아님 |
| 실행 볼륨 여유 | 시작14,553,120,768bytes → 종료9,893,728,256bytes. 종료값을 전체 실행 최저값이라고 부르지 않음 |
| 비용 | 추가 청구 **$0**, Actions 예산$0/Usage blocked 유지. 포함 compute 표시$0.39→$0.44/$12; gross/discount 표시가 비동기 반영돼 차이 있음. 확정 run별 청구서 아님 |
| 시간 | 세션09:00:34UTC 시작, 실행 종료09:19:38. 09:29:07UTC 로컬 최종 관측1713.8초, 보고·푸시는 이후 계속 가산;60분 한도 내 |
| 승인 | 새 세션 Gradle1/2, 이전 두 세션각1회는 별도 보존. 서명0/1·02a3 0/1 불변 |

로컬 charge는 이전 시각08:11 기준의 물리 카운터와512MiB 보고 여유를 포함해 보수적으로 계산했다. 이전 트래픽을 이번 앱 다운로드라고 표시하지 않고, 여유분을 이중 가산하지 않는다. 저장 영수증의 `measurementComplete=false`, `conservativeUpperBoundProven=false`를 그대로 보존했다.

**남은1회를 새 VM에서 실행하지 않았다.** 종료 VM의 전체 저장 peak가 입증되지 않아 현재 누적 회계 계약을 참으로 바꿔 이월할 수 없으며, 실제 실패 이유도 없다. 관측4.47GB를 절대 상한으로 바꾸거나 예산을 새로 초기화하지 않았다. 두 Gradle 단계는 현재 실행기 설계이며 Gradle 자체의 필수 조건이 아니다.

가장 작은 다음 결정은 **수정된 오류 수집을 사용한, 이전 이력을 보존하는 별도 유한 비서명 진단·빌드 묶음1건**이다. 목적은 먼저 누락된 실제 예외를 확보하고 그 원인만 수정하는 것이다. 새 실행 전 저장 상한을 증명 가능한 방식으로 제한하거나, 표본 계측의 잔여 위험과 새 예산을 사용자가 명시적으로 수용해야 한다. 새 권한·재실행을 이 보고서가 스스로 부여하지 않는다. 그다음 엄격 의존성 검증을 통과한 AAB가 생겨야 package/version/Hermes/ARM64/서명 부재를 판정할 수 있다. 서명·Play는 별도 단계다.

## 보호 범위와 출시 한계

동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 원본 runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`를 유지한다. 새 입력은 공개 파일 사본과 독립 실행기에 한정한다.

서명키·P12·비밀번호·DPAPI·Firebase 보호 입력, DB·녹음·기기, Play·Render·실거래·유료 AI는 접근·변경 대상이 아니다. 기존 자료 삭제는 없다. **signed AAB 0/1 및 기존 RECOVERY-02 a3 0/1 승인 보존**, TASK-026/028·Track B HOLD. 실제 금지 대상 접근·변경0, 자동 다음 TASK0. L1~L5 BLOCKED/L6 UNKNOWN, 관문 해제0/6.

성공하더라도 기능 flag 10개를 끈 **비서명 default Release 후보**다. Internal Play 기능 동등성·서명·실기기·무료3/유료33·AI 비용·운영 및 Play 출시 관문을 대신하지 않는다. 목적지 전체 allowlist나 kernel 저장 quota를 구현했다고 주장하지 않는다. `AAB_READY=false / PRODUCTION_NO_GO`와 기존 출시 HOLD는 별도 관문 통과 전까지 유지한다. 다음 TASK는 자동 시작하지 않는다.
