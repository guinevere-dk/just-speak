# TASK-004 운영 복구 계획 — 운영 실행 권한 없음

이번 산출물은 `tests/helpers/snapshotLab.ts`와 합성 시험이다. 운영 경로를 받는 backup/restore 명령, HTTP 버튼, 자동 스케줄러, Render 연결은 없다. 반환값은 항상 `productionApproval: false`다. 실험 성공을 운영 GO로 해석하지 않는다.

## 실제 장애 대응 순서

1. 별도 명시적 승인을 받고 판매/신규 AI dispatch를 닫는 후보 설정을 준비한다. 이미 발생한 결제는 삭제하거나 임의 환불하지 않는다. 요청·RTDN·consume·refund sweep·정산·삭제·로그인·TTL·admin writer 및 모든 인스턴스의 진행 중 작업을 배출할 수 있는 실제 maintenance fence를 확인한다. 단순 boolean/callback은 증거가 아니다.
2. 기존 원장·키·삭제 journal·tombstone·법정 기록과 외부 결제 증거를 보존한다. 백업 시 각 DB에 온라인 backup API를 써도 전체 서비스 쓰기가 계속되면 서로 다른 시점이 된다. fence가 없거나 어떤 writer인지 모르면 NO-GO다.
3. phase/과거 옵션/보존 스토어를 포함한 전체 목록을 확정하고, 경로·링크·권한·소유자·용량·WAL·integrity/FK/schema를 검사한다. 기존 자료를 덮어쓰지 않고 새 private 출력만 사용한다. 부분 실패 산출물은 complete가 없으며 복구 입력으로 승격하지 않는다.
4. 승인된 manifest의 서명 또는 외부 신뢰 저장소의 digest/최신 세대를 대조한다. manifest 자체의 SHA256만으로 진위를 보장할 수 없다. 새 결제가 발생한 뒤의 과거 snapshot은 파일 hash가 정상이더라도 자동 복구하지 않는다. 외부 결제/삭제/환불 이후 손실을 별도로 대조한다.
5. 별도 격리 목적지에서 동일 키로 복원하고 constructor/schema 검사, 암호문 복호화, 구매 건수·free/paid/used/reserved/환불 부채, recovery/소모, final/유예/정산, 완료/진행 중 삭제, 모든 tombstone·법정 HMAC/만료 경계를 검사한다. 다른 세대 DB 하나만 섞거나 원천부터 모순이면 NO-GO다.
6. 검증된 forward-fix 후보를 검토한다. 실제 배포·운영 승격은 별도 명시적 승인 뒤 진행한다. 이 문서는 실행 명령이나 현재 승인으로 사용할 수 없다.

## 구형 코드 롤백 금지

| 저장소 | 전방 변경 | 복구 시 주의 |
| --- | --- | --- |
| credit-packs | v1→v2 recovery inbox | 구형 바이너리가 거부하며 미소모/보류 구매를 버리면 안 됨 |
| account-ai | v1/2→v3 settlements | 정산 journal 제거는 이중 차감/미정산 위험 |
| account-deletions | v1→v2 durable journal | 부분 삭제와 원래 UID 결속을 잃으면 안 됨 |
| subscriptions | v1→v2 revocations | 삭제 구매의 재등록 차단 보존 |
| accounts / allowances / participation | 현재 v2 / v2 / v3 | 해당 constructor의 기존 안전 마이그레이션과 함께 검증 |

이전 실행 파일 재배포 또는 개별 DB 과거 복원은 자동화하지 않는다. “서비스 오류니까 최신 결제 전 디스크로 돌아가기”는 허용할 복구 전략이 아니다. DB downgrade, tombstone 삭제, 키 재발급으로 오류를 숨기지 않는다. 판매/신규 dispatch 제한 → 기록 보존 → forward-fix 검증 → 검토 후 배포 순서를 따른다.

## 독립 백업과 GO/NO-GO

현재 단일 persistent disk/한 인스턴스 운영 문맥을 기준으로 계획하되 실제 크기·여유 공간은 이번에 측정하지 않았다. 같은 1GB 볼륨 안의 snapshot은 볼륨 소실을 대비한 독립 백업이 아니다. 별도 암호화 보관, 제한된 ACL, 접근 감사, 별도 키 복구, 주기·실패 경보·보존/폐기 정책을 담당자가 정해야 한다. 새 유료 저장소나 Cloud 리소스는 생성하지 않았다.

다음 항목이 모두 실제 증거로 확인돼야 운영 복구 검토를 요청할 수 있다.

