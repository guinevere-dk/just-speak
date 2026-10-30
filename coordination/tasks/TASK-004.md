# TASK-004 — 출시 전 서버 데이터 백업·복구 및 안전한 롤백 검증

- 작성자: ChatGPT
- 작성일: 2026-10-30 (Asia/Seoul)
- 상태: **PASS (로컬 합성 검증 범위)**
- **Codex 권장 모델: GPT-6 Astra / Ultra (REWORK)** — 교차 DB 복원·환불/삭제 안전 경계에서 누락된 복합 회귀를 보완하기 위해 상향
- 모델 필수 여부: 권장. 실제 모델/추론 수준을 독립 확인할 수 없으면 사실대로 기록.
- 대상 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 선행 PASS: TASK-001 구매 복구, TASK-002 AI 예약 정산, TASK-003 유료 계정 삭제 **모두 로컬·합성 검증만 PASS**.
- 기준 소스: TASK-003 검토 `bfa5690924ad674a072a4ace1d1d3ec1972d8bd3`; 이후 CURRENT READY 문서 변경은 정상.

## 목표
실제 매일 오픽 구매자에게 횟수권이 지급된 후 서버 장애/배포 실패/디스크 손상/일부 DB 롤백 시 **구매·잔액·AI 정산·삭제 tombstone·법정 보존 자료를 유실·중복 지급·재노출하지 않고 복구**할 수 있는지, **실제 사용자 자료와 운영 시스템에 접근하지 않고** 동일 스키마 합성 SQLite 데이터를 대상으로 검증한다.

현재 `deploy/gateway/backup.cjs`는 기존 gateway beta DB 용도이며 `credit-packs.sqlite`, `account-ai.sqlite`, `account-deletions.sqlite` 및 계정 검증 서비스 전체 DB의 정합성을 보장하지 않는다. 2026-10-25의 운영 DB 10개 일회성 백업 기록도 반복 백업·실복원 증명이 아니다. TASK-001/002/003은 각각 credit-packs v2, account-ai v3, account-deletions v2, subscriptions v2 등 forward-only 스키마 변경이 있다. **이전 바이너리로의 단순 되돌리기와 임의의 DB 단독 복원은 금지**해야 한다.

