# RELEASE-004-PUBLIC-CAPACITY-11 운영 집계

2026-11-09 KST. **운영 집계 읽기 전용.** 각 값의 기준은 UTC다. `UNKNOWN`은 0으로 계산하지 않았다. 소수의 계정으로 구성된 자료이므로 제품별 총계 외 교차 분류를 남기지 않았다.

| 항목 | 판정 | 관측값과 해석 |
| --- | --- | --- |
| Firebase Auth 총 등록 계정, distinct UID, 공급자별 등록, 비활성 | UNKNOWN | Firebase Usage에 총 등록·공급자별·비활성 집계가 표시되지 않았다. 사용자 목록 및 개인행 반환 API는 사용하지 않았다. |
| Firebase Auth 활동량 | VERIFIED (UI) | 03:02:39~03:08:35 관측창에 SAML/OIDC 제외 활성 **6**, SAML/OIDC 활성 **0**, SMS 전송 **0**. 콘솔의 월 사용량 표시이며 전체 UID나 사람 수와 별개다. |
| Account DB 계정 | VERIFIED | 03:02:39.826 `accounts.sqlite`의 `accounts` 전체 **5**, `disabled_at_ms IS NULL` **5**, 비활성 **0**. |
| 현행 세션으로 접근 가능한 계정의 대리 지표 | VERIFIED (필터 한정) | 위 비활성 제외 계정 중 미취소·미만료 `account_sessions` 존재 **0**. 이 스냅샷의 세션 수로 재로그인 가능 여부를 판정할 수 없다. |
| 레거시 승인 가능 계정과 이관 계정 | UNKNOWN | 배포 코드의 기존 진입 방식은 allowlist 또는 Play 라이선스 기반이다. 실제 해당 권리의 유효 계정 및 이관 출처를 안전하게 분리할 집계는 확인하지 못했다. `credit_accounts` 등록 2개는 이관 건수로 쓰지 않았다. |
| 신규 공개 승인 및 잔여 정원 | NOT_IMPLEMENTED / UNKNOWN | 확인한 운영 SHA에는 단일 `admission_policy`와 승인 정원 API가 없다. 500명은 내부 계획이며 실제 여유·초과는 산정할 수 없다. |
| 무료 3회 원장 | VERIFIED | 03:02:39.831 등록 **2** × 월 3회로 기초 **6**회. 가입기념일 UTC 기준 현재 완료 **1**, 예약 **0**, 잔여·즉시 가능 **5**. 확인된 새 원장 전체 기간 완료 **2**. 미등록 계정의 과거 원장 사용분과 가입 가능 여부는 UNKNOWN. |
| 유료권 원장 | VERIFIED | 같은 snapshot에서 고유 구매 **1**, 고유 구매자 **1**, 잔액 보유 계정 **1**, 미사용 확정·즉시 가능 **5**, 유효 예약 **0**, 환불 차감 부채 **0**, 미매칭 회수 **0**. 실제 Play 결제·정산과 대사 전이다. |
| 레거시 구독 | VERIFIED (필터 한정) | 03:02:39.837 구매 바인딩 **1**, 검증·만료 **1**, verified + eligible 플래그 + 미래 만료일의 고유 계정 **0**. 정책상 신규 판매와 분리한다. |
| AI 처리 중 저널 | VERIFIED / UNKNOWN | 03:02:39.839 `ai_stages`에 `dispatched` **1**. 특정 계정·상품과 조인하지 않았으며 결제됐거나 미정산이라는 뜻을 부여하지 않았다. 제공자 과금 불명 건수는 UNKNOWN. |
| Google Play 결제·환불·RTDN/입금 | UNKNOWN | 개인정보와 주문행 없이 해당 앱의 총계만 얻는 권한·경로를 입증하지 못했다. 실제 Play 주문·취소·수수료·정산 합계를 내부 원장 1건과 독립 대조하지 못했다. |

| 상품 | 고유 grant purchase_ref | 지급 회 | 완료 차감 | 예약 | 내부 회수 | 명목 미사용 회 | 고유 구매자 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 5회권 | 1 | 5 | 0 | 0 | 0 | 5 | 1 |
| 15회권 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 30회권 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

상품 ID는 기존 세 SKU로 제한했다. 결과에 없는 두 SKU는 0건이며 미등록 SKU도 0건이다. 상품별 명목 미사용은 비회수 구매의 지급에서 구매에 연결된 완료 작업을 빼서 산출했다. 통합 사용 가능 잔액은 계정별로 원장과 같은 계산을 썼다. 회수되지 않은 지급 합계에서 모든 유료 완료 작업을 차감해 잔액과 환불 차감 부채를 각각 0 이상으로 제한하고, 유효 예약을 추가 차감해 즉시 사용 가능분을 구했다. 회수 표시는 현금 환불을 입증하지 않는다.

배포 SHA `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`의 compiled 스키마와 `freeAllowancePeriod`를 검토한 뒤 기존 Render Web Shell에서 집계 명령 한 번을 실행했다. 파일과 기존 WAL/SHM의 경계를 확인한 뒤 SQLite readonly, 파일 존재 필수, busy timeout 250ms 및 프로세스 제한 8초로 4개 DB에 각 읽기 transaction을 열었다. 집계 SELECT 6개의 결과만 반환했다. DB별 관측은 약 13ms 차이이며 DB 간 원자적 snapshot이 아니다. SELECT에 쓰인 내부 키는 SQL 안에서만 집계 및 조인에 사용했다.

총 등록 UID 및 Play 결제·취소를 확인하려면 소유자가 해당 앱·프로젝트로 제한된 비식별 총계 화면이나 승인된 집계 결과를 제공하면 된다. 중복 이메일이나 여러 UID가 동일인인지 이번 집계로 판단할 수 없다.

[Firebase 사용량](https://console.firebase.google.com/project/verory/usage) · [Account 배포 코드](https://github.com/guinevere-dk/just-speak/tree/4e1b54c6ebf53bd7ef6f347be3e65441c829563e/app/src/server) · [집계 증거](RELEASE-004-PUBLIC-CAPACITY-11-API-EVIDENCE.json) · [판매 전환 기록](../../docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md)
