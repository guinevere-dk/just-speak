# RELEASE-004 Alpha87 — QA APK 정적 준비 결과

2026-11-05 KST · **REVIEW / APK_ARTIFACT_PREPARED / DEVICE_QA_BLOCKED / PRODUCTION_NO_GO**

## 기준과 수행 범위

원격 협업 HEAD **`b6c9f8068d79834e835e2788205af8ab6a015c2d`**를 확인하고 깨끗한 작업 트리를 ff-only 동기화했다. [지시서의 마지막 APK_PREP_ONLY_READY 절](../tasks/RELEASE-004-ALPHA87-OFFLINE-QA.md), [승인서](RELEASE-004-ALPHA87-OFFLINE-QA-AUTHORIZATION.md), [ChatGPT 단계 분리 검토](RELEASE-004-ALPHA87-QA-CHATGPT-REVIEW.md)를 적용했다. 지정 모델/추론은 GPT-6 Astra / Ultra이며 실행 계획과 결과에 대한 독립 정적 검토를 병행했다.

검증된 기존 Alpha87 AAB에서 **새 QA 인증서로 universal APKS 생성 1회, APK 추출 1회**를 완료했다. 원본 AAB를 재배열·수정·재서명하지 않았다. AVD/ADB/기기 설치·앱 실행은 이번 승인에서 제외되어 모두0이며, APK 준비 성공이 기기 QA나 출시 승인을 뜻하지 않는다. [이전 오프라인 QA 결과](RELEASE-004-ALPHA87-OFFLINE-QA-RESULT.md)는 그대로 보존했다.

## 원본과 도구 재검증

| 항목 | 이번 확인 |
|---|---|
| 원본 | `artifacts/notes-header-release-20261026/Maeil_OPIc_v87_notes_header.aab` |
| 원본 크기·SHA256 | **26,418,191bytes / `dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63`**, 준비 전후 일치 |
| AAB upload 인증서 | 공개 인증서1개, **`E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`** 일치. 기존 keystore/DPAPI 접근 없이 AAB에서만 추출 |
| JAR 재검사 | `jarsigner -verify -strict -verbose -certs` **1회 exit4**; signed 상태1,544개, unsigned 경고0, streaming signed 차이1,544개 및 manifest 위치 경고 유지 |
| bundletool | 기존1.18.1, SHA256 **`a73341a7945abcb0e6b8971c7b1b2801bd765006447ca0d2437a4260d572ceac`** |
| runtime | 이전 검증 영수증 SHA256 `16610a05a0fd95cb6c288b39783a46b186c1f62936d949827a45635e67391f11`과 **13개 JAR의 현재 bytes/SHA256 모두 재대조**. 원본 캐시 읽기만 수행 |
| 공개 SDK | 기존 Android SDK Build Tools36.0.0 설치 metadata; `Pkg.UserSrc=false`, `Pkg.Revision=36.0.0`. 신규 SDK·도구 설치/다운로드0 |
| aapt2 | `2.20-13193326`, 5,423,200bytes, SHA256 **`babf3122e515ddb954c5ac4669e085ce990536c035e3072de30127bddd6e3608`** |
| apksigner | 실제 `lib/apksigner.jar` 버전 **0.9**, 1,100,545bytes, SHA256 **`3716d9311e55d2b0918a2fd9d54ba9e406c5f6abeea700b287f11259bc163dec`** |
| SDK source.properties | SHA256 `7dee6632e9ad6cb111da2bb99d747211e27927061b1276d040bb1d71fded5ebb` |
| BundleConfig | 기존 AAB에 `dump config` **1회 exit0**, 압축 `DEFAULT`. 별도 7zip 도구나 다운로드 불필요 |

JAR strict exit4의 자체 서명·신뢰 체인 경고와 timestamp/POSIX 속성/JarInputStream 경고는 **해소된 것으로 처리하지 않았다**. AAB 핀·JarFile 검증과 별개이며 무경고 PASS 또는 모든 reader 검증 성공을 주장하지 않는다. 이번 APK의 별도 서명 검증 성공도 원본 AAB의 경고를 없애지 않는다.

도구 출처는 기존 공개 SDK 설치 metadata 및 이전 공식 Google Maven/Maven Central 체크섬 영수증이다. SDK 개별 파일은 이번 SHA256으로 고정했으며 이를 독립 공식 서명 검증이라고 확대하지 않는다. bundletool의 apksig/zipflinger 포함 클래스도 정적으로 확인했다. 기존13개 runtime 외 추가 classpath나 외부 실행기를 도입하지 않았다. aapt2 버전은 stderr에 출력되어 원시 preflight JSON의 stdout 기반 문자열은 빈 값이다. 재실행 없이 보존된 stderr의 위 실제 버전으로 보완했다.

