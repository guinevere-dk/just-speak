# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | **TASK-020** |
| 지시서 | [tasks/TASK-020.md](tasks/TASK-020.md) |
| 권장 모델/추론 | **GPT-6 Astra / High** |
| 현재 상태 | **READY — Codex 실행 대기** |
| 기준 구현 SHA | `723d40eac782c110f72777b8f9d7c8f9e520403a` |
| 직전 보고 HEAD | `7834f2b735f39d727bb5560b67f6fab46edf4eae` |
| TASK-020 구현 커밋 | 미시작 |
| TASK-020 결과 | `reports/TASK-020-RESULT.md` (제출 전) |
| ChatGPT 직전 판정 | **TASK-019 PASS (비실행 release 계획·계약 한정)** — [최종 검토](tasks/TASK-019.md) |
| 작업 브랜치 | `codex/isolated-learning-transfer` |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## 직전 검토 — TASK-019 PASS

- [RESULT](reports/TASK-019-RESULT.md) · [RELEASE CONTRACT](reports/TASK-019-RELEASE-EXECUTION-CONTRACT.md) · [PLAN](reports/TASK-019-PLAN.json) · [VALIDATION](reports/TASK-019-VALIDATION.json).
- `scripts/androidPlayReleasePlan.cjs`의 비실행 계획 `PLAN_READY_PENDING_OWNER_APPROVAL` 및 184 Jest PASS/0 FAIL/1 SKIP, TypeScript/workspace PASS. 실제 native Release graph·write isolation·Firebase/업로드 서명은 **NOT_VERIFIED**.
- `C:\b\p<token>`은 실제 외부 staging 승인/생성을 의미하지 않는 문자열 제안이며, 보고 HEAD 이후 계획의 source SHA를 최신으로 다시 검증해야 한다.

## 실행할 작업 — TASK-020 READY

1. `AGENTS.md`, `coordination/PROTOCOL.md`, 이 문서와 [TASK-020](tasks/TASK-020.md) 확인 후 `npm run workspace:check`, remote fetch/ff-only, dirty/branch 점검.
2. 실물 합성 파일로 **release용 비밀 전 staging/원자 claim/복사 후 해시/충돌 보호/실패 보존** 코드를 구현·검증. 이번 실제 쓰기는 **저장소 내부 새 synthetic fixture**만 허용; 외부 user root 및 실 `node_modules` 전체 복사 금지.
3. Codex는 [TASK-020 지시서](tasks/TASK-020.md)의 산출물·집중 검증과 `coordination/reports/TASK-020-RESULT.md`를 제출하고 이 CURRENT를 **REVIEW**로 push한 뒤 중단한다. PASS/REWORK·다음 TASK 발행은 ChatGPT 담당.

## 배포/비밀 경계

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.** `scripts/buildAndroidPlayBundle.ps1` Build/VerifyConfig 차단 해제, 실제 외부 short root 생성/복사, `bundleInternalPlayRelease`/Gradle/dry-run, 업로드 키·DPAPI·Firebase 외부 입력/실기기/실계정/AI/RTDN/결제, Play 업로드/게시·테스터/상품 변경, Render/고객 데이터/녹음 접근은 이번 READY 범위 밖이다. 최신 Console versionCode88 및 개인정보 시행일·기존87 고지·미성년 결제/유료 탈퇴/보존, 운영 writer fence·독립 backup/동일키·구매/삭제 watermark/실거래는 별도 P0. SideClock 지급 경고는 별개.
