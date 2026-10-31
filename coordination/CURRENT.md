# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-008 |
| 지시서 경로 | [tasks/TASK-008.md](tasks/TASK-008.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / High |
| 현재 상태 | READY |
| 기준 작업 커밋 | 0d4c176a42ed7486f81b206d0f5368d6201aaa7d |
| 구현 커밋 | 대기 |
| 결과보고서 경로 | reports/TASK-008-RESULT.md (Codex 작성 예정) |
| ChatGPT 검토 결과 | **TASK-007 PASS (격리 devLocal 네이티브 QA의 제한된 범위)** — 구현 36ded1994dea47b446fcaf50da53fb3b830865f7, 보고 5f1931e17c88bbdbb14d03f6bf1020101892da34, [검토 기록](tasks/TASK-007.md). TASK-001~006 로컬/합성 PASS 유지. |
| 다음 작업 | TASK-008 — 기존 devLocal 전용 UI-only 합성 화면에서 아직 검증 못한 인증 필요 가격/잔액/삭제/청소년/AI 안내를 실제 네이티브로 시각 QA |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-31 (Asia/Seoul) |

TASK-007 로컬 PASS 증거: devLocal `com.justspeak.app.dev` 1.1.9.local-dev(88), x86_64/Android Debug APK 56,073,720 bytes/SHA256 `36b4dd663df8bc3655c53b334e6ade8b4408e1c5749b82d122715c1d718a53eb`; 320/360/600dp+글자180% 본문 56화면(실제 PNG는 Git 제외, 독립 픽셀 검토 미실행), 최종 254 고유 테스트 파일/2,898 PASS/0 FAIL/온라인 2 SKIP. 실패 프로세스와 타임아웃은 Codex가 각 파일을 재실행해 최종 집계를 교체했다. TASK-006의 Firebase 실패 원인은 debug/OFF의 비밀 입력 부족이 아니라 허용되지 않은 생성 파일 경로였음을 정정한다.

**PRODUCTION_GO=false.** 가입/인증·실가격·Google Play 지급/RTDN/실AI, 신규 versionCode88의 Play 가용성, 실제 Firebase/ARM64·signed AAB, 법률 시행일/고지·유료 탈퇴 처리·독립 백업·Render/Play 운영은 별도 P0 게이트. devLocal QA와 synthetic fixture는 이를 대체하지 않는다.

TASK-008은 GitHub 상세 명세 게시 완료, **READY**. Codex는 원격 fetch/ff-only 동기화 후 본 지시서에 한정한 개발용 UI-only 합성 화면을 검사한다. **생산 인증·결제 우회, 실계정/고객 데이터, Play AAB/서명/업로드·판매/환불, Render/Cloudflare/Firebase/OpenAI 변경·유료 AI 호출을 금지**한다. 구현 커밋과 보고서/CURRENT REVIEW 커밋을 각각 일반 push로 등록해 원격 SHA 확인; 최종 PASS/REWORK는 ChatGPT만 결정한다.

TASK-008 이후에는 미검증 실제 결제/법률·Firebase/Play 출시 권한을 별도 명시적 사용자 승인/현장 증거로 확인하는 다음 단계로 전환한다. 반복된 합성 QA만으로 운영 GO를 선언하지 않는다.
