# TASK-021 공개 입력 조사

**BLOCKED_INPUT_CLOSURE.** 경로 검사 성능은 개선했지만 실제 공개 dependency 전체를 현 stager로 복제할 수 있다는 조건은 충족하지 못했다. 실제 외부 staging/빌드/서명은 실행하지 않았다.

조사 source HEAD는 `7471dbdbe08c84bf9737ebde1f2a6565aa92f7a5`다. Git ls-tree의 추적 앱 entry/src/assets/Android·공개 helper와 package-lock에 등록된 현재 설치 최상위 package를 대상으로 했다. Git source에는 blob ID와 현재 파일 SHA를 구분해 기록했다. lock SHA256은 `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`이다. 앱/lock/Gradle/wrapper 등 기존 보호8파일 hash도 TASK-020과 동일했다.

현재 canonical 배포 파일의 상대경로·size/nlink/link 여부부터 확인했다. 숨김 파일·자격/비밀/DB/음성·generated/cache는 내용 읽기 전에 제외했고 링크를 따라가지 않았다. SHA는 추적 공개 source, 이름을 고정한 RN/Expo package metadata·Gradle/Metro 구현 및 공개 SQLite Maven POM에만 계산했다. 패키지 실행·전체 node_modules hashing은 하지 않았다. raw 목록은 Git에 넣지 않는다.

| 관찰 | 최종 수치 |
| --- | ---: |
| 공개 후보 메타데이터 | 28,837 files / 495,558,053 bytes |
| 추적 공개 source / dependency 후보 | 471 / 28,366 files |
| SHA 계산한 명시 공개 파일 | 481 files / 6,678,662 bytes |
| stager publicPath 수락 / INPUT_REJECTED / PATH_REJECTED | 20,604 / 8,167 / 66 |
| 상대경로 최대 / 180자 초과 | 199 / 6 files |
| 16MiB 초과 | 1 file |
| 후보 prefix38자+separator 가정, 240자 초과 | 0 (generated/native 경로는 미포함) |
| 설치 최상위 lock package / 없는 항목 | 657 / 11 (11개 모두 lock의 optional=true) |
| 공개 SQLite Maven publication | 25 files / 3,841,873 bytes |

manifest: `artifacts/task-021-inputs-01/audit-complete/metadata-manifest.json`, SHA256 **`0e71ef2cd5501c7e7f20e4c470f6a51a24dd8a5c5778277ad0e7b16818c2cf19`**. 이는 metadata와 선택 SHA의 manifest이며 전체 파일의 byte provenance 증명은 아니다. 로컬 `summary.json`, 조사 helper `audit-complete.cjs`와 실행 로그도 보존했다. 요약·도구 hash는 TASK-021-VALIDATION.json에 있다.

## 실제 불일치와 보류

- `node_modules/hermes-compiler/hermesc/win64-bin/icudt64.dll`은 **27,534,336 bytes**, 파일당16MiB를 넘고 현재 확장자 허용목록에도 없다. `build.gradle`은 hermes-compiler의 Windows 실행기를 선택하므로 Windows compiler 배포 입력을 고려해야 한다. 이 DLL의 실제 runtime 의존성까지 실행 검증한 것은 아니다. 단순 확장자 전체 허용으로 처리하지 않았다.
- RN 포함 Gradle build의 `@react-native/gradle-plugin/{build,settings}.gradle.kts` 및 하위 plugin `.kts`, SQLite publication의 `.aar`/`.md5`가 현 allowlist에서 거부된다. 명확한 빌드 관련 범주다. 나머지 거부에는 README/map/iOS 파일 등 비필수 후보도 포함되므로 **8,233개 모두 필수 누락이라는 뜻은 아니다**.
- 180자 초과6개는 React Native C++/ObjC 경로다. 이 중 Android scrollview descriptor header도184자여서 전부 iOS 불필요 파일로 제외할 수 없다. 예상 short prefix의 현재 파일은240자 이내지만 향후 generated/CMake 경로는 미확인이다.
- 현재 stager는 `scripts/androidIsolatedQa.cjs`, `.init.gradle` 등 과거 공개 입력 helper도 거부한다. 실제 Release에서 이 helper를 반드시 복제해야 하는지는 entry/settings의 정적 경로와 별도 분류해야 한다. 전체 Metro 동적 import·native asset closure는 이번 검사로 확정하지 않았다.
- 공개 `expo.modules.sqlite`는 DB가 아닌 publication 디렉터리다. 초회 metadata 필터가 이를 DB suffix로 제외했고, 경로를 잘못 가정한 중간 재조사도0건이었다. TASK-018의 공개 manifest와 현재 package 디렉터리를 대조해 실제 `expo-sqlite/local-maven-repo/host/exp/exponent/expo.modules.sqlite`만 명시적으로 보완한 최종 조사에서25개를 확인했다. 제품 deny 규칙 변경은 없다.

TASK-018의 source472/dependency28,968와 현재471/28,366은 동일한 선택 목록이 아니다. 이번에는 공개 synthetic 음원도 읽지 않았고(source1개 차이), metadata 조사에서 숨김/비민감 확정 불가 항목179개와 generated 디렉터리29개를 선제 제외했다. 서로 다른 필터의 디렉터리 단위 제외 숫자를 파일 차이602개와 일대일로 배분하지 않는다. 신규 파일·설치 손상/동일성도 이 차이만으로 단정할 수 없다. publication25개는 기존 기록과 크기까지 일치하며, 그 사실을 전체 dependency 동일성으로 확대하지 않는다.

## 최소 변경과 다음 조건

직접 수정은 O(N²) 충돌 검사 제거뿐이다. case-fold 경로 정렬로 중복을 확인하고 전체 경로 Set에서 각 slash 앞의 ancestor를 조회해 file/directory prefix 충돌도 찾는다. 단순 인접 prefix 비교는 `a.ts, a.ts-x.ts, a.ts/b.ts` 순서에서 놓칠 수 있어 이 반례를 시험했다. 경로 길이180 상한 아래에서 O(N log N + 총 경로 문자수), 공간 O(총 경로 문자수)다.

30,000개 shuffled 경로에서 정렬 비교 **406,014회**, ancestor 조회 **60,000회**, **51.3766ms**, heap delta **4,359,512 bytes**를 기록했다(Node24.15.0). 기존 pairwise 모델은449,985,000회다. 시간/heap은 한 실행 관측값이고 GC에 민감하며 합격 기준은 비교/조회 횟수 상한과 정확성이다. 디스크에3만 파일을 만들지 않았다.

안전한 실제 입력 목록이 확정되지 않아 이번에 다음 staging 실행을 요청하지 않는다. 재개에는 Windows Hermes 실행기/DLL, RN Kotlin Gradle scripts, SQLite AAR/checksum, 장경로 header별 공개성과 필요성을 검토하고 최소한의 규칙/상한 변경·부정 검증 및 전체 선택 manifest를 확정해야 한다. source/dependency 합계는1GiB/50,000 상한 이내였지만 그것만으로 실행할 수 없다. 외부 root/ACL/reparse/경쟁·Release graph·서명/Firebase·Play88·법률/운영/실거래는 모두 미검증이다. `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER` 유지.
