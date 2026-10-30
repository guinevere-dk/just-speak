# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-004 |
| 지시서 경로 | [tasks/TASK-004.md](tasks/TASK-004.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / High |
| 현재 상태 | READY |
| 기준 작업 커밋 | 27360ef01fa62ce6eba2dd7312dafb93bd668e8e |
| 구현 커밋 | 대기 |
| 결과보고서 경로 | reports/TASK-004-RESULT.md (Codex 작성 예정) |
| ChatGPT 검토 결과 | TASK-003 PASS (로컬 구현/합성 검증) — 구현 0871dfa4bef391cfc0ec69651d2a7490821929f0, 보고 d39d63655224c35453f4d64477254bd025bc1db5, [검토 기록](tasks/TASK-003.md). TASK-001, TASK-002 역시 로컬 PASS. |
| 다음 작업 | TASK-004 — 서버 다중 SQLite 백업·격리 복원 및 데이터 유실/중복지급 없는 전방 롤백 검증 |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-30 (Asia/Seoul) |

TASK-003은 로컬 코드·합성 검증 PASS이지만 실제 법률·결제 종료 증빙, Google/Firebase/Render 등 외부 삭제 범위, 배타적 작업자 잠금/운영 adapter는 **미검증·미연결**이므로 실제 고객·테스터 유료 계정 삭제를 승인하지 않는다.

TASK-004는 GitHub 상세 명세 게시 완료, **READY**. Codex는 최신 브랜치를 fetch/fast-forward 동기화하고 TASK-004만 구현·검증·보고한다. 결과보고 뒤 REVIEW까지만 변경하며 운영 DB/키, Render, Google Play, Firebase, 유료 AI/실결제/환불/실삭제를 실행하지 않는다. 기존 구매·AI 정산·개인정보 보호 변경을 보존한다.
