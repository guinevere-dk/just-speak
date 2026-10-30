# TASK-003 결과보고서

- 상태: **REVIEW — 로컬 구현·합성 검증 검토 요청**
- 작성: Codex, 2026-10-30 (Asia/Seoul)
- 구현 커밋: **0871dfa4bef391cfc0ec69651d2a7490821929f0**
- 작업 브랜치: `codex/isolated-learning-transfer`
- 동기화 시작 커밋: `b5486fe6dcd4b84f42ff4438e0633eda009fa23f`
- 지시서: [TASK-003](../tasks/TASK-003.md)
- 운영 절차·상세 인벤토리: [TASK-003-OPERATIONS.md](TASK-003-OPERATIONS.md)
- 전체 테스트 증거 목록: [TASK-003-TESTS.json](TASK-003-TESTS.json)
- 권장 모델: GPT-6 Astra / Ultra. 실제 세션 모델·추론 수준은 제공된 런타임 정보로 확인하지 못했다. 해당 모델을 지정한 추가 검토자 생성은 세션 에이전트 한도로 실패했다. 권장 모델로 실행·독립 검토를 완료했다고 주장하지 않는다. 기존 협업 에이전트로 저장소 감사와 코드 상호 검토를 수행했다.
- ChatGPT 최종 검토: 대기. Codex는 PASS/REWORK를 결정하지 않았다.

## 구현 결과

유료 이력이 있다는 이유만으로 일괄 차단하던 실행기를, 거래·정산·법정 보존·외부 범위의 증거가 모두 확인된 경우에만 이어가는 운영자 전용 경로로 변경했다. 무료 계정도 명시적 외부 증거와 작업자 중단 조건을 요구한다. 사용자 HTTP 요청은 기존처럼 접수/상태 조회만 제공한다.

이 구현은 **실제 운영에 연결하지 않았다**. 실제 고객/테스터 계정, Firebase Admin 삭제, Google Play 구매·환불·취소, Render 배포·운영 DB/키, 유료 AI 및 개인 학습 자료는 조작하지 않았다. 실제 운영 개인정보 파기나 법적 완결성을 보고하는 결과가 아니다.

### 거래와 보존 검증

- 구매·과거 allowance·구독의 전체 원본 행을 읽어 범위별 건수와 SHA256을 기록한다. 페이지 제한 조회를 재사용하지 않았다. 유료 allowance 기간은 별도 범위로 집계한다.
- 구매 토큰/전체 계약/AI 본문을 이관하지 않는다. 정규 주문 번호·상품·횟수·약관 버전/hash·목록 가격·구매/기록 시각·소모/사용/철회 상태 등 허용된 필드만 별도 암호화 보존한다. 인식하지 못하는 계약 형식은 추정하지 않고 차단한다.
- 거래마다 contract/payment_supply/withdrawal/complaint 네 범주 각각의 보존 또는 비적용 승인과 증거를 요구한다. 구매·만료 시각만으로 종결을 추정하지 않는다. 보존 발생/시작 시각을 별도로 검증한다.
- 원본 거래 건수·결정적 ID·projection hash와 목적지의 범주별 기록을 대조한다. 이관 후 및 최종 완료 전에 계정별 read-back으로 내용 hash를 검증한다. 누락·변조·다른 계정·키 불일치·만료된 증거는 진행할 수 없다.
- 미사용 구매 횟수, 환불 부채, reserved 작업, 소모/복구/구독 검증 대기, 귀속 불명 수신함, 미종결 의무·분쟁은 차단한다. 환불이나 남은 횟수 소멸을 수행하지 않는다.
- AI 정산 journal의 완료 표시를 실제 두 원장의 상태·결과 영수증과 대조한다. 서로 다른 DB 복원 시점에서 생기는 누락/해제/영수증 불일치도 차단한다.

### 삭제와 재개

