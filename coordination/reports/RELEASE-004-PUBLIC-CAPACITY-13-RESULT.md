# RELEASE-004-PUBLIC-CAPACITY-13 — REVIEW

2026-11-10 KST. **비운영 비용 선예약 연결·합성 검증 완료 / 운영 PARTIAL·NO_GO.**

현재 admission·횟수권·삭제·복구 계약을 기준으로 단일 SQLite 비용 권한을 실제 Account AI 호출 전 경계에 연결했다. 비용 불명확/예산 부족/재시작 HOLD에서 새 fake provider 호출이 차단되고, 기존 유료권·예약·저장 결과는 보존되는 것을 검증했다. 공개 출시나 운영 비용 통제 완료의 PASS를 선언하지 않는다.

- clean/ff-only 기준: `1efeba6f278d042923c2ec063d36505270656715`.
- 구현: **`5e7727530bd3e55f5760e5c0b0b3be5548068575`**, `codex/isolated-learning-transfer`, 소스·테스트 13파일.
- 지시서 권장 모델: GPT-6 Astra / High. 이 실행에서 모델 설정 변경은 하지 않았으며 실제 추론 등급의 독립 조회값은 없다.
- [검증 JSON](RELEASE-004-PUBLIC-CAPACITY-13-VALIDATION.json): 최종 suite별 시험, 실패 이력, 로컬 원시 JSON의 SHA/bytes, 구현 파일 SHA, 보호 참조.
- **PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false** 유지. 다음 TASK 발행·실행 없음.

## A. 보호 경계 대응표

08 후보 `e040fe2240a8167e478e4b2b7ac23bcada154d6b`는 읽기만 했다. 전체 merge/cherry-pick/파일 덮어쓰기 없이 그 후보의 선예약·비용 미반환·불확실 결과 HOLD 원칙을 현재 코드에 수동 선별 적용했다.

| 경계 | 현재 협업 코드 / 08 참고 계약 | 이번 선택과 보호 |
| --- | --- | --- |
| Account AI / 고객 권리 | 현재 `accountAiRoutes.createAccountAiRoutes`, `creditPackLedger.reserve/assertReserved`, `accountAiSettlement.reconcileJob`. 08 `accountAiBudget.reserve`와 `publicAiGate.reserve`는 별도 비용 DB 2개의 과예약 및 구 subscription 정책을 전제 | 고객 원장은 그대로. 신규 `SqliteAccountCostAuthority` 하나에 일·월·동시성·시도 기록을 저장. `accountGatewayComposition`은 credit-packs+admission+결과 저장소가 있는 test 후보만 연결 |
| PENDING / 기존 paid | 현재 `accountAdmission.state/assertAllowed`, composition의 `hasRemainingPaid` 검증. 08 비용 코드를 단순 복사하면 신규 승인과 기존 권리복구가 섞일 위험 | PENDING 신규 free/AI/checkout gate 유지. 기존 paid와 결과 회복은 비용 HOLD로 일괄 차단하지 않음. 새 provider dispatch만 비용 선예약 요구 |
| Play/RTDN/refund/삭제 | 현재 `creditPackService.verify`, `CreditPackLifecycleProcessor.recover`, `creditPackLedger.purchaseBlocked/deletionInventory/eraseRetainedAccount`. 08에는 일부 삭제 증거/복구 guard가 다름 | 이 파일들의 구현 변경 **0**. 실제 Publisher/사용자 DB 접근 없이 기존 RTDN·환불·삭제 회귀 실행. 고객 환불/삭제로 비용 예약을 반환하지 않음 |
| maintenance / 결과 복구 | 현재 `gatewayServer`의 `withMaintenanceWriter`, `trackMaintenanceWork`, `accountAiResults`의 durable stage/정산 계약 | 비용 reserve/finish도 같은 HTTP writer 안에서 호출. drain 중 원장·provider 호출0. 기존 ASR 예약이 있는 작업은 HOLD에서 새 generation을 막아도 ASR 결과/예약을 보존 |
| 구 Gateway 독립 provider | 현재 `runGateway`, `gatewayServer`, `verificationGatewayServer`, 직접 `serverOpenAiAdapters`의 ASR/Terra/Luna generation/analysis. 08 `publicCostMode`/`assertLegacyGatewayMode`는 독립 live 차단 및 구 상품 전제 | 신규 `publicLiveBoundary`로 PUBLIC live를 명시 거부. 시작점·직접 adapter 호출·fetch 직전 guard. 계정 비용 후보에서 account 헤더를 뺀 generic Gateway fallback도 차단. 기존 CLOSED_TEST/mock 시험은 보존 |
| 비용 소유자 / restart | 08 `publicCostAuthority.FencedPublicCostAuthority`는 독립 witness와 매 변경 digest가 필요. `publicAiGate` 자체는 신규 DB HOLD지만 매 소유자 재기동 fencing 대안은 미완성 | 새 외부 서비스나 witness를 만들지 않음. **test-only 단일 writer**에서 매 생성 HOLD·새 generation·이전 owner fencing·수동 승인 nonce/CAS/감사. 실제 독립 복원 최신성 보증이 없으므로 live는 계속 차단. 기존 08 witness/guard 자체는 삭제·변경하지 않음 |

