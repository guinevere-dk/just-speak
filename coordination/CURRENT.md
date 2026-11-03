# 현재 협업 작업 — 2026-11-03 KST

| 항목 | 상태 |
| --- | --- |
| **현재 TASK** | **RELEASE-002 / READY — 최소88 출시후보와 서버 P0 실제 코드 안정화** |
| 지시서 | [RELEASE-002](tasks/RELEASE-002.md) |
| 우선순위 | **2026-11-10 KST 공식 출시 목표**, 11/06 서명·실기기/서버 최종 QA 진입 목표 |
| 선행 검토 | [RELEASE-001 ChatGPT AUDIT_PASS](reports/RELEASE-001-CHATGPT-REVIEW.md) · [RELEASE-001-RESULT](reports/RELEASE-001-RESULT.md) |
| 최소 앱 후보 브랜치 | **release/minimal-88-20261103** / `b3acfa1880a4ec2a3344031cb05dca24cdbf7f8f` — Alpha87 기준 정확한6파일 delta, DRAFT |
| Alpha 원본 | `5a22872d21263f33bdcb90e1b5164101fa03e68b`, 제공중인 Play 1.1.8(87) |
| APK/릴리스 빌드 | 후보88 **새 signed AAB 없음**, 실제 Play signer 검증/스토어 제출/디바이스 E2E 미실행 |
| 서버 LIVE source | account compiled deploy `4e1b54c6...` ← product source `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`, gateway LIVE `2c7e5c970cdf95a587178ed988dee1d6b2ada609` |
| 서버 복구 P0 | 신규 PURCHASED RTDN 앱 verify 전 미지급 경로, AI dispatched 불명확 정산, 유료 계정 삭제 절차, 실제 전체 DB/키 독립 backup+restore |
| 계정 | 개발자 계정 ACTIVE, 판매자 지급수단 인증 이슈 **APPEAL_PENDING** 11/03 21:49; 경고 11/29 삭제 예정. Google 최대7일 회신 안내. Console RESOLVED 미확인 |
| Production | Production 페이지/새 버전 만들기 버튼 enabled; 실제 정책·Release 제출 GO는 미검증 |
| 판매 | INAPP 5회 ₩2,900 / 15회 ₩6,900 / 30회 ₩11,900 buy 활성, 신규 monthly33 비활성. 87/웹 구독 고지 불일치 |
| 집중 검사 | RELEASE-001 TypeScript PASS + **30 suite·535 unique offline synthetic PASS**; 실제86/87 바이너리/실기기/유료 AI/구매 E2E 아님 |
| **실행 경계** | 안전한 코드·합성 테스트 후보 작성 허용. **운영 DB/키·실구매·실서명·Render 배포·Play 출시/게시 별도 승인** |
| Windows TASK-026 | **BLOCKED/HOLD** — 재개 금지 |
| Linux CI TASK-028 | **BLOCKED/HOLD** — R3 미승인 |

## Codex RELEASE-002 즉시 수행

1. [지시서](tasks/RELEASE-002.md)와 RELEASE-001 근거, AGENTS/PROTOCOL을 읽어 원격 ff-only/clean 확인. 조사만 반복하지 말고 실제 P0 안정화 코드·기존 테스트 증거를 작성.
2. 최소 앱88 브랜치는 이미 GitHub에 있음: **87 부모 source+정확한6파일**. 공개 정책 효력일/문구·고지version 정합성, TypeScript 및 집중 회귀로 RC 준비. 기능/상태 저장·권한·의존성 자동 확대 금지.
3. 운영 account **live 소스6065f6f** 기반 별도 서버 후보에서 **PURCHASED RTDN 앱 재시작 전 지급 복구 + 미정산 AI journal/TTL**의 최소 소스/테스트를 구현. 최신 server23파일 전량 병합 금지. 유료 계정 삭제는 안전한 수동 SOP, 독립 backup/restore는 준비·합성 시험부터. 운영 API/DB 직접 수정 금지.
4. 두 공개 HTML 개인정보·삭제 문구가 현재 일회성 판매와 일치하도록 최소 candidate diff 준비. 서버 버전/스키마/rollback 리스크와 release gate 보고.
5. 실제 Play account appeal 현황은 READ-ONLY, 아직 프로덕션 게시 NO_GO. 실제 실기기·실거래·키 사용·배포·게시 전에는 별도 승인 조건에 맞춰 정확한 범위 보고. 결과를 RELEASE-002-RESULT 및 CURRENT REVIEW로 push하고 멈춤.

**PRODUCTION_NO_GO / SIGNED_PLAY_AAB=false / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / TASK-026 HOLD / TASK-028 HOLD.**