## 설계 원칙
1. 작업 시작 전 `AGENTS.md`, `coordination/PROTOCOL.md`, 해당 3개 결과보고·운영 문서, `src/server/accounts/accountVerificationRuntime.ts`, `accountVerificationConfig.ts`, `src/server/accounts/privateStoreCleanup.ts`, `deploy/gateway/backup.cjs`, `docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md`, Render source packaging 및 해당 SQLite constructor/schema를 살펴 **실제 개설되는 전체 파일 목록**과 각 schema/version/application_id, 암호화 키 의존성을 표로 명시한다. 무작정 '10개'로 고정하지 말고 필수/설정별 선택/법정 보존·운영 스토어/비관련 스토어를 구분한다.
2. 매수·결제/계정 삭제/AI 결과 정산처럼 서로 다른 DB를 함께 바꾸는 작업 때문에 **파일별 온라인 SQLite backup API만 사용해서는 다중 DB 일관성이 보장되지 않음**을 명확히 한다. 예약 작업·구매 RTDN·consume 재시도·환불 sweep·계정 삭제/정산·로그인/계정 쓰기·TTL 정리·admin writer·다중 인스턴스를 안전하게 중단/배출할 수 있는 **명시적 exclusive maintenance fence**가 없으면 배포용 snapshot/restore는 fail-closed. 테스트에서 'true'나 비어 있는 callback은 실 운영 fence의 증거가 아니다. 실제 운영 fence는 이번에 생성/활성화하지 않는다.
3. **소스 보존·안전한 출력**: 합성 DB도 SQLite `backup()`으로 committed WAL을 포함하고, 출력 파일을 새 임시/private 경로에만 생성한다. 운영 경로에서는 source read-only, destination 충돌·심볼릭/하드링크·상위 경로/권한·디스크 용량 부족/partial file failure를 엄격히 검사한다. 기존 백업/DB/키/음성/구독/계정 자료에 overwrite, prune, reset 또는 직접 파일 복사(열린 SQLite) 금지. 테스트 파일만 고유한 생성 디렉터리에서 정리할 수 있다. `deploy/gateway/backup.cjs` 기존 동작을 회귀시키지 않는다.
4. **집합 snapshot manifest**: 대상 전체 DB의 source identity, 종류, schema application_id+user_version, 크기/해시 및 snapshot generation, 필수/선택 목록, 시점/일관성 fence 식별, 완결 상태를 기록한다. 검사 누락·중간 종료·중복 파일·버전 이상·WAL 미반영·DB 연결 실패·암호문 변조/키 불일치 시 정상 완료를 기록하지 않는다. SHA-256 manifest 자체는 위변조에 대한 인증이 아니므로 **신뢰된 외부 manifest/서명과의 대조 없이는 운영 데이터 복구 승인을 내리지 않는다.** 키/토큰/음성/개인 내용은 로그·manifest·Git에 포함하지 말 것.
5. **복구는 별도 합성 목적지에만**. 기존 운영 폴더를 직접 restore/replace하는 명령을 제공하지 않는다. 임시 격리 목적지에 완전 새 DB를 구성하고, 실행 전후 `integrity_check`, FK/schema/version 및 서비스별 constructor의 안전 검사, 거래 건수/크레딧·free/paid/used/reserved/환불 부채, 복구 inbox·재소비 상태, 완료 AI receipt/settlement, deletion journal/단계, 구매/구독/allowance tombstone, 법정 보존 HMAC·만료 경계를 비교한다. **암호화 키 값은 백업 파일에 합치지 않고** operator가 별도 보호한 동일 키로만 복호화 검증하게 한다. 보관/키 복원 계획과 실제 키 소실시 '복구 불가능'을 구분한다.
6. **교차 DB 시점 일치 검사**: 같은 backup generation의 전체 DB가 아니거나 account-ai/allowance/credit 원장, account-deletion + account/credit tombstones, subscriptions+allowances가 서로 다른 시점이면 성공 복구로 표시하지 않는다. DB 하나만 이전으로 되돌리면 구매 재지급·AI 이중 차감·삭제된 계정 부활이 발생할 수 있음을 **실제 테스트에서 조합하여 fail-closed**. 동일 generation이라도 원천이 이미 불일치하면 거절한다. 법정 보존과 고객 삭제 tombstone을 일반 캐시처럼 제거/재생성하지 않는다.
7. **구형 바이너리 롤백 금지**: credit-packs v1→v2, account-ai v1/2→v3, account-deletions v1→v2, subscriptions v1→v2 등 이전 실행 파일이 거부하는 스키마를 기록하고, 실패 시 '즉시 이전 코드 재배포' 대신 **판매/AI 신규 dispatch를 안전하게 닫고 원장/키/백업 보존 → forward-fix 후보 검증 → 검토 후 배포** 순서를 문서화한다. 결제가 이미 발생한 뒤 과거 스냅샷으로 강제 되돌려 결제/잉여 횟수/소비/환불 기록을 없애는 작업은 절대 자동화 금지.
8. **운영 용량과 보안**: Render 현재 단일 persistent disk/한 인스턴스 환경을 기준으로 하되 실제 크기·여유 공간은 이번 작업에서 추정/사실화하지 않는다. 1GB 디스크에 같은 디스크 내 snapshot을 추가하는 것은 보호가 아니며 소스 장애·볼륨 소실과 함께 사라진다. 외부 독립된 암호화 보관, ACL, 접근/복구 키, 보존·폐기, 주기/경보를 **운영 확정 대기 정책**으로 명시하고 새 Cloud 리소스/원격 백업을 만들지 않는다.
9. 필요하다면 합성/운영자 전용 안전한 프리플라이트·manifest 검증 CLI를 작성하되, **실서비스 backup/restore 실행 버튼이나 파괴적 restore 명령은 만들지 않는다**. 운영 자동화·스케줄러 설정도 이번 작업 범위에서 제외한다.

