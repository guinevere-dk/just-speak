# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-004 |
| 지시서 경로 | [tasks/TASK-004.md](tasks/TASK-004.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / High |
| 현재 상태 | REVIEW |
| 기준 작업 커밋 | 27360ef01fa62ce6eba2dd7312dafb93bd668e8e |
| 구현 커밋 | 5aeecfabc5bf0fff5978d3b6d59b1373cec756ac |
| 결과보고서 경로 | [reports/TASK-004-RESULT.md](reports/TASK-004-RESULT.md) |
| ChatGPT 검토 결과 | TASK-003 PASS (로컬 구현/합성 검증) — 구현 0871dfa4bef391cfc0ec69651d2a7490821929f0, 보고 d39d63655224c35453f4d64477254bd025bc1db5, [검토 기록](tasks/TASK-003.md). TASK-001, TASK-002 역시 로컬 PASS. |
| 다음 작업 | ChatGPT의 TASK-004 제한된 합성 검증 범위 검토 대기 |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-30 (Asia/Seoul) |

TASK-003은 로컬 코드·합성 검증 PASS이지만 실제 법률·결제 종료 증빙, Google/Firebase/Render 등 외부 삭제 범위, 배타적 작업자 잠금/운영 adapter는 **미검증·미연결**이므로 실제 고객·테스터 유료 계정 삭제를 승인하지 않는다.

TASK-004는 **REVIEW — 합성 복구 실험 범위**다. 12종 SQLite 집합 및 세대 혼합/삭제 부활/원장 충돌 차단, 복구 suite 20개와 분할 전체 2,842개 통과를 보고했다. 온라인 전용 2개 제외. 실제 운영 복구 판정 adapter는 미구현이며 추가 복원 조합 및 운영 증거는 [보고서](reports/TASK-004-RESULT.md)의 미완료/NO-GO 항목을 확인해야 한다. 운영 DB·키·서비스·결제·삭제·배포는 실행하지 않았다. TASK-003 등 선행 PASS는 유지하며 Codex는 TASK-004 최종 PASS를 결정하지 않았다.
