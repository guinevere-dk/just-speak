# TASK-010 — Render 현행 Live → 신규 서버 후보 전환의 오프라인 호환성·데이터 마이그레이션 안전 검증

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **PASS (오프라인 구→신 DB 이행 검증 한정)**
- Codex 권장 모델: **GPT-6 Astra / Ultra** — 이미 거래가 존재하는 다중 SQLite와 구·신 서버의 스키마/정산/삭제/롤백 전환 안전성을 검토하므로 일반 UI/문서 작업보다 고위험. 실제 모델 확인 불가 시 사실대로 보고.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 선행: TASK-009 ChatGPT 제한적 PASS 커밋 `88d3663a2ea27123f9374eb6e95087cf319a24cf` (이후 CURRENT READY 갱신 정상).
- **PRODUCTION_GO=false. 이 작업은 배포/마이그레이션 실제 시행·운영 DB/키 접근·실거래와 무관한 오프라인 비교/리허설 전용**.

## 왜 이 작업인가
2026-10-31 ChatGPT가 기존 승인된 Render workspace `tea-dapqba8473hc73bt7u30`에서 대상 `just-speak-account-verification`(`srv-db9j7ndg1s2s738ts8mg`)의 배포 메타데이터를 직접 읽었다. 현재 latest Live는 `dep-dbfu8uh42hec73d11e2g`, Git deploy commit **`4e1b54c6ebf53bd7ef6f347be3e65441c829563e`**, Git branch `codex/account-verification-20261017`, autoDeploy=off. 인스턴스1/1GB persistent disk 설정 존재. **Node 실제 패치 버전, 현재 DB/키/독립 백업은 여전히 미검증.** 상세 [TASK-009 Render 독립 검토](../reports/TASK-009-RENDER-REVIEW.md).

새로운 TASK-001 credit recovery v2, TASK-002 AI settlement v3, TASK-003 유료 계정 삭제 journal v2, TASK-004 복원 증거는 그 뒤 `codex/isolated-learning-transfer`에 구현됐다. **운영 서버 코드는 신규 안전장치보다 과거 버전**이다. 단순 `git push`나 Render가 Live라는 사실은 이 격차를 닫지 않으며, 원장 스키마가 변한 뒤 기존 바이너리로 되돌리면 결제·정산·삭제 안전성을 해칠 수 있다.

**목표:** 구 Live 산출물과 신규 candidate를 실제 코드·스키마·설정 계약·시작 경계로 비교하고, **합성 DB만** 사용해 전방 마이그레이션과 사고 시 실패 차단을 검증하며, 출시 담당자가 차후 실제 배포를 안전하게 승인/거절할 근거를 만든다. 새로운 모의 UI/모델 작업 반복은 하지 않는다.

## 단계 A — 정확한 두 릴리스/아티팩트의 신원 감사
1. `AGENTS.md`, `coordination/PROTOCOL.md`, `npm run workspace:check`, `coordination/CURRENT.md`, TASK-001~005/009 보고서, `docs/releases/credit-packs-sales-20261025.json`, `docs/WORKSPACE.md`, `deploy/account-verification`, `scripts/buildBetaGateway.cjs`, `docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md`부터 확인한다. 작업 트리 미커밋·미추적 파일, 원격 브랜치 충돌 보호. 원본 보존.
2. Git에서 `4e1b54c...`의 **실제 배포 Git tree**(다른 서버 배포 브랜치)와 과거 build `sourceRevision` `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`, artifact `e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1`의 일치 여부를 **과거 기록과 별도 비교**한다. 배포 커밋≠원본 소스 커밋을 혼동하지 않는다. 과거 artifact 파일을 로컬에서 안전하게 읽을 수 없으면 `OLD_ARTIFACT_UNAVAILABLE`로 표시하고 추측하지 않는다. 서버 운영 원본에 접속/다운로드해 얻지 말라.
3. 현행 소스의 `node scripts/buildBetaGateway.cjs --profile account-verification`을 오프라인에서 빌드/검증한다. 생성물이 이미 있으면 불변 hash 검사만, 기존 산출물 덮어쓰지 않기. `artifact.json`의 `sourceRevision`·files/sources SHA, package-lock runtime closure, JS import graph, `runAccountVerification` 시작 진입점을 확인한다. TASK-005 `scripts/testReleaseArtifact.cjs`의 emitted JS 테스트/결과와 현재 버전 차이를 분리한다.
4. 두 릴리스의 API route/요청·응답·클라이언트 87/88 호환성, 구독→횟수권 전환/상품·가격·유료/무료 잔액/RTDN/AI 결과·삭제 요청 동작을 **실제로 달라진 파일과 런타임 진입** 기준으로 표로 정리한다. 단지 repository에 파일이 있다고 운영 패키지에 포함됐다고 쓰지 않는다. 운영자 AI reconciliation CLI·외부 삭제/복구 adapter가 자동으로 번들/스케줄러에 포함됐다고 추정하지 않는다.
5. Render 현재 메타데이터를 TASK-009 별도 문서로 그대로 인용하며 이번에 Render MCP/콘솔을 새로 호출할 필요 없다. Google Play 결제 계정 긴급 경고/최고 87/활성 buy 설정은 TASK-009 당시 증거로만 인용하고, 운영 효과를 확정하지 않는다.

