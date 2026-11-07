# LOCAL-AAB88-RUNNER-02 — REVIEW / BLOCKED_REVIEWED_MANIFEST

**결론: 기존 runner 경로 유지. 새 runner/앱 계약 변경은 현재 근거로 필요하다고 판정할 수 없다.** 동결 runner의 첫 미충족 공개 입력은 실행용 reviewed manifest다. 코드 변경0, 빌드/서명0이며 AAB_READY=false / PRODUCTION_NO_GO다.

기준은 clean ff-only 동기화한 `c118df46b81c20dd9c15b298a30645e4719f3908`. 앱은 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner는 `b48b187cc959e177dea71d8363c3daacdee7bfad`. AGENTS/PROTOCOL/CURRENT, RELEASE-004 승인·결과, PATH-01 결과/검토, TASK-018/019/025 결과 및 고정 소스를 대조했다.

**A. QA helper2개가 실제 release 필수인가: NO(추적된 경로 기준).** 앱/runner의 scripts·android·package.json에서 `androidIsolatedQa`/`androidPlayPreflight` 참조 검색은 모두0건이다. 실제 wrapper는 `playIsolatedPreflight.ps1`을 호출한다. helper 부재는 협업 `androidPlayPreflight.cjs`/fixture launcher의 문제이며 실제 signing runner 첫 차단으로 이전할 수 없다. PATH-01의 source/control 변경 제안은 이 runner의 필수 조치로 재사용하지 않는다.

**B. 실제 wrapper가 Build를 무조건 막는가: NO.** [동결 wrapper L48–54](https://github.com/guinevere-dk/just-speak/blob/b48b187cc959e177dea71d8363c3daacdee7bfad/scripts/buildAndroidPlayBundle.ps1#L48)는 명시 isolated 입력·5flags·Build·88·ARM64 조건부 경로다. 협업 wrapper L26의 무조건 NO_GO와 별개다. [source 검사 L148–157](https://github.com/guinevere-dk/just-speak/blob/b48b187cc959e177dea71d8363c3daacdee7bfad/scripts/playIsolatedPreflight.ps1#L148)는 runner branch/HEAD 및 앱88 대비8제어파일 allowlist를 사용한다. 실제 Git diff8개와 allowlist가 정확히 일치했다. **ExpectedSourceSha는 b48 runner HEAD, baselineSha는0e 앱**이다. 실제 worktree branch/clean/runtime 통과를 실행해 확인한 것은 아니다.

| 고정 Git blob | object SHA1 |
|---|---|
| b48 wrapper | `6f824eddaeb476104fc3d091f594436a40c3ef32` |
| b48 playIsolatedPreflight.ps1 | `33846c76caa2edf0cf69eb99d6440be8f44f3199` |
| b48 playWindowsJob.cs | `ab4123f68306588300ae484413307dcda43ba785` |
| 앱0e / 협업c118 wrapper | `ece8bfe6edcbc75e0e3fb3003a880d39abb601c6` / `4a564ddaf78a1e0957311f285e4dfc67c2b5ad06` |

**C. 첫 real blocker: PUBLIC_REVIEWED_MANIFEST_NOT_AVAILABLE.** [L334–345](https://github.com/guinevere-dk/just-speak/blob/b48b187cc959e177dea71d8363c3daacdee7bfad/scripts/playIsolatedPreflight.ps1#L334)는 `<RepoRoot>/artifacts/release-004-isolated/public-dependencies.json` 및 고정 gradle/native 경로를 요구하고, 파일 존재·외부 expected digest·schema1·`review=REVIEWED_OFFLINE_CLOSURE`·sourceSha=b48·baselineSha=0e·runner branch·Gradle9.3.1·lock/systemCmd hash를 검사한다. 협업 root와 명시된 기존 runner worktree에서 이 공개 파일의 정확한 조상을 링크 추적 없이 확인했고 두 곳 모두 `release-004-isolated`부터 부재했다. 이 worktree를 b48 실행 root로 인증하거나 변경하지 않았다.

| 기존 공개 입력 | 실제 대조 / 사용할 수 없는 이유 |
|---|---|
| TASK-025 원본 public-manifest.json | 14,918파일,2,801,530bytes, SHA256 `f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910` 일치. sourceSha=a217d7f…; 키는 sourceSha/files뿐이고 root별 node/gradle/tools·review/source 계약이 달라 직접 사용 불가 |
| [CLOSURE 공개 기록](RELEASE-004-A-CLOSURE-PUBLIC-MANIFEST.json) | 734,710bytes, SHA256 `340121382ae3145a67feb346a656b0bbd94b1805140c05636892fc1de6e16cc1`. b48/0e 결속은 있으나 review=BLOCKED_PUBLIC_CLOSURE, files/node/maven/mavenRoots 전부 빈 배열. 실행용 reviewed closure 아님 |

이는 **올바른 isolated 인자/초기 환경을 전제로 한 첫 미충족 파일 입력** 판정이다. wrapper/Preflight를 실행해서 얻은 최초 예외코드가 아니다. 잘못된 인자/환경은 그보다 앞서 INPUT/PATH/ENVIRONMENT로 거부될 수 있다. 실제 제어 순서는 manifest → 환경/cmd → public inventory·도구/Gradle ZIP → Job 기반 Git source 검사 → Node/Maven closure → 출력 충돌 → 보호 경로 metadata → wrapper의 실제 키/DPAPI 읽기(L88–97) → Gradle/서명이다. 도구·SDK·native/쓰기·Firebase·실 AAB는 아직 미검증이다. `aab88_public`의 BOM/POM/variant 수정은 b48에 import되지 않았고 자동 적용되지 않는다. 특히 b48 Maven 검사의 parent/variant 제약(L307/317)은 후속 검증 대상이지 현재 미실행 성공이 아니다.

**D. 다음 최소 작업1개:** 기존 공개 영수증을 재사용해 **b48의 고정 root/schema에 맞는 실제 완결 manifest를 준비·검증하는 한 단위**다. sourceSha=b48/baselineSha=0e, lock·파일별 hash·공개 출처·node/gradle/tools 물리 위치·npm/Maven 선택 관계와 외부 manifest digest가 필요하다. 빈 목록이나 BLOCKED의 review 문자열만 바꾸면 안 된다. 기존 파일 재다운로드/전체 재해시·복사, 새 runner/앱 수정, Gradle/비밀 실행 승인을 함께 요청하지 않는다. 결속 불가능한 실제 항목이 나오면 그 항목으로 STOP한다. 그 입력이 확보되어도 후속 preflight/보호 관문을 통과하기 전에는 기존 AAB 승인0/1을 사용할 수 없다.

검증: 실제 Git blob/8diff 비교·참조 검색·기존 JSON schema/hash/정확한 public manifest 부재 확인 PASS, 고정 PS2개 AST parse PASS(호출0), workspace:check PASS(1.1.9/88), `npx.cmd --no-install tsc --noEmit` exit0, 최종 diff/비밀 검사. 177 fixture 시험은 재실행·합산하지 않았다. 새 코드/계획/fixture/manifest 생성0; 새 보고서·CURRENT만 C등급 보존하며 기존 cache/data 삭제0·확보0, 볼륨 변화 미측정이다. 보호 경로는 조회하지 않았다. CI/Gradle/전체 staging·캐시 복사/다운로드/P12·DPAPI·Firebase/서명·AAB·기기/운영0, AAB 승인0/1 미소진, HG02/HG04 CI 각1/1 소진·Track B/TASK-026/028 HOLD 유지. REVIEW 일반 push·원격SHA 확인 후 다음 TASK 없이 중단한다.
