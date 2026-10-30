# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-004 |
| 지시서 경로 | [tasks/TASK-004.md](tasks/TASK-004.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / Ultra (REWORK 복원·금전/개인정보 경계 상향) |
| 현재 상태 | REVIEW |
| 기준 작업 커밋 | b3a8a6122b13eda50a82ba7f5682bc8ea01d8801 |
| 구현 커밋 | f117559420174d4339cf09b83714414dabbdcfc8 (R1~R5 보완); 이전 5aeecfabc5bf0fff5978d3b6d59b1373cec756ac 보존 |
| 결과보고서 경로 | [reports/TASK-004-RESULT.md](reports/TASK-004-RESULT.md) |
| ChatGPT 검토 결과 | **이전 REWORK 판정 보존, 보완 구현 재검토 대기.** 세부 판정 [tasks/TASK-004.md](tasks/TASK-004.md). Codex는 PASS/REWORK를 결정하지 않음. |
| 보완 검증 근거 | [reports/TASK-004-REWORK-TESTS.json](reports/TASK-004-REWORK-TESTS.json): 253파일, 2,884 통과/0 실패/온라인 2 제외, 집중 62개 포함 |
| 다음 작업 | ChatGPT의 TASK-004 R1~R5 재검토 대기. TASK-005 시작 금지. |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-30 (Asia/Seoul) |

TASK-001/002/003은 기존 로컬 구현·합성 검증 PASS 유지. TASK-004 1차 코드/문서/테스트와 ChatGPT의 **완료 조건 미충족 REWORK 판정**을 보존했다. 같은 ID로 환불 부채·legacy/구독 원장·키별 실제 읽기·원본 손실/삭제 journal 만료·실제 합성 자식 프로세스 종료 증거를 보완하여 REVIEW로 전달한다. 운영 복구 adapter와 실제 분산 잠금은 원 지시서의 금지 범위에 따라 연결하지 않았으며 운영 NO-GO를 유지한다.

Codex는 새 지시 전 같은 작업을 반복 실행하지 않는다. 실제 Render/Play/Firebase/Google/운영 서버·DB·키·유료 AI 호출/실결제/환불/고객 삭제는 금지. 구현과 결과보고서는 별도 커밋으로 전달한다. ChatGPT만 PASS 또는 추가 REWORK를 결정한다.