상품 계약은 무료 월 **3회**, 만료 없는 비구독 **5/15/30회권(₩2,900/₩6,900/₩11,900)** 그대로다. 후보 비용 연결에서 구 subscription composition은 거부한다. 기존 이력용 `candidate-free3-paid33-anniversary-utc-v1` 코드를 공개 상품으로 복원하거나 삭제하지 않았으며 Play 상품/가격은 변경하지 않았다.

## B. 구현된 비용 흐름

1. 기존 install/account 인증·동의·admission/서버 권리·job 멱등을 검증한다. 이미 완료된 결과의 조회는 비용 writer의 재개를 요구하지 않는다.
2. 명시적 테스트 `measure`가 반환한 **SYNTHETIC_ONLY** 증거로 모델·전체 입력 토큰·출력1200 상한 또는 완전 디코딩 음성 길이 조건을 검증한다. 입력 불명확, 잘못된 모델/출력상한, 상한 초과는 새 호출0이다. 클라이언트 `duration_ms`, `costTrace`, 글자/4는 비용 authority로 사용하지 않는다.
3. 고객 예약을 확인한 뒤 callback에서 단일 비용 SQLite `BEGIN IMMEDIATE`로 day/month 합계·pending 동시성·요청당 최대금액·동일 account/job/operation reference를 검사하고 비용 예약을 영속화한다. **이후에만** 기존 결과 claim·Gateway 안전 admission·fake provider가 실행된다. 합성 upstream에서 비용 pending과 고객 reserved가 먼저 저장됐음을 직접 assertion했다.
4. 비용 거부 시 신규·미호출임이 입증된 고객 예약만 기존 정산 경로로 해제한다. **기존 ASR 예약은 해제/실패 처리하지 않고 결과를 보존**한다. 같은 ID 또는 다른 입력의 재전송으로 새 비용 예약/provider 재호출을 허용하지 않는다.
5. 정상 결과는 기존 validator를 통과한 뒤 비용 slot만 종료한다. 최대 예약금은 성공해도 반환하지 않는다. 실제 공급자 usage/청구액 정산이 아니다. timeout·unknown·유효하지 않은 output·호출 후 오류는 예약금을 유지하고 HOLD한다. UNKNOWN slot을 뒤늦은 성공 신호로 자동 해제하지 않는다. 공급자 cap 오류 역시 예외 경로에서 보수적으로 HOLD하는 구조이며 실제 공급자 호출은 없었다.
6. 새로운 writer 생성은 항상 HOLD와 새 generation이다. DB의 과거 OPEN·환경변수·과거 승인 ID로 자동 재개되지 않는다. 동일 파일의 새 writer는 이전 writer를 차단한다. `resume`은 현재 generation/revision·신뢰 callback·미정산0·남은 예산·감사 INSERT를 모두 요구한다. 감사 저장 실패는 rollback하고 해당 owner를 닫힌 상태로 유지한다.

