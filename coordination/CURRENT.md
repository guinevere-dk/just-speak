# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-009 |
| 지시서 경로 | [tasks/TASK-009.md](tasks/TASK-009.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / High |
| 현재 상태 | READY |
| 기준 작업 커밋 | 75ab9e7ffc889e38978bbdd582ee8e3c719b5002 |
| 구현 커밋 | 대기 |
| 결과보고서 경로 | reports/TASK-009-RESULT.md (Codex 작성 예정) |
| ChatGPT 검토 결과 | **TASK-008 PASS (격리 devLocal 합성 UI 네이티브 QA 범위에 한함)** — 구현 9416a7809fe5370992db8a230a980eb6c395de39, 결과보고 ac731cccecbb9d6480a1da1c440c6b96220e6569, [독립 코드/PNG 검토 기록](tasks/TASK-008.md). TASK-001~007 로컬/합성 PASS 유지. |
| 다음 작업 | TASK-009 — 현재 Play·Render 읽기 전용 현장 메타데이터/릴리스·상품·버전 확인, 법률/서명/복구 P0 승인 패키지와 생산 전환 불가 사유 구체화 |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-10-31 (Asia/Seoul) |

TASK-008 제한적 PASS: 개발 전용 `com.justspeak.app.dev`/1.1.9.local-dev(88), x86_64 debug AVD `Task008Isolated`, 10개 합성 UI 상태×3폭(320/360/600dp) 및 글자180%. QA 캡처 6장은 ChatGPT가 GitHub에서 **실제 이미지로 열어 직접 검토**, 나머지 로컬 장면은 Codex 보고/메타데이터. 결과 256 고유 테스트 파일 **2,924 PASS / 0 FAIL / 온라인 전용 2 SKIP**. 화면은 합성이고 로그인·구매·탈퇴 실제 기능 증거가 아니다. guest/합성 Audio 보존은 결과보고 내 해시 증거를 확인했다.

**PRODUCTION_GO=false.** Play signed ARM64 AAB/versionCode88/최신 Alpha 상태·실제 Google Play 구매/환불/RTDN·Firebase/AI·Render 실운영 버전/독립 백업·유료 계정 삭제/법률 승인 등은 아직 P0.

TASK-009 상세 명세 게시 완료, **READY**. Codex는 원격 `fetch`/ff-only 동기화 후 지정 작업만 수행. 이미 연결된 안전한 읽기 전용 Play/Render **메타데이터만** 확인하고 신규 접속권한/비밀값·개인정보·고객 내역/운영 DB 접근 금지; 제공자 읽기 수단이 없으면 `BLOCKED_ACCESS`/과거 기록으로 정확히 분리. **Play/Render/Firebase 설정·배포·상품·계정·운영 자료 변경, 실구매/환불·유료 AI·Signed AAB·실기기·계정 삭제는 금지**. 구현/보고 커밋을 일반 push·원격 확인하고 CURRENT REVIEW까지만 기록. 최종 PASS/REWORK는 ChatGPT 결정.