- 모든 writer와 외부 비동기 작업이 배출됐다는 maintenance fence.
- 전체 파일 목록과 최신 외부 승인 manifest/서명, 누락·혼합·오염 없음.
- 키 분리와 복구 가능성, 실제 데이터의 복호화 및 법정 보존 검증.
- Play/Firebase/환불/삭제와 로컬 복구 시점 사이의 누락/중복이 없다는 대조.
- 여유 공간, 링크·ACL·소유자, 독립 보관, restore 감사 및 성공 증거.
- 격리된 forward-fix 후보와 위 항목에 대한 검토, 별도 배포/승격 승인.

현재 위 운영 항목은 미검증이다. 테스트용 SQLite write lock과 메모리의 최신 digest는 실제 분산 fence나 재시작 후 지속되는 서명 신뢰 저장소를 대신하지 않는다. Windows ACL과 실제 POSIX 배포 권한, 실제 프로세스 강제 종료·디스크 고갈·볼륨 손상도 이 합성 시험의 성공으로 인증하지 않는다.

## 2026-10-30 REWORK 추가 — 합성 복구 증거와 NO-GO 매트릭스

앞 절은 최초 검토 기록으로 보존한다. 이번 보완에서는 합성 환불 부채·legacy 구독 projection·키별 실제 읽기·삭제 journal TTL·실제 자식 프로세스 종료까지 검증 범위를 넓혔다. 앞 절의 “실제 프로세스 강제 종료” 미검증 문구는 아래 **테스트용 자식 프로세스**에 한해 추가 증거로 보완되며, 운영 서버 강제 종료·볼륨 손상·운영 ACL·외부 시점 일치는 계속 미검증이다. 운영 결제/AI/개인정보 소스는 변경하지 않았고 운영 DB·키·Render·Play·Firebase를 조회하거나 실행하지 않았다.

집중 테스트는 snapshot 31개 + money 16개 + keys 14개 + process 1개로 **62개**다. 각 파일은 `tests/accounts/serverSnapshot.test.ts`, `serverSnapshotMoney.test.ts`, `serverSnapshotKeys.test.ts`, `serverSnapshotProcess.test.ts`이며, 전체 회귀 실행 결과는 이 집계에 포함하지 않는다.

| 상황 | 이번 합성 증거 / 자동 거절 경계 | 운영 판정 |
| --- | --- | --- |
| 원본 전체 또는 credit DB를 사용할 수 없음 | 격리된 원본 경로를 사용할 수 없게 만든 뒤 복원 시 `NO_GO_REVIEW_REQUIRED_SOURCE_UNAVAILABLE`. restore 목적지도 만들지 않음. | 원본 대조를 생략한 성공으로 바꾸지 않음. 독립된 최신 세대·결제·삭제 증거 없이 NO-GO. |
| 결제·환불 등 snapshot 이후 원본 변경 | 과거 snapshot 복원은 `POST_SNAPSHOT_WRITES_REQUIRE_REVIEW`; 더 최신 snapshot이 있으면 이전 digest/세대도 거절. 환불 전→유료 소모 후 환불 부채 2의 실제 합성 거래를 포함. | 결제 후 과거 상태로 되돌려 구매·소모·환불 사실을 지우는 자동 복구 금지. |
| 한 DB만 과거 세대 | credit-packs/account-ai/account-deletions/subscriptions/allowances/accounts/legal-records 각각 혼합하여 `MIXED_OR_CORRUPT_GENERATION` 확인. 환불 전 credit 및 구독 갱신 전 subscription/allowance 조합은 실제 합성 거래로 추가 검증. | 파일별 정상 SQLite 상태라도 전체 세대가 다르면 NO-GO. |
| 같은 세대의 원천부터 의미가 상충 | 구매/구독/AI 영수증 계정 귀속, period 구매 참조·renewal key·검증 시각·만료·잔액, 환불 tombstone, 완료/이관 영수증 상충을 snapshot 완료 전 거절. 현재 횟수권과 유효한 legacy 이력의 정상 공존은 허용. | hash가 맞는다는 이유로 원장 의미 검사를 생략하지 않음. |
| 잘못된 키 또는 손상된 암호문 | 4개 메모리 키 계열로 6개 저장소·7종 암호문을 채운 뒤 실제 읽기 확인. 잘못된 키 6건과 손상 ciphertext 7건 모두 복원 검증 실패. | 키 분실은 새 키 발급으로 복구되지 않음. 별도 보호한 동일 키와 실제 복호화 증거 없으면 NO-GO. |
| 삭제 완료 journal이 24시간 TTL로 정리됨 | 실제 합성 유료 계정 삭제 후 구매 tombstone·법정 자료 보존, 계정 부재와 identity fence/journal TTL 정리를 확인. 삭제 직후 snapshot을 미리 관측했거나 관측하지 않았거나 모두 `NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK`. | journal 부재를 삭제 이력 부재로 해석하지 않음. 독립 삭제 이력 확인 전 NO-GO. |
| 삭제 TTL 이후 검증 도구 재시작에 해당하는 새 lab | post-TTL 실제 DB 집합을 SQLite `backup()`으로 새 lab에 구성. 과거 관측 메모리 없이도 원 구매가 없는 orphan replay tombstone과 journal 부재로 snapshot을 거절. | 현재 남은 영속 증거를 대조해야 하며 메모리의 completed ID만 신뢰하지 않음. |
| journal 만료 후 계정 부활 또는 tombstone 소실 주입 | 같은 lab에서 과거에 관측한 구매의 소실과 guard 부재 또는 관측한 완료 journal의 소실을 감지하여 NO-GO. | 과거 계정/원장으로 교체하여 삭제·재지급 차단을 해제하는 복구 금지. |
| 모든 삭제/결제 증거까지 사라진 새 환경 | 남은 모순 근거가 없다면 테스트 도구는 과거 삭제/결제의 존재와 snapshot 진위를 자동 증명할 수 없음. 그 상황을 탐지한다고 주장하지 않음. | 외부의 독립된 신뢰 세대·결제·삭제 증거를 확보할 때까지 NO-GO. `synthetic-verified`나 로컬 SHA-256만으로 승인 불가. |
| 백업 중 실제 프로세스 종료 | 전체 source lock을 보유하고 첫 SQLite backup이 끝난 IPC 지점에서 해당 합성 자식만 강제 종료. complete manifest 없음, restore 공용 completeness gate의 `INCOMPLETE_SNAPSHOT`, 기존 snapshot 전체 바이트·원본 committed 행 보존과 lock 해제 확인. | 미완성 산출물 승격 금지. 운영 서버나 실제 디스크 장애를 실행한 증거는 아님. |
| 실제 운영 fence·독립 보관·서명 신뢰·키 복구 검증 없음 | 이번 산출물에 운영 경로 입력, 서비스 backup/restore 버튼, 분산 fence, 서명 신뢰 서비스, 원격 백업 또는 스케줄러를 추가하지 않음. | 기존 운영 NO-GO 유지. 이번 로컬 합성 증거 완성에 별도 운영 adapter 구현은 필요하지 않음. |

