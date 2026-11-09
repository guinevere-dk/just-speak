# RELEASE-004-PUBLIC-CAPACITY-12 / REVIEW

2026-11-09 KST. **BLOCKED — 제품 통합 미완료. PRODUCTION_NO_GO / AAB_READY=false.**

최신 지시서를 읽고 코드 기준의 보호 계약을 비교했다. 협업 브랜치와 08 후보의 안전한 결합을 이번 작업에서 입증하지 못해 제품 코드 변경 전에 중단했다. 이 결과는 가입 승인·대기열·관리자 API 구현 완료를 충족하지 않는다. 소스 차이가 기술적으로 해결 불가능하다는 판정도 아니다.

## 적용한 중단 조건

지시서의 추가 안전 불변 조건은 “서버 코드 기반이 별도 08 후보 SHA에만 존재하고 현재 브랜치와 안전하게 결합할 수 없으면 무단 merge/cherry-pick으로 대체하지 말고 보고한다”라고 정한다. 동기화한 협업 기준은 `9baf05b60ee5f35400ea899d4862aae4c0792ddb`, 별도 제품 후보는 `e040fe2240a8167e478e4b2b7ac23bcada154d6b`다. 공통 조상은 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`이며 서버 39개 파일이 다르다. 차이의 개수만으로 중단하지 않고 아래 실제 계약 차이를 확인했다.

| 경계 | 협업 기준과 08 후보의 차이 | 필요한 통합 검증 |
| --- | --- | --- |
| 삭제된 구매 복구 | 협업 `creditPackLedger.discoverPurchase`는 `purchaseBlocked` 확인을 transaction 안에서 수행한다. 08 후보의 같은 메서드는 이 검사 없이 recovery inbox에 INSERT한다. | 이미 삭제·회수된 구매가 재로그인·RTDN/restore 중 다시 수집되지 않는지 보존 검증 |
| 유료 삭제 원장 증거 | 협업 ledger의 `deletionInventory`·`eraseRetainedAccount`와 account store의 source digest가 08 후보의 해당 클래스에 없다. 08에는 별도 paid deletion journal/safety 설계가 있어 두 계약의 대응을 확정해야 한다. | 원장별 증거 범위·미사용 잔액·환불 부채·보류 작업·삭제 단계의 대응 및 오래된 복원 처리 |
| 유지보수 writer | 협업 server에는 `LocalMaintenanceQuiescence`와 `withMaintenanceWriter` 연결이 있다. 08 후보 server에는 해당 연결이 없고 별도 recovery generation/witness가 있다. | 새 admission transaction과 기존 timer·RTDN·잔액 writer가 같은 HOLD/복구 경계를 따르는지 검증 |
| PUBLIC 비용/상품 | PUBLIC 비용 구현은 별도 08 후보에 있다. `publicCostConfig`는 `VERORY_BILLING_MODEL=credit-packs`를 `PUBLIC_PRODUCT_CONFLICT`로 거부한다. `createAccountVerificationServer`도 PUBLIC에서 creditPacks dependency를 거부한다. | 비구독 5/15/30 정책을 허용하면서 비용 권한·새 가입 HOLD·테스트 구매 거부를 유지하는 분기 |

기존 지시서가 횟수권 분기 수정은 허용하므로 이 설정 충돌 하나만으로 전체 구현이 불가능하다고 판단하지 않았다. 우선 확정해야 할 항목은 서로 다른 유료 삭제·복구·writer 계약을 보존하는 구현 기준이다. 08 파일을 현재 소스에 덮어쓰거나 현재 삭제 계약을 생략한 후보를 완성품으로 제출하지 않았다.

## 실제 검증

소스 계약 확인 코드 커밋은 **`634ebbfe72bc57fe481a738aa953d06f6fc2528a`**다. 제품 코드 구현 커밋은 없다. [재현 코드](RELEASE-004-PUBLIC-CAPACITY-12-CONTRACT-CHECK.cjs).

```powershell
node --check coordination/reports/RELEASE-004-PUBLIC-CAPACITY-12-CONTRACT-CHECK.cjs
node coordination/reports/RELEASE-004-PUBLIC-CAPACITY-12-CONTRACT-CHECK.cjs
npm run workspace:check
```

- 구문 검사 PASS, 소스 계약 assertion **8/8 PASS**. 2건은 고정 SHA의 실제 `publicCostConfig`를 transpile해 실행했다. 예산 파서는 합성 의존성으로 바꿔 billing mode 조건만 분리했고, credit-packs의 오류와 subscription/sales-off 대조군의 반환을 확인했다. 실제 PUBLIC 예산 통과 시험은 아니다.
- 나머지 6건은 두 고정 SHA의 구매 복구 guard·원장 증거 메서드·maintenance 연결 유무를 확인했다. 전체 동작 동등성·회귀 안전성을 입증하지 않는다.
- workspace 검사 PASS, 앱 1.1.9(88), v82 계보 확인. 제품 TypeScript 전체 검사와 제품 API/SQLite 동시성 테스트는 미실행이다.
- 최초 fetch는 sandbox의 `.git/FETCH_HEAD` 쓰기 제한으로 실패했다. 승인된 실행으로 fetch한 뒤 깨끗한 트리에서 3개 원격 커밋을 ff-only로 반영했다. 코드 후보 worktree는 e040fe2에서 깨끗한 상태였다.

## 인수 기준의 현재 상태

| 요구 | 상태 |
| --- | --- |
| 단일 영속 승인·pending·동시 2/10/100 요청·동일 UID 재진입 | NOT_IMPLEMENTED / NOT_RUN |
| 제품 관리자 GET/PATCH, 최근 인증·RBAC·감사 원자성·500↔501 | NOT_IMPLEMENTED / NOT_RUN |
| checkout 사전 승인과 결제 후 RTDN/기존 구매 복구 race | NOT_IMPLEMENTED / NOT_RUN |
| 신규 무료 지급·AI reserve gate·stale snapshot HOLD | NOT_IMPLEMENTED / NOT_RUN |
| PUBLIC 횟수권 분기와 Gateway 독립 과금 차단 통합 | BLOCKED / 기존 08 보호 코드 보존 |
| 공개 body/header/번들 내부 수치 비노출 | 제품 변경 없음, 새 제품 인수 시험 NOT_RUN |
| 공급자 실제 Admin REST 및 한도 WRITE·원복 | 기존 NOT_TESTED 유지 |

11에서 관측한 Account 기록 5개, Firebase 월 활성 6, 5회권 지급 1건과 미사용 유료 5회는 서로 다른 집계다. 승인 좌석·고유 사람·Play 정산은 UNKNOWN이며 이를 마이그레이션 초기값으로 사용하지 않았다. 이번 운영 DB 재조회는 0회다. 월 무료 3회와 기간 없는 5/15/30회권 정책, 비활성 monthly-33 기록을 유지한다.

## 재개를 위한 가장 작은 결정

**현재 협업 기준을 원본으로 삼는 별도 통합 후보에서, 08 PUBLIC 비용 경계를 선택적으로 이식하고 기존 삭제·복구·maintenance 계약을 함께 보존하는 범위를 먼저 확정하는 방안**을 권고한다. 전체 병합 대신 위 네 경계의 대응표와 회귀 검증을 먼저 완료한 뒤 그 후보에 이번 admission을 연결한다. ChatGPT의 REWORK 지시에는 기준 SHA와 이 계약 조정 범위를 명시하면 된다. 새 TASK를 발행하지 않았다.

## 보존과 저장공간

이번 생성물은 공식 보고서와 재현용 소스 검사 파일뿐이며 C등급 검토 증거로 보존한다. 신규 DB·빌드 캐시·패키지 설치·전체 복사본·백업을 만들지 않았다. 기존 원본/캐시의 전체 재귀 스캔은 수행하지 않았고 같은 범위의 직전 저장량 측정이 없어 증감 비교는 불가다. 파일 삭제 0건이며 새 보고서 파일의 논리 크기는 Git 제출 전 metadata로 확인한다.

모델은 GPT-6 Astra이며 추론 등급의 별도 확인값은 없다. 운영 DB/키/개인자료 조회·변경, 외부 서비스 호출·한도 변경, 유료 AI·실결제·Play/Render 배포·Android 빌드·서명·기기 작업은 모두 0회다. signed AAB 0/1, release graph 0/1, TASK-026/028 및 Track B HOLD를 유지한다. 결과를 REVIEW로 제출하고 원격 SHA 대조 후 종료한다.

---

## 2026-11-09 REWORK 결과 — 비운영 admission 구현 / REVIEW

위 최초 BLOCKED 기록과 `634ebbfe72bc57fe481a738aa953d06f6fc2528a`의 증거는 보존한다. 이번 재작업은 최신 지시서가 허용한 **협업 소스의 admission 독립 구현**이다. 08 전체 통합을 선행조건으로 삼지 않았고 해당 후보를 병합하지 않았다. **후보 구현·합성 검증 완료 / REVIEW**, 운영 활성화는 **NO_GO**다. Codex의 최종 PASS 판정은 아니다.

- ff-only로 동기화한 기준: `eaeb17861ef7aa94df2662e747b56918589b3c4e`.
- 구현·테스트 커밋: **`02c2a12517c3306aba729cc696dc8c638556ee40`**, `codex/isolated-learning-transfer`.
- 권장 모델은 GPT-6 Astra / High. 이 세션에서 모델 설정을 변경하지 않았으며 실제 추론 등급의 독립 확인값은 없다.
- [분할 시험·파일 SHA·보호 참조 검증 JSON](RELEASE-004-PUBLIC-CAPACITY-12-REWORK-VALIDATION.json).

### 적용한 변경 계획과 실제 경계

기존 인증과 maintenance HTTP writer 안에서 계정 권한을 검증한 뒤, 별도 admission SQLite의 단일 transaction으로 승인한다. 신규 무료 지급·AI reserve·checkout 앞에 관문을 두고, 이미 확정된 구매·진행 중 예약·저장 결과의 복구는 별도로 보존했다. 삭제 원장과 `purchaseBlocked`는 기존 구현을 사용한다.

| 변경 파일 | 실제 변경 |
| --- | --- |
| `src/server/accounts/accountAdmission.ts` | 승인 policy/member/audit 저장. 내부 초기 정원 500, `BEGIN IMMEDIATE` count+approve, account hash UNIQUE, 정책 revision·changeId·generation·감사기록 원자성. 부팅마다 HOLD 및 이전 writer fencing. 경로·링크/하드링크·SQLite 보조 파일 검사 |
| `src/server/accounts/accountAdmissionRoutes.ts` | 인증된 상태 GET, checkout-intent POST, 내부 정책 GET/PATCH. 최근 5분 인증·운영자 역할·재검증·2KiB body·timeout. 공개 응답에 정원/인원/순번 없음 |
| `accountSessionService.ts` | 검증한 Firebase identity의 auth time을 authority에 읽기 전용으로 제공. PATCH 재검증 후에도 최근 인증/역할 재확인 |
| `accountGatewayComposition.ts`, `accountVerificationServer.ts`, `src/server/gatewayServer.ts` | 명시적인 비운영 연결만 허용. 기존 install/account 인증·rate/concurrency·maintenance 경계 유지. 실제 runtime/env 활성화 경로 추가 없음 |
| `src/server/billing/accountBillingRoutes.ts` | 신규 free·catalog/checkout gate. 이미 등록된 계정의 잔액·영수증 조회와 유효한 구매 verify는 정원 부족으로 거부하지 않음 |
| `creditPackLedger.ts`, `creditPackService.ts` | 서버 원장의 남은 유료권 확인 메서드, admission ON일 때 검증된 PURCHASED 확인 후 enrollment. PENDING/잘못된 구매가 무료 3회를 미리 지급하지 않음. 기존 구매/환불/삭제 guard 유지 |
| `accountAiRoutes.ts` | 신규 작업은 승인 후 enroll/reserve. 서버 원장에 이미 reserved/committed인 작업은 기존 결과·예약을 복구하며 새 좌석을 생성하지 않음. purchaseBlocked·멱등·정산 규칙 유지 |
| `tests/accounts/accountAdmission.test.ts`, `tests/accounts/creditPackGateway.test.ts` | 실제 SQLite·HTTP 기반 동시성/관리자/권리/복구/비공개 응답 및 부정 테스트 |

기능은 **기본 OFF**다. `NODE_ENV=test`의 명시적 의존성 주입만 허용하고 live AI 연결은 거부한다. `accountVerificationRuntime.ts`, 앱 화면, 판매 상품, 배포 설정은 변경하지 않았다. 따라서 기존 앱이 새 pending 상태/checkout API를 이미 사용한다고 주장하지 않는다.

### 정책·권리·복구 판정

- 서버가 신뢰한 기존 유료권 또는 검증된 이관 권리는 정원이 찼거나 HOLD여도 보존한다. 동일 계정 재요청은 seat를 추가하지 않는다. 기존 권리 수가 정원보다 많으면 퇴출하지 않고 신규 승인을 막는다. UNKNOWN 레거시 권리를 임의 승인자로 이관하지 않는다.
- public 상태는 `SERVICE_APPROVED` 또는 `PENDING`이다. 대기는 “현재 신규 이용 등록을 순차적으로 진행하고 있습니다.”만 제공한다. 내부 count·revision·generation은 관리자 인증 경로에만 있다. 공개 body/header 부정 테스트와 server-only import 범위를 확인했으며 앱 번들 빌드는 하지 않았다. **FIFO 순번 보장·알림·앱 화면은 구현하지 않았다.**
- `GET/PATCH /internal/operations/admission-policy`는 적절한 계정 역할과 최근 인증이 필요하다. PATCH는 정확한 필드, `expectedRevision`, `changeId`, generation 및 서버측 승인 검증 callback을 요구한다. 부족한 승인 증거는 403, stale revision/상이한 재전송/승인자 수 미만 축소는 409다. 감사 INSERT 실패 시 정책 변경도 rollback한다.
- `approveChange`, 관리자 역할, 레거시 권리 resolver는 합성 환경의 신뢰된 주입 계약이다. 운영의 예산·예비금·복구 승인서/역할 관리와 연결하지 않았다. client의 approvalId 문자열만으로 운영 증원에 성공하는 구현이 아니다. **운영 연결은 HOLD**다.
- 정원 부족이어도 검증된 5/15/30회권 지급·조회·복구는 보존했다. 미등록 계정에 RTDN이 먼저 오면 기존 `PURCHASE_ACCOUNT_NOT_ENROLLED`와 암호화된 재시도 기록을 유지한다. 인증된 구매 verify로 등록/복구된 뒤 worker 재시도가 완료되며 중복 grant가 없다. 앱이 계속 닫혀 있는 미등록 계정까지 무조건 자동 복구되는 것은 아니다. 기존 owner 증명을 우회하거나 가짜 principal을 만들지 않았다.
- 기존 AI 예약·완료 결과는 신규 가입과 구분한다. retained 결과 재조회와 미완료 예약 상태 조회는 추가 호출/차감 없이 가능하다. 이미 저장된 ASR 예약의 후속 합성 generation도 완료되지만 새 job은 차단된다. 이는 기존 원장 evidence에 한정되며 임의 job ID가 권한을 부여하지 않는다.
- 모든 writer 재기동은 신규 승인·판매 HOLD다. 이전 generation의 writer/승인서는 거부한다. 오래된 합성 snapshot에서도 자동 재개하지 않는다. **snapshot 최신성을 독립적으로 증명하는 기능은 아니다.** 운영 재개에는 보존 증거와 운영자 검토를 연결해야 한다.
- 두 loopback HTTP facade가 **한 프로세스의 같은 SQLite writer**를 공유하는 시험이다. 독립 Gateway DB 각각의 정원, 다중 호스트 RPC, 두 DB 사이 atomic transaction, 운영 부하 검증을 입증하지 않았다. 여러 파일로 승인 권한을 복제하는 배포는 지원하지 않는다.
- 새 HTTP 경로는 기존 maintenance lease 안에서 실행된다. drain 중 상태 승인·PATCH가 mutation 전에 거부되는 것을 검증했다. 운영 외부 writer 전체가 quiesced됐다는 증명은 아니며 기존 `NO_GO_EXTERNAL_WRITERS`를 유지한다.

### 검증 결과

최종 유효한 각 suite의 결과만 선택하면 **8개 파일 / 184개 테스트 통과, 실패 0, 제외 0**이다. 여러 번 실행한 동일 테스트를 더하지 않았다. 새 admission 관련 두 파일은 25개(기존 회귀 포함)다.

| 테스트 파일 | 최종 통과 수 | 확인한 경계 |
| --- | ---: | --- |
| `tests/accounts/accountAdmission.test.ts` | 10 | 499명→2/10/100 동시 요청, 공유 writer, UID 멱등, 기존 권리 초과, 재시작 fencing/HOLD, stale snapshot, 정책/감사 rollback, 링크 거부, 정책 유실 fail-closed |
| `tests/accounts/creditPackGateway.test.ts` | 15 | 실제 인증 HTTP pending/free/AI/checkout, 5/15/30 복구, 최근 admin/RBAC·500→501→500·409/403, 기존 AI 복구, RTDN/환불, OFF/live 거부, maintenance |
| `tests/server/creditPackVerificationServer.test.ts` | 4 | 기존 Account 서버의 RTDN 인증/반복 지급/중단 후 worker 복구 |
| `tests/server/maintenanceQuiescence.test.ts` | 49 | 기존 writer drain·lease·복구 범위 |
| `tests/commerce/creditPacks.test.ts` | 31 | 횟수권/환불·과거권리·미완료 잔액 규칙 |
| `tests/commerce/creditPackRecovery.test.ts` | 35 | RTDN/verify 동시 복구, 재시작·중복·환불 tombstone·이관 |
| `tests/accounts/accountDeletionInventories.test.ts` | 12 | 기존 삭제 원장·보존 증거 경계 |
| `tests/accounts/accountAiSettlements.test.ts` | 28 | AI 영속 정산·불확실 호출·복구 |

재현은 `node node_modules/jest/bin/jest.js --runInBand <위 테스트 파일>`로 실행한다. 합성 SQLite/인증/Publisher/AI와 loopback만 사용하며 기본 Jest 외부 fetch 차단을 유지했다. 완전한 OS 네트워크 차단을 주장하지 않는다.

- `node node_modules/typescript/bin/tsc --noEmit --pretty false`: 최종 exit 0.
- `npm run workspace:check`: exit 0, canonical 경로·앱 1.1.9(88)·v82 계보 확인.
- `git diff --check`: exit 0. 구현 파일 private-key/API-token/개인 절대경로 패턴 검사 0건. 테스트의 가짜 token·고정 key buffer는 합성 입력으로 검토했다.
- 최초 sandbox 시험은 localhost `EACCES`로 실패했다. 승인된 로컬 HTTP 실행에서 통과했다. 이후 7-suite 묶음은 176 PASS/1 FAIL이었으며, 새 RTDN 테스트가 “등록 전 첫 RTDN도 즉시 성공”을 잘못 요구한 것이 원인이었다. 보호 코드를 완화하지 않고 재시도 보존·인증 복구 계약을 검증하도록 테스트를 수정했다.
- 후속 2-suite 묶음은 한 suite PASS 표시 후 **진단/요약 JSON 없이 exit 1**로 종료됐다. 정확한 원인은 UNKNOWN이며 PASS 집계에서 제외했다. 두 suite를 따로 실행해 각각 exit 0 및 JSON을 확보했다. 오류·실패 이력을 성공 기록으로 덮어쓰지 않았다.
- 원시 JSON은 로컬 artifacts에 보존한다. 공개 검증 JSON에는 절대경로/stack을 제외한 명령 범위·시험명·결과·원본 해시와 크기를 기록했다. 전체 프로젝트 테스트 또는 운영 환경 시험 완료를 주장하지 않는다.

### 11 집계 대조와 남은 P0

Account 기록 **5**, Firebase MAU **6**, 5회권 지급 **1건/미사용 5회**는 이전 조사에서 관측한 서로 다른 집계다. 승인 사용자/고유 사람/Play 정산은 여전히 **UNKNOWN**이다. 이번 작업에서 운영 DB를 다시 읽거나 migration하지 않았다. 월 무료 3회와 비구독 5/15/30회권, 비활성 monthly-33 이력은 유지한다.

1. **최우선: 운영 단일 admission authority의 안전한 연결·권리 이관 증거 확정.** 실제 legacy 승인자, 관리자 RBAC/재인증/승인 증거, 영속 DB·복구/보존 정책을 연결한 뒤 별도 승인받아야 한다. hash는 가명 식별자이며 익명정보로 단정하지 않는다. 새 ledger의 운영 삭제/보존 정책과 snapshot 최신성 독립 증거는 아직 없다.
2. 기존 08 PUBLIC 비용 후보와의 통합, 단일 AI 비용 권한, Gateway 독립 과금 경로의 완전한 차단은 이번 범위 밖이며 **미검증 P0**다. 별도 후보의 PUBLIC credit-packs 충돌을 풀거나 판매/AI를 활성화하지 않았다. 공급자 cap API GET/WRITE도 미검증이다.
3. 실제 앱 checkout 연결·legacy 배포와의 race, 운영 다중 프로세스/호스트 연결, 실제 500명 부하와 비용/알림/복구 시험은 미완료다. 새 endpoint 존재만으로 Play checkout을 전역 봉쇄했다고 주장하지 않는다.

지금은 후보 admission 검토를 요청하는 **REVIEW**이며 운영 증원·공개 출시는 **PRODUCTION_NO_GO / AAB_READY=false**다. 다음 작업은 자동 발행하거나 실행하지 않는다.

### 보호·저장공간·실행 횟수

동결 앱 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 후보 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`의 Git 참조를 다시 대조했고 변경하지 않았다. 08 worktree `e040fe2240a8167e478e4b2b7ac23bcada154d6b`도 보존했다.

운영 DB/키/사용자 자료 조회·변경, 공급자 한도 변경, 유료 AI·실결제·Play/Render 배포·Android 빌드·기기 조작·설치/다운로드는 **0회**다. signed AAB **0/1**, release graph **0/1**, TASK-026/028·Track B HOLD 유지.

이번에는 새 합성 임시 DB를 사용했다. 테스트가 생성·종료한 전용 임시 디렉터리만 해당 harness가 정리했으며 기존 DB/캐시/실패 증거/사용자 파일을 삭제하지 않았다. 이 정리는 저장공간 정기 정리 실행이 아니며 확보량을 주장하지 않는다. 신규 코드/검증 JSON의 논리 bytes는 제출 증거에 기록했고 대규모 전체 스캔·해시는 수행하지 않았다. 원시 시험 결과·공식 보고서는 보존한다.
