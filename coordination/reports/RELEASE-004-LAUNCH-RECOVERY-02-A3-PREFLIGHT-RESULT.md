**출시상태: NO-GO / 11월 11일 납기 초과**

# LAUNCH-RECOVERY-02 — a3 사전 무결성 보완 / REVIEW

2026-11-14 KST. **구현·공식 검증 PARTIAL, 실행 판정 BLOCKED_BOOTSTRAP_INVENTORY_COMPLETENESS_UNPROVEN.** 알려진 누락 3개와 추가 필수 입력 6개를 공식 원문·제공 체크섬으로 대조하고, 기존 812개 pin을 보존한 821개 후보를 실제 생성·검증했다. 그러나 추가 누락 후보의 전이·상속 범위가 완결되지 않아 **a3는 0회**, 마지막 1회는 미소진이다. 정적 검사 통과를 실제 Gradle 그래프 확보로 대체하지 않았다.

- 지시 기준: `28279263e32d17ce7203ca1343cce781757fadac`. canonical 폴더의 깨끗한 상태를 확인하고 fetch/ff-only로 최신 조건부 승인과 CURRENT를 읽었다.
- 구현 커밋: **`e2651edfd4a0d8455e4403e0e25fd67a62e5a83e`**, 검사기·실행 차단·시험 5파일. 동결 앱/runner/서버 브랜치는 변경하지 않았다.
- [사전검사 요약](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/preflight-summary.json) · [공식 파일별 URL·크기·SHA·체크섬 증거](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/official-input-provenance-a3.json) · [정적 후보 전체 목록](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/static-bootstrap-inventory.json).

## 실제로 해결한 부분

| 파일 | 공식 검증 및 필요 근거 |
|---|---|
| Kotlin serialization compiler 2.1.20 JAR/POM — 2파일 | a2에서 실제 요청 후 거부된 파일. Central 원문이 기존 cache 2파일과 바이트 단위 일치, 제공 SHA1 일치 |
| gson-parent 2.8.9 POM | Gson 2.8.9의 parent이자 a2 실제 거부 입력. 공식 원문/cache/제공 체크섬 일치 |
| auto-parent 6 POM | AGP 8.12.0 → bundletool 1.18.1 → auto-value-annotations/parent 1.6.2의 parent |
| jaxb-parent 2.3.2 POM | AGP 8.12.0 → jaxb-runtime/runtime-parent 2.3.2의 parent |
| commons-parent 52, apache 23 POM — 2파일 | AGP 8.12.0 → sdk-common 31.12.0 → commons-compress 1.21의 parent 연쇄 |
| android-test-plugin-host-coverage-proto 31.12.0 POM/JAR — 2파일 | AGP 8.12.0 공식 POM/runtimeElements에 명시된 직접 runtime 의존성. Google Maven 원문·SHA1 대조. 추가 runtime protobuf-java 3.25.5는 기존 등록 |

**총 9파일·7좌표**다. 이 중 기존 실행 cache와 직접 대조한 것은 알려진 3파일이며, 나머지 6파일은 공식 원문 검증이다. 새로운 공식 파일은 기존 cache에 넣지 않았다. coverage `.module`은 공식 404로 기록했으며 존재하는 artifact로 세지 않았다. Apache23의 추가 parent는 없다. 부모 POM의 dependencyManagement·pluginManagement·시험 선언을 runtime JAR 요구로 승격하지 않았다.

공식 HTTPS 요청 **37회**, 확인된 응답 본문 합계 **728,037bytes**, 자동 재요청0이다. TLS·헤더·404 오류 본문을 포함한 물리 전송량은 이 수치와 다르다. HTTPS canonical Central/Google URL만 사용하고 리디렉션을 따르지 않았다. 모든 존재하는 제공 SHA1/SHA256을 원문과 대조했다. ASC는 있으면 보존했지만 **독립 publisher PGP 검증은 0건**이다. 동일 출처 원문/체크섬의 일치를 독립 서명 인증이라고 보고하지 않는다.

`official_amendment.py`는 고정된 a2 정책·manifest와 검토된 provenance SHA를 입력받는 순수 변환기다. 정확한 GAV/파일/공식 URL·크기·원문·제공 체크섬·cache 대조 상태를 검사하고, 기존 artifact나 checksum의 교체·중복을 거부한다. 최대 32개라는 내부 방어 상한은 임의 32파일 취득 승인이 아니다. 입력 수집이나 필요성 판단을 자동 수행하지 않으며, provenance의 자기 해시만으로 원격 배포자를 인증하지 않는다.