## QA 서명과 단일 변환

새 task 전용 비밀 디렉터리에 **새 PKCS12 / RSA3072 / SHA256withRSA / 유효기간365일** QA 키1개를 생성했다. 새 디렉터리와 비밀 파일2개의 접근 규칙은 현재 사용자와 SYSTEM만 허용하도록 확인했다. 기존 디렉터리·OS·방화벽·proxy ACL/정책 변경은0이다. 새 임의 암호는 BOM 없는 파일로만 전달했으며 값·키·인증서 본문은 Git/채팅에 공개하지 않았다. 기존 Play upload/debug/QA signer를 읽거나 재사용하지 않았다.

Java 자식은 task 전용 home/temp/Android home 및 허용 환경변수만 사용했다. 원본 AAB·명시적 공개 aapt2·새 QA 키/alias/암호 파일·새 출력 경로를 지정했다. 사용 옵션은 `build-apks --mode=universal --max-threads=2`이며, overwrite/connected-device/ADB/device-spec 옵션은 없었다. 실행 직전 영속 attempt 영수증을 배타적으로 생성해 재호출을 막았고, 변환 제한시간은180초였다. 실제 변환은 **1회 exit0, 3.422초**, timeout·강제 종료·재시도0이다.

APKS의 유일한 APK entry `universal.apk`를 신규 파일에 추출했다. 원본/기존 산출물에 덮어쓰지 않았다. 앱 코드 실행·Gradle·새 AAB compilation·기기 통신은 없다.

## 실제 산출물 검증

로컬 QA root: `artifacts/release004-alpha87-apk-prep-20261105`. 파일은 이 root에 보존하고 Git에는 올리지 않는다.

| 항목 | 실제 결과 |
|---|---|
| APKS | `alpha87-qa.apks`, **36,037,912bytes** |
| APKS SHA256 | **`dffa688d4e4030faa73f49b5ccd8ff8817bebc663d1033b7ded491d39b223517`** |
| 추출 APK | `alpha87-qa-universal.apk`, **36,037,610bytes** |
| APK SHA256 | **`5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`** |
| 새 QA 인증서 SHA256 | **`928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80`** — 원본 upload 지문과 다름 |
| APK 서명 | `apksigner verify --verbose --print-certs` **1회 exit0**, signer1개·새 QA 지문 일치. **v2=true / v3=true**, v1/v3.1/v4=false. 경고0 |
| manifest 신원 | **com.justspeak.app / 1.1.8 / versionCode87 / minSdk24 / targetSdk36 / debuggable=false** |
| manifest 확인 | aapt2 badging1회 exit0, xmltree1회 exit0. binary SHA256 `1992660221342a188a1301117517b671ae1c19541b3997cb8c264e97c014d95b`; decoded tree SHA256 `4a4a3b48f04bdf8ca4421dd00c2aee1debdae617eefca9a3ae405922a8d02803` |
| ABI/native | **arm64-v8a만**, 라이브러리17개 모두 원본 AAB의 대응 `.so` SHA256과 일치 |
| Hermes JS | 2,998,784bytes, magic **`c61fbc03c103191f`**, SHA256 **`f5e7f16846372cf21930beeaa5b4bc5176d4800ae97a835ddcd9b96cb11c4e1f`**. 원본 AAB JS와 바이트 일치 |
| 원본 보존 | 준비 후·최종 검증 시 AAB SHA256/크기 일치. 원본 source/cache/SDK/key/Firebase 변경0 |

**검증 집계 코드의 오류를 별도로 기록한다.** 변환·apksigner·aapt2 badging은 모두 첫 실행 exit0이었다. 이어진 로컬 결과 파서가 `sdkVersion`을 기대했으나 실제 필드는 `minSdkVersion`이어서 AttributeError가 발생했다. 보존된 성공 출력만 다시 읽도록 필드명을 고쳤으며 **변환·키 생성·apksigner·badging을 재실행하지 않았다**. 남은 xmltree/바이트 대조는 각 최초 검증으로 완료했다. `validation-parser-incident.json`에 이 경위를 보존했다. 입력·정책·APK를 바꾸거나 실패한 서명/변환을 우회한 작업은 아니다.

