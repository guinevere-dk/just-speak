# RELEASE-003 — AI 예산 및 읽기 전용 운영 후보

상태: **IMPLEMENTED / SYNTHETIC TESTED / REVIEW 요청 / PRODUCTION_NO_GO**. 2026-11-04 KST.
기준 서버 parent는 99264144dc11151c1d41b6f6f5123fc3cea3e2a6이며 승인된 격리 branch release/account-p0-completion-20261104에서 수정했다. 최종 commit·원격 SHA는 통합 보고서가 확정한다. 본 담당자는 commit/push하지 않았다.

## 구현과 실제 연결

신규 accountAiBudget.ts는 ai-budget.sqlite v1에 별도 예산 원장을 둔다. 기존 구매 v2·AI 결과 v3 및 24시간/7일 정산 정책은 변경하지 않았다.

accountVerificationRuntime → accountVerificationServer → accountGatewayComposition → accountAiRoutes → gatewayServer → 실제 serverOpenAiAdapters의 fetch 직전 callback에 연결했다. live runtime의 VERORY_ACCOUNT_AI_BUDGET_JSON이 없거나 불완전하면 credential/DB/provider 초기화 전에 실패한다. runtime을 우회해 live gateway를 직접 구성해도 budget이 없으면 실제 admission에서 거절한다. 기존 명시적 mock 시험은 budget이 없을 수 있으나 운영 adapter는 mock으로 대체하지 않는다.

필수 configuration은 approvalId, ownerAlias, currency, validFromMs, validUntilMs, perRequestCapMicros, dailyCapMicros와 두 operation의 정확한 모델·최대 입력 bytes·출력 tokens·estimateMicros·upperBoundMicros다. 모델은 기존 제품의 gpt-transcribe/gpt-5.6-terra에 고정하며 임의 override를 거절한다. LLM은 실제 전체 provider JSON payload bytes 및 max_output_tokens 1200을 callback에서 전달한다. ASR은 실제 audioBuffer bytes를 전달한다. 코드에 운영 단가나 임의 달러 상한은 없다. 합성 fixture의 XTS 값은 테스트 전용이다.

SQLite IMMEDIATE transaction은 계정+job+operation의 해시별 예약과 전 계정 공통 UTC 일별 총량을 원자적으로 기록한다. 과금 추정치 대신 승인된 보수적 upperBound를 예약한다. 중복 요청은 재전송 허용을 반환하지 않으며, 금액 덧셈은 안전 정수 범위의 차감 비교 후에만 실행한다. config 수정은 기존 당일 사용분을 초기화하지 못하고 통화 변경은 거절한다. 성공한 예약의 마지막 시각을 영속 보존해 뒤로 간 서버 시계·만료 승인·잘못된 시계를 차단한다.

전송 가능성이 생긴 예산 예약은 반환하지 않는다. provider 실패·timeout·중단·계정 전환·삭제·환불·24시간/7일 사용자 allowance 정산으로 실제 지출 가능 비용을 다시 사용할 수 없다. result claim과 예산 DB가 분리되어 있으므로 crash 직전의 보수적 과예약은 가능하다. 그 과예약은 안전 여유 감소이며 추가 provider 호출/중복 사용자 차감으로 보상하지 않는다.

provider telemetry의 숫자만 별도 usage_json에 저장한다. 추정값·reserved liability·실제 관찰 usage는 구분하고, usage를 실제 결제금액/invoice로 표기하지 않는다. client costTrace나 client 음성 duration을 provider usage로 사용하지 않는다. usage replay는 멱등이며 충돌·잘못된 값·출력 한도 위반은 review로 고정하고 이후 신규 dispatch를 차단한다. independent review에서 malformed 숫자가 null로 정규화되어 review 증거를 잃던 경로를 발견해 BetaUpstreamTelemetry가 정규화 전에 invalid flag를 보존하도록 보완했다. usage 저장이 실패하면 예산 예약은 남고 unknown으로 운영 검토 대상이 된다.

## 운영 조회와 알림 경계

