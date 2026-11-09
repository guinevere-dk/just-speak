# RELEASE-004-PUBLIC-CAPACITY-12 REWORK — ChatGPT 검토 / PASS (격리 후보 한정)

- 검토일: 2026-11-09 KST
- 검토 대상: `codex/isolated-learning-transfer`, Codex 구현 `02c2a12517c3306aba729cc696dc8c638556ee40`, 최종 제출 `3e58c141a64148553562ef0cbbc0b9f22ef0df23`.
- 결론: **PASS — 비운영 단일 승인 원장·pending·관리자 정책 API 구현 범위에 한정**. **PUBLIC 기능 출시 승인/실제 정원 증설/API 운영 연결은 FAIL/NOT_TESTED**. `PRODUCTION_NO_GO`, `AAB_READY=false` 유지.
- 관련 자료: [Codex RESULT](RELEASE-004-PUBLIC-CAPACITY-12-RESULT.md), [시험·해시 요약](RELEASE-004-PUBLIC-CAPACITY-12-REWORK-VALIDATION.json), [이전 최초 BLOCKED 검토](RELEASE-004-PUBLIC-CAPACITY-12-CHATGPT-REVIEW.md), [원 지시서](../tasks/RELEASE-004-PUBLIC-CAPACITY-12.md).

## 검토 근거

GitHub의 기준 `eaeb17861ef7aa94df2662e747b56918589b3c4e`와 제출 SHA의 변경을 확인했다. 실제 제품 소스에 `src/server/accounts/accountAdmission.ts`, `accountAdmissionRoutes.ts`가 추가됐고 기존 Account/Gateway composition, Billing, AI, 세션 인증, paid-ledger가 연결됐다. 처음 BLOCKED 때와 달리 **실제 후보 소스가 구현됐다**.

| 핵심 계약 | 검토 판정 |
| --- | --- |
| 한 저장소의 원자적 500명 승인·고유 account hash·동일 계정 멱등 | **격리 후보 PASS**: SQLite immediate transaction 안의 승인자 집계/INSERT, 단일 writer 공유 HTTP 시험. 독립 DB·다중 호스트 전역 정원은 미검증. |
| 신규 `PENDING`·무료 지급/AI/checkout 이전 gate·내부 숫자 비노출 | **격리 후보 PASS**: 서버 경로와 합성 인증 HTTP 확인. 실제 앱 checkout 연결·외부 Play 결제 봉쇄는 아직 아님. |
| 관리자 GET/PATCH, 재인증·RBAC·CAS·changeId·감사 원자성 | **격리 후보 PASS**: 실제 HTTP controller와 synthetic `isAdmin`/`approveChange` 주입. 운영자의 진짜 역할·비용 승인서·감사 운영체계는 미연결. |
| 기존 유료 5/15/30회권, 구매 확인·RTDN, 진행 중 AI/완료결과·삭제/maintenance 보존 | **한정 PASS**: 기존 paid ledger의 유효 잔액 확인과 recovery bypass를 소스 및 합성 회귀로 확인. 실 Play/운영 DB·실복구는 미검증. |
| 부팅 HOLD·generation fencing·오래된 snapshot 중지 | **격리 후보 PASS**: 실행 재시작에 자동 신규승인 거부; snapshot 최신성 독립 입증/영속백업 정책은 미완료. |
| 기능 기본 OFF·live AI와 연결 차단 | **PASS**: 런타임 구성 미변경, `NODE_ENV=test`/mock 의존성 주입 외 거부. 이를 운영 활성화 가능하다는 뜻으로 해석 금지. |
| 비용 08 후보와 안전한 통합·단일 AI 비용 권한/실제 Provider cap API | **미완료(P0)**. 원 지시서의 REWORK 범위에서 의도적으로 제외했으므로 본 후보 PASS의 반증은 아니지만 공개 출시의 필수 조건. |

Codex가 제출한 `REWORK-VALIDATION.json`에는 **8개 파일 / 최종 184 PASS / 실패 0**이 기록돼 있고 타입검사·workspace 검사 통과가 보고됐다. 초기 RTDN 합성 가정 오류 1건은 테스트 계약을 바로잡아 재실행했으며, 요약 없이 exit 1로 끝난 별도 실행은 집계에서 제외했다. **이번 ChatGPT 검토에서 독립적인 테스트 실행/CI 재현은 하지 않았다**. 해당 SHA의 GitHub combined status/check workflow는 등록 결과가 없으므로 이 숫자를 독립 CI 증명으로 확대하지 않는다.

## 남은 공개 출시 차단 요인 (P0)

1. **비용 08 후보와 현재 협업의 계약 충돌**: 08의 구 구독/33회 안내를 복사하면 안 된다. 현재 요구는 무료 **월3회**, **비구독 5/15/30회권**이고 `monthly-33`은 INACTIVE다. 고객 구매·삭제·refund·RTDN·maintenance guard를 살리고 **선예약 비용 원장과 GateWay의 독립 과금 우회**를 묶어야 한다.
2. **실제 앱 구매 전 gate 부재**: 새 `/api/v1/billing/checkout-intent`를 앱이 호출하지 않는다. `/verify`에서 정원에 막히지 않고 확인된 기존/외부 구매를 살리는 것은 고객 권리 측면에서 합리적이지만, 새 구매가 발생하기 전에 Play 구매 진입을 봉쇄했다는 증명은 아니다. 운영에는 구매 전 검증·거절·복구 UX가 필요하다.
3. **운영 authority 부재**: `isAdmin`, `approveChange`, 기존 승인자/유료권 이관, 새 admission 원장의 삭제/보존, snapshot 최신성·다중 프로세스 소유자 계약이 검증되지 않았다. 현재 account 기록5/Firebase MAU6/paid5회는 승인자 총수를 의미하지 않는다.
4. **공급자 한도 부족/미검증**: OpenAI 조직 `$15/month` enforced 화면은 확인됐지만 전용 프로젝트/키/타 소비자/프로젝트 hard limit, Admin API live GET/WRITE·원복은 실증되지 않았다. 내부 500명 한도가 공급자 500명분의 예산 보증은 아니다.
5. **전체 릴리스 관문**: 실제 음성 입력 길이·전체 토큰 계수/비용 상한, 실기기·빌드·AAB/Play·실서비스 운영 및 외부 writer 회복 모두 별도 검증 필요. 기존 서명 AAB 0/1, release Gradle graph 0/1, TASK-026/028, Track B HOLD 유지.

## 결정·후속

- 최초 BLOCKED와 본 REWORK의 구분을 보존하고 **CAPACITY-12를 `PASS / ISOLATED_CANDIDATE_ONLY`로 닫는다**. 이 PASS는 공개 판매·가입·실 AI를 켜거나 운영 500명을 개방할 권한이 아니다.
- 후속으로 `RELEASE-004-PUBLIC-CAPACITY-13`을 **READY** 발행한다. **현 협업 원본 기준**으로 08의 비용 경계를 **선별 이식/통합**하고, 최신 비구독 상품·admission/삭제/복구/maintenance 계약을 회귀 검증한다. 08 전체 merge/cherry-pick은 금지한다.
- CAPACITY-13 결과가 REVIEW로 돌아오기 전까지 다른 단계의 운영 변경, 서명, Play·Render 배포, 유료 API, 운영 DB 변경은 시작하지 않는다.
