# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-005 |
| 지시서 경로 | [tasks/TASK-005.md](tasks/TASK-005.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / High |
| 현재 상태 | READY |
| 기준 작업 커밋 | 1fdd277382dedc3251254e217689e8bf68a4de52 |
| 구현 커밋 | 대기 |
| 결과보고서 경로 | reports/TASK-005-RESULT.md (Codex 작성 예정) |
| ChatGPT 검토 결과 | **TASK-004 PASS (로컬 합성 복구 검증)** — 최종 구현 f117559420174d4339cf09b83714414dabbdcfc8, 보고 5beb4c22e3a5674426e3dd7f047bff32b63832d0, [최종 검토 기록](tasks/TASK-004.md). TASK-001~003 로컬 PASS 유지. |
| 다음 작업 | TASK-005 — 현 소스의 서버 출시후보 아티팩트 오프라인 빌드/검사, Alpha 앱·결제·AI 프로토콜 간격 및 운영 GO/NO-GO 증거 작성 |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-30 (Asia/Seoul) |

TASK-004 R1~R5의 합성 회귀 테스트 2,884개 PASS/0 FAIL/온라인 2 SKIP, focused 62개는 전체에 포함. 원본 손실/결제·삭제 모든 외부 watermark 소실 시 운영 자동 복구는 여전히 NO-GO. 별도 분산 maintenance fence, 키/독립 백업/법률·실결제 검증이 미연결되어 실제 배포/실계정 삭제/운영 복구를 승인하지 않는다.

TASK-005는 ChatGPT 상세 명세 게시 완료, **READY**. Codex는 원격 fetch/ff-only 동기화 후 해당 지시서만 오프라인으로 수행한다. 실제 Play/Render/Firebase/Cloudflare/개인 파일/운영 DB·키·서명/유료 AI/실결제·환불·게시·계정 삭제는 **어떤 자동 승인으로도 허용되지 않는다**. 구현/검증/결과보고를 별도 커밋으로 원격 push 확인 후 REVIEW까지만 기록한다. 다음 작업은 ChatGPT 검토 결과에 따른다.
