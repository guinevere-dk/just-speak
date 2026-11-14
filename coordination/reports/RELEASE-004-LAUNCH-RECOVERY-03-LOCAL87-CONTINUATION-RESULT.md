# RELEASE-004-LAUNCH-RECOVERY-03 — Alpha87 방식 v88 서명 AAB 확보

- 제출 상태: **REVIEW / SIGNED_AAB_ARTIFACT_VERIFIED**. 2026-11-14 KST.
- **실제 `internalPlayRelease` AAB 생성·서명 성공.** R8 Gradle `BUILD SUCCESSFUL in 1m 51s`; 독립 산출물 검증 완료 후 추가 빌드 중단.
- 앱 동결 SHA `0e632c59d775e072936044d5dce247ae74fb8cc2`, 실제 성공 실행 구현 `c154095f08244b4a859c42ba6e177a4fbcc8ba03`.
- 사후 실행기 수정 `972b42609a18551334d6a0d5c08b75ee280878ce`는 합성 검증만 수행했다. R8에 소급 적용하거나 새 빌드를 하지 않았다.
- ChatGPT 최종 검토 대기. **PRODUCTION_NO_GO**, L2~L5 BLOCKED/L6 UNKNOWN. 설치·업로드·운영 검증은 이번 결과에 포함하지 않는다.

## 1. 확보한 산출물

| 항목 | 실제 검증 결과 |
|---|---|
| 보존 위치 | 프로젝트 `artifacts/release004-v88-signed-20261114/Maeil_OPIc_v88_1.1.9_internalPlayRelease_signed.aab` 및 인접 `.sha256`, `artifact.json` |
| 크기 / SHA-256 | **26,418,882 bytes** / `80b534b4d660add400126467368bd3aeb502eafbcab3a4f8debcc3412d0e7742` |
| 패키지 / 버전 | `com.justspeak.app`, **1.1.9 (88)** |
| variant / ABI | `internalPlayRelease`, **arm64-v8a만 포함**, native 라이브러리 17개 |
| Hermes | 실제 bytecode 3,000,916 bytes, magic `c61fbc03c103191f`, SHA-256 `c5875462f0af7895138e6ba15536a62c0514b0dcfa2b3f5239ab61c60cbb1440` |
| JAR 서명 | ZIP 1,546개 전체 CRC 확인, payload **1,543/1,543개 서명 검증**, unsigned payload 0 |
| 업로드 인증서 SHA-256 | `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0` — 기존 승인 정책과 일치 |
| manifest | debuggable=false, testOnly=false, allowBackup=false, minSdk24/targetSdk36 |
| 공개 리소스 | 인증·vault·Google 인증·internal canary 4개 true. Firebase 클라이언트 리소스 6개를 Alpha87 AAB와 메모리에서 대조해 일치; 값 본문 미출력 |
| 경고 | `jarsigner -strict` exit4: self-signed/chain/JarInputStream/timestamp 경고 존재. `jar verified` 확인, 무서명 경고 없음. **무경고 PASS로 보고하지 않음** |

[독립 검증 영수증](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-EVIDENCE/aab-verification.json) · [보존 사본 식별](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-EVIDENCE/artifact-identity.json).

검증기는 공개 bundletool 1.18.1 런타임 13개 JAR을 확인하고 manifest를 읽었다. Java `JarFile(verify=true)`로 모든 payload를 끝까지 읽은 뒤 실제 signer를 검사했다. ZIP·서명·manifest·Hermes와 영수증 해시를 독립 검토자가 다시 대조했다. 파일명/명시적 private-key marker 검사 0건은 범용 비밀정보 완전 부재 증명은 아니다.

검증 단계의 개인키·암호·보호 Firebase 파일 읽기, 추가 서명, Gradle, 기기 호출은 모두 0이다. **실제 빌드에는 기존 승인된 서명 입력을 사용했다.** 원본 AAB와 프로젝트 보존 사본의 바이트·해시는 동일하다. 이전 Alpha87 AAB를 결과물로 재사용하지 않았다.

## 2. 승인·실행 계수

사용자 “승인 횟수 무제한으로 주겠다. 빌드 성공시켜라”의 [횟수 승인](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-AUTHORIZATION.json)과 “수신 상한도 제한을 없앨게”의 [후속 수신 승인](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-UNLIMITED-RECEIVE-AUTHORIZATION.json)을 별도로 결속했다. 두 번째 승인은 이전 8GiB 필드보다 우선하며 이전 증거는 그대로 보존했다. 유료 자원·업로드·설치·운영 변경 허가로 확장하지 않았다.