## 완료 조건 및 테스트
- 각 DB 파일의 version, 필수/선택, 키 연결, 원장 간 의존관계를 정리한 `coordination/reports/TASK-004-DATA-INVENTORY.md` 작성. 스키마 불일치·누락·오염·키 분리·주기 보관 정책/운영 미확인 내용을 분명히 기록.
- 합성 DB(기존 이전 schema→최신 migration, 5/15/30회 구매·잔액, 무료3회, 결과 final/유예, 환불, 미소비 구매, 계정 삭제 완료/진행 중, tombstone, 법정 records) 집합을 생성해 **consistent snapshot → 격리 restore → 원장/해시/잔액/정산/삭제 차단의 동등성**이 자동 통과.
- 동시 writer/백업 중 프로세스 종료/부분 목적지/손상/manifest 혼합/키 불일치/다른 세대 DB 하나만 복원/유료 지급 이후 이전 스냅샷 복원/삭제된 계정 부활 위협에 대해 반드시 실패 또는 안전한 검토 필요 상태. 실제 복원·디스크 조작은 금지.
- 반복 snapshot의 멱등성 및 이전 output 보존, no overwrite, 유효/무효 schema 판정, 로그 민감정보 유출 없음, 앱 학습 노트/녹음 불변을 검증.
- `npm run workspace:check`, `npx tsc --noEmit`, 해당 합성 SQLite/Jest + 연관 결제/AI/삭제 회귀, 가능하면 전체 분할 테스트. Windows 종료 3221226505는 파일별 독립 검증으로 처리하되 결과 파일/성공 개수를 중복 합산하지 않는다.
- `coordination/reports/TASK-004-OPERATIONS.md`에 실제 판매 중단/복구 계획, exclusive writer fence·롤백 불가 상황, 독립 백업/키 및 운영 실복원 증빙, **별도로 명시 승인받아야 할 단계**와 최종 GO/NO-GO 항목 작성.

## 금지 범위
이번 TASK-004는 **소스코드·문서·합성 DB 검사만**. Render 연결/배포·실제 볼륨 백업/복구/운영 키/DB 조회·실제 개인정보·음성 처리·개발자 Play 변경·실결제·환불·유료 OpenAI 호출, 계정 삭제 및 서명키 접근 금지. 생성한 유료 클라우드 리소스/서비스 금지. 강제 push/파괴적 Git 금지. 운영 secret/암호화 키는 Git 또는 테스트 JSON에 기록하지 않는다. TASK-001/002/003의 안전 장치를 약화시키지 않는다.

## 보고 방식
`coordination/PROTOCOL.md`대로 실제 변경 파일과 테스트 명령/결과, 전체 구현 SHA, 직면한 안전 문제, 잔여 GO/NO-GO 조건, 운영 미검증을 `coordination/reports/TASK-004-RESULT.md`에 기록. 코드 구현 커밋과 보고서·CURRENT REVIEW 커밋 분리, 원격 확인. 작업 범위를 벗어나거나 안전한 복구 판정을 자동화할 수 없으면 허위 PASS 없이 BLOCKED/REVIEW로 정확히 보고. **Codex 최종 PASS 선언 금지.**

## ChatGPT 검토
2026-10-30 검토에서 REWORK 판정. 아래 재작업 사항을 적용한 뒤 재검토받는다.


## ChatGPT 검토 — REWORK (2026-10-30)

- **판정: REWORK**, 아직 TASK-004 PASS 아님. 검토한 구현 전체 SHA: `5aeecfabc5bf0fff5978d3b6d59b1373cec756ac`; 결과보고 `6debcc463407e0d3266758cd1a8accbc65e530f4`.
- 완료된 것: 12종 SQLite 합성 집합, 전체 저장 파일 SQLite backup/WAL 포착, 스키마/행/해시 검증과 격리 복원, 테스트 20개; 분할 전체 250개 파일/2,842 PASS/0 FAIL/온라인 전용 2 SKIP 집계 일치. Windows 비정상 종료한 묶음 개별 재검사도 기록됨. 기존 구현을 보존하고 결함 보완에만 집중한다.
- 미완료 사유: 본 지시서의 완료 조건에 있는 **환불 부채·legacy allowance·구독 실거래 projection·복원 시 키별 복호화·다른 세대/재해/삭제 후 journal 만료 조합·프로세스 실제 종료와 불완전 산출물 차단**을 현재 테스트로 입증하지 못했다. `crossCheck()`는 정상 `ai_settlements.outcome='committed'`와 `credit_jobs` 대조 및 완료 삭제 journal 위주이므로 전체 원장 안전성을 증명하지 않는다.
- **운영 복구 adapter, 분산 writer fence, 실제 Render/Play/Firebase/외부 서명 신뢰 저장소가 미구현이라는 이유로 REWORK를 요구하는 것은 아니다.** 기존 TASK의 운영 변경 금지를 유지한다. 이번 REWORK는 로컬 합성 증거 완성 작업이다.

