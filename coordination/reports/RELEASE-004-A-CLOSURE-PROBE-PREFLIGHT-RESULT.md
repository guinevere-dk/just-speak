# RELEASE-004-A-CLOSURE — 공개 Gradle 진단 사전검사 결과

2026-11-05 KST · **REVIEW / PREFLIGHT_NO_GO / GRADLE_PROBE_NOT_STARTED**

## 승인과 고정 기준

최신 사용자 메시지는 공개 Gradle 그래프 진단을 최대 1회 조건부 승인했다. 첫 조건은 기존 소스·캐시·보호 입력·기기에 접근하지 못하는 **실제로 존재하는 독립 OS 격리 환경**의 검증이다. 이후 공개 입력 무결성, HTTPS 허용 목록, 자원 제한, 자손 종료와 출력 보호도 실제 강제되어야 한다. 이전 CURRENT의 신규 승인 필요 문구를 이유로 최신 조건부 승인을 부정하지 않았다.

- 협업 기준: `c08bc93e850632e461547dd8eb81469103627aa0`; 깨끗한 작업 트리에서 원격 fetch와 fast-forward 동기화 후 확인.
- 지시서: [RELEASE-004-A-CLOSURE](../tasks/RELEASE-004-A-CLOSURE.md), [직전 결과](RELEASE-004-A-CLOSURE-RESULT.md), [ChatGPT 검토](RELEASE-004-A-CLOSURE-CHATGPT-REVIEW.md).
- 앱88: `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2` — 변경 없음.
- runner: `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad` — 변경 없음.
- 서버 후보: `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf` — 변경 없음.
- 지정 모델/추론: GPT-6 Astra / Ultra. 이번 변경은 이 보고서와 CURRENT 두 문서뿐이며 구현 커밋은 새로 만들지 않았다.

## 단일 실행 차단 사유

**`EXISTING_PUBLIC_ONLY_OS_ISOLATION_NOT_PROVEN` — 공개 입력만 허용하는 독립 OS 실행 대상과 현재 구성, 호스트 보호 영역·기기에 대한 접근 차단을 입증할 증거를 확인하지 못했다.**

현재 호스트 실행 환경은 원본 프로젝트의 공개 파일을 읽을 수 있으므로 요구된 독립 환경으로 사용할 수 없다. 아래 제한된 확인 결과는 “이 컴퓨터 어디에도 가상화가 없다”는 판정이 아니다. 실제로 사용할 수 있는 격리 대상과 접근 차단 증거가 식별되지 않아 첫 실행 조건을 통과하지 못했다는 판정이다. 사용자 지시에 따라 이 지점에서 기술 실행을 중단했다. 나머지 실행 조건은 **NOT_REACHED**이며 별도 실패 사유로 집계하지 않는다.

## 읽기 전용 확인과 한계

| 확인 범위 | 관찰 결과 | 해석과 한계 |
|---|---|---|
| 현재 호스트에서 원본 프로젝트의 공개 `package.json` 존재 확인 | 접근 가능 | 원본 소스를 공유하지 않는 게스트 실행이라는 증거가 아님. 보호 파일은 시험하지 않음 |
| System32의 고정 Windows Sandbox 실행 파일 경로 2개 | `WindowsSandbox.exe=false`, `WindowsSandboxClient.exe=false` | 해당 경로의 파일 존재 확인만 수행. 다른 격리 수단의 부재까지 주장하지 않음 |
| System32의 WSL 실행 파일 | `wsl.exe=true` | 실행 파일 존재만 확인. WSL·배포판 실행, 홈/드라이브 마운트 확인 또는 격리 시험은 하지 않음 |
| 특정 서비스·가상화 메타데이터 조회 | `vmms`, `vmcompute`, `hns`: `NOT_AVAILABLE_TO_QUERY`; `HypervisorPresent`: `UNKNOWN`; Hyper-V PowerShell 모듈 검색: 없음 | 조회 불가를 서비스 미설치·하이퍼바이저 비활성으로 해석하지 않음 |
| 기존 승인·격리 기록의 독립 검토 | 현재 조건을 충족하는 OS 격리 성공 영수증을 확인하지 못함 | 소스 경로 통제, Job Object 수명 관리, 동일 사용자 ACL은 독립 OS 격리의 증거가 아님 |
| 사용자 홈·서명키·DPAPI·Firebase·운영 DB·Android 기기 | 본문 열람·복사·접근 시험·기기 조회 0 | 접근 차단이 검증됐다고 주장하지 않음 |