| 실제 시도 | 구현 SHA | Gradle 결과 | 원인 또는 성과 |
|---|---|---|---|
| R6 | `ff2f1e317b29fa2c1267fc86ef500cd336de3ed7` | 실패, 119초, 64 tasks | 기존 lint 버전 누락을 넘어 Expo `.module` 8개의 STRICT 정책 pin 누락 확인. 해시 불일치가 아님 |
| R7 | `ab25db923fccadeb2b5e2c08387c0d61e065d3fa` | 실패, 293초, 213 tasks | 실제 ARM64 native 컴파일·Hermes 생성·preBundle 진행. Expo lint의 정확한 `error_prone_annotations:2.15.0` JAR 부재 |
| **R8** | **`c154095f08244b4a859c42ba6e177a4fbcc8ba03`** | **성공, 111초, 282 tasks (77 executed / 205 up-to-date)** | `packageInternalPlayReleaseBundle`, `signInternalPlayReleaseBundle`, `bundleInternalPlayRelease` 완료; 실제 AAB 확보 |

이번 연속 승인에서 **실제 Gradle 3회**, 이전 R1~R5 포함 로컬 누적 8회, 이번 성공 서명 산출물 1개다. 기존 3/3 및 1/1 사용 이력을 초기화하지 않았다. 수신 계수 단절을 발견한 R7 사전 명령 1회는 시작 표식·자식·Gradle·비밀 입력 접근 전에 중단되어 실제 실행 횟수에 포함하지 않았다. **R9 및 성공 후 재빌드 0회**.

실제 명령의 핵심은 `:app:bundleInternalPlayRelease --offline --no-daemon --no-configuration-cache --console=plain`, 기존 internalPlay 5개 feature flag, ARM64, 누적 공개 저장소 init 5개와 STRICT verification이다. [실제 요약 및 로그 SHA](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-EVIDENCE/actual-execution-summary.json), 각 contract·attempt·launch receipt를 [색인](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-EVIDENCE/evidence-index.json)에 보존했다. 비공개 경로가 포함될 수 있는 raw log는 Git에 올리지 않았다.

## 3. 실제로 해소한 원인

1. **lint의 정확한 버전과 필수 파일 누락:** 정적 POM 상속/BOM/제외/optional을 구분하고 요청 버전들을 합치지 않도록 했다. 72개 runtime 선언 좌표와 42개 metadata 좌표 조사, 기존 192파일 155,719,637bytes 재검증 후 공개 Maven 14파일만 보충했다. 이 조사는 실제 Gradle 선택 graph라고 주장하지 않는다. R6 정책은 기존 1,670pin 전부 보존 +11.
2. **Expo npm 패키지가 포함한 Maven metadata 미등록:** 동결 lock SRI에 묶인 8개 npm archive와 설치된 Maven 200파일을 대조했다. 그중 `.module`, POM, AAR, sources JAR의 정확한 32pin을 추가했다. npm 캐시의 SRI 이름만 믿지 않았다. 불일치한 기존 archive 5개는 수정·삭제하지 않고 기존 검증된 사본을 재사용했다. 누락된 공식 `@expo/dom-webview@57.0.1` archive만 113,759bytes 새로 취득, frozen lock SRI 일치. 기존 Node 파일의 재복사·수정 0.
3. **R7의 별도 lint 구성:** 정확한 2.15.0 POM/parent는 기존 공식 관측 자료와 고정된 바이트를 재사용했고 JAR만 추가했다. JAR 16,023bytes/SHA-256 `067047714349e7789a5bdbfad9d1c0af9f3a1eb28c55a0ee3f68e682f905c4eb`. 공개 저장소 이름 중복은 R8 전에 고쳐 누적 R6/R8 저장소를 함께 사용하는 Groovy 시험 11개를 통과했다.

최종 STRICT 정책 **1,714pin = 기존 1,670 +44**, SHA-256 `f1567ebd19c06a5bbe13ff065b5e24ef00460aef7343a0cdf5ee89f4c2cc22c3`. lint·서명·release guard를 끄지 않았다. 같은 출처의 HTTPS checksum과 동결 npm SRI를 검증했으며 모든 Maven 파일에 독립 publisher PGP 검증이 있다는 주장은 하지 않는다.

