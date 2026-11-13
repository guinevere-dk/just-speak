**출시상태: NO-GO / 11월 11일 납기 초과**

# RELEASE-004-LAUNCH-RECOVERY-02 — 자율 REWORK 결과 (2026-11-13 KST)

**REVIEW / PARTIAL / SELECTION_UNVERIFIED.** 공개 실행 입력과 실제 graph 전용 실행기를 구현·검증하고, 승인된 Gradle 프로세스 **1/1**을 실행했다. Gradle9.3.1/Java 시작에는 성공했지만, RN 설정 플러그인의 classpath에서 **미등록 JAR 체크섬 1개**를 strict 검증이 차단했다. 변조나 해시 불일치로 판정한 사건이 아니다. probe task 진입0, 실제 release graph 없음, AAB 빌드·서명 **0/1**. 실패 후 Gradle 재실행0. 기존 승인 1회는 소진됐으므로 추가 실행 없이 제출한다.

- 시작: clean/fetch/ff-only로 `6bfdbcdd593460d33d3eb9f4d9d95a913b7bc1b4` → 최신 지시 `6d2b25236ff4eedada2225d5ffa3b949d2b57f90`. 실행 직전 원격 지시 SHA를 다시 확인했다.
- **실행 구현:** `ec43ac5f7b356976a24ccd724e55353ef4c84f02`(독립 검사기·graph 실행기·시험20파일). **사후 후보 구현:** `5532ea56149cbfe3ea9b7c6d500b6ea886c3a728`(단일 artifact 정책 추가와 부정시험2파일). 앱 기능/동결 runner/서버/CI workflow 변경0.
- 모델: 최신 지시의 Astra Ultra 권고를 확인했고 전략·실행 경계 검토 하위 에이전트에 `gpt-6-astra / ultra`를 명시했다. 메인 런타임의 실제 모델/추론 설정은 독립 확인할 수 없어 적용했다고 단정하지 않는다.
- [실행 요약](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/execution-summary.json) · [실제 종료 영수증](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/graph-launch-receipt.json) · [실행 명령](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/executed-command.json) · [전체 증거 색인](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/review-evidence-index.json).

## 실제로 해소한 차단

| 항목 | 이전 → 이번 증거 |
| --- | --- |
| npm 실행 바이트 | 버전/기존 설치 폴더 확인만 → 동결 lock SHA-512 SRI, 공식 URL, 실제 archive 및 공개 구성원 해시를 연결. **259 설치 위치 / 248 archive / 14,937 공개 파일, 294,096,718bytes**를 새 물리 사본에 준비. 전체 앱 bundling 의존성이나 실제 runtime closure 완료를 뜻하지 않는다 |
| 기존 설치 산출물 | 기존 RN/Expo 설치 트리의 미검증 출력·하드링크를 실행 입력으로 가져오지 않았다. `expo-modules-core`의 기존 추가 산출물 hardlink 거부를 유지하고 검증된 archive 구성원만 사용 |
| Windows 검사 오거부 | 같은 파일의 lstat/fstat 권한 비트 차이를 파일 종류·identity·size·mtime·link 검사와 구분. 실제 변경/링크 거부는 유지 |
| 공개 archive 구조 | expo-sqlite의 Maven 이름공간 디렉터리를 사용자 DB로 오인하던 경우를 실제 패키지 신원/SRI에 한정해 처리. 정확한 @types legacy root, 두 고정 package/version의 byte-identical literal-dot 중복을 제한적으로 정규화. 일반 충돌·탈출·비밀 파일·링크는 계속 거부 |
| 구성 단계 입력 | frozen `resolveAppEntry` 경로를 정적으로 추적해 @expo/config/json-file 및 **중첩 Expo CLI** 위치를 보완. CLI main은 경로 해석용이며 CLI/lifecycle 설치 명령은 실행하지 않았다. [호출 경로](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/configure-hook-static-review.json) |
| Maven 실행 정책 | **317 component / 805 artifact / 807 SHA-256**의 유한 사전 정책을 만들고 실제 Gradle strict 검증에 연결. 공식 출처가 서로 다른 POM 2개에만 검토된 정확한 복수 해시를 허용. wildcard·changing/SNAPSHOT·자동 신뢰 생성 없음. 실제 전체 bootstrap 선택 완료 주장은 하지 않음 |
| 도구 | Gradle9.3.1 기존 ZIP 재사용, Node24.15.0 공식 SHA-256/공개 Authenticode 대조, Temurin17/21 공식 release digest 및 기존 설치982파일 일치 확인. SDK36 rev2/build-tools36/NDK27.1.12297006/CMake3.22.1은 공식 ZIP·공식 SHA-1 목록 대조 후 SHA-256 기록 및 새 사본 준비. SDK에 독립 SHA-256/서명 검증이 있었다고 과장하지 않음 |
| 실제 실행 경로 | 검증된 Java를 직접 실행하고 Gradle9.3.1 ZIP의 실제 `-javaagent`/`-jar gradle-gradle-cli-main` 계약을 사용. shell 문자열 실행 없음. frozen Windows Job helper, 환경 allowlist, 1회 표식, 시간/수신/저장 관측과 자손 종료를 결속 |