### 필수 보완 R1 — 환불 및 잔액 일관성
실제 임시 SQLite fixture에서 5/15/30회권 각각의 구매/사용/미사용과 무료 월 3회, 최소 한 건의 **지급→유료 소모→환불→refundDebt 양수**를 생성하라. 정산된 job 영수증, 환불 tombstone, 부채, 미소비/재시도 inbox 상태를 스냅샷 전후 `status()` 및 원본 테이블/영수증으로 대조하라. 환불 이전/이후 **서로 다른 세대 DB**를 혼합하면 fail-closed를 입증하라. 기존의 모든 계정과 다른 계정의 자료는 보존하라.

### 필수 보완 R2 — 과거 allowance와 구독 cross-store 실거래
현재 `allowances.sqlite` 및 `subscriptions.sqlite`는 실거래 의미가 거의 없는 빈 fixture다. 합성 구독 구매/만료/취소 또는 철회, 과거 allowance paid 기간/무료 기간/정산 job/환불 revocation을 **비어 있지 않은** 유효한 스키마/모델로 구성하라. 검증 시 구매 참조/계정 귀속/period↔subscription/legacy job 영수증과 tombstone을 검사하고 **계정 간 참조 교차·stale period/원장 상충**을 의도적으로 주입해 거절됨을 시험하라. 현재 모드와 과거 legacy 자료의 합법적인 공존은 오류로 오판하지 말되 복원 전후 의미가 보존되게 한다. 사용되지 않는 subscriptionSales 역시 키 검증 근거를 구분한다.

### 필수 보완 R3 — 저장 키와 암호문 검증
합성으로 **실제 암호문 행이 있는 저장소** 각각에 대해, 올바른 키로 복원 후 읽기/검증이 되고 잘못된 키·손상 ciphertext로는 복구 승인되지 않는지 증명하라. billing key 공유 3개 저장소(사용되는 곳만), AI result, AI report, legal retention key의 실제 constructor/읽기 API를 우선 사용하라. constructor가 열리기만 하고 비어 있는 DB라 통과하는 검사는 불충분하다. 복호화 불가능한 실제 소스는 절대 건드리지 마라. 암호화 키를 snapshot/manifest/log에 기록하지 마라.

### 필수 보완 R4 — 재해·부분 복원·삭제 부활에 대한 부정 시험
1. 원본 전체 또는 특정 DB를 사용할 수 없는 **격리 재해 상황**에서 기존 SnapshotLab이 여전히 원본 대조를 요구한다면 반드시 NO-GO로 종료되는지 확인하라. 원본 대조 없이 복구 성공을 주장하려면 신뢰된 외부 단조 증가 generation/삭제·결제 watermark가 필요하며, 이번에는 생산용 신뢰 서비스를 구현하지 않는다. 테스트용 독립 신뢰 fixture를 넣는다면 누락/위변조/오래된 generation을 거절하라.
2. 삭제 완료 후 `account_deletion_requests` 완료 기록을 **24시간 TTL로 정리**한 시점에서 원장이 보유한 구매 tombstone, deleted identity fence, 법정 자료의 일관성을 점검하라. tombstone 또는 계정 정보가 과거 DB로 복원돼도 journal의 존재만으로 탐지하는 방식에 의존하지 말라. 삭제·과금 외부 watermark가 없으면 `NO_GO_REVIEW_REQUIRED` 같은 명시적 실패 결과를 사용하고 `synthetic-verified`를 표시하지 마라.
3. 저장소 간 단독 구버전 교체(credit, account-ai, account-deletions, subscriptions, allowances, accounts, legal) 중 위험 사례마다 최소 하나를 검증해 무결성 또는 의미 불일치가 검출되는지 입증하라. 모든 가능한 조합의 무차별 조합 시험은 불필요하지만, 위협별 대표 fixture를 명시하라.

### 필수 보완 R5 — 실제 자식 프로세스 중단
기존 테스트가 callback 예외를 던지는 것과 별도로, 합성 하위 프로세스로 snapshot 진행 도중 실제 kill/종료를 유발해 manifest `complete`가 생성되지 않거나 복원 입력이 안전하게 거부됨을 테스트하라. Windows에서 종료 코드/kill 시점의 비결정성을 통제하고, 실패 시 로그·프로세스 정리·고유 temp 경로 보호를 보장하라. 테스트만을 위한 subprocess이고 운영 서버를 종료하지 않는다.

