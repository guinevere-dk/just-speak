# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | **TASK-020** |
| 지시서 | [tasks/TASK-020.md](tasks/TASK-020.md) |
| 권장 모델/추론 | **GPT-6 Astra / High** |
| 현재 상태 | **REVIEW — TASK-020 합성 staging 구현·검증 제출** |
| 기준 구현 SHA | `723d40eac782c110f72777b8f9d7c8f9e520403a` |
| 직전 보고 HEAD | `7834f2b735f39d727bb5560b67f6fab46edf4eae` |
| TASK-020 구현 커밋 | `a22e1fda2ab4f4fb448756a2cd9bf28165a20d9d` |
| TASK-020 결과 | [RESULT](reports/TASK-020-RESULT.md) · [STAGING-EVIDENCE](reports/TASK-020-STAGING-EVIDENCE.md) · [VALIDATION](reports/TASK-020-VALIDATION.json) |
| ChatGPT 직전 판정 | **TASK-019 PASS (비실행 release 계획·계약 한정)** — [최종 검토](tasks/TASK-019.md) |
| 작업 브랜치 | `codex/isolated-learning-transfer` |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## 직전 검토 — TASK-019 PASS

- [RESULT](reports/TASK-019-RESULT.md) · [RELEASE CONTRACT](reports/TASK-019-RELEASE-EXECUTION-CONTRACT.md) · [PLAN](reports/TASK-019-PLAN.json) · [VALIDATION](reports/TASK-019-VALIDATION.json).
- `scripts/androidPlayReleasePlan.cjs`의 비실행 계획 `PLAN_READY_PENDING_OWNER_APPROVAL` 및 184 Jest PASS/0 FAIL/1 SKIP, TypeScript/workspace PASS. 실제 native Release graph·write isolation·Firebase/업로드 서명은 **NOT_VERIFIED**.
- `C:\b\p<token>`은 실제 외부 staging 승인/생성을 의미하지 않는 문자열 제안이며, 보고 HEAD 이후 계획의 source SHA를 최신으로 다시 검증해야 한다.

## 제출된 작업 — TASK-020 REVIEW

1. 새 `androidPlayIsolatedStage.cjs`에서 fixture 한정 실제 copier·원자 claim·hash/identity 검사·충돌 거부·partial 보존 구현. 기존 plan/wrapper/Gradle/앱·서버는 그대로 유지.
2. **STAGE_FIXTURE_PASS**: 저장소 내부 source/dependency/Maven 합성3파일·107bytes 성공 stage1회. 실제 worker2개 claim 경쟁·실패 partial/source 보존 확인. 최종 선택14 PASS/0 FAIL/2 SKIP(junction·hardlink EPERM); TypeScript/workspace/syntax/diff 통과.
3. CLI는 `STAGING_NOT_AUTHORIZED`, 외부 stage는 항상 차단. ACL/특수 reparse/적대적 OS 동시 교체와 실제 전체 manifest는 NOT_VERIFIED. 다음 승인 제안도 별도 경계 구현 검토 후 공개 입력 staging1회에 한정하며 키/Firebase/Gradle은 제외.
4. Codex는 REVIEW 원격 반영 확인 후 중단. ChatGPT 검토를 기다리며 다음 TASK는 시작하지 않는다.

## 배포/비밀 경계

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.** `scripts/buildAndroidPlayBundle.ps1` Build/VerifyConfig 차단 해제, 실제 외부 short root 생성/복사, `bundleInternalPlayRelease`/Gradle/dry-run, 업로드 키·DPAPI·Firebase 외부 입력/실기기/실계정/AI/RTDN/결제, Play 업로드/게시·테스터/상품 변경, Render/고객 데이터/녹음 접근은 이번 READY 범위 밖이다. 최신 Console versionCode88 및 개인정보 시행일·기존87 고지·미성년 결제/유료 탈퇴/보존, 운영 writer fence·독립 backup/동일키·구매/삭제 watermark/실거래는 별도 P0. SideClock 지급 경고는 별개.
