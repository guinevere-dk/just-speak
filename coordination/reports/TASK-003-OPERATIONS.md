# TASK-003 운영 경계와 삭제 절차

이 문서는 로컬 구현의 운영 전제와 미연결 범위를 설명한다. 실제 계정 삭제, Firebase 호출, Play 환불·취소, Render 배포, 운영 DB·키·백업 변경을 승인하지 않는다. TASK-003에서는 합성 임시 DB와 모의 제공자만 사용한다.

## 현재 실행 경계

`AccountDeletionExecutor`는 운영자 전용 내부 capability다. HTTP 관리자 경로, 자동 작업자, 실제 외부 증빙 adapter, 운영 실행 CLI는 연결하지 않았다. 사용자 API는 기존처럼 삭제 요청을 접수하고 상태를 반환한다. 요청 접수는 개인정보 파기 완료가 아니다.

실제 실행에는 다음 모두가 필요하다.

1. 운영자가 별도로 승인한 실행 권한과 대상 요청 ID.
2. 독립적인 법정 보존 키 및 기존 저장소의 무결성 확인. 다른 저장소의 키를 재사용하지 않는다.
3. 모든 API·RTDN·소모 재시도·AI 정산·TTL 정리·로그인 교환 작업자의 중단과 진행 중 작업 배출을 보장하는 `exclusiveWriterLease`. 다른 프로세스와 복구 작업도 포함한다. 프로세스 내부의 `true` 또는 빈 함수는 실제 운영용 잠금 구현이 아니다.
4. 실제 승인 저장소와 외부 시스템을 조회하는 `AccountDeletionExternalCapability`. 입력된 SHA 문자열이 실제 자료와 일치하고 승인자·계정·요청·원본 digest에 결속됐는지 adapter가 확인해야 한다. 해시 형식 검사만으로 자료의 실재나 법적 유효성이 입증되지 않는다.
5. 원본 inventory에 맞춘 거래별 승인과 전체 외부 범위의 최근 증거. 필요한 자료가 없으면 실행하지 않는다.

서비스가 쓰는 DB와 운영자가 검사한 DB가 동일한지, 숨은 복제본·작업자가 없는지도 운영 검토 대상이다. 이번 코드만으로 분산 잠금이나 외부 파기를 구현했다고 주장하지 않는다.

## 자료별 처리 범위