accountAiOperations.ts는 별도 내부 read-only capability다. HTTP route·원장 강제 정산·환불/지급·삭제 실행 명령을 만들지 않았다. 호출자가 승인된 operator와 root를 외부에서 검증해야 한다. encrypted 결과 store 생성자, key read, migration, TTL purge, settlement를 호출하지 않고 readonly/fileMustExist/query_only SQLite로 읽는다.

각 조회는 limit 1..100, rowid cursor를 사용한다. settlement의 원시 account/job ID는 SHA256 참조로 변환하고, budget에도 원시 ID/음성/본문을 저장하지 않는다. 출력 숫자는 안전 정수로 제한하고 상태·사유는 allowlist다. 알림 proposal은 budget/settlement 각각 최대 100건에서 최대 200개를 반환하고 두 cursor를 독립 제공한다. 명시적 owner alias를 붙이며 delivery는 항상 not_sent다. 이메일·push·webhook 자동 송신 또는 operator 계정 생성은 없다.

readonly는 DB row 변경이 없다는 의미다. 기존 WAL DB를 읽는 SQLite는 WAL/SHM sidecar를 생성할 수 있으므로 파일시스템 zero-write로 주장하지 않는다. 반환 page 수의 상한과 전체 SQL scan/대규모 지연 SLO는 다르다. constructor integrity_check와 review 검색의 대규모 비용은 이번 합성 시험으로 보장하지 않는다.

## 검증

공통 명령 형태:

    node <WORKSPACE>/coordination/reports/RELEASE-003-VALIDATE.cjs <SERVER_CANDIDATE> <WORKSPACE>/node_modules test <아래 test paths>

기존 설치 Node/TypeScript/Jest/better-sqlite3만 사용했다. RELEASE-003 harness는 RELEASE-002 validator에 환경변수 scrub, .env read 거절, non-loopback fetch/net/TLS/DNS/UDP 차단, child-process 제한을 보강한다. 이는 테스트 프로세스 내부 guard이며 OS firewall/운영 네트워크 격리 검증으로 주장하지 않는다. HTTP는 loopback, SQLite/identity/provider/구매 데이터는 합성이다.

최종 통합 전 focused 실행은 exit 0, 7 suites / 119 PASS / 0 FAIL / 0 skip이었다.

| suite | PASS |
| --- | ---: |
| tests/accounts/accountAiGateway.test.ts | 22 |
| tests/accounts/accountAiSettlementGateway.test.ts | 15 |
| tests/accounts/accountAiSettlements.test.ts | 28 |
| tests/server/accountVerificationRuntime.test.ts | 11 |
| tests/server/betaUpstreamTelemetry.test.ts | 14 |
| tests/accounts/accountAiBudget.test.ts | 20 |
| tests/accounts/accountAiBudgetGateway.test.ts | 9 |

그 뒤 independent telemetry 보완과 실제 telemetry→budget 검사를 추가하고 변경 관련 3 suites를 다시 실행했다. exit 0, **44 PASS / 0 FAIL / 0 skip**: budget 21, budgetGateway 9, betaUpstreamTelemetry 14. 이 실행은 위 119건과 합산하지 않는다. 현재 신규 검사는 **2 suites / 30 tests**이며 기존 focused regression 고유 90건은 앞 실행에서 확인했다. 최종 source 전체 통합검사는 root 보고서를 따른다. 마지막 이후 테스트 파일의 사용하지 않는 import만 제거했고 동작 코드는 바꾸지 않았다.

처음 신규 실행은 26건 중 25 PASS/1 FAIL이었다. model override 테스트가 adapter의 의도된 public error sanitization 대신 내부 Error 문자열을 기대한 assertion 문제였다. 다음 실행은 29건 중 28 PASS/1 FAIL이며 새 paid-refund fixture의 receipt ID 형식이 잘못되어 setup에서 거절됐다. 각각 public GatewayError assertion/정상 합성 receipt 형식으로 고친 뒤 위 7-suite 실행에서 통과했다. 실패 실행을 최종 PASS로 합산하지 않는다.

