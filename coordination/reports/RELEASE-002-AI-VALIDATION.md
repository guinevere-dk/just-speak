# RELEASE-002 — AI 정산 후보·합성 검증

상태: **후보 코드 검증 PASS / 운영 적용 NO_GO**. 작성 2026-11-03 KST. 서버 기준은 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`, 후보 branch는 `release/account-p0-20261103`이다. 커밋/원격 SHA는 통합 작업자가 최종 결과에서 확정한다. 원본 `npm run workspace:check`는 PASS였다.

TASK-002 `43210e72c77f15c19c1ce08393bd6d016127d7b0`에서 필요한 정산 코드와 테스트만 선택했다. TASK-003 삭제 schema/method는 가져오지 않았다. 최신 서버 전체 병합, 배포, 실제 AI·결제 호출, 운영 DB·키 읽기는 하지 않았다.

## 변경 범위와 동작

직접 수정한 서버 파일은 다음 네 개다.

- `src/server/accounts/accountAiResults.ts`: 결과 DB v1/v2→v3의 추가 정산 journal, 검증된 최종 결과와 commit intent를 같은 트랜잭션에 저장, 유한 release/review fence, 이미 확정된 원장 영수증 채택.
- `src/server/accounts/accountAiSettlement.ts`: 신규 파일. 결과 journal 결정을 원래 예약에 멱등 적용하고 적용 결과를 기록한다. 시작/주기 실행은 원장과 결과 DB 사이 중단을 복구한다.
- `src/server/accounts/accountAiRoutes.ts`: 요청·결과 조회가 정산기를 사용한다. TASK-002 대비 추가 보완으로 `observeJob`를 `reserve`가 성공해서 반환한 직후로 옮겼다. 잔여량 부족 또는 거절된 새 job 요청은 실체 없는 journal 행을 만들지 않는다.
- `src/server/billing/allowanceLedger.ts`: 세 내부 정산 메서드만 추가했다. schema v2는 유지한다. 원래 period의 예약을 한 번만 commit/release하며 월 갱신 후 새 무료 period를 변경하지 않는다.

구매 담당자가 `creditPackLedger.ts`에 동일 역할의 `jobForSettlement`, `reservedJobs`, `settleJob`를 추가했다. 통합 담당자가 `AccountSessionService`/`SqliteAccountStore` 활성 계정 확인 및 `accountVerificationServer` 시작·60초 주기 정산을 연결했다. 이 부분은 각각의 담당 변경 목록에 속한다.

provider 호출 전 `dispatched`가 영속화된다. 불명확 오류·timeout은 마지막 새 dispatch부터 24시간 후 검증된 최종 결과가 없으면 release로 종결한다. 재전송은 기한을 연장하거나 provider를 재호출하지 않는다. 예약만 있고 journal 관찰 시각이 없는 중단은 최초 복구 관찰부터 24시간을 부여한다. 이는 과거 dispatch 시각을 추정하지 않는 보수적 정책이다.

옛 최종 결과의 복호화·해시·출력 검증이 불확실하면 review 상태에서 늦은 저장과 재dispatch를 차단한다. review는 최대 7일 뒤 최종 증거를 다시 확인해 commit 또는 release로 종결한다. `resolveReview`는 HTTP로 노출하지 않은 신뢰된 운영 capability다. 정상 최종 결과가 있으면 임의 release하지 않으며, 이미 committed인 원장 영수증은 추가 차감 없이 유지한다.

결과 TTL은 본문·stage 복구 ID/hash를 지운다. **검증된 정산 receipt ID/hash는 별도 journal에 남아 TTL 직후에도 미반영 commit을 복구한다.** 따라서 본문 보관과 정산 메타데이터 보관을 같은 것으로 설명하면 안 된다. 테스트는 실제 1시간 TTL을 포함하지만 운영 설정이 1시간인지는 이번 작업에서 읽지 않았다.

## 실행과 결과

검증은 `coordination/reports/RELEASE-002-VALIDATE.cjs`로 실행했다. 기존 canonical `node_modules`를 읽기 전용으로 해석하고 junction·설치·다운로드 없이 후보 source를 검사했다. 실행 환경은 일반 비밀 환경변수를 제거하며 non-loopback fetch를 차단한다. HTTP 테스트는 loopback, 계정·Publisher·AI 응답은 합성이다. 전체 TypeScript 결과는 통합 보고서에서 별도 집계한다.

| suite | 최종 PASS |
| --- | ---: |
| `tests/accounts/accountAiGateway.test.ts` | 22 |
| `tests/accounts/accountAiSettlementGateway.test.ts` | 15 |
| `tests/accounts/accountAiSettlements.test.ts` | 28 |
| `tests/accounts/accountRetention.test.ts` | 9 |
| `tests/commerce/jobSettlementLedger.test.ts` | 20 |
| `tests/accounts/accountAiRollback.test.ts` | 2 |
| **고유 합계** | **6 suites / 96 tests** |

첫 5-suite 묶음은 94건 중 93 PASS, 기존 gateway의 `result lookup requires current verified account headers, service acceptance and exact bounded lookup fields` 1건이 Jest의 5초 wall timeout에 걸렸다. 기능 assertion 실패는 없었다. 같은 gateway suite만 그대로 재실행해 22/22 PASS를 확인했다. 이를 위해 source나 timeout을 변경하지 않았다. 재실행을 고유 합계에 중복 합산하지 않았다. 이후 rollback suite는 최초 AI 1건 PASS 후 credit 1건을 추가해 2/2 PASS였다.

주요 증거는 다음과 같다.

- provider failure/timeout, invalid output, dispatch 전 거절, reserve 반환 직전 중단, retain 후 원장 반영 전 중단, 원장 commit 후 응답 전 중단에서 중복 provider 호출·추가 차감이 없다.
- ASR-only TTL 및 최종 결과 1시간 TTL, 기존 committed 결과의 구 journal upgrade, 만료 후 재시작과 re-login 복구를 확인했다.
- 계정 전환·다른 owner·계정 revoke·provider 대기 중 삭제, 구매 환불·부채 및 원래 period 정산을 확인했다. 기존 로컬 노트·대본·녹음 hash는 HTTP 시험 전후 동일했다.
- 합성 205개 불명확 작업을 page 20으로 처리했다. 한 pass의 정산 원장 적용은 terminal page 20 + reserved page 20, 최대 40건이었다. 1건에 지속 실패를 주어도 다른 204건은 종결했으며, 장애를 제거하고 새 worker로 재시작하자 마지막 1건도 종결했다.
- 기본 `run(100)`은 두 page에서 최대 200건의 정산 적용을 시도한다. 이 시험은 반환·적용 수의 상한과 진행성을 검증하며, SQL 전체 스캔·대규모 DB 지연·스토리지 용량 SLO까지 보장하지 않는다.

기계 판독 집계와 담당 파일 hash는 [RELEASE-002-AI-TESTS.json](RELEASE-002-AI-TESTS.json)에 기록했다. 변경 대상의 whitespace 검사는 PASS였다.

## 정확한 live constructor와 rollback 경계

rollback suite는 고정 live SHA의 두 TypeScript 파일만 `git show`로 읽어 메모리에서 transpile한다. checkout·빌드 산출물·네트워크·키를 사용하지 않는다. 합성 tmp DB에 실제 이전 constructor를 실행하므로 version 숫자만 바꾼 fixture와 구분된다.

1. **결과 DB:** 실제 live v2 constructor로 최종 결과를 저장했다. 새 v3가 1시간 TTL 이후에도 검증된 receipt를 보존하고 본문은 만료했다. 이전 constructor는 v3를 `NOT_ACCOUNT_RESULT_DATABASE`로 거절했고 schema/행은 그대로였다. 새 constructor로 재개했을 때 같은 receipt였다. writer가 닫힌 합성 v2 snapshot은 이전 constructor에서 복구됐다.
2. **구매 DB:** 실제 live v1 constructor로 구매·committed 및 reserved 작업을 만들었다. 후보 v2로 올린 뒤 잔액·암호화 consume token·기존 작업이 보존됐다. 신규 recovery journal 행을 추가한 후 이전 constructor는 `NOT_CREDIT_PACK_DATABASE`로 거절했고 schema/행은 그대로였다. 후보 재시작 후 recovery token 복호화·잔액도 동일했다.

**새 DB에 구 live 바이너리를 그대로 재배포하는 rollback은 지원하지 않는다.** schema 번호를 낮추거나 journal을 삭제하는 복구 코드는 추가하지 않았다. 운영 rollback은 schema를 아는 호환 코드 또는 별도 승인된 writer 정지·동일 세대 전체 DB와 키 복구·그 이후 결제/환불/삭제 대조를 요구한다. 합성 v2 snapshot의 열기 성공은 실제 전체 운영 rollback 성공을 뜻하지 않는다.

## 운영 CLI 선택 검토 — 코드 미추가·미실행

기존 TASK-002 `scripts/reconcileAccountAi.ts`를 정적으로 검토했다. 현재 후보에는 이 CLI를 통째로 가져오지 않았다.

- `--list`는 결과 DB를 `readonly:true,fileMustExist:true`로 읽는다. writable 결과-store constructor, key read, dotenv, migration, TTL purge, 외부 호출이 없다. 출력은 익명 `ais_...` 참조와 시간·상태·사유뿐이다. SQLite WAL/SHM 파일이 생성될 수 있고, 현재 구현의 `all()`은 개수 상한이 없다.
- `--resolve <ais_...> --execute`는 실제로 변경한다. 기본 `process.env`에서 TTL/model/기존 key-file 경로를 읽고 writable 계정·원장·결과 constructor를 연다. 최종 증거를 다시 검증하며 임의 commit/release/refund 선택 기능은 없다.
- 그러나 resolve는 선택한 한 건 외에도 constructor의 전체 만료 본문 purge, schema migration, checkpoint를 일으킬 수 있다. writer drain/maintenance fence 또는 운영 승인 증거를 코드가 확인하지 않는다. 따라서 한 건 승인만으로 전체 명령을 무조건 실행 가능한 도구로 설명하면 안 된다.

후속 최소 제안은 **read-only `--list`를 선별하고 page limit 100·cursor·schema 검사를 추가**하는 것이다. 통합 담당자는 이번 범위의 CLI 추가를 보류했다. `resolveReview` 실행 절차는 배포 패키지의 정확한 실행 위치, 별도 승인된 root/키 경로/model/TTL, 같은 세대 백업, writer 정지와 재시작, 부수 TTL 정리 범위까지 먼저 구체화해야 한다. 출력에서 나온 단일 익명 참조를 지정하고 성공 후 같은 참조의 terminal 상태와 잔여 원장 일치를 재확인한다. 이번 작업에서 CLI 코드를 추가하거나 운영 CLI·DB·키를 실행·열람하지 않았다.

## 통합 경로 읽기 검토

담당 네 runtime 파일과 통합 세 파일, 구매 두 파일의 선택 diff를 읽어 경계를 확인했다. 추가로 수정해야 할 확실한 보안 결함은 발견하지 못했으며, 전체 운영 보안 감사를 완료했다는 의미는 아니다.

- `isAccountActive`는 실제 계정의 disabled 상태를 확인한다. SQL 읽기 오류를 비활성 계정으로 바꾸어 예약을 임의 release하지 않는다. 세션을 만들어 background 정산에 사용하지 않는다.
- RTDN은 Publisher 응답 이후 서버 소유 binding을 양방향 대조하고, 이미 등록된 원장 계정만 지급한다. 앱 verify와 RTDN이 교차해도 grant 트랜잭션에서 owner/product를 다시 확인한다.
- 서버 시작·60초 정산은 같은 active check를 주입하고 실패 시 내용 없는 allowlisted event만 남긴다. close/error는 interval과 TTL cleanup을 정리한다. 이 경로는 provider를 호출하지 않는다.
- 시작 시 전체 만료 본문 정리와 일부 SQL의 scan 비용, 운영 경보 전달·실제 유지보수 fence는 합성 배치 상한 시험의 보장 밖이다. operator CLI 추가는 앞 절처럼 보류한다.

## 남은 P0와 실행 경계

- 후보를 실제 배포하기 전 24시간 유예·7일 review 정책, journal 메타데이터 보관, 운영 TTL 설정과 정확한 키 복구·schema 계획의 검토가 필요하다.
- 실환경 startup/60초 sweep, 디스크 실패 복구, `account_settlement_pending` 이벤트의 수집·알림·담당자 대응 및 operator 실행 경로는 미검증이다.
- 금액 기준 AI hard cap, 정확한 배포 모델의 사용 가능성·비용, 실제 계정 인증·AI·구매·환불 E2E는 이 합성 검증으로 보장하지 않는다.
- 독립 백업·복구·유료 삭제 운영 SOP와 actual evidence는 통합 담당자의 별도 게이트다. 이번 변경은 삭제 worker나 새 API를 활성화하지 않는다.

기존 자료 삭제 0. 테스트 자체가 이번 실행에서 만든 합성 tmp fixture에 기존 경로 guard를 적용해 cleanup한 것은 별도다. 새 소스·테스트·검증 증거는 보존한다. 담당 source/test 10파일의 metadata 크기는 JSON에 기록했으며, 직전 같은 범위 측정이 없어 증가량은 비교 불가다. 기존 node_modules·캐시·빌드·DB·녹음의 삭제나 일괄 재측정은 하지 않았다.

**NO_LIVE_DEPLOY / NO_PAID_AI / NO_REAL_PURCHASE / NO_OPERATIONAL_DB_OR_KEY_READ / NO_SIGNING / NO_CI / NO_NATIVE_BUILD / NO_INSTALL_OR_DOWNLOAD.**
