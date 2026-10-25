# 횟수권 실결제 전환 — 2026-10-25

사용자가 내부 테스트 1.1.4(83) 제공 후 실제 결제 개방을 요청했다. 대한민국에서 `verory_coaching_5` 2,900원, `verory_coaching_15` 6,900원, `verory_coaching_30` 11,900원과 일반 구매 옵션 `buy`만 판매한다. 다중 수량·대여·선주문·구독 판매는 열지 않는다. 실제 사용자 구매는 사용자가 수행한다.

## 기존 서비스 이관 점검

기존 Render `just-speak-account-verification`의 AI 승인·실제 연결·기존 한도를 재사용한다. 새 유료 자원·키·권한은 생성하지 않는다. 전환 전 DB 10개의 SQLite 백업과 integrity_check를 기존 비공개 디스크에서 완료했다. 근거는 `artifacts/credit-packs-live-20261025/server-backup.json`이다.

원장 집계: 무료 계정 5개, 무료 완료 작업 2개·보류 작업 1개, 과거 유료 완료 작업 1개. 구독 1건은 expired/eligible=0이며 유료 기간도 만료·eligible=0이다. 보류 중인 유료 작업은 없다. 토큰·신원·개인 콘텐츠는 조회 결과에 출력하지 않았다.

`VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION=1`은 검토된 만료 이력만 새 원장에 연결하는 명시적 설정이다. 가입일과 기존 작업 ID/결과/무료 보류는 보존하고, 만료된 구독의 잔여 31회는 새 구매 횟수로 지급하지 않는다. 유효기간이 남은 유료 기간 또는 해결되지 않은 유료 보류 작업은 여전히 이관을 거절한다. 기본값은 0이다. 기존 원장은 수정·삭제하지 않는다.

## 적용할 기존 서비스 설정

- `VERORY_BILLING_MODEL=credit-packs`
- `VERORY_SUBSCRIPTION_SALES_ENABLED=0`
- `VERORY_CREDIT_PACK_SALES_ENABLED=1`
- `VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION=1`

다른 환경변수·리소스·인증/설치 범위·자동 한도 정책은 유지한다. 기존 adaptive 설정이 판매 활성화를 요구하므로 새 코드·설정이 함께 적용돼야 한다. 새 원장 생성 후 구독 모드로 단순 되돌리기는 금지한다. 장애 시 먼저 횟수권 판매만 닫고 새 원장·결과 기록을 보존하며 데이터 이관을 검토한다.

상품 활성화·배포 Live·실제 운영 설정·환불 알림 점검의 최종 결과는 후속 완료 기록에 추가한다. 이 준비 기록만으로 판매 개방 완료를 뜻하지 않는다.

## 운영 조회에서 확인한 환불 범위 보완

1일 조회는 정상이나 정확히 30일 전의 startTime은 요청 도착 시 이미 30일을 초과해 Google이 400/badRequest로 거절했다. 전체 30일 조회만 startTime을 생략해 [Google의 기본 30일 범위](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.voidedpurchases/list)를 사용한다. 명시적 짧은 범위·종료 시각·페이지 토큰·전체 환불 조회는 유지한다. 자격 증명 획득 중 제공자 시계가 진행하는 회귀 테스트로 재현·검증했다.

상품 초안 세 개를 대한민국 일반 구매 `buy`로 등록했다. 일괄 가격 설정에서 11,900원이 12,000원으로 반올림됐으므로 판매 전 가격 셀을 실제 키 입력으로 수정하고 구매 옵션 저장까지 완료했다. 가격 확인은 Console 및 기존 읽기 전용 Publisher 자격 증명을 통한 Google 공식 GET으로 한다. 해당 자격 증명에 상품 수정 권한은 없어 API PATCH는 403으로 거절됐으며 권한을 확대하지 않았다.
