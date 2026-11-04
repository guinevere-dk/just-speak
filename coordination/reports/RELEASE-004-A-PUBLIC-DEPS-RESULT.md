# RELEASE-004-A-PUBLIC-DEPS 결과 — REVIEW

2026-11-04 KST. **A_PUBLIC_INPUTS_BLOCKED / AAB_READY=false / WRAPPER_BINDING_BLOCKED.** 공식 원본과 대조한 공개 입력 일부는 실제 준비했지만 전체 Node/Maven 의존성 집합은 미완료다. 고정 wrapper가 격리 입력을 읽는 승인된 연결 경로가 없어 추가 대량 취득을 중단했다. 빌드·서명 실패가 아니며 Gradle/AAB/키 복호화/기기 설치는 모두 0회다.

## 기준과 변경

- [공개 의존성 승인서](RELEASE-004-A-PUBLIC-DEPS-AUTHORIZATION.md)와 RELEASE-004 마지막 섹션을 원격 `889d7d797fe8fa1b93a2780ddd7bb4c4c950ca7a`에서 확인. clean fetch/ff-only 및 workspace 검사 정상.
- 고정 앱: `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`, com.justspeak.app / 1.1.9(88). 준비 전·후 HEAD와 clean 상태 확인.
- lock SHA256: `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`. 고정 앱·canonical·이전 선택 manifest의 lock이 동일하다. 이전 a217d7f source manifest 전체를 v88 source로 재사용하지 않았다.
- 제품 구현 변경 없음. 최초 manifest 커밋634ca1e 이후 독립 리뷰로 Gradle cache 여부 및 패키지 경로/버전 필드 이름만 명확히 했다. payload 변경 없음. 최종 공개 manifest 증거 커밋: **`057bd63cd15c29efb7a92e065679b83c36695b07`**.
- [파일별 공개 manifest](RELEASE-004-A-PUBLIC-DEPS-MANIFEST.json), 본 결과, CURRENT REVIEW만 Git 변경. 원본 소스/기존 cache/signing wrapper·policy·owner home 수정 없음.
- 사용자 권장 GPT-6 Astra / Ultra로 두 독립 검토 에이전트를 지정했다. 부모 런타임 모델 ID 확인/전환은 주장하지 않는다.

## 실제 준비한 입력

새 격리 위치는 workspace 상대 `artifacts/release-004-a-public-deps-0e632c59-20261104`다. 기존 leaf가 없고 상위 경로에 reparse/link가 없는지 확인했다. 모든 출력은 배타적 생성으로 만들었고 덮어쓰기·hardlink·junction·symlink 공유를 하지 않았다.

| 입력 | 출처 및 검증 | 실제 결과 |
|---|---|---|
| Gradle9.3.1 ZIP | 공식 HTTPS 배포처 및 공식 SHA256 | **137,037,885bytes**, 일치 |
| Gradle 추출 배포본 | 검증 ZIP의 상대경로/중복/크기/링크 차단, 추출 후 파일별 SHA/size/nlink 확인 | **314파일 /151,910,344bytes**, 준비 완료 |
| RN0.86.3 tarball | 고정 lock의 공식 npm URL 및 SHA512 SRI | **3,927,753bytes**, 일치. lifecycle/설치 실행 없음 |
| RN 선택 파일 | 공식 tarball과 일치하는 canonical 설치 cache 파일의 복사 전·후 SHA/size/identity·nlink 확인 | **3,594파일 + LICENSE 1파일 =3,595파일 /15,696,719bytes**, 독립 물리 복사 완료 |
| 전체 Node/Maven closure | 아래 미완료 범위 | **미완료**, 준비 완료로 판정하지 않음 |

공개 payload 합계는 압축파일2개 포함 **3,911파일 /308,572,701bytes**다. Gradle과 RN 선택 부분의 검증 성공은 전체 `A_PUBLIC_INPUTS_STAGED_AND_VERIFIED`나 AAB_READY를 의미하지 않는다. 앱 소스·기존 AAB·사용자 자료는 staging하지 않았다.

