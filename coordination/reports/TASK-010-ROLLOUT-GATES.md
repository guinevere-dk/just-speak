# TASK-010 — 운영 전환 승인용 순서와 중단 기준

**PRODUCTION_GO=false / PRODUCTION_NO_GO**. 2026-10-31 작성. 이 문서는 실행하지 않는 runbook이며 배포·환경 변경·데이터/키 조회·실거래 승인이나 실행 명령이 아니다. 이번 작업은 Git 자료/새 합성 DB만 다룬다. 최종 PASS/REWORK는 ChatGPT가, 실제 시행 여부는 별도 권한을 가진 사용자·운영/법률 담당자가 결정한다.

## 기준을 먼저 고정한다

| 증거 종류 | 기준 | 이 증거가 보장하지 않는 것 |
| --- | --- | --- |
| 이전 제공자 직접 관찰 | [TASK-009 Render 검토](TASK-009-RENDER-REVIEW.md): 10-31 ChatGPT가 service `srv-db9j7ndg1s2s738ts8mg` / `just-speak-account-verification`, Live `dep-dbfu8uh42hec73d11e2g`, deploy commit `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, autoDeploy off를 읽음 | TASK-010에서 재조회하지 않음. Node 실제 patch·DB·여유 공간·가용성·복구 성공 미확인 |
| 이전 Play 관찰 | [TASK-009](TASK-009-LIVE-OBSERVATIONS.md): Alpha87 제공, 최고87, 세 상품 활성 buy/KRW 가격 일치, monthly-33 비활성, 결제 계정 긴급 경고 | 현시점 실거래 가능/정산 정상·경고 해소·88 예약 보장 아님 |
| Git 산출물 직접 감사 | [LIVE-TO-CANDIDATE](TASK-010-LIVE-TO-CANDIDATE.md), [ARTIFACT](TASK-010-ARTIFACT.json) | 배포 Git commit, 원본 sourceRevision, manifest artifactId를 구분. 로컬 Git tree 일치가 실행 중인 프로세스/데이터의 검증은 아님 |
| 이번 합성 리허설 | [MIGRATION-REHEARSAL](TASK-010-MIGRATION-REHEARSAL.md) 및 회귀/생성 JS 검사 | 실제 고객 파일·동일 운영 키·Linux 권한·외부 거래/삭제 watermark를 대신하지 않음 |

`deploy/account-verification/README.md`의 초기 새 서비스 생성 안내는 역사적 bootstrap 설명이다. 이미 존재하는 위 계정 검증 서버를 전환할 때 새 서비스·새 키·새 원장을 임의 생성하는 지시로 사용하지 않는다. `just-speak-beta-gateway`나 다른 workspace를 대신 배포하지 않는다. GitHub 협업 브랜치 push는 자동 배포 off인 별도 배포 브랜치에 대한 운영 실행이 아니다.

## 모든 writer의 실제 배출을 입증해야 한다

현재 코드에 전역 maintenance fence를 새로 구현하거나 연결하지 않았다. 아래는 확인해야 할 소유자/쓰기 경계의 목록이며, 현재 운영에 검증된 pause/resume API가 있다는 주장이 아니다.

| writer/외부 경계 | 실제 코드 근거 | 정지·보존 증거의 조건 |
| --- | --- | --- |
| 설치 bootstrap·로그인·세션·참여·admin | `accounts/accountVerificationRuntime.ts`, `accounts/accountVerificationServer.ts`, gateway/account/admin handlers | 새 요청 유입 차단뿐 아니라 진행 중 요청과 admin/지원 작업도 종료 확인. gateway/accounts/participation/operations 보존 |
| 구매 검증·RTDN·소모/ack 재시도·void 조회 | `billing/creditPackService.ts`, `accounts/accountGatewayComposition.ts`, `billing/billingLifecycle.ts`, `accountVerificationServer.ts`의 processor/listening tick | 외부 제공자 응답 대기와 진행 중 원장 commit까지 배출. 이미 받은 구매/inbox/소모 대기/환불 증거를 버리지 않음. push 중단 시 재전달/보존 정책을 별도 검증 |
| AI 전사·생성·최종 결과·복구·정산 | `accounts/accountAiRoutes.ts`, `accountAiSettlement.ts`, `accountAiResults.ts`, server listening/60초 tick | 신규 dispatch 중단과 이미 보낸 provider 요청의 불명 상태를 구분. 예약·유예·결과·정산 영수증 보존; timeout만으로 환급/재호출 금지 |
| TTL 정리 | `accountVerificationServer.ts`: reports, results, accounts, deletions, sales cleanup | 타이머와 읽기 API의 lazy purge까지 배출. 24시간 journal 부재를 삭제 이력 부재로 해석하지 않음 |
| 삭제 작업·운영 정산 CLI | `accountDeletionExecutor.ts`, `scripts/reconcileAccountAi.ts` | 별도 실행 capability/작업자도 확인. candidate에 파일이 있거나 HTTP listener가 닫혔다는 이유로 자동 중단되었다고 가정하지 않음 |
| snapshot/키/법정 보존 | `statutoryRetention` 관련 저장소와 TASK-004 helpers | 테스트 write lock은 실제 분산 fence가 아님. 외부 백업/법정/삭제 adapter까지 범위와 완료 영수증 필요 |

`runAccountVerification.ts`와 `gracefulShutdown.ts`는 SIGINT/SIGTERM에서 HTTP server.close 후 저장소를 닫고 종료하며 5초 제한을 둔다. 이는 일반 요청 종료 경로다. 외부 RTDN·백그라운드 retry·타 프로세스·운영자 작업까지 배출되었다는 서명된 전체 fence 증거가 아니다. ready=false/health200/단일 인스턴스도 전체 DB의 일관된 시점을 보장하지 않는다.

특히 `accountVerificationConfig.ts`는 adaptive AI 모드에 closed-beta/ai-approved 및 판매 활성 조건을 요구한다. 판매만 0으로 바꾸거나 bootstrap으로 바꾸는 조합은 안전한 maintenance 설정이라고 보장되지 않으며 시작 자체가 거절될 수 있다. **실제 적용 전 승인된 조합의 오프라인 config 검사와 별도 전체 writer 배출 수단이 필요하다.** 이번 리허설은 그 수단이 구현됐다고 주장하지 않는다.

## 순차 전환 계획 — 각 단계의 증거가 없으면 다음 단계 금지

| 순서 | 담당 / 필요한 별도 승인 | 실행 전 필요한 입력·확인 | 종료 조건 / 실패 시 보존 |
| --- | --- | --- | --- |
| 0. 변경 범위 잠금 | 운영 책임자·사용자 | 대상 workspace/service/deploy, 변경창, 담당/연락/복구 책임자, 후보 source/deploy/artifact 식별자, 허용 작업을 기록. 그 시점의 제공자 메타데이터를 다시 확인 | 서비스/커밋이 달라지면 중단하고 새 비교. 문서/합성 PASS로 대상 변경 승인 금지 |
| 1. 결제 경고 영향 | Play 계정 소유자 | 긴급 결제 계정 경고 원인·판매/정산 영향·해소 결과를 비식별 결론으로 제출. 신원/금융정보는 Git에 넣지 않음 | 미해결/영향 불명이면 신규 실거래 검증·판매 전환 보류. 기존 거래/원장 보존 |
| 2. 법률·앱 후보 | 제품/법률·앱 릴리스 담당 | 2026-10-19 방침 날짜와 실제 개정 시행일·기존 사용자 고지, 미성년 구매 제한·잔여금/삭제 처리 승인. 승인된 Firebase 입력/서명으로 ARM64 AAB 별도 검증; package/cert/권한/문구/버전 기록. 88 사용 여부 직전 재조회 | 실서명 AAB·안내 정합성 없으면 앱/서버 조합 승격 금지. 기존87 설치 자료·고지 이력 보존 |
| 3. 목표 환경 적합성 | 운영/보안 담당 | 승인된 격리 Linux/Node24.22.1에서 동일 artifact/lock/native better-sqlite3·entry·시작/종료·ACL 확인. 실제 사용량/여유 공간은 별도 권한의 최소 조회로 검증 | Windows Node 로컬 검사로 대체 금지. 1GB는 설정량이며 여유 공간이 아님. 새 리소스/다운로드 자동 생성 금지 |
| 4. writer 차단·배출 | 운영/결제/AI/지원 담당 공동 | 모든 인스턴스·timer·RTDN·provider in-flight·admin·CLI·삭제 작업을 목록화. 동시 쓰기 불가와 중단/재개 제어를 실제 증거로 보장. 허용 config 조합 사전 확인 | 하나라도 미확인/새 쓰기 발생하면 NO-GO. 새 결제/AI dispatch 제한 필요 여부는 별도 승인. 기존 미종결 거래 취소/증거 삭제 금지 |
| 5. 독립 백업과 키 복구 | 운영/보안·개인정보 담당 | 실제 phase/선택 옵션에 따른 전체 저장소, WAL와 동일 시점, 기존 암호화 키의 독립 복구 가능성, 외부 서명된 최신 세대/구매·환불·AI·삭제 watermark, 분리 보관/ACL/보존/실패 경보 | 동일 디스크 snapshot·Git 소스·manifest 자체 hash만 있으면 부족. 키 재발급으로 대체 금지. 실패/부분 파일은 complete로 승격하지 않음 |
| 6. 격리 실복원·preflight | 운영/보안 + 독립 검토자 | 운영 원본을 덮어쓰지 않는 승인된 격리 대상에서 복원, 키별 복호화·application_id/user_version·integrity/FK·owner/참조/부채/영수증/세대 동등성 검증. 후보 config의 필수 값/분리 조건 검증(비밀 본문 출력 금지) | 섞인 세대/누락/잘못된 키/삭제 watermark 불명은 NO-GO. 부분 migration 산출물 보존·격리. 구형 서버 자동 시작 금지 |
| 7. 후보 적용 승인 | 사용자·운영 책임자 + ChatGPT 검토 | 0~6 증거 및 미해결 P0가 없는지 검토한 뒤 명시적 실제 배포 승인. 정확한 immutable artifact/source·변경창·재개 제한 확정 | 배포 Live만으로 판매/AI/삭제 승격 금지. 외부 삭제/복구 adapter 미완료 상태에서 새 자동 실행 연결 금지 |
| 8. 최소 E2E | 계정 소유자·결제/AI 담당 | 별도 지정 라이선스 계정·상품·예산·환불/알림 허용 범위·개인자료 보호 조건. 실제 binding/지급/소모·중복/앱 종료·RTDN·불명 AI/정산/재시작·환불Debt 확인 | 라이선스라는 이유로 무과금 가정 금지. 실패는 신규 dispatch/판매 확대 중단, 구매·환불·AI·삭제 영수증/원장 보존. 실제 고객 삭제는 포함 안 됨 |
| 9. 조기 감시·재개 판단 | 운영 on-call·결제·지원 | settlement_pending/retry/consume 보류·TTL/정리 실패·queue·중복·부채/삭제 충돌에 대한 비식별 지표, 경보 담당/기한, 비용 snapshot 한계 확인 | 원인 미상 또는 경보 소유자 부재면 확대 중단. 검증한 forward-fix 또는 독립 복구 계획을 별도 승인 후 재개 |

## 사고 시 decision table

| 조건 | 판정 / 멈출 지점 | 보존할 것 | 다음 판단자 / 다시 시작할 증거 |
| --- | --- | --- | --- |
| artifact/source/payload/lock/import graph 불일치 | NO-GO, 배포 전 중단 | 원본 후보·manifest·검사 결과 | 릴리스 담당이 정확한 source에서 새 불변 후보 생성·재검증 |
| 실제 Node/Linux native dependency 불확실 | P0 NO-GO, 환경 적합성 단계 | 기존 실행 환경·검증 후보 | 운영 담당의 동일 목표환경 증거 |
| DB application_id/버전이 예상과 다름, constructor 오류 | NO-GO, 데이터 수정/자동 downgrade 금지 | 모든 DB/WAL·키·원본/부분 이행본·실패 단계 | 데이터 담당이 허용 전방 경로를 입증하거나 격리 복구 검토 |
| 일부 DB만 migration 완료 | NO-GO, 과거 binary 자동 재시작 금지 | 성공/미완료 DB 각각과 전체 세대/진행 기록 | 동일 최신 후보로 재개 가능한지 검증. 원본 파일 섞어 복원하지 않음 |
| DB별 hash는 정상이지만 generation/owner/영수증 불일치 | NO-GO, 복원 승격 금지 | 전체 집합·외부 구매/환불/삭제 watermark | 운영·결제·개인정보 담당의 독립 대조 |
| 키 분실/키 조합 오류·법정 증거 검증 실패 | NO-GO, 새 키로 오류 숨기지 않음 | 암호문·원키의 안전한 보관 위치·접근 감사 | 보안/법률 담당의 동일 키 복구·증빙 대조 |
| 구매 미소모·consume 응답 불명, AI 결과/예약 불명 | 신규 처리 확대 중단, 자동 환급/재호출 금지 | inbox·구매 참조·reserved/final/settlement 영수증·부채 | 결제/AI 담당, 실제 외부 상태 재확인과 멱등 수렴 증거 |
| 24h 삭제 journal 정리 후 과거 snapshot | NO-GO, 계정 재생성/구매 재지급 승인 금지 | 영속 tombstone·법정 자료·외부 삭제/결제 이력 | 개인정보/운영 담당의 최신 watermark. 증거 전체 소실이면 로컬 hash만으로 판정 불가 |
| 실제 전체 fence/독립 복구 미입증 | P0 NO-GO, live migration 금지 | 현재 DB/동일 키/모든 진행 거래 | 운영·보안 담당이 4~6단계 충족 |
| 결제 경고·법률/서명 AAB·실거래/RTDN 미완료 | 각각 P0 NO-GO | 기존 앱/정책/원장 및 확인 내역 | 표의 각 소유자; 합성 검사로 자동 해소하지 않음 |
| 단가 snapshot 만료·경보 담당 미정 | P1 추적, 실청구/운영 감시 완비 주장 금지 | 비용 불명 상태와 비식별 정산 지표 | AI/운영 책임자의 별도 가격 검증·예산·지원 정책 |

## rollback 대신 검증된 forward-fix

신규 후보가 credit/AI/deletion/subscription 스키마와 영수증을 변경한 뒤 ‘10분 전 DB + 구형 binary’로 돌아가는 계획은 없다. 그 사이 결제·환불·최종 AI 결과·삭제가 발생했다면 과거 파일은 정상 SQLite/hash여도 현재 진실이 아니다. 구형 constructor의 신규 버전 거부는 보호 장치이며 버전 pragma를 낮춰 우회하지 않는다.

사고 때는 **새 요청/dispatch 제한과 전체 writer 배출 → 현재 원장·동일 키·원본 및 실패본 보존 → 최신 외부 watermark 대조 → 호환되는 forward-fix 후보 또는 검증된 전체 집합의 격리 복원 → 독립 검토와 별도 승인 → 제한적 재개** 순서다. 복원 시점 이후 거래를 지우는 방식은 허용하지 않는다. 부분 DB 대체, tombstone 제거, 완료 요청 삭제, 기존 계정/잔액의 수동 초기화, 새 키 생성으로 실패를 통과시키는 작업은 금지한다.

현 단계에서 위 운영 승인/증거가 부족하므로 결론은 계속 **PRODUCTION_GO=false**다. 합성 리허설의 성공은 다음 운영 계획을 검토할 근거이며 실행 허가는 아니다.
