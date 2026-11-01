# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | **TASK-019** |
| 지시서 | [tasks/TASK-019.md](tasks/TASK-019.md) |
| 권장 모델·추론 | **GPT-6 Astra / High** |
| 상태 | **READY** — Codex 실행 대기 |
| 기준 구현 SHA | `e091cb37019d3e8c5d5eed670aff44e1c74cbd28` |
| 직전 결과보고 SHA | `4bb52e6aae759b3c31aad8360a335a1460013ae5` |
| TASK-019 구현 커밋 | 미시작 |
| TASK-019 결과보고서 | `reports/TASK-019-RESULT.md` (제출 전) |
| ChatGPT 최종 검토 | **TASK-018 PASS — Debug AAB 패키징·제한된 Gradle guard 수정 한정**. [TASK-018 최종 검토](tasks/TASK-018.md) |
| 브랜치 | `codex/isolated-learning-transfer` |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## 직전 작업 — TASK-018 PASS

- [TASK-018 RESULT](reports/TASK-018-RESULT.md) · [VALIDATION](reports/TASK-018-VALIDATION.json) · [GRAPH 진단](reports/TASK-018-GRAPH-DIAGNOSIS.md).
- 원본 고정 SHA `e091cb37019d3e8c5d5eed670aff44e1c74cbd28`의 **실제 `:app:bundleDebug` AAB**: `com.justspeak.app` / 1.1.9(88) / ARM64 / Hermes / **디버그 서명**; 28,239,394 bytes, SHA256 `39e43b5c4d7bab84bc200482a026902d0ea52362c5bbdc457619b2363ba0e15a`.
- 기존 TASK-017 APK/로그는 보존됐으나 진단 `--dry-run`이 generated HTML 보고서를 변경함. 이전 후보의 모든 파일이 불변이었다는 주장은 불가. 기존 임시 root·AAB·APK·원본/캐시는 보존.
- 이 PASS는 **Play signed AAB 생성·실기기/계정·AI/결제·Render/운영 검증을 포함하지 않는다**.

## 지금 할 일 — TASK-019 READY

- `AGENTS.md` → `coordination/PROTOCOL.md` → 이 문서 → [TASK-019 지시서](tasks/TASK-019.md) 순서로 확인. `npm run workspace:check`와 Git fetch/ff-only 후 깨끗한 작업 트리에서 지정 작업만 수행.
- 검증된 짧은 root Debug build 방식과 실제 `internalPlayRelease`의 차이를 좁혀 **비밀 비접근 release execution contract**를 작성·필요한 최소 preflight/테스트만 구현. 기존 `scripts/buildAndroidPlayBundle.ps1`의 `Build`/`VerifyConfig` **무조건 차단을 풀지 않는다**.
- Codex는 `coordination/reports/TASK-019-RELEASE-EXECUTION-CONTRACT.md`와 `TASK-019-RESULT.md`를 제출하고 이 문서의 상태를 **REVIEW**로 바꿔 원격 반영 후 중단한다. PASS/다음 TASK 발행은 ChatGPT가 담당.

## 출시 관련 경계

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER 유지.** 실 업로드 키·DPAPI·Firebase 외부 입력, Play 게시/테스터·상품/환불/결제 계정 변경, Render 배포, 실기기·AI·RTDN/실구매/고객 DB·녹음 접근은 본 READY의 승인이 아니다. 최신 Console versionCode88 및 법률/개인정보/미성년·유료 탈퇴/보존, 실제 운영 전체 writer fence·독립 백업/동일 키 복원·외부 구매·삭제 watermark와 실거래 E2E는 별도 P0다. SideClock 정산 경고는 사용자가 별도로 처리.
