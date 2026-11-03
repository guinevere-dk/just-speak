# RELEASE-003 운영자 실행 조건 — 실행 승인 아님

상태: **PRODUCTION_NO_GO / 11월 6일 서명·실기기 QA 진입 NO_GO**. 아래는 RELEASE-003 서버 격리 후보를 검토하기 위한 계약이다. 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 선행 서버 `99264144dc11151c1d41b6f6f5123fc3cea3e2a6` 및 LIVE는 보존한다. 실제 데이터·키·Play/Orders·유료 AI·서명·빌드·배포·게시를 실행하지 않았다. TASK-026/028 HOLD.

## 코드와 실제 운영 증거의 경계

| 영역 | 제출 코드 | 아직 필요한 실행 조건 |
|---|---|---|
| DB 복구 | 승인 scope·schema/application_id/version·키 세대·전체 논리/파일 해시, 독립 최신 head/구매·환불·삭제 watermark, 유효기간과 재검사, SQLite backup API 합성 adapter, compatible hold dry-run | 모든 writer와 RTDN·AI provider 작업을 포함한 실제 fence/drain adapter, 독립 암호화 저장소·키 복구·서명된 최신 head 검증, 전체 인벤토리 및 복원 검토자. 실제 restore/traffic 전환 코드는 활성화하지 않음 |
| 유료 삭제 | exact case/주체/권리·환불·구독·AI/보존·외부 provider·fence·backup/watermark 일괄 no-op 검사, 단계 journal과 합성 멱등 재개, writer permit 계약 | 건별 owner 승인, 독립 retention/삭제 watermark 자원과 실제 증거 adapter, 모든 지급·RTDN·AI·인증 writer에 fence 연결, provider 완료 검증. 현재 실제 유료 삭제 executor 차단 유지 |
| AI 비용/알림 | 실제 account provider 호출 전 전역 일일·요청별 보수적 승인 상한 예약, 모델/입력량/출력 제한, durable journal, 제한된 읽기 조회와 미발송 알림 제안 | 검증된 요금·음성 코덱/최대 길이·토큰 등 전체 비용 경계와 정책 승인, 담당자·조회 권한·경보 전달 절차, 새 ai-budget.sqlite를 포함한 독립 복구. 실제 청구액 상한 실증 아님 |
| 주문 후행 대사 | Orders GET 모양의 합성 read-only port, 상태/토큰/상품 연결, 정확한 Money 계산, 할인·세금·환불 검토 상태, 제한된 시도·행 수 | 보호된 verified receipt 연결, 실제 최소 권한 GET adapter와 응답 크기 제한, durable 큐/재시작 및 승인된 후행 관찰 주기. 현재 memory store는 운영 영속성 증거가 아님 |

미구현 외부 adapter를 bool이나 합성 receipt로 대체해 운영 GO를 내릴 수 없다. `synthetic-only`, `productionExecution:false`, `productionApproval:false`를 운영 완료로 해석하지 않는다. 기존 계정 삭제 API 기본 disabled 및 유료 이력의 `ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED`를 유지한다. 독립 보존/삭제 자원이 없으면 **BLOCKED_UNTIL_OWNER_RESOURCE**.

## 복구·이관 계약