- 삭제 요청 DB에 manifest, 원래 UID의 SHA, 개인 자료 digest, 외부 승인 참조, 저장소별 started/done 단계를 영속 기록한다. 원본 이메일·UID·토큰·세션·AI 내용은 이 journal에 기록하지 않는다.
- 모든 API/RTDN/정산 등 작업자가 중단·배출됐다는 배타적 실행 capability를 요구한다. 계정과 세션을 폐기하고 재시도 때도 같은 차단을 재적용한다. 새 세션·billing binding 변경은 digest로 감지한다.
- Firebase의 원래 issuer/UID만 삭제하도록 결속한다. ACK 손실 후 같은 UID로 재시도하며 `auth/user-not-found`만 멱등 성공으로 처리한다. lease 변경·다른 UID·권한 오류는 완료 처리하지 않는다.
- 계정별 AI 결과/신고/동의와 불필요한 원장·구매 토큰·수신함·계정 연결을 제거한다. 저장소별 트랜잭션과 checkpoint 후 단계를 기록하므로 중간 실패는 동일 manifest로 재개한다. busy WAL reader를 강제 종료하지 않는다.
- 구매 hash tombstone을 유지하고 최종 검증에서도 존재를 확인한다. 삭제 후 늦은 RTDN이 토큰 수신함을 재생성하거나 새 계정으로 과거 구매를 재지급하지 못한다.
- 모든 대상 행이 0이며 보존 기록·tombstone·최종 외부 영수증이 확인된 경우만 complete를 허용한다. 일부 삭제 후 실패는 requested로 남아 실제 부분 진행을 보존한다.
- 스키마 변경: `account-deletions.sqlite` v1→v2의 재개 journal, `subscriptions.sqlite` v1→v2의 구매 hash tombstone. 기존 행을 보존하는 추가 마이그레이션이다. 다른 관련 DB 스키마 버전은 유지했다.

## 보존·삭제·미확인 분류

| 구분 | 확인된 로컬 처리 | 별도 확인 경계 |
| --- | --- | --- |
| 계정·세션 | UID/billing binding/세션 해시·연결 삭제 | 공유 install/exchange 기록의 귀속과 처리 |
| AI 결과·신고·동의 | 미정산 차단 후 대상 계정 자료 삭제 | 외부 제공자·지원 시스템 사본 |
| 결제 원장·수신함 | 최소 거래 이관 후 계정·원본 token·계약·작업 삭제 | 실제 결제/환불/분쟁/주문 종결 증거 |
| 재사용 차단 | 구매 참조 hash tombstone 유지 | 복원 시 tombstone 유실 방지·보관 수명 검토 |
| 법정 저장소 | 분리 키 암호화, owner HMAC, 범주별 승인·read-back | 법률 적용, 실제 청구 증거, 약관 원문 매핑, 기간/시작 사건 승인 |
| 요청 journal | 단계·hash·외부 증거 참조, 완료 24시간 후 정리 | 실제 운영 감사 보관 정책 적합성 |
| gateway·quality·exports | 과거 전사/AI 본문 가능성을 확인, 자동 일괄 삭제 안 함 | 실제 귀속·존재·파기/보존 증거 |
| operations | 현재 수치·비용·중복방지 hash 스키마에 직접 계정 열 없음 | 원본 로그·호스트 snapshot/백업은 별도 |
| 개인 녹음·노트·사용자 백업 | 보존, 자동 삭제하지 않는 고지 유지 | 사용자 관리 |

상세 범위와 단계별 실패 대응은 운영 문서에 기록했다. 개인정보처리방침과 삭제 안내는 무료 월 3회·일회성 5/15/30회권·자동결제 없음에 맞췄다. 과거 구독의 취소·환불 절차를 구분했고 무조건 환불이나 외부 파기 보장을 추가하지 않았다. 시행일/법정기간 값은 새 법률 결론을 내리지 않고 유지했다.

## 검증

| 검증 | 결과 |
| --- | --- |
| `npm run workspace:check` | 지정 경로/브랜치, 1.1.8(87), release82 계보 확인 |
| `npx tsc --noEmit` | 통과 |
| 핵심 삭제/보존/inventory/원장 4 suites | **101 tests 통과** |
| 분할 전체 Jest | **249 파일 확인, 248 suites 통과, 온라인 전용 1 suite 제외** |
| 전체 테스트 수 | **2,822 통과 / 0 실패 / 온라인 전용 2 제외**, 누락 파일 0 |
| `git diff --check`, staged diff 검토 | 통과, 지정 범위 20개 파일만 구현 커밋 |

