# 연습 AI 없음·무료 반복 연습·갱신 중복 지급 방지 확인

2026-10-11 후속 준수 검증이다. 이번 변경은 **문서 정정과 합성 회귀 테스트만** 포함한다. production code, 모델, 프롬프트, 피드백 UX, 상품 설정, 보안 설정은 변경하지 않았다. 설치 APK와 Gateway 코드 revision은 `633e7ec1a7620e6efecc7c5b2dceec331164ef02` 그대로다. 재빌드·재설치·외부 설정 조회도 하지 않았다.

## 제품 범위 정정

현재 제품은 **신규 답변 AI 피드백 성공**을 무료 3회/유료 총 33회 정책의 이용 단위로 사용한다. 읽기·대본 없이 다시 말하기·저장된 자료 복습·반복 연습은 **AI 호출 없이 무료, 추가 차감 없음**이다. 앞선 활성화 보고서에서 recall analysis까지 33회 상품 범위에 포함한다고 쓴 것은 잘못된 범위 설명이며 철회했다.

`AnswerPractice`는 `saveAnswerPractice`로 로컬 저장하고 optional aggregate quality reporting만 수행한다. `RecallSpeakingScreen`도 로컬 `completeSpeakingAttempt`를 사용한다. `PracticeHistory`는 저장된 기존 자료를 읽는다. shipped feature 전체에서 `executeRecallAnalysisPipeline`, `recallAnalysisService`, PracticeAnalysis provider 호출 또는 계정 allowance preflight를 연결한 연습 화면을 찾지 못했다. 실제 AI provider 생성과 계정 allowance preflight는 신규 답변 `InitialStoryScreen`에만 있다.

legacy `recallAnalysisService`의 함수와 미장착 범용 account AI factory의 practice-analysis 분기는 코드와 합성 테스트에 남아 있다. 이것은 제품 기능·연습 과금 활성화나 그 승인의 증거가 아니다. 이번 요청에 따라 기존 미사용 계약은 제거하거나 활성화하지 않았고, 실제 연습의 새 호출/차감 연결도 발견되지 않아 production code를 변경하지 않았다.

## 합성 검증 결과

새 `tests/accounts/localPracticeAllowancePolicy.test.ts`는 free와 paid 각각에서 실제 임시 SQLite allowance ledger의 3회/33회를 모두 소비해 **잔여 0**을 만든다. 계정 vault를 실제 로컬 fixture에 연결하고, account Gateway binding이 있는 상태에서 제품 repository 경로로 읽기 10회와 말하기 2회를 완료한다. 같은 완료를 다시 저장해도 중복 기록되지 않는지 함께 확인한다.

결과는 두 경우 모두 다음과 같다.

- 읽기 10회·말하기 2회 로컬 저장 성공.
- Gateway credential/allowance 조회 0, fetch 0, 추가 allowance 변경 0.
- `practice_attempt_analyses` 생성 0.
- feature source guard로 연습·기록 화면이 미사용 recall AI나 allowance service를 import/호출하지 않음을 확인.

관련 7 suites / **73 tests PASS**, TypeScript PASS. 전체 offline 회귀는 **122 suites / 1,496 PASS / 2 의도된 online-only skips / 0 failures**다. 외부 요청·실계정·결제·유료 AI·개인 음성은 사용하지 않았다. [검증 JSON](../artifacts/verification-20261011/practice-policy-check-summary.json).

## 유료 갱신 기준 확인 — 기존 구현 유지

`verifySubscriptionResponse()`는 서버가 고정한 `com.justspeak.app` API 경로의 Publisher 응답을 사용한다. 단일 line item의 승인된 product/base-plan과 서버 계정의 `obfuscatedExternalAccountId`를 확인하고, 미지원 replacement/offer/prepaid/installment 및 허용되지 않은 test purchase를 거부한다. Firebase/server account session은 별도로 인증·재검증된다.

유료 기간 key는 **SHA-256(JSON([purchaseReference(token), lineItems[0].latestSuccessfulOrderId]))**다. account/product/base-plan/entitlement 검증은 이 key를 권한으로 쓰기 전 별도로 수행한다. eligible은 active/canceled/grace이면서 미래 expiry가 있고 검증이 신선할 때만 참이다. eligible 응답에 successful-order evidence가 없으면 allowance handler는 지급/ack 전에 fail closed한다.

`expiryTime`은 권한 종료·연장에 쓰지만 renewal identity가 아니다. 같은 key가 이미 있으면 ledger는 expiry/verification/eligible만 갱신하고 잔여를 초기화하지 않는다. RTDN `messageId`·notificationType·eventTime은 재조회 wake-up이며 충전 근거가 아니다. 배경 알림은 paid authority를 먼저 보류하고 Publisher 현재 상태를 재조회한다. authenticated status/allowance가 확인된 새 성공 기간을 한 번 조정한다.

기존 테스트 근거:

| 근거 | 확인한 동작 |
|---|---|
| `allowanceLedger.test.ts`의 mid-period upgrade/restore/grace test | 무료 2회 후 31/33, 추가 성공 후 30회. 같은 order의 grace expiry 연장·canceled 상태에서도 30 유지. 새 renewal key에서 33, 같은 key 재처리도 33 유지. |
| `billingLifecycle.test.ts` duplicate/out-of-order test | 중복 RTDN 후 재검증해도 32 유지. 현재 provider가 hold이면 차단. 새 successful order 확인 후 authenticated restore에서 33을 한 번 적용. |
| `accountBillingIntegration.test.ts` PENDING/failure 및 missing-evidence test | purchase PENDING은 paid 지급·ack 없음. provider outage/hold는 cached paid authority 차단. successful-order evidence 누락은 503이며 ack 없음. |
| `playPublisher.test.ts` 상태·계정·상품 검증 | PENDING/PENDING_PURCHASE_CANCELED/unknown은 eligible=false. 다른 계정·상품·base-plan, 만료/잘못된 응답은 거부. |

failed/pending order를 나타내는 별도 top-level `latestOrderId`를 renewal key로 읽는 코드가 없다. 따라서 그런 값이나 실패 알림만으로 새 33회를 지급하지 않는다. 이 확인은 코드와 합성 상태 검증이며 실제 Play 실패 결제·갱신의 실측은 아니다. **구매 pending**과 **이미 성공한 구매의 acknowledgement pending**은 다르다. 후자는 server-verified eligible successful order가 있을 때 acknowledgement 재시도를 처리한다.

공식 API에서도 `latestSuccessfulOrderId`는 해당 item의 최근 성공 order이며 미소유 item에는 없을 수 있다고 명시한다. [SubscriptionPurchaseLineItem](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2#SubscriptionPurchaseLineItem).

로그인/commerce/native gates와 운영 mount는 계속 꺼져 있다. 신규 계정 참여·약관, provider 상태 확인, 승인된 Publisher/SKU/RTDN·암호화/보존 및 staging/출시 작업은 기존 차단 상태를 유지한다.
