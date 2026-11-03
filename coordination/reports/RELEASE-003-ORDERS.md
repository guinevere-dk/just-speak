# RELEASE-003 — Orders 후행 회계 대사 합성 구현

상태: **IMPLEMENTED / SYNTHETIC TESTED / REVIEW 요청 / PRODUCTION_NO_GO**. 실제 주문·결제·고객·권한·외부 정산 검증은 수행하지 않았다.

## 기준과 범위

- 서버 격리 브랜치: `release/account-p0-completion-20261104`; 작업 parent `99264144dc11151c1d41b6f6f5123fc3cea3e2a6`. 이 보고서의 검증 시 HEAD는 parent이며 최종 구현 commit은 통합 보고서에서 확정한다.
- 승인된 canonical workspace check: exit 0, `codex/isolated-learning-transfer` @ `d9dca98223f9078eef63002552bf8b60afa6bcab`, 앱 1.1.9(88). 서버 worktree 자체의 canonical-only check 거절은 예상 경로 보호 동작이다.
- 추가 파일: `src/server/billing/playOrderReconciliation.ts`, `src/server/billing/playOrderReconciliationStore.ts`, `tests/commerce/playOrderReconciliation.test.ts`.
- 기존 구매 원장·ProductPurchaseV2 검증·지급·consume·RTDN 경로·앱을 변경하지 않았다. Orders는 어떤 권리 부여·취소·환불 실행 API도 제공하지 않는다.

## 구현 및 의미