R7/R8의 실제 native 빌드 성공은 이번 일반 Windows 경로의 증거다. 과거 제한 토큰 프로세스 `0xC0000142` 또는 TASK-026 전체 해결로 확대하지 않는다. 독립 component/edge/variant graph export를 이번에 새로 확보했다고도 주장하지 않는다.

## 4. R8 wrapper exit1과 실제 빌드 성공 구분

[R8 원본 영수증](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-EVIDENCE/r8-launch-receipt.json)은 `WRAPPER_FAILED / exit1`, SHA-256 `f4975330a1bd764032928b38a8680e884a761928c96aa0a2ce17151e8668cdfc`로 그대로 보존한다. 그 안의 `gradleInvocationCount=null`을 임의 수정하지 않았다. 실제 Gradle 1회 및 성공은 고정 wrapper/marker, Gradle 로그와 신규 서명 산출물로 따로 입증했다.

실패 지점은 **빌드 후 공개 서명 확인 도구**였다. Windows PowerShell 5의 `ErrorActionPreference=Stop`이 Java의 `Picked up JAVA_TOOL_OPTIONS` stderr 안내를 `NativeCommandError`로 처리했다. 실제 AAB에 대한 읽기 전용 재현에서 jarsigner/keytool 모두 Stop이면 throw, Continue이면 exit0이며 서명/인증서 결과가 정상이다. [실제 재현](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R8-POSTBUILD-REPRO.json).

미래 wrapper 생성기에만 공개 검증 명령의 stderr 포착·즉시 exit code 저장·finally 오류 정책 복원·영문 parsing 고정을 적용했다. 서명 실패/비정상 exit/인증서 불일치 거부는 유지했다. R6~R8 wrapper 해시는 보존 시험에서 각각 일치한다. 수정 wrapper를 실제 서명에 다시 사용하지 않았다. **최종 분류는 `GRADLE_BUILD_AND_SIGN_SUCCESS / WRAPPER_POSTCHECK_FAILED / INDEPENDENT_ARTIFACT_VERIFIED`**다.

## 5. 검증·보존·자원

- 최종 `python -X utf8 -B -m unittest discover -s tests/launch_recovery03 -p 'test_*.py' -q`: **341개 PASS, 실패/제외 0, 39.948초**. PS5/PS7 각 6개 합성 native 사례(성공, signer exit1/4, 성공문구 누락, keytool 실패, 인증서 불일치) 포함.
- 실제 코드 생성 결과로 누적 공개 저장소 Groovy 검사 11개 PASS; 이전 10개 결과도 보존. `npm run workspace:check` PASS: 정본 폴더·협업 브랜치·1.1.9/88·82 계보 확인. 앱 소스 변경이 없어 앱 전체 Jest/TypeScript 재검증으로 보고하지 않는다.
- [최종 입력 감사](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-EVIDENCE/input-after-r8.json): **원본 source389/Node28,968 해시 전부 일치**, 누락/변경 0, 동결 앱/runner/server 참조 3개 일치. 사후 감사 비밀 입력 읽기/Gradle 0. 각 실행 감독의 승인된 P12/자격 파일/Firebase 원본 3개 불변 확인; 값 미공개.
- 실제 Gradle 단계는 offline. 공개 입력 준비의 확인 가능한 신규 HTTP body 총 **5,301,307bytes**. 이는 TLS/전체 호스트 수신량과 다른 측정이다. 기존 검증 파일은 재다운로드하지 않았다.
- Windows 수신 카운터가 도중 초기화되어 전체 통신 누적은 **UNKNOWN**. 마지막 연속 입증 값 1,698,860,581bytes, 종료 best-effort 하한 1,713,993,333bytes. 관련 없는 호스트 트래픽도 포함될 수 있다. 사용자의 상한 해제 후 이 불확실성을 보존한 채 진행했으며, 종전 8GiB 준수를 소급 입증했다고 하지 않는다.
- R8 작업 root 관측 최고 **5,336,904,602bytes**, 종료 볼륨 여유 **56,545,980,416bytes**. root10GiB·여유8GiB+128MiB·출력4MiB·실행20분 이내 guard 유지. 감독158.155초, 종료 자손 **0**. 절대 디스크 peak 또는 OS 전체 네트워크 차단 증명 아님.
- 일반 Windows Job의 자손 수명 통제이며 비밀 접근 불가능한 OS 격리라고 하지 않는다. 클라우드/CI 실행 0, 신규 유료 자원 0, 추가 과금 활성화 0. 로컬 전력/일반 인터넷 비용은 미측정.
- 기존 실패 산출물·R1~R8 계약/영수증·원본 캐시·키·사용자 자료 보존. 기존 자료 삭제, Play 업로드/트랙 변경, 기기 설치, Render/운영 변경, 실결제/유료 AI, 새 TASK 자동 시작 모두 **0**.

