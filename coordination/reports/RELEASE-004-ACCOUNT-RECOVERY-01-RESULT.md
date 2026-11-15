# RELEASE-004-ACCOUNT-RECOVERY-01 — REVIEW

사용자 “두번째꺼 계획세워라” 이후 선택한 **탈퇴 자동 접수·운영자 검토**, **서버 데이터 우선 백업** 계획 및 “Implement the proposed plan.”의 수행 결과다. 새 다음 TASK를 발행한 것이 아니다.

**후보 구현·합성 검증 완료 / 운영 삭제·백업·복원은 미실행.** PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO, TASK026/028·Track B HOLD 유지. Codex가 최종 PASS 처리하지 않는다.

## 커밋과 보존

- 기반: `06812467453a7daef1fe216b90c82ff152d3bcb3` (`codex/ai-budget-auto-01`). 기존 AI 비용 통제·관리자 후보를 그대로 계승했다.
- 구현: **`f54977d0076ba059792cbf94b36f328b566dff2f`**, 별도 `codex/account-recovery-01` 일반 push 및 원격 일치 확인.
- 변경: 22개 파일, 서버 후보·관련 시험·운영 절차. [전체 diff](https://github.com/guinevere-dk/just-speak/compare/06812467453a7daef1fe216b90c82ff152d3bcb3...f54977d0076ba059792cbf94b36f328b566dff2f).
- [운영 연결 절차](https://github.com/guinevere-dk/just-speak/blob/f54977d0076ba059792cbf94b36f328b566dff2f/docs/ACCOUNT_RECOVERY_OPERATOR_RUNBOOK.md) · [검증 집계](RELEASE-004-ACCOUNT-RECOVERY-01-EVIDENCE.json).
- 동결 app88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` ref 동일 확인. Android/앱 기능·버전·운영 서버 변경 없음.
- 기존 첨부, canonical의 LIVE-TEST-PLAN / runManagedBudgetPilot / managedBudgetPilot 미추적 3파일은 그대로 보존하고 커밋하지 않았다.

## 실제 변경

| 항목 | 구현 및 검증 | 현재 한계 |
|---|---|---|
| 탈퇴 사전검사 | 9개 계정 범위의 건수·digest·고정 blocker만 반환. 원문·UID·토큰·파일 경로 미포함. 정확한 planSha256 운영자 승인을 요구하고 재개 시 저장 내용에서 재계산 | 무조건 성공하는 합성 승인 함수를 운영에 연결하지 않음 |
| 미사용 권리/미정산 | 기존 유료 잔액·refundDebt·미종결 거래/AI 차단 유지. managed pending/unknown·active trial·미해결 provider sync·HOLD 미충족 추가 차단 | 자동 환불·포기·임의 성공 정산 없음 |
| 탈퇴 후 비용 | managed v2→v3 원자 이관. 정산 완료 비용/횟수를 날짜·출처별 비식별 수치로 보존한 뒤 account/job/ref/fingerprint/trial 연결 제거. 멱등 영수증과 같은 transaction | 과거 WAL·백업까지 물리적으로 삭제됐다는 증명 아님 |
| 신규 가입 제한 | 삭제 후에도 최근 무료 가입 집계 보존, 분 단위 올림으로 최대 59.999초 보수적 추가 유지 | 개인정보 추가 수집 없음 |
| 선택형 구독 계약 | subscription-sales의 실제 암호화 행을 TTL 변경 없이 조사. 행이 있으면 보존 검토 차단 | 전용 검토된 보존/연결 제거 어댑터는 미연결. 만료됐다고 자동 삭제하지 않음 |
| 삭제 이력 복구 경계 | account-deletions v3의 익명 완료 count/chain을 완료 상태와 원자 기록. 기존 24시간 request/journal purge 후에도 보존 | 과거 v1/v2 이관은 `legacy-unknown`으로 유지. 없는 과거 증거를 만들어내지 않음 |
| 전체 서버 명세 | 활성/보존 13종 DB, 누락·미등록 DB·sidecar 범위 검사. runtime은 실제 연 저장소 metadata 제공 | 파일 존재·영속 mount·소유권·외부 writer 증명은 별도 |
| 복구 세대 검증 | source/schema/key generation·파일/논리 SHA·구매/환불/삭제/AI 지출 watermark·독립 최신 head 확인, 완료 manifest 마지막 발행 | 독립 head와 실제 키 검증은 신뢰된 운영 포트가 필요. 현재 생산용 어댑터 없음 |
| 복원 후 예산 | 정산 수치/익명 집계/삭제 영수증 보존, HOLD·시험 중지·오래된 공급자 영수증 무효화 | 실제 운영 재개 승인 아님 |
| 정비 drain | managed 시작/배경 sync, 공급자 요청·비용 body/cache·controller queue를 실제 Promise 종료까지 추적. HTTP 7초 timeout 뒤 늦은 작업도 drain 차단 | LOCAL_PROCESS_ONLY / NO_GO_EXTERNAL_WRITERS 유지. abort는 원격 작업 종료 증명 아님 |

기존 요청/상태 HTTP API만 유지한다. 공개 삭제 실행 endpoint나 자동 삭제 worker를 새로 열지 않았다. 휴대폰 질문노트·녹음 백업도 변경하지 않았다. operations 수치·구매 재지급 차단·검토된 법정 증거는 보존한다.

## 검증

**파일별 최종 29개 suite / 563 PASS / 0 FAIL**. 중간/반복 실행은 중복 합산하지 않는다.

- 관련 회귀 23개 suite **460 PASS**: 탈퇴 HTTP·운영자 승인·변조된 승인 내용 거부·단계 재개·완료 transaction rollback·24시간 이후 watermark·managed 삭제·기존 비용/구매/관리자·maintenance·비용 조회·runtime.
- 복구 6개 suite **103 PASS**: 실제 SQLite 13종, refundDebt·구독/과거 원장·키 조합, 원본 부재/삭제 TTL·과거 혼합 세대·실제 자식 프로세스 종료, managed 비용·실제/시험 출처·unknown·익명 비용/영수증 복원, 독립 head/AI 지출/키/스키마 경계.
- 13종 실물 manifest 목록 assertion을 강화한 뒤 해당 기존 시험을 다시 통과했다. 별도 새 시험으로 중복 가산하지 않았다.
- TypeScript `node node_modules/typescript/bin/tsc --noEmit`: exit0.
- canonical `npm run workspace:check`: exit0, 1.1.9(88), release82 ancestor=true. 별도 후보 작업은 명시 승인한 worktree를 사용하며 기준 경로 검사를 완화하지 않았다.
- diff 공백·22개 변경 파일 민감정보/개인 절대경로 패턴 검사: 발견0. 실제 키·DB를 열어 검사하지 않았다.
- 서버 두 패키지: source f54977d 결속·manifest 및 payload SHA 대조·각 `check.cjs`의 artifact_runtime_ok (로컬 Node24.15.0). 다운로드/설치/배포 없음.

| 패키지 | artifact ID | 파일 / bytes |
|---|---|---|
| account-verification | `6557d1546be27a8e4aa9e9385545fa9fbba931f23c8468f23e4167dcdcd8da1d` | 178 / 1,741,217 |
| gateway | `68644d6ffd9f94669694555bd9ba9962d6f5229cb295d97a2506a662018d5332` | 177 / 1,728,128 |

명령 형태는 `node node_modules/jest/bin/jest.js --runInBand --testMatch '**/tests/**/*.test.ts' --runTestsByPath <집계 JSON의 파일 목록>`이다. 초기 루프백 시험은 sandbox EACCES 2건으로 실패했고 같은 localhost 합성 시험을 허용된 실행 환경에서 재검증했다. 개발 중 TypeScript fixture 오류와 스키마 변경에 따른 합성 fixture 오류도 수정 후 최종 통과했다. 이를 운영 장애/복구 실측으로 바꾸지 않는다. 실제 전체 앱·Android 테스트를 전부 실행한 결과는 아니다.

## 남은 P0와 최소 운영 단계

이번 범위의 최우선 차단은 **독립 백업·최신 금전/삭제/AI 지출 기준을 보증할 운영 연결 부재**다. 독립 저장 위치, 책임자, 비용, 키 보호, 전 writer 중단이 아직 입증되지 않았다. 현재 순수 검증기 통과 결과도 `COMPATIBLE_HOLD / productionApproval:false / restoreExecuted:false`다.

1. 소유자가 독립 외부 보관 위치·책임자·보존/비용·키 세대 보호 방법을 한 묶음으로 확정한다. 실제 runtime의 활성/보존 DB 및 레거시 삭제 이력 증빙을 대조한다. 현재는 목적지/책임자/비용 UNKNOWN이다.
2. 그 사실을 검증하는 운영 포트와 전 writer 중단 절차를 연결하고, 별도 승인한 암호화 서버 백업 1세대·비운영 격리 복원으로 대사한다. 현재 runtime에는 전체 maintenance tracker 연결이 없으므로 process-local 시험 성공으로 이 단계를 생략할 수 없다.
3. 정확한 승인·외부 보존 증거를 갖춘 시험 계정만 운영자 검토 방식으로 탈퇴를 검증한다. subscription-sales 기록이 있거나 과거 삭제 이력이 미확정이면 우회하지 않는다.

기존 AI 한도/시험 구매 연동과 앱 결제 E2E는 사용자가 예정한 내부 테스트에 남긴다. 초기 운영 비용 대사, v1 managed DB가 실제 있으면 이행, uncertain 정산 복구, Gateway의 독립 유료 호출 OFF 등 기존 운영 연결 미검증 항목은 이 작업으로 통과 처리하지 않는다.

## 실행·저장공간 경계

- 실제 계정 삭제·운영 DB/키 접근·운영 백업/복원·OpenAI 유료 호출·한도 변경·실결제·메일·Render/Play/Firebase 변경·Android 빌드·기기 작업 **모두0회**.
- 이전 실제 공급자 정상1/차단1, 보수예약 $0.333824 / 승인 $1, 공식 청구 UNKNOWN 기록 보존. 재시험하지 않았다.
- 기존 파일 삭제0. 테스트가 직접 만든 합성 temp만 기존 경로 검증된 fixture 정리를 사용했다. 정기 정리나 과거 캐시 삭제를 실행하지 않았다.
- 이번 증거 디렉터리 10파일 **327,199bytes**, 두 신규 패키지 355파일 **3,469,345bytes**. 같은 범위 이전 실측이 없어 총 증감/전체 peak는 UNKNOWN. 한정 metadata 검사만 수행, 전체 재귀 감사 없음.
- 종료 관측 C 여유 **32,264,552,448bytes**. 이 값은 정리 확보량이 아니다. 증거·패키지는 C등급 보존, 자동 삭제 대상 없음.
- 코드 후보와 별도로 본 보고서·증거·CURRENT·출시 현황표만 협업 브랜치에 REVIEW로 제출한다. 다음 TASK/운영 실행을 자동 시작하지 않는다.