| 정책 | 기존 a2 → 이번 미실행 후보 |
|---|---|
| component / artifact | 317 / 809 → **324 / 818** |
| checksum / 검토된 대안 | 812 / 3 → **821 / 3** |
| 기존 pin 제거·교체 | **0** |
| 기존 정책 SHA256 | `4ee2bd7c194b4c41414ed0e2d63306592a8f5da0db0ebc78ce0587e4072799ea` |
| 후보 정책 SHA256 | `ac8614ad1e36dc3f8fad606c3e748abb62f6b7ee819fa42d80d636c0c1c7b8c7` |
| 후보 manifest SHA256 | `2ac8cf0ac5309d7865e20afac053b5be36b8ba8f53cdeefb3e03fcd26a836fee` |
| 공식 비교 provenance SHA256 | `89484aea1c0147451c8f1591e5338af9efb11f9b14d9692079b1f3a51c83d09d` |

[후보 XML](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/verification-metadata-a3-candidate.xml) · [변환 요약](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/policy-amendment.json). 독립 검토에서 공식 bytes로 후보 XML을 그대로 재현하고 manifest 의미도 일치함을 확인했다. 원문·ASC·완전한 후보 manifest는 로컬 증거로 보존했다. 기존 실행 정책에 적용0, Gradle이 이번 후보를 수용했다는 주장도 없다.

## a3를 보류한 정확한 이유

보존된 공식 **POM 310개와 Gradle metadata 61개**를 기존 SHA에 대조하고, 고정 소스·포함 Expo/RN 플러그인의 bootstrap 루트와 부모·전이 선언을 추적했다. 초기 미등록 좌표 후보 **71개** 중 새 공식 확인과 겹치는 좌표는 5개다. 나머지 **66개 후보**와 **속성/상속 버전 해석이 필요한 선언 48개**는 아직 판정되지 않았다. compiler와 apache23은 초기 71목록 밖에서 추가 확인한 2좌표다.

이 숫자는 실제 필요 JAR 개수나 Gradle unresolved edge 수가 아니다. 서로 겹치는 선언이 있으며, 실제 선택 결과로 제출하지 않는다. AGP8.5 계열 48개를 낮은 버전이라는 이유만으로 제외하지 않았다. 최종 JAR 선택에서 탈락하는 버전도 POM은 먼저 읽힐 수 있다. protobuf-javalite3.25.5와 slf4j1.7.36은 각각 특정 경로의 exclusion만 증명했으며 모든 경로에서 불필요하다고 가정하지 않았다. 관리 항목 **411개**, test/provided/optional 선언 **206개**를 필수 runtime 다운로드 목록에 무차별 포함하지 않았다.

현재 지시서는 “추가 누락이 크거나 인벤토리 완결성을 판단하기 어렵다면 a3 실행 없이 REVIEW/BLOCKED”를 요구한다. 따라서 **단일 최우선 차단은 bootstrap의 필요한 metadata/artifact 범위를 아직 유한하고 충분한 목록으로 입증하지 못한 것**이다. 알려진 3파일만 고쳐 마지막 호출을 소비하지 않았다. 캐시 hash 자동 신뢰, 검증 완화, 무차별 `--write-verification-metadata`는 0회다.

실행기 후보는 a3만의 승인·원래 baseline·a2 표식/영수증·누적150분·호출20분·진입12GiB를 결속하도록 수정했다. 정책과 완료된 사전검사 SHA가 비어 있으면 Python·PowerShell 모두 `GRAPH_A3_POLICY_OR_PREFLIGHT_UNBOUND`로 거부한다. 현재 부분 사전검사 보고서로는 실행할 수 없다. 현재 두 SHA는 의도적으로 미결속 상태다. a3 폴더·계획·호출 표식·실행 영수증을 만들지 않았다.

실제 Release graph 없음, graph 검사기 **NOT_RUN_NO_GRAPH**, component/edge/variant/constraint/unresolved 수 **UNKNOWN**. CMake/native `0xC0000142` 문제를 시험하거나 해결했다고 주장하지 않는다.

## 검증·자원·보존

관련 최종 시험 **460 PASS / 0 FAIL / 0 제외**: launch_recovery02 227, public_closure 71, aab88_candidate 27, hosted_graph 10, hosted_graph02 125. 공식 파일·URL·체크섬 오염 거부, 기존 pin 보존, 불완전한 사전검사·a4·누적 시간 축소 거부와 실제 PowerShell 5.1 함수 검증을 포함한다. workspace:check·Python/PowerShell 구문·diff 검사 통과. [시험 및 초기 도구 오류 기록](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/validation.json).

