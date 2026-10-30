# TASK-004 데이터 집합 감사

소스 기준: TASK-003 구현 0871dfa, TASK-004 READY b3a8a61. 운영 DB·키·Render는 조회하지 않았다. 아래 버전은 현재 constructor가 만드는 버전이며 실제 배포 파일의 버전·용량을 뜻하지 않는다.

| 파일 | application_id | 최신 user_version | 필요 조건 / 키 |
| --- | --- | --- | --- |
| gateway.sqlite | 0x4a4d4247 | 0 | 모든 phase. 설치/요청/사용량, 과거 evaluation/quality 및 자체 migration table 포함. user_version만으로 스키마를 판단할 수 없음. |
| accounts.sqlite | 0x56415331 | 2 | bootstrap 이외. 신원/binding/세션/삭제 fence. 별도 DB 암호화 키 없음. |
| account-deletions.sqlite | 0x56414451 | 2 | bootstrap 이외. 요청·삭제 단계·외부 영수증·manifest, 계정/법정/원장과 함께 복구. |
| account-service.sqlite | 0x56415350 | 3 | bootstrap 이외. 이용 동의/연령, 계정과 연계. |
| allowances.sqlite | 0x56414c59 | 2 | bootstrap 이외. 과거 free/paid 기간·jobs·revocations. |
| subscriptions.sqlite | 0x56534259 | 2 | bootstrap 이외. 기존 billing key로 token 암호화. allowance projection과 연계. |
| credit-packs.sqlite | 0x5643504b | 2 | billing model=credit-packs. 같은 billing key, 구매/소모/recovery/jobs/revocations. 기존 파일이 있으면 구독 모델로 단순 복귀 금지. |
| subscription-sales.sqlite | 0x5653414c | 1 | 과거 구독 판매 옵션. billing key, 구매 조건 증거. 현 횟수권 판매 설정과 동시 활성화 불가. 파일이 이미 있으면 현재 옵션이 꺼져도 누락 금지. |
| account-ai.sqlite | 0x56415259 | 3 | ai-approved. 별도 AI result key, 결과/유예/정산 journal. credit/allowance 영수증과 대조. |
| ai-reports.sqlite | 0x56415250 | 1 | reports 옵션. 별도 report key, key verifier/HMAC/암호문. |
| operations.sqlite | 0x564f5053 | 1 | operations 설정. 수치·비용·중복방지 hash, 별도 키 없음. |
| legal-records.sqlite | 0x56545254 | 1 | 운영자 보존 capability용. runtime 자동 개설 안 함. 독립 retention key, HMAC owner·key verifier·만료일·암호문. 존재 시 반드시 집합에 포함. |

개설 근거는 `src/server/accounts/accountVerificationRuntime.ts`, `accountVerificationConfig.ts` 및 각 constructor다. 키 값은 검사·기록하지 않았다. runtime은 billing/result/report 키 재사용을 거절한다. billing key는 subscriptions/credit-packs/subscription-sales에서 재사용하도록 이미 설계돼 있으므로 무작정 각 파일마다 새 키를 발급하면 복호화할 수 없다. legal key는 별도 관리다.

`scripts/buildBetaGateway.cjs`는 소스 allowlist와 실행 파일을 패키징하며 런타임 DB·키를 복구하지 않는다. `deploy/gateway/backup.cjs`는 단일 gateway용이며 evaluation/quality 본문을 제거하는 기존 정책이 있다. 따라서 이를 전체 계정 저장소의 byte-equivalent 백업으로 재사용하지 않았다. 기존 도구는 수정하지 않았다.

2026-10-25 문서의 “10개 DB 백업”은 당시 일회성 기록이다. 현재 필수/선택 DB 목록을 대신하지 않는다. 신규 실험은 **12종 모두 존재하는 합성 상위 집합**을 구성한다. 이는 12개가 모든 운영 설정의 고정 필수 목록이라는 뜻이 아니다. 운영에서는 phase/옵션과 과거 파일, 보존 스토어를 조사하여 승인된 집합을 정하고 미분류 파일 하나라도 있으면 NO-GO다.

WAL/SHM은 독립 세대 파일로 복사하지 않는다. 생성된 합성 원본 전체에 SQLite write lock을 획득하고 backup API로 committed WAL을 읽는다. 새 출력만 DELETE journal 모드로 독립 파일화한 후 schema·행 hash·크기·파일 hash를 기록한다. 소스 checkpoint나 파일 복사는 하지 않는다. snapshot manifest는 원본 집합의 임의 식별자, 시각, 세대, 테스트 fence ID, 전체 파일 목록, application_id/version/schemaHash/logicalHash 및 complete를 포함한다.

