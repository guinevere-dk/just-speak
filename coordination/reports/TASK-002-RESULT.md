# TASK-002 결과보고서 — AI 코칭 예약 횟수 영구 보류 해소

- 작성일: 2026-10-30 (Asia/Seoul)
- 작성자: Codex
- 상태: REVIEW — ChatGPT 검토 대기
- 지시서: [TASK-002](../tasks/TASK-002.md)
- 브랜치: `codex/isolated-learning-transfer`
- 동기화 후 작업 시작 HEAD: `21bf750bd301862efa836ee240dcf5e51db72ce9`
- 구현 커밋 SHA: `43210e72c77f15c19c1ce08393bd6d016127d7b0`
- 권장 모델: GPT-6 Astra / Ultra. 실제 세션 모델 식별자는 `gpt-6-astra`이며, 추론 수준의 적용 여부는 별도 확인 수단이 없어 단정하지 않는다.

## 결과와 범위

결과 저장소에 영속 정산 저널을 추가하고, 정상 최종 결과의 저장과 commit 결정을 한 트랜잭션으로 묶었다. 원장 적용과 결과 DB 사이의 중단은 같은 결정을 재적용해 복구한다. 결과 없는 장기 작업은 최종 결과를 확인한 뒤 영속 fence로 종결하며, 늦은 응답·같은 job ID 재전송으로 결과나 차감이 되살아나지 않는다.

앱/Play 게시, 운영 배포·환경 변경, 실제 사용자 DB·키·녹음 접근, 유료 AI·결제 호출을 수행하지 않았다. TASK-001 구매 복구와 기존 구독/횟수권 원장을 유지한다. 최종 PASS는 ChatGPT가 결정한다.

## 선행 감사 및 상태 전이

기존 구조는 `reserve → claim → provider → validate → retain → complete`였다. 결과와 원장이 다른 SQLite 파일이라 reserve 직후, 최종 retain 직후, commit 직후의 종료를 동일한 규칙으로 복구할 수 없었다. 특히 결과 TTL 삭제는 payload와 결과 ID/해시를 제거해 미정산 성공의 증거도 잃을 수 있었다.

| 증거/단계 | 새 결과 저널 결정 | 횟수 원장 및 응답 |
| --- | --- | --- |
| 예약 전 실패 | 예약 없음 | 잔액 변경 없음 |
| 예약 후 dispatch 전 종료 | 관찰 시각부터 24시간 open | 유예 후 최종 결과 부재 확인 및 release |
| 미전송/검증 실패가 확정된 stage | 정상 final 증거를 먼저 확인, 없으면 release | 원래 예약만 해제; 중단 후 같은 결론 재적용 |
| ASR만 retained, final 미시작 | 기존 TTL 동안 open | 전사 재개 가능, 전사 TTL 종료 시 release |
| final dispatched, 결과 불명확 | 마지막 새 dispatch부터 24시간 open | 단기 timeout은 예약 유지; 기한 후 유효 final 없음 확인 및 release |
| 검증된 최종 결과 retained | 결과와 함께 commit intent·영수증 원자 기록 | 같은 작업/결과 ID로 한 번만 committed |
| retain 후 ledger 적용 전 종료 | commit intent 영속 유지 | startup/periodic/인증된 복구에서 commit 재적용 |
| ledger 적용 후 applied 표시 전 종료 | 같은 intent 재생 | 기존 terminal 상태 유지, 추가 차감/환급 없음 |
| 정상 final의 payload TTL 경과 | commit intent는 보존, 본문은 기존 TTL로 삭제 | 미정산 성공은 복구, 결과 조회는 만료로 응답 |
| 기존 최종 결과가 손상/검증 불가 | review fence 및 최초 진입부터 7일 기한 | 운영자 조기 정산 가능, 기한 후 재검증하여 commit 또는 미제공 작업 release |
| 기존 committed + 옛 결과/저널 없음 | 기존 원장 영수증을 adopt | 원장 불변; 저널만 동기화, 완료 작업의 재해제·503 방지 |
| 환불/비활성/revision 변경 | 미완료 작업 release, 기존 committed 보존 | 회수된 구매 잔액/미래 월 잔액을 새로 만들지 않음 |

## 안전한 종료와 실패 판단

