# RELEASE-004-PUBLIC-CAPACITY-12 / REVIEW

2026-11-09 KST. **BLOCKED — 제품 통합 미완료. PRODUCTION_NO_GO / AAB_READY=false.**

최신 지시서를 읽고 코드 기준의 보호 계약을 비교했다. 협업 브랜치와 08 후보의 안전한 결합을 이번 작업에서 입증하지 못해 제품 코드 변경 전에 중단했다. 이 결과는 가입 승인·대기열·관리자 API 구현 완료를 충족하지 않는다. 소스 차이가 기술적으로 해결 불가능하다는 판정도 아니다.

## 적용한 중단 조건

지시서의 추가 안전 불변 조건은 “서버 코드 기반이 별도 08 후보 SHA에만 존재하고 현재 브랜치와 안전하게 결합할 수 없으면 무단 merge/cherry-pick으로 대체하지 말고 보고한다”라고 정한다. 동기화한 협업 기준은 `9baf05b60ee5f35400ea899d4862aae4c0792ddb`, 별도 제품 후보는 `e040fe2240a8167e478e4b2b7ac23bcada154d6b`다. 공통 조상은 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`이며 서버 39개 파일이 다르다. 차이의 개수만으로 중단하지 않고 아래 실제 계약 차이를 확인했다.

| 경계 | 협업 기준과 08 후보의 차이 | 필요한 통합 검증 |
| --- | --- | --- |
| 삭제된 구매 복구 | 협업 `creditPackLedger.discoverPurchase`는 `purchaseBlocked` 확인을 transaction 안에서 수행한다. 08 후보의 같은 메서드는 이 검사 없이 recovery inbox에 INSERT한다. | 이미 삭제·회수된 구매가 재로그인·RTDN/restore 중 다시 수집되지 않는지 보존 검증 |
| 유료 삭제 원장 증거 | 협업 ledger의 `deletionInventory`·`eraseRetainedAccount`와 account store의 source digest가 08 후보의 해당 클래스에 없다. 08에는 별도 paid deletion journal/safety 설계가 있어 두 계약의 대응을 확정해야 한다. | 원장별 증거 범위·미사용 잔액·환불 부채·보류 작업·삭제 단계의 대응 및 오래된 복원 처리 |
| 유지보수 writer | 협업 server에는 `LocalMaintenanceQuiescence`와 `withMaintenanceWriter` 연결이 있다. 08 후보 server에는 해당 연결이 없고 별도 recovery generation/witness가 있다. | 새 admission transaction과 기존 timer·RTDN·잔액 writer가 같은 HOLD/복구 경계를 따르는지 검증 |
| PUBLIC 비용/상품 | PUBLIC 비용 구현은 별도 08 후보에 있다. `publicCostConfig`는 `VERORY_BILLING_MODEL=credit-packs`를 `PUBLIC_PRODUCT_CONFLICT`로 거부한다. `createAccountVerificationServer`도 PUBLIC에서 creditPacks dependency를 거부한다. | 비구독 5/15/30 정책을 허용하면서 비용 권한·새 가입 HOLD·테스트 구매 거부를 유지하는 분기 |

기존 지시서가 횟수권 분기 수정은 허용하므로 이 설정 충돌 하나만으로 전체 구현이 불가능하다고 판단하지 않았다. 우선 확정해야 할 항목은 서로 다른 유료 삭제·복구·writer 계약을 보존하는 구현 기준이다. 08 파일을 현재 소스에 덮어쓰거나 현재 삭제 계약을 생략한 후보를 완성품으로 제출하지 않았다.

## 실제 검증

소스 계약 확인 코드 커밋은 **`634ebbfe72bc57fe481a738aa953d06f6fc2528a`**다. 제품 코드 구현 커밋은 없다. [재현 코드](RELEASE-004-PUBLIC-CAPACITY-12-CONTRACT-CHECK.cjs).

```powershell
node --check coordination/reports/RELEASE-004-PUBLIC-CAPACITY-12-CONTRACT-CHECK.cjs
node coordination/reports/RELEASE-004-PUBLIC-CAPACITY-12-CONTRACT-CHECK.cjs
npm run workspace:check
```

- 구문 검사 PASS, 소스 계약 assertion **8/8 PASS**. 2건은 고정 SHA의 실제 `publicCostConfig`를 transpile해 실행했다. 예산 파서는 합성 의존성으로 바꿔 billing mode 조건만 분리했고, credit-packs의 오류와 subscription/sales-off 대조군의 반환을 확인했다. 실제 PUBLIC 예산 통과 시험은 아니다.
- 나머지 6건은 두 고정 SHA의 구매 복구 guard·원장 증거 메서드·maintenance 연결 유무를 확인했다. 전체 동작 동등성·회귀 안전성을 입증하지 않는다.
- workspace 검사 PASS, 앱 1.1.9(88), v82 계보 확인. 제품 TypeScript 전체 검사와 제품 API/SQLite 동시성 테스트는 미실행이다.
- 최초 fetch는 sandbox의 `.git/FETCH_HEAD` 쓰기 제한으로 실패했다. 승인된 실행으로 fetch한 뒤 깨끗한 트리에서 3개 원격 커밋을 ff-only로 반영했다. 코드 후보 worktree는 e040fe2에서 깨끗한 상태였다.

## 인수 기준의 현재 상태

| 요구 | 상태 |
| --- | --- |
| 단일 영속 승인·pending·동시 2/10/100 요청·동일 UID 재진입 | NOT_IMPLEMENTED / NOT_RUN |
| 제품 관리자 GET/PATCH, 최근 인증·RBAC·감사 원자성·500↔501 | NOT_IMPLEMENTED / NOT_RUN |
| checkout 사전 승인과 결제 후 RTDN/기존 구매 복구 race | NOT_IMPLEMENTED / NOT_RUN |
| 신규 무료 지급·AI reserve gate·stale snapshot HOLD | NOT_IMPLEMENTED / NOT_RUN |
| PUBLIC 횟수권 분기와 Gateway 독립 과금 차단 통합 | BLOCKED / 기존 08 보호 코드 보존 |
| 공개 body/header/번들 내부 수치 비노출 | 제품 변경 없음, 새 제품 인수 시험 NOT_RUN |
| 공급자 실제 Admin REST 및 한도 WRITE·원복 | 기존 NOT_TESTED 유지 |

11에서 관측한 Account 기록 5개, Firebase 월 활성 6, 5회권 지급 1건과 미사용 유료 5회는 서로 다른 집계다. 승인 좌석·고유 사람·Play 정산은 UNKNOWN이며 이를 마이그레이션 초기값으로 사용하지 않았다. 이번 운영 DB 재조회는 0회다. 월 무료 3회와 기간 없는 5/15/30회권 정책, 비활성 monthly-33 기록을 유지한다.

## 재개를 위한 가장 작은 결정

**현재 협업 기준을 원본으로 삼는 별도 통합 후보에서, 08 PUBLIC 비용 경계를 선택적으로 이식하고 기존 삭제·복구·maintenance 계약을 함께 보존하는 범위를 먼저 확정하는 방안**을 권고한다. 전체 병합 대신 위 네 경계의 대응표와 회귀 검증을 먼저 완료한 뒤 그 후보에 이번 admission을 연결한다. ChatGPT의 REWORK 지시에는 기준 SHA와 이 계약 조정 범위를 명시하면 된다. 새 TASK를 발행하지 않았다.

## 보존과 저장공간

이번 생성물은 공식 보고서와 재현용 소스 검사 파일뿐이며 C등급 검토 증거로 보존한다. 신규 DB·빌드 캐시·패키지 설치·전체 복사본·백업을 만들지 않았다. 기존 원본/캐시의 전체 재귀 스캔은 수행하지 않았고 같은 범위의 직전 저장량 측정이 없어 증감 비교는 불가다. 파일 삭제 0건이며 새 보고서 파일의 논리 크기는 Git 제출 전 metadata로 확인한다.

모델은 GPT-6 Astra이며 추론 등급의 별도 확인값은 없다. 운영 DB/키/개인자료 조회·변경, 외부 서비스 호출·한도 변경, 유료 AI·실결제·Play/Render 배포·Android 빌드·서명·기기 작업은 모두 0회다. signed AAB 0/1, release graph 0/1, TASK-026/028 및 Track B HOLD를 유지한다. 결과를 REVIEW로 제출하고 원격 SHA 대조 후 종료한다.