## 판정 분리와 실행 횟수

- **APK_ARTIFACT_PREPARED**: QA 인증서1개, APKS 변환1회, APK 추출1회 및 위 정적 검증 완료. 전체 기능/기기 QA PASS 또는 ChatGPT 최종 PASS는 아니다.
- **DEVICE_QA_BLOCKED**: 기존 `NEW_AVD_FIRST_BOOT_EGRESS_BLOCK_NOT_PROVEN` 유지. 이번 네트워크 관문 재시험0, emulator 호출0, AVD 생성/부팅0, ADB0, 기기 설치0, 앱 실행0.
- 녹음/재생·질문노트·재시작 보존·읽기10회·다시 말하기1회·중복 집계 시험은 모두 **NOT_RUN**. 원본 앱의 네트워크 권한이나 정책을 변경하지 않았고 APK가 준비됐다고 네트워크 차단이 입증된 것은 아니다.
- 기존 Flip5/AVD/사용자 DB·노트·녹음 조회/변경0. Play 업로드·Render 운영·실구매·유료 AI·Google 로그인·운영 DB 접근0. 키/DPAPI/Firebase **기존 보호 입력** 접근0.
- **88 AAB 서명0/1, 공개 Gradle 진단0/1, 트랙 B 백업/복원 각0/1 미소진**. 트랙 B·TASK-026/028 HOLD. 새로운 TASK/CI 자동 발행0.

## 보존·검증·제출

새 root 실측은 **60파일 / 73,052,451 logical bytes**(비밀 파일2개 포함), reparse0이다. 새 task의 이전 사용량은0이며 원본/cache 전수 재측정은 하지 않았다. C: 여유는 준비 전62,047,363,072bytes, 측정 후61,964,320,768bytes로 관찰 감소83,042,304bytes이나 전체를 본 작업의 점유 증가라고 단정하지 않는다. SDK/JAR 다운로드·캐시 복사0, 기존 자료 삭제0bytes. 신규 APKS 생성과 APK 추출1회는 위 산출물에 별도 집계했다. QA APK/APKS·새 키·원시 증거는 C등급으로 보존하며 자동 정리하지 않는다.

새 암호가 task 원시 로그에 나타나는지 검사한 결과0, 변환·apksigner·badging·xmltree의 경고/exception/signature-failure 집계0이다. 원시 로그·비밀 경로·산출물은 Git 제외 유지, 문서2개만 제출한다. 주요 로컬 증거:

| 증거 | SHA256 |
|---|---|
| `preflight.json` | `e8f48bc65a2eb7a367ee395f1af3cb05d708413b1340b55ec50a97174bf23e92` |
| `prepare-source-after.json` | `4f8144d6cffb800c135a25de6c91535585e468845e865007ae8264403f0dfc9f` |
| `artifact-created.json` | `8db2ab9022305d18d3c8e2a02d09a9916976ddff51a8bc2d4299e1261d5a52dc` |
| `apk-verification.json` | `40b8d8a0790a1a49fd857abe33d3fcd24aec3e0db2f55c98cd894f6c9bbcb486` |
| `conversion-attempt.json` | `bd6458690b2660a214dedcae5982ff02db9450457f66250b6d928e6c0a2baba9` |
| `validation-parser-incident.json` | `d98bb40c8479490c17e5b4720227dc0a0722e569a38b4c453d11d3e9e4b39701` |
| `log-safety-summary.json` | `329ab7c09168b77bafedc36c1262ad981a6b54da06060f5ad41865b2934dfb48` |

`npm run workspace:check` 통과: 협업 HEAD b6c9f80, 기준 앱88/82 계보. QA 산출물의87과 구분한다. 앱/서버/runner 소스 변경0이므로 기존 기능/Gradle 합성 시험은 재실행하지 않았다. 독립 영수증 검토는 도구11회(10 exit0, 원본 JAR strict exit4), 단일 변환 및 두 판정 분리의 일관성을 확인했다. 제출 문서의 상대 링크18개·누락0, 민감정보/개인 절대경로 패턴 검출0, 새 QA 암호 포함0, diff 검사 통과. 이 보고서와 CURRENT만 일반 commit/push하고 원격 SHA 대조 후 중단한다. 제출 SHA는 Git 이력과 완료 응답에 기록한다.

**고정 유지:** 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`. **AAB_READY=false / DEVICE_QA_BLOCKED / PRODUCTION_NO_GO**.
