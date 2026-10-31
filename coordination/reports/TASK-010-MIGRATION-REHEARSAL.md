# TASK-010 — 실제 구 배포 constructor → 후보 emitted JS 합성 리허설

2026-10-31. **PRODUCTION_GO=false / PRODUCTION_NO_GO**. 아래 통과는 Windows의 고유 합성 DB와 로컬 JavaScript constructor 범위다. 운영 DB·백업·키·Render/Play·실결제·외부 제공자를 사용하지 않았다. 기존 서버 전체를 운영 설정으로 시작한 시험도 아니다.

## 재현 입력과 실행

- 시험 파일: [task010MigrationRehearsal.test.ts](../../tests/server/task010MigrationRehearsal.test.ts), 준비 helper: [task010Artifacts.cjs](../../tests/helpers/task010Artifacts.cjs).
- 구 배포 Git commit: `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`. Git의 `artifact.json` SHA256은 `e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1`; sourceRevision은 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`.
- 후보 artifact: `171b1f7c3b774ddb56698edef54b052aabf501c6fad6f22cef7e7c19cae246d2`, sourceRevision `d91f2424a76b1ab292b09c95d543ec035311a648`.
- helper는 기존 불변 builder로 후보를 확인하고 manifest 및 모든 payload hash를 검증한다. 구 constructor 5개와 상대 import 폐쇄 10개 JS를 **고정된 Git commit의 실제 blob**에서 새로운 `artifacts/task-010-migration-*` 디렉터리에 복사하며 파일마다 구 manifest hash를 대조한다. 구 SQL을 신 소스에서 재구성하지 않는다. 외부 입력 경로/실데이터 import 옵션이 없다.
- 두 릴리스의 `app/src/server/...js`를 직접 require한다. 신 TypeScript로 대체하는 resolver는 쓰지 않는다. 양쪽 bare dependency는 기존 작업 폴더의 `node_modules`를 사용한다. 독립된 과거 OS/패키지 설치판 시험이 아니며 목표 Linux/Node24.22.1 검증으로 확대할 수 없다.
- 이번 실측 환경: Windows x64 / Node **24.15.0**. 첫 실행 6/6 통과 후 legacy 거래를 5회로 강화하고 DB별 요약 증거를 추가하여 최종 6/6을 다시 실행했다. 최초 6개를 최종 집계에 중복 가산하지 않는다. 테스트 실패는 없었다.

```text
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/server/task010MigrationRehearsal.test.ts --json --outputFile=artifacts/task-010-migration-final.json
npx tsc --noEmit
git diff --check
```

위 outputFile은 이번 실행 당시 새 파일이었다. 재현할 때는 기존 결과를 덮어쓰지 않도록 새로운 고유 outputFile 이름을 지정한다. helper 내부의 추출/DB/증거 디렉터리는 실행마다 새 고유 이름을 생성한다.

최종 Jest **1 file / 6 passed / 0 failed / 0 skipped**, exit 0. 마지막 코드 수정 뒤 TypeScript exit 0, diff 공백 검사 통과. [정제된 실제 결과](TASK-010-MIGRATION-TESTS.json)에 각 assertion과 DB application_id/user_version/integrity/FK 결과·테이블 건수·종료 후 main DB SHA256을 기록했다. 원시 결과 SHA256 `9bd98cb1e98dbc0513fc7dcc814302ff2cba1e5687d40ac873bab71f523382ff`, 합성 증거 폴더 `artifacts/task-010-migration-14q1bB`. DB 및 복호화 token/AI 본문·합성 키 값은 보고서에 넣지 않았다. 디렉터리는 보존한다.

## 실제 전후와 부정 사례

| 검사 | 구 constructor가 만든 상태 | 후보 migration 후 직접 assertion | 실패 차단/한계 |
| --- | --- | --- | --- |
| credit-packs | application_id `0x5643504b`, v1. 계정2/구매2/작업6/환불 tombstone1. 5회권은 무료3+유료2 사용 후 환불해 debt2. 별도 계정의 15회권 미소비+예약1 | v2, 기존 4개 테이블 모든 행/암호문/계정 귀속/영수증/참조 deep equality. debt2와 다른 계정 잔액·예약·pending consume 동일. recovery inbox 최초 빈 상태, 미소비 구매 발견 후1행 | 환불 token 재지급 `PURCHASE_REVOKED`; 환불 token inbox 재유입 안 됨. 동일 완료 receipt 재실행 debt2 유지. v2 파일을 old constructor가 `NOT_CREDIT_PACK_DATABASE`로 거절하며 main DB SHA 불변 |
| account-ai | application_id `0x56415259`, **실제 구 artifact는 v2**. 암호화 최종 결과1과 처리 중 dispatch1 | v3, 기존 flows/stages/expiry 전체 행과 암호문 동일, 결과 ID/hash 복구 동일. 새 settlement 관찰 시점부터 grace 시작. 최종 결정 commit, 처리 중은 open. 결과 receipt에 대한 credit settlement 두 번 호출해도 잔액 동일 | 처리 중 재claim false, 다른 키 결과복구 `ACCOUNT_RESULT_UNAVAILABLE`; old v2 constructor가 v3 `NOT_ACCOUNT_RESULT_DATABASE` 거절/SHA 불변. v1→v3는 아래 기존 fixture 검사와 구별 |
| account-deletions | application_id `0x56414451`, v1. requested1, processing1(기존 identityDeleted 기록/유효 lease) | v2, 기존 요청 행 그대로, durable journal 빈 상태. 동일 requested 재요청은 기존 receipt 반환 | 구 방식처럼 identityDeleted만으로 complete하면 `DELETION_VERIFICATION_PENDING`; processing 유지. 동시 claim `DELETION_REQUEST_BUSY`. old v1이 v2 `NOT_DELETION_DATABASE` 거절/SHA 불변 |
| 삭제 완료 24h | old v1로 완료1/대기1 생성 | 24h−1ms에 migration하면 완료 기록 유지. 정확히24h에 재개방 시 완료 메타데이터만 purge, 대기 요청 보존 | 이 purge는 오래된 snapshot 승인 증거가 아니다. 구매 tombstone/외부 삭제 watermark의 영속성은 별도 아래 snapshot 검사와 운영 게이트 |
| subscriptions + allowances | subscription application_id `0x56534259`, v1. 암호화 token/owner/snapshot1. old allowance constructor의 **한 개 유료 period 총33(무료3 포함)**에서5회 완료, 잔여28 | subscription v2. 기존 billing_accounts/subscriptions 전체 행 보존. allowance_accounts/periods/jobs/revocations 전체 행 보존. paid purchase_ref에 연결된 committed job5와 receipt 그대로, 잔여28 | 다른 계정 token 인수 `PURCHASE_ACCOUNT_MISMATCH`. 유효한 유료 기간이 남아 있어 credits legacy import는 명시 옵션이 있어도 거절/계정 미생성. old subscription v1이 v2 `NOT_SUBSCRIPTION_DATABASE` 거절/SHA 불변. 별도의 paidSpent2 필드가 있다고 꾸미지 않음 |
| 부분 다중 DB migration | old 생성 버전 credit1/AI2/deletion1/subscription1 | credit만 먼저 열어 **2/2/1/1** 혼합 상태 확인. 나머지3 DB main bytes 불변. 이후 명시적인 forward 재개로2/3/2/2 | old credit constructor가 먼저 migration된 파일을 거절. migration 전체에 걸친 원자적 transaction이나 자동 maintenance fence가 있는 것은 아님. 실제 old 서버 전체 시작/중단 순서를 검증한 것으로 주장하지 않음 |

구 constructor를 실제 실행했으므로 `OLD_RUNTIME_NOT_EXECUTED`로 전체를 분류하지 않는다. 정확한 범위는 **OLD_EMITTED_CONSTRUCTORS_EXECUTED**, **OLD_FULL_SERVER_START_NOT_EXECUTED**다. old constructor 실패 뒤 main DB SHA 보존 검사는 WAL/OS 전체 byte-for-byte 복구·독립 backup 증명이 아니다.

## 이번에 재실행한 기존 위험 경계 검사

새 시험과 중복 구현하지 않고 별도 회귀 실행에서 다음을 재사용했다. 전체 파일/건수의 최종 집계는 TASK-010 결과보고와 회귀 JSON을 따른다. 4개 snapshot 파일의 **62개 통과**는 기존 26파일438개 통과에 포함되며 더해 세지 않는다. 신규 migration6개는 별도1파일이다.

| 기존 검사 | 이번에 필요한 의미 | 근거 범위 |
| --- | --- | --- |
| tests/accounts/accountAiSettlements.test.ts | v1/v2 fixture→v3, 과거 final TTL 전에 영수증 포착, 잘못된 키/불명 dispatch/7일 review, 이중 정산 차단 | v1은 신 테스트가 실행한 실제 구 artifact(v2)와 달리 명시 schema fixture |
| tests/accounts/serverSnapshot.test.ts | 12종 합성 집합, 혼합/누락/오염 generation 거절, 7종 DB 단독 과거 교체, source 소실 NO-GO, 삭제 계정 재생성 거절, 24h 이후에도 최신 삭제 watermark 필요 | SnapshotLab과 명시적 합성 trust. 운영 adapter/서명 trust 서비스 아님 |
| tests/accounts/serverSnapshotMoney.test.ts | 환불 debt2·미소비 구매·inbox, 5/15/30 잔액, 의미 있는 구독/legacy 원장, cross-owner/receipt/결제·환불 세대 혼합 거절 | 실제 제공자 거래가 없는 synthetic rows와 real SQLite |
| tests/accounts/serverSnapshotKeys.test.ts | 저장소별 키 오류·누락 및 암호문 훼손/독립 보존 증거 거절 | 합성 키만; 운영 키 복구 성공 아님 |
| tests/accounts/serverSnapshotProcess.test.ts | 실제 child process 종료 뒤 partial snapshot 승인 거절 | 새 고유 합성 child만 종료; 운영 서비스 미접근 |
| creditPackRecovery / accountDeletion 계열 | 환불/삭제 tombstone 재지급 차단, 외부 증빙·잔액·미종결 거래·삭제 journal 재개, 법정 기록 불일치 거절 | 실제 OIDC/Publisher/외부 파기·법률 승인 아님 |

## local 판정과 운영 중단 기준

명시한 구→신 데이터 보존/forward migration/실패 차단 assertions는 통과했다. 하지만 **PRODUCTION_NO_GO**다. DB constructor는 개별 transaction으로만 migration하며 runtime의 순차 open 중 일부 DB만 변경된 상태가 남을 수 있다. 자동 구형 코드 재시작/혼합 세대 복구를 허용하면 안 된다.

운영 전에는 RTDN push·consume retry·void sweep·AI dispatch/settlement/TTL·login/admin·계정 삭제 등 **모든 writer**의 pause/in-flight drain과 외부 배타 보장, 동일 키의 복원 가능한 독립 보관, 신뢰할 최신 세대/결제/환불/삭제 watermark, 격리 실복구가 필요하다. 단일 Render instance/설정상 disk 존재는 이를 대신하지 않는다. 합성 lab의 generation 판정을 서비스에 연결하지 않았고 운영 fence/삭제 실행기/복구 버튼을 새로 활성화하지 않았다.

구 데이터에서 얻은 출력은 모두 synthetic local fixture이며 실제 운영 데이터를 익명화한 자료가 아니다. 목표 Linux/Node24.22.1 native 의존성, 운영 DB의 실제 스키마/크기/키, provider 연동 및 독립 실복원은 **NOT_VERIFIED**다. 실패 시 원본 DB·신/구 artifact·키와 증거를 보존하고 forward-fix 또는 검증된 복구를 별도 승인받는 순서는 [ROLLOUT-GATES](TASK-010-ROLLOUT-GATES.md)를 따른다.
