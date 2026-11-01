# TASK-026 — 오프라인 Debug 준비 가능성 검토

2026-11-01 KST / REVIEW 자료. 원격 지시 기준 `c600b01b664e73aa8d25214915401b90697be988`, 기존 실행기 `24f5d9a1f1329470b46bafe9d48090f11fceaa99`. 로컬 읽기 전용 관측과 코드 검토 결과이며 빌드 성공 판정이 아니다. Gradle/Java 실행, 다운로드, 캐시 복사, ACL 변경, 승인 root 접근·생성, 기존 AAB/키/개인 자료 읽기는 하지 않았다.

## 결론

현재 승인만으로는 Debug 빌드를 시작할 수 없다. 승인된 PUBLIC manifest 14,918개에 `gradle-home` cache 파일은 **0개**다. 빈 신규 후보에 파일을 복사해도 실행기가 요구하는 `gradle-home/caches/modules-2/files-2.1`는 생기지 않는다. 이 검사를 삭제하거나 빈 디렉터리만 만드는 것은 의존성 준비가 아니다.

추가로 현재 소유자 표준 Gradle home에는 Gradle 9.3.1 distribution이 없다. 일부 Maven cache는 있지만 React Android/Hermes/Foojay의 필요한 버전도 없다. 반면 TASK-018 보존 공간에는 해당 배포본과 더 풍부한 module cache가 실제로 남아 있다. **재사용/복사는 아직 미승인**이며, 존재와 크기를 확인한 것을 무결성·공개 출처·전체 offline graph 검증으로 대체하지 않는다.

## 설치 도구와 선언 버전

개인 로컬 경로는 별칭으로만 기록한다. `<OWNER_GRADLE_HOME>`은 기준 저장소 소유자의 표준 Gradle home, `<TASK018_GRADLE_HOME>`은 기존 TASK-018의 보존된 격리 Gradle home, `<INSTALLED_SDK>`/`<JDK17>`/`<JDK21>`은 기존 설치본이다. sandbox의 LOCALAPPDATA와 실제 소유자 SDK 경로가 달라 환경변수 하나로 부재를 단정하지 않았다.

| 항목 | 선언/실측 | 이번 확인의 한계 |
|---|---|---|
| Gradle | wrapper는 **9.3.1-bin**. 소유자 표준 wrapper distribution 부재, TASK-018 보존 배포본 존재 | Gradle 실행/zip 원격 대조 없음 |
| JDK runtime | Eclipse Adoptium **21.0.11** 설치 release metadata, JAVA_HOME 및 java/javac/keytool/jarsigner 파일 존재 | 실행/네이티브 로드 검증 없음 |
| JDK toolchain | Eclipse Adoptium **17.0.19** 설치 release metadata. RN Gradle plugin은 `jvmToolchain(17)` | 현재 runner는 auto-detect=false인데 `org.gradle.java.installations.paths`를 지정하지 않음 |
| Android platform | API **36**, 설치 platform revision2, android.jar 존재 | 전체 package integrity 미검증 |
| Build Tools | **36.0.0**, aapt2.exe와 source.properties 존재 | 실행 없음 |
| NDK | **27.1.12297006**, source.properties 및 Windows clang++ 존재 | ARM64 native build 미실행 |
| CMake | **3.22.1**, 실행 파일 및 source.properties 존재 | 실행 없음 |
| AGP / Kotlin | RN version catalog **8.12.0 / 2.1.20** | 전이 graph는 미해석 |
| Gradle settings plugin | Foojay convention/resolver **1.0.0** | 자동 JDK 다운로드는 계속 금지 |
| React / Hermes | React Native **0.86.3**, hermes-compiler **250829098.0.17** | 현재 PUBLIC selection이 전체 native/JS runtime closure를 보장하지 않음 |

선언 근거: `android/gradle/wrapper/gradle-wrapper.properties`, `android/build.gradle`, `android/settings.gradle`, 설치된 `@react-native/gradle-plugin`의 `gradle/libs.versions.toml`/`settings.gradle.kts`/`react-native-gradle-plugin/build.gradle.kts`, `react-native/gradle/libs.versions.toml`, `react-native/package.json`, `hermes-compiler/package.json`.

## 한정 cache 실측

관측 시각 약22:11 KST. 아래 지정 subtree만 파일 metadata로 조사했다. reparse는 순회하지 않았고 해당 subtree에서 reparse/hardlink0을 관측했다. 파일 내용 전수 해시나 metadata DB 해석은 하지 않았다. 수치는 논리 bytes이며 실제 다운로드 전송량이나 최종 후보 디스크 사용량이 아니다.