[공개 npm 계획](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/npm-public-plan.json) · [공개 도구](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/tools-public-summary.json) · [실행한 Maven 정책](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/bootstrap-verification-metadata.xml) · [파일별 신뢰 근거](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/maven-bootstrap-trust-manifest.json).

실행 사본의 **39,024파일 / 3,860,526,110bytes**는 사전 검증한 Git/npm/공식 ZIP 목록과 모두 일치했다. 전체 고정 입력은 실행 후에도 변경0이다. 원본 Git의 공개344파일 중 진단용 두 가드만 기존 정확한 예외로 패치했고, frozen branch에는 적용하지 않았다. [실행 전 대조](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/stage-origin-comparison-v2.json) · [실행 후 대조](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/post-execution-input-verification.json).

공식 CMake ZIP의 공개 Windows 샘플 `Windows_TemporaryKey.pfx` 2,560bytes는 복사/해시 검사 과정에서 발견됐다. Android graph에 불필요하므로 이번에 만든 사본 밖에 보존하고 입력에서 제외했다. 인증서 파싱·서명 사용은0이며 실제 사용자 P12/비밀번호/DPAPI와 무관하다. 키 파일 차단 규칙을 완화하지 않았다.

## 단 한 번의 실제 Gradle 결과

- 시작 `2026-11-13T04:36:33.5468259Z`, 종료 `04:37:15.7576737Z` (KST13:36:33~13:37:15).
- 감독 경과 **42.191초**, Gradle 로그 자체 표시37초, exit **1**, 자손 잔류 **0**, root process 종료 확인. timeout/output/resource abort 없음.
- 요청 task `:app:veroryPublicClosureProbe`; `internalPlayReleaseRuntimeClasspath`를 목표로 했다. `--dependency-verification=strict` 사용, `--write-verification-metadata`/sign/bundle/assemble 호출0.
- `settings.gradle:21`의 `com.facebook.react.settings` 해석 중 `:gradle-plugin` classpath 검증에서 멈췄다. **`org.jetbrains.kotlin:kotlin-util-klib-metadata:2.1.20`의 JAR 체크섬이 사전 정책에 없었다. POM 체크섬은 있었다.**
- 새 공개 cache에서 확인된 JAR: **101,446bytes**, SHA-256 `f2d5e684715b920b6084968e6c33c8bb05b0b6b97919800e2f221d9418240c7d`. 원래 정책과 실제 받은 파일 사이의 hash mismatch가 아니라 **missing checksum**이다.
- HTML 검증 보고서 SHA-256 `ee4617921e9c5e70760fd6ca4e6d805216613c54f66441ee7c05f7acbbb49eea`; stdout `c8f159cfb20f8048fa6d4a875a36dda0f92b9e74b87a8b5a0d239ac8c7ce3d6a`, stderr `b37e8cac988164ee7d34908ba70bbfd3f5da6b5740bf92211d8917617ba80ef9`. raw log/HTML은 로컬 보존, 공개 커밋에는 요약/해시만 포함.
- **probe task 진입0, graph 파일0. component/edge/constraint/variant/unresolved 개수 UNKNOWN.** 이를 합성 그래프나 runtime PASS로 대체하지 않는다. 실제 그래프 검사기는 입력이 없어 NOT_RUN이다.
- 이번 Java/Gradle 시작 성공은 Windows native `0xC0000142` 문제의 영구 해결이나 CMake/NDK 컴파일 성공을 증명하지 않는다. 앱 native 빌드·Hermes bundling은 NOT_RUN이다.