현재 재개 전 차감 **6,845,917ms(114분05.917초)**를 승계했다. a2 실행 종료 누적6,222,748ms에 후속 작업을 보수적으로 13:15 KST까지623,169ms 더했다. 완료된 REVIEW 대기13:15~13:30 KST만 제외하고 이번 준비부터 보고까지13:30부터 계속 가산한다. 예산을 리셋하지 않았다. [시간 회계](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/budget-accounting.json) · [최종 자원 관측](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/resource-observation.json).

13:52:22 KST 최종 관측 누적 **8,188,112ms =136분28.112초 /150분**, 호스트 RX **4,004,042,410bytes /8GiB**, C: 여유 **13,074,558,976bytes**다. 원래 어댑터 집합/수신 counter의 연속성을 확인했다. 후속 문서·커밋·푸시·원격 확인 시간을 보수적으로13:58 KST까지 포함한 최종 이월은 **8,525,917ms =142분05.917초**, 남은 시간 **474,083ms =7분54.083초**로 잡는다. 이는 실제 최종 관측과 구별되는 상향 차감이며, 이 경계 전 작업을 중단한다. 비용0원, 실제 Gradle0회다.

batch에는 쓰기0이므로 대규모 전수 재귀 조사는 반복하지 않았다. 마지막 실제 root 측정 **4,943,787,148bytes**는 a2 종료 시점의 값이며 이번 재측정으로 주장하지 않는다. 이번 신규 공식 자료·시험 로그·후보는 workspace 증거 폴더에만 보존했다. 공유 Windows의 파일/네트워크 접근과 quota는 OS 강제 격리로 증명되지 않았다는 기존 한계를 유지한다.

기존 승인·a1/a2 정책·manifest·표식/영수증 **10개 SHA** 및 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, frozen runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 참조 일치. 전체 사용자 자료/캐시를 재해시했다고 주장하지 않는다. 보호 파일 접근·기존 캐시 쓰기·삭제·실기기·Play·Render·실결제·유료 AI 모두0. [보존 증거](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/preservation.json).

## 출시 관문과 한 가지 최소 후속 선택지

- **L1 BLOCKED→BLOCKED:** 공식 9파일 검증·821pin 후보·460시험은 진전이다. 실제 Release graph/전체 closure/서명 Internal88 부재는 남는다.
- **L2~L5 BLOCKED→BLOCKED, L6 UNKNOWN→UNKNOWN**, 해제0/6. 이번에 운영/Play/실기기 관문을 시험하지 않았다.
- **권장 후속 한 가지:** 동일 TASK에서 기존 66후보·48선언을 출발점으로 **공식 metadata만으로 parent·property·import-BOM·exclusion/variant 문맥을 완결**한다. 필요한 POM/module과 실제 필요한 artifact를 구분하고 각 파일을 공식 대조한다. 모든 후보 JAR를 일괄 다운로드/신뢰하지 않는다. 명확한 목록·정책·동일 baseline·남은 자원과 공개 입력 봉인이 완료될 때만 **남아 있는 a3 한 번**을 검토한다.
- 이를 끝낼 작업시간이 부족하므로 **기존 누적150분을 최대240분(+90분)으로 늘리는 한 묶음 승인**을 다음 검토에 제안한다. 기존 사용분 승계, RX8GiB/root10GiB/진입12GiB/0원/strict, a3≤20분·최대1회·a4 금지는 유지한다. 이 증액은 **제안이며 미승인·미적용**이다. 추가 Gradle 횟수나 AAB/서명 권한을 요구하는 제안이 아니다. 목록이 계속 불명확하면 같은 STOP 조건을 유지한다.
- graph가 확보돼도 전체 release 입력 무결성·native 환경·서명 AAB·Internal/E2E·비용/복구·Play 정책 관문이 남는다. 검증 근거 없이 새 출시일을 약속하지 않는다.

추가 batch **2/3**, a3 **0/1 미소진·조건 미충족 HOLD**, 이전 Phase A **1/1**, AAB 빌드·서명 **0/1**. **AAB_READY=false / PRODUCTION_NO_GO**, TASK-026/028·Track B HOLD 유지. REVIEW 제출 후 중단하며 다음 TASK를 시작하지 않는다.