| 대상 상대 경로 | 파일 수 | bytes |
|---|---:|---:|
| `<OWNER_GRADLE_HOME>/caches/modules-2/files-2.1` | 738 | 533,344,173 |
| `<OWNER_GRADLE_HOME>/caches/modules-2/metadata-2.107` | 373 | 994,818 |
| `<TASK018_GRADLE_HOME>/caches/modules-2/files-2.1` | 1,324 | 803,973,784 |
| `<TASK018_GRADLE_HOME>/caches/modules-2/metadata-2.107` | 683 | 2,129,175 |
| `<TASK018_GRADLE_HOME>/wrapper/dists/gradle-9.3.1-bin/<distribution-id>/gradle-9.3.1` 추출 배포본 | 314 | 151,910,344 |
| **TASK-018의 위 세 집합 합계** | **2,321** | **958,013,303** |

wrapper 부모의 `.lck`/`.ok` marker는 추출 배포본314개에 포함하지 않는다. modules-2 상위의 `modules-2.lock`/`gc.properties`도 포함하지 않는다. TASK-017의 중복 cache를 추가 합산하거나 복사 후보로 제안하지 않는다.

확인한 주요 Maven coordinate는 다음과 같다. 이 목록은 **직접 관측한 일부**이며 최소 완결 graph 목록이 아니다.

| coordinate | TASK-018 해당 버전 파일 수 / bytes | 현재 소유자 cache |
|---|---:|---|
| `com.android.tools.build:gradle:8.12.0` | 3 / 12,990,475 | 존재 |
| `org.jetbrains.kotlin:kotlin-gradle-plugin:2.1.20` | 3 / 30,289,934 | 존재 |
| `org.gradle.toolchains.foojay-resolver-convention:org.gradle.toolchains.foojay-resolver-convention.gradle.plugin:1.0.0` | 1 / 715 | 부재 |
| `org.gradle.toolchains:foojay-resolver:1.0.0` | 3 / 330,730 | 부재 |
| `com.facebook.react:react-android:0.86.3` | 3 / 279,035,591 | 부재 |
| `com.facebook.hermes:hermes-android:250829098.0.17` | 3 / 112,358,038 | 부재 |

Expo plugin이 선언하는 Kotlin serialization1.9.24도 소유자 cache에서는 부재, TASK-018에서는 존재했다. 보존 cache에는 이전 AGP 버전 및 공개 Firebase library artifact 등도 섞여 있다. Firebase **공개 library**의 존재는 private client config나 자격증명 사용을 승인하지 않으며, cache 전부가 이번 graph의 필수 입력이라는 뜻도 아니다.

## cache 외 추가 실행기 결함

1. `task026Run.ps1`은 `gradle-launcher-9.3.1.jar`를 찾고 `debugPlan`은 `org.gradle.launcher.GradleMain`을 호출한다. 보존 배포본의 ZIP directory를 읽어 확인한 결과 이 class는 해당 launcher JAR에 **없고**, `lib/gradle-gradle-cli-main-9.3.1.jar`에 있다. 배포본의 `bin/gradle.bat`도 후자를 `java -jar`로 실행한다. 캐시만 공급해도 현재 launcher 선택은 고쳐야 한다. 이번에는 실행하지 않았다.
2. 설치된 JDK21의 존재만으로 RN plugin의 JDK17 toolchain이 해결되지 않는다. 자동 감지/다운로드를 끈 상태에서는 검증된 JDK17·21 설치 경로를 명시적으로 전달하는 설계가 필요하다. 이전 TASK-018 실행 기록에는 이 지정이 있었으나 현재 runner에는 빠져 있다.
3. `files-2.1` 디렉터리 하나의 존재는 오프라인 준비 완료 조건으로 충분하지 않다. artifact와 해석 metadata, plugin marker, Gradle distribution/JDK/SDK 및 실행 경계를 함께 확인해야 한다. source staging 전에 이 준비 상태가 미승인이면 차단해야 한다.

## 추가 승인 후 검토할 구체적 방안

우선 검토할 방안은 **기존 TASK-018의 지정 공개 입력만 새 후보로 독립 복사**하는 것이다. 새로운 다운로드를 우선 실행하는 제안은 아니다. 이번에는 복사/재사용을 수행하지 않았다.

