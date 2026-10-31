# TASK-010 — 구 Live 산출물에서 신규 후보까지

2026-10-31, 오프라인 Git/소스/산출물 감사. **PRODUCTION_GO=false**. 실제 운영 DB·키·서비스에는 접근하지 않았다. Render의 현재 Live라는 사실은 [TASK-009 ChatGPT 독립 관찰](TASK-009-RENDER-REVIEW.md)을 인용하며 이번에 다시 조회한 것이 아니다.

## 신원과 바이트 검증

| 구분 | 구 배포 Git tree | 이번 신규 후보 |
| --- | --- | --- |
| 배포/기준 Git commit | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` | 작업 시작 소스 `d91f2424a76b1ab292b09c95d543ec035311a648` |
| artifact.json sourceRevision | `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044` | `d91f2424a76b1ab292b09c95d543ec035311a648` |
| artifact ID = manifest SHA256 | `e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1` | `171b1f7c3b774ddb56698edef54b052aabf501c6fad6f22cef7e7c19cae246d2` |
| payload / manifest 포함 파일 수 | **157 / 158** | **159 / 160** |
| sources 수 | 158 | 160 |
| 확보 경로 | 로컬 Git object에서만 추출 | 현재 작업 폴더의 오프라인 compiler/allowlist packager |
| 로컬 산출물 경로 | `artifacts/task-010-artifact-25NtOd/old-deploy` | `dist/account-verification/171b1f7c3b774ddb56698edef54b052aabf501c6fad6f22cef7e7c19cae246d2` |

`node scripts/task010ArtifactAudit.cjs`는 로컬 Git의 배포 tree 파일집합과 manifest.files+artifact.json을 정확히 대조하고, **157개 payload 전부**와 manifest 해시를 확인했다. 구 artifact는 실제 배포 Git tree의 JS이며 구 source를 임의로 다시 컴파일한 대용품이 아니다. sourceRevision의 158개 Git source와 manifest.sources도 대조했다. 63개는 Git blob 바이트가 일치하고, 95개는 Git LF 텍스트를 당시 Windows 작업 트리의 CRLF로 복원했을 때 일치한다. 원본 Git blob 해시와 manifest의 worktree 해시는 구분해 [ARTIFACT.json](TASK-010-ARTIFACT.json)에 남긴다. 바이트 불일치를 무시한 것이 아니라 명시적 개행 복원으로 검증한 범위다. **OLD_ARTIFACT_UNAVAILABLE은 아님**.

역사 문서의 일부 154개 표현을 그대로 재사용하지 않고 실제 tree의 157개 payload를 기준으로 한다. 구 배포 commit과 원본 source commit은 서로 다른 역할이며 같다고 판단하지 않는다. 이 감사는 Render가 현재 실행 중인 컨테이너의 바이트를 직접 읽어 재인증한 것은 아니다. provider가 보고한 deploy commit과 로컬 Git tree 간의 연결을 고정한 것이다.

신규 후보는 `node scripts/buildBetaGateway.cjs --profile account-verification`로 생성했다. packager는 내용 주소 디렉터리가 있으면 파일집합/바이트를 검사하고 덮어쓰지 않는다. 실제 검증 sourceRevision은 위 시작 커밋이며 TASK-010의 이후 테스트/감사 문서 커밋과 구분한다. 이번 task에서 서버 실행 소스를 바꾸지 않았으므로, 이후 구현 커밋은 이 후보와 같은 서버 입력을 포함하는지 별도로 확인해야 한다. 후보가 배포되었다고 주장하지 않는다.

## 실행 파일·의존성·설정 차이

manifest 기준 **기존 payload 20개 변경, 2개 추가, 제거 0개**다. 전체 파일명은 ARTIFACT.json의 changed/added에 있다. 실제 신규 추가는 `app/src/server/accounts/accountAiSettlement.js`, `accountDeletionEvidence.js`이며, 나머지는 기존 모듈의 내용 변화다.

| 항목 | 실제 비교 | 의미 / 한계 |
| --- | --- | --- |
| 시작점 | 양쪽 package.json `node app/src/server/runAccountVerification.js`; 해당 JS 동일 | 파일 import는 비활성이고 명시적 run 호출이 runtime 생성 후 listen. 구 runGateway 진입점을 사용하지 않음 |
| Node 입력 | `.node-version`, render.yaml 목표가 24.21.0 → 24.22.1 | 구 artifact 내부 파일은 과거 값. 10-27 운영 환경 override로 24.22.1을 썼다는 기록과 모순 아님. 현재 프로세스 patch는 NOT_VERIFIED |
| package/lock | 양쪽 동일. better-sqlite3 13.0.3, firebase-admin 14.5.0, google-auth-library 11.1.0. root lock의 **192개 runtime package** integrity/entry 대조 | lock 전이 closure 및 선언 검사. npm ci/다운로드/설치 script 미실행. 실제 Linux native ABI/ACL/SDK 권한 성공 증거 아님 |
| `.npmrc` | 양쪽 동일: omit optional, ignore scripts | Firebase/외부 서비스를 새로 설치·활성화하지 않음 |
| config validator | `app/src/server/accounts/accountVerificationConfig.js` 동일 | 새 기능을 위해 기존 허용 환경을 완화하지 않음. 현재 운영 값은 읽지 않음 |
| runtime | `accountVerificationRuntime.js`는 credit account/binding resolver를 주입하도록 변경 | 기존 계정의 server-owned binding을 새 RTDN 복구가 사용. 파일이 존재하는 것과 실행 연결을 구분 |
| server startup | 기존 구매 retry에 새 recovery 경로 연결; 신규 AI settlement를 listening 직후/60초마다 실행 | 요청을 받기 전에 constructor migration이 발생할 수 있고 listen 직후에도 writer가 작동. 단순 health 확인을 비변경 검증으로 가정 금지 |
| 삭제 실행기 | old/new 모두 accountDeletionExecutor/statutoryRetention 패키지 포함. new는 evidence/journal 검증 강화 | runtime/server에서 executor·retention 저장소를 생성/등록하지 않음. HTTP 삭제 요청과 실제 파기는 별개 |
| 운영 CLI/복구 | `app/scripts/reconcileAccountAi.js` 및 TASK-004 SnapshotLab helper는 양쪽 manifest에 없음 | 별도 운영 실행 경로·외부 verifier·writer fence·trust store를 구현/배포/연결한 것이 아님 |
| API route allowlist | publicRoutes/accountRoutes, AI path/method gate 동일 | 신규 endpoint 요구 없이 서버 내부 지급/정산/삭제 동작 강화. 실제 설치판 E2E 보장은 별도 |

빌드/설정 출처: [buildBetaGateway](../../scripts/buildBetaGateway.cjs), [runtime](../../src/server/accounts/accountVerificationRuntime.ts), [config](../../src/server/accounts/accountVerificationConfig.ts), [server](../../src/server/accounts/accountVerificationServer.ts), [run](../../src/server/runAccountVerification.ts), [package](../../deploy/account-verification/package.json), [Blueprint](../../deploy/account-verification/render.yaml). old 대응 파일은 위 Git 추출 디렉터리의 `app/<source 경로의 .js>`다. 파일별 hash는 두 manifest와 ARTIFACT.json에 고정한다.

## DB는 조건부 개설되며 12개가 항상 존재하지 않는다

아래 버전은 **실제 구 artifact constructor의 새 DB 생성 버전 → 현 후보 버전**이다. 과거 더 오래된 버전 입력을 허용하는 migration 경로는 별도로 표시한다. 운영 DB가 실제 이 버전·파일집합이라는 관찰은 하지 않았다.

| DB / constructor 소스 | application_id | 구 → 신 user_version | 실제 runtime 개설 조건 / 핵심 변화 |
| --- | --- | --- | --- |
| gateway.sqlite / server/betaStore.ts | `0x4a4d4247` (1246577223) | user_version 자체 관리 없음(신규 기본 0) | 모든 phase에서 기본 store. 허용 table 및 application_id 검사, WAL/FULL. 엄격한 vN 버전 원장과 같은 수준으로 간주 금지 |
| accounts.sqlite / accounts/sqliteAccountStore.ts | `0x56415331` | 2 → 2 (v1→2도 지원) | bootstrap 제외. 계정/session/설치, 24h deletion fence. 신규 deletion inventory·삭제 검증 등 동작 변화, schema는 동일 |
| account-service.sqlite / accounts/accountServiceParticipation.ts | `0x56415350` | 3 → 3 (v1/v2→3도 지원) | bootstrap 제외. 서비스 동의/연령 기록. 삭제 inventory/검증 동작 변경 |
| allowances.sqlite / billing/allowanceLedger.ts | `0x56414c59` | 2 → 2 (v1→2 지원) | bootstrap 제외. 무료·과거 구독 원장, 예약/결과 receipt·revocation. 신규 정산/삭제 capability, 기존 원장 보존 |
| subscriptions.sqlite / billing/subscriptionStore.ts | `0x56534259` | **1 → 2** | bootstrap 제외, credit-packs 모드에서도 개설. billing_revocations 추가; 과거 구독 token/owner 보존, 삭제 후 재사용 방지 |
| credit-packs.sqlite / billing/creditPackLedger.ts | `0x5643504b` | **1 → 2** | bootstrap 제외 + BILLING_MODEL=credit-packs. credit_recoveries 추가; encrypted inbox·상태/이유/시도 시각. 기존 credit_revocations를 환불/삭제 tombstone으로 사용 |
| account-ai.sqlite / accounts/accountAiResults.ts | `0x56415259` | **2 → 3** (v1→3도 지원) | ai-approved. ai_settlements 추가. encrypted result, expiration proof와 ledger receipt를 분리·연결해 commit/release/review/applied 영속 기록 |
| account-deletions.sqlite / accounts/accountDeletionRequests.ts | `0x56414451` | **1 → 2** | bootstrap 제외. account_deletion_journal 추가. 완료 요청은 기존 24h horizon 후 constructor/주기 purge 대상. 영구 삭제 watermark를 이것만으로 대체할 수 없음 |
| ai-reports.sqlite / accounts/aiReports.ts | `0x56415250` | 1 → 1 | reports enabled, bootstrap 불가. encrypted report/key verifier, TTL cleanup; 삭제 inventory 동작 변경 |
| operations.sqlite / admin/operationsStore.ts | `0x564f5053` | 1 → 1 | 유효한 operationsConfiguration + authority. bootstrap 불가. 운영 집계/비용 상태의 조건부 원장 |
| subscription-sales.sqlite / billing/subscriptionSales.ts | `0x5653414c` | 1 → 1 | SUBSCRIPTION_SALES_ENABLED=1만. credit-packs와 동시 sales 활성 불가; 구독 판매 off이면 새로 열지 않지만 과거 파일을 삭제해도 된다는 뜻은 아님 |
| 법정 보존 / billing/statutoryRetention.ts | `0x56545254` | 1 → 1 | 명시적 별도 생성 capability. openAccountVerificationRuntime에서 개설 안 함; 독립 보존 root/key/외부 증거의 승인·연결은 미완료 |

위 source 경로의 공통 prefix는 `src/server/`이며 gateway 행만 `src/server/betaStore.ts`다. 실제 합성 old→new constructor 검증 범위와 전후 값은 [MIGRATION-REHEARSAL](TASK-010-MIGRATION-REHEARSAL.md)에 분리한다. schema가 안 바뀐 모듈도 동작이 바뀔 수 있으므로 버전 숫자 일치만으로 구 바이너리 rollback을 허용하지 않는다.

각 constructor migration은 개별 SQLite transaction일 뿐 **전체 DB 집합의 원자적 migration이 아니다**. runtime은 순서대로 stores를 열고 나중 실패 시 close하지만 이미 commit된 앞 DB schema를 되돌리지 않는다. 따라서 부분 전환 뒤 자동 구형 프로세스 시작·개별 DB만 과거 복원은 금지다. old credit v1/subscription v1/AI v2/deletion v1 constructor는 최신 schema를 거절하는지 합성으로 확인한다. 거절이 있어도 실제 혼합 generation의 출처를 모든 runtime constructor가 판별해 준다고 가정하지 않는다.

## 키/phase 계약 — 이름만 감사, 운영 값 미열람

`bootstrap`은 기본 gateway만 열고 계정/결제/AI stores는 열지 않는다. `billing-only`는 계정 authority와 결제 stores를 열지만 AI upstream/key를 금지한다. `ai-approved`는 AI 실행 명시 승인과 live upstream 및 result key/TTL을 요구한다. `closed-beta`는 ai-approved + play-licensed admission + 별도 승인과 무기한 실행 표식을 요구한다. phase를 내리는 것만으로 기존 원장의 안전한 maintenance 모드가 된다고 볼 수 없다.

- 공통 승인/범위: `VERORY_ACCOUNT_VERIFICATION_AUTHORIZED`, `VERORY_VERIFICATION_PHASE`, `RENDER_SERVICE_ID`/`VERORY_VERIFICATION_TARGET_SERVICE_ID`, `VERORY_VERIFICATION_ORIGIN`, `BETA_ENV`, bind/root/store, Play Integrity 설정과 strict safety limits.
- bootstrap 이후: Firebase auth enable/project/기존 auth credential file, Publisher credential file, `VERORY_SUBSCRIPTION_KEY_FILE`, RTDN audience/subscription/push principal, test-purchase 허용 범위. auth/Publisher/Integrity/RTDN principal 분리 검사.
- subscription key는 구독·credit purchase token 및 선택 subscription-sales에 사용된다. result key는 `VERORY_AI_RESULT_KEY_FILE`, report key는 `VERORY_AI_REPORT_KEY_FILE`로 별도 파일·바이트 분리; TTL 상한도 검사한다. 법정 retention key/root는 runtime에 자동 주입되지 않는다.
- `VERORY_RENDER_SECRET_STAGING_AUTHORIZED`가 켜진 승인 경로는 기존 고정 위치만 허용한다. 이번 작업에서 해당 경로나 파일을 읽거나 재생성하지 않았다.
- runtime은 POSIX private-file/owner/mode/symlink와 root 검증, Windows 운영 runtime 거절을 수행한다. 이번 Windows 합성 constructor/메모리 SQLite 실행은 이 POSIX 경계의 실제 성공을 증명하지 않는다.
- `VERORY_BILLING_MODEL`을 subscription으로 내렸는데 credit-packs.sqlite가 있으면 `BILLING_MODEL_ROLLBACK_REVIEW_REQUIRED`. expired-legacy migration은 명시 opt-in이며 임의 잔여 구독분을 새로운 구매 credit으로 지급하는 기능이 아니다.
- adaptive AI limits는 closed-beta + ai-approved + 판매 활성 조건에 종속된다. **sales=0 단독 변경이나 bootstrap 변경을 검증된 전체 writer 정지 명령으로 제시하지 않는다.** 어떤 운영 값 조합인지도 이번에 읽지 않았다.

## API/클라이언트 및 교차 원장 동작

| 경로/동작 | 구 → 신 차이의 근거 | 87/88 및 안전 경계 |
| --- | --- | --- |
| GET billing/status·allowance, POST billing/verify | creditPackService/ledger 변경. 기존 응답 model/products/purchases 및 quantity1/buy/KRW 조건 유지. grant를 재검사하여 Publisher I/O 사이 RTDN 경쟁의 owner/product를 원자적으로 검증 | src/commerce/billing/creditPackClient.ts와 관련 commerce/AI 클라이언트는 87 이후 변경 없음. 실제 Play purchase validation은 미실행 |
| POST billing/rtdn | 구 processor는 알림에서 새 지급을 하지 않음. 신 processor는 discovery를 외부 I/O 전에 보관→Publisher 재조회→server-owned binding+기등록 계정→원자적 지급→consume/retry. tombstone이면 token inbox/외부 조회 재생성 차단 | 앱 session을 위조하지 않음. 실제 OIDC/Publisher 권한/알림 수신 증거는 별도 필요 |
| POST transcribe·generate-answer·account/ai-result | routes의 session/Firebase/workflow 헤더 및 job/submission 계약 유지. 신 settlement가 결과 DB 의사결정을 먼저 보관, ledger 적용, applied 기록. 구 committed receipt는 결과 TTL 후에도 권위 유지 | ASR만으로 차감 완료 아님. 결과 없는 예약을 단순 timeout 환급하지 않음. 중복/재시작·늦은 final·환불과 정산 경계는 합성 검증으로 한정 |
| 무료/유료·legacy 전환 | 무료 월3회 우선/횟수권 가격·상품 unchanged. allowances old history와 새 credit ledger를 함께 검사하고 migration opt-in 범위를 제한 | credits 잔여·refundDebt·pending jobs는 서로 다른 저장소/계정상태와 연결. mode toggle/DB 일부 복사만으로 복원 완료 불가 |
| POST account/deletion/request, GET deletion/status | 요청 receipt/API는 유지. 신 executor는 durable journal, source inventory/hash·외부 증빙·최소 법정 보존·replay guard/전 단계 검증 요구 | 202 접수≠실제 삭제. 실제 자동 executor 미등록. 유료 삭제를 운영 기능 완료로 해석 금지 |
| GET privacy-policy·account-deletion | 최신 문구가 변경된 JS에 포함됨 | 현재 제공 중인 87의 bundled 안내와 같지 않음. 88 후보 안내는 TASK-006~008 로컬 범위 검증일 뿐 서명 AAB/법률 승인 아님 |

source/app 경로·정책 대조: `src/server/accounts/accountGatewayComposition.ts`, `src/server/accounts/accountAiRoutes.ts`, `src/server/billing/creditPackService.ts`, `src/server/accounts/accountAiSettlement.ts`, `src/server/accounts/accountDeletionExecutor.ts`, `src/config/privacyPolicy.ts`, `src/config/accountDeletion.ts`. 상품/모델/가격 정책 및 API 형식의 동일성을 운영 E2E 통과로 확대하지 않는다.

## 이번 산출물 검증과 남은 NO-GO

`scripts/testReleaseArtifact.cjs`는 TASK-005에서 만든 검사 도구를 **이번 신규 artifact에 다시 실행**했다. content-addressed build 반복, 모든 source/payload SHA, 상대 import **275개** closure, bare runtime dependency 선언, missing-config start(no listener, exit1)가 통과했다. 최초 8-suite 묶음은 sandbox의 loopback `connect EACCES` 실패와 Windows 종료 **3221226505**로 최종 Jest JSON 없이 끝났다(`artifacts/task-005-qsrLAg`). 이를 성공으로 계산하지 않았다.

그 뒤 `node scripts/task010EmittedQa.cjs`를 기존 로컬 테스트 소켓 권한으로 실행해 동일 artifact/resolver의 8파일을 별도 프로세스로 재검사했다. **182 PASS / 0 FAIL / 0 SKIP**, 모두 exit 0. 순서별 검사 수는 creditPackRecovery 35, billingLifecycle 21, creditPackVerificationServer 4, accountAiSettlementGateway 14, accountAiSettlements 28, accountDeletion 38, accountVerificationRuntime 11, serverSnapshot 31이다. 서버 모듈은 emitted JS로 강제했고 누락 시 TypeScript 대체를 거절했다. import trace로 필수 8개 서버 모듈 로드도 확인했다. 루프백 HTTP와 합성 Publisher/OIDC/Firebase/AI adapter만 사용했으며 외부 E2E가 아니다. 원본 JSON/로그는 `artifacts/task-010-emitted-ymsJ6X`에 보존하고 실행별 해시/제목/상태는 [ARTIFACT.json](TASK-010-ARTIFACT.json)에 기록했다. 182개는 root의 일반 회귀 검사와 겹칠 수 있으므로 고유 총계에 더하지 않는다.

도구 내부 최초 evidence task/prefix가 TASK-005인 것은 기존 도구 이름이며 10월 과거 검사 결과를 재사용한 것이 아니다. 이번 baseline candidate는 TASK-005의 과거 `be9617c...`와 sourceRevision/manifest ID가 다르다. 배포 입력을 변경하지 않은 task임을 전제로 실제 구현 commit 후에는 payload/source hash의 동일성 확인으로 sourceRevision만 연결해야 한다.

이번 Node는 **Windows x64 24.15.0**이다. root 작업자가 기존 WSL Ubuntu를 메타데이터만 조회해 Linux x86_64, `/usr/bin/node` v22.23.2를 확인했지만 목표 24.22.1이 아니므로 해당 환경에서 native 산출물 검증은 실행하지 않았다. check.cjs가 Windows 메모리 better-sqlite3를 열어도 목표 Linux/Node24.22.1·POSIX 권한·현재 운영 secrets/DB/native dependency 성공은 **NOT_VERIFIED**다. 설치·npm ci·cloud build·실서비스 HTTP/Render/Play 호출은 없다.

전체 writer fence/drain은 미구현/미검증이다. HTTP 승인만 닫아도 RTDN, consume/void sweep, AI settlement/TTL, accounts/deletion/report purge, login/admin와 외부 작업자에서 쓰기가 계속될 수 있다. gracefulShutdown의 server.close와 5초 종료 상한은 모든 외부 writer의 배타성·in-flight 종료 영수증이 아니다. **PRODUCTION_NO_GO**: 독립 백업+동일 키+외부 최신 세대/결제·삭제 watermark 및 실제 격리 복원이 필요하다. configured disk 1GB는 여유 공간이 아니고 같은 disk snapshot은 독립 백업이 아니다. 이후 승인 순서는 [ROLLOUT-GATES](TASK-010-ROLLOUT-GATES.md)를 따른다.
