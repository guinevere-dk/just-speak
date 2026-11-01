# 현재 협업 작업

| 항목 | 값 |
|---|---|
| 현재 작업 | **TASK-023** |
| 상태 | **READY — Codex 실행 대기** |
| 지시서 | [tasks/TASK-023.md](tasks/TASK-023.md) |
| 권장 모델·추론 | **GPT-6.1 Sol / High** |
| 브랜치 | `codex/isolated-learning-transfer` |
| 기준 구현 | TASK-022 `e0fd9458f9d5b92bfa1dc4b79a8cc44c468d20a1` |
| 직전 보고 HEAD | `ce7761d7658f46822e001aaaf6a0f294d9cf5959` |
| ChatGPT 검토 | **TASK-022 PASS (정적 공개 입력 최소 예외·집중 테스트 한정)**. 입력 전체 `BLOCKED_INPUT_CLOSURE` 유지 |
| TASK-023 결과 | `reports/TASK-023-RESULT.md` — 미제출 |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## TASK-022 검토 근거

- [TASK-022 RESULT](reports/TASK-022-RESULT.md), [INPUT-DECISIONS](reports/TASK-022-INPUT-DECISIONS.md), [VALIDATION](reports/TASK-022-VALIDATION.json).
- Windows Hermes4개·RN Kotlin Gradle6개·SQLite Maven25개+selector1개·Android 장경로 header1개에 exact 예외. ICU 27.5MB는 동적 필요성 미확인으로 deny. 전체 Node/Metro/native closure는 미확정.
- focused 39 PASS/0 FAIL/2 SKIP, TypeScript/workspace/syntax/diff 보고. 실제 외부 staging·빌드·서명0회. ChatGPT가 Windows 원시 실행을 재연한 것은 아님.

## 실행할 작업 — TASK-023 READY

- `AGENTS.md` → `coordination/PROTOCOL.md` → 이 문서 → [TASK-023](tasks/TASK-023.md)을 읽고 fetch/ff-only, workspace:check 후 범위 내 시작.
- **현재 공개 source/설치 dependency를 파일별 hash에 고정한 재사용 가능 manifest** 생성. 실제 외부 복사는 금지. 동적 의존성은 RUNTIME_UNVERIFIED로 분리.
- `TASK-023-PUBLIC-MANIFEST.md`와 `TASK-023-RESULT.md` 및 CURRENT REVIEW를 push 후 중단. PASS/다음 TASK는 ChatGPT 결정.

## 배포/민감 경계

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.** `externalStageAllowed=false`. 실제 외부 root, Gradle/Hermes/Metro/native, Firebase/서명키·DPAPI, Play upload/상품/테스터/결제/AI/RTDN·Render·DB/녹음/기기, SDK/npm 설치·지난 증거 삭제 금지. 최신 Play88/정책·법률/유료 탈퇴/보존·운영 writer fence/독립 백업·실거래는 별도 검증.