**원자성 범위:** 비용 원장 내부의 합계 검사+시도 INSERT만 원자적이다. admission·고객 횟수권·결과·비용 DB 네 개를 하나의 transaction이라고 주장하지 않는다. 중간 실패 시 고객 원장의 기존 정산 규칙과 비용의 보수적 과예약을 사용한다. 비용을 되돌려 임의 재시도하거나 고객 유료권을 삭제해 일치시키지 않는다.

**입력·금액 범위:** 시험 요율은 토큰/초당 합성 정수 단위 1, 생성 상한 1201, 요청 상한2000, 일2402, 월3603 또는4804다. 실제 OpenAI 가격·통화·청구액·적정 운영 예산을 뜻하지 않는다. `measure`는 운영에서 사용할 수 없는 신뢰된 fixture 주입이며 FFmpeg/공식 count를 구현했다고 주장하지 않는다. 실제 완료 텍스트를 토큰 수나 invoice로 변환하지 않는다.

## PUBLIC 우회 차단과 한계

- `runGateway`는 PUBLIC live에서 DB 생성·listener 전에 거부한다.
- `openAccountVerificationRuntime`는 전달된 PUBLIC 설정을 읽고 비밀파일/DB/config 실행 전에 거부한다. 비용 authority를 운영 runtime에 주입하지 않았다. 이 runtime 변경은 거부 guard 2줄뿐이며 배포 파일·운영 env는 변경하지 않았다.
- `createGatewayServer`, `createAccountVerificationServer`, 구 `verificationGatewayServer.createGatewayServer`는 PUBLIC live 구성을 거부한다.
- ASR, Terra answer, Luna answer, Luna analysis의 직접 호출도 추가 key/승인 callback이 있어도 PUBLIC에서는 fetch 전에 거부한다. 일반 provider 구현에 재시도·추가 key fallback은 추가하지 않았다.
- 비용 후보는 `NODE_ENV=test`, mock upstream, admission·credit-packs·결과 저장소의 명시적 연결만 허용한다. 이를 통해 기존 authenticated Account 흐름을 건너뛴 generic fake upstream도 비용을 우회하지 못한다.
- **배포 보증 아님:** `VERORY_PRODUCT_MODE`가 PUBLIC인 경계와 잘못된 명시 mode는 차단하지만, mode가 없는 기존 beta 및 CLOSED_TEST는 기존 승인 경로를 유지한다. 기존 운영 Gateway의 env/key가 실제 이 코드·PUBLIC mode에 연결됐는지는 UNKNOWN이며 이번에 조회하지 않았다. 잘못 표기된 운영 deployment/프로세스의 모든 외부 통신을 OS에서 차단했다고 주장하지 않는다. PUBLIC로 배포할 때 이 명시적 차단을 제거하거나 CLOSED_TEST로 우회해서는 안 된다.
- 공개 에러에 예산·generation·revision·capacity를 추가하지 않았다. 비용 snapshot/resume API를 앱/웹에 공개하지 않았다. 기존 인증된 사용자 자신의 잔액 조회는 고객 권리 보호를 위해 유지하며, 서비스 전체 미사용권/예산을 공개하는 API는 없다.

## C. 시험 결과

최종 **14 suites / 253 PASS / 0 FAIL / 0 제외**. 아래는 최종 유효 suite만 합산한 결과다.