개인 기기의 노트·녹음·내보낸 백업, 서명키, Firebase 설정, 기존 artifacts/candidate/work/before와 다른 서비스 DB는 이번 복원 입력이 아니다. 기존 자료를 탐색·삭제·정리하지 않는다. 실제 키/자격증명은 DB와 별도로 암호화 보관·접근 통제·복구 시험이 필요하며 키를 잃으면 암호문 hash가 맞아도 복구할 수 없다.

## 확인 한계

- 운영의 실제 파일 목록, schema, byte 수, 여유 공간, ACL/소유자, 복제본은 미확인이다.
- 합성 schema seal은 실제 최신 constructor가 만든 테스트 파일에서 얻는다. 임의 운영 schema를 신뢰하도록 학습시키는 CLI가 아니다.
- 일반적인 모든 DB 정합성을 자동 증명하는 도구는 아니다. 실험은 AI applied receipt, 삭제 완료 journal/계정/tombstone, 구독 소유자 대조와 전체 행 hash 동등성을 검사한다. 외부 Play/Firebase 시점·24시간 뒤 정리된 삭제 journal·개별 약관/분쟁·모든 구독 projection 의미는 외부 증거와 추가 검증이 필요하다.
- 보관 주기/폐기 기간·외부 암호화 저장 위치·키 관리자·경보·실복원 주기는 운영 정책 확정 대기다.

## 2026-10-30 REWORK 추가 감사 — R1~R5 합성 증거

위 목록과 확인 한계는 최초 검토 기록으로 보존한다. 이번 추가 검증은 그중 환불 부채, 비어 있지 않은 legacy 구독/allowance, 저장소별 실제 복호화, 삭제 journal TTL, 실제 합성 자식 프로세스 종료에 관한 **합성 증거의 공백**을 보완한다. 실제 파일 목록·운영 키·외부 Play/Firebase 시점·운영 장애 복구를 확인했다는 뜻은 아니다. 실제 결제/AI/개인정보/운영 소스와 `deploy/gateway/backup.cjs`는 변경하지 않았다.

집중 검증 집계는 `serverSnapshot.test.ts` 31개, `serverSnapshotMoney.test.ts` 16개, `serverSnapshotKeys.test.ts` 14개, `serverSnapshotProcess.test.ts` 1개로 **4개 파일·62개**다. 이 절은 이 집중 검증만 집계하며 전체 회귀 실행 수치는 포함하지 않는다.

| 보완 항목 | 비어 있지 않은 합성 자료와 대조 | 거절 증거 |
| --- | --- | --- |
| R1 구매·환불 | 5/15/30회권 각각 무료 3회 소모, 유료 사용·미사용·예약, 별도 계정의 미사용 무료 3회. 별도 5회권을 지급→유료 2회 소모→환불하여 `refundDebt=2` 생성. 복원 전후 `status()`, 원본 행, 구매 영수증, 완료 job/result 영수증, 미소비 구매와 recovery inbox의 retry/pending/blocked/canceled 상태를 대조. 다른 계정 자료 보존도 확인. | 환불 전 credit DB를 환불 후 세대에 혼합하면 파일 무결성 검사에서 거절. 환불 후 과거 집합 복원은 원본 변경 검사를 통과하지 못함. 환불 구매의 재지급과 기존 완료 영수증 재처리로 부채가 사라지지 않음. |
| R2 legacy 구독·allowance | 무료/유료 기간과 완료 jobs, active/canceled/expired/revoked 구독, 과거 paid 영수증의 횟수권 원장 이관 및 이관 후 현재 모드 job이 함께 존재. `status()`, 구매 token, period 참조, 삭제 inventory와 정산 영수증이 복원 후 동일함. | 계정 간 구매/구독/AI 영수증 교차, snapshot 구매 참조 오류, stale renewal key·검증 시각·만료, 잔액 상충, 환불 tombstone 소실, legacy/이관 영수증 상충을 같은 세대의 snapshot 완료 전 거절. 구독 갱신 전 subscriptions 또는 allowances만 섞은 복원도 거절. |
| R3 저장 키·암호문 | 아래 7종 실제 암호문을 6개 저장소의 실제 읽기 API로 복원 후 확인. 키는 테스트마다 생성한 메모리 내 4개 키 계열이며 원본·snapshot의 manifest에 키 값이나 개인 본문을 넣지 않음. | 저장소별 잘못된 키 6건과 암호문 한 바이트 손상 7건을 독립 검증. 빈 행이나 constructor 성공만으로 복원 성공을 판정하지 않음. |
| R4 재해·세대·삭제 TTL | 원본 전체 또는 credit DB의 격리된 접근 불가, 7종 저장소의 단독 과거 파일 혼합, 실제 합성 유료 계정 삭제 완료 후 24시간 TTL 정리를 검증. 구매 tombstone과 법정 기록은 남고 계정과 짧은 identity fence/journal은 정리되는 실제 경계를 확인. | 원본 손실, 다른 세대 파일, 삭제 이력 증명 부족 시 명시적 NO-GO. 삭제 직후 snapshot을 관측한 경우와 관측하지 않은 경우 모두 거절하며, 실제 post-TTL 집합을 `backup()`으로 옮긴 새 lab에서도 orphan replay guard를 근거로 거절. |
| R5 프로세스 종료 | 오프라인 합성 자식 프로세스가 전체 SQLite write lock을 보유한 채 첫 DB의 `backup()`을 마친 것을 IPC로 확인한 뒤 그 자식만 실제 종료. | complete manifest가 없고 restore와 공유하는 completeness gate가 거절. 이전 snapshot의 모든 바이트와 committed 원본 행을 보존하며 종료 후 lock 해제 및 고유 임시 경로 정리를 확인. |

