# TASK-021 결과보고서

**REVIEW — BLOCKED_INPUT_CLOSURE.** O(N²) 경로 충돌 검사를 개선하고 실제 공개 입력의 메타데이터·선택 SHA를 조사했다. 입력 목록은 아직 실제 staging에 사용할 수 없다. **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지.

- 구현·집중 테스트·조사 문서: **`852e6c83b7e94d98656f3d0b67e1ec2805b3541d`**.
- 원격 READY 기준 `7471dbdbe08c84bf9737ebde1f2a6565aa92f7a5`, clean fetch/ff-only 후 수행.
- 실제 모델 GPT-6.1 Sol. 권장 High 추론 수준은 독립 확인하지 않았다. 하위 에이전트 미사용.

기존 stager의 경로를 매번 전체 순회하던 부분만 변경했다. case-fold 정렬·중복 확인 후 Set에서 각 ancestor를 조회한다. 중간에 punctuation 경로가 끼어도 file-prefix 충돌을 잡으며 기존 경로/비밀/크기/링크/CLI·외부 scope 보호는 유지했다. `validatePublicPaths`는 FS 접근 없는 검사 함수이고 실제 stage도 동일 함수를 사용한다. allowlist나 상한을 넓히지 않았다.

30,000개 shuffled 경로에서 정렬 비교406,014회·ancestor 조회60,000회,51.3766ms,heap delta4,359,512bytes였다. 종전 pairwise 모델449,985,000회와 비교한다. 시간만으로 합격 처리하지 않고 비교 횟수 상한과 충돌 정확성을 시험했다. 3만 디스크 파일 생성은 없다.

공개 입력 최종 관찰은 **28,837 files / 495,558,053 bytes**(source471/dependency28,366), 선택 hash481파일/6,678,662bytes다. metadata manifest SHA는 `0e71ef2cd5501c7e7f20e4c470f6a51a24dd8a5c5778277ad0e7b16818c2cf19`이며 로컬 ignored 경로만 보존했다. 전체 dependency를 hash하거나 복사하지 않았다. 자세한 분류·수용/거부 분포와 원인·과거 수치 차이는 [INPUT-CLOSURE](TASK-021-INPUT-CLOSURE.md), 검사 명령/로그 hash·요약은 [VALIDATION](TASK-021-VALIDATION.json)을 따른다.

**주요 blocker:** Windows Hermes DLL27,534,336bytes의16MiB 초과, RN Gradle `.kts`/SQLite `.aar`·checksum 등 현 allowlist 거부, 상대경로180자 초과6개(최대199자, Android header 포함). 거부8,233개에는 불필요 문서/iOS/map도 있어 전부 필수 입력이라고 하지 않는다. 선택 hash 외의 dependency bytes 출처와 전체 Metro/native dynamic closure는 미검증이다. 추가 공개성/필수성 분류 없이 포괄 허용하지 않았다.

초회 조사와 잘못된 publication 경로를 쓴 중간 조사에서는 SQLite Maven25개가 누락됐다. 현재 package 구조와 TASK-018 공개 기록을 대조해 정확한 publication 경로만 최종 audit helper에서 보완했다. 최종25개/3,841,873bytes이며 제품 deny 변경은 없다. raw 과거 조사도 보존했고 최종 manifest만 채택했다. 실제 소스8개 보호 hash는 TASK-020과 동일했다.

## 검증

**3개 고유 Jest 파일 / 25 PASS / 0 FAIL / 2 SKIP**. 신규 메모리 경로11개 + 기존 실제 합성 staging9개 + wrapper AST5개다. 과거 수치를 합산하지 않았다. junction/hardlink는 현재 새 fixture 생성 probe에서도 EPERM이므로 실제 해당 시험2개 SKIP이며 권한 상승·mock 통과로 전환하지 않았다. 실제 file symlink 거부는 실행됐다.

기존3파일/107bytes stage·hash/identity·exclusive claim·partial 실패·worker 경쟁·비밀 getter 거부를 변경된 제품 코드로 재실행했다. 새로운 fixture만 사용했고 TASK-020 기존 fixture/partial은 조사·수정하지 않았다. wrapper Build/VerifyConfig는 실행 없이 AST로 무조건 NO-GO를 확인했다.

`npm run workspace:check`, `npx.cmd --no-install tsc --noEmit`, 변경 CJS·audit helper `node --check`, `git diff --check` 통과. Jest는 파일별 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <file> --no-cache --cacheDirectory=<새 task cache> --testTimeout=30000 --json --outputFile=<새 JSON>`로 실행했다. 부모 PowerShell이 Node 시작 전에 환경을 비우고 fresh TEMP/npm 설정을 적용했다. 앱 전체 테스트/Expo 온라인 검사는 실행하지 않았다.

실제 외부 staging·Release build·sign/upload **0회**. 실제 설치 dependencies는 metadata/선택 공개 읽기만 했으며 Gradle/dry-run, APK/AAB/보존 cache, private key/DPAPI/Firebase·SDK/기기/계정/고객자료·운영/결제/AI/RTDN에 접근하지 않았다. 새 helper·raw manifest·검증 로그는 `artifacts/task-021-inputs-01`에 보존했다. 자동 정리·다운로드·설치는 없다.

입력 closure가 확정되지 않아 실제 staging1회의 owner 승인을 이번 결과로 요청하지 않는다. 다음에는 구체적 Windows compiler/Gradle/Maven/장경로 파일의 필요성과 공개성을 분류하고 최소 규칙/상한 변경·시험·파일별 manifest를 검토해야 한다. 외부 ancestry/ACL/reparse/경쟁·실 서명/Firebase·Play88·법률/운영/실거래 gate도 남아 있다. REVIEW를 제출하고 다음 TASK를 시작하지 않는다.
