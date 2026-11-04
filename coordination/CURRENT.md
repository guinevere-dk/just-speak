# 매일 오픽 — 현재 협업 작업 (2026-11-04 KST)

| 항목 | 상태 |
| --- | --- |
| **현재 TASK** | **RELEASE-004 / READY — 사용자 A+B 조건부 승인 기록·실행 인계** |
| 승인서 | [RELEASE-004-AUTHORIZATION](reports/RELEASE-004-AUTHORIZATION.md) |
| 실행 지시서 | [RELEASE-004](tasks/RELEASE-004.md) — 최신 승인 섹션 우선 |
| 권장 모델 | **GPT-6 Astra / Ultra** (서명·백업·원본 데이터 보존 안전성) |
| 출시 목표 | 2026-11-10 KST 조건부. 실제 프로덕션 GO 미승인 |
| QA 앱 후보 | **release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2** — 1.1.9(88), 공개/시행일 DRAFT/null |
| 서버 소스 후보 | release/account-p0-completion-20261104 @ **8d31ca303c7ab3cc40b910c667c013d537d5f9bf**, LIVE 배포 미승인 |
| LIVE | account compiled4e1b54c6ebf53bd7ef6f347be3e65441c829563e / gateway2c7e5c970cdf95a587178ed988dee1d6b2ada609 유지 |
| **트랙 A 승인** | 기존 upload signer로 QA용 signed AAB **최대 1회 시도** + 기존 데이터 비침해 격리 AVD/QA 프로필 시험. Play upload·공개·기존 Flip5 앱 덮어쓰기 금지 |
| **트랙 B 승인** | 외부 독립 보관 위치·책임자/검토자·비용·writer fence/drain·키 보호가 실제로 확인된 경우에만 암호화 운영 DB/키 세대 backup **최대1회** + 원본 불변 격리 restore **최대1회** |
| **트랙 B 미해결** | 사용자 메시지에 외부 독립 위치·책임자·비용이 지정되지 않음. 현재 **BLOCKED_PRECHECK** 기본값. 해당 증거 없이 운영 DB·키 직접 접근 금지 |
| 이번 승인 후 실행 횟수 | AAB 서명0 / 격리 기기 QA0 / 운영 DB backup0 / 격리 restore0 / Play업로드0 / 서버배포0 |
| 기존 코드 판정 | RELEASE-003 **CODE_CANDIDATE_PASS** / 운영 **PRODUCTION_NO_GO** |
| Play 계정 | 가장 최근11/03 APPEAL_PENDING 및11/29 삭제 경고. 최신 RESOLVED 미확인 |
| TASK-026 / TASK-028 | 둘 다 **BLOCKED/HOLD** — 새 Windows native·Linux CI 시험 금지 |

## 바로 다음 Codex 실행

1. 최신 원격 CURRENT/RELEASE-004/승인서와 AGENTS/PROTOCOL/STORAGE_POLICY를 clean ff-only로 확인. 위 source·branch SHA가 다르면 변경을 분석한 후 안전하지 않으면 STOP.
2. **트랙 A부터 실행:** Play upload signer/Firebase 파일을 보존된 로컬 보호 경로에서만 최소 권한 확인한 후 QA용 signed AAB 최대1회 시도. 정확한 output bytes/SHA/package88/ABI/Hermes 및 upload signer 공개 fingerprint 검증. 실패 시 재시도 금지. QA는 기존 사용자 데이터가 없는 독립 AVD/프로필에서만; 기존 Flip5 com.justspeak.app/녹음/DB는 접근·삭제·덮어쓰기 금지. 고지 P/E 미정인 QA 후보의 Play 트랙 업로드 금지.
3. **트랙 B 병렬 사전검사:** 외부 독립 저장 위치, 책임자·검토자, 기존 승인 비용, writer drain·동일 세대 암호화 키·전체 DB/삭제·구매 watermark·복원 환경의 실제 증거를 점검. 정보 미확정 시 **DB/키 접근 전 BLOCKED_PRECHECK**로 정리하고 A와 독립 종료. 모든 조건 확정 시에만 승인된 backup≤1과 isolated restore≤1; 실제 운영 DB restore/삭제·Render 배포 절대 금지.
4. RELEASE-004-RESULT.md에 A와 B를 독립 결과·실제 횟수·검증/미검증·source/해시/장애/운영 영향/비용으로 분리. CURRENT REVIEW 및 일반 푸시·원격 SHA 검증 후 중단.

**PRODUCTION_NO_GO / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD.**