| 자료 | 로컬 처리 및 보존 경계 |
| --- | --- |
| accounts / account_sessions | Firebase issuer·UID, billing binding, 세션 해시 및 계정 행 삭제. 원래 issuer·UID의 SHA를 요청 journal에 결속하여 다른 UID 삭제 차단. |
| install_state / exchange_requests | 장치 공유 기록이므로 계정 하나만 보고 일괄 삭제하지 않음. `accounts-shared-install` 증거에서 귀속·남은 자료 처리 확인 필요. |
| account-ai | 결과 암호문, 흐름·단계·만료·정산 journal 삭제. open/review/unapplied/incomplete 또는 검증 불가 결과가 있으면 차단. 정산 journal과 양쪽 원장의 실제 상태·결과 영수증도 대조하여 DB 복원 시점 불일치를 차단. AI 성공 영수증은 법정 거래 증빙과 별개. |
| ai-reports | 대상 계정의 HMAC 연결과 신고 본문 암호문 삭제. 본문을 법정 보존 DB로 복사하지 않음. |
| account-service | 동의·연령·보호자 허락 진술 삭제. |
| credit-packs | 구매·사용·소모·수신함 전체 건수/해시 검증. 구매 토큰 암호문, 원본 계약, 작업·계정 행 삭제. 재지급 차단용 구매 참조 해시 tombstone 유지. |
| allowances | 모든 과거 기간·작업 확인. 유료 기간은 별도 count/hash 포함. 종료 전 유료 기간·reserved 작업 차단. 계정별 기간/작업 삭제 후 구매 해시의 wildcard tombstone 유지. 만료는 법적 종결 증거가 아님. |
| subscriptions | 모든 bound/unbound 검증 ticket·snapshot 확인. 진행 중, 검증 미완료, 미승인 소모, 유효 구독 차단. token 암호문·연결 제거 후 구매 해시 tombstone 유지. |
| legal-records | 승인된 최소 거래 필드와 범주별 종결 증거만 별도 암호화 보존. 계정 내부 ID는 암호문 안, 인덱스는 보존 키 기반 HMAC. UID·이메일·토큰·세션·녹음·노트·AI 전체 본문은 이관하지 않음. |
| account-deletions | 재개용 요청·lease·원본/목적지 해시·단계·외부 증빙 참조만 유지. 미완료 요청은 제거하지 않으며 완료 24시간 뒤 journal과 요청을 함께 정리하는 기존 보안 이력 정책 적용. |
| 로그인 차단 기록 | 기존 UID의 단방향 해시를 기존 24시간 동안 유지. 원본 UID가 아니며 구매 tombstone과 목적·수명이 다름. |
| gateway / 과거 평가·quality / exports | 과거 전사·AI 결과와 장치 연결 자료가 있을 수 있음. 이번 executor가 자동 삭제하지 않음. `legacy-gateway-exports` 증거 필요. |
| operations.sqlite | 현재 스키마는 수치 집계·비용·중복 방지 해시이며 직접 account/UID/email/AI 본문 열 없음. 원본 로그·백업까지 없다는 의미는 아니므로 `operations-logs` 증거 필요. |
| Firebase / Google / Render / OpenAI / 백업 | 실제 제공자·호스트·오프라인 사본과 각각의 보존·파기 결과를 별도 확인해야 함. 로컬 DB 삭제나 WAL 정리가 외부 사본 삭제를 입증하지 않음. |
| 개인 기기 녹음·노트 / 사용자 백업 | 자동 삭제하지 않음. 사용자가 별도 관리한다는 기존 고지 유지. |

## 거래·보존 승인

원본은 페이지 제한 없이 계정별 모든 행을 읽는다. 범위별 count/hash와 구매별 최소 projection의 hash를 결속한다. `credit_recoveries`에는 미지급 구매의 계정 귀속 열이 없으므로 **소유자를 알 수 없는 수신함 행은 다른 계정 것이라고 추정하지 않고 차단**한다. 먼저 정상 복구·귀속 확인을 해야 하며 삭제 기능이 임의로 수신함을 비우지 않는다.

미사용 유료 횟수, 환불 부채, reserved AI 작업, 미소모 구매, pending recovery, 미완료 구독, 미종결 금전 의무·분쟁이 있으면 파기를 진행하지 않는다. 이 기능은 횟수 소멸, 환불, 구독 취소를 대신 실행하지 않는다.

거래마다 contract / payment_supply / withdrawal / complaint 네 범주의 보존 또는 비적용 판단을 명시해야 한다. 각 판단에는 승인·증거 참조가 필요하다. 보존 판단에는 실제 발생 시각과 별도의 확인된 시작 시각을 제공한다. 구매 시각, 만료 시각 또는 오늘 날짜로 종결을 자동 추정하지 않는다. 이미 보존 기간이 지난 기록의 처분은 별도 승인 경로가 필요하며 새 시작일로 연장하지 않는다.

현재 설정의 5년·3년·6개월은 기존 구성값이다. 법률 적용·보존 시작 사건·최소 기록 범위·개인정보처리방침의 적합성은 별도 운영/법률 검토가 필요하다. 이 문서는 법적 완결성 판정이 아니다.

일회성 구매의 최소 projection은 정규 주문 번호, 상품/횟수, 원래 약관 버전·약관 hash, 구매 완료·기록 시각, 소모·사용·철회 상태 등을 포함한다. `catalogPriceKrw`는 상품 목록 가격이며 실제 청구 금액이나 세금 영수증을 증명하지 않는다. 실제 결제/환불 영수증, 약관 원문의 승인된 버전 매핑 등 원본에 없는 필수 자료는 외부 증거 저장소에서 보존·검증해야 한다. 필요한 증거가 없으면 승인하지 않는다.