| suite (`tests/` 기준) | PASS | 핵심 |
| --- | ---: | --- |
| `accounts/accountCostAuthority.test.ts` | 18 | 일·월·요청/동시 상한, 두 HTTP facade의 동시10/100, replay, 정책/시계/파일 유실·부팅 HOLD, stale snapshot, owner fencing, 감사 rollback, 불완전 입력 |
| `accounts/creditPackGateway.test.ts` | 23 | 실제 인증 HTTP+SQLite, 비용·고객 선예약 후 fake upstream, cap/unknown/환불·ASR/retained 복구, 신규 PENDING·paid·maintenance·구 상품/fallback 거부 |
| `security/publicCostBoundary.test.ts` | 5 | 실제 executable/factory/직접 adapter 진입점의 PUBLIC·추가 key 우회 거부, fetch0 |
| `accounts/accountAdmission.test.ts` | 10 | 499→500/동시2·10·100, 기존 권리·HOLD·관리자/감사·링크 경계 |
| `server/maintenanceQuiescence.test.ts` | 49 | 기존 drain/lease·외부 writer NO_GO |
| `commerce/creditPacks.test.ts` | 31 | 기존 free3/5·15·30·환불/원장 |
| `commerce/creditPackRecovery.test.ts` | 35 | RTDN/verify 중복·미등록 retry·복구/삭제 tombstone |
| `accounts/accountDeletionInventories.test.ts` | 12 | 보존 증거·삭제 원장 |
| `accounts/accountAiSettlements.test.ts` | 28 | 미정산·결과·재시작 복구 |
| `server/creditPackVerificationServer.test.ts` | 4 | 실제 합성 Account 서버 RTDN·재기동 worker |
| `server/accountVerificationRuntime.test.ts` | 11 | 기존 runtime 구성/안전 거부 |
| `server/betaGateway.test.ts` | 17 | 기존 beta/mock·허가·시간제한 동작 보존 |
| `server/responsesDataMinimization.test.ts` | 3 | mock fetch에서 provider payload의 저장 금지 보존 |
| `security/secretBoundary.test.ts` | 7 | 비밀 경계·무허가 live 거부·오프라인 동작 |

재현 명령:

```text
node node_modules/jest/bin/jest.js --runInBand <위 suite 경로> --json --outputFile=<새 로컬 증거 JSON>
node node_modules/typescript/bin/tsc --noEmit --pretty false
npm run workspace:check
git diff --check
```

TypeScript/workspace/diff 모두 exit0. workspace는 canonical·1.1.9(88)·v82 계보를 확인했다. 전체 프로젝트/OS/실운영 부하 테스트는 아니다. 동시10/100은 같은 프로세스 writer를 공유하는 두 loopback HTTP facade이며 다중 호스트 분산 권한 검증이 아니다.

### 실행 이력 보존

- 최초 통합: **42 PASS / 1 FAIL**. Windows가 열린 합성 SQLite 파일 이동을 `EBUSY`로 거부했다. production 실패가 아니다. fixture를 close→기존 파일 보존 이동→원래 경로 부재에서 재기동으로 수정했고, 신규 DB도 HOLD이며 승인 없이는 dispatch0임을 검증했다. 비용 guard를 완화하지 않았다.
- 첫 수정 후: **44/44 PASS**.
- 기존 필수 회귀 묶음: **180/180 PASS**.
- 최종 비용/공개 경계 및 beta 회귀 묶음: **73/73 PASS**. 앞의 통합 44건을 다시 더하지 않는다.
- 기본 Jest 외부 fetch 차단과 합성 provider/Publisher/인증/키를 사용했다. 일부 기존 adapter 시험 로그의 `upstreamMode=live`는 mock fetch 또는 로컬 timeout fixture의 코드 분기이며 실제 유료 API 실행을 의미하지 않는다. 완전한 OS egress sandbox라고 주장하지 않는다.
- 공개 JSON에는 raw stack·개인 절대경로를 제외했고 원시 시험 JSON은 로컬에 보존한다. 실제 key/token/녹음/DB 내용을 수집하지 않았다. 변경 소스·시험의 private-key/API-token/개인 절대경로 패턴 검사0건, fixture 가짜 credential 확인.