검증 내용은 실제 HTTP 동시 요청·당일 전 계정 공통 상한, 재시도·재열기, 계정 교체, ASR+final 개별 예산/사용자 1회 차감, 잘못된 출력, provider timeout, 24시간 allowance release, 구매 환불·반복 정산, 시계 역행/UTC 자정, 안전 정수 overflow, currency/config 변경, missing live budget, 실제 adapter의 envelope/전송 전 거절, 숫자 usage 분리·중복·충돌·malformed review, bounded read-only pages·no-send alerts다. 두 SQLite 연결과 DB 재열기는 검증했으나 독립 OS process 동시 실행/실제 crash kill/전원 차단 증거는 아니다.

중간 전체 TypeScript 실행은 AI 진단 0이었고 동시 작성 중 Orders 파일의 TS2339 1건으로 exit 1이었다. 해당 owner에게 전달했으며 이 중간 결과를 최종 TypeScript PASS로 기록하지 않는다. 최종 통합 typecheck는 root가 기록한다. git diff --check는 exit 0이며 LF/CRLF 안내만 있었다. 신규/수정 12개 담당 파일의 SHA256·bytes는 RELEASE-003-AI.json에 기록한다. 이것은 검사 당시 worktree bytes이며 최종 commit identity는 아니다.

## 독립 검토와 남은 운영 P0

독립 삭제 담당자는 실제 runtime→fetch 경로, 원자 예산 예약, 계정간 총량, replay, 모델 고정, 구 beta 경로 차단을 검토했고 critical cap bypass를 발견하지 않았다. malformed telemetry 관측 공백은 위와 같이 보완했고 같은 독립 검토자가 후속 diff/test를 확인하여 추가 finding 없음을 전달했다. 별도로 본 담당자는 Orders 모듈/store/tests와 [Google 공식 orders.get](https://developers.google.com/android-publisher/api-ref/rest/v3/orders/get) 및 [Order/refund 구조](https://developers.google.com/android-publisher/api-ref/rest/v3/orders)를 검토했다. 구매 권리 지급과 분리, BigInt 금액, synthetic-only/get-only, timeout/retry/용량, 민감정보 제한에 critical 문제는 발견하지 않았다. 실패한 refresh가 과거 snapshot을 대체하는 current-observation-only 성격은 Orders owner가 의도된 합성 동작임을 확인했고 운영 retention/durable queue gap과 함께 보고서에 명시하기로 했다. Orders 소스는 수정하지 않았다.

**BLOCKED — 실제 provider 금융 상한의 입증/승인.** 구현한 hard cap은 운영자가 승인한 전체 envelope의 보수적 liability 단위에 대한 cap이다. 실제 provider 청구액의 절대 상한을 ASR bytes만으로 입증하지 않는다. 운영자는 모델·사용 가능성·가격·currency·모든 input/output/reasoning/audio token class·ASR 인코딩별 최장 실제 duration과 청구 상한을 검증하고 approval/유효기간/담당자를 명시해야 한다. 실제 길이를 검증하지 않는 client duration은 그 증거가 아니다. 근거가 없으면 configuration을 활성화해서는 안 된다.

**BLOCKED — 전체 scope/복구/운영 전달.** 공통 cap scope는 동일 ai-budget.sqlite를 사용하는 account service의 모든 계정이다. 별도 구 beta service나 동일 API key의 다른 서비스/직접 호출까지 provider-wide로 제한하지 않는다. 복수 service/process의 동일 DB 소유·fence·clock 및 독립 generation 백업에 새 원장/사용분 watermark를 포함해야 한다. 오래된 DB snapshot 교체나 원장 유실을 이 코드만으로 방어한다고 주장하지 않는다. 사용량 review 해제나 실제 operator 전달/응답 절차·실제 운영 알림·독립 resource는 미구현/미활성이다. 삭제 후 opaque budget 메타데이터의 legal retention도 owner 검토가 필요하다.

본 작업은 기존 기록·node_modules·캐시·DB·녹음을 삭제하지 않았다. 시험이 만든 synthetic tmp만 경로 guard 후 정리했다. 12 담당 파일 bytes는 JSON에 있으며 직전 동일 범위 측정이 없어 증가량 비교 불가다. 배포, CI, build, download, 실제 키/DB, 실제 AI/Play/Orders 호출, 자동 알림, 앱 변경은 0회다.

**PRODUCTION_NO_GO / NO_PAID_AI / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_SIGNING / NO_CI / NO_APP_CHANGE.**