- ASR·HTTP 응답·provider 성공 추정만으로 차감하지 않는다. 정상 final을 검증·암호화 저장하고 동일 결과 ID/해시의 commit intent를 기록한 뒤 원장을 갱신한다. 기존 v1/v2 retained final은 복호화·해시·출력 스키마를 재검증한다.
- `account-ai.sqlite`와 원장 사이에는 원자성이 없다. 결과 DB의 `decision`이 먼저 영속화되고, 원장의 `settleJob`이 실제 terminal 상태를 적용하며, 마지막에 `applied/outcome`을 기록한다. 어느 경계에서 중단돼도 journal replay가 수렴한다.
- release와 final retain은 결과 DB의 즉시 트랜잭션에서 경쟁한다. 이미 release/review된 작업은 claim·retain·resume을 차단한다. 정상 commit intent 이후 새 stage/늦은 stage도 허용하지 않는다. 결과 조회는 같은 영수증을 재사용하며 추가 차감이 없다.
- 불명확 dispatch의 24시간은 **새 dispatch 시각** 기준이다. ASR TTL 직전 final을 시작해도 온전한 새 유예가 있고, 같은 작업 재전송은 기한을 연장하지 않는다.
- review는 기한 표시만 하는 무기한 상태가 아니다. 7일 뒤 final을 다시 검증하여 정상 증거가 있으면 commit, 검증 가능한 결과를 제공할 수 없으면 `REVIEW_EXPIRED_UNDELIVERABLE`로 release한다. 이는 provider 실패 추정이 아니라 미제공 작업의 영구 취소이며 같은 job ID 재호출은 금지된다. 이미 검증된 commit intent와 실제 committed 원장은 취소하지 않는다.
- 원장 terminal 상태는 committed↔released로 바뀌지 않는다. 두 연결에서 정반대 결정을 적용해도 첫 terminal 상태가 우선한다. 기존 완료 영수증은 결과 저널과 동기화하는 별도 서버 내부 경로로 보존한다.
- legacy 원장은 원래 예약 기간만 정산한다. 월 경계를 넘었다고 새 달의 무료 3회나 구독 잔액을 늘리지 않는다. 환불 tombstone이 있으면 legacy 잔액도 복원하지 않으며 횟수권 사용분·환불 부채를 유지한다.
- 계정 상태 조회의 저장소 오류를 비활성 계정으로 오판하지 않고 실패로 전파한다. 실제 비활성 계정의 미완료 작업만 해제하며 이미 완료된 결과/차감은 보존한다. 배경 작업은 세션을 위조하지 않는다.

## 스키마·서버·운영 연결

- `account-ai.sqlite`: 검증된 v1/v2를 v3로 올려 `ai_settlements`만 추가한다. 기존 flow/stage/만료 marker는 유지한다. 새 테이블에는 작업 식별자, 관찰·dispatch/검토 시각, decision/reason, 결과 영수증, applied/outcome을 저장한다. 본문·원본 음성·요청 내용을 추가 저장하지 않는다.
- 기존 정상 final의 TTL 삭제 전에 commit 증거를 확보한다. 본문 TTL, 암호화 키, 비용/일일 한도 정책을 변경하지 않는다. 계정 삭제는 새 저널도 정리하며 다른 계정은 보존한다.
- `credit-packs.sqlite`는 TASK-001의 v2를 유지하고 `allowances.sqlite`도 v2를 유지한다. 두 원장에 서버 내부 조회·원래 예약 정산 API만 추가했다.
- 실제 서버 listening 시 즉시 실행하고 60초마다 반복한다. 미적용 저널 최대 100건과 미완료 원장 최대 100건을 순환 처리하여 앞선 보류가 뒤 작업을 영구 차단하지 않도록 했다. 요청의 결과 복구/중복 실행 확인에서도 해당 작업을 정산한다.
- `scripts/reconcileAccountAi.ts`가 익명 진단 조회와 승인된 review 조기 종결을 제공한다. DB 직접 수정이 필요 없다. 상세 명령·환경·제약은 [운영 절차](TASK-002-OPERATIONS.md)를 따른다.

## 수정 파일

| 파일 | 역할 |
| --- | --- |
| `src/server/accounts/accountAiResults.ts` | v3 저널, 정상 final commit intent, 종료 fence, TTL 증거 보존, 유한 review·운영자 API |
| `src/server/accounts/accountAiSettlement.ts` | 결과 DB 결정→원장 정산→applied의 멱등 보정 및 bounded 순환 작업 |
| `src/server/accounts/accountAiRoutes.ts` | final 차감·실패 해제·복구 요청을 새 보정 경로로 연결 |
| `src/server/accounts/accountVerificationServer.ts` | 실제 startup·60초 주기 정산 연결 |
| `src/server/accounts/accountSessionService.ts`, `sqliteAccountStore.ts` | 세션을 만들지 않는 활성 계정 확인, DB 오류 전파 |
| `src/server/billing/creditPackLedger.ts`, `allowanceLedger.ts` | 기존 terminal/영수증 보존, 원래 기간의 정확히 한 번 정산, 예약 순회 |
| `scripts/reconcileAccountAi.ts` | 데이터 읽기 전용 익명 목록, 명시적 review 정산 CLI |
| `tests/accounts/accountAiSettlements.test.ts` | 결과 저널·경합·TTL·migration·review·기존 영수증 검사 |
| `tests/accounts/accountAiSettlementGateway.test.ts` | 실제 HTTP/startup/periodic·크래시·late response·계정/환불·원본자료 보존 |
| `tests/commerce/jobSettlementLedger.test.ts` | 두 원장·두 연결·월 경계·5/15/30회 구매분·환불·재시작 |
| `tests/server/accountAiReconciliationCli.test.ts` | CLI 명시 실행 경계·데이터 읽기 전용·멱등 처리·실제 subprocess |
| `tests/accounts/accountAiGateway.test.ts`, `accountRetention.test.ts` | 변경된 정산 경계의 실패 주입, v1 fixture 및 v3 기대값 갱신 |