## 단계 B — 설정 및 다중 DB 마이그레이션 불변조건
1. 과거 배포에 실제 포함된 `accountVerificationConfig.ts`/runtime/SQLite constructors의 `application_id`, `user_version`, runtime phase/옵션/필수 키 목록을 신버전과 비교. 최소 `gateway.sqlite`, `accounts.sqlite`, `allowances.sqlite`, `subscriptions.sqlite`, `credit-packs.sqlite`, `account-ai.sqlite`, `account-deletions.sqlite` 및 report/operations/subscription-sales/법정 기록 선택 저장소를 고려해 **실제로 존재/개설되는 조건**을 구분. '12개 무조건' 가정 금지.
2. 과거 상태/버전→최신: credit-packs v1→v2 recovery inbox/tombstone, account-ai v1/v2→v3 settlement journal, account-deletions v1→v2 durable journal, subscriptions v1→v2 revocations 등의 `forward-only`와 키 분리를 기술. 서로 다른 DB의 결제 지급/consume/환불, 유료 결과 final·예약/유예, legacy allowance import, 계정 삭제 replay guards와 법정 retention의 교차 의존성 및 **이전 바이너리 롤백 금지**를 명시.
3. `npm run workspace:check`, `npx tsc --noEmit`, 신규 emitted JS 검사와 기존 TASK-001~004 합성 테스트의 재사용을 기본으로 한다. 가능하다면 **실제 과거 constructor가 만든 고유 합성 SQLite**를 최신 constructor로 열어 migrate한 다음 상태·owner·구매 참조·job 영수증·refund debt·recovery inbox·tombstone·삭제 요청/법정 기록의 동등성을 확인한다. 과거 artifact/old runtime 로드가 불가능하면 기존 migration fixture와 차이를 분명히 적어 `OLD_RUNTIME_NOT_EXECUTED`라고 보고한다.
4. 그 뒤 synthetic snapshot/키+미소비 구매/AI 작업 처리 중/환불 부채/24h 삭제 증거가 존재하는 **위험 경계**를 대표 fixture로 검사한다. 서로 다른 generation DB가 섞일 때 거절, 부분 migrate 후 자동 구형 코드 시작/삭제된 구매 재지급/기존 결과 이중 차감·계정 재생성이 **성공으로 보고되지 않아야** 한다. 과거 바이너리를 실제 운영 DB에 실행하지 않는다.
5. API/설정에서 **maintenance fence·writer drain**이 구현되지 않았다면 이를 실제 있는 것처럼 만들지 않는다. RTDN push/consume·void sweep·TTL·AI settlement·login/admin·삭제 작업이 한 DB만 멈춰도 상태가 변할 수 있음을 고려, 모든 writer의 pause/in-flight drain 외부 배타적 보장 없으면 `PRODUCTION_NO_GO`를 명시. 이번 task에서 실제 운영 fence, 계정 삭제 실행기·복구 버튼·외부 서명 trust store를 서비스에 새로 연결/활성화하지 않는다.
6. Render disk 1GB는 **구성값**이고 실제 free space가 아니다. 동일 disk 안의 파일 snapshot은 독립 백업이 아니며 **P0는 원장/동일 키/외부 서명·결제·삭제 watermark의 복원 가능한 독립 보관 및 격리 복원 증거**임을 유지한다. 실 운영 DB, backup, key, 개인정보를 읽어 합성 데이터로 바꾸는 행위도 금지.

