# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-028** |
| 상태 | **REWORK — HTTPS redirect/egress 잔여 위험 추가 사용자 승인 대기 / CI 실행 금지** |
| ChatGPT 검토 결과 | **REWORK** — 독립 공개 입력344경로·343 Git blob과 workflow 초안·과금 확인은 부분 PASS, 실제 network boundary 구현은 FAIL/미확인 |
| 권장 모델·추론 | **GPT-6 Astra / Ultra** (Actions 공급망/네트워크 위험) |
| 지시서 | [TASK-028 마지막 ChatGPT 검토 섹션](tasks/TASK-028.md) |
| 사용자 기존 승인 | [TASK-028-AUTHORIZATION](reports/TASK-028-AUTHORIZATION.md) — 단발 CI 조건부, **redirect-host 보증 완화 미승인** |
| 구현 | 0e49d3e21f953984de17c5f6f1ed2e8619806c91 |
| 이전 REVIEW HEAD | e8044f26d28b1affcb06c0db65cab3cd621319cf |
| 구현 보고 | [IMPLEMENTATION](reports/TASK-028-IMPLEMENTATION.md) · [VALIDATION](reports/TASK-028-VALIDATION.json) · [RESULT](reports/TASK-028-RESULT.md) |
| 기본 브랜치 | **p1-ai-quality-spike**, workflow 등록0, 기존 HEAD bbe6075cb5134ac173442c5f17fcd02e749ccae5 유지 |
| CI PIN | source 859b9c3e84fd6a8897b5c440f212b876206637fb, 원본 lock CRLF SHA256 5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997 |
| 공개 CI 입력 | **344 paths / 343 Git blobs**, 초안 sha/digest IMPLEMENTATION 참조. Linux 실행완결성 미검증 |
| workflow 등록 / CI / download / Debug/Gradle / key / artifact | **0 / 0 / 0 / 0 / 0 / 0** |
| 선행 TASK | **TASK-027 PASS(설계)** / **TASK-026 BLOCKED/HOLD** |
| 갱신 | 2026-11-02 Asia/Seoul |

## 핵심 판단

1. Codex는 허가되지 않은 redirect-host를 npm ci/Gradle/sdkmanager가 자동으로 따라가는 것을 도구별로 강제 차단할 수 없어서, TRANSPORT_ENFORCEMENT_IMPLEMENTED=False로 **기본 브랜치 등록과 CI 실행 전에 STOP**했다. 이 판단 자체는 PASS.
2. 공식 Gradle Plugin Portal 및 Maven Central 일부 React Native/Hermes artifact는 실제로 공식 호스트로 redirects 한다. 정적 URL 출처 검사는 redirect chain 강제 정책이 아니다.
3. 더 근본적으로 **redirect host 검사만으로 모든 build-plugin 런타임 egress를 차단하지 못한다**. hosted runner의 인터넷과 외부 의존성 코드에는 여전히 private source 일부 노출 위험이 있다.
4. 사용자 CI 조건부 승인은 GITHUB-hosted Linux standard 1 job≤60분, 공개 deps, disposable Debug, artifact≤100MiB/1일 및 추가 청구$0로 한정된다. 기존 앱 공개 입력·비밀/실계정·키/운영/Play 금지는 계속 유효. 당시 계정 Free 포함 compute $12/used$0, storage0/0.5GB, Actions/Packages Usage blocked 관측은 실사용 조건으로 재확인 필요.

## 권장 해결안 — 사용자 승인 대기

- **추가 사용자 승인 요청**: 비밀 없는 TASK-028 **단 한 번의 Debug CI**에 한해 npm/Gradle/sdkmanager가 공식 PUBLIC 저장소에서 시작해 따르는 정상 HTTPS redirect의 최종 호스트를 강제 제한하지 못하는 점 및 hosted runner build-code의 일반 outbound 위험을 수용할지 확인.
- 승인된다면 코드에서 redirect-block을 보안 통제 PASS로 속이지 않고 **명시적 one-shot risk acceptance**, 시작 저장소 URL·npm lock SRI/공식 Gradle distribution SHA/HTTPS·SDK package·공개 deps 출처 검토, exact source input, 토큰·실서명키/비밀 미전달, 최소 permissions, $0 사전검사, 단발 작업 한도를 유지하여 재작업. Maven 전이 artifact 완전 pinned/검증 여부는 별도 미확인으로 표시.
- 사용자가 잔여 인터넷 위험을 수용하지 않는다면 진짜 outbound proxy/mirror/firewall 설계와 새 명시 승인이 필요하며 TASK-028 현재 권한만으로 도입 금지.
- **새 추가 승인 전** 워크플로 등록·CI dispatch·다운로드·Gradle·서명·artifact 업로드0 유지. 이미 검증한 344 입력 원본 SHA/정보를 목적 없이 재조사하지 않음. TASK-029 자동 시작 금지.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