## 한도·신뢰 경계·보존

| 관측 | 결과 |
| --- | --- |
| Phase A / 재실행 | 실제 Gradle **1/1**, 실패 후 재시도0. probe 진입0은 승인 미소진을 의미하지 않음 |
| AAB/서명 | **0/1 미소진**, 이번 작업에서는 실행 금지 유지 |
| 최초 root / 여유 | 3,869,059,483bytes / C:16,316,645,376bytes |
| 최종 root | **39,392파일 / 4,102,749,437bytes**. 관측 peak4,102,745,993bytes, 종료 로그/영수증 때문에 최종값이 조금 더 큼.10GiB 미만 |
| 호스트 수신 | 시작 보수적 charge3,352,001,498bytes → 종료3,393,361,477bytes. 실행 구간 관측 delta **41,359,979bytes**, 다른 프로세스 포함.8GiB 미만 |
| 최소 여유 | 실행 중 최저 관측16,085,770,240bytes.8GiB 이상 |
| 준비 취득 | 알려진 공개 payload 본문 **1,609,722,716bytes**. 메타데이터/TLS/redirect/기타 호스트 통신 및 사후 단일 JAR 검증과 분리. [취득 집계](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/network-acquisition-summary.json) |
| 과금 | 신규 CI/유료 자원 활성화0, 유료 AI/실결제0. 기존 운영 계정 청구 조회는 성공하지 못했으므로 확인했다고 하지 않음 |
| 삭제/기존 변경 | 기존 자료·cache·SDK·동결 app/runner/server 변경0, 삭제0. 새 샘플 파일은 이동 보존. 생성 Python bytecode4개는 개별 로컬 Git 제외로 보존 |

호스트 수신은 Windows의 중복 alias 합산을 피한 실제 물리 adapter 집합으로 관측했다. 작업 시작 전부터 누적된 counter 전체를 보수적으로 charge했고, 식별자는 Git에 넣지 않았다. OS 격리·egress 차단·강제 quota가 아니다. 물리 adapter 집합 변경/counter reset·관측 실패면 중단하도록 했다. 검증한 공개 코드도 공유 사용자 권한의 다른 파일/네트워크에 접근할 기술적 잔여 위험이 있으며, 기존 Phase A 승인이 이 경계를 수용했다.

frozen build의 JitPack 선언은 바꾸지 않았다. 해당 resolver 조회 가능성을 기록하며, JitPack 관측으로 신뢰를 생성하지 않는다. strict checksum은 **바이트**를 통제하며 실제 배달 저장소 origin을 강제하는 방화벽은 아니다. HTTPS/공식 checksum/과거 바이트 대조는 독립 publisher 서명이나 코드 무해성 증명이 아니다. 실행 정책과 원본 cache는 실패 뒤 변경하지 않았다.

## 검증 및 나머지 출시 관문

**401개 PASS / 실패0 / 제외0**, workspace check·최종 diff 검사 통과. 신규168 + public_closure71 + aab88_candidate27 + graph guard10 + HG02 125. 기존 CI에 내장된 과거 검사기 bytes는 계속 원래 hash로 검증하면서, 별도로 발전하는 현재 `inputs.py`와 강제로 동일시하던 시험만 분리했다. historical workflow 파일은 변경하지 않았다. [시험 결과](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/related-test-results.json).