## 단계 C — 재현 가능한 후보 판정/전환 시뮬레이션
1. 실행하지 않는 **배포 전환 순서(runbook)**를 한 페이지 이상 구체화한다: 운영 소유자의 결제 계정 경고 영향 확인 → 법률/앱 안내 및 signed ARM64 AAB 승인 → 서비스/버전/의존성·사용량·독립 백업/동일 키·전체 writer 배출 확인 → 신규 서버 아티팩트와 config/안전 스키마 preflight → 최소 허용 라이선스 테스트(별도 예산/계정/승인) → 조기 오류 감시/판매·AI 신규 dispatch 차단 → forward-fix/복구/별도 승인 후 재개. **실제 실행 권한은 포함되지 않는다.**
2. 운영에서 이미 횟수권 판매 이력이 생겼을 수 있으므로 '코드 바꾸고 10분 후 DB를 이전 상태로 되돌림'이 안전한 rollback이라는 사고는 금지. DB/schema/키/원본 보존 및 정확한 purchase/refund/AI/deletion watermark를 유지한 **forward-fix/검증된 복구** 원칙을 시험/문서화.
3. 오류/불일치가 확인되면 어디에서 멈추고 무엇을 보존하며 누가 판단하는지 **go/no-go decision table**로 작성. P0: Play 결제 계정 긴급 문제, 실제 Node/Linux 24.22.1 native `better-sqlite3` 불확실성, QA AAB 미생성/Firebase·서명, 독립 백업/운영 fence, 유료 삭제 외부 증빙/법률, 실제 RTDN·결제/AI E2E. P1: AI 단가 snapshot 만료와 경보 담당.
4. **확인된 사실 vs 과거 문서 vs 이번 synthetic rehearsal vs 실제 아직 미확인**을 엄격히 구분. `localhost` 검증/실서비스 health 200은 실제 구매·복구 안전을 증명하지 않는다. 어떤 가정을 근거로 진행 여부를 묻는지 명시한다.

## 출력 파일 및 완료 기준
- `coordination/reports/TASK-010-LIVE-TO-CANDIDATE.md`: 현행 배포 commit/과거 artifact vs 신 후보 출처, JS/설정/API/DB schema gap, 앱 버전/정책 호환, 무엇이 안전하지 않은지. 각 주장에 코드 경로·hash/출처.
- `coordination/reports/TASK-010-MIGRATION-REHEARSAL.md`: 실제 수행한 old→new 합성 DB 검증 명령/fixture·전후 표/negative case, 실행하지 못한 과거 바이너리와 외부 의존 경계, local GO/NO-GO.
- `coordination/reports/TASK-010-ROLLOUT-GATES.md`: 현장 소유자가 승인해야 할 단계, 서명·키·운영 배타 fence/backup, 시작/중단/forward-fix, rollback 금지, Play 결제 계정 경고와 법률 P0.
- `coordination/reports/TASK-010-RESULT.md`: 구현 커밋 SHA, 변경 목록, 아티팩트 ID 및 증거, 테스트 성공/실패·재실행·누락과 별도 승인, `PRODUCTION_GO=false`. 서버 코드 변경 불필요하면 문서·테스트만 남기고 무의미한 기능 변경 금지.
- 기존 기준 256개 파일/2,924 PASS는 TASK-008 이력일 뿐 이번에 실행하지 않았다면 새 PASS로 적지 않는다. 중요 합성 Jest/계정/구독/삭제/복구/타입 검사, 오프라인 서버 artifact QA, `git diff --check`를 수행하고 실행 명령/범위를 보고한다. 전체 분할 검증은 실제 코드 변경이 있는 경우 필요성에 따라 판단.
- 가능하면 `node`/Linux 대상 검증은 **이미 존재하는 오프라인 환경에서만**. 없으면 목표 Linux/Node24.22.1 `NOT_VERIFIED` 유지하고 빌드를 위해 새 클라우드/유료 자원, npm 다운로드, 전역 도구 변경 금지.
- 코드 변경이 없는 task도 `coordination/PROTOCOL.md`대로 구현/감사 문서 먼저 commit → REPORT 및 CURRENT REVIEW 별도 commit → 일반 push/원격 SHA 확인. Codex PASS/operational GO 선언 금지.

