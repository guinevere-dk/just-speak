# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-007 |
| 지시서 경로 | [tasks/TASK-007.md](tasks/TASK-007.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / High |
| 현재 상태 | READY |
| 기준 작업 커밋 | 1f0bd396fd992ff4e4e69e9919b6ac90156dafe9 |
| 구현 커밋 | 대기 |
| 결과보고서 경로 | reports/TASK-007-RESULT.md (Codex 작성 예정) |
| ChatGPT 검토 결과 | **TASK-006 PASS (앱 번들 정책·JS/Hermes 로컬 검증만)** — 구현 99b0dc8b6b9c7e3066240760d3b36167cd9d56ca, 보고 f35324a3d7579e7552f34d1fefd81683a9748b42, [최종 검토 기록](tasks/TASK-006.md). TASK-001~005 로컬·합성 PASS 유지. |
| 다음 작업 | TASK-007 — Firebase·서명 비밀 입력 없이 독립 Android devLocal 네이티브 QA 경로 진단, 가능하면 에뮬레이터 실제 UI/큰 글자/Back 검증 |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-31 (Asia/Seoul) |

TASK-006은 **로컬 문구 및 JS/Hermes PASS**, 전체 253 고유 테스트 파일/2,888 PASS/0 FAIL/온라인 2 SKIP. JS/Hermes는 설치 가능한 앱 증거가 아니다. Native compile은 `FIREBASE_CLIENT_CONFIG_INVALID`로 실패했고 AAB/APK·Play 서명/실제 화면·기기·배포는 미완료. 별도 비밀 Firebase 설정을 임의 사용하거나 fake config를 넣지 않았다.

**PRODUCTION_GO=false. P0 법률 시행일·고지 승인/Play88 번호 가용성/실제 Firebase 클라이언트 제공/안전한 Play signed AAB·실기기/운영 서버 연동·독립 백업/법정 유료 삭제 모두 미확인.** TASK-007 명세가 GitHub에 게시됐고 READY. 새 task는 기존 `devLocal` QA 앱(`com.justspeak.app.dev`, 인증 OFF)만 사용 가능하며 **이미 존재하는 사용자 QA 기기/데이터를 덮어쓰지 않는다**. Play용 AAB·서명·운영 Render/Play/Firebase/OpenAI/유료 AI/실결제/개인 녹음/계정·비밀 입력을 건드리지 않는다.

Codex는 원격 최신 브랜치 fast-forward 동기화 후 TASK-007만 수행한다. 결과보고와 CURRENT를 REVIEW로 푸시하고, 최종 PASS/REWORK는 ChatGPT가 결정한다.
