# TASK-028 R1 — 승인된 네트워크 위험 정책과 단발 CI 등록

작성: Codex / 2026-11-02 KST. 최종 판정은 ChatGPT 검토 대상이다. 이전 [IMPLEMENTATION](TASK-028-IMPLEMENTATION.md), [VALIDATION](TASK-028-VALIDATION.json), RESULT의 두 과거 구간은 보존한다.

## 승인 및 변경 범위

- 협업 시작 HEAD: `e8044f26d28b1affcb06c0db65cab3cd621319cf`; clean fetch/ff-only 후 지시 HEAD: `e1816f40f2e1bab5be786d63e46d2fdcd7543f8b`.
- [TASK-028](../tasks/TASK-028.md) 마지막 추가 승인과 [NETWORK-RISK-AUTHORIZATION](TASK-028-NETWORK-RISK-AUTHORIZATION.md)을 적용했다. 요청 모델/추론은 GPT-6 Astra / Ultra이며 독립 검토 에이전트에 해당 설정을 명시했다. 주 세션의 실제 모델 전환 여부는 별도 확인 가능한 텔레메트리가 없어 주장하지 않는다.
- 고정 앱 source `859b9c3e84fd6a8897b5c440f212b876206637fb`, 부모 `8a4ebac45b89e2ea0da99bde130b595c8e1298ef`, 기존 공개 입력 **344경로/343blob**을 재사용했다. 앱/Gradle/lock/Release 가드를 수정하지 않았다.
- 정책 상태: **ONE_SHOT_STANDARD_HTTPS_EGRESS_RISK_ACCEPTED**. 통제 상태: **NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED**. npm/Gradle/sdkmanager의 최종 redirect host 또는 plugin의 외부 통신을 봉쇄하는 firewall/proxy가 구현됐다는 뜻이 아니다.

## 구현 변경

1. 기존 transport hard-block을 단순 true로 바꾸지 않고 승인 commit/blob/digest, source, 경로/blob 수, job/Gradle/비용 한도를 확인하는 정책 검증 함수로 바꿨다. 명시적 위험 수용과 통제 미구현 값을 각각 검사하며 불일치를 차단한다.
2. 원천 HTTPS/공개 registry, npm lock SHA512, Gradle 공식 ZIP SHA256, Android 패키지 버전, Git 최소 blob 취득 및 source token 단계 분리를 유지했다. npm strict SSL을 명시했다. build 자식 환경에는 source Git token, PAT, OIDC, repo/environment secret을 전달하지 않는다. GitHub 플랫폼이 제공하는 token 자체가 완전히 없어졌다고 주장하지 않는다.
3. 기존 첫 Bash run 블록은 약44,417자로 GitHub의 단계별21,000자 한도를 넘었다. 새 도구 설치 없이 지원되는 `shell: python3 {0}`로 변경하고 검토된 Python driver를 세 literal chunk로 나눴다. 조립 전 prefix 해시와 실행 전 전체 driver SHA를 검사한다. 실제 작성된 Bash 프로그램은0개다.
4. 계정 확인 증거 [PREFLIGHT](TASK-028-R1-PREFLIGHT.json)의 SHA/시각을 workflow에 바인딩했다. 실행 직전 재측정은 별도 [PREDISPATCH](TASK-028-R1-PREDISPATCH.json)에 기록했다. 과금 설정 변경은0이다.
5. 수동 trigger만, 표준 ubuntu-24.04 job1개/60분, run number/attempt1, contents:read, 고정 공식 upload action, 캐시 없음, :app:bundleDebug 최대1회, disposable Debug key 최대1개, private artifact100MiB/1일 제한을 유지했다. 빌드 오류 뒤 우회/재시도는 없다.

## 확정된 바이트 및 등록