## 안전·승인
**새 Render 배포/서비스 재시작·env/Secret/DB 조회/수정·백업 조작/운영 Shell, Play 상품/트랙/테스터 변경·실구매·환불·RTDN 시험 push, Firebase/계정/실삭제, 유료 OpenAI, 외부 Firebase/서명 키/업로드 빌드, 개인 기기·녹음/학습 자료 접근, 외부 클라우드/소스 푸시 이외 네트워크 설치·결제, git force/파괴적 정리는 모두 금지.** 합성 데이터는 새 고유 격리 폴더만 사용하고 기존 산출물·장치·고객 자료를 보존한다.

Play 결제 계정 긴급 경고와 정책 시행일/고지는 실제 계정·법률 책임자가 확인해야 한다. 이 지시서를 자동으로 승인받았다는 사실을 **실거래/운영 배포/민감정보 열람 승인으로 해석하지 않는다**.

## ChatGPT 검토
미검토. 구·신 배포 자료의 출처, 실제 구현한 데이터 migration 테스트/못한 경계, 현장 승인 위험 및 배포 금지·PRODUCTION_GO=false를 확인한 뒤 PASS/REWORK 결정.


## ChatGPT 최종 검토 — 2026-10-31

- **판정: PASS (구 Live Git 아티팩트 → 신규 후보의 오프라인 차이 감사·실제 emitted constructor 합성 DB 마이그레이션·릴리스 전환 NO-GO 설계에 한정)**. **PRODUCTION_GO=false / PRODUCTION_NO_GO**. 실제 Render 서비스/디스크·사용자 DB/키, Google Play 결제·RTDN, Node/Linux 목표환경, 백업/배포, 실제 삭제/유료 AI에 대한 승인이나 성공 판정이 아님.
- 구현/감사 커밋 `74321c9f6a8f3121085f606e35899ea8c382b645`; 보고 커밋 `950a4ca6844064dffde1a35fd6a0dea3aec9c74a`. 앱/서버 실행 코드/네이티브/의존성/운영 설정 변경은 없고, `scripts/task010ArtifactAudit.cjs`·`task010EmittedQa.cjs`, emitted constructor 테스트 helper·1개 테스트, 감사/전환 문서/증거만 추가됨.
- **아티팩트 출처**: 실제 Render가 TASK-009 시점 제공한 Live deploy Git `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`의 Git tree에서 옛 `artifact.json`의 SHA256 `e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1`와 sourceRevision `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`를 검증하는 코드/결과 확인. 구 payload 157개+manifest 1개, Git source 158개(63 blob byte exact, 95 Windows CRLF 정규화 후 exact), mismatch 0. 새 후보 manifest/source/hash/lock closure 및 emitted JS import 대조. 비교는 **로컬 Git에 저장된 배포 artifact bytes**이며 Render 실행 컨테이너 bytes를 직접 덤프/검증한 것은 아님.
- **신규 후보 바이트**: 테스트에 사용한 baseline `171b1f7c3b774ddb56698edef54b052aabf501c6fad6f22cef7e7c19cae246d2`; 구현 SHA `74321c9...`에서 생성한 최종 후보 `0b7709c6a77138081c3b1c488a29c5f8361dffaeaf4ac780d774a405d0068f1b`. sourceRevision 변경으로 manifest ID는 달라지지만 `TASK-010-FINAL-ARTIFACT.json`은 payload 159개/source 160개 모든 hash map이 테스트 baseline과 **바이트 동일**하다고 기록. 변경 실행 코드는 없으며 최종 manifest/payload hash 정합성 검증. 후보는 Git 제외 로컬 산출물이고 운영 미배포.
- **실제 오프라인 DB 시험**: `tests/server/task010MigrationRehearsal.test.ts`가 정확한 구 배포 emitted JS constructor의 새 합성 SQLite에서 시작하여 신 emitted JS로 credit v1→v2, account-ai **구 artifact v2**→v3, deletion v1→v2, subscription v1→v2를 검증. 기존 row/암호문/영수증·owner·구독 한 기간 33회 중 5회 사용/잔여28, refundDebt2, 미소비 token, final/inflight, deleted 24h 기록 보존 및 old constructor 신버전 거절/원 DB hash 불변, 부분 `2/2/1/1` 이후 전방 `2/3/2/2`로 수렴하는 부정시험 코드 확인. **6 PASS/0 FAIL**. AI v1 경로는 별도 기존 fixture 검증, 실제 옛 전체 서버 프로세스 시작·생산 스키마/키/데이터는 검증하지 않음.
- **집계 교차 검증**: `TASK-010-REGRESSION-TESTS.json` 26개 **고유 파일 438 PASS/0 FAIL/0 SKIP**, JSON 없는 Windows exit `3221226505` batch 6개 파일을 개별 재실행해 교체; snapshot 62개는 그 438 안에 포함. 신규 migration 1파일 6 PASS는 별도이므로 고유 27파일 **444 PASS**. `TASK-010-ARTIFACT.json` emitted JS 8파일 **182 PASS/0 FAIL/0 SKIP**, 8 프로세스 exit0, 기존 테스트와 중복 가능해 444에 가산하지 않음. 처음 묶음의 sandbox loopback `EACCES`/Windows exit는 성공으로 계산하지 않음. `npx tsc --noEmit` 및 workspace PASS는 Codex 실행 기록 기준이고 ChatGPT가 사용자 로컬 PC에서 재실행한 것은 아님.
- **핵심 운영 NO-GO**: DB constructor migration은 개별 SQLite transaction이라 전체 집합에 원자적이지 않음. runtime 순차 open/백그라운드 tick, 외부 RTDN·consume·void/AI/provider·TTL·login/admin/삭제·별도 CLI까지 모든 writer의 실제 **exclusive pause/in-flight drain** 미구현. 독립된 암호화 백업·동일 키/외부 단조 세대 및 구매·환불·삭제 watermark/격리 복원과 목표 Linux Node24.22.1 native 적합성 미검증. 신 코드로 전방 이행 후 구형 바이너리/단독 DB 과거 버전으로 롤백 금지. 구 V1 완료 삭제 기록은 보존되나 새로운 외부 증빙/법률 판단을 대신하지 않음.
- **별도 사람 승인 P0**: Play 결제 계정 긴급 경고 원인/영향 확인, 개인정보 개정 시행일·기존 87 사용자 고지/유료 탈퇴·16~18세 결제 제한, 실제 Firebase 입력/ARM64 signed AAB·88 재검증, 실거래 RTDN·AI/환불 E2E. P1 최신 AI 단가/운영 경보 담당. TASK-010 local PASS로 해제하지 않음.
- **다음 TASK-011**: 오프라인에서 `maintenance/readiness` 시 모든 실제 DB writer의 출처와 in-flight 상태를 포착하는 **fail-closed local quiescence/fence 가능성 검증**을 수행하고, 배포 전 빠진 writer가 있는지 테스트/증거를 마련. 실제 Render 서비스에 maintenance를 켜거나 운영 DB를 백업/잠금/변경하지 않는다. 실제 분산 fence/독립 백업 연결 없으면 PRODUCTION_NO_GO 유지.