| 관문 | 이전 → 현재 | 이번 확인과 남은 조건 |
| --- | --- | --- |
| L1 서명 배포 후보 | BLOCKED → BLOCKED | 공개 실행 입력·strict 실행기 구현, 실제 Gradle1회. 체크섬 누락 차단으로 release graph 미확보. 서명 AAB 없음 |
| L2 핵심 앱 E2E | BLOCKED → BLOCKED | 같은 정식 후보의 녹음/보존/AI E2E 없음. QA06 vault=false APK와 정식 목표를 혼동하지 않음. 후보 analysis 경로503도 남음 |
| L3 무료/구독 권리 | BLOCKED → BLOCKED | 무료3/총33/12,900원 코드와 실제 상품·RTDN/환불 경로 실증은 별개. subscription-only 비용 composition 연결 미검증, 새 실결제0 |
| L4 AI 비용 방어 | BLOCKED → BLOCKED | 기존 test-only 예산/ASR/token 후보 유지. gateway/운영 mode·실제 단일 권한과 공급자 한도 UNKNOWN |
| L5 운영/복구 | BLOCKED → BLOCKED | 승인된 Render workspace 읽기 시도는 인증 handshake만 반환해 현재 서비스/배포/디스크 자료0. 운영 복구/backup 미실행 |
| L6 Play 정책/접근 | UNKNOWN → UNKNOWN | 승인된 정확한 기존 Production 탭을 직접 선택했지만 Chrome 제공자가 사용 불가. 탭 목록·다른 탭·개인정보·DOM 열람0. 계정 권한 거부나 정책 FAIL로 오인하지 않음 |

**관문 해제0/6**이며 L1의 입력/실행 증거만 실질적으로 진전했다. `PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false`와 AI 공개 기능 OFF 방침 유지. OFF 방침은 현재 운영 flag를 실측했다는 뜻이 아니다. [관문 근거](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/remaining-gates.json).

## 실패 후 준비한 후속 정책 — 실행하지 않음

새로 지목된 JAR 한 개를 [Maven Central 공식 파일](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-util-klib-metadata/2.1.20/kotlin-util-klib-metadata-2.1.20.jar)과 다시 대조했다. 실제 cache와 공식 응답101,446bytes/SHA256이 일치하고, [공식 SHA1](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-util-klib-metadata/2.1.20/kotlin-util-klib-metadata-2.1.20.jar.sha1) `0bb2c7b2d5fda851d4b4077f30e4bc1596788de9`도 일치한다. SHA256/SHA512 sidecar는404, PGP 서명은 취득했으나 검증하지 않았으며 과거 HG04의 동일 JAR 관측도 없다. 따라서 근거는 **공식 HTTPS 응답+현재 byte 일치+같은 출처 SHA1**이고 독립 publisher 서명이나 강한 공식 checksum 근거라고 하지 않는다.

사후 HTTP5회/응답 본문102,175bytes, 동일 URL 재시도0. 원래805-policy와 manifest, v2/v3 준비 이력은 로컬에 보존했다. 최종 **v4 후보는 원래 XML 대비3줄 추가/삭제0, 기존 pin 변경0**,317components/806artifacts/808checksums/같은 두 복수해시 예외다. SHA1 응답의 URL/status/size/SHA256까지 별도 고정한 증거와 바인딩하며, 관측 cache 자체를 신뢰 근거로 승격하지 않는다.

- [미실행 v4 XML](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/bootstrap-verification-metadata-v4.xml): `69dc1648413bd098c1cef610484f17ffe295d7f2c771e146a3117d8873688d99`.
- [미실행 manifest](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/maven-bootstrap-trust-manifest-v4.json): `cbb0fba090e9963a447c7648ac0370c1e4963679174771d731fa67ac89522519`.
- [고정된 사후 근거](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/maven-post-graph-missing-artifact-reviewed-v3.json): `8d58308c49a22839666bdf65501434d202ac1db0dd2e34783a78acd3cca46b74`.
- [후보 검증](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/maven-policy-generation-v4.json): 알려진 누락1개 보완, unknown future artifact 계속 거부. **실제 root 정책 미변경, Gradle 추가0, retryAuthorized=false, AAB_READY=false**.

401개 시험 중387개는 첫 실행 전, 추가14개는 이 후보의 기존 pin/출처 바인딩·위조/누락 응답 거부를 검증한다. 다음에 미등록 입력이 더 발견될 가능성을 배제하지 않는다.

## 현재 최우선 P0와 최소 다음 경계

**L1: 검증된 실제 release graph가 없어 서명된 앱88 Internal 후보를 만들 수 없다.** 이번에 드러난 첫 누락은 위 Kotlin JAR 1개로 특정됐지만, 이것을 추가하면 모든 미래 입력이 완결된다는 보장은 없다. 실패 후에는 새 공식 증거와 **별도 후속 정책 후보**만 준비하며 실행한805-policy는 보존한다. 사후 검증의 상세 결과는 위의 미실행 정책 후보 절에 기록했다.