### 완료 판정 및 보고
- 기존 20개 테스트와 위 R1~R5의 새 focused 테스트 통과, TypeScript PASS, 관련 구매/정산/개인정보/복구 회귀 통과. 가능하면 전체 파일별 분할 Jest를 재집계하고 원래 2,842개와 **합계 중복하지 말 것**.
- `coordination/reports/TASK-004-RESULT.md`의 이전 보고 내용을 보존한 뒤 REWORK 보완 결과/변경 파일/구체적 test 제목·파일·횟수, 빠진 운영 증거를 추가. 필요한 경우 DATA-INVENTORY·OPERATIONS 문서의 더 구체적 NO-GO 매트릭스 갱신.
- 이번 검토에서 요구하는 건 **실제 운영 자동 백업·복구 코드를 추가하는 것이 아님**. `tests/helpers/snapshotLab.ts`와 합성 테스트, 관련 문서에 집중하라. 위험 경계를 만족시키기 위해 운영 소스 변경이 반드시 필요하다면 새 기능을 임의 연결하지 말고 근거를 BLOCKED로 보고하라.
- 같은 TASK-004 ID/브랜치 재작업. `coordination/CURRENT.md`는 REWORK에서 구현·테스트·보고 후 REVIEW까지만. 구현과 보고서는 각각 별도 커밋·푸시, 전체 SHA와 원격 확인. 운영 DB/서버/키/Render/Play/Firebase/유료 AI/실결제/실삭제는 절대 실행하지 않는다. Codex가 PASS를 선언하지 않는다.


## ChatGPT 최종 검토 — 2026-10-30

- **판정: PASS — TASK-004 합성 다중 SQLite 백업·격리 복원 검증에 한함**. 1차 판정 REWORK 이력을 유지하며, 아래는 R1~R5 보완 최종 판정이다. `PASS`는 실제 운영 복구·배포·판매 승인이 아니다.
- 최종 구현 커밋: `f117559420174d4339cf09b83714414dabbdcfc8`. 결과 보고 커밋: `5beb4c22e3a5674426e3dd7f047bff32b63832d0`. 최초 구현 `5aeecfabc5bf0fff5978d3b6d59b1373cec756ac` 보존.
- 검토 근거: 합성 실거래 5/15/30회권, 양수 환불 부채·미소비·수신함·영수증/결과, legacy paid/free 기간·구독 갱신 및 환불의 교차 원장 대조, 6개 저장소 7종 암호문 실제 복호화 및 잘못된 키·변조 거절, 원본 소실·삭제 완료 journal 24시간 만료·7개 DB 세대 혼합 fail-closed, 첫 SQLite 온라인 백업 완료 뒤 자식 프로세스 SIGKILL 시 완성 manifest 미생성/소스 잠금 해제. 실제 변경은 tests/ 및 coordination/ 문서로 한정, 서버/앱/운영 구성 변경 없음.
- 검증 JSON `coordination/reports/TASK-004-REWORK-TESTS.json`: **253 고유 파일, 252개 통과·온라인 전용 1개(기본 3 PASS/온라인 2 SKIP), 합계 2,884 PASS / 0 FAIL / 2 SKIP**을 파일별 재집계해 일치 확인. focused 4개 파일 31+16+14+1=62개는 전체 2,884개에 포함되며 중복 가산하지 않는다. 22회 테스트 프로세스 모두 exit 0으로 기록. TypeScript PASS는 Codex 실행 기록으로 확인했으며 검토자가 운영 실행을 수행한 것은 아니다.
- 남는 **운영 NO-GO**: 실제 maintenance/write drain fence, 독립된 외부 암호화 백업/서명된 최신 세대, 결제/환불/삭제 외부 watermark, 실제 키 복구/ACL/볼륨 손상·POSIX 이관, 공급자 연동 및 운영 격리 복원은 미검증. 특히 모든 과거 결제·삭제 tombstone과 외부 증거가 함께 소실된 경우 로컬 해시만으로 진위를 판정할 수 없음. `SnapshotLab` 반환은 계속 `productionApproval:false`; 운영 복구 버튼/실데이터 자동 복원 승인 금지.
- **다음 TASK-005**: 저장소 현재 HEAD의 앱/서버 출시후보 산출물과 실서비스 간 gap을 로컬에서 감증하고, 단계별 실제 운영 GO/NO-GO 및 승인 경계를 문서화. 실제 Render/Play 배포·구매/유료 AI/계정 삭제는 별도 명시적 허가 없이는 실행하지 않는다.
