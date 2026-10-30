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