- 복사 원본 후보: 위 TASK-018의 `files-2.1` **1,324개**, `metadata-2.107` **683개**, 추출 Gradle9.3.1 배포본 **314개**. 현재 관측 상한 총 **2,321개 /958,013,303bytes**. 승인된 원래 PUBLIC14,918개와 분리된 **추가 입력 승인**이 필요하다.
- 기존 PUBLIC copy의 1GiB 총량/단일16MiB ceiling을 이 추가 집합에 그대로 적용할 수 없다. 원래157,969,783bytes와 합하면1,115,983,086bytes(약1.039GiB)이며 React/Hermes AAR 등 큰 artifact도 포함된다. 기존14,918개 manifest의 한도를 완화하지 말고, 추가 승인에 별도 manifest·총량·개별 파일 상한·물리 복사 횟수/단계를 명시해야 한다. 후보 전체10GiB/디스크 여유 기준도 별도로 유지한다.
- 제안 목적지: `<APPROVED_CANDIDATE>/gradle-home/caches/modules-2/{files-2.1,metadata-2.107}` 및 `<APPROVED_CANDIDATE>/tools/gradle-9.3.1`. 현재 root는 만들지 않았으며, 이 제안 자체가 그 root의 생성·복사 허가가 아니다.
- 승인 및 실행 전에 정확한 상대 파일 manifest·SHA256·public provenance·size/nlink/reparse와 native 읽기/쓰기 격리를 검증해야 한다. 보존 원본은 읽기 전용으로 유지하고 새 사본은 독립 physical bytes로 만들어야 한다. 사용자 환경·gradle.properties/init.d·daemon·기존 build outputs/AAB/key·transforms/전체 cache root는 복사 대상에서 제외한다. metadata에 민감정보/비공개 출처가 섞였거나 source drift가 있으면 STOP.
- `modules-2`의 file store와 metadata를 같은 구조로 옮기는 방식은 [Gradle 공식 dependency cache 문서](https://docs.gradle.org/current/userguide/dependency_caching.html)에 설명돼 있다. 문서상 lock 및 gc.properties는 제외하고 호환 cache format을 사용해야 한다. 9.3.1 배포본 자체의 실행/전체 offline 해석은 여기서 검증하지 않았다.
- 현재 설치 JDK17/21·SDK36/build-tools36/NDK27.1/CMake3.22.1은 별도 파일 복사 없이 승인된 read-only toolchain으로 사용하는 방향을 검토할 수 있다. 경로·버전·fingerprint와 child write containment 확인이 선행돼야 한다. 이전 cache를 writable GRADLE_USER_HOME으로 직접 가리키는 방식은 보존 의무와 충돌하므로 제안하지 않는다.
- 필요한 최소 module 집합을 현재 읽기만으로 정확히 줄여 증명하지 못했다. 위2,321개는 관측된 준비 후보의 상한이지 build closure 또는 최종 승인 목록이 아니다. 기존 성공 TASK-018과 같은 주요 버전이 있어 유력한 로컬 준비원이라는 **추론**이며 전체 신규 PUBLIC manifest의 offline 실행 가능성은 아직 미검증이다.

기존 cache의 공개 출처/무결성을 입증할 수 없거나 빠진 artifact가 있으면 별도 다운로드 승인이 필요하다. 선언된 원천은 Gradle wrapper의 `https://services.gradle.org/distributions/gradle-9.3.1-bin.zip`, Google Maven(`google()`), Maven Central(`mavenCentral()`), Gradle Plugin Portal 및 `https://www.jitpack.io`다. 각 repository가 이번 build에서 실제 어떤 artifact를 제공했는지 전수 attestation은 하지 않았다. 네트워크 취득 경로를 택하려면 정확한 coordinate/URL/SHA·수량/전송량·저장 위치를 추가로 확정해야 하며, **현재 자료만으로 다운로드 크기를 확정할 수 없다**. 새 다운로드는0회다.

## 현재 결정

**OFFLINE_PREPARATION_NOT_AUTHORIZED / DEBUG_NOT_READY.** 원래 PUBLIC copy 한 번을 소진해도 위 입력은 생기지 않는다. 캐시 준비 승인·검증 및 launcher/JDK 지정 결함 해소 전에 PUBLIC staging/Debug를 실행할 이유가 없다. 별도의 native child 실패 진단 결과도 통과해야 한다. 실제 Gradle/서명/Play/운영 권한은 확대하지 않는다.

관측 요약 증거(기존 관측값 직렬화, 재스캔 없음): `artifacts/task-026-offline-feasibility-7618695237c94b4dab73c639ab40dd9e/observation-summary.json`, SHA256 `30611dc228922ccfb0faa024fb4f15c387645ce7c1f06009733b0fd0de201591`. 파일은 ignored 로컬 증거이며 GitHub에 원시 자료로 게시하지 않는다.

## 추가 승인 후 파일별 감사 — 2026-11-01 / REVIEW

위의 미승인 상태와 metadata-only 수치는 과거 기록이다. 승인 `706ac7c155c6c8fc94bc4f858499ef942eb6b959`에 따라 지정된 TASK-018 세 subtree만 읽기 전용 감사했다. **조건부 복사 권한은 확보됐지만 PUBLIC provenance를 입증하지 못해 복사0회 / STOP_PUBLIC_PROVENANCE_NOT_PROVEN**이다.

| 고정 subtree | 파일 | bytes | SHA/identity 결과 |
|---|---:|---:|---|
| Gradle9.3.1 추출 distribution | 314 | 151,910,344 | 파일별 SHA256 및 재대조 일치 |
| modules-2/files-2.1 | 1,324 | 803,973,784 | 동일, SHA1 content-address도 일치 |
| modules-2/metadata-2.107 | 683 | 2,129,175 | 파일 SHA 일치, binary 의미·출처는 미확정 |
| 합계 | **2,321** | **958,013,303** | hardlink/reparse/source drift0 |

전체 파일별 상대경로·size·SHA256·identity·공개성 분류를 새 ignored manifest에 기록했고, 두 번째 전수 SHA 재대조도2,321개 일치했다. Maven 디렉터리 SHA1 표기는80개에서 선행0을 생략하므로 정규화 후 content-address와 일치했다. 이는 내부 무결성 일치이며 공개 원본 bytes의 외부 증명은 아니다.

민감 패턴 검사는 원시43,694,848bytes에 한정했다.1,903개는 원시 내용 전체, 큰 binary/archive418개는 앞64KiB를 검사했다. **metadata683개의 완전한 버전별 해석과 압축 내부 전체 검증은 하지 못했다.** 처음 시작한 제한 없는 ZIP 내용 검사는 그 감사 프로세스만 중단했고 코드·진행/중단 기록을 보존했다. 최종 bounded 감사는 해당 부분 결과를 성공으로 재사용하지 않는다.

Maven POM 한 파일에 Unix 경로 형태의 패턴 후보1개가 있으나 개인정보/자격증명으로 확정하지 않았고 내용은 공개하지 않았다. resource metadata에서 관측한1,419개 URL 호스트는 Maven Central711·Google Maven604·Gradle Plugin Portal104개로 모두 지정 공개 호스트였다. 그렇더라도 모든 cache 파일과 공개 배포 bytes를 연결하는 attestation은 **0개**이며, 알려진 패턴이 없다는 것만으로 비밀정보 부재를 증명할 수 없다. 불명확한 파일을 제외해 PASS 목록을 만들지 않았으며 전체 복사를 차단했다.

최종 증거:

- `artifacts/task-026-cache-audit-706ac7c/manifest-final.json`: **2,105,931bytes**, SHA256 `dfa1b0fc2af299d3c7d8a21c5c6575daee84f2fb358ce3e955d756e8b69ca225`.
- `artifacts/task-026-cache-audit-706ac7c/summary-final.json`: **2,811bytes**, SHA256 `10e7a00ed6cbc51dc9314038c70213363ac16648f4ba213ec69c468e78e3fba2`.

실행기 결함은 구현 `75630103e6abc084d646bf8997bd753abda284e4`에서 후보 내부 Gradle CLI JAR의 `java -jar`, 명시적 JDK21 runtime/JDK17 toolchain, 자동 감지·설치OFF 및 별도 캐시 복사 receipt 검사로 교정했다. 코드/합성 테스트 범위이며 실제 Gradle 실행은0회다. Run 모드는 전체 사전 검사·복사 연결이 검증될 때까지 차단돼 있다.

재개에는 이번 캐시의 미해석 metadata·압축 내용·공개 출처를 입증하거나, 별도로 검토·승인된 공개 입력 취득 계획이 필요하다. 기존 후보의 출처가 불분명하다는 이유로 다운로드·다른 cache/root로 자동 대체하지 않는다. 파일별 고정값과 크기가 있는 이 **감사 manifest는 staging GO 증거가 아니다**. 추가 native1회도0xC0000142로 실패했으므로, 캐시 공개성만 해소돼도 곧바로 ACL/복사/빌드를 시작할 수 없다. 현재 **DEBUG_NOT_READY**, 실제 앱/캐시 복사·Gradle·키 생성0회다.