## 외부 증거와 단계

`accounts-shared-install`, `legacy-gateway-exports`, `operations-logs`, `provider-records`, `backups-snapshots`, `writer-quiescence` 여섯 범위를 빠짐없이 확인한다. 자료 hash, 승인 hash, 확인 시각과 erased / not-present / retained-legally 판단이 필요하다. 미래 시각과 24시간보다 오래된 증거는 거부한다. retained-legally는 해당 자료의 최소화·근거·기간 승인이 실제로 확인됐다는 뜻이어야 한다. 알 수 없음은 성공 상태가 아니다.

| 단계 | 실패와 재개 |
| --- | --- |
| inventory·승인 확인 | 미충족 시 원본·신원 무삭제. |
| 별도 보존·read-back | 원본과 정확한 범위·건수·hash를 대조. 일부 기록 후 실패해도 원본 유지, 동일 기록 멱등 재개. |
| manifest 저장 | 원래 UID hash, 개인 자료 digest, 거래 replay guard, 외부 승인 참조를 영속 기록. |
| 세션/계정 차단 | 계정 폐기 상태 재확인. 의도적인 폐기 시각 두 필드를 제외한 원본 digest로 새 세션/연결 변경 탐지. |
| Firebase 신원 삭제 | 원래 UID만 허용. ACK 손실 시 동일 UID 재시도, `auth/user-not-found` 성공 처리. 다른 오류는 미완료. |
| 저장소별 삭제 | 작업 전 started, checkpoint 성공 후 done. 원본이 이미 빈 경우만 중단 후 재개 허용. 새 자료·digest 불일치는 차단. |
| 최종 대조 | 모든 대상 계정 행 0, 법정 기록 read-back, 구매 tombstone 존재, 외부 최종 증거를 다시 확인. |
| 완료 기록 | 모든 필수 단계와 외부 영수증이 있어야 완료. 이후 요청의 중복 실행은 같은 완료 영수증 반환. |

다중 SQLite와 Firebase는 단일 트랜잭션이 아니다. 후반 실패 시 신원 또는 일부 자료가 이미 삭제됐을 수 있으며, 그 상태에서 요청은 requested로 남고 같은 manifest로 이어간다. UID·승인·원본이 바뀌거나 증거가 소실되면 자동으로 새 계획을 만들지 않는다. 기존 journal을 지워 재시도하거나 다른 계정으로 대체하지 말고 수동 조사 후 별도 지시를 받는다.

SQLite WAL의 busy reader는 강제 종료하지 않는다. checkpoint 실패 시 완료로 처리하지 않는다. `secure_delete`·WAL 정리는 현재 파일 범위이며 디스크 snapshot·복제본·외부 백업의 물리 파기를 보장하지 않는다.

## 운영 적용 전 미완료 사항

- 실제 법률/운영 승인과 외부 증빙 adapter, 배타적 작업자 중단·배출 절차 구현 및 검토.
- 실제 제공자·구매/환불/분쟁·백업/공유 장치·과거 gateway/exports 자료 범위와 증거 확인.
- 장애·복원 시 journal, 법정 보존 DB, 구매 tombstone을 함께 유지하는 복구 절차. 삭제 전 snapshot만 독립 복구하면 재지급·자료 복원을 일으킬 수 있음.
- 운영 키 분리·접근 권한·키 복구·보존 만료 실행, tombstone 수명 및 완료 journal 보관 기간의 운영/법률 검토.
- 실제 운영 적용과 고객 삭제는 새 명시적 지시가 필요하다. 현재 배포 및 실제 삭제 결과는 없음.

로컬 검증은 `npm run workspace:check`, `npx tsc --noEmit`, 삭제·보존·결제·정산 Jest 합성 테스트로 수행한다. 테스트 통과는 외부 증빙 승인 또는 운영 파기 완료를 뜻하지 않는다.