## 검증

- `npm run workspace:check`: 기준 폴더·브랜치·v82 계보·앱 1.1.8(87) 확인, 종료 코드 0.
- `npx tsc --noEmit`: 최종 코드 통과, 종료 코드 0.
- 직접 관련 개별 및 통합 Jest: 임시 SQLite 파일, 실제 닫기/재개방, 두 연결, 합성 provider·OIDC와 localhost HTTP만 사용했다. 원본 학습자료는 실제 합성 SQLite snapshot 및 녹음파일 해시의 전후 불변으로 검증했다.
- 전체 분할 배치: **246파일 중 245묶음 통과, 온라인 전용 1묶음 건너뜀. 2,734검사 통과, 실패 0, 온라인 검사 2개 건너뜀, 결과 누락 0.** 신규 4개 테스트 파일의 검증도 이 집계에 포함되며 별도로 더하지 않는다. 파일별 건수·실행 오류 이력은 [검증 집계](TASK-002-TESTS.json)에 기록했다.
- 실행 방식: `rg --files tests -g '*.test.ts'`로 전체 파일을 수집하고 12개씩 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <파일 목록> --json --outputFile=<배치 결과>`를 별도 프로세스로 실행했다. `NODE_OPTIONS=--max-old-space-size=4096`, 총 33회 실행이다. 로컬 재현 실행기는 `artifacts/task-002/run-batches.cjs`, 로그·JSON은 같은 디렉터리에 보존한다(Git 제외).
- 두 번째 12파일 묶음은 Windows 종료 코드 **3221226505**(부호 있는 표기는 **-1073740791**)로 비정상 종료하고 최종 JSON을 남기지 않았다. 해당 12파일을 각각 재실행한 003~014 실행은 모두 종료 코드 0 및 JSON 집계 성공이다. 실패 묶음은 `accountDevelopment`, `accountEnrollmentUi`, `accountFormUi`, `accountIntegration`, `accountOnboarding`, `accountQuotaLifecycle`, `accountRecovery`, `accountRetention`, `accountServerConnection`, `accountServiceParticipation`, `accountStatusHeader`, `adminMonitorClient`였다. 단일 프로세스 전체 성공으로 바꿔 주장하지 않으며 Windows 프로세스 오류의 근본 원인은 확정하지 못했다.
- `git diff --check`: 공백 오류 없음. 의존성·Expo/Android 설정을 바꾸지 않아 Expo 의존성 검사는 수행하지 않았다.

## 미검증 사항과 운영 게이트

1. 구현과 합성 검증 결과를 제출하며 실제 운영·유료 AI 검증은 하지 않았다. 프로세스가 종료되거나 DB 접근이 실패한 동안 즉시 정산되는 것은 아니며 다음 성공한 startup/periodic/해당 작업 조회에서 수렴한다.
2. 24시간 불명확 dispatch 유예와 7일 review 종료 정책, 원본 결과 TTL과 정산 영수증의 분리, 비정상 결과의 유한 취소 기준은 배포 전 검토 대상이다. 새 AI 호출·허위 결과·일괄 잔액 보상은 없다.
3. 운영 키/디스크 권한·실제 설정, 로그 수집, backup/restore 및 v3 호환 롤백 절차를 별도 승인 후 검증해야 한다. v3를 모르는 이전 실행 파일로 그대로 롤백할 수 없다.
4. CLI는 소스 체크아웃에서 실행 가능하며 실제 subprocess 합성 검사도 통과했다. 현재 배포 산출물에 CLI를 추가 게시하지 않았으므로 배포 시 실행 위치 또는 패키징을 확인해야 한다. SQLite 데이터 읽기 전용 연결도 빈 WAL/SHM 조정 파일을 만들 수 있다.
5. 전체 검사에서 나타난 Windows 실행 프로세스 문제는 테스트 assertion 실패와 구분해 아래 최종 집계에 기록한다. 코드 외 환경 원인을 확정하거나 이번 범위 밖 문제를 수정하지 않는다.
