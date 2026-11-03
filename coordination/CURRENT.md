# 매일 오픽 — 현재 협업 작업 (2026-11-04 KST)

| 항목 | 상태 |
| --- | --- |
| **현재 작업** | **RELEASE-003 / READY — 운영 실행 없이 마지막 P0 코드 구현·합성 검증** |
| 권장 모델/추론 | **GPT-6 Astra / Ultra** |
| [RELEASE-003 지시서](tasks/RELEASE-003.md) | 서버 P0 DB 복구/호환 rollback, 유료 삭제 안전 adapter, AI cost cap·알림, 주문 금액 후행 대사 |
| 선행 RELEASE-002 | **CODE_CANDIDATE_PASS / PRODUCTION_NO_GO**. [최종 검토](reports/RELEASE-002-CHATGPT-REVIEW.md) |
| RELEASE-002 결과 | [RESULT](reports/RELEASE-002-RESULT.md) · [후보 SHA](reports/RELEASE-002-CANDIDATES.json) |
| 앱88 후보 | release/minimal-88-20261103 @ **0e632c59d775e072936044d5dce247ae74fb8cc2** — 이번 TASK 변경 금지 |
| 서버 P0 후보 | release/account-p0-20261103 @ **99264144dc11151c1d41b6f6f5123fc3cea3e2a6** — LIVE의 직접 자식 |
| 다음 서버 개발 | **release/account-p0-completion-20261104** 새 격리 브랜치에서만 구현 (아직 미생성) |
| LIVE account | 기존 운영 source6065f6f70f7ed2fc2fa522e65d90dfdcb5315044, compiled artifact4e1b54c6ebf53bd7ef6f347be3e65441c829563e — 배포·변경 없음 |
| LIVE gateway | 2c7e5c970cdf95a587178ed988dee1d6b2ada609 — 배포·변경 없음 |
| 기본 GitHub CI | p1-ai-quality-spike @ 70d25af9c569f5d7f52d8dd9f64a16d196e339d2 — TASK-028 HOLD, 새 CI 금지 |
| 기존 검증 | 앱 TypeScript 654파일/17 suites166 PASS; 서버 TypeScript 664파일/16 suites237 PASS (합성, 중복 합산 금지) |
| CODE PASS ≠ PROD PASS | 앱/서버 소스 후보·합성만 통과. signer, Play, 고객·실결제/AI, 운영 DB/키·독립 복구는 NO_GO |
| 운영자 결정 | 실제 정책 공개·시행일 및 통지 승인, 전체 DB+키 세대 독립 보관 위치·담당자·격리 복원 리허설 범위/비용 별도 명시 승인 필요 |
| Play account | 11/03 당시 APPEAL_PENDING, 11/29 경고. 이번 재조회 없음, 상태 RESOLVED 추정 금지 |
| TASK-026 / TASK-028 | **BLOCKED/HOLD / BLOCKED/HOLD**. 재시도 승인 없음 |

## RELEASE-003 수행

1. 원격 AGENTS/PROTOCOL/CURRENT/RELEASE-002 ChatGPT review 및 RELEASE-003 READY 확인, clean fetch/ff-only. 정확한 app/server candidate SHA 확인.
2. **격리 서버 branch에만 실제 소스·테스트 변경**: 호환 rollback/forward-fix 및 독립 백업 계약의 합성 증거; 유료 삭제의 fail-closed dry-run/retention/watermark; AI pre-dispatch budget hard cap/finite operator review; 주문 총액 Orders API의 read-only 후행 대사. 기존 source 후보와 LIVE/Play/CI 변경 금지.
3. TypeScript/선별 통합 테스트·합성 장애·v1→v2·v2→v3 및 되돌리기 호환성, 배포 이관 계약 검증. 현재 P0가 안전하게 완료되지 않으면 BLOCKED로 남김. 중요: 카탈로그 가격과 실제 청구 금액이 반드시 같아야 권리를 지급하는 로직 금지.
4. 신규 CODE 변경/검증·미해결 운영자 승인 항목을 RELEASE-003-RESULT.md 및 CURRENT REVIEW에 제출, 일반 push/remote SHA 확인 후 중단. RELEASE-004 임의 발행 금지.

## 보안·운영 출시 경계

- **PRODUCTION_NO_GO**: 공개·시행일 미확정/미게시, 결제 주문금액 실증·운영 AI 상한·유료 삭제 실제 adapter·독립 DB+키 restore 및 schema-aware rollback·Play account 심사/릴리스 signing·Flip5/Play E2E 미완료.
- 실운영 DB·키·Play Developer Console/결제·실AI/Runtime/계정 은행 정보 접근·서명·앱 빌드·배포/게시·유료 서비스 활성화·기존 보존 자료 삭제/force push 전부 승인 없이 금지. 11/06 QA/11/10 공개는 조건부 일정.

**PRODUCTION_NO_GO / SIGNED_PLAY_AAB=false / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD.**
