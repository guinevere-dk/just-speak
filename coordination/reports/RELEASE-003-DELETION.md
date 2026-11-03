# RELEASE-003 P0-B — 유료 계정 삭제 안전 어댑터

상태: **격리 코드·합성 검증 구현 / REVIEW 대기 / 실제 유료 삭제 BLOCKED_UNTIL_OWNER_RESOURCE / PRODUCTION_NO_GO**.

## 소스와 범위

- 서버 후보: release/account-p0-completion-20261104. 고정 parent: 99264144dc11151c1d41b6f6f5123fc3cea3e2a6. 구현 SHA는 root 최종 RESULT에서 기록한다. 이 하위 작업은 commit/push를 수행하지 않았다.
- 변경: src/server/accounts/accountPaidDeletionSafety.ts, src/server/accounts/accountPaidDeletionJournal.ts, tests/accounts/accountPaidDeletionSafety.test.ts.
- 기존 AccountDeletionExecutor, runtime, API, 앱, 버전, 고지 날짜를 수정하지 않았다. 기존 executionAuthorized 및 ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED 차단을 유지한다.
- <SERVER_CANDIDATE>는 승인된 격리 서버 worktree, <WORKSPACE>는 canonical workspace, <INSTALLED_PACKAGES>는 canonical 기존 node_modules다. 실제 개인 경로·키·UID·구매토큰은 기록하지 않는다.
- 시작 workspace:check는 격리 worktree에 대해 canonical workspace 안내와 exit 1을 반환했다. 승인된 RELEASE-003 격리 작업 예외와 parent의 계보 확인에 따라 작업했다. 새로운 의존성 다운로드·native build·CI·외부 호출은 없다.

## IMPLEMENTED — 실행 가능한 합성 코드

paidDeletionDryRun은 순수 no-op 함수다. exact case ID, accountRef, identityRef, 전체 증거 digest에 묶인 명시적 synthetic-only 승인과 만료를 함께 검사한다. 본인 확인, 고정 전수 scope, 미사용 잔액·refund debt·pending 구매/소모/환불, 과거/활성 구독, AI dispatched/unsettled/review, 법정 보존 승인·독립 암호화·복호화 검증, 제공자 조치 준비, 전체 writer fence/drain, 현재 독립 백업과 deletion watermark를 동시에 확인한다. 하나라도 미충족이면 실행 적격을 반환하지 않는다. retention 또는 watermark owner resource 부재는 별도로 BLOCKED_UNTIL_OWNER_RESOURCE다.

SqlitePaidDeletionRehearsalJournal은 실제 SQLite durable journal이다. synthetic-only 인자, 경로·symlink/hardlink·schema/application_id 검증, WAL/FULL, unique case/account/identity, 사건 증거 digest 고정, 임대와 증가하는 attempt, 단계 의도 및 확인 receipt를 저장한다. 새 case로 같은 identity를 다시 처리하거나 중간에 증거 묶음을 바꾸는 replay를 거절한다. TTL이나 purge/delete API는 없다.

단계는 account-fence → watermark → retention → provider → local-erasure → verify다. 각 단계 전후에 외부 authoritative boundary를 다시 읽는 포트를 호출하며, 승인·clock·lease를 재검사한다. 의도를 먼저 기록하고 case/evidence/phase별 동일 idempotency key를 넘긴다. 제공자 처리 후 journal 기록 전에 중단되어도 같은 key로 재개한다. 외부 구현은 key 멱등성과 stale attempt 차단을 반드시 제공해야 한다. 오류는 민감 정보 없는 pending code로 제한한다.

journal.status의 locallyConfirmed는 과거 로컬 단계 확인을 뜻한다. 외부 완료나 사용자 삭제 완료를 뜻하지 않는다. 성공 반환은 최신 외부 경계·승인을 다시 통과한 syntheticComplete / productionExecution:false뿐이며 AccountDeletionReceipt를 생성하지 않는다. 완료 replay에서도 실제 재등장·watermark 후퇴·증거 소실·승인 만료를 다시 검사한다.

withPaidDeletionWritePermit은 identity exchange, purchase grant, RTDN, AI dispatch/settlement에 필요한 account/identity/purchase 불가역 참조와 독립 resource 상태를 검증하는 좁은 async fence 계약이다. 외부 구현이 operation 전체와 commit 완료까지 fence를 유지해야 한다. 별도 assertPaidDeletionRestoreGeneration은 현재 독립 watermark와 다른 backup generation을 거절한다. 두 포트는 현재 운영 writer/restore 경로에 연결되지 않았다. 호출 전 단발성 check로 전역 writer fencing을 달성했다고 주장하지 않는다.

## TESTED — 이번 실행

정확한 최종 명령:

~~~text
node <WORKSPACE>/coordination/reports/RELEASE-003-VALIDATE.cjs <SERVER_CANDIDATE> <INSTALLED_PACKAGES> test tests/accounts/accountPaidDeletionSafety.test.ts tests/accounts/accountDeletion.test.ts
~~~