추가 실행을 원하면 **동일 frozen source·graph task·엄격 검증·비밀 제외·30분/8GiB 수신/10GiB 새 root/C:8GiB/0원 조건에서, 검토한 누락 artifact 추가 정책으로 graph 최대1회 추가**를 승인받아야 한다. 기존 실패 root/cache를 무검증 재사용하지 않고 보존한다. 자동 재실행·검증 완화는 없다. 이것은 AAB/서명·Play/운영 승인이 아니다.

추가 graph와 선택된 전체 공개 closure를 확인한 뒤에만 서명 실행 입력/오프라인 계획을 완성해 AAB 승인을 요청할 수 있다. 소유자의 현재 Play code88/정책/Production 접근 확인, Render 연결을 통한 실제 구성 확인도 필요하다. 해당 읽기 권한을 새로 요구하는 것이 아니라 현재 연결/자료가 없다는 뜻이다. 내부 테스트 배포일·공개 출시일은 아직 산정할 근거가 부족하다.42초 진단 종료를 AAB/Play 심사 소요로 외삽하지 않는다. 모든 작업은 동일 TASK REVIEW로 제출하며 다음 TASK를 발행하거나 시작하지 않는다. TASK-026/028·Track B HOLD 유지.

---

## 보존된 2026-11-12 최초 REVIEW 원문 (아래 수치는 당시 실행 전 상태)

# RELEASE-004-LAUNCH-RECOVERY-02 — RESULT

**출시상태: NO-GO / 11월 11일 납기 초과**

**REVIEW / 실행 전 중단.** 승인된 Phase A의 사전 인벤토리를 확인했다. Gradle이 구성 단계에서 실행할 **플러그인 바이트를 검증된 배포본과 연결할 증거가 부족**해 호출 전에 중단했다. Gradle **0/1**, graph 수집 **0/1**, AAB 빌드·서명 **0/1**. [승인 지시서](../tasks/RELEASE-004-LAUNCH-RECOVERY-02.md)

2026-11-12 KST. 로컬 `e35c1b9335679eea55a611e7beffda0bbf199767` clean 확인 후 fetch, ahead0/behind7, ff-only로 `589a63fd4301f0ab4d346764f09099bc20621026`에 동기화했다. `npm run workspace:check` exit0, 1.1.9(88)와 release82 계보 확인. 모델 GPT-6.1 Sol, 요청 High 적용 여부는 독립 확인 불가.

## Phase A 실행 전 인벤토리

