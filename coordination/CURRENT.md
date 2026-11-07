# 매일 오픽 — 협업 현재 상태 (2026-11-07 KST)

| 항목 | 현재 |
|---|---|
| **현재 작업 / 상태** | **RELEASE-004-QA-STANDALONE-05 / READY — OWNER_APPROVED, QA Debug APK 최대 1회** |
| 최신 지시 | [QA-STANDALONE-05 READY](tasks/RELEASE-004-QA-STANDALONE-05.md) — 사용자 2026-11-07 승인. 기존 공유 Windows 개발 호스트에서 별도 QA 패키지/JS 포함 Debug APK 빌드 최대1회; 기기·Play 접근0 |
| 권장 모델 / 추론 | GPT-6.1 Sol / High |
| 동기화 기준 SHA | SELECTION-04 REVIEW `c16af30e6b41f350c242ec1df7d58b3ef0d72d34` → ChatGPT 검토/DRAFT `1c98ed7f5684ae7fb69abb9742bb252e9704a515`; 이번 READY부터 ff-only 동기화 |
| **최우선 차단** | **RELEASE_GRAPH_NOT_CAPTURED** — 기존 Play release 의존성 선택·AAB 관문은 여전히 BLOCKED. QA Debug 전용 Windows host 1회 빌드만 별도 승인 |
| 구현 브랜치 / SHA | 신규 코드 변경0. 이전 공개 후보 `1c9ed47d0b8ab0d34562a1c242a12a4bfa677963`·frozen b48 보존 |
| workflow / 실행 SHA | 기본 `p1-ai-quality-spike @ 5a714c4d089bb433fbe491de50556e6772c94c5c`, 신규 HG04 workflow 한 파일만 등록 |
| 실제 CI | [HG04 run42341571735](https://github.com/guinevere-dk/just-speak/actions/runs/42341571735), run1/attempt1, Failure. prepare40초/diagnose671초, 합산711초 |
| 실행 횟수 | **SELECTION-04 Gradle graph0/1 미소진·CI0·재시도0**. 과거 HG02/HG04 CI 각1/1 소진 유지 |
| 실제 graph | NOT_CAPTURED. component/edge/variant/constraint/unresolved 수 UNKNOWN; 실제 graph 검사기 NOT_RUN_NO_GRAPH |
| 확보 자료 | HG04 과거 metadata133좌표/209artifact·cache998파일 관측 보존. 이번 graph/새 실행 자료 없음 |
| 수집 한계 | HG04 과거 cache PARTIAL/64거부·최초 관측 UNVERIFIED 유지. 이번 collector NOT_RUN |
| 실제 오류 증거 | 이번 Gradle 미실행으로 새 Gradle 오류 없음. 과거 HG04 exit1/추정 NODE_AUTOLINKING_FAILED 보존 |
| 입력 보존 | 과거 HG04 공개344파일 hash 기록과 원본 보존. 이번 source 복사0·보호 입력 접근0 |
| 검증 | workspace:check PASS·읽기 전용 명령 인벤토리/WSL status 조회. WSL exit4294967295, 원인 미확정. 과거91시험 재실행0 |
| 비용 / 저장 | 새 guest/도구/source 복사·다운로드·실행 자산0, 과금 활성화0·삭제0. 결과/CURRENT만 C등급 보존; 볼륨 변화 미측정 |
| **AAB_READY / 출시** | **false / PRODUCTION_NO_GO** — QA Debug APK가 성공해도 signed Play AAB 출시 관문은 미해결 |
| AAB 승인 | **빌드·서명0/1 미소진**, 이번 실제APK/AAB·서명·설치0 |
| 앱88 원본 불변 | `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2` |
| runner 원본 불변 | `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad` |
| 서버 후보 불변 | `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf` |
| 보호 / HOLD | 기존cache·키·Firebase·DB·기기·Play·Render 변경0, 삭제0. **Track B / TASK-026 / TASK-028 HOLD** |
| 현재 신규 승인 범위 | **QA-STANDALONE-05 READY:** 공유 Windows 개발 호스트에서 공식 공개 의존성·JS/Hermes 포함 별도 Debug APK Gradle 최대 **0/1 사용**. 30분/다운로드2GiB/신규 저장10GiB는 관측·중단 목표(하드 quota 아님), 추가 과금0. 기존 graph0/1·signed AAB0/1 그대로 미소진 |
| 최소 재개 조건 | QA-STANDALONE-05는 clean/ff-only·앱88/source checksum·신뢰된 정상 개발 toolchain/공식 다운로드 목적지·예상 비용·남은 저장·단일 QA task 확인 후 진행. 비밀값 요구·예산 불명확·다른 build task 혼합 시 STOP; 기존 SELECTION-04 release graph 실행은 별도 guest/mount/egress/hard quota 조건 유지 |
| 결과보고서 | [SELECTION-04 RESULT](reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md) · [ChatGPT 검토](reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-CHATGPT-REVIEW.md) · [QA-STANDALONE-05 READY](tasks/RELEASE-004-QA-STANDALONE-05.md) |
| ChatGPT 검토 | SELECTION-04 **PASS(안전한 사전 STOP 한정)**; 실제 graph UNKNOWN. 신규 QA-STANDALONE-05는 **READY**이며 Codex REVIEW 대기. 현재 신규 Gradle/다운로드/빌드/서명 0 |

## 2026-11-07 QA-STANDALONE-05 사용자 승인 / READY

사용자는 2026-11-07 [QA-STANDALONE-05 DRAFT](tasks/RELEASE-004-QA-STANDALONE-05-DRAFT.md)에 기재된 **공유 Windows 개발 호스트의 Gradle plugin 잔여 파일 접근 위험**과 별도 QA package/debug key/공식 공개 의존성 다운로드·JS 포함 독립 APK **빌드 최대 1회**를 명시 승인했다. 신규 [QA-STANDALONE-05 READY](tasks/RELEASE-004-QA-STANDALONE-05.md)만 Codex가 실행한다. 준비 완료 전에도 Gradle 호출0이어야 하며, 호출 실패 시 재시도 없이 REPORT REVIEW로 종료한다. 30분/2GiB 수신/10GiB 저장은 환경에서 강제 quota가 아닌 관측·중단 목표, 추가 유료 비용0.

승인 대상은 실기기 설치·업데이트, production Play AAB, release graph 실행, 운영 Firebase·비밀키, Play/Render/DB/유료 AI/결제를 포함하지 않는다. 기존 **SELECTION-04 graph0/1** 및 **정식 AAB build+sign0/1** 미소진 유지, `AAB_READY=false / PRODUCTION_NO_GO`, TASK-026/028와 Track B HOLD. APK가 나와도 앱 핵심 로그인/AI/구매 기능과 기존 설치본 업데이트는 별도 QA로 남는다.

## 2026-11-07 ChatGPT SELECTION-04 검토 / QA-STANDALONE-05 승인 대기

ChatGPT가 [SELECTION-04 RESULT](reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md)를 검토한 판정은 **PASS(승인된 사전 중단의 타당성 한정)**이다. Windows 공유 호스트에서 별도 guest·파일/통신 차단·hard quota 입증이 없었으므로 Gradle 전에 중단한 결정은 정확했다. 이는 실제 release dependency graph 확보의 PASS나 AAB 빌드 준비 완료가 아니다. graph 0/1, signed AAB build+sign 0/1 둘 다 미소진, AAB_READY=false / PRODUCTION_NO_GO 유지.

반복 격리 사전 점검보다 사용자가 직접 검토할 수 있는 **JS bundle 내장 standalone QA Debug APK**가 출시 QA 진행에 더 도움이 된다고 판단한다. [TASK-017](reports/TASK-017-RESULT.md)의 devLocal APK는 JS가 없어 Metro 연결이 필요했고 로그인/AI/결제가 꺼져 있었다. [QA-STANDALONE-05 DRAFT](tasks/RELEASE-004-QA-STANDALONE-05-DRAFT.md)는 별도 패키지 `com.justspeak.app.qa`와 임시 Debug 키를 쓰며 기기 설치/Play/실 AAB는 배제한다. 그러나 공유 Windows 호스트에서 Gradle 플러그인의 개인파일 접근을 OS가 막아주지는 못한다. **이전 guest-only 승인보다 권한이 넓어지므로 사용자 명시 승인 전 READY/실행 불가.**

앱88·frozen runner·기존 캐시·키/Firebase·사용자 설치본/녹음·Render·DB·Play 불변, TASK-026/028·Track B HOLD. QA 후보 성공은 Play 서명 AAB/Google 로그인·AI·Billing·실기기/업데이트 검증을 대체하지 않는다. [ChatGPT 검토 보고서](reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-CHATGPT-REVIEW.md).

## 2026-11-07 SELECTION-04 실행 전 중단 — REVIEW

현재 도구는 사용자 canonical workspace에 접근하는 공유 Windows 호스트다. 명령 검색상 docker/podman/nerdctl/vmrun/VBoxManage/Get-VM/WindowsSandbox는 발견되지 않았고 wsl.exe --status1회는 exit4294967295로 실패했다. 전체 설치 부재나 WSL 실패 원인을 단정하지 않는다. 검증 가능한 별도 guest/mount·OS egress·hard 누적 quota를 확보하지 못했으므로 첫 관문에서 STOP했다. 단순 폴더/환경변수 삭제나 과거 hosted 잔여 위험 예외로 대체하지 않았다.

새 Gradle/CI/다운로드/guest 부팅/source stage/서명0이다. 이번 graph0/1 및 기존 AAB0/1은 미소진, AAB_READY=false/PRODUCTION_NO_GO·모든 HOLD 유지. 실제 graph/실행오류를 만들지 않았고 새 코드·fixture도 없다. 원본·기존4파일 root/캐시/키·자료는 보존한다. 실제 OS 정책 증거를 재개 조건으로 보고하고 REVIEW 일반 push/원격SHA 확인 후 다음 TASK 없이 중단한다.

## 보존 이력 — SELECTION-04 READY 당시

## 2026-11-07 SELECTION-04 사용자 승인 / READY

사용자가 2026-11-07 [SELECTION-04 READY](tasks/RELEASE-004-LOCAL-AAB88-SELECTION-04.md)의 **실제 release dependency graph-only Gradle 최대 1회**를 별도로 승인했다. Gradle 중 network 전면 금지 정책은 이번 **비밀/사용자 파일이 없는 일회용 OS 격리 guest에서 공인 저장소 allowlist 통신만** 예외로 허용한다. 별도 guest/도구·플러그인 무결성/OS egress와 filesystem/상한(30분/2GiB/10GiB/과금0)을 실제 입증하지 못하면 Gradle 호출0/STOP. 새 CI·bundle/assemble/AAB/서명/Play·Render·개인 데이터 접근 금지. AAB 기존 승인0/1 미소진, AAB_READY=false / PRODUCTION_NO_GO, TASK-026/028·Track B HOLD.

## 2026-11-07 ChatGPT UNBLOCK-03 검토 / SELECTION-04 승인 전 기록

**다음 절은 승인 전 이력이며 현재 실행 상태가 아니다.**

[ChatGPT 검토](reports/RELEASE-004-LOCAL-AAB88-UNBLOCK-03-CHATGPT-REVIEW.md): `1c9ed47d0b8ab0d34562a1c242a12a4bfa677963`의 제한된 공개 preflight 구현과 실제4파일 SHA/SRI·BOM/variant 분리·91개 보고 시험을 **PASS_PARTIAL**로 인정한다. 전체 Node874위치/763 archive, 공식 toolchain trust, 실제 `internalPlayReleaseRuntimeClasspath` 선택 graph는 미완결. frozen runner와 통합된 실행 manifest0, AAB_READY=false/PRODUCTION_NO_GO·AAB 승인0/1·모든 HOLD 유지.

실제 선택을 얻기 위해서는 더 많은 정적 작업이 아니라 통제된 Gradle release resolution 증거가 필요하다. [SELECTION-04 DRAFT](tasks/RELEASE-004-LOCAL-AAB88-SELECTION-04-DRAFT.md)는 **새 Gradle 최대1회와 공식 repo allowlist 통신 허용**이라는 기존 금지보다 넓은 권한을 요구한다. **사용자 신규 명시 승인 전 READY 발행/Gradle/CI/다운로드/서명/배포 실행 금지.**

## 2026-11-07 UNBLOCK-03 공개 단계 결과 — REVIEW

검증된 기존 npm archive2개·Firebase BOM·고정 Git lock 총4파일/4,454,212bytes를 새 short root 하나에 물리 복사하고 source/copy hash·identity·nlink와 독립 SHA512/SRI 검증을 마쳤다. 별도 후보는 실제 BOM 관리 제약24와 runtime0을 구분하고 bounded parent/variant/constraint 검증을 연결했다. 정적 선택은 실제 graph로 승격하지 않는다. Node876/고유765 중 미인증874위치/763archive·Win optional11·installScript3을 정확히 분류했다.

실제 graph/전체 도구 신뢰 목록이 없어 SELECTION_UNVERIFIED다. Maven 사례 추가 취득은 공식 sidecar404로2요청 후 중단했고 미검증 POM은 보존했다. 이것을 artifact 부재나 새 전역 checksum 관문으로 해석하지 않는다. .module 실바이트 사례는 NOT_TESTED, 합성 variant 시험과 구분한다. node/gradle/tools는 비어 있으며 partial inventory만 있고 reviewed 실행 manifest는 발행하지 않았다. 91PASS, source/runner/server 불변·Gradle/CI/실 AAB/서명/키/기기/운영0, 승인0/1·모든 HOLD 유지. 일반 push/원격SHA 확인 후 다음 TASK 없이 중단한다.

## 보존 이력 — UNBLOCK-03 READY 당시

## 2026-11-07 UNBLOCK-03 사용자 승인 / READY

사용자는 2026-11-07 [UNBLOCK-03 READY](tasks/RELEASE-004-LOCAL-AAB88-UNBLOCK-03.md)의 별도 검증기 후보·공식 공개 의존성 신규 격리 staging·실제 매니페스트 검증을 수신 최대 2GiB / 신규 저장 최대 10GiB / 90분 / 추가 과금 0으로 승인했다. 기존 앱88·동결 runner·서버·비밀·DB·캐시·기기·Play·Render는 보존한다. 새 CI·Gradle·실 Android 빌드·AAB 서명/배포는 승인되지 않았고 기존 1회 빌드/서명 승인 0/1은 미소진 유지다. `AAB_READY=false` / `PRODUCTION_NO_GO`, TASK-026/028 및 Track B HOLD 유지. 완료 시 RESULT+CURRENT REVIEW 제출 후 중단.

## 2026-11-07 ChatGPT RUNNER-02 PASS / 승인 전 기록 (종료됨)

**아래는 승인 이전의 이력이며 현재 실행 상태가 아니다.**

[RUNNER-02 검토](reports/RELEASE-004-LOCAL-AAB88-RUNNER-02-CHATGPT-REVIEW.md): frozen b48 조건부 Build 경로와 source/diff allowlist 실제 정적 대조를 통과시킨 범위에 한해 PASS. 활동 중인 reviewed manifest 부재는 최초 미충족 입력이지만, 전체 원인은 그것만이 아니다. 과거 CLOSURE의 미인증 공개 Node 위치874/고유 아카이브763, 동결 Maven BOM/variant 검증 결함도 남는다. 빈 manifest를 REVIEWED로 바꾸거나 사본을 바로 연결해도 실제 AAB를 만들 준비가 되지 않는다.

[UNBLOCK-03 제안](tasks/RELEASE-004-LOCAL-AAB88-UNBLOCK-03-DRAFT.md)은 **DRAFT**, 제어 코드 수정 후보와 공개 의존성 스테이징/필요시 검증된 다운로드의 추가 범위·한도를 사용자에게 요청한다. 현재 실행권한 없음/READY 없음. 앱88·동결 runner·server/비밀/기기/Play/Render 보호, CI/Gradle/빌드·서명0, AAB 승인0/1 미소진·모든 HOLD, `AAB_READY=false` / `PRODUCTION_NO_GO` 유지.

## 2026-11-07 LOCAL-AAB88-RUNNER-02 — REVIEW

고정 b48 wrapper는 조건부 Build를 지원하며 협업 wrapper의 무조건 NO_GO와 별개다. 앱/runner의 추적된 scripts/android/package.json에 QA helper2·협업 Preflight 참조는 없고, source 검사의 실제8개 diff는 allowlist와 일치한다. ExpectedSourceSha=b48, baselineSha=0e이며 새 앱/runner 계약 변경이 필수라는 근거는 없다. 기존 runner 경로 유지를 결론으로 제출한다.

첫 부족 입력은 runner 고정 artifacts/release-004-isolated/public-dependencies.json이다. 명시된 로컬 두 root에서 부재했고 TASK-025 manifest는 schema/source가 다르며 보존 CLOSURE는 review=BLOCKED_PUBLIC_CLOSURE·실행 목록0이다. 올바른 초기 인자/환경을 전제로 한 첫 미충족 공개 입력이며 실제 wrapper를 실행해 최초 예외를 재현한 판정은 아니다. 실제 source worktree/도구/Node·Maven closure/쓰기/Firebase/키/AAB는 이후 관문이다. 코드변경0·새 fixture/CI/Gradle/서명0, AAB_READY=false/PRODUCTION_NO_GO·AAB0/1 및 모든 HOLD 유지. 보고서 검토 대기로 중단한다.

## 보존 이력 — RUNNER-02 READY 당시

## 2026-11-07 ChatGPT LOCAL-AAB88-PATH-01 검토 / RUNNER-02 READY

[ChatGPT 검토](reports/RELEASE-004-LOCAL-AAB88-PATH-01-CHATGPT-REVIEW.md)는 물리 복제/자식 stub/링크 거부 합성 fixture에 한정 PASS를 판정했다(177PASS/2SKIP). **실제 AAB 빌드 가능은 미입증**이다. frozen88에 없는 helper2는 협업 후보 preflight의 source 목록에 포함되지만, 고정 runner b48은 별도의 Source/Control 검증과 조건부 Build 경로를 가지므로 원래 signing runner의 첫 blocker로 취급하기에 근거가 부족하다.

[RUNNER-02 신규 지시](tasks/RELEASE-004-LOCAL-AAB88-RUNNER-02.md)는 frozen runner를 직접 읽기 전용 검토하여 불필요한 새 source/control 경로 변경을 피하고 진짜 첫 차단 한 개를 판정한다. 앱88·runner/서버·키·Firebase·캐시·기기/Play/Render 원본 불변, CI·Gradle·빌드·서명0, AAB 승인0/1·모든 HOLD 유지. `AAB_READY=false`, `PRODUCTION_NO_GO`.

## 2026-11-07 LOCAL-AAB88-PATH-01 후보 구현 — REVIEW

실제 Preflight→ReleasePlan→기존 fixture copier를 재사용하는 candidate-only launcher를 구현했다. 새 합성2파일의 원자 claim·물리 복제·실제 child의 cwd/cache 환경·사전/사후 SHA/identity·변조/중단/중복 거부를 실측했다. 마지막 권한 있는 fixture에서는 file symlink/junction/hardlink 모두 거부됐고 focused10PASS다. Build는 secret getter/환경/파일 접근 전에 NO_GO이며 전체 실제 public stage·Gradle·서명 기능은 없다. OS 전체 쓰기/네트워크/자손 통제는 NOT_PROVEN이다.

기존 회귀 최종 채택과 합쳐177PASS/2SKIP, tsc/workspace/구문/diff 검사 통과다. Git head/clean은 fixture에서만 mock했고 이를 실제 app88 검증으로 승격하지 않는다. frozen source에는 Preflight 필수 androidIsolatedQa helper2개가 없고 canonical과 Debug guard도 다르다. source/control·전체 공개 manifest, Release graph/native/write 및 검토 runner, Firebase/secret 진입의3 STOP이 남아 실제 빌드 준비는 BLOCKED다. 기존0/1 AAB 조건부 승인은 미소진이며 CI/실제 Gradle/키·Firebase/전체 public staging/빌드/기기/운영0, 모든 HOLD 유지. 보고서의 owner 결정1개를 검토 대기로 남기고 다음 TASK 없이 중단한다.

## 보존 이력 — LOCAL-AAB88-PATH-01 READY 당시

## 2026-11-07 ChatGPT HG06 PASS / LOCAL-AAB88-PATH-01 READY

[HG06 검토](reports/RELEASE-004-HOSTED-GRAPH-06-CHATGPT-REVIEW.md): 고정 공개 Windows root/3개 Gradle script 결속, 합성 중첩 실패, 8필드 JSON E2E에 한정 PASS. 실제 CI에서 원인 정보를 얻었거나 native/AAB가 준비됐다는 뜻은 아니다. **새 CI는 권고하지 않는다.**

[신규 READY 지시](tasks/RELEASE-004-LOCAL-AAB88-PATH-01.md)는 TASK-018 실제 Debug AAB 성과를 로컬 QA용 release launcher 후보로 잇는 작업이다. 비밀 없는 공개 fixture의 실제 복사·자식 환경·출력 경계를 구현/실측하고, 기존 release wrapper guard와 runtime 미검증 항목을 정확히 분리한다. 이번 지시는 CI/Gradle/전체 public stage/비밀·Firebase/실제 AAB·서명·기기/Play/Render 실행 권한이 아니다. AAB 승인 **0/1 미소진**, `AAB_READY=false`, `PRODUCTION_NO_GO`, Track B 및 TASK-026/028 HOLD 유지.

## 2026-11-07 HG06 오프라인 연결 후보 — REVIEW

실제 Windows의 일반 파일3개를 frozen hash/줄 수에 결속하고 exact 절대경로만 공개 상대 위치로 변환했다. 대표 Windows 단일/중첩 module 오류 합성 bytes가 parser → 독립8키 validator → versioned JSON → 재검증을 통과했다. 모호성·다중 실패·미종료 reader/collector·hash/path/version 충돌은 고정 거부/UNKNOWN이다. 실제 링크 생성은 NOT_TESTED이며 lstat 모의 거부 정책과 구분한다. 모든 인식은 OBSERVED_SYNTAX_UNTRUSTED, graph 없는 control 상태는 OBSERVATION_ONLY_NO_GRAPH다.

기존305+신규41의346건 중345PASS/1SKIP. HG05 작업 파일의 CRLF 차이는 원본을 건드리지 않고 Git blob 바이트 후보로 해소해 manifest 제어8개를 결속했다. 원시 HG04 로그가 없어 실제 원인과 정보획득률은 여전히 미확정이다. NEW_CI_NOT_RECOMMENDED로 판정하고, 진단기 반복 대신 TASK-018 근거 기반 최소88 빌드·QA 계획 재검토를 권장안으로 기록했다. 이번 CI/Gradle/다운로드/빌드/서명/기기/운영0, 삭제0, AAB_READY=false/PRODUCTION_NO_GO, AAB0/1·모든 HOLD 유지. 검토 대기로 중단하며 다음 TASK는 발행하지 않는다.

## 보존 이력 — HG06 READY 발행 당시

## 2026-11-07 ChatGPT HG05 PASS / HG06 신규 READY

[HG05 ChatGPT 검토](reports/RELEASE-004-HOSTED-GRAPH-05-CHATGPT-REVIEW.md): 고정8키 순수 bytes 분류기·독립 validator·공개 script hash/줄 바인딩·합성40회귀는 **PASS (OFFLINE ONLY)**. HG05 보고의 305건 중304PASS/1SKIP은 실제 Gradle 오류 정보획득률 검증이 아니다. Windows 절대 위치와 중첩 오류를 대부분 UNKNOWN으로 처리하는 한계가 있으므로 **추가 CI 즉시 실행은 반대**한다.

[HG06 신규 지시](tasks/RELEASE-004-HOSTED-GRAPH-06.md)는 검증된 frozen 공개 root 정확 결속·현실적인 합성 Gradle 실패 구문·고정8키 독립 발행/manifest 연결 후보의 **오프라인 E2E**만 허용한다. HG04 workflow/기존 generated/실행증거·동결 앱88/runner/server는 불변. 기존 HG02·HG04 CI 각1/1 승인 소진, HG06 CI/Gradle0회, AAB 빌드·서명0/1 미소진, `AAB_READY=false` / `PRODUCTION_NO_GO`, Track B / TASK-026 / TASK-028 HOLD. 다음 별도 CI는 새로운 사용자 승인 없이는 실행하지 않는다.

## 2026-11-07 HG05 오프라인 실패 문맥 관측 — REVIEW

고정8키의 순수 bytes 분류기·독립 validator와 frozen 공개3script의 hash/줄 범위를 구현했다. 여러 실패·중첩 cause·임의 경로/줄·잘린/비정상/과대 입력은 UNKNOWN으로 축소하고, 인식된 문법도 OBSERVED_SYNTAX_UNTRUSTED로 남긴다. 실제 HG04 원문을 확보하지 않았으므로 root cause·실패 module·graph를 소급 확정하지 않는다. Node/settings/plugin bootstrap·lock·환경 후보를 근거/반증/미확정으로 구분했다.

기존265와 신규40 합계305개 중304PASS/실패0/SKIP1이다. cache64건 거부의 코드 조건은 합성 검증했으나 실제 거부 경로는 UNKNOWN이다. 신규 CI/Gradle/다운로드/빌드/서명/기기/운영 접근0. AAB_READY=false, PRODUCTION_NO_GO, AAB0/1 및 Track B·TASK-026/028 HOLD 유지. 일반 push·원격SHA 확인 후 다음TASK 없이 중단한다.

## 보존 이력 — HG05 지시 발행 당시

## 2026-11-07 ChatGPT HG04 검토 / HG05 신규 READY

[HG04 ChatGPT 검토](reports/RELEASE-004-HOSTED-GRAPH-04-CHATGPT-REVIEW.md): 공개 CI1회와 단계/metadata/cache 증거 보존 범위는 PASS, 실제 Gradle root cause와 release graph는 **BLOCKED**. 기존 run1/attempt1 확인, HG04 재시도 금지. [HG05 신규 지시](tasks/RELEASE-004-HOSTED-GRAPH-05.md)는 새 CI·Gradle·다운로드 없이 공개 settings/plugin 경로와 bounded first-failure 증거 설계만 오프라인 검증한다. 기존 AAB_READY=false, PRODUCTION_NO_GO, 빌드·서명 승인0/1, Track B·TASK-026/028 HOLD 유지.

## 2026-11-07 HG04 실제 실행 — REVIEW / PARTIAL

HG03 관측기가 실제 포함된 HG04 toolkit·manifest·두 VM workflow와 최종 공개 JSON 검증기를 구현했다. 신규66회귀를 포함해264PASS/1SKIP, 입력·비밀·시간·one-shot·비용 gate를 통과한 뒤 수동1회를 실행했다. 실행 VM에는 원본 전체 checkout이나 사용자 보호 입력을 전달하지 않았다. hosted 네트워크/전체 파일 접근·수신/저장 hard cap·detached 자손 완전통제를 증명했다고 주장하지 않는다.

이번 Gradle은624,016ms 뒤 exit1로 종료했다. 진단 task-entry와 실제graph는 없고, 오류 문법 UNKNOWN/추정NODE_AUTOLINKING_FAILED만 관측돼 특정 모듈 누락이나 원인을 확정하지 않는다. metadata209건과 cache998파일을 보존했지만 cache64entry 거부로 PARTIAL이다. 실행 후 billable$0 및 Usage blocked를 확인했다. 기존 timeout과 이번 실제exit1을 구분하며 CI승인1/1을 소진한 채 재시도 없이 중단한다. AAB_READY=false, PRODUCTION_NO_GO, AAB0/1 및 모든 HOLD 유지. 다음 TASK 자동 발행 없음.

## 보존 이력 — HG04 지시 발행 당시 (아래 횟수는 당시 값)

## 2026-11-07 HG04 ChatGPT 지시 — READY (CI1/1 승인, 아직 미실행)

사용자가 HG03 반영 신규 public-only Windows CI 진단 **최대1회**와 이전 15분 대신 합산 실행 최대30분 변경을 승인했다. [HG04 상세 지시](tasks/RELEASE-004-HOSTED-GRAPH-04.md)에 따라 공개 blob·control 재해시, 신규 manual-only workflow/one-shot 결속, 비용·비밀·범위 사전관문을 확인한 뒤에만 실행한다. 기존 HG02 수동 CI/Gradle1/1 소진은 회복되지 않는다. HG04 CI0/1 미소진, 이번 작성에서 실행0. AAB_READY=false, PRODUCTION_NO_GO, AAB0/1 및 Track B·TASK-026/028 HOLD 유지.

## 2026-11-07 HG03 ChatGPT REVIEW — PASS (OFFLINE ONLY)

[검토 보고서](reports/RELEASE-004-HOSTED-GRAPH-03-CHATGPT-REVIEW.md)에서 단조시계 시간 기록, 오류 관측/추정 분리, cache 부분수집·독립 수집과 오프라인 회귀 198PASS/1SKIP을 HG03 작업 범위의 PASS로 판정했다. 이 판정은 Android 빌드 또는 release graph 검증이 아니다. 기존 HG02 workflow에는 새 helper가 포함되지 않고 CI/Gradle 승인1/1도 소진됐으므로, 추가 진단 실행에는 별도 사용자 승인이 필요하다. AAB_READY=false, PRODUCTION_NO_GO, AAB0/1 및 모든 HOLD 유지.

## 보존 이력 — HG03 결과 제출 당시

## 2026-11-07 HG03 오프라인 관측 보강 — REVIEW

고정8단계의 단조시계 기록과 직접 자식 프로세스 시간, 오류 문법 관측/추정 신호 분리, 공개 module8개 allowlist, cache 부분 수집·고정 오류코드/건수, 독립 collection5단계, create-new 충돌 기록을 구현했다. 미진입은null이며 오류/시간초과를 성공으로 바꾸지 않는다. cleanup·reader 종료 미확인 시 cache를 읽지 않는다. 광범위 예외문자열 출력은 명시적코드집합으로 제한했다.

최종199개 중198PASS·실패0·환경제한skip1이다. 기존121개를 보존했고 신규78개를 추가했다. 실제graph·plugin신뢰·native/AAB 준비 성공을 주장하지 않으며 HG02의 과거 오류원인을 새 schema로 소급확정하지 않는다. 불변 HG02 generated 묶음은 신규helper를 포함하지 않으므로 새실행승인/바인딩 없이는 배포되지 않는다. CI/Gradle/다운로드/빌드/서명/기기/운영접근0, AAB0/1·모든HOLD 유지. REVIEW로 일반push·원격SHA 확인 후 다음TASK 없이 중단한다.

## 보존 이력 — HG03 지시 발행 당시

## 2026-11-07 HG03 공개 진단기 관측 보강 — READY

[HG03 지시서](tasks/RELEASE-004-HOSTED-GRAPH-03.md)는 HG02의 공통 deadline·광범위 오류 분류·cache 관측 실패코드 손실을 오프라인 합성 fixture로 보강한다. CI/Gradle 실행 또는 기존 approval 재사용 권한이 없고 앱88·runner·server·기존 증거는 변경하지 않는다. HG02의 REVIEW/PARTIAL은 graph 미확보로 출시 GO 아님을 확인한 검토 결과로 보존한다. AAB_READY=false, PRODUCTION_NO_GO, AAB 승인 0/1 및 Track B·TASK-026/028 HOLD 유지.

## 2026-11-07 hosted graph 최초 실행 — REVIEW / PARTIAL

현재 지시는 사용자 채팅에서 직접 승인됐으며 기존 HG01 REVIEW는 아래 이력으로 보존한다. 사전 checksum 부재를 반복 차단하지 않고 public-only 준비VM와 별도 Windows 실행VM을 구현·검증해 수동1회를 수행했다. source344경로·control11개와 두 guard hash를 바인딩했고 실행VM에는 전체 저장소 checkout이나 사용자 보호 입력을 전달하지 않았다. 네트워크/VM 내 파일 접근/자손 완전통제가 구현됐다고 주장하지 않는다.

Gradle 프로세스는1회 호출됐으나 task-entry marker와 실제 graph는 생성되지 않았다. 전체 driver720초 제한이 적용됐고 NODE_AUTOLINKING_FAILED는 오류 분류 신호이며 근본원인 확정이 아니다. verification metadata201건을 보존했지만 cache inventory는 COLLECTION_REJECTED로 누락돼 후속 관측 보강이 필요하다. 실제 그래프·무결성·AAB 준비를 PASS로 올리지 않는다. GitHub 비용은 실행 후 billable$0와 기존 Usage blocked를 확인했고 모든 금지 범위와 AAB0/1을 보존한다. 추가 실행/다음TASK 없이 REVIEW 제출한다.

## 보존 이력 — 이하 과거 판정의 실행 횟수는 당시 값

## 2026-11-07 hosted graph 준비 — REVIEW / BLOCKED

GitHub-hosted 환경의 차이를 인정한 최신 승인을 적용했다. 현재 무료 잔여량과 초과 과금 차단을 읽기 전용 확인했으며, 기존 로컬 Sandbox/WSL 부재를 반복 조사하거나 차단 사유로 재사용하지 않았다.

실제 실행 전에 두 가지 구체적 문제를 찾았다. 첫째, 이전 진단 예외는 canary guard만 보완해 transfer-workspace guard에서 다시 거부된다. 이를 두 개의 최소 메모리 치환 helper로 구현하고 정적/조건 모델10개를 검증했다. 둘째, Gradle9.3.1은 verification-metadata.xml이 없으면 strict 옵션에도 NO_VERIFICATION을 반환한다. 현재 공개 입력은 실행될 plugin·전이 입력의 검토된 신뢰 집합을 제공하지 못하므로 workflow 등록과 실행 전 중단했다.

다음 단일 우선 입력은 좌표/공식 URL/size/SHA256/검토 근거를 갖춘 public-plugin-trust-manifest 및 hash-bound outer verification XML이다. 그 뒤 공개 source/npm/tool·workflow/launcher 준비와 보안 검증, 최신 비용 재확인, 정확한 graph task1회 순서가 남는다. 실제 그래프나 앱88 AAB 성공을 주장하지 않는다. 기존 검사기64회귀도 PASS이며 모든 실행 횟수와 HOLD를 보존한다.

## 보존 이력

## 2026-11-07 AAB88 차단 해소 — REVIEW / PARTIAL

기존 BOM dependencyManagement를 설치 edge로 취급하고 모든 Gradle variant를 합치는 오류를 최소 공개 fixture로 재현했다. 별도 브랜치에 제한적 Maven/POM·variant/graph receipt·다중 공개 root 계획·npm archive 검사기와 회귀64개를 구현해 검증했다. 기존 실제 Firebase BOM은 runtime0/constraints24이며 RN/plugin archive2개의 lock SRI/identity/tar 안전 검사도 통과했다. 기존 파일을 추가 취득하거나 복사하지 않았다.

동결 runner의 실행 schema·경로 계약을 자동 완화하거나 새 도구를 연결하지 않았다. 실제 release graph가 없어 전체 closure·AAB readiness는 여전히 false다. 0xC0000142의 원인 미확정, 이전 CMake 버전검사 수정, 이후 Gradle exit1을 서로 구분했다. 같은 격리 실패나 native 시험을 재실행하지 않았다.

다음 최우선 선택은 공개 전용 일회용 Windows x64 VM과 외부 시간·수신량·저장량/네트워크·파일 제어의 실제 제공·구성이다. 환경과 입력이 입증된 뒤에만 기존 정확한 graph task1회 → 선택 artifact/runner/native 준비 → 별도 AAB 실행으로 진행한다. 이번 AAB·Gradle·키 재검증·기기·Play/Render·운영 접근0, 기존 승인0/1/HOLD 유지. 일반 push/원격 SHA 확인 후 중단한다.

## 보존 이력 — 2026-11-06 지정 내장 Play 탭 후속 REVIEW

사용자가 열어둔 화면은 Codex 내장 브라우저였으며 앞선 외부 Chrome 탐색은 대상 선택 오류였다. 정정 후 정확한 keymanagement URL의 기존 탭만 읽었다. 패키지 com.justspeak.app, 현재 앱 서명 키의 `사용 중` 표시, 두 공개 인증서 전체 SHA256을 직접 확인했다. Play upload=기존 P12 E7…E0, 현재 app signing=Flip5 CF…5B로 모두 일치한다.

기존 P12 난수 서명1·정상 검증1·변조 거부1 성공을 재사용하여 **SIGNING_ROUTE_PREFLIGHT_PASS**를 제출한다. 이번 비밀 접근·서명 재실행0이다. 화면에 Android16별 별도 키나 회전 이력은 표시되지 않았으며 현재 활성 인증서 비교의 한계를 보고서에 명시했다. Play 설치 출처나 업데이트 성공을 추정하지 않는다.

다음 단일 단계는 별도 요청에서 고정 앱88의 남은 공개 의존성·서명 실행 관문을 검토하는 것이다. AAB_READY=false / PRODUCTION_NO_GO, AAB88 서명0/1·Gradle 진단0/1·트랙 B와 TASK-026/028 HOLD 유지. 보고서·CURRENT만 REVIEW로 push 후 원격 SHA 확인하고 중단한다.

## 보존 이력 — 2026-11-06 최초 사전확인 REVIEW

협업 기준 `33e96997e264c58434acbcbf2597edf651942eb4`에서 지정 P12의 실제 개인키로 난수 challenge 1건을 RSA/SHA-256/PKCS#1 v1.5 서명했다. 동일 인증서 공개키 정상 검증과 변조 거부에 모두 성공했다. 비영속 키 로드1, 개인키 export·영구 등록·APK/AAB 서명0이다.

현재 Play 전용 창을 식별하지 못했고, 사용자가 창을 열었다고 응답한 후의 브라우저 metadata 탐색은 자동 승인 검토가 다른 탭 탐색 위험을 이유로 거부했다. 우회하지 않고 UI 확인을 중단했다. Play upload/app signing 두 SHA·Android16 적용 키·회전 이력은 UNKNOWN이며 전체 preflight PASS가 아니다. 다음 단일 단계는 안전하게 지정된 전용 앱 탭의 공개 인증서 읽기 전용 확인이다. P12 성공 증거는 재사용한다.

[결과보고서](reports/RELEASE-004-PLAY-SIGNING-ROUTE-PREFLIGHT-RESULT.md)와 CURRENT만 일반 push 후 원격 SHA 확인, REVIEW로 중단한다. Documents 전체 감사·트랙 B·TASK-026/028 HOLD, AAB88 서명0/1·Gradle 진단0/1 유지. 다음 TASK를 발행하지 않는다.

## 2026-11-06 출시 우선순위 재조정 — 최신 사용자 승인

사용자가 Google Play 서명 경로 우선 확인에 동의하여 [신규 단일 지시](tasks/RELEASE-004-PLAY-SIGNING-ROUTE-PREFLIGHT.md)를 발행했다. 이전 Documents 전체 키 인벤토리/암호 감사는 **실행 전 보류**. 기존 P12와 대응 암호 파일 1쌍만 실제 서명 검증에 사용하고 Play Console은 공개 SHA256 읽기 전용으로 제한한다. Play 앱 서명키와 Flip5가 일치하는지 미확인인 동안 앱 설치·Play 업로드/트랙 변경은 금지. 신규 결과를 REVIEW한 뒤 앱88 AAB 경로를 결정한다.

## 보존 이력 — 2026-11-06 P12 확인 종료 (신규 감사 지시 이전)

REVIEW 제출 후 중단한다. 최신 사용자 지시로 대응 저장 암호 파일을 메모리에서 사용해 P12의 실제 공개 인증서와 MAC을 확인했다. P12 cert E7E31A…C4885E0는 Flip5 CF3129…971D115B와 불일치하므로 개인키 사용·재서명·설치·앱 실행0에서 STOP했다. 비밀값 노출·기존 키/앱/자료 변경0, 모든 HOLD·미소진 승인 유지. 아래 이전 입력창 결과는 이력이며 현재 판정은 상단 표와 P12 보고서의 최신 후속 절을 따른다. 다음 TASK를 발행하지 않는다.


## 보존 이력 — 2026-11-05 ChatGPT 검토 및 다음 의사결정

아래 문단은 조건부 사용자 승인 **이전**의 ChatGPT 검토 기록으로 보존한다. 이후 받은 최신 조건부 승인과 이번 사전검사 결과는 위 표 및 [새 결과보고서](reports/RELEASE-004-A-CLOSURE-PROBE-PREFLIGHT-RESULT.md)를 따른다.

[RELEASE-004-A-CLOSURE 검토보고서](reports/RELEASE-004-A-CLOSURE-CHATGPT-REVIEW.md)에 의거해 정적 전수 공개 파일 집합 만들기를 반복하지 않음. 기존 runner의 Maven BOM/variant 검사는 실제 Gradle 선택 그래프를 표현하지 못하므로 다운로드 추가로 AAB_READY가 되지 않는다. 정확한 release runtime graph를 얻기 위한 **일회용 public-only Gradle 진단**을 단일 차기 조치로 권고하지만, Gradle configuration을 실행하므로 현 승인으로 실행 금지. 별도 OS/네트워크/파일 격리와 신뢰된 공개 plugin checksum/PGP 및 복사본만을 사용하는 명시 owner 승인이 필요. 해당 조건을 증명 못하면 STOP; NEXT_TASK 자동 발행 금지.

원본 앱88·runner SHA 불변, AAB 서명0/1 미소진, 트랙 B/ TASK-026/028 HOLD, 개발자 계정 issue와 고지·운영 QA 출시 P0 미해결. PRODUCTION_NO_GO.

## 보존 이력 — 2026-11-05 ChatGPT 결론 (Alpha87 승인 전)

- Gradle probe **0/1**, AAB 서명 **0/1** 미소진. 독립 public-only OS 격리 증거가 없으므로 같은 preflight 반복 금지. '격리 불가능' 단정도 금지.
- 우선순위는 신규 CI·763개 archive 대량 다운로드가 아닌 **기존 Alpha87 signed AAB의 분리된 오프라인 기기 QA** 검토. 기존 아티팩트의 hash/서명 기록 대조 뒤 사용자 **별도 GO**가 있으면 사용자 자료가 없는 새 QA AVD/프로필에서 노트·녹음·재시작·복원을 검사. 이 승인 전 실제 설치·AVD/ADB 쓰기 금지. 87 검증은 최소88 서명·고지·구매·실AI E2E를 대신하지 않음.
- Play 개발자 계정 이의 결과 및 개인정보 고지 P/E를 별도 해결. 서버 트랙 B는 독립 암호화 보관 위치/책임자/비용/writer fence·키 보관 미지정으로 HOLD. Task-026/028 HOLD. **새 TASK 자동 발행 금지**.
- [검토보고서](reports/RELEASE-004-A-CLOSURE-PROBE-CHATGPT-REVIEW.md) / PRODUCTION_NO_GO.

## 2026-11-05 사용자 최신 조건부 승인 — Alpha87 오프라인 QA

**권장 모델 GPT-6 Astra / Ultra.** `RELEASE-004-ALPHA87-OFFLINE-QA` 지시서의 순서대로 진행. 기존 AAB metadata `docs/releases/1.1.8-87.json` (1.1.8/87, 26,418,191B, SHA256 dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63)와 **실제 파일** 크기/해시/JAR signer/fingerprint 비교 통과 후에만 준비.

**신규 빈 AVD만** 사용. AVD/ADB/network 및 ARM64 설치 호환성 입증 실패면 실행 전 STOP. 기존 Flip5/모든 기존 AVD·노트/녹음/로컬 DB/인증 파일·원본 AAB는 불변. 앱의 실 Google login/구매/유료 AI/Render/Firebase/OpenAI 서버 호출 금지. 테스트용 **새** 서명 인증서만 사용할 수 있으며 Play upload 키 열람/복사 금지.

오프라인 UI·질문노트·실녹음/재생·강제 종료 뒤 영속·10회 읽기와 다시 말하기 1회/중복 방지 시험. 테스트 가능하지 않은 경로는 PASS 아닌 BLOCKED/NOT_RUN. 결과보고서 `coordination/reports/RELEASE-004-ALPHA87-OFFLINE-QA-RESULT.md`, CURRENT REVIEW로 일반 push/원격 SHA 대조 후 STOP.

**상태 구분:** Alpha87 기능 QA는 **앱88 빌드·서명 QA·실결제/AI/운영 GO와 무관**. 최소88 앱 source/runner/server 불변; AAB88 sign 0/1, public Gradle probe 0/1, B backup/restore 각0/1 미소진. Play 계정 경고/개정 P/E null DRAFT·서버 B NO_GO/TASK-026/028 HOLD. 새 CI/Task 자동 발행 금지.

**ALPHA87_CONDITIONAL_READY / NO_AAB88_EXECUTION / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**

위 조건부 승인 기록은 보존한다. 이후 실제 수행 결과와 현재 상태는 상단 **REVIEW** 표 및 [Alpha87 QA 결과](reports/RELEASE-004-ALPHA87-OFFLINE-QA-RESULT.md)를 따른다. 조건부 QA 전체 성공이나 앱88 출시 GO로 변경하지 않았다.

## 2026-11-05 최신 검토 — 앱/네트워크 단계 분리

- [Alpha87 QA REVIEW](reports/RELEASE-004-ALPHA87-QA-CHATGPT-REVIEW.md) 확인. `jarsigner -strict exit4` 자체 서명·체인 및 streaming 경고는 보존하고, 원본 AAB의 pinned byte/hash/upload cert·JarFile signed와 별개로 취급. 무경고/모든 reader 완전검증으로 PASS 표현 금지.
- **기존 승인 범위 내** `RELEASE-004-ALPHA87-OFFLINE-QA.md`의 **마지막 APK 준비 단계** 우선: 신원 확인된 AAB에서 공개 bundletool로 신규 QA 인증서 APKS/범용 APK 만들고 `apksigner` 확인까지. **신규 AVD/ADB/기기 설치·앱 시작·오프라인 기능 시험은 여전히 STOP**. 이를 위해 AVD 첫부팅 인터넷 차단 gate를 임의로 완화하지 않는다.
- 현재 차단 `NEW_AVD_FIRST_BOOT_EGRESS_BLOCK_NOT_PROVEN`은 신규 AVD 실행 전 확인 필요. 또는 사용자로부터 별도 '완전히 빈 게스트 첫 부팅만 허용, APK 설치 전 실효 차단'의 위험/범위 동의가 있어야 함. 호스트 전역 설정·다른 기기/AVD 건드리기 금지.
- AAB88 서명0/1, Gradle probe0/1, B backup/restore 각0/1 미소진. 앱88/runner/server 코드 변경·Play/Render/실구매/AI/TASK-026/028 재개 금지. **정적 APK 산출물만 REVIEW로 제출·종료**.

## 2026-11-05 APK 준비 실행 결과 — 현재 상태

최신 한정 승인을 수행해 **APK_ARTIFACT_PREPARED / DEVICE_QA_BLOCKED / REVIEW**로 제출한다. 변환1회 exit0 및 독립 서명·manifest·ABI·Hermes 검증 완료. 집계 파서의 minSdk 필드명 오류는 성공한 원시 출력만 재해석해 수정했고, 변환·서명·apksigner·badging 재실행0이다. [상세 결과](reports/RELEASE-004-ALPHA87-APK-PREP-RESULT.md)를 따른다. AVD/ADB/설치·앱 실행0, HOLD·기존 승인 횟수 유지. 다음 TASK를 자동 발행하지 않는다.

## 2026-11-05 최신 REVIEW — APK 산출물 수용, AVD 첫부팅 조건만 미결

- [APK 준비 검토](reports/RELEASE-004-ALPHA87-APK-PREP-CHATGPT-REVIEW.md): 기존 검증 AAB에서 신규 QA-only 키로 APKS 1회/APK 추출 1회, apk v2/v3 sign/manifest/ARM64/Hermes 검증 PASS. APK SHA256 5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb. JAR strict exit4/streaming 경고는 보존. 결과 파서 오류는 원시 도구 결과 재해석으로만 수정.
- **AVD 생성·첫부팅·ADB·설치·실기능 QA는 0회; DEVICE_QA_BLOCKED 유지.** 동일 산출물 재생성, Gradle/CI 또는 egress preflight 재시도 지시 금지.
- 다음 결정은 **신규 빈 AVD 한 개에 개인 계정·사용자 파일·앱 설치 없이 첫 부팅 1회에 한해 일반 네트워크 노출 가능성을 수용하는지** 별도 사용자 승인. 승인해도 새 AVD/ADB 식별·기존 기기 분리 사전검사 필수, 첫 부팅 뒤 Alpha87 앱 설치·실행 **전에** 실효 네트워크 차단 검증 필수. 미입증이면 STOP. 이는 현재 승인된 행동이 아님.
- Alpha87 미설치, Google 로그인·Render·AI·실결제 및 사용자 자료 접촉 금지. host-wide firewall/proxy/ACL/OS 권한 변경 금지. 88 AAB/Gradle probe 승인 각0/1, Track B HOLD, TASK-026/028 HOLD, PRODUCTION_NO_GO. 별도 GO 전 신규 TASK·AVD 부팅 금지.

## 2026-11-05 최신 사용자 승인 — 단일 새 AVD 최초 부팅 예외 (최신 우선)

- [신규 AVD 첫 부팅 예외 승인서](reports/RELEASE-004-ALPHA87-FIRSTBOOT-AUTHORIZATION.md)를 사용자 직접 승인으로 받음. [최신 실행 지시서 마지막 섹션](tasks/RELEASE-004-ALPHA87-OFFLINE-QA.md)을 우선. **모델: GPT-6 Astra / Ultra**.
- 신규 빈 AVD 1대 신규 identity/디스크/스냅샷/ADB server+serial 분리 후, 계정·개인정보·기존 앱/기존 데이터 없이 **최초 부팅 최대 1회** 기본 Android 시스템 서비스 네트워크 가능성 허용. **첫부팅 네트워크 차단 입증으로 표현 금지**. 기존 Flip5/다른 AVD·기존 사용자 데이터 조회·변경 금지.
- **Alpha87 앱 설치 전** NAT/Wi-Fi/netsim/호스트·IPv4/IPv6/DNS 등 현재 활성 통신 경로의 실효 egress 차단 입증. `airplane mode/WiFi off/restrict on` 단독으론 PASS 금지. 실패 시 **설치·앱 시작 없이 STOP**. 전역 OS 방화벽/proxy/ACL/관리자 설정 조작 불허. 온전히 신규 AVD 하나만 대상.
- 이미 준비된 QA APK SHA256 `5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb` 및 새 QA 서명만 사용, APKS/키 재생성 금지. 설치 후 오프라인 노트·실녹음/재생·앱 종료 후 데이터·읽기10회/다시 말하기1회/중복 방지 테스트. 온라인·실계정/구매/유료 AI/운영 서버 접속 금지.
- `coordination/reports/RELEASE-004-ALPHA87-FIRSTBOOT-QA-RESULT.md`와 CURRENT REVIEW를 push/SHA 대조 후 중단. 88 AAB 서명0/1, Gradle probe0/1, B backup/restore0/1, TASK-026/028 HOLD, Play·Render·실거래 금지, **PRODUCTION_NO_GO** 유지. 이 승인 등록 자체는 실제 AVD/ADB/설치/기능 시험이 아님.

## 2026-11-05 최초 부팅 사전검사 결과 — 현재 상태

[후속 결과](reports/RELEASE-004-ALPHA87-FIRSTBOOT-QA-RESULT.md)를 REVIEW로 제출한다. **WINDOWS_ADB_AUTH_HOME_ISOLATION_UNPROVEN / FIRSTBOOT_NOT_STARTED**. 기존 Windows 프로필 기본 인증키의 접근 분리가 입증되지 않아 AVD 생성·ADB 서버 시작·부팅0, 설치·기능 QA0으로 중단했다. 기존 APK의36,037,610bytes·승인 SHA256 재대조 일치, APK/APKS/키 재생성0. 최신 빈 AVD 첫 부팅 예외 승인을 부정하거나 과거 Gradle/네트워크 사전검사를 반복한 결과가 아니다. 후속 설치 전 차단 관문은 미도달이며 모든 HOLD와 승인 미소진 상태를 유지한다.

## 2026-11-05 ChatGPT 최신 검토 — ADB 기본 Windows 인증키 경계

- [결과 REVIEW](reports/RELEASE-004-ALPHA87-ADB-CHATGPT-REVIEW.md) 수용. 현재 adb.exe의 AOSP 코드는 Windows 기본 프로필 아래 adbkey를 먼저 로드하고 `ADB_VENDOR_KEYS`는 추가 입력. 다른 ADB 서버 포트·ANDROID_SDK_HOME/USERPROFILE 변수만으로 원본 키 접근 차단 불충분. `WINDOWS_ADB_AUTH_HOME_ISOLATION_UNPROVEN`은 근거 있는 STOP, AVD 준비 실패/앱 QA 실패와 구분.
- **다음 owner 결정:** 새 Windows QA 전용 표준 로컬 계정 1개만 신설(또는 이미 존재하는 사용 가능한 표준 QA 계정 지정)해 ADB 기본 CSIDL_PROFILE·ADB 키·AVD/ADB server와 private 파일 접근 경계를 검증. 로컬 계정 생성은 관리 변경이므로 **명시 사용자 승인 필요**. 별도 권한 없이 관리자 UAC·계정 만들기·기존 보호파일/ACL 접근·OS/방화벽 설정·AVD/ADB 실행 금지.
- 별도 계정이 없다면 기존 키를 읽을 수도 있는 같은 사용자 프로필에서 무리하게 반복 시도하지 않음. 새로운 계정 구축 시에도 QA APK 외 비밀/기존 사용자 소스·캐시·Google 로그인·서버 운영 접근 금지. 기존 하나의 빈 첫부팅 0/1 승인은 유지되고, 로그인/네트워크/ARM64 안전 통과 후에만 Alpha87 install/기능 QA.
- 이미 준비한 v87 QA APK SHA256 `5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`, 기존 AAB/QA cert 보존. AAB88 0/1, Gradle 0/1, B backup/restore 각0/1, TASK-026/028 HOLD, NO_PLAY_PUBLISH/NO_LIVE_DEPLOY/PRODUCTION_NO_GO.

## 2026-11-05 최신 사용자 승인 — Windows 표준 계정 1개 조건부 QA

- 현재 최신 유효 [Windows QA 전용 계정 승인서](reports/RELEASE-004-ALPHA87-WINDOWS-QA-ACCOUNT-AUTHORIZATION.md)와 [RELEASE-004-ALPHA87-OFFLINE-QA 지시서 마지막 절](tasks/RELEASE-004-ALPHA87-OFFLINE-QA.md) 적용. **GPT-6 Astra / Ultra**.
- **승인 완료:** 새 표준(non-admin) Windows 로컬 QA 계정 *1개* 최소 관리자 UAC로 생성; 암호는 Windows 대화형 보안 UI에서 사용자만 입력. 대화형 입력 불가·OS 관리 권한 문제면 실행0으로 STOP. Microsoft/도메인 연결·기존 사용자 계정·기본 profile ACL/키 변경 금지.
- 분리된 Windows SID/token, `CSIDL_PROFILE`·ADB 기본 adbkey 경로, 기존 보호 폴더에 대한 OS 접근 DENIED 확인. 기존 키 본문·해시·목록 열람 금지. 다른 AVD·Flip5·기존 ADB5037 제어 금지. ADB의 USB/mDNS/emulator 자동 탐색 차단 입증 불가 시 서버 시작 전 STOP.
- 검증된 공개 SDK/이미지와 준비된 Alpha87 QA APK `5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`만 새 QA 프로필에 격리 복사. APK/APKS/테스트서명키 재생성 금지. 이후 신규 빈 AVD 1대 최초 부팅 최대1회(기본 Android 시스템 통신 가능성만 허용), APK 설치 전 모든 관련 네트워크 egress 강제 차단 증거 필요. 미입증 시 앱 설치/실행 금지.
- 네트워크 차단 후에만 offline 질문노트/실녹음/재생/재시작/읽기10회/다시 말하기1회 QA. 독립된 사용자 자료와 보호 입력·Play/Render/AI/구매 금지. 결과 `RELEASE-004-ALPHA87-WINDOWS-QA-RESULT.md` 및 CURRENT REVIEW를 push 후 STOP.
- **현재는 승인 등록 단계; Windows 계정 생성, ADB/AVD/부팅, APK 설치·기능 검증 아직0회.** 기존 첫부팅 0/1, 앱88 signing 0/1, Gradle probe 0/1, B backup/restore 0/1 유지. 앱88/runner/server/기존 QA 키·Flip5·다른 AVD 불변. TASK-026/028 HOLD / PRODUCTION_NO_GO.

## 2026-11-06 Windows 표준 QA 계정 단계 — 현재 결과

[Windows QA 결과](reports/RELEASE-004-ALPHA87-WINDOWS-QA-RESULT.md)를 REVIEW로 제출한다. 협업 원격 `3bb31b56f0c89ac23f65e098f3f7a85fcd172a07` ff-only 및 workspace 검사 통과, 앱88/runner/server 원격 SHA 유지, 기존 QA APK의36,037,610bytes·승인 SHA256 재대조 일치. **INTERACTIVE_USER_ACTION_NEEDED**: 새 계정 생성은 재승인 불필요하나 사용자가 Windows 보안 UI에서 직접 수행해야 하는 UAC·암호 설정 완료가 확인되지 않았다. Codex 계정 생성 명령0·암호 생성/수신/주입0·계정 관리 UI 조작0·신규 계정/token 검증0. ADB/AVD/첫부팅/설치/기능 QA는 모두 미도달·0회이며 실패로 판정하지 않는다. 새 계정 생성 여부를 알기 위해 기존 계정 목록을 열지 않았다. 보안 입력 완료는 후속 격리 성공을 대신하지 않으며 모든 HOLD·미소진 승인·기존 증거를 유지한다.


## 2026-11-06 최신 사용자 결정 — Flip5 동일 서명 데이터 보존 QA로 전환

사용자는 Windows 신규 계정/AVD 대신 연결된 Flip5를 직접 또는 Codex 제어로 사용하고, Documents에서 기존 인증서를 찾아 **실제 설치본과 같은 개인키로만 QA**를 진행하도록 지시했다. [최신 승인서](reports/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-AUTHORIZATION.md)와 [실행 지시서](tasks/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA.md)가 이 좁은 범위에서 기존 Windows QA 지시보다 우선한다. 기존 Windows QA 보고의 계정 생성0/AVD0·최초 부팅0/1 미소진은 변경되지 않는다.

Flip5 현재 설치본 서명/버전은 **아직 실측하지 않았다**. 과거 v24 debug signer 일치 기록은 단서이며 Play 업로드 cert로 Flip5 설치본을 대체할 수 있다고 가정하지 않는다. 앱 삭제/데이터 초기화·downgrade·다른 기기 접촉 금지. 실제 설치 전 키 매칭, Android 서명·버전 조건, 복구 가능한 데이터 보존, 오프라인 차단을 각자 증명한다. 위험 미해소면 설치0 REVIEW/STOP. App88 AAB 서명0/1, Gradle probe0/1, Track B backup/restore 각0/1, TASK-026/028 HOLD, AAB_READY=false, PRODUCTION_NO_GO 그대로.

## 2026-11-06 Flip5 설치본 서명 실측 — 현재 결과

[Flip5 결과보고서](reports/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-RESULT.md)를 REVIEW로 제출한다. 실행 기준 원격 `1e02232bbd899d7a2fe25b05b6503c3c6232d980`. 현재 설치 base APK37,388,034bytes / SHA256 `303c11ae37c077aa0a6f08baf914dc07789d0e893e0cfc5bfda6a74c593302ab`, package com.justspeak.app 1.1.5(84), signer1·v2/v3 검증 통과. 실제 cert `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`. Documents 한정 debug/public upload cert 불일치; PKCS12는 무암호 공개 cert 미반환으로 미검증이며 모든 후보 개인키 사용 가능성은 미입증이다. 관문2 **SIGNER_MISMATCH_OR_KEY_UNAVAILABLE**에서 중단, 이후 데이터 복구/오프라인 관문 NOT_REACHED·서명/설치/앱 실행/기능 QA0. 로컬 공개 도구 경로 파서 오류2개를 수정해 이미 추출한 APK만 검증했고 기기 조회·추출/검증도구 재시도0. 키/원본/기존 앱·사용자 자료 변경0, 신규 계정/AVD/Play/Render/구매/AI0, 모든 HOLD 유지.


## 2026-11-06 최신 한정 후속 — 사용자 지정 PKCS12 한 파일 확인

사용자는 직전 [Flip5 signer REVIEW](reports/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-RESULT.md)의 미검증 `JUST_SPEAK_UPLOAD_CANDIDATE_1`과 관련해 Documents의 just-speak Play 업로드 PKCS12 파일을 직접 지목했다. [신규 지시서](tasks/RELEASE-004-ALPHA87-P12-SIGNER-CHECK.md)는 그 지정 후보의 공개 인증서 SHA256을 사용자 직접 비노출 입력을 통해 확인하고, 실제 Flip5 설치본 인증서와 일치할 때에만 개인키 사용 검증·이후 QA 보호 관문으로 넘어가게 한다. 공개 upload cert E7E31A…와 설치본 CF3129…가 불일치한다는 **기존 실측**을 지우지 않고, PKCS12 미확인 상태를 불일치로 단정하지 않는다. 안전한 입력 불가·cert 불일치면 서명/설치0 REVIEW/STOP, Play 업로드·키 재설정/새 키 생성 금지.

새 후속 작업 **아직 미실행**. 기존 Flip5 앱 1.1.5(84), 데이터/기기 보존, 앱88/runner/server 불변. 최초 부팅0/1·88 AAB sign0/1·Gradle probe0/1·Track B0/1 미소진, TASK-026/028 HOLD, AAB_READY=false, PRODUCTION_NO_GO.

## 2026-11-06 지정 P12 단일 확인 — 현재 결과

[지정 P12 결과](reports/RELEASE-004-ALPHA87-P12-SIGNER-CHECK-RESULT.md)를 REVIEW로 제출한다. 실행 기준 원격 `2fd7e0df13ada4b7457ecd4951f37ace5911a217` ff-only/workspace 통과·보호 SHA 유지. 지정 파일의 정규 동일성·reparse 경계 없음 확인. 첫 helper는 Windows JDK fileKey 미반환을 자체 오류로 처리해 표시 전 중단(load0); 보완 후 실제 표시된 입력창1회는5분 제출 대기 뒤 종료(exit0, storeLoadAttempts0). **SECURE_PASSWORD_INPUT_NEEDED / CERTIFICATE_UNVERIFIED**. FILE_READ_ATTRIBUTES-only handle이 쓰기/삭제를 막는다는 초기 주장은 독립 검토에서 철회·정정 기록 보존. 추가 입력창/암호 재시도0, 새로운 P12 인증서·개인키 사용 증거 없음. 기존 설치본 signer는 직전 CF3129…971D115B 실측을 재사용하며 이번 기기/ADB/서명/설치/앱 실행/QA 모두0. 모든 HOLD·승인 미소진·기존 증거 유지.

## 2026-11-06 최신 사용자 지시 후속 — 저장 암호 파일 인증 완료

같은 보관 위치의 password 파일로 인증하라는 사용자 직접 지시를 지정 대응 파일1개와 CurrentUser DPAPI 해제에만 적용했다. [후속 결과](reports/RELEASE-004-ALPHA87-P12-SIGNER-CHECK-RESULT.md): 읽기·해제·P12 Decode·MAC 검증 각1회, **MAC=true / 고유 cert E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0 / 설치본 CF3129…971D115B와 MISMATCH**. P12는 더 이상 공개 cert 미검증 상태가 아니다. 개인키 사용/import/export0 및 사용 가능성 UNVERIFIED, 서명/설치/기기/앱 실행/QA0. 신규 helper는 FileAccess.Read + FileShare.Read로 입력을 처리했고 이전 metadata-only 보장 오류를 재사용하지 않았다. 비밀값 출력/복사·추가 후보 탐색·재시도0. 과거 입력창 시도의 당시 load0와 한계 기록은 보존하며 모든 HOLD/승인 횟수를 유지한다. REVIEW 제출 뒤 다음 TASK 없이 종료한다.
