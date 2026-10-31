# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-008 |
| 지시서 경로 | [tasks/TASK-008.md](tasks/TASK-008.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / High |
| 현재 상태 | REVIEW |
| 기준 작업 커밋 | cb960bae6df6178f9da2d1df86b7fc82f306719b |
| 구현 커밋 | 9416a7809fe5370992db8a230a980eb6c395de39 |
| 결과보고서 경로 | [reports/TASK-008-RESULT.md](reports/TASK-008-RESULT.md) |
| ChatGPT 검토 결과 | TASK-008 미검토. TASK-007의 제한된 로컬 PASS 및 TASK-001~006 로컬/합성 PASS 유지. |
| 다음 작업 | ChatGPT의 TASK-008 검토 대기. 다음 작업은 시작하지 않음. |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-31 (Asia/Seoul) |

TASK-008은 기존 devLocal gate와 guest session 이후 명시적 버튼으로만 여는 합성 UI 미리보기를 구현했다. 실제 가격/잔액·삭제·연령·AI 안내 컴포넌트를 재사용하며 구매·외부 링크·삭제·등록·동의 저장은 차단한다. production 진입점/계정/결제/네이티브·서버 소스는 변경하지 않았다.

TypeScript 통과. 최종 관련 74개 통과. 전체 분할 Jest는 고유 256파일(255 통과·온라인 전용 1 제외), 2,924 통과·실패 0·온라인 2 제외다. 새 Task008Isolated에서 320/360/600dp·글자180%, 10개 세부 상태×3폭의 실제 네이티브 검증을 수행했다. 대표 원본 6장과 [시각 QA](reports/TASK-008-VISUAL-QA.md), [해시·환경·보존 증거](reports/TASK-008-EVIDENCE.json), [테스트 집계](reports/TASK-008-TESTS.json)를 제출한다. guest SQLite와 별도로 준비한 합성 노트/음원은 왕복·재시작 후 해시가 같았다. 표시 설정을 복원하고 새 AVD/Metro/ADB reverse만 종료했으며 자료는 보존했다.

이전 TASK-007 검토: 구현 `36ded1994dea47b446fcaf50da53fb3b830865f7`, 보고 `5f1931e17c88bbdbb14d03f6bf1020101892da34`, [ChatGPT 검토 기록](tasks/TASK-007.md).

**PRODUCTION_GO=false.** 합성 화면은 실제 인증·Play 가격/실결제·환불/RTDN·AI·유료 탈퇴·법률 검토·독립 복구·Firebase/ARM64/signed AAB·Play/Render 운영 승인을 대체하지 않는다. 후속 사람/운영 승인 항목은 결과보고서에 정리했다. Codex는 PASS/REWORK를 결정하지 않는다.