### R3 키 연결과 실제 읽기 범위

| 키 계열 | 저장소 / 암호문 행 | 격리 복원 후 실제 API |
| --- | --- | --- |
| billing | credit-packs의 `credit_purchases.encrypted_token` | `pendingConsumptions()` |
| billing | credit-packs의 `credit_recoveries.encrypted_token` | `pendingRecoveries()` |
| billing | subscriptions의 `billing_subscriptions.encrypted_token` | `tokensForAccount()` |
| billing에서 기존 방식으로 파생 | subscription-sales의 `sale_records.payload` | `list()` |
| AI result | account-ai의 `ai_stages.payload` | `recover()` |
| AI report | ai-reports의 `ai_reports.payload` | `readForReview()` |
| legal retention | legal-records의 `statutory_records.payload` | `readForAccount()` |

subscription-sales는 현재 사용 여부와 무관하게 명시적으로 채운 선택/과거 저장소 fixture다. 테스트를 근거로 운영 구독 판매가 활성화되어 있다고 추정하지 않는다. billing 키를 공유하는 세 저장소와 독립 result/report/legal 키를 구분하며 sales의 기존 파생 키를 별도의 다섯 번째 운영 키로 세지 않는다.

R3의 정상 snapshot 검증 callback은 전체 원본 lock 아래에서 read-only 연결로 실제 AES-GCM 복호화와 의미를 검사한다. constructor와 일부 읽기 API에는 TTL 정리 쓰기가 있으므로 이들을 원본 lock 아래에서 실행하지 않는다. 격리 restore의 검증 callback에서는 실제 constructor와 위 읽기 API를 호출한다. credit-packs/subscriptions/account-ai의 잘못된 키는 constructor가 열린 뒤 읽기에서 실패하고, sales/report/legal의 잘못된 키는 채워진 DB의 key verifier에서 거절된다. 모든 암호문 손상 사례는 올바른 키로 constructor가 성공한 뒤 실제 읽기에서 실패한다. 이 검증은 R3가 제공하는 callback이며 `SnapshotLab` 자체에 모든 저장소의 복호화 규칙을 자동 적용한 것은 아니다.

암호문 손상 시험은 먼저 정상 read-only 복호화 snapshot 검증이 실패함을 확인한다. 이어서 **고의로 구조 검사만 사용하는 structural-only fault fixture**를 캡처하여 파일 hash와 manifest가 일치해도 격리 복원의 실제 읽기가 거절함을 증명한다. 이 고장 주입 경로는 정상 검증 절차가 아니며 복구 승인 가능한 snapshot을 만드는 예제가 아니다.

### 삭제 이력과 증거 소실의 남은 한계

`SnapshotLab`은 completed journal에서 확인한 replay guard와 원장의 구매 참조·영속 revocation을 대조한다. 원 구매가 없고 유효한 completed journal로 설명되지 않는 orphan tombstone은, lab이 삭제 완료를 미리 관측하지 않았어도 `NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK`가 된다. 같은 lab이 이전에 보았던 구매가 설명 가능한 tombstone 없이 사라진 경우도 거절한다. 이는 실제 서비스에 새 외부 watermark 저장소나 운영 복구 adapter를 연결한 것이 아니다.

**모든 증거가 소실된 새 환경은 별개다.** tombstone·법정 자료·과거 구매 관측·외부 watermark까지 없으면 과거 삭제/결제가 없었던 것인지 자료가 소실된 것인지 자동 증명할 수 없다. 현재 원본과 행이 일치한다는 사실이나 `synthetic-verified`는 과거 상태의 진위·완전성을 보장하지 않는다. 모든 성공 반환의 `productionApproval: false`를 유지하며, 이 경우 운영 판정은 독립된 결제/삭제/세대 증거를 확보할 때까지 NO-GO다. 이번 REWORK의 완료 범위는 로컬 합성 증거이며 별도 운영 adapter 구현을 요구하거나 활성화하지 않는다.