기존 기록 근거는 [TASK-013 격리 설계](TASK-013-ISOLATION-DESIGN.md)의 OS sandbox 미확인, [TASK-014 결과](TASK-014-RESULT.md)의 파일·자식 프로세스·네트워크 통제 한계, [TASK-015 경로 검토](TASK-015-RELEASE-PATH-OPTIONS.md)의 게스트 환경 미검증, [TASK-026 ACL 승인](TASK-026-ACL-AUTHORIZATION.md)의 동일 사용자 접근 보존 범위다. 과거 관찰은 현재 환경의 부재를 증명하는 자료로 사용하지 않았다.

독립 검토는 관련 coordination 문서와 아래 기존 artifact root 5개의 **최대 깊이 3 파일명**에 한정했다. 격리 구성·영수증 이름을 찾았으며 node_modules, staging, payload, test-fixture 하위 트리는 제외했다. 원시 호스트 로그 본문은 열지 않았다.

- 기준 checkout: `artifacts/release-004-a-followup-20261104`, `artifacts/release-004-a-public-deps-0e632c59-20261104`, `artifacts/task-013-controlled-20261031-01`.
- runner checkout: `artifacts/release004-unblock-20261105`, `artifacts/release004-closure-20261105`.

이 확인은 홈 전체 검색이나 대규모 재귀·해시 감사가 아니다. VM/container/WSL 시작·생성, OS 기능 활성화, 계정·ACL·네트워크 정책 변경, 프로세스 명령행 수집은 수행하지 않았다. 기존 TASK-026 실행 공간이나 승인으로 대체하지 않았다.

## 실제 수행 횟수와 판정

| 항목 | 결과 |
|---|---|
| 조건부 공개 Gradle 그래프 진단 | **0/1 — 미실행, 승인 횟수 미소진** |
| Gradle/Java configuration·플러그인 실행·앱 빌드 | 0 |
| 진단용 공개 사본 생성·복사 / guard 예외 적용 | 0 / 0 |
| component·variant·constraint·unresolved edge 수집 | 0 — 실제 선택 그래프 없음 |
| 공개 플러그인 검증·HTTPS 강제·자원 제한·자손 종료·출력 보호의 후속 실행 gate | **NOT_REACHED** — 새 환경에서 검증했다고 주장하지 않음 |
| 다운로드·새 payload 복사·추출·설치·기존 파일 삭제 | 모두 0 |
| 원본 release guard·서명 정책·앱/runner/서버 코드 변경 | 모두 0 |
| `PUBLIC_CLOSURE_PASS` / `AAB_READY` | **false / false 유지** |
| 기존 AAB 서명 승인 | **0/1 — 미소진** |
| 트랙 B / TASK-026 / TASK-028 | **HOLD 유지** |
| Play·Render 변경, 실구매·유료 AI, 운영 DB·키 접근, 백업·복원·기기 설치 | 모두 0 |

재개에 필요한 것은 같은 조건부 승인의 반복이 아니라 **실제 독립 OS 실행 대상 및 그 현재 구성·접근 차단 증거**다. 실행 대상, 공개 입력 반입 경계, 호스트 홈·원본 소스/캐시·보호 파일·기기 비공유가 입증되어야 후속 gate를 검토할 수 있다. 이번 승인에서 새 OS 환경 생성이나 호스트 보안 설정 변경 권한을 추론하지 않았으며, 우회안을 실행하지 않았다.

## 검증·보존·제출

- 기준 workspace 검사 통과: 1.1.9(88), 기존 배포 계보 확인. runner 작업 트리와 고정 SHA 보존.
- 제품 코드 변경이 없으므로 기존 합성 종료 시험이나 앱 테스트를 재실행하지 않았다. 새 합성 fixture 0, 실제 Gradle 시험 0.
- 변경한 두 Markdown 문서의 상대 링크 14개 확인, 누락 0. diff 형식 검사 통과. 민감정보·사용자 홈 절대경로 패턴 검출 0이며 문서 본문과 변경 범위를 검토했다. 패턴 검사를 일반적인 비밀정보 부재 보장으로 확대하지 않는다. 정확한 제출 커밋은 Git 이력과 완료 응답에 기록한다.
- 기존 공개 manifest·보관 payload·원본 캐시·합성/실패 증거·보호 파일을 유지했다. 새 payload/작업공간 취득 0, 삭제 bytes 0. 문서 크기와 Git diff만 확인하며 볼륨 여유 변화나 확보량을 주장하지 않는다.
- 두 문서만 명시적으로 stage하여 일반 commit/push 후 원격 SHA를 확인하고 중단한다. **REVIEW** 제출이며 최종 PASS 판정이나 다음 TASK 발행이 아니다. 출시 상태는 **PRODUCTION_NO_GO** 유지.
