# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-028** |
| 상태 | **REVIEW — CMake 수정 초안·오프라인 검증 완료 / R2_OWNER_APPROVAL_REQUIRED / NO_DISPATCH** |
| ChatGPT 검토 | 대기. 직전 REWORK의 좁은 초안만 수행 |
| 권장 모델·추론 | **GPT-6.1 Sol / High** (좁은 CMake 진단·정적 패치), **GPT-6 Astra / Ultra** (추후 기본 브랜치/CI 보안 검토) |
| 최신 지시서 | [TASK-028 마지막 ChatGPT R1 검토](tasks/TASK-028.md) |
| 최근 CI 결과 | [TASK-028 RESULT](reports/TASK-028-RESULT.md) · [R1 EVIDENCE](reports/TASK-028-R1-CI-EVIDENCE.json) · [R1 runner JSON](reports/TASK-028-R1-CI-VERIFICATION.json) |
| 초안·테스트 기록 커밋 | **fb3bb80788e3c331c98b79ef1e919f2d197953dd** (최초7234d696c94edcb3eb600d20937374d096c50e59 및 diff 리터럴 보정) |
| 초안·테스트 | [CMAKE-DRAFT](reports/TASK-028-CMAKE-DRAFT.md) · [오프라인 회귀검증](reports/TASK-028-CMAKE-REGRESSION.py) — 정상1/부정20 통과, 실패0 |
| 이전 구현 커밋 | 4053e5e87a10a01a469230b61cfdaf0f95f543ca |
| R1 결과 검토 SHA | 8ab0df22c396d799de0732c915a55a43fdd56a61 |
| CI R1 | [41445402317](https://github.com/guinevere-dk/just-speak/actions/runs/41445402317) — 1/1회 소진, run#1/attempt1 |
| 기본 브랜치 | p1-ai-quality-spike @ f09490205aeaff90438b8f08040acb50096432f7 — **이번 검토에서 수정 없음** |
| R1 설치·사전검사 | 344 paths/343 blob, npm ci1, SDK install1, Gradle ZIP1/sha PASS; CMake command exit0 |
| R1 실제 Gradle / Debug key / AAB | **0 / 0 / 0** |
| R1 source pin | 859b9c3e84fd6a8897b5c440f212b876206637fb |
| R2 | **추가 CI 1회 및 기존 workflow 파일 수정 미승인 / NO_DISPATCH** |
| 선행 TASK-026 | BLOCKED/HOLD 유지, Windows native 재시도 금지 |
| 갱신일 | 2026-11-02 Asia/Seoul |

## 확정된 CMake STOP 직접 원인

- R1 workflow Python의 조건은 SDK/cmake/3.22.1/bin/cmake --version 반환 첫 줄이 정확히 'cmake version 3.22.1'인지 비교한다.
- 기존 R1 evidence 저장 stdout SHA256 **90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99**에 대응하는 UTF-8 전체 출력을 공개 Android SDK CMake 사례로부터 **재구성해 동일 해시를 계산**했다(새 CI 실행 없음):
  - 첫 줄: **cmake version 3.22.1-g37088a8**
  - 빈 줄, 마지막 줄: CMake suite maintained and supported by Kitware (kitware.com/cmake).
  - 마지막 LF 포함 총 100 bytes, SHA256 위 기록과 정확히 동일. Runner 원시 stdout가 저장된 것은 아니며 해시와 재구성에 의한 판정.
- 실제 Android SDK CMake package source.properties revision3.22.1 확인, cmake binary exit0; suffix -g37088a8를 거부한 가드 false-negative. 다른 런타임/Gradle 성공은 미검증.
- 결함 수정 초안: **관측된 100 byte CMake stdout 전체 SHA pin + metadata package revision 3.22.1**을 모두 요구하는 엄격한 테스트. startswith 등 느슨한 매칭으로 3.22.10/3.22.2를 허용하지 말 것. SHA가 달라지면 STOP.

## Codex에 허용되는 후속 작업

**이번 수행 결과:** ignored 별도 YAML에 전체 stdout SHA/정확한 첫 줄·stderr empty·정규 경로 검사를 적용한 초안을 작성했다. 기존 metadata revision/exit0 검사를 실제 AST 기반 합성 시험으로 확인했다. 기본 브랜치 workflow·INPUTS 변경0, 새 CI/설치/의존성 다운로드/Gradle/키/ACL/삭제0. 아래 기존 허용 절차는 검토 이력이며 자동 재실행하지 않는다. 결과보고 후 중단하고 ChatGPT 검토를 기다린다.

1. 원격 clean ff-only, 실제 workflow/RESULT/증거 읽고 **서로 구별된 R1 STOP과 수정 초안** 작성. 사용자 승인 없이 새 CI·source transfer·다운로드·빌드·서명·기본 브랜치 수정 금지.
2. 기존 workflow R1 CMake 가드 수정의 **ignored 로컬 초안**과 focused Python static regression 준비: 알려진 출력 PASS, patch/minor/corrupt stdout/metadata/exit1 거부. 기존 344 input manifests·secret/token/security/비용 경계 모두 보존. R1 before/after diff 기록.
3. 두 번째 실행은 기존 workflow job if run_number==1에 걸리고, 비용 evidence도 오래됨. **R2 승인 시에만** 기존 기본 브랜치 workflow 하나의 CMake 가드/새 run_number2·attempt1/새 billing evidence/검토 parent binding을 최소 수정하고 단일 job·Gradle 최대1회 허용. 기존 첫 CI는 재실행 금지.
4. USER APPROVAL REQUIRED: 기존 workflow 좁은 패치 + CI 두 번째 단발 dispatch, 기존 source/HTTPS egress risk/비밀 차단/추가 청구$0/1일 정제 artifact 유지. 별도 승인 없으면 NO_DISPATCH. TASK-029 자동 시작 금지.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
