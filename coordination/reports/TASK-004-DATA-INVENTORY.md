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