## 6. 현재 판정과 다음 단계

**v88 서명 AAB 확보 목표는 달성했다.** L1은 `BLOCKED → REVIEW(서명 실물·내용 검증 완료)`로 제출하며 ChatGPT의 최종 PASS를 대신하지 않는다. 검증 영수증의 `AAB_READY=false`는 artifact-only 검증이 별도 출시/기기/업로드 관문을 자동 해제하지 않는다는 기존 안전 필드다. 이를 “AAB 파일 미생성”이라는 뜻으로 반복 보고하지 않는다. `PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false`는 유지한다.

남은 우선 단계는 **이 해시의 동일 AAB를 검토한 후, 별도로 승인된 Play 내부 테스트·실기기 E2E 범위를 확정하는 것**이다. 현재 앱을 다시 빌드할 기술적 필요는 발견되지 않았다. 실제 업로드 전에 소유자가 현재 Play 계정·버전/트랙·정책 상태를 확인해야 하며 이번에는 조회·업로드·설치를 자동 실행하지 않았다. L2~L5 운영/결제/AI/복구 검증과 L6 최신 Play 상태는 이 서명 검증으로 대체되지 않는다. TASK-026/028·Track B·RECOVERY-02 a3 HOLD 유지.

## 7. 사용자 후속 질문 — 87 대비 변경과 공개 전 우려

빌드 성공 후 사용자 요청에 따라 Alpha87 `5a22872d21263f33bdcb90e1b5164101fa03e68b`와 동결88을 직접 비교했다. 제품6파일과 테스트2파일 변경이다. 버전3파일 외 제품 변경은 accountDeletion/aiDataDisclosure/privacyPolicy 고지3파일이며, 녹음·학습·결제 실행 로직·DB·의존성 변경은 없다. AI 고지 버전4→5, 횟수권/환불/과거 구독 보호, 복구용 결과와 정산 기록의 보관 구분을 명확히 했다. 고지 변경을 실제 서버 기능 구현·운영 배포로 간주하지 않는다.

현재 앱88 안내/카탈로그는 무료 월3회·비구독5/15/30회권이다. 과거 monthly-33 메타데이터가 남아 있다는 사실을 현재 구독 판매 증거로 쓰지 않는다. CAP17 보고도 해당 구독 INACTIVE를 보존한다. **현재 Play 판매 상태·실제 서버 billing profile은 이번에 재조회하지 않아 UNKNOWN**이다. 출시 현황표의 구독 중심 표현을 이 구분에 맞게 보완했다.

또한 동결88 `privacyPolicy.ts`의 published/effective date가 null이며 표시값이 **미정(개정안)**이다. 공개 페이지·앱 표시·실제 처리/보존/삭제 절차와 함께 출시 전에 확정해야 한다. 법률 적합성 판정은 이번 기술 검토에 포함하지 않는다.

남은 주요 우려는 동일 AAB 실기기 E2E 미검증, 운영 공통 AI 비용 통제/legacy Gateway 우회 차단의 미입증, 실제 상품·차감·환불·복구 정합성, 유료 계정 삭제/독립 복원 미실증, 현재 Play 정책·계정 상태 UNKNOWN이다. 11/08 운영 관측을 현재 상태로 바꾸어 보고하지 않았다. 이번 빌드로 서버 후보가 자동 배포된 것은 아니며 공개 승인은 아직 NO_GO다.

코드와 이 보고서를 협업 브랜치에 일반 push하고 원격 HEAD 일치 확인 후 종료한다. 보고서 자신의 커밋 SHA는 self-reference를 만들지 않고 최종 응답과 Git 이력으로 제공한다.