전체 실행은 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <12개 파일> --json --outputFile=...`, `NODE_OPTIONS=--max-old-space-size=4096`로 분할했다. batch 002는 기존 Windows 프로세스 종료 예외 `3221226505`로 결과 JSON 없이 중단됐다. 해당 12개 파일을 batch 003~014에서 개별 재실행해 모두 통과했다. 총 프로세스 시도 33회이며 **단일 프로세스 전체 실행 성공으로 기록하지 않는다**. 파일별 최종 결과, 모든 묶음, 로그 hash는 TESTS.json에 있다. 원본 로컬 로그는 Git 제외 `artifacts/task-003`에 보존했다.

검증 도중 제한된 실행 환경의 localhost 연결 및 link 생성 검사에서 EACCES/EPERM이 발생해 해당 로컬 검증 권한으로 재실행했다. 최종 전체 결과에는 미해결 실패가 없다. 온라인 capability 테스트는 이번 작업의 외부 API 금지 범위에 따라 실행하지 않았다. 의존성·Expo·네이티브 빌드 입력 변경이 없어 별도 Expo 진단/앱 빌드/배포는 하지 않았다.

합성 검증은 무료 삭제 회귀, 종결 유료 이관/삭제, 12개 단계의 예외 주입과 요청 저장소 재열기, 같은 UID 재시도·provider not-found, lease 경합/만료, busy WAL, 다른 계정·로컬 파일 보존, 미사용 잔액·불명 수신함·누락/변조/키 오류·외부 범위 누락 차단, DB 복원 시점 불일치, 삭제 후 RTDN/구매 재사용 차단을 포함한다. 실제 운영 프로세스 강제 종료나 실제 Firebase/백업 파기를 시험한 것은 아니다.

## 미완료 및 운영 전 필수 확인

1. 실제 외부 증빙 adapter와 배타적 작업자 중단·배출 구현은 **미연결**이다. 내부 capability의 SHA 형식 검사만으로 실물 증거/승인/외부 파기를 입증할 수 없다. 빈 callback·형식만 맞춘 값으로 운영 실행을 승인하면 안 된다.
2. 현재 5년/3년/6개월 구성값의 법규 적용, 최소 필드, 종결 사건, 시작 시각, 법정/비적용 판단, 공유 장치·gateway·로그·제공자·오프라인 백업/스냅샷 범위를 운영/법률 담당자가 확인해야 한다.
3. `catalogPriceKrw`는 실제 청구 금액 증빙이 아니다. 원장에 없는 실제 결제/환불 영수증과 약관 원문 버전 매핑 등 필요한 외부 법정 자료를 검증해야 한다. 구형 미인식 계약은 차단되며 자동으로 보존 자료를 만들어 내지 않는다.
4. 원장·정산·법정 저장소·삭제 journal·tombstone을 함께 복구하는 절차, 키 분리/복구·접근 권한, 만료 실행과 보관 수명 검토가 필요하다. WAL 정리만으로 과거 백업의 물리 파기를 보장하지 않는다.
5. 실제 고객/테스터 삭제·운영 배포·Firebase/Play/Render 변경은 이번 결과에 포함하지 않는다. 별도 명시적 지시와 객관적 운영 증거 없이 활성화하지 않는다.

위 미완료 항목은 실제 운영 활성화 조건이다. 이번 REVIEW 대상은 증거가 없으면 진행하지 않는 내부 경로와 그 로컬 합성 검증이며, 실서비스 개인정보 삭제 성공이나 법적 승인 요청으로 대체하지 않는다.

## 변경 파일

- 새 구현: `src/server/accounts/accountDeletionEvidence.ts`
- 삭제/조회/재개: `accountDeletionExecutor.ts`, `accountDeletionRequests.ts`, `accountAiResults.ts`, `sqliteAccountStore.ts`, `aiReports.ts`, `accountServiceParticipation.ts`
- 결제/재사용 방지: `allowanceLedger.ts`, `creditPackLedger.ts`, `creditPackService.ts`, `subscriptionStore.ts`
- 공개 안내: `src/config/accountDeletion.ts`, `src/config/privacyPolicy.ts`
- 새 테스트: `accountDeletionEvidence.test.ts`, `accountDeletionInventories.test.ts`, `billingAccountErasure.test.ts`
- 기존 테스트 보강: `accountDeletion.test.ts`, `accountDeletionUi.test.ts`, `privacyPolicyRoute.test.ts`
- 운영 문서: `TASK-003-OPERATIONS.md`
- 보고 커밋: 본 결과보고서, `TASK-003-TESTS.json`, `coordination/CURRENT.md`