- 최종 exit 0, **2 suites / 69 tests PASS / 0 failed / 0 pending**.
- 신규 accountPaidDeletionSafety 56, 기존 accountDeletion 재실행 13. RELEASE-002 기존 237이나 앞선 이 작업 시험 63/68을 합산하지 않는다.
- 최종 로그: [RELEASE-003-DELETION-TESTS-FINAL.log](RELEASE-003-DELETION-TESTS-FINAL.log). 앞선 보강 전 68개 실행은 [RELEASE-003-DELETION-TESTS.log](RELEASE-003-DELETION-TESTS.log)에 별도 보존된다.
- 새 사례: no-op 무변경, 각 필수 전제조건 누락, exact case/계정/identity/만료 불일치, 모든 단계의 실패·재시작, 제공자 성공 직후 crash와 같은 key 재시도, 완료 replay, 사건 alias/증거 변경 거절, lease 경쟁·만료, writer 재개/금전 변경, independent resource outage/receipt 소실, 제공자·로컬 자료 재등장과 watermark 후퇴, 지급/RTDN/AI/새 identity 방지, 새 계정의 기존 purchase 재지급 차단, 비동기 fence 유지, 오래된 restore 거절, 운영 모드 주입 거절, 최초 증거 조회 오류 비노출.
- 독립 리뷰의 승인 만료 지적을 반영했다. provider await 또는 boundary await 중 승인이 만료되면 이후 local-erasure/완료를 실행하지 않는다. 입력 승인은 run 시작 시 복사한다. 완료 replay 중 만료도 차단한다.
- 별도 synthetic SQLite owner-resource 파일은 local journal 재시작과 무관하게 tombstone/receipt를 보존했다. 이는 같은 테스트 프로세스/컴퓨터의 합성 자료일 뿐 실제 독립 저장소·KMS·provider·분산 writer 증명이 아니다.
- 전체 후보 TypeScript 및 통합 회귀 결과는 root의 RELEASE-003-RESULT에 기록한다. 이 하위 보고서는 실행하지 않은 별도 TypeScript 검사를 주장하지 않는다.

## BLOCKED / 운영 활성화 금지

1. 실제 독립 retention archive와 deletion watermark resource, 접근 통제·법적 보존 범위·키 세대·복호화·담당자 승인이 없다. 합성 evidence의 encrypted/decryptionVerified 항목은 외부 검증 계약의 입력이며 실제 암호화 archive 구현 또는 실증이 아니다.
2. 실제 provider 삭제/환불·구독 종결 adapter, 모든 process/RTDN/timer/AI writer의 fencing 및 drain 구현은 연결하지 않았다. 기존 유료 원장 삭제 API를 우회하지 않았다. 실사용자·실DB·키·녹음·Firebase/Play/AI 호출은 0회다.
3. 미래 활성화 전 exact case-specific owner 승인과 독립 resource adapter, stale attempt enforcement, 모든 writer/restore 연결, whole-set backup/restore 검증이 필요하다. 재개하는 사건의 승인 증거가 바뀌면 현재 journal은 자동 수용하지 않고 막는다. 변경된 사건을 별도 승인·검토하는 운영 절차가 필요하다.
4. 새 journal basename은 paid-deletion-rehearsal.sqlite, application_id 0x56504452, user_version 1이다. 현재 runtime 생성 파일이 아니다. 미래 승인된 실제 연결 시 전체 DB 인벤토리와 세대 manifest에 반드시 포함하고, 별도 독립 retention/watermark도 각각 포함해야 한다. 이 local journal 자체를 독립 resource로 취급하면 안 된다.
5. 전제조건 검사와 단계 orchestration은 구현했지만 **실제 유료 삭제 adapter 활성화 및 완료 처리는 미구현/미승인**이다. 코드 합성 PASS로 P0 운영 gate를 해제하지 않는다.

## 독립 AI 교차 검토 메모

accountAiBudget/accountAiOperations 및 runtime → composition → account route → gateway → actual provider admission을 읽었다. 현재 검토 범위에서 critical dispatch 우회는 찾지 못했다. immutable 설정, SQLite IMMEDIATE 전역 daily 예약, account 전환 공유 상한, 요청 모델 고정, replay 차단, fetch 직전 budget reserve, 외부 verification wrapper의 필수 계정 header 차단을 확인했다. ASR bytes-only 상한은 승인된 liability 가정이며 실청구 원가 보장은 아니고 별도 운영 P0다. provider numeric usage의 원래 malformed 값을 telemetry가 null로 정규화하는 관측 공백을 AI 담당자와 root에 전달했고, 담당자가 malformedUsage latch와 실제 telemetry-to-budget 합성 검사를 추가했다. 해당 delta를 다시 읽어 invalid usage가 정규화 후에도 review로 남고 후속 reserve가 차단됨을 확인했다. 추가 critical finding은 없다. AI 최종 시험 개수와 출구 차단 결과는 별도 AI 보고서 및 root 통합 검증을 따른다.

## 저장공간

새 tracked source 2개와 test 1개, 이 보고서 및 두 검증 log만 보존한다. 테스트에서 생성한 명시적 임시 synthetic DB는 각 실행 종료 때 절대 경로·tmpdir 및 release003-deletion- prefix를 검사한 뒤 닫고 정리했다. 기존 DB/자료·cache·node_modules·다른 workspace는 삭제하지 않았다. 변경 전 동일 범위 실측이 없어 증분 비교는 주장하지 않는다.

**PRODUCTION_NO_GO / BLOCKED_UNTIL_OWNER_RESOURCE / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / NO_ACTUAL_PAID_ACCOUNT_DELETION / TASK-026 HOLD / TASK-028 HOLD.**