공식 출처:

- [Gradle9.3.1 배포본](https://downloads.gradle.org/distributions/gradle-9.3.1-bin.zip), [공식 SHA256](https://downloads.gradle.org/distributions/gradle-9.3.1-bin.zip.sha256): `b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06`.
- [RN0.86.3 tarball](https://registry.npmjs.org/react-native/-/react-native-0.86.3.tgz): SHA256 `04e0ef4284ef9e2fb94075b0f98c6371d12ea1b31c2e42540a900a1e86ea46f5`, 고정 lock의 SHA512와 실제 bytes 일치. 전체 SRI는 manifest에 기록.
- 공식 Gradle의314개 파일 SHA가 과거 TASK-026 감사 manifest의314개 SHA와도 일치했다. 현재 과거 cache 전체를 다시 읽거나 복사한 것은 아니므로 현재 cache 전체 무변경/공개성을 새로 입증했다고 주장하지 않는다.
- 기존 RN 원본3595개는 복사 직전·직후 SHA 및 identity/mtime/size/nlink가 동일하고 목적지는 다른 물리 파일이다. 검사 범위 밖 전체 cache·개인 입력의 전수 해시는 수행하지 않았다.

## 미완료 범위와 단일 blocker 목록

1. **WRAPPER_BINDING_BLOCKED:** 고정 `scripts/buildAndroidPlayBundle.ps1:1–14`에는 dependency/source/home 인자가 없다. `:16`은 script 위치로 source root를 결정하고, `:77`은 caller의 GRADLE_USER_HOME을 표준 owner home으로 덮어쓴다. `:80,97`은 고정 source의 gradlew를 실행한다. wrapper properties는 distribution/ZIP 모두 그 home에 결합한다. 따라서 이번 별도 stage의 Gradle/Node를 그대로 읽지 못한다.
2. **NODE_AND_MAVEN_CLOSURE_INCOMPLETE:** 이전 Node graph482 locations 중 선택은470 locations/14,449파일이었다. RN 자체3594개 이외 기존 선택 **10,855개**의 공식 byte attestation·격리 복사는 미완료다. 필수 `lodash.debounce@4.0.8`와 `lodash.throttle@4.1.1`은 graph에 있지만 과거 선택 파일0개로 누락돼 있었다. 다른 플랫폼 lightningcss 옵션10개와 optional unresolved edge18개도 전체 실행 그래프 검증에 포함되지 않았다. React Android/Hermes/Foojay 및 필요한 Maven 전이 artifact는 이번 단계에서 취득·복사하지 않았으며 release variant의 정확한 전체 폐쇄 집합은 미검증이다.
3. **PROTECTED_FIREBASE_BINDING_UNKNOWN:** Alpha87 경로 부재·과거 후보 현행 binding 미검증은 기존 결과 그대로다. 이번 공개 준비 권한으로 private 내용·해시를 읽지 않았다.
4. **PRIVATE_CHILD_LOG_BOUNDARY_UNKNOWN:** wrapper는 보호 입력을 Gradle 전에 복호화하고 자식 환경을 상속한다. 기존 로그는 plaintext password만 치환하며 개인 경로 전체를 정제하지 않는다. 이번 단계에서 실행해 시험하거나 정책을 바꾸지 않았다.

`NativeBuildStagingDirectory`는 앱 CMake staging만 지정하며 dependency home 대체가 아니다(`android/app/build.gradle:91–96`). Node/Expo/RN은 `android/settings.gradle:4–17`, `android/app/build.gradle:15–23`에서 source의 rootDir 기준으로 해석한다. USERPROFILE 가장·JAVA_OPTS/GRADLE_OPTS 주입·원본 cache 보충·symlink·wrapper 복제/수정은 승인된 연결 경로로 사용하지 않았다. canonical의 후대 wrapper 차단도 유지한다.

두 독립 검토는 binding 불가와 과거 Node 선택의 불완전성을 각각 확인했다. Gradle 준비 스크립트도 실행 전 독립 검토했다. wrapper 제약이 확정된 상태에서 나머지 수백 패키지·Maven cache를 대량 취득해도 AAB_READY를 바꿀 수 없으므로, 검증된 위 부분만 보존하고 종료한다. **남은 공개 의존성이 준비됐다는 뜻이 아니며 후속에서 반드시 완료해야 한다.**

## 관측 보정과 검증 한계

- 첫 RN 비교는 경로 prefix만으로3605개를 선택해 nested `commander`의11개까지 부모 RN tarball과 비교했다. 이11개는 별도 package로 검증해야 하므로 RN 원본 불일치가 아니다. 최초 receipt는 보존하고 package 소유 범위를 바로잡아 RN3594개 일치를 확인했다. 별도 LICENSE도 공식 원본과 대조해 복사했다. commander11개는 준비·성공 집계에 넣지 않았다.
- 첫 공식 Gradle checksum 웹 미리보기는 octet-stream을 표시하지 못했다. 동일 공식 URL을 일반 HTTPS로 읽어64bytes 체크섬을 확보했다. 파일 버전·해시 변경이나 비공식 mirror fallback은 없었다.
- 준비용 Python은 설치된 표준 라이브러리의 HTTPS/hash/ZIP/tar/파일복사만 사용했다. Gradle/Java/native/npm lifecycle 실행은 하지 않았다. ZIP 경로·중복·링크·용량 제한, 새 파일 배타적 생성과 복사 SHA 검사를 적용했다.
- manifest JSON의3909개 추출/복사 파일 및 압축2개 합계, 링크·민감정보 패턴·정적 코드 근거·Git diff를 확인했다. 소스 변경이 없어 전체 tsc/Jest/Expo·기존 TASK 합성 테스트를 반복하지 않았다.
- 소스와 기존 cache를 쓰는 경로를 사용하지 않았고 선택 RN 원본만 전후 검증했다. 보호 key/Firebase·다른 cache의 실제 전후 내용은 읽지 않았으므로 전수 불변 증거로 과장하지 않는다.

## 저장공간·실행 횟수

- 준비 전 C 볼륨 여유 **69,425,647,616bytes**, manifest 생성 시 **69,091,786,752bytes**. 감소에는 파일시스템/다른 활동이 섞일 수 있어 payload bytes와 같다고 단정하지 않는다.
- 격리 stage: local receipt4개 포함 **3,915파일 /310,649,616bytes**. 별도 local 준비 helper2개의 상대경로/bytes/SHA도 공개 manifest에 기록했다. 신규 실패/중간 판정 receipt를 삭제하거나 성공으로 덮어쓰지 않았다.
- 공식 보고/manifest 및 후속 참조 증거는 C등급으로 보존한다. 부분 준비 입력도 후속 검토에 필요하므로 자동 정리하지 않는다. 기존 파일 삭제0/확보량0. 전수 디스크 재귀 스캔은 하지 않고 새 task 영역만 집계했다.
- **Gradle 실행0 / AAB 빌드·서명0 / 키·DPAPI·Firebase 내용·해시/복호화0 / 기기 설치0 / npm lifecycle0 / owner home 변경0 / 기존 cache 쓰기0 / 기존 자료 삭제0.**
- B DB/키/backup/restore0, TASK-026/028 재개0, Play 탐색/업로드/게시0, Render/실결제/유료 AI0. 기존 AAB 최대1회 승인은 시도0/소진0이다.

**REVIEW / A_PUBLIC_INPUTS_BLOCKED / WRAPPER_BINDING_BLOCKED / AAB_READY=false / TRACK_B_HOLD / TASK-026 HOLD / TASK-028 HOLD / PRODUCTION_NO_GO.** 다음 실행기 수정·키 확인·빌드·추가 취득을 자동 시작하지 않는다.