| 입력 | 확인 결과와 적용 범위 |
| --- | --- |
| 기준 | 원격 앱 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad` 일치. 대상 `com.justspeak.app` 1.1.9(88), internalPlayRelease, ARM64/Hermes |
| 공유 호스트 | 이번 승인에 공유 Windows의 파일·네트워크 잔여 위험이 포함된다. 별도 짧은 root 후보 `C:/b/lr02-589a63f`는 미존재, `C:/b` reparse=false. C: 여유 최종 관측 24,989,589,504bytes로 실행 전 8GiB 기준 충족. root 생성 및 하위 항목 검사는 미도달 |
| Gradle 9.3.1 | 기존 binary ZIP 137,037,885bytes, SHA-256 `b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06`. 고정 앱의 wrapper JAR 46,175bytes, SHA-256 `b3a875ddc1f044746e1b1a55f645584505f4a10438c1afea9f15e92a7c42ec13`. 두 값 모두 [공식 Gradle 배포 체크섬](https://gradle.org/release-checksums/) 일치 |
| Node/JDK | 기존 설치 메타데이터 Node 24.15.0, Eclipse Adoptium JDK 21.0.11 및 17.0.19 확인. 배포 archive와 설치 tree의 완전한 무결성 결속은 미검증. 실행 없이 메타데이터만 확인 |
| Android 도구 | QA06의 지정 SDK 위치에서 API36 rev2, build-tools36.0.0, NDK27.1.12297006 메타데이터와 CMake 3.22.1 디렉터리 확인. CMake 실제 선택·패키지 해시·JNI 호환은 미검증. 최초 셸의 기본 SDK 위치에서 메타데이터를 찾지 못해 QA06의 명시 위치로 대조했다 |
| Node 설정 코드 | 앱 lock Git blob SHA-256 `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce`. 공식 npm URL/SHA-512 SRI가 있는 RN Gradle plugin 0.86.3, Expo autolinking 57.0.13, Expo 57.0.23의 QA06 설치 버전 확인. 설치된 package.json 버전 일치로 실행 파일 전체 해시를 보증할 수 없다 |
| 기존 cache 재사용 | QA06의 Gradle 홈 존재만 확인. cache를 복제하거나 재귀 탐색하지 않았다. Gradle ZIP과 기존 RN archive의 검증 기록은 재사용 후보이며 QA06 Debug 성공이나 공개 입력 4개 검증을 전체 release 입력 검증으로 확대하지 않았다. [QA06](RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md) · [UNBLOCK-03](RELEASE-004-LOCAL-AAB88-UNBLOCK-03-RESULT.md) |

### 호출 전 중단 근거

고정 앱 `android/settings.gradle`은 `node require.resolve`로 RN/Expo 패키지 위치를 찾고 RN 및 Expo의 Gradle 플러그인을 included build로 가져온다. 앱 task guard에 도달하기 전에 설정 코드와 공개 플러그인이 실행될 수 있다. `expo-modules-autolinking@57.0.13`의 lock SRI는 확인했지만 기존 설치 tree를 검증한 해당 archive 증거는 확보하지 못했다. AGP·Kotlin·Foojay 등 Gradle 플러그인에도 독립적으로 검증된 Maven 실행 입력 목록이 없다.

앱과 runner의 고정 Git tree 및 QA06의 정확한 외부 검증 파일 경로에서 `android/gradle/verification-metadata.xml`이 확인되지 않았다. HG04 관측 자료는 133개 좌표·209개 artifact이며 `trusted=false`, `actualRepositoryOriginProven=false`다. 이 파일을 검증 기준으로 채택하지 않았다. Gradle ZIP/Wrapper 검증은 실행될 Maven 플러그인 검증과 별개다. 출처가 확인된 실행 입력을 먼저 결속해야 하며, 전체 **선택 결과** 검증은 graph 수집 뒤에 수행한다. 이 중단은 과거 guest 요구를 되살리거나 미수집 그래프를 선행조건으로 삼은 것이 아니다. [고정 graph guard와 검증 요구](../../scripts/hosted_graph/README.md) · [HG04 근거](RELEASE-004-HOSTED-GRAPH-04-RESULT.md) · [Gradle 의존성 검증 설명](https://docs.gradle.org/current/userguide/dependency_verification.html)

### 확인한 graph 경로

기존 단일 task 후보는 `:app:veroryPublicClosureProbe`, 대상은 `internalPlayReleaseRuntimeClasspath`다. 공개 사본의 두 정확한 variant guard 예외는 해당 task만 허용한다. init script는 main build의 다른 task를 거부하고 `ResolutionResult`에서 component/edge/constraint/variant/unresolved를 읽는다. 별도 included build의 plugin 구성·컴파일은 그 전에 발생할 수 있다. 사본 생성, 패치 적용, task 시작·종료 및 자손/로그 계측은 미실행이다. [probe 계약](../../scripts/hosted_graph02/README-probe.md)

| 정적 입력 | Git blob 바이트 | SHA-256 |
| --- | ---: | --- |
| 앱88 `android/settings.gradle` | 1,266 | `f9f11ccf33de131b8451dc5de8be3b1336e83db488327d7f96edf7a57d0f97d1` |
| 앱88 `android/build.gradle` | 556 | `bdb916d3fe7085c9e9f3bb45bd5eacb97f5d2c5a2b2af965642f7d904739ca68` |
| 협업 `probe.init.gradle` | 9,940 | `830944c0e0895ea11da58383197986d2941d7580ba000b1621049f428873c2e7` |
| 협업 `guard_patch.py` | 3,830 | `2ec5b28f70f73515573dd29a9c36b2999d385ebf740309185c0da0c390e442d0` |
| HG04 `verification-observations.json` | 68,236 | `ad62f23cac58a6741becea7c1191f3b456655b3f209df01fc9550da52d3588a6` |

**결과는 `SELECTION_UNVERIFIED / BLOCKED`.** actual graph·receipt·exit code 없음. component/variant/constraint/edge/unresolved 수 UNKNOWN, runtime closure 검증 NOT_RUN. 입력 사본 및 실행 산출물 0파일/0bytes, 공개 의존성 payload 다운로드 0bytes, Gradle 경과0초. 호스트 수신량은 실행 계측 미시작이므로 미측정이다. Git과 공개 공식 문서 조회를 별도로 수행했다. 30분·호스트 수신 8GiB·신규 root 10GiB는 실행 시 관측 후 중단할 기준이며 OS 강제 한도가 아니다. 유료 자원·재시도 0회.

## 다음 작업 제안 한 건

**플러그인 부트스트랩 입력 검증**을 다음 작업으로 제안한다. Gradle 호출과 분리해, 고정 lock의 Expo autolinking 및 실행 npm 입력을 공식 배포 archive의 SRI와 일치시키고 설치 tree를 대조한다. HG04의 공개 관측 목록은 조사 후보로 활용한다. 실제 실행될 plugin marker·구현 JAR·전이 입력은 공식 저장소 배포 증거와 독립적으로 대조해 좌표·크기·SHA-256을 고정한다. 고정 도구를 포함한 검토 manifest와 외부 Gradle 검증 정책을 후보 실행 경로에 결속하고, 누락·예상 밖 실행 입력은 차단한다. 신뢰 기준을 확보할 수 없는 항목은 파일 단위로 보고한다. 이후 이 증거와 graph-only 경로의 자손 종료·로그·호스트 수신·시간·저장량 계측이 갖춰졌을 때 미소진 Phase A를 재검토할 수 있다.

**Phase B 승인안은 대기 상태다.** 실제 선택 결과와 전체 공개 closure, 동결 runner의 `REVIEWED_OFFLINE_CLOSURE` schema와 별도 digest가 먼저다. 소유자가 Play code88 수용 여부 및 Firebase 앱·패키지·공개 인증서 연결을 확인한다. 실행 입력은 기존 검증 Gradle ZIP 137,037,885bytes, 고정 Node/JDK/SDK·NDK/CMake 및 검증 manifest의 공개 파일이다. QA06의 최종 root 5,461,517,385bytes와 성공 launcher 538.5초는 Debug 비교치다. release 입력 총량·소요는 미산정이며 Phase A의 30분/10GiB를 Phase B의 승인 한도로 전용하지 않는다. 실제 closure 합계·디스크 여유·오프라인 dry 검토로 예상치를 산출한 후, 독립 오프라인 staging과 child-only 비밀 주입·자손 종료 조건에 한해 서명 AAB 최대 1회를 별도 요청할 수 있다. 현재 Phase B 실행 승인을 요청할 근거는 없다.

## 출시 현황과 제출

- L1 BLOCKED→BLOCKED, L2 BLOCKED→BLOCKED, L3 BLOCKED→BLOCKED, L4 BLOCKED→BLOCKED, L5 BLOCKED→BLOCKED, L6 UNKNOWN→UNKNOWN. **변화 0/6.** L1 서명된 Internal 앱88 후보가 최우선이다. [출시 현황표](../RELEASE-004-LAUNCH-GATES.md)
- 내부 테스트 배포 가능일 미산정. 검증된 실행 입력, 그래프, 서명 AAB, Play Internal 수용 및 테스터·안전 설정 승인이 필요하다. 공개 출시 가능일도 미산정이며 L1~L6 실증과 외부 심사에 의존한다.
- 앱/runner/server/08 원격 기준과 기존 자료 보존. AAB/Play·기기/AI/결제·Firebase/Render/DB 접근·변경 0회. P12/DPAPI·사용자 데이터 열람0, cache/신규 root/삭제0. TASK-026/028·Track B HOLD.
- `PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false / 기능 OFF`. 구현 및 새 테스트 변경0, 문서 3개와 정적 diff·링크·민감정보·원격 SHA 검증 후 REVIEW 제출. 다음 READY는 ChatGPT 검토 대기.