### 키 검증을 복구 승인으로 오인하지 않기

billing 키는 credit-packs의 구매 token/복구 inbox와 subscriptions token에 사용하고, subscription-sales는 같은 키에서 기존 방식으로 파생한다. result/report/legal은 각각 분리한 키다. 복원한 자료는 `pendingConsumptions()`, `pendingRecoveries()`, `tokensForAccount()`, sales의 `list()`, AI 결과의 `recover()`, 신고의 `readForReview()`, 법정 기록의 `readForAccount()`로 실제 읽는다. 선택 저장소인 subscription-sales를 합성 fixture에 채운 사실은 운영 구독 판매를 활성화하거나 사용 중이라고 확인한 것이 아니다.

R3의 정상 snapshot 검증 callback은 전체 source lock 아래에서 read-only 복호화와 의미 검사를 수행하고, 실제 constructor/읽기 API는 새 격리 복원 목적지에서 실행한다. 일부 API의 TTL 정리 쓰기를 source lock에 충돌시키지 않기 위한 테스트 구성이다. 손상 암호문 시험에서 정상 snapshot 검증이 먼저 거절되는 것을 확인한 뒤, 구조 검사만 통과시키는 **structural-only fault injection**을 별도로 사용한다. 이 경로는 manifest/hash 검사만으로 잡히지 않는 손상도 실제 복원 읽기에서 거절됨을 입증하는 부정 fixture이며, 정상 절차나 승인 가능한 백업 생성 경로가 아니다. 범용 `SnapshotLab`의 모든 호출에 자동 복호화 검증이 내장됐다고 해석하지 않는다.

### 남은 운영 승인 범위

62개 집중 테스트의 성공은 요청된 로컬 합성 회귀 증거다. 일반적인 모든 DB 조합이나 과거 외부 상태의 완전성을 인증하지 않는다. `SnapshotLab`의 모든 성공 반환은 계속 `productionApproval: false`이며, 현재 원본 대조·테스트 내부 최신 digest·영속 tombstone이 외부의 인증된 단조 증가 세대/결제/삭제 watermark를 대신하지 않는다.

실제 운영 파일·키 접근, 판매/AI 설정 변경, maintenance fence 적용, 외부 보관/자원 생성, 운영 복원·배포·승격은 앞 절의 증거와 **별도 명시적 승인**이 필요한 후속 작업이다. 이 REWORK는 해당 운영 기능을 구현·연결하지 않고 소스·문서·합성 SQLite 검증 범위에서 끝난다. TASK-004 최종 PASS 또는 운영 GO를 선언하지 않는다.