- purchase DB v1→v2와 AI results v2→v3의 exact old constructor, 중간 DDL 예외/트랜잭션 rollback 및 재개를 합성 검증한다. 구 LIVE 바이너리는 신규 schema를 거부한다. schema version을 낮추거나 journal을 DROP하지 않는다.
- 후보에서 새 거래·환불·AI 정산이 기록된 뒤 과거 snapshot으로 단순 복귀하면 기록이 사라진다. 따라서 **구 LIVE 바이너리 단독 rollback 금지**. 동일 v2/v3·신규 budget v1과 보존 journal을 이해하는 검토된 forward-fix/compatible hold 후보를 별도 정확한 SHA로 승인한다.
- `RecoveryWriterGate`는 로컬 프로세스의 진입·drain hook이다. 전체 운영 writer/RTDN/provider 중단을 입증하지 않으며 runtime에 자동 연결하지 않았다. `COMPATIBLE_HOLD`는 검증 결과이지 배포·복구 쓰기 허가가 아니다.
- 생성 중 오류가 난 묶음에는 complete manifest를 발행하지 않는다. 순차 DB backup API는 개별 DB snapshot을 만든다. 전체 DB의 한 세대 일관성은 별도의 writer fence 없이는 보장하지 못한다. [SQLite 공식 backup 설명](https://sqlite.org/backup.html).
- 독립 최신 head에는 generation, manifest 및 수신 digest, immutable object version, source SHA, key generation별 scope, purchase/refund/deletion watermark, 확인 시각·만료가 필요하다. 합성 HMAC 파일은 같은 임시 루트의 모델이며 실제 외부 서명 검증/독립 저장소가 아니다.
- baseline 인벤토리는 RELEASE-002 OPERATIONS의 조건부 12 scope다. 운영 count를 12로 고정하지 않는다. 이번 `ai-budget.sqlite`(schema1)는 ai-approved runtime의 **추가 필수 scope**다. 이것을 빠뜨리거나 과거 것으로 복원하면 비용 상한이 초기화될 수 있으므로 NO_GO. `paid-deletion-rehearsal.sqlite`(schema1)는 합성 journal만이며 실제 활성화 대상 아님; 향후 구현 시 독립 watermark/retention과 함께 별도 승인 인벤토리에 넣는다. Orders memory store는 백업 가능하다고 주장하지 않는다.
- 합성 key challenge/무결성/원장 대조와 운영 전체 DB·키·외부 구매/삭제 boundary의 실증은 다르다. 원본 DB가 없어도 최신 독립 증거가 없으면 복구를 승인하지 않는다. 기존 24시간 삭제 접수 receipt 소멸은 영구 watermark 소멸 허가가 아니다.

## 최소 owner 결정서 초안

**이 초안의 작성은 승인 또는 실행이 아니다.** 검토자는 아래 값을 실제로 지정해야 한다.

1. 기존 비용 범위의 독립 보관 위치/object prefix·접근 역할, 책임 운영자와 복구 검토자.
2. account 서비스의 정확한 LIVE/신규 후보 SHA·runtime·lock, 전체 DB scope(신규 ai-budget 포함), key generation·독립 escrow 담당자. 실제 값/키는 Git에 기록하지 않는다.
3. HTTP/RTDN/timer/AI·다른 프로세스 writer 차단과 외부 진행 중 작업 drain 증거, 중단 기준. 현재 합성 hook만으로 승인하지 않는다.
4. 전체 DB와 키 세대 독립 백업 → 네트워크 차단된 별도 위치 복원 → 구매/환불/삭제/AI 비용 watermark 대조 **1회 리허설**의 범위·시간·비용·보존 정책. 실패 시 원본 보존 및 수동 검토, 자동 재시도/overwrite 없음.
5. 유료 삭제는 이 리허설 승인과 별개의 exact case별 본인·금전 종결·법적 보존·provider 완료·영구 watermark 승인.
6. AI는 승인 ID/담당자 alias·통화·유효기간·요청/일일 상한·고정 모델별 최대 입력량/출력량·estimate/upper bound의 근거를 확정. `VERORY_ACCOUNT_AI_BUDGET_JSON` 미설정은 활성화 불가. 임의 요금 또는 금액을 문서에서 만들어 넣지 않는다.

현재 실제 운영 자원/담당자/승인 증거가 없으므로 위 작업을 수행하지 않는다. 이를 해결하기 위해 새 코드 TASK를 자동 생성하지 않는다.

## 11월 6일 진입 판단

**NO_GO.** 코드·합성 후보 검증만으로 서명·실기기 QA 진입 허가를 대체하지 않는다. 실제 고지 공개/시행일·통지/동의 결정과 source freeze, 독립 DB+키 복원 및 호환 배포/rollback 증거, 유료 삭제 자원/실행 adapter, AI 비용·알림 운영 정책, 주문 대사 실제 권한/계약 검증, Play 계정 심사 상태와 signer/device E2E가 남아 있다. 11/03의 APPEAL_PENDING/11/29 경고를 현재 RESOLVED로 추정하지 않는다.

권장 경로는 **보존된 최소88을 유지하고 위 gate의 실제 근거를 확보한 뒤 별도 명시 승인으로 서명·실기기 QA를 시작하는 것**이다. 기존87 즉시 출시나 신규 기능/CI 확장은 권장하지 않는다. 11/06 및 11/10은 조건부 목표이며 보장 일정이 아니다.
