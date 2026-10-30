# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-004 |
| 지시서 경로 | [tasks/TASK-004.md](tasks/TASK-004.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / Ultra (REWORK 복원·금전/개인정보 경계 상향) |
| 현재 상태 | REWORK |
| 기준 작업 커밋 | b3a8a6122b13eda50a82ba7f5682bc8ea01d8801 |
| 구현 커밋 | 5aeecfabc5bf0fff5978d3b6d59b1373cec756ac (1차 구현; 보완 대기) |
| 결과보고서 경로 | [reports/TASK-004-RESULT.md](reports/TASK-004-RESULT.md) |
| ChatGPT 검토 결과 | **TASK-004 REWORK**, 세부 판정/테스트 R1~R5 [tasks/TASK-004.md](tasks/TASK-004.md). 2,842 PASS/온라인 2 SKIP은 확인. 합성 환불부채·legacy/구독 cross-store·키별 복호화·source-loss/삭제-journal 경계·자식 프로세스 강제 종료 검증이 누락되어 PASS 불가. |
| 다음 작업 | TASK-004 동일 ID의 상세 REWORK R1~R5 구현/검증/보고. TASK-005 시작 금지. |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-30 (Asia/Seoul) |

TASK-001/002/003은 기존 로컬 구현·합성 검증 PASS 유지. TASK-004 1차 코드/문서/테스트는 보존하되 **완료 조건 미충족으로 REWORK**. 운영 복구 adapter와 실제 분산 잠금이 미연결이라는 점은 원 지시서 금지 범위에 따른 합당한 별도 운영 NO-GO이며, 이번 재작업은 테스트 전용 합성 검증 누락을 보완한다.

Codex는 GitHub 최신 원격 브랜치를 안전하게 동기화하고 [TASK-004](tasks/TASK-004.md)의 ChatGPT REWORK 섹션만 실행한다. 실제 Render/Play/Firebase/Google/운영 서버·DB·키·유료 AI 호출/실결제/환불/고객 삭제는 금지. 완료 후 코드·결과보고서를 각각 커밋/푸시하여 REVIEW까지만 기록한다. ChatGPT만 PASS 또는 추가 REWORK를 결정한다.