## 남은 P0와 최소 후속 범위

**최우선 한 가지:** 실제 운영 입력 계수와 단일 writer의 복구 승인 근거를 확정해야 한다. 이번 시험의 `SYNTHETIC_ONLY` 측정/승인 callback을 운영값으로 바꾸거나 `NODE_ENV=test`로 배포하는 것은 허용되지 않는다.

후속 검토 범위는 신뢰 FFmpeg의 완전 디코딩·OS 격리, 공식 Terra 전체 입력/schema 계수·출력 상한·검증된 요율, 영속 writer/키 소유자1개와 매 기동 수동 대조 승인이다. 다음 사항도 종료되지 않았다.

1. snapshot 최신성의 독립 증명·운영 예산 미정산 재조정·알림/수동 재개·ledger 보존/삭제 정책. 새 빈 DB·복원 DB가 HOLD인 것과 최신 비용을 복구했다는 것은 다르다. 이번 후보에는 UNKNOWN을 운영자가 임의 해제하는 API가 없다.
2. 앱 checkout의 실제 pre-gate/거절·복구 UX, 운영 legacy 가입 승인 이관과 RBAC. 현재 앱이 새 checkout API를 호출한다고 주장하지 않는다.
3. 기존 Render Account/Gateway의 배포 SHA·명시 PUBLIC mode·key 분리·실 단일 process/worker 연결. 운영 배포는 이번에 하지 않았다.
4. 공급자 project/org cap의 앱 귀속·타 소비자·실 API/실 청구·가격 검증. 과거 조직 월 $15 enforced 관측은 그대로 보존하지만 새 확인은0회이며 500명 공급 보증이 아니다. Account 기록5/Firebase MAU6/5회권 grant1·유료잔액5회도 서로 다른 과거 집계다. 승인인원/고유 사람/Play 정산은 UNKNOWN.

위 후속 범위는 권고만 기록했으며 새 TASK를 발행하거나 착수하지 않았다. 실제 운영·키/DB·유료 AI/결제·Play·Render 변경은 별도 명시적 승인 전 금지다.

## 보호 참조와 저장공간

아래 참조는 읽기 전용으로 다시 대조했고 변경하지 않았다.

| 대상 | SHA |
| --- | --- |
| 앱88 | `0e632c59d775e072936044d5dce247ae74fb8cc2` |
| frozen runner | `b48b187cc959e177dea71d8363c3daacdee7bfad` |
| 서버 후보 | `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` |
| 별도08 후보 | `e040fe2240a8167e478e4b2b7ac23bcada154d6b` — worktree clean 보존 |

운영 DB/고객자료/비밀·키 조회·변경, 공급자 admin cap GET/WRITE, 실AI·실결제, Play·Render·Firebase 배포/설정 변경, Android 빌드·서명·기기 작업, 설치/다운로드 **모두0회**. signed AAB **0/1**, release graph **0/1**, TASK-026/028·Track B HOLD 유지.

저장공간 점검은 이번 변경 파일과 새 원시 시험 JSON의 metadata만 확인했다. 구 캐시/자료 전수 스캔·정리·원본 삭제0이다. 신규 합성 DB는 테스트 소유 임시 디렉터리에서만 생성했고 종료 hook이 정리했다. 소스·공식 보고서·검증 JSON·원시 시험 결과는 검토 증거로 보존한다. 구현 파일과 원시 JSON의 bytes/hash는 검증 JSON에 기록하며 같은 범위의 직전 측정이 없어 전체 디스크 증가/실제 확보량을 주장하지 않는다.

일반 push 및 원격 HEAD 대조 후 종료한다. Codex 상태 상한은 REVIEW다.
