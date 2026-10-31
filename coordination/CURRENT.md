# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-010 |
| 지시서 경로 | [tasks/TASK-010.md](tasks/TASK-010.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / Ultra |
| 현재 상태 | READY |
| 기준 작업 커밋 | 5d9634c00775b62c25b2dca774021b055dbee7fc |
| 구현 커밋 | 대기 |
| 결과보고서 경로 | reports/TASK-010-RESULT.md (Codex 작성 예정) |
| ChatGPT 검토 결과 | **TASK-009 PASS (읽기 전용 Play 관찰·로컬 감사 + ChatGPT 독립 Render 메타데이터 검증 범위)** — 문서 구현 3442f4d9fcfa75802a85f1ba1a8325e562940d4f, 보고 8f372bfeebc954ecc1f3d02b9fd49572f1cafe0d, [PASS 기록](tasks/TASK-009.md), [Render 추가 실확인](reports/TASK-009-RENDER-REVIEW.md). TASK-001~008 제한된 로컬·합성 범위 PASS 유지. |
| 다음 작업 | TASK-010 — Render 과거 Live commit과 신규 서버 후보의 오프라인 전방 DB migration·안전한 운영 전환 사전검증 |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-31 (Asia/Seoul) |

TASK-009 상태 확인(2026-10-31 KST): Play Alpha 87은 테스터 제공, 86 비활성, 67개 번들 최고87/88 미사용, 한국 5·15·30회권 활성 일반 buy 및 가격 ₩2,900/₩6,900/₩11,900, monthly-33 비활성 — **Codex의 기존 Chrome 직접 관찰 보고**, ChatGPT가 Play 화면을 독립 캡처/재조회하지 않은 범위다. 결제 계정 긴급 경고 원인/영향은 P0 미해결.

ChatGPT가 별도 read-only Render MCP에서 이미 확인된 `tea-dapqba8473hc73bt7u30` workspace의 계정 검증 서버 `srv-db9j7ndg1s2s738ts8mg`를 직접 검증: `just-speak-account-verification`, latest deploy `dep-dbfu8uh42hec73d11e2g` **live**, deployed commit `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, autoDeploy=off, 1GB persistent disk 설정/instance 1. 실제 Node patch/health HTTP/DB/키/외부 backup/복구는 미검증. 기존 Codex가 Render 서비스 조회 전 BLOCKED_ACCESS로 남긴 것은 당시 지시 경계 기록이며, ChatGPT의 읽기 전용 메타데이터 검토로 **서비스 선택/배포 확인만** 해소했다. 현행 배포는 TASK-001/002/003 신규 소스보다 과거 코드다.

**PRODUCTION_GO=false.** 실제 88 signed ARM64 AAB, Firebase 안전 입력/Play 버전 재확인, RTDN/실제 결제·AI·환불, 운영 독립 백업/동일 키/배타 writer fence, 법률 고지/유료 탈퇴, 결제 계정 경고 해소는 여전히 P0. TASK-010은 위험한 실운영 변경 전 오프라인 전방 migration·배포 순서 rehearsal만 수행.

TASK-010 상세 지시서 게시 완료, **READY**. Codex는 원격 최신 fetch/ff-only 동기화 후 TASK-010만 수행하며 실제 Render/Play/Firebase/Cloudflare 운영 변경, 실제 DB/비밀/계정·거래, 유료 AI/실삭제/서명 AAB·개인 기기를 건드리지 않는다. 구현/감사 문서 commit 후 REPORT+CURRENT REVIEW 별도 commit/일반 push, 원격 SHA 확인. 최종 PASS/REWORK 및 운영 GO는 ChatGPT/사용자 승인 단계로 구분한다.
