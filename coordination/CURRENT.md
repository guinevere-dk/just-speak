# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | **TASK-021** |
| 지시서 | [tasks/TASK-021.md](tasks/TASK-021.md) |
| 권장 모델/추론 | **GPT-6.1 Sol / High** |
| 현재 상태 | **READY — Codex 실행 대기** |
| 기준 구현 SHA | `a22e1fda2ab4f4fb448756a2cd9bf28165a20d9d` |
| 직전 보고 SHA | `b5a6b43b603164d8739ae145061212308b23a715` |
| TASK-021 구현 커밋 | 미시작 |
| TASK-021 결과 | `reports/TASK-021-RESULT.md` (미제출) |
| ChatGPT 직전 판정 | **TASK-020 PASS — 합성 staging3파일/107bytes 한정**. [최종 검토](tasks/TASK-020.md) |
| 브랜치 | `codex/isolated-learning-transfer` |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## 직전 검토 — TASK-020 PASS

- [RESULT](reports/TASK-020-RESULT.md) · [STAGING-EVIDENCE](reports/TASK-020-STAGING-EVIDENCE.md) · [VALIDATION](reports/TASK-020-VALIDATION.json).
- `scripts/androidPlayIsolatedStage.cjs`가 저장소 내부 합성 source/dependency/Maven 3파일·107bytes 실제 stage1회, source/대상 SHA·size/identity·exclusive claim·실패 partial 보존을 검증. 선택14 PASS/0 FAIL/2 SKIP(junction/hardlink EPERM). 기존 wrapper/Gradle/서명은 미변경.
- 코드에서 실제 수만 파일 manifest 경로 중복 검사가 O(N²)이고 공개 입력 closure·경로180자/파일16MiB 제한의 현실성이 미검증. 실제 외부 release stage가 성공했다는 뜻이 아니다.

## 실행할 작업 — TASK-021 READY

1. `AGENTS.md`, `coordination/PROTOCOL.md`, 이 문서, [TASK-021](tasks/TASK-021.md)을 확인하고 `npm run workspace:check`, Git fetch/ff-only·dirty/branch 점검.
2. 실제 canonical의 **명시 공개** 앱/의존성 파일을 read-only 범위에서 조사해 입력 manifest와 stager allowlist/크기/경로 제한을 대조. O(N²) 충돌 검사 O(N log N) 이하로 개선하고 메모리상 3만 경로 focused test 수행.
3. 실제 dependency staging·외부 root 생성/Gradle·키는 이번 범위 밖. `reports/TASK-021-INPUT-CLOSURE.md`, `TASK-021-RESULT.md` 및 CURRENT REVIEW를 별도 커밋·push한 뒤 중단. 다음 TASK/PASS는 ChatGPT가 결정.

## 계속 유지할 배포 경계

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.** 외부 short root 실물 복사·private upload key/DPAPI/Firebase, 실제 `:app:bundleInternalPlayRelease`/Gradle·Play 게시/테스터·상품/결제/환불·Render/고객 DB/녹음/AI/RTDN/실기기는 별도 승인. 최신 Console versionCode88, 개인정보 개정 시행/기존 Alpha87 고지·미성년·유료 탈퇴/보존, 운영 전체 writer fence·독립 backup·동일 키·구매/삭제 watermark·실거래 E2E는 P0. SideClock 지급 경고는 별개.