기본 비활성화된 `PlayOrderReconciliation`은 명시적으로 주입한 `synthetic-only` 포트의 `getOrder`만 호출한다. 요청은 packageName/orderId로 구성하며 토큰은 요청에 넣지 않고 반환 주문과 기존 서버 영수증의 상관관계 검사에만 사용한다. 이 구조는 공식 단건 조회 계약을 따르며 실제 HTTP/OAuth/SDK 구현과 runtime 연결은 없다. [Google orders.get](https://developers.google.com/android-publisher/api-ref/rest/v3/orders/get)

정규화된 snapshot은 주문 및 line item의 total/listingPrice/tax와 환불 사실을 분리한다. 세금 포함 여부를 적용하고 할인·카탈로그 차이·서로 다른 통화·합계 불일치는 회계 `review` 사유가 된다. listingPrice 차이를 확정 할인액으로 추정하지 않으며 환산 환율을 만들지 않는다. 전체 환불과 이전 부분 환불을 이중 합산하여 순수납액을 추정하지 않는다. [Google Order/LineItem/RefundDetails](https://developers.google.com/android-publisher/api-ref/rest/v3/orders)

Money는 signed int64 문자열 units와 nanos를 보존하고 BigInt로 비교한다. 부호·범위·정수·세 자리 대문자 통화 코드 형식을 검사하며 주문/세금/환불의 음수는 미확인 처리한다. 통화간 합산을 하지 않는다. ISO 통화의 운영 지원 목록·실제 Play 적용 범위는 확인하지 않았다. [Google Money](https://developers.google.com/android-publisher/api-ref/rest/v3/Money)

주문/토큰 상관관계, 기존 단일 일반 buy 상품/수량 1 계약, 응답 크기의 line/refund 개수, 시각, 누적 부분 환불액·세금을 검증한다. 원시 order ID/token/address/product title/refund reason/provider 오류 본문을 저장하지 않고 해시 참조·allowlist 이유·최소 회계 사실만 보존한다. 해시 참조는 익명화가 아닌 가명 식별자다. 비동기 호출 전에 입력을 복사하여 호출자의 대기 중 변경이 상관관계를 바꾸지 못한다.

`SyntheticOrdersAccountingStore`는 최대 1,000개, 조회 페이지 최대 100개인 **메모리 전용 합성 저장소**다. 동시 adapter가 같은 store를 공유하면 await 이전 claim으로 같은 주문 시도를 하나만 예약한다. 관측은 주문당 최대 3회이며 성공 후 관측 갱신도 이 상한을 소비한다. 오류 재시도 간격은 1초/2초, 성공 관측 갱신 간격은 15분, 자동 스케줄러는 없다. 호출 timeout 기본 1초/최대 5초, 늦은 응답은 종료된 결과를 덮어쓰지 못한다. 401/403은 `authorization_required`로 자동 재시도를 중단하고, 404/408/429/5xx/timeout은 한도 내 미확인 상태로 남긴다. malformed 응답도 지급 판정에 영향을 주지 않는다.

## 실행 검증

승인된 기존 설치를 읽고 새 설치·다운로드 없이 실행했다. `<CANONICAL>`, `<SERVER_CANDIDATE>`는 승인된 기준/격리 작업공간의 경로 표기다.

```text
node <CANONICAL>/coordination/reports/RELEASE-003-VALIDATE.cjs <SERVER_CANDIDATE> <CANONICAL>/node_modules test tests/commerce/playOrderReconciliation.test.ts tests/commerce/creditPacks.test.ts
node <CANONICAL>/coordination/reports/RELEASE-003-VALIDATE.cjs <SERVER_CANDIDATE> <CANONICAL>/node_modules typecheck
```

| 실행 | exit | 결과 |
|---|---:|---|
| 최종 Orders 신규 + 구매 회귀 | 0 | 2 suites, **129 PASS / 0 FAIL / 0 SKIP**, Jest 5.965초 |
| 신규 `playOrderReconciliation.test.ts` | 0 | **98 PASS** |
| 기존 `creditPacks.test.ts` 재실행 | 0 | **31 PASS**; 신규 검증 수에 중복 합산하지 않음 |
| 당시 전체 후보 TypeScript | 0 | 679 files, diagnostics `[]`; 다른 담당 수정과 통합 후 최종 검증은 별도 |

최초 실행 95+31=126 PASS 이후 세 신규 경계 검사를 추가했고 최종 실행은 위 129건이다. 두 실행을 누적 신규 검사 수로 더하지 않는다. 외부 네트워크/TLS/DNS/UDP/child-process 및 환경 비밀값 차단 guard를 적용했다. 기존 구매 회귀의 임시 SQLite는 합성 fixture만 사용했다.

주요 증거는 exact int64/nanos·소수 정밀도, malformed Money, order/token/product/quantity/option 상관관계, 할인·현지통화·tax-inclusive/exclusive, 전체/부분/pending 환불·중복·범위·시각, auth/timeout/외부 오류 본문 차단, 3회 한도·동시 claim·capacity·pagination, mutable input/late reply, 기존 ProductPurchaseV2의 독립 검증이다. 실제 Google API·OAuth 권한·지원 통화·세금 계산의 외부 실증을 대신하지 않는다.

독립 검토: AI 담당자가 source/store/tests 및 공식 Orders 문서를 대조했고 entitlement/security 결합의 중대 결함을 발견하지 않았다. 지적된 과거 관측 보존 한계는 의도된 **현재 관측만 보존**하는 합성 설계다. refresh가 미확인으로 끝나면 이전 성공 snapshot을 제거하며, 과거 회계 이력·감사 journal을 보존하는 운영 저장소를 주장하지 않는다.

## 남은 출시 선행조건

- **BLOCKED_UNTIL_OWNER_INTEGRATION**: 승인된 실제 Orders read transport, 권한/응답 계약·크기 제한·quota/동기화 지연 확인, 서버 소유 영수증 공급과 runtime 운영 연결은 미구현·미검증이다. arbitrary injected 포트 자체가 네트워크를 못 하도록 샌드박스하는 모듈은 아니다. 이번에 제공한 실제 포트는 합성 fixture뿐이며 offline guard가 외부 출구를 막았다.
- **BLOCKED_UNTIL_OWNER_RESOURCE**: 운영 durable accounting queue와 프로세스 재시작을 넘는 retry/동기화 예산, retention/삭제 정책 및 새 저장 범위의 whole-set backup 계약은 없다. 메모리 저장소의 보장을 영속 재시작·독립 백업 증거로 주장하면 안 된다. 새 SQLite scope는 만들지 않았다.
- 기존 카탈로그 KRW 가격은 실납부액의 증명이 아니다. 합성 review/observed는 지급 승인이나 부정 구매 판정, 외부 정산 완료를 뜻하지 않는다. 실제 결제/정산 일치 검증은 출시 전 별도 승인 항목이다.

실제 Orders/Play/AI 호출·고객 주문·운영 DB/키 접근·실구매·서명·빌드·설치·다운로드·배포·CI·유료 자원 활성화는 모두 0회다. 기존 파일 삭제도 0회다. 합성 테스트가 직접 만든 임시 DB만 기존 fixture 종료 절차로 정리했다.

## 소스 지문과 저장정책

아래는 최종 해당 3파일의 로컬 바이트 SHA-256이며 Git blob/commit hash가 아니다. 통합 또는 독립 검토가 수정하면 갱신 필요하다.

| 파일 | bytes | SHA-256 |
|---|---:|---|
| `src/server/billing/playOrderReconciliation.ts` | 15,243 | `699610b84efac97e3bfd4d45a880a0fb94f5991e73e17437023bcb8cf701ade6` |
| `src/server/billing/playOrderReconciliationStore.ts` | 2,600 | `b48cc665b4911117dcd02ae32addaf46b1918a184256b06b66fd37521dcb6318` |
| `tests/commerce/playOrderReconciliation.test.ts` | 19,493 | `bfd23f8d7fd9d0ac879ea798c260f50c7150fc7523d5f6e279c3c0962ceeee6e` |

신규 소스·테스트 37,336bytes와 이 공식 보고서는 C등급 보존 대상이다. 새 dependency/cache/junction/production DB는 없다. 전체 공간 이전 동일 범위 측정값이 없어 전체 작업공간 증감은 비교하지 않았다. 다른 담당의 `accountAiRollback.test.ts` EOF 공백 1건이 당시 `git diff --check`에서 발견되어 통합 담당에게 보고했으며 Orders 변경 오류는 발견되지 않았다.

**PRODUCTION_NO_GO / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD.**

최종 stage 검사에서 Orders 소스의 EOF 빈 줄/BOM만 정규화했으며 위 지문을 갱신했다. 의미 변경은 없고 통합 검증 결과는 RESULT를 따른다.