| 항목 | 값 |
|---|---|
| 기본 브랜치 | `p1-ai-quality-spike` |
| 등록 전 HEAD | `bbe6075cb5134ac173442c5f17fcd02e749ccae5` |
| 등록 커밋 | **`f09490205aeaff90438b8f08040acb50096432f7`** |
| 최종 workflow SHA256 / bytes | `d950726b6c493b53d7564baa4913eaa8f08b116612f940d77bb43b3a7e6c2714` / 58,445 |
| workflow Git blob | `5f286e4ae82210eed9e1d139ea1866eb58788042` |
| INPUTS SHA256 / bytes | `4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb` / 108,958 |
| INPUTS Git blob | `7417a335b95b56752fdb8205b943e5ab6a1a1455` |
| driver SHA256 / bytes | `590349f3bcceeeb24cc444cdff609fd31aab91049f5c00953d5de9de3aa226b3` / 45,890 |
| 공식 upload action | `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| 네트워크 승인 원시 Git SHA256 | `f2afe1ed1e2b4c738ad31e7aa10d0719563e80730cacfac1295bf46c13827070` |
| 승인 blob | `74576bfbed8790a4f4ae79bfd9e45874271e4cf5` |

등록 커밋의 부모와 diff를 검사한 후 expected HEAD를 지정한 일반 fast-forward ref 갱신을 사용했다. 추가된 파일은 다음 **2개뿐**이며 기존 파일 삭제/변경, 전체 branch merge, force 갱신은 없다.

- [등록된 workflow](https://github.com/guinevere-dk/just-speak/blob/f09490205aeaff90438b8f08040acb50096432f7/.github/workflows/task028-debug-aab.yml)
- [등록된 공개 입력 명세](https://github.com/guinevere-dk/just-speak/blob/f09490205aeaff90438b8f08040acb50096432f7/coordination/reports/TASK-028-CI-INPUTS.json)

등록 후 GitHub API에서 두 파일의 원시 bytes를 읽어 로컬 검토 바이트와 정확히 비교했다. INPUTS의 DRAFT/0회 metadata는 최초 명세 작성 시점 기록이다. 파일 allowlist와 digest를 바꾸지 않기 위해 보존했으며 실제 실행 횟수는 후속 RESULT/CI-EVIDENCE가 기준이다.

lock은 이전 검증대로 원시 Git LF SHA `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce`에서 해당 파일만 가역적인 CRLF checkout 표현으로 재현한다. 승인 SHA `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`는 유지하며 의미/내용 변경이 아니다. 이미 검토한344개 입력 전수감사는 반복하지 않았다.

## 집중 검증

- YAML 파싱/구조, Python run5개 AST, 조립 driver AST/해시, trigger/job/권한/action pin/입력 및 token 경계 독립 검토 통과.
- 각 run 문자 수: **16,256 / 16,410 / 14,609 / 422 / 420**. 모두21,000 미만. Bash 문법 검사는 **해당 없음(작성된 Bash0개)**이다. 전체 CI driver는 로컬에서 실행하지 않았다.
- 위험 정책 함수만 import 없는 최소 AST로 추출해 **11개 통과/0개 실패**: 승인 정상1개, 위험 수용/통제 미구현/승인 상태/승인 source/독립 source/경로 수/blob 수/job/Gradle/비용 drift 거부10개. 해당 AST SHA256 `fe4802abe139376490476820894f81cc3d4e938146edf4e352c245f5814cde83`.
- 최종 billing 상수 바인딩 후 다시 YAML/모든 Python AST·driver 동일성·manifest byte 동일성 검사 통과. 실제 runtime/AAB 결과는 이 정적 검사와 분리해 RESULT에 기록한다.
- 공식 [workflow 문법](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsrun)의21,000자 run 제한 및 custom Python shell을 적용했다.

## 계정 및 등록 부작용 확인

- 12:23:15Z 등록 전, **12:30:15Z 실행 직전** 읽기 전용 확인: GitHub Free, Actions compute $0/$12, Actions storage0/0.5GB, Packages storage0/0.5GB·transfer0/1GB. account Actions/Packages 예산 각각$0, **Usage blocked**. 실제 추가 청구$0 조건을 이 계정 상태와 한도 내 단발 실행으로 확인했다. 후행 사용량/청구 집계 지연 가능성은 별도 기록한다.
- private repo, push 권한, 기본 branch 비보호, 기존 workflow/run0; 등록 후에도 자동 실행0. Actions 허용, 기본 token read, 외부 workflow 접근 불가, 기본 job log90일. workflow artifact의1일 보존과 플랫폼 job log90일은 다르다.
- Webhooks0. 필요한 Render 연결 metadata만 읽기1회: 서비스2개 모두 기본 branch와 다른 source branch, autoDeploy/previews OFF. 설정·서버 실행·환경 비밀·로그·DB 접근은0. 기본 branch 등록으로 자동 배포할 연결은 확인되지 않았다.

## 보존 및 제한

이전 초안 두 파일162,746bytes는 그대로 보존했다. 새 R1 workflow 초안58,445bytes와 공식 보고서만 로컬에 추가한다. 로컬 앱 복사/의존성 설치/Gradle/키 생성/ACL/기존 파일 삭제는0이다. 새 증거의 metadata만 집계하고 기존 대규모 캐시/보호 입력을 재스캔하지 않는다. 실패/검토용 파일과 공식 보고서는 C등급으로 보존한다.

TASK-026 **BLOCKED/HOLD** 유지. **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH**. TASK-029를 시작하지 않는다.
